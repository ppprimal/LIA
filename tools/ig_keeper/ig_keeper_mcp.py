#!/usr/bin/env python3
"""MCP server wrapper for IG Keeper.

Exposes three tools via the Model Context Protocol:
- ig_session_status: check if the saved Instagram session is valid
- ig_download_saved: download saved posts (one conservative chunk)
- ig_push_phone: push new media to phone via ADB

Communicates via STDIO using JSON-RPC 2.0 protocol.
Implements full MCP handshake: initialize, notifications/initialized, ping, tools/list, tools/call.
"""

import json
import sys
import os

# Add the ig_keeper module path
sys.path.insert(0, "/Users/apple/Desktop/LIA/tools/ig_keeper")

from ig_keeper import session_status, download_saved, push_phone
from ig_web_saved import import_cookies, fetch_saved, check_session, write_manifest, DEFAULT_STATE
import ig_index


def _send(obj):
    """Scrive un oggetto JSON-RPC su stdout."""
    sys.stdout.write(json.dumps(obj) + "\n")
    sys.stdout.flush()


def _handle_initialize(request):
    """Risponde a initialize con protocolVersion, capabilities e serverInfo."""
    id_ = request.get("id")
    _send({
        "jsonrpc": "2.0",
        "id": id_,
        "result": {
            "protocolVersion": "2024-11-05",
            "capabilities": {
                "tools": {},
            },
            "serverInfo": {
                "name": "ig-keeper-mcp",
                "version": "1.0.0",
            },
        },
    })


def _handle_initialized(request):
    """notifications/initialized: nessuna risposta richiesta."""
    pass


def _handle_ping(request):
    """Risponde a ping con risultato vuoto."""
    id_ = request.get("id")
    _send({
        "jsonrpc": "2.0",
        "id": id_,
        "result": {},
    })


def _handle_tools_list(request):
    """Lista i tool disponibili."""
    id_ = request.get("id")
    tools = [
        {
            "name": "ig_session_status",
            "description": "Verifica lo stato della sessione Instagram salvata. Restituisce {valida: bool, motivo, ultimo_check}. Mai login automatizzato.",
        },
        {
            "name": "ig_download_saved",
            "description": "Scarica i post salvati Instagram in una tranche conservativa. Output: {scaricati, shortcode[], mb, blocco_esatto}. UN solo tentativo; su 401/'Login required': STOP.",
        },
        {
            "name": "ig_push_phone",
            "description": "Spinge i media nuovi su /sdcard/Pictures/IA/ su telefono Android via ADB. Verifica conteggi dopo il push.",
        },
        {
            "name": "ig_saved_web",
            "description": "Enumera TUTTI i post salvati usando i cookie di Chrome (endpoint interno, paginazione completa). Args: max_pages (default 80), out (JSON), manifest (JSONL). Output: {ok, count, out}.",
        },
        {
            "name": "ig_cookies_import",
            "description": "Reimporta i cookie Instagram da Chrome nello storage_state di LIA (chmod 600). Usare quando la sessione scade e l'utente ha riaperto Instagram in Chrome.",
        },
        {
            "name": "ig_saved_status",
            "description": "Verifica se i cookie Chrome permettono ancora di accedere ai salvati. Output: {valida, motivo}.",
        },
        {
            "name": "ig_resolve",
            "description": "Risolvi un link o code Instagram in metadati locali (autore, data, tipo, didascalia). Args: ref (URL o code), card (bool, default false). Output: metadati o card testuale.",
        },
        {
            "name": "ig_search",
            "description": "Cerca nei post Instagram salvati (didascalia + autore). Args: query, limit, owner, type (1/2/8), days, card. Output: lista compatta.",
        },
        {
            "name": "ig_thumb",
            "description": "Scarica la copertina di un post Instagram nel cache locale. Args: code. Output: {ok, path}.",
        },
        {
            "name": "ig_media",
            "description": "Scarica il media di un singolo post (video se presente, altrimenti copertina). Solo su richiesta. Args: code. Output: {ok, path}.",
        },
        {
            "name": "ig_index_stats",
            "description": "Conteggi dell'indice locale dei salvati Instagram. Output: {totale, per_tipo, ultimo_post, copertine_cache}.",
        },
        {
            "name": "ig_index_build",
            "description": "Aggiorna l'indice locale. Args: source (path JSON) oppure fetch (bool). Output: {ok, post_indicizzati}.",
        },
    ]
    _send({
        "jsonrpc": "2.0",
        "id": id_,
        "result": {"tools": tools},
    })


def _handle_tools_call(request):
    """Esegue una chiamata a un tool."""
    id_ = request.get("id")
    params = request.get("params", {})
    name = params.get("name")
    args = params.get("arguments", {})

    if name == "ig_session_status":
        result = session_status()
        clean = {
            "valida": result.get("valida"),
            "motivo": result.get("motivo"),
            "ultimo_check": result.get("ultimo_check"),
        }
        _send({
            "jsonrpc": "2.0",
            "id": id_,
            "result": {"content": [{"type": "text", "text": json.dumps(clean, ensure_ascii=False)}]},
        })

    elif name == "ig_download_saved":
        count = args.get("count", 40)
        staging = args.get("staging", True)
        result = download_saved(count=count, staging=staging)
        clean = {
            "scaricati": result.get("scaricati"),
            "shortcode": result.get("shortcode", []),
            "mb": result.get("mb"),
            "blocco_esatto": result.get("blocco_esatto"),
        }
        _send({
            "jsonrpc": "2.0",
            "id": id_,
            "result": {"content": [{"type": "text", "text": json.dumps(clean, ensure_ascii=False)}]},
        })

    elif name == "ig_saved_web":
        max_pages = int(args.get("max_pages", 80))
        out = args.get("out") or "/Users/apple/Desktop/LIA/tmp/ig_saved.json"
        manifest = args.get("manifest")
        posts = fetch_saved(max_pages=max_pages)
        from pathlib import Path
        Path(out).parent.mkdir(parents=True, exist_ok=True)
        Path(out).write_text(json.dumps(posts, ensure_ascii=False, indent=2), encoding="utf-8")
        if manifest:
            write_manifest(posts, Path(manifest))
        _send({
            "jsonrpc": "2.0",
            "id": id_,
            "result": {"content": [{"type": "text", "text": json.dumps({"ok": True, "count": len(posts), "out": out}, ensure_ascii=False)}]},
        })

    elif name == "ig_cookies_import":
        result = import_cookies()
        _send({
            "jsonrpc": "2.0",
            "id": id_,
            "result": {"content": [{"type": "text", "text": json.dumps(result, ensure_ascii=False)}]},
        })

    elif name == "ig_saved_status":
        result = check_session(DEFAULT_STATE)
        _send({
            "jsonrpc": "2.0",
            "id": id_,
            "result": {"content": [{"type": "text", "text": json.dumps(result, ensure_ascii=False)}]},
        })

    elif name == "ig_resolve":
        ref = args.get("ref") or args.get("url") or args.get("code")
        card = bool(args.get("card", False))
        thumb = bool(args.get("thumb", False))
        conn = ig_index.connect()
        try:
            post = ig_index.resolve(conn, ref)
            if not post:
                payload = {"ok": False, "errore": "post non presente nell'indice", "ref": ref}
                text = json.dumps(payload, ensure_ascii=False)
            elif card:
                if thumb:
                    p = ig_index.thumb(conn, post["code"])
                    post["thumb_path"] = str(p) if p else None
                text = ig_index.card(post)
            else:
                post["permalink"] = ig_index.permalink(post["code"])
                if thumb:
                    p = ig_index.thumb(conn, post["code"])
                    post["thumb_path"] = str(p) if p else None
                text = json.dumps(post, ensure_ascii=False)
        finally:
            conn.close()
        _send({"jsonrpc": "2.0", "id": id_, "result": {"content": [{"type": "text", "text": text}]}})

    elif name == "ig_search":
        conn = ig_index.connect()
        try:
            posts = ig_index.search(
                conn, args.get("query", ""),
                limit=int(args.get("limit", 10)),
                owner=args.get("owner"),
                media_type=args.get("type"),
                days=args.get("days"),
            )
            if args.get("card"):
                text = ig_index.context_block(posts)
            else:
                text = json.dumps([
                    {"code": p["code"], "owner": p["owner"], "media_type": p["media_type"],
                     "data": ig_index._date(p["taken_at"]), "caption": (p["caption"] or "")[:160]}
                    for p in posts
                ], ensure_ascii=False)
        finally:
            conn.close()
        _send({"jsonrpc": "2.0", "id": id_, "result": {"content": [{"type": "text", "text": text}]}})

    elif name == "ig_thumb":
        code = ig_index.extract_code(args.get("code", "")) or args.get("code", "")
        conn = ig_index.connect()
        try:
            p = ig_index.thumb(conn, code)
        finally:
            conn.close()
        _send({"jsonrpc": "2.0", "id": id_, "result": {"content": [{"type": "text", "text": json.dumps({"ok": bool(p), "path": str(p) if p else None}, ensure_ascii=False)}]}})

    elif name == "ig_media":
        code = ig_index.extract_code(args.get("code", "")) or args.get("code", "")
        conn = ig_index.connect()
        try:
            p = ig_index.media(conn, code)
        finally:
            conn.close()
        _send({"jsonrpc": "2.0", "id": id_, "result": {"content": [{"type": "text", "text": json.dumps({"ok": bool(p), "path": str(p) if p else None}, ensure_ascii=False)}]}})

    elif name == "ig_index_stats":
        conn = ig_index.connect()
        try:
            s = ig_index.stats(conn)
        finally:
            conn.close()
        _send({"jsonrpc": "2.0", "id": id_, "result": {"content": [{"type": "text", "text": json.dumps(s, ensure_ascii=False)}]}})

    elif name == "ig_index_build":
        source = args.get("source")
        fetch = bool(args.get("fetch", False))
        max_pages = int(args.get("max_pages", 80))
        if fetch:
            n = ig_index.build_from_fetch(max_pages=max_pages)
        elif source:
            n = ig_index.build_from_source(source)
        else:
            _send({"jsonrpc": "2.0", "id": id_, "error": {"code": -32602, "message": "serve source o fetch=true"}})
            return
        _send({"jsonrpc": "2.0", "id": id_, "result": {"content": [{"type": "text", "text": json.dumps({"ok": True, "post_indicizzati": n, "db": str(ig_index.db_path())}, ensure_ascii=False)}]}})

    elif name == "ig_push_phone":
        staging = args.get("staging", True)
        result = push_phone(staging=staging)
        clean = {
            "trasferiti": result.get("trasferiti"),
            "conteggio_phone": result.get("conteggio_phone"),
            "mb": result.get("mb"),
            "verifica": result.get("verifica"),
        }
        _send({
            "jsonrpc": "2.0",
            "id": id_,
            "result": {"content": [{"type": "text", "text": json.dumps(clean, ensure_ascii=False)}]},
        })

    else:
        _send({
            "jsonrpc": "2.0",
            "error": {"code": -32601, "message": f"Tool '{name}' non trovato"},
            "id": id_,
        })


def run():
    """Main loop: read JSON-RPC requests from stdin, execute, write to stdout."""
    for line in sys.stdin:
        line = line.strip()
        if not line:
            continue
        try:
            request = json.loads(line)
            method = request.get("method")
            params = request.get("params", {})
            id_ = request.get("id")

            if method == "initialize":
                _handle_initialize(request)

            elif method == "notifications/initialized":
                _handle_initialized(request)

            elif method == "ping":
                _handle_ping(request)

            elif method == "tools/list":
                _handle_tools_list(request)

            elif method == "tools/call":
                _handle_tools_call(request)

            else:
                _send({
                    "jsonrpc": "2.0",
                    "error": {"code": -32601, "message": f"Metodo '{method}' non trovato"},
                    "id": id_,
                })

        except json.JSONDecodeError:
            # Ignora linee non-json (keep-alive etc.)
            pass
        except Exception as e:
            _send({
                "jsonrpc": "2.0",
                "error": {"code": -32603, "message": f"Errore interno: {str(e)}"},
                "id": request.get("id") if 'request' in locals() else None,
            })


if __name__ == "__main__":
    run()