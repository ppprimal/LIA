#!/usr/bin/env python3
"""
Download video Instagram con i cookie del browser, senza login da terminale.

Metodo replicato dalla sessione OpenCode "Implementazione instagram"
(slug gentle-meadow, 2026-10-21, modello beam-free), che ha scaricato
849 post salvati (556 video, 282 caroselli, 11 foto, 3052 file, 5,34 GB):

1. L'utente e' gia' loggato su Instagram nel browser (Safari su macOS).
2. La sessione viene importata dai cookie, mai da username/password:
   - singolo video/Reel: yt-dlp --cookies-from-browser <browser> "<URL>"
   - post salvati: instaloader --load-cookies <browser>, poi
     Profile.own_profile(...).get_saved_posts() e download dei media.
3. Nessuna password viene letta, chiesta o salvata da questo script.

Uso:
  python3 scripts/instagram_cookie_downloader.py "https://www.instagram.com/reel/<SHORTCODE>/"
  python3 scripts/instagram_cookie_downloader.py "<URL>" --browser chrome -o ~/Downloads/ig
  python3 scripts/instagram_cookie_downloader.py --check-cookies [--browser chrome]
  python3 scripts/instagram_cookie_downloader.py --saved --dry-run --limit 20
  python3 scripts/instagram_cookie_downloader.py --saved --limit 40 -o ~/Downloads/archivio_social
  python3 scripts/instagram_cookie_downloader.py --register-method

Dipendenze: yt-dlp (CLI), instaloader, browser_cookie3, requests, chromadb
(solo per --register-method). Interprete consigliato: python3 di sistema.
Fonti: github.com/yt-dlp/yt-dlp (--cookies-from-browser),
instaloader.github.io/cli-options.html (--load-cookies),
github.com/borisbabic/browser_cookie3,
script storico ~/agent_workspace/memory_vault/60_tools/python_library/instagram_saved_downloader.py
"""

import argparse
import hashlib
import http.client
import json
import subprocess
import sys
import time
import urllib.request
from pathlib import Path

http.client._MAXHEADERS = 10000  # fix necessario con le risposte API Instagram

CHROMA_DIR = str(Path(__file__).resolve().parent.parent / "database_vault" / "chroma")
OLLAMA_URL = "http://127.0.0.1:11434/api/embed"
EMBED_MODEL = "embeddinggemma-2:740m"
COLLECTION = "vault_instagram"
DOC_ID = "metodo-download-salvati-cookie-safari-2026-10-21"
DEFAULT_BROWSER = "chrome"  # Chrome: loggato e cookie leggibili; Safari richiede Accesso completo al disco
SUPPORTED_BROWSERS = ("safari", "chrome", "firefox", "edge", "brave", "chromium")
TAGS = "instagram, cookie, video-downloader, open-code"

METODO_TESTO = """Metodo verificato per scaricare video e post salvati di Instagram
con i cookie del browser, senza login da terminale e senza password.
Origine: sessione OpenCode 'Implementazione instagram' (slug gentle-meadow,
2026-10-21, modello beam-free). Risultato storico verificato su disco:
849 post salvati scaricati (556 video, 282 caroselli, 11 foto, 3052 file,
5,34 GB), stato in ~/Downloads/archivio_social/state/ig_done.txt e
ig_metadata.jsonl (849 record).

Principio: l'utente e' gia' loggato su Instagram nel browser (Safari di
default su macOS; usare --browser chrome|firefox|edge|brave se il login e'
in un altro browser). Lo script importa quella sessione dai cookie.

Singolo video/Reel:
  yt-dlp --cookies-from-browser safari "https://www.instagram.com/reel/<SHORTCODE>/"
  In LIA: python3 scripts/instagram_cookie_downloader.py "<URL>" [--browser X] [-o DIR]

Post salvati (metodo storico OpenCode):
  1. instaloader --load-cookies safari
     -> crea ~/.config/instaloader/session-<username>; output storico:
     'Cookies loaded successfully from safari. <username> has been
     successfully logged in.'
  2. Enumerazione: Profile.own_profile(instaloader.Instaloader).get_saved_posts()
  3. Dettaglio media: GET https://i.instagram.com/api/v1/media/{id}/info/
     con la sessione instaloader; download dei file (video_versions /
     image_versions2, carousel_media per i caroselli) con i cookie Safari
     via browser_cookie3.safari(domain_name='instagram.com').
  4. Fix necessario: http.client._MAXHEADERS = 10000.
  5. Lotti da 40 post / 1200 MB, pausa 1-2,2 s tra i post, resume tramite
     file di stato con gli id gia' completati; eventuale consegna sul
     telefono con adb push in /sdcard/Movies/ArchivioSocial/InstagramSaved/.
  In LIA: python3 scripts/instagram_cookie_downloader.py --saved [--limit N]
          [--dry-run] [-o DIR] [--browser X]

Errori da non ripetere:
  - NON usare instaloader --login / login da terminale: produce sessioni
    invalide, HTTP 401 ricorrenti e blocchi checkpoint.
  - Chrome non era loggato: i cookie vanno presi dal browser dove l'utente
    e' realmente loggato (nel caso storico, Safari).
  - Query GraphQL da script senza sessione browser: 'feedback_required'.
  - Safari su macOS puo' richiedere Accesso completo al disco per il
    terminale che legge i cookie. Senza quel permesso la lettura diretta
    dei cookie fallisce (PermissionError su Cookies.binarycookies): in
    quel caso riusare la sessione Instaloader gia' creata con
    --load-cookies in ~/.config/instaloader/session-<username>, che non
    richiede login ne' password.

Stato verificato 2026-12-01: il singolo video/Reel via yt-dlp con cookie
Chrome funziona (download reale riuscito). Il feed dei salvati via API
privata (feed/saved/posts) con la sola sessione web risponde invece
status 'fail' ('something went wrong') e web_profile_info risulta
'not-logged-in' nel contesto API: per i salvati in blocco serve una
sessione app valida, non ottenibile dai soli cookie web senza login.

Sicurezza: i cookie sono credenziali della sessione attiva; non esportarli,
non stamparne i valori, non commitarli. Nessuna password gestita dallo script.
Fonti: github.com/yt-dlp/yt-dlp (--cookies-from-browser),
instaloader.github.io/cli-options.html (--load-cookies, browser supportati:
Safari, Chrome, Chromium, Edge, Firefox, Brave, Opera, Vivaldi, Arc),
github.com/borisbabic/browser_cookie3.
Script LIA: scripts/instagram_cookie_downloader.py
Script storico: ~/agent_workspace/memory_vault/60_tools/python_library/instagram_saved_downloader.py
"""


def _cookie_loader(browser):
    import browser_cookie3

    loaders = {
        "safari": browser_cookie3.safari,
        "chrome": browser_cookie3.chrome,
        "firefox": browser_cookie3.firefox,
        "edge": browser_cookie3.edge,
        "brave": browser_cookie3.brave,
        "chromium": browser_cookie3.chromium,
    }
    return loaders[browser]


def _session_files():
    base = Path.home() / ".config" / "instaloader"
    if not base.exists():
        return []
    return sorted(p for p in base.glob("session-*")
                  if p.is_file() and ".bak" not in p.name)


def check_cookies(browser):
    """Verifica i cookie Instagram del browser senza stamparne i valori."""
    try:
        jar = _cookie_loader(browser)(domain_name="instagram.com")
    except PermissionError:
        sessions = [p.name for p in _session_files()]
        print(json.dumps({
            "browser": browser,
            "errore": "macOS nega la lettura dei cookie di Safari a questo "
                      "terminale (serve Accesso completo al disco)",
            "sessioni_instaloader_esistenti": sessions,
            "nota": "con una sessione esistente --saved funziona senza "
                    "rileggere i cookie del browser",
        }, ensure_ascii=False))
        return 0 if sessions else 2
    names = sorted({c.name for c in jar})
    print(json.dumps({
        "browser": browser,
        "cookie_instagram": len(names),
        "sessione_presente": "sessionid" in names,
        "cookie_nomi": names,
    }, ensure_ascii=False))
    return 0 if "sessionid" in names else 2


def download_video(url, browser, output_dir, dry_run=False):
    """Scarica un singolo video/Reel con yt-dlp e i cookie del browser."""
    cmd = ["yt-dlp", "--cookies-from-browser", browser, "--no-warnings"]
    if dry_run:
        cmd += ["--skip-download", "--print", "%(id)s %(title)s %(ext)s"]
    else:
        out = Path(output_dir).expanduser()
        out.mkdir(parents=True, exist_ok=True)
        cmd += ["-o", str(out / "%(uploader)s_%(id)s.%(ext)s")]
    cmd.append(url)
    print("[+] " + " ".join(cmd), flush=True)
    res = subprocess.run(cmd, capture_output=True, text=True)
    if res.stdout:
        print(res.stdout)
    if res.returncode != 0 and res.stderr:
        print(res.stderr[-2000:], file=sys.stderr)
    return res.returncode


def _load_instaloader(browser):
    """Crea un Instaloader con la sessione importata dai cookie del browser."""
    import instaloader
    from instaloader import Profile

    loader = instaloader.Instaloader(
        quiet=True, download_pictures=True, download_videos=True,
        download_video_thumbnails=False, save_metadata=False, compress_json=False,
    )
    try:
        jar = _cookie_loader(browser)(domain_name="instagram.com")
        session_cookies = {c.name: c.value for c in jar}
    except PermissionError:
        session_cookies = {}
    if "sessionid" in session_cookies:
        loader.context._session.cookies.update(session_cookies)
    else:
        # Recupero senza login: riusa la sessione gia' creata in passato
        # con 'instaloader --load-cookies <browser>' (metodo storico).
        sessions = _session_files()
        if not sessions:
            raise RuntimeError(
                f"Nessun cookie 'sessionid' Instagram leggibile da {browser} "
                "e nessuna sessione Instaloader esistente: apri Instagram "
                "nel browser (login li'), concedi al terminale Accesso "
                "completo al disco, poi esegui una volta: "
                f"instaloader --load-cookies {browser}"
            )
        username = sessions[0].name.replace("session-", "", 1)
        loader.load_session_from_file(username)
    profile = Profile.own_profile(loader.context)
    loader.context.username = profile.username
    return loader, profile


API_HEADERS = {
    "User-Agent": "Instagram 269.0.0.18.75 Android (26/8.0.0; 480dpi; "
                  "1080x1920; samsung; SM-G930F; herolte; samsung; en_US; "
                  "314665256)",
    "X-IG-App-ID": "1217981644879628",
    "X-IG-Capabilities": "3brTvw==",
    "X-IG-Connection-Type": "WIFI",
    "Accept-Language": "en-US",
}


def _best_url(item, video=True):
    versions = item.get("video_versions") if video else None
    if video and versions:
        best = max(versions, key=lambda v: ((v.get("width") or 0)
                                            * (v.get("height") or 0),
                                            v.get("bandwidth") or 0))
        return best.get("url")
    cands = ((item.get("image_versions2") or {}).get("candidates") or [])
    if cands:
        best = max(cands, key=lambda c: (c.get("width") or 0)
                       * (c.get("height") or 0))
        return best.get("url")
    return None


def saved_via_api(browser, output_dir, limit=0, dry_run=False, pause=1.5):
    """Salvati via API privata i.instagram.com (via storica, niente GraphQL).

    GraphQL da script viene bloccata da Instagram ('feedback_required');
    il metodo OpenCode del 2026-10-21 usava /api/v1/media/{id}/info/ e il
    feed dei salvati con la sessione da cookie. Qui: feed/saved/posts.
    """
    import requests

    jar = _cookie_loader(browser)(domain_name="instagram.com")
    cookies = {c.name: c.value for c in jar}
    if "sessionid" not in cookies:
        raise RuntimeError(f"Nessun 'sessionid' Instagram leggibile da {browser}")
    session = requests.Session()
    session.cookies.update(cookies)

    out = Path(output_dir).expanduser()
    state_dir = out / "state"
    state_dir.mkdir(parents=True, exist_ok=True)
    done_file = state_dir / "ig_done.txt"
    meta_file = state_dir / "ig_metadata.jsonl"
    done = set()
    if done_file.exists():
        done = {x.strip() for x in done_file.read_text().splitlines() if x.strip()}

    items, next_max = [], None
    while True:
        url = "https://i.instagram.com/api/v1/feed/saved/posts/"
        if next_max:
            url += f"?max_id={next_max}"
        r = session.get(url, headers=API_HEADERS, timeout=45)
        if r.status_code != 200:
            raise RuntimeError(f"Feed salvati HTTP {r.status_code}: "
                               f"{r.text[:200]}")
        data = r.json()
        for entry in data.get("items") or []:
            items.append(entry.get("media") or entry)
        next_max = data.get("next_max_id")
        if not next_max or (limit and len(items) >= limit):
            break

    todo = [m for m in items if str(m.get("id")) not in done]
    if limit:
        todo = todo[:limit]
    print(f"[+] Salvati via API {len(items)}, gia' fatti {len(done)}, "
          f"da fare {len(todo)}", flush=True)
    if dry_run:
        for m in todo:
            code = (m.get("code") or m.get("shortcode") or "?")
            print(f"  {code} video={bool(m.get('video_versions'))} "
                  f"owner={(m.get('user') or {}).get('username')}")
        return 0

    ok = 0
    for i, media in enumerate(todo, 1):
        mid = str(media.get("id"))
        code = media.get("code") or media.get("shortcode") or mid
        entries = media.get("carousel_media") or [media]
        files = []
        try:
            for n, entry in enumerate(entries, 1):
                is_video = bool(entry.get("video_versions"))
                file_url = _best_url(entry, video=is_video)
                if not file_url:
                    continue
                ext = ".mp4" if is_video else ".jpg"
                dest = out / (f"{code}_{n:02d}{ext}" if len(entries) > 1
                              else f"{code}{ext}")
                if not dest.exists():
                    with session.get(file_url, headers=API_HEADERS,
                                     cookies=cookies, stream=True,
                                     timeout=90) as resp:
                        resp.raise_for_status()
                        tmp = dest.with_suffix(dest.suffix + ".part")
                        with open(tmp, "wb") as f:
                            for chunk in resp.iter_content(256 * 1024):
                                if chunk:
                                    f.write(chunk)
                        tmp.replace(dest)
                files.append(dest.name)
            if not files:
                print(f"[{i}/{len(todo)}] {code} nessun media scaricabile")
                continue
            with open(meta_file, "a") as f:
                f.write(json.dumps({
                    "id": mid, "shortcode": code,
                    "owner": (media.get("user") or {}).get("username"),
                    "files": files,
                }, ensure_ascii=False) + "\n")
            with open(done_file, "a") as f:
                f.write(mid + "\n")
            ok += 1
            print(f"[{i}/{len(todo)}] {code} ok ({len(files)} file)", flush=True)
        except Exception as exc:
            print(f"[{i}/{len(todo)}] {code} ERRORE "
                  f"{type(exc).__name__}: {str(exc)[:200]}", flush=True)
        time.sleep(pause)
    print(f"[+] Completati {ok}/{len(todo)}; stato in {done_file}")
    return 0 if ok or not todo else 1


def download_saved(browser, output_dir, limit=0, dry_run=False, pause=1.5):
    """Scarica i post salvati (metodo OpenCode: cookie browser + get_saved_posts)."""
    try:
        loader, profile = _load_instaloader(browser)
    except Exception as exc:
        print(f"[!] Via Instaloader non disponibile ({type(exc).__name__}: "
              f"{str(exc)[:160]}); uso la via API storica.", flush=True)
        return saved_via_api(browser, output_dir, limit=limit,
                             dry_run=dry_run, pause=pause)
    out = Path(output_dir).expanduser()
    state_dir = out / "state"
    state_dir.mkdir(parents=True, exist_ok=True)
    done_file = state_dir / "ig_done.txt"
    meta_file = state_dir / "ig_metadata.jsonl"
    done = set()
    if done_file.exists():
        done = {x.strip() for x in done_file.read_text().splitlines() if x.strip()}

    try:
        saved = list(profile.get_saved_posts())
    except Exception as exc:
        print(f"[!] Enumerazione GraphQL bloccata ({type(exc).__name__}: "
              f"{str(exc)[:160]}); uso la via API storica.", flush=True)
        return saved_via_api(browser, output_dir, limit=limit,
                             dry_run=dry_run, pause=pause)
    todo = [p for p in saved if str(p.mediaid) not in done]
    if limit:
        todo = todo[:limit]
    print(f"[+] Salvati totali {len(saved)}, gia' fatti {len(done)}, da fare {len(todo)}",
          flush=True)
    if dry_run:
        for p in todo:
            print(f"  {p.shortcode} video={p.is_video} owner={p.owner_username}")
        return 0

    ok = 0
    for i, post in enumerate(todo, 1):
        target = out / post.shortcode
        try:
            loader.download_post(post, target=str(target))
            with open(meta_file, "a") as f:
                f.write(json.dumps({
                    "id": str(post.mediaid), "shortcode": post.shortcode,
                    "owner": post.owner_username, "is_video": post.is_video,
                    "date": post.date_utc.isoformat() if post.date_utc else None,
                }, ensure_ascii=False) + "\n")
            with open(done_file, "a") as f:
                f.write(str(post.mediaid) + "\n")
            ok += 1
            print(f"[{i}/{len(todo)}] {post.shortcode} ok", flush=True)
        except Exception as exc:  # continua col prossimo, come nel metodo storico
            print(f"[{i}/{len(todo)}] {post.shortcode} ERRORE "
                  f"{type(exc).__name__}: {str(exc)[:200]}", flush=True)
        time.sleep(pause)
    print(f"[+] Completati {ok}/{len(todo)}; stato in {done_file}")
    return 0 if ok or not todo else 1


def _embed(texts):
    payload = json.dumps({"model": EMBED_MODEL, "input": texts,
                          "keep_alive": "30m"}).encode()
    req = urllib.request.Request(OLLAMA_URL, data=payload,
                                 headers={"Content-Type": "application/json"},
                                 method="POST")
    with urllib.request.urlopen(req, timeout=600) as r:
        return json.loads(r.read().decode())["embeddings"]


def save_method_to_chroma():
    """Salva/aggiorna il metodo in ChromaDB (collezione vault_instagram)."""
    import chromadb

    client = chromadb.PersistentClient(path=CHROMA_DIR)
    col = client.get_or_create_collection(COLLECTION)
    before = col.count()
    vec = _embed([METODO_TESTO])
    col.upsert(
        documents=[METODO_TESTO],
        ids=[DOC_ID],
        embeddings=vec,
        metadatas=[{
            "tipo": "metodo_download",
            "tags": TAGS,
            "piattaforma": "instagram",
            "metodo": "cookie-browser-no-login-terminale",
            "browser_default": DEFAULT_BROWSER,
            "fonte": "opencode_ses_gentle-meadow_2026-10-21",
            "script": "scripts/instagram_cookie_downloader.py",
            "password_gestita": "no",
            "login_terminale": "no",
        }],
    )
    print(f"[+] Metodo salvato in ChromaDB '{COLLECTION}' id={DOC_ID} "
          f"(documenti {before} -> {col.count()})")
    return 0


def main():
    parser = argparse.ArgumentParser(
        description="Scarica video Instagram coi cookie del browser "
                    "(nessun login da terminale, nessuna password).")
    parser.add_argument("url", nargs="?", help="URL Instagram (reel/post/video)")
    parser.add_argument("--browser", default=DEFAULT_BROWSER,
                        choices=SUPPORTED_BROWSERS,
                        help=f"Browser con la sessione Instagram attiva "
                             f"(default: {DEFAULT_BROWSER})")
    parser.add_argument("-o", "--output", default="~/Downloads/instagram_cookie",
                        help="Cartella di destinazione (default: ~/Downloads/instagram_cookie)")
    parser.add_argument("--saved", action="store_true",
                        help="Scarica i post salvati dell'account (metodo OpenCode)")
    parser.add_argument("--limit", type=int, default=0,
                        help="Numero massimo di post salvati da elaborare (0 = tutti)")
    parser.add_argument("--dry-run", action="store_true",
                        help="Non scarica: elenca i salvati o estrae solo le info del video")
    parser.add_argument("--check-cookies", action="store_true",
                        help="Verifica i cookie Instagram del browser (senza valori)")
    parser.add_argument("--register-method", action="store_true",
                        help="Salva/aggiorna il metodo in ChromaDB (vault_instagram)")
    args = parser.parse_args()

    try:
        if args.register_method:
            return save_method_to_chroma()
        if args.check_cookies:
            return check_cookies(args.browser)
        if args.saved:
            return download_saved(args.browser, args.output,
                                  limit=args.limit, dry_run=args.dry_run)
        if not args.url:
            parser.error("serve un URL Instagram, oppure --saved / "
                         "--check-cookies / --register-method")
        return download_video(args.url, args.browser, args.output,
                              dry_run=args.dry_run)
    except Exception as exc:
        print(json.dumps({"error": f"{type(exc).__name__}: {exc}"},
                         ensure_ascii=False), file=sys.stderr)
        return 1


if __name__ == "__main__":
    sys.exit(main())
