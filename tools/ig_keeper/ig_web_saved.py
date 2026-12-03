#!/usr/bin/env python3
"""IG Web Saved - accesso ai post salvati Instagram tramite i cookie di Chrome.

Perche' esiste: Instaloader usa un sessionfile con `sessionid` vuoto e risponde
401. I cookie del browser Chrome dell'utente sono invece validi. Questo modulo:

1. copia il database cookie di Chrome (senza toccare l'originale),
2. decritta i cookie Instagram con la chiave del Portachiavi macOS,
3. scrive uno `storage_state` compatibile Playwright (chmod 600),
4. enumera TUTTI i salvati con l'endpoint interno `/api/v1/feed/saved/posts/`,
5. salva un manifest JSONL e, opzionalmente, i media su disco.

Vincoli:
- nessun login, nessuna password, nessun cookie inventato;
- un solo tentativo per pagina, pausa tra le pagine (niente raffiche);
- il file di stato e' un segreto: chmod 600 e mai stampato nei log.

Uso:
    .venv/bin/python ig_web_saved.py import-cookies
    .venv/bin/python ig_web_saved.py status
    .venv/bin/python ig_web_saved.py fetch --out tmp/ig_saved.json
    .venv/bin/python ig_web_saved.py fetch --manifest tmp/ig_saved.jsonl
"""

from __future__ import annotations

import argparse
import hashlib
import json
import os
import shutil
import sqlite3
import subprocess
import sys
import tempfile
import time
import urllib.error
import urllib.request
from datetime import datetime, timezone
from pathlib import Path

HOME = Path.home()
DEFAULT_STATE = HOME / "Library" / "Application Support" / "LIA" / "instagram_state.json"
CHROME_ROOT = HOME / "Library" / "Application Support" / "Google" / "Chrome"
IG_APP_ID = "936619743392459"
IG_USER_AGENT = (
    "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) "
    "AppleWebKit/537.36 (KHTML, like Gecko) Chrome/142.0.0.0 Safari/537.36"
)
SAVED_ENDPOINT = "/api/v1/feed/saved/posts/"
CURRENT_USER_ENDPOINT = "/api/v1/accounts/current_user/?edit=true"
SAMESITE = {-1: "Lax", 0: "None", 1: "Lax", 2: "Strict"}


# ---------------------------------------------------------------------------
# Cookie Chrome -> storage_state Playwright
# ---------------------------------------------------------------------------


def chrome_profiles(root: Path = CHROME_ROOT) -> list[Path]:
    """Restituisce le directory profilo Chrome che contengono un file Cookies."""
    if not root.is_dir():
        return []
    found = []
    for entry in root.iterdir():
        if not entry.is_dir():
            continue
        if entry.name == "Default" or entry.name.startswith("Profile "):
            db = entry / "Cookies"
            if db.is_file():
                found.append(db)
    return found


def pick_cookies_db(root: Path = CHROME_ROOT) -> Path | None:
    """Sceglie il database cookie modificato piu' di recente."""
    candidates = chrome_profiles(root)
    if not candidates:
        return None
    return max(candidates, key=lambda p: p.stat().st_mtime)


def chrome_safe_storage_password() -> str:
    """Legge la password 'Chrome Safe Storage' dal Portachiavi macOS."""
    out = subprocess.run(
        ["security", "find-generic-password", "-s", "Chrome Safe Storage", "-w"],
        capture_output=True,
        text=True,
        timeout=15,
    )
    if out.returncode != 0 or not out.stdout.strip():
        raise RuntimeError("Chrome Safe Storage non trovata nel Portachiavi")
    return out.stdout.strip()


def derive_key(password: str) -> bytes:
    """Deriva la chiave AES-128 usata da Chrome su macOS."""
    return hashlib.pbkdf2_hmac("sha1", password.encode("utf-8"), b"saltysalt", 1003, 16)


def decrypt_cookie(encrypted: bytes, host: str, key: bytes) -> str:
    """Decritta un valore cookie Chrome (prefisso v10, AES-128-CBC, IV di spazi)."""
    if not encrypted:
        return ""
    if not encrypted.startswith(b"v10"):
        # Cookie in chiaro (versioni vecchie o flag di test).
        return encrypted.decode("utf-8", "replace")
    proc = subprocess.run(
        [
            "openssl", "enc", "-aes-128-cbc", "-d",
            "-K", key.hex(), "-iv", ("20" * 16),
        ],
        input=encrypted[3:],
        capture_output=True,
    )
    if proc.returncode != 0:
        raise RuntimeError("decrittazione cookie fallita")
    plain = proc.stdout
    # Padding PKCS7 (difensivo: openssl di solito lo rimuove gia').
    if plain:
        pad = plain[-1]
        if 0 < pad <= 16 and plain.endswith(bytes([pad]) * pad):
            plain = plain[:-pad]
    # Chrome >= 24 prefissa l'hash SHA256 dell'host al valore.
    prefix = hashlib.sha256(host.encode("utf-8")).digest()
    if plain.startswith(prefix):
        plain = plain[32:]
    return plain.decode("utf-8", "replace")


def rows_from_db(db_path: Path, host_like: str = "%instagram%") -> list[tuple]:
    """Legge le righe cookie Instagram dal database Chrome."""
    con = sqlite3.connect(f"file:{db_path}?mode=ro", uri=True)
    try:
        return con.execute(
            "select host_key, name, encrypted_value, path, expires_utc, "
            "is_secure, is_httponly, samesite from cookies where host_key like ?",
            (host_like,),
        ).fetchall()
    finally:
        con.close()


def chrome_expiry_to_unix(expires_utc: int | None) -> float:
    """Converte il timestamp Chrome (microsecondi dal 1601) in epoch Unix."""
    if not expires_utc:
        return -1
    return round(expires_utc / 1_000_000 - 11_644_473_600, 3)


def build_storage_state(rows: list[tuple], key: bytes) -> dict:
    """Costruisce lo storage_state Playwright dalle righe cookie Chrome."""
    cookies = []
    for host, name, encrypted, path, expires_utc, secure, httponly, samesite in rows:
        value = decrypt_cookie(encrypted, host, key)
        if not value:
            continue
        cookies.append({
            "name": name,
            "value": value,
            "domain": host,
            "path": path or "/",
            "expires": chrome_expiry_to_unix(expires_utc),
            "httpOnly": bool(httponly),
            "secure": bool(secure),
            "sameSite": SAMESITE.get(samesite, "Lax"),
        })
    return {"cookies": cookies, "origins": []}


def import_cookies(
    out_path: Path = DEFAULT_STATE,
    db_path: Path | None = None,
    root: Path = CHROME_ROOT,
) -> dict:
    """Importa i cookie Instagram da Chrome nello storage_state di LIA."""
    db_path = db_path or pick_cookies_db(root)
    if not db_path or not db_path.is_file():
        raise FileNotFoundError("database cookie di Chrome non trovato")
    # Copia: Chrome tiene il DB lockato mentre gira.
    tmpdir = Path(tempfile.mkdtemp(prefix="ig-cookies-"))
    copy = tmpdir / "Cookies"
    try:
        shutil.copy2(db_path, copy)
        rows = rows_from_db(copy)
    finally:
        shutil.rmtree(tmpdir, ignore_errors=True)
    if not rows:
        raise RuntimeError("nessun cookie Instagram trovato in Chrome")
    state = build_storage_state(rows, derive_key(chrome_safe_storage_password()))
    if not any(c["name"] == "sessionid" and c["value"] for c in state["cookies"]):
        raise RuntimeError("cookie sessionid assente o vuoto: accedi a Instagram in Chrome")
    out_path.parent.mkdir(parents=True, exist_ok=True)
    out_path.write_text(json.dumps(state, ensure_ascii=False, indent=2), encoding="utf-8")
    os.chmod(out_path, 0o600)
    return {
        "ok": True,
        "cookies": len(state["cookies"]),
        "path": str(out_path),
        "sessionid_present": True,
    }


# ---------------------------------------------------------------------------
# Stato e chiamate HTTP
# ---------------------------------------------------------------------------


def load_state(path: Path = DEFAULT_STATE) -> dict:
    if not path.is_file():
        raise FileNotFoundError(f"storage_state mancante: {path}")
    return json.loads(path.read_text(encoding="utf-8"))


def cookie_header(state: dict) -> str:
    """Header Cookie per le richieste a instagram.com."""
    parts = []
    for c in state.get("cookies", []):
        if "instagram.com" not in c.get("domain", ""):
            continue
        if c.get("value"):
            parts.append(f"{c['name']}={c['value']}")
    return "; ".join(parts)


def _request(url: str, state: dict, timeout: int = 20) -> tuple[int, bytes]:
    req = urllib.request.Request(url, headers={
        "Cookie": cookie_header(state),
        "User-Agent": IG_USER_AGENT,
        "x-ig-app-id": IG_APP_ID,
        "x-requested-with": "XMLHttpRequest",
        "Accept": "*/*",
        "Referer": "https://www.instagram.com/",
    })
    try:
        with urllib.request.urlopen(req, timeout=timeout) as resp:
            return resp.status, resp.read()
    except urllib.error.HTTPError as e:
        return e.code, e.read()


def _check_session_browser(state_path: Path, timeout_ms: int = 60_000) -> dict:
    """Verifica in-page con Playwright sulla pagina dei salvati.

    `accounts/current_user` risponde 200 anche da anonimo in headless, quindi
    non e' un probe affidabile. La prima pagina dei salvati invece risponde 401
    o redirect al login quando la sessione non vale.
    """
    from playwright.sync_api import sync_playwright

    state = load_state(state_path)
    username = _username_from_state(state)
    if not username:
        raise RuntimeError("username Instagram non noto")
    with sync_playwright() as p:
        browser = p.chromium.launch(headless=True)
        try:
            context = browser.new_context(storage_state=str(state_path), user_agent=IG_USER_AGENT)
            page = context.new_page()
            page.goto(
                f"https://www.instagram.com/{username}/saved/all-posts/",
                wait_until="domcontentloaded",
                timeout=timeout_ms,
            )
            page.wait_for_timeout(2500)
            if page.locator('input[name="username"]').count():
                return {"valida": False, "motivo": "Instagram mostra il form di login", "http": 200}
            result = page.evaluate(
                """async (endpoint) => {
                    const r = await fetch(endpoint, {
                        headers: {'x-ig-app-id': '936619743392459', 'x-requested-with': 'XMLHttpRequest'},
                        credentials: 'include'
                    });
                    return {status: r.status};
                }""",
                SAVED_ENDPOINT,
            )
        finally:
            browser.close()
    if result.get("status") == 200:
        return {"valida": True, "motivo": f"salvati accessibili come {username}", "http": 200}
    return {
        "valida": False,
        "motivo": f"HTTP {result.get('status')}: cookie scaduti o login richiesto",
        "http": result.get("status"),
    }


def check_session(state_path: Path = DEFAULT_STATE, timeout: int = 20, use_browser: bool = True) -> dict:
    """Verifica se la sessione cookie e' ancora valida.

    Di default usa Playwright in-page (affidabile). `use_browser=False` usa una
    richiesta HTTP pura, utile nei test ma soggetta a falsi negativi.
    """
    load_state(state_path)  # fallisce subito se lo stato manca
    if use_browser:
        try:
            return _check_session_browser(state_path)
        except ImportError:
            pass
        except Exception as e:
            return {"valida": False, "motivo": f"errore browser: {e}", "http": None}
    state = load_state(state_path)
    status, body = _request("https://www.instagram.com" + CURRENT_USER_ENDPOINT, state, timeout)
    if status == 200:
        try:
            data = json.loads(body)
        except json.JSONDecodeError:
            return {"valida": False, "motivo": "risposta non JSON", "http": status}
        user = data.get("user") or {}
        if user.get("username"):
            return {"valida": True, "motivo": f"login attivo come {user['username']}", "http": status}
        return {"valida": False, "motivo": "200 senza utente: sessione anonima", "http": status}
    if status in (401, 403):
        return {"valida": False, "motivo": f"HTTP {status}: cookie scaduti", "http": status}
    if status in (301, 302):
        return {"valida": False, "motivo": "redirect al login", "http": status}
    return {"valida": False, "motivo": f"HTTP {status}", "http": status}


# ---------------------------------------------------------------------------
# Enumerazione salvati (Playwright, endpoint interno)
# ---------------------------------------------------------------------------


def normalize_items(items: list[dict]) -> list[dict]:
    """Normalizza e deduplica i wrapper restituiti dall'endpoint salvati."""
    out = {}
    for wrapper in items:
        media = wrapper.get("media") if isinstance(wrapper, dict) else None
        if not isinstance(media, dict):
            media = wrapper
        code = media.get("code")
        if not code or code in out:
            continue
        candidates = ((media.get("image_versions2") or {}).get("candidates") or [{}])
        owner = (media.get("user") or media.get("owner") or {}).get("username")
        out[code] = {
            "code": code,
            "pk": media.get("pk") or media.get("id"),
            "media_type": media.get("media_type"),
            "product_type": media.get("product_type"),
            "taken_at": media.get("taken_at"),
            "owner": owner,
            "caption": ((media.get("caption") or {}).get("text") or "")[:1000],
            "like_count": media.get("like_count"),
            "play_count": media.get("play_count") or media.get("ig_play_count"),
            "thumb": (candidates[0] or {}).get("url"),
            "video_url": ((media.get("video_versions") or [{}])[0] or {}).get("url"),
        }
    return list(out.values())


def fetch_saved(
    state_path: Path = DEFAULT_STATE,
    username: str | None = None,
    max_pages: int = 80,
    page_delay: float = 0.4,
    headless: bool = True,
) -> list[dict]:
    """Enumera i salvati con Playwright usando lo storage_state dei cookie."""
    try:
        from playwright.sync_api import sync_playwright
    except ImportError as e:
        raise RuntimeError(
            "Playwright non disponibile: usa /Users/apple/Desktop/LIA/.venv/bin/python"
        ) from e
    state_path = Path(state_path)
    state = load_state(state_path)
    username = username or os.environ.get("IG_USERNAME") or _username_from_state(state)
    if not username:
        raise RuntimeError("username Instagram non noto: passa --username")
    url = f"https://www.instagram.com/{username}/saved/all-posts/"
    with sync_playwright() as p:
        browser = p.chromium.launch(headless=headless)
        try:
            context = browser.new_context(storage_state=str(state_path), user_agent=IG_USER_AGENT)
            page = context.new_page()
            page.goto(url, wait_until="domcontentloaded", timeout=90_000)
            page.wait_for_timeout(3000)
            result = page.evaluate(
                """async ({endpoint, maxPages, delay}) => {
                    let maxId = null, pages = 0, items = {}, more = true;
                    while (more && pages < maxPages) {
                        const url = endpoint + (maxId ? ('?max_id=' + encodeURIComponent(maxId)) : '');
                        const r = await fetch(url, {
                            headers: {'x-ig-app-id': '936619743392459', 'x-requested-with': 'XMLHttpRequest'},
                            credentials: 'include'
                        });
                        if (!r.ok) return {error: r.status, pages, items: Object.values(items)};
                        const d = await r.json();
                        for (const w of (d.items || [])) {
                            const m = w.media || w;
                            if (m && m.code) items[m.code] = w;
                        }
                        pages++;
                        more = !!d.more_available && !!d.next_max_id;
                        maxId = d.next_max_id;
                        await new Promise(r => setTimeout(r, delay * 1000));
                    }
                    return {pages, more, items: Object.values(items)};
                }""",
                {"endpoint": SAVED_ENDPOINT, "maxPages": max_pages, "delay": page_delay},
            )
        finally:
            browser.close()
    if result.get("error"):
        raise RuntimeError(f"Instagram ha risposto {result['error']} durante la paginazione")
    posts = normalize_items(result.get("items") or [])
    posts.sort(key=lambda x: x.get("taken_at") or 0, reverse=True)
    return posts


def _username_from_state(state: dict) -> str | None:
    """Ricava l'username dal cookie ds_user_id non basta: leggo il file locale."""
    local = HOME / ".config" / "lia" / "instagram_user.txt"
    if local.is_file():
        value = local.read_text(encoding="utf-8").strip()
        if value:
            return value
    return None


def write_manifest(posts: list[dict], path: Path) -> int:
    """Scrive un manifest JSONL (una riga per post)."""
    path.parent.mkdir(parents=True, exist_ok=True)
    with path.open("w", encoding="utf-8") as fh:
        for post in posts:
            fh.write(json.dumps(post, ensure_ascii=False) + "\n")
    return len(posts)


def download_media(posts: list[dict], out_dir: Path, limit: int | None = None) -> dict:
    """Scarica thumbnail/video dei post salvati (best effort, senza cookie)."""
    out_dir.mkdir(parents=True, exist_ok=True)
    done, errors, total_bytes = 0, 0, 0
    for post in posts[: limit or len(posts)]:
        url = post.get("video_url") or post.get("thumb")
        if not url:
            continue
        ext = ".mp4" if post.get("video_url") else ".jpg"
        dest = out_dir / f"{post['code']}{ext}"
        if dest.is_file():
            done += 1
            continue
        try:
            req = urllib.request.Request(url, headers={"User-Agent": IG_USER_AGENT})
            with urllib.request.urlopen(req, timeout=30) as resp:
                data = resp.read()
            dest.write_bytes(data)
            total_bytes += len(data)
            done += 1
        except (urllib.error.URLError, OSError):
            errors += 1
    return {"scaricati": done, "errori": errors, "mb": round(total_bytes / 1_048_576, 2)}


# ---------------------------------------------------------------------------
# CLI
# ---------------------------------------------------------------------------


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description="Instagram salvati via cookie Chrome")
    parser.add_argument("--state", default=str(DEFAULT_STATE), help="storage_state Playwright")
    sub = parser.add_subparsers(dest="cmd", required=True)

    imp = sub.add_parser("import-cookies", help="importa i cookie da Chrome")
    imp.add_argument("--db", default=None, help="database Cookies di Chrome")

    sub.add_parser("status", help="verifica la sessione")

    fetch = sub.add_parser("fetch", help="enumera i salvati")
    fetch.add_argument("--username", default=None)
    fetch.add_argument("--out", default=None, help="file JSON di output")
    fetch.add_argument("--manifest", default=None, help="file JSONL di output")
    fetch.add_argument("--max-pages", type=int, default=80)
    fetch.add_argument("--delay", type=float, default=0.4)
    fetch.add_argument("--headed", action="store_true")

    dl = sub.add_parser("download", help="scarica i media di un manifest")
    dl.add_argument("--manifest", required=True)
    dl.add_argument("--out-dir", default="tmp/ig_saved_media")
    dl.add_argument("--limit", type=int, default=None)

    args = parser.parse_args(argv)
    state_path = Path(args.state).expanduser()

    try:
        if args.cmd == "import-cookies":
            db = Path(args.db).expanduser() if args.db else None
            print(json.dumps(import_cookies(state_path, db_path=db), ensure_ascii=False))
        elif args.cmd == "status":
            print(json.dumps(check_session(state_path), ensure_ascii=False))
        elif args.cmd == "fetch":
            posts = fetch_saved(
                state_path,
                username=args.username,
                max_pages=args.max_pages,
                page_delay=args.delay,
                headless=not args.headed,
            )
            if args.out:
                out = Path(args.out)
                out.parent.mkdir(parents=True, exist_ok=True)
                out.write_text(json.dumps(posts, ensure_ascii=False, indent=2), encoding="utf-8")
            if args.manifest:
                write_manifest(posts, Path(args.manifest))
            print(json.dumps({"ok": True, "count": len(posts)}, ensure_ascii=False))
        elif args.cmd == "download":
            posts = [json.loads(line) for line in Path(args.manifest).read_text(encoding="utf-8").splitlines() if line.strip()]
            print(json.dumps(download_media(posts, Path(args.out_dir), args.limit), ensure_ascii=False))
        return 0
    except (FileNotFoundError, RuntimeError) as e:
        print(json.dumps({"ok": False, "errore": str(e)}, ensure_ascii=False), file=sys.stderr)
        return 1


if __name__ == "__main__":
    raise SystemExit(main())
