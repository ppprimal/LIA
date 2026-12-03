#!/usr/bin/env python3
"""Indice locale dei post Instagram salvati.

Scopo: quando l'utente parla di "quel reel", "il post di tizio" o incolla un
link, LIA deve sapere esattamente di cosa si tratta. L'indice contiene i
metadati di tutti i salvati (autore, data, tipo, like, didascalia) e la
copertina in cache locale. I video interi NON vengono scaricati in blocco:
servono centinaia di MB/GB e per "capire il post" bastano didascalia e
copertina. Il download del media si fa solo su richiesta, per un singolo code.

Uso:
    python ig_index.py build --fetch            # aggiorna dal vivo (Playwright)
    python ig_index.py build --source posts.json
    python ig_index.py resolve <url|code> [--card] [--thumb]
    python ig_index.py search "claude code" [--limit 5] [--card]
    python ig_index.py thumb <code>
    python ig_index.py stats
"""

from __future__ import annotations

import argparse
import datetime as dt
import json
import os
import re
import sqlite3
import sys
import urllib.request
from pathlib import Path

APP_SUPPORT = Path.home() / "Library" / "Application Support" / "LIA"
DEFAULT_DB = Path(os.environ.get("LIA_IG_DB") or (APP_SUPPORT / "ig_saved.sqlite"))
THUMB_DIR = Path(os.environ.get("LIA_IG_THUMBS") or (APP_SUPPORT / "ig_thumbs"))
MEDIA_DIR = Path(os.environ.get("LIA_IG_MEDIA") or (APP_SUPPORT / "ig_media"))
UA = "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36"

SHORTCODE_RE = re.compile(
    r"(?:instagram\.com/(?:p|reel|reels|tv)/|^ig:)([A-Za-z0-9_-]{5,})", re.IGNORECASE
)
BARE_CODE_RE = re.compile(r"^[A-Za-z0-9_-]{11}$")

MEDIA_TYPE_LABEL = {1: "immagine", 2: "video", 8: "carosello"}


# ---------------------------------------------------------------------------
# Schema
# ---------------------------------------------------------------------------


def db_path() -> Path:
    return Path(os.environ.get("LIA_IG_DB") or DEFAULT_DB)


def connect(path: Path | None = None) -> sqlite3.Connection:
    p = Path(path or db_path())
    p.parent.mkdir(parents=True, exist_ok=True)
    conn = sqlite3.connect(str(p))
    conn.row_factory = sqlite3.Row
    # Migrazione leggera per DB creati da versioni precedenti.
    try:
        cols = {r[1] for r in conn.execute("PRAGMA table_info(posts)").fetchall()}
    except sqlite3.OperationalError:
        cols = set()
    if cols and "product_type" not in cols:
        conn.execute("ALTER TABLE posts ADD COLUMN product_type TEXT")
    if cols and "play_count" not in cols:
        conn.execute("ALTER TABLE posts ADD COLUMN play_count INTEGER")
    conn.commit()
    conn.executescript(
        """
        CREATE TABLE IF NOT EXISTS posts (
            code         TEXT PRIMARY KEY,
            pk           TEXT,
            media_type   INTEGER,
            product_type TEXT,
            taken_at     INTEGER,
            owner        TEXT,
            caption      TEXT,
            like_count   INTEGER,
            play_count   INTEGER,
            thumb_url    TEXT,
            video_url    TEXT,
            indexed_at   INTEGER
        );
        CREATE INDEX IF NOT EXISTS idx_posts_taken_at ON posts(taken_at DESC);
        CREATE INDEX IF NOT EXISTS idx_posts_owner ON posts(owner);
        CREATE INDEX IF NOT EXISTS idx_posts_media_type ON posts(media_type);
        CREATE VIRTUAL TABLE IF NOT EXISTS posts_fts USING fts5(
            code UNINDEXED, caption, owner, tokenize='unicode61 remove_diacritics 2'
        );
        """
    )
    return conn


def permalink(code: str) -> str:
    return f"https://www.instagram.com/p/{code}/"


# ---------------------------------------------------------------------------
# Build
# ---------------------------------------------------------------------------


def ingest(conn: sqlite3.Connection, posts: list[dict]) -> int:
    """Upsert dei post e ricostruzione dell'indice full-text."""
    now = int(dt.datetime.now().timestamp())
    rows = []
    for p in posts:
        code = (p or {}).get("code")
        if not code:
            continue
        rows.append(
            (
                code,
                p.get("pk"),
                p.get("media_type"),
                p.get("product_type"),
                p.get("taken_at"),
                p.get("owner"),
                (p.get("caption") or "")[:4000],
                p.get("like_count"),
                p.get("play_count"),
                p.get("thumb"),
                p.get("video_url"),
                now,
            )
        )
    if not rows:
        return 0
    conn.executemany(
        """
        INSERT INTO posts (code, pk, media_type, product_type, taken_at, owner, caption,
                           like_count, play_count, thumb_url, video_url, indexed_at)
        VALUES (?,?,?,?,?,?,?,?,?,?,?,?)
        ON CONFLICT(code) DO UPDATE SET
            pk=excluded.pk,
            media_type=excluded.media_type,
            product_type=COALESCE(excluded.product_type, posts.product_type),
            taken_at=excluded.taken_at,
            owner=COALESCE(excluded.owner, posts.owner),
            caption=CASE WHEN length(excluded.caption) > 0 THEN excluded.caption ELSE posts.caption END,
            like_count=excluded.like_count,
            play_count=COALESCE(excluded.play_count, posts.play_count),
            thumb_url=COALESCE(excluded.thumb_url, posts.thumb_url),
            video_url=COALESCE(excluded.video_url, posts.video_url),
            indexed_at=excluded.indexed_at
        """,
        rows,
    )
    conn.commit()
    rebuild_fts(conn)
    return len(rows)


def rebuild_fts(conn: sqlite3.Connection) -> None:
    conn.execute("DELETE FROM posts_fts")
    conn.execute(
        "INSERT INTO posts_fts (code, caption, owner) SELECT code, COALESCE(caption,''), COALESCE(owner,'') FROM posts"
    )
    conn.commit()


def build_from_source(source: str) -> int:
    data = json.loads(Path(source).read_text())
    if isinstance(data, dict):
        data = data.get("posts") or data.get("items") or []
    conn = connect()
    try:
        return ingest(conn, data)
    finally:
        conn.close()


def build_from_fetch(max_pages: int = 80) -> int:
    sys.path.insert(0, str(Path(__file__).resolve().parent))
    from ig_web_saved import fetch_saved  # import locale, richiede Playwright

    posts = fetch_saved(max_pages=max_pages)
    conn = connect()
    try:
        return ingest(conn, posts)
    finally:
        conn.close()


# ---------------------------------------------------------------------------
# Resolve / search
# ---------------------------------------------------------------------------


def extract_shortcodes(text: str) -> list[str]:
    """Estrae gli shortcode da link Instagram (o da `ig:CODE`)."""
    out: list[str] = []
    for m in SHORTCODE_RE.finditer(text or ""):
        code = m.group(1)
        if code not in out:
            out.append(code)
    return out


def extract_code(ref: str) -> str | None:
    ref = (ref or "").strip()
    codes = extract_shortcodes(ref)
    if codes:
        return codes[0]
    if BARE_CODE_RE.match(ref):
        return ref
    return None


def resolve(conn: sqlite3.Connection, ref: str) -> dict | None:
    code = extract_code(ref)
    if not code:
        return None
    row = conn.execute("SELECT * FROM posts WHERE code = ?", (code,)).fetchone()
    if not row:
        return None
    return dict(row)


def _fts_query(q: str, mode: str = "AND") -> str:
    tokens = re.findall(r"[0-9A-Za-zÀ-ÿ_]+", q or "")
    if not tokens:
        return ""
    joiner = f" {mode} "
    return joiner.join(f'"{t}"' for t in tokens)


def search(
    conn: sqlite3.Connection,
    query: str,
    limit: int = 10,
    owner: str | None = None,
    media_type: int | None = None,
    days: int | None = None,
) -> list[dict]:
    expr = _fts_query(query, "AND")
    if not expr:
        return []
    sql = [
        "SELECT p.* FROM posts_fts f JOIN posts p ON p.code = f.code",
        "WHERE posts_fts MATCH ?",
    ]
    params: list = [expr]
    if owner:
        sql.append("AND lower(p.owner) = lower(?)")
        params.append(owner.lstrip("@"))
    if media_type:
        sql.append("AND p.media_type = ?")
        params.append(media_type)
    if days:
        sql.append("AND p.taken_at >= ?")
        params.append(int(dt.datetime.now().timestamp()) - days * 86400)
    sql.append("ORDER BY p.taken_at DESC LIMIT ?")
    params.append(max(1, min(100, limit)))
    rows = [dict(r) for r in conn.execute(" ".join(sql), params)]
    if rows:
        return rows
    # Fallback OR: utente che ricorda solo una parola della didascalia.
    expr_or = _fts_query(query, "OR")
    if expr_or == expr:
        return []
    params[0] = expr_or
    return [dict(r) for r in conn.execute(" ".join(sql), params)]


# ---------------------------------------------------------------------------
# Formattazione per il modello
# ---------------------------------------------------------------------------


def _date(ts) -> str:
    try:
        return dt.datetime.fromtimestamp(int(ts)).strftime("%Y-%m-%d")
    except (TypeError, ValueError, OSError):
        return "data non disponibile"


def card(post: dict, max_caption: int = 700) -> str:
    """Blocco compatto e leggibile da mettere nel prompt del modello."""
    code = post.get("code") or ""
    tipo = MEDIA_TYPE_LABEL.get(post.get("media_type"), "sconosciuto")
    owner = post.get("owner")
    autore = f"@{owner}" if owner else "autore non disponibile"
    caption = (post.get("caption") or "").strip().replace("\r", "")
    if len(caption) > max_caption:
        caption = caption[:max_caption].rstrip() + " […]"
    like = post.get("like_count")
    play = post.get("play_count")
    prod = post.get("product_type")
    tipo_extra = f" ({prod})" if prod else ""
    righe = [
        f"Post Instagram {code} — {permalink(code)}",
        f"Autore: {autore} | Tipo: {tipo}{tipo_extra} | Data: {_date(post.get('taken_at'))}"
        + (f" | Like: {like}" if like is not None else "")
        + (f" | Visualizzazioni: {play}" if play is not None else ""),
        f"Didascalia: {caption or '(nessuna didascalia)'}",
    ]
    if post.get("video_url"):
        righe.append("Media: video disponibile per il download su richiesta")
    return "\n".join(righe)


def context_block(posts: list[dict], max_caption: int = 700) -> str:
    if not posts:
        return ""
    parti = ["CONTESTO INSTAGRAM (post salvati, dati locali verificati):"]
    for i, p in enumerate(posts, 1):
        parti.append(f"\n[{i}] " + card(p, max_caption=max_caption))
    return "\n".join(parti)


# ---------------------------------------------------------------------------
# Media (solo su richiesta, un post alla volta)
# ---------------------------------------------------------------------------


def _download(url: str, dest: Path) -> Path | None:
    if not url:
        return None
    if dest.exists() and dest.stat().st_size > 0:
        return dest
    dest.parent.mkdir(parents=True, exist_ok=True)
    req = urllib.request.Request(url, headers={"User-Agent": UA})
    with urllib.request.urlopen(req, timeout=30) as resp:
        data = resp.read()
    if not data:
        return None
    tmp = dest.with_suffix(dest.suffix + ".part")
    tmp.write_bytes(data)
    tmp.replace(dest)
    return dest


def thumb(conn: sqlite3.Connection, code: str) -> Path | None:
    row = conn.execute("SELECT thumb_url FROM posts WHERE code = ?", (code,)).fetchone()
    if not row:
        return None
    return _download(row["thumb_url"], THUMB_DIR / f"{code}.jpg")


def media(conn: sqlite3.Connection, code: str) -> Path | None:
    """Scarica il media del singolo post: video se presente, altrimenti copertina."""
    row = conn.execute(
        "SELECT thumb_url, video_url, media_type FROM posts WHERE code = ?", (code,)
    ).fetchone()
    if not row:
        return None
    if row["video_url"]:
        return _download(row["video_url"], MEDIA_DIR / f"{code}.mp4")
    return _download(row["thumb_url"], MEDIA_DIR / f"{code}.jpg")


def stats(conn: sqlite3.Connection) -> dict:
    total = conn.execute("SELECT COUNT(*) c FROM posts").fetchone()["c"]
    per_tipo = {
        MEDIA_TYPE_LABEL.get(r["media_type"], str(r["media_type"])): r["c"]
        for r in conn.execute("SELECT media_type, COUNT(*) c FROM posts GROUP BY media_type")
    }
    ultimo = conn.execute("SELECT MAX(taken_at) m FROM posts").fetchone()["m"]
    return {
        "db": str(db_path()),
        "totale": total,
        "per_tipo": per_tipo,
        "ultimo_post": _date(ultimo) if ultimo else None,
        "copertine_cache": len(list(THUMB_DIR.glob("*.jpg"))) if THUMB_DIR.exists() else 0,
    }


# ---------------------------------------------------------------------------
# CLI
# ---------------------------------------------------------------------------


def main(argv: list[str] | None = None) -> int:
    ap = argparse.ArgumentParser(description="Indice locale dei salvati Instagram")
    sub = ap.add_subparsers(dest="cmd", required=True)

    b = sub.add_parser("build", help="costruisce/aggiorna l'indice")
    b.add_argument("--source", help="manifest JSON già scaricato")
    b.add_argument("--fetch", action="store_true", help="scarica dal vivo con Playwright")
    b.add_argument("--max-pages", type=int, default=80)

    r = sub.add_parser("resolve", help="risolve un link o code in metadati")
    r.add_argument("ref")
    r.add_argument("--card", action="store_true", help="output testuale per il prompt")
    r.add_argument("--thumb", action="store_true", help="scarica anche la copertina")

    s = sub.add_parser("search", help="cerca nelle didascalie e negli autori")
    s.add_argument("query")
    s.add_argument("--limit", type=int, default=10)
    s.add_argument("--owner")
    s.add_argument("--type", type=int, choices=[1, 2, 8])
    s.add_argument("--days", type=int)
    s.add_argument("--card", action="store_true")

    t = sub.add_parser("thumb", help="scarica la copertina di un post")
    t.add_argument("code")

    m = sub.add_parser("media", help="scarica il media di un singolo post")
    m.add_argument("code")

    sub.add_parser("stats", help="conteggi indice")

    args = ap.parse_args(argv)

    if args.cmd == "build":
        if args.fetch:
            n = build_from_fetch(max_pages=args.max_pages)
        elif args.source:
            n = build_from_source(args.source)
        else:
            print("serve --fetch oppure --source", file=sys.stderr)
            return 2
        print(json.dumps({"ok": True, "post_indicizzati": n, "db": str(db_path())}))
        return 0

    conn = connect()
    try:
        if args.cmd == "resolve":
            post = resolve(conn, args.ref)
            if not post:
                print(json.dumps({"ok": False, "errore": "post non presente nell'indice", "ref": args.ref}))
                return 1
            if args.thumb:
                p = thumb(conn, post["code"])
                post["thumb_path"] = str(p) if p else None
            if args.card:
                print(card(post))
            else:
                post["permalink"] = permalink(post["code"])
                print(json.dumps(post, ensure_ascii=False, indent=1))
            return 0

        if args.cmd == "search":
            posts = search(
                conn, args.query, limit=args.limit, owner=args.owner,
                media_type=args.type, days=args.days,
            )
            if args.card:
                print(context_block(posts))
            else:
                for p in posts:
                    print(json.dumps({
                        "code": p["code"], "owner": p["owner"], "media_type": p["media_type"],
                        "data": _date(p["taken_at"]), "caption": (p["caption"] or "")[:160],
                    }, ensure_ascii=False))
            return 0 if posts else 1

        if args.cmd == "thumb":
            p = thumb(conn, extract_code(args.code) or args.code)
            print(json.dumps({"ok": bool(p), "path": str(p) if p else None}))
            return 0 if p else 1

        if args.cmd == "media":
            p = media(conn, extract_code(args.code) or args.code)
            print(json.dumps({"ok": bool(p), "path": str(p) if p else None}))
            return 0 if p else 1

        if args.cmd == "stats":
            print(json.dumps(stats(conn), ensure_ascii=False, indent=1))
            return 0
    finally:
        conn.close()
    return 2


if __name__ == "__main__":
    raise SystemExit(main())
