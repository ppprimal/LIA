#!/usr/bin/env python3
"""Stato Chroma di LIA: conta tutte le collezioni su ogni store noto.

Output stdout: JSON {"generatedAt","stores","collections","totals","errors"}.
Sola lettura: apre chroma.sqlite3 in modalita' ro (nessun avvio di client,
nessuna scrittura). I conteggi coincidono con Collection.count() dell'API Chroma.
"""
import json
import os
import sqlite3
import sys
from datetime import datetime, timezone

LIA_ROOT = "/Users/apple/Desktop/LIA"
DEFAULT_ROOTS = [
    {"store": "vault", "path": os.path.join(LIA_ROOT, "database_vault", "chroma")},
    {"store": "sessions", "path": os.path.join(LIA_ROOT, "database_sessions", "chroma")},
    {"store": "skills", "path": os.path.join(LIA_ROOT, "database_skills", "chroma")},
    {"store": "scripts", "path": os.path.join(LIA_ROOT, "database_scripts", "chroma")},
]

COUNT_SQL = """
SELECT c.name, COUNT(DISTINCT e.id)
FROM collections c
LEFT JOIN segments s ON s.collection = c.id AND s.scope = 'METADATA'
LEFT JOIN embeddings e ON e.segment_id = s.id
GROUP BY c.id
ORDER BY c.name
"""


def roots_from_input():
    """Opzionale: {"roots":[{"store":"x","path":"/y"}, ...]} su stdin."""
    try:
        raw = sys.stdin.read() if not sys.stdin.isatty() else ""
        data = json.loads(raw) if raw.strip() else {}
    except Exception:
        data = {}
    roots = data.get("roots") if isinstance(data, dict) else None
    if not isinstance(roots, list) or not roots:
        extra = os.environ.get("LIA_CHROMA_ROOTS", "")
        roots = [p for p in extra.split(":") if p.strip()]
    if not roots:
        return DEFAULT_ROOTS
    out = []
    for item in roots:
        if isinstance(item, str):
            out.append({"store": os.path.basename(os.path.normpath(item)), "path": item})
        elif isinstance(item, dict) and item.get("path"):
            out.append({"store": item.get("store") or os.path.basename(os.path.normpath(item["path"])),
                        "path": item["path"]})
    return out or DEFAULT_ROOTS


def count_collections(path):
    db = os.path.join(path, "chroma.sqlite3")
    if not os.path.isfile(db):
        raise FileNotFoundError("chroma.sqlite3 assente")
    conn = sqlite3.connect("file:" + db + "?mode=ro", uri=True, timeout=10)
    try:
        return [(name, int(count)) for name, count in conn.execute(COUNT_SQL)]
    finally:
        conn.close()


def main():
    errors = []
    stores = []
    collections = []
    for root in roots_from_input():
        name = str(root["store"])
        path = str(root["path"])
        entry = {"store": name, "path": path, "available": False, "collections": [], "error": None}
        try:
            rows = count_collections(path)
            entry["available"] = True
            for col_name, count in rows:
                item = {"store": name, "name": col_name, "count": count}
                entry["collections"].append(item)
                collections.append(item)
        except Exception as exc:
            entry["error"] = str(exc)[:300]
            errors.append({"store": name, "path": path, "error": entry["error"]})
        stores.append(entry)

    result = {
        "generatedAt": datetime.now(timezone.utc).isoformat(),
        "stores": stores,
        "collections": collections,
        "totals": {
            "stores": len(stores),
            "storesAvailable": sum(1 for s in stores if s["available"]),
            "collections": len(collections),
            "documents": sum(c["count"] for c in collections),
        },
        "errors": errors,
    }
    sys.stdout.write(json.dumps(result, ensure_ascii=False))


if __name__ == "__main__":
    main()
