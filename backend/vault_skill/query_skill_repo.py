#!/usr/bin/env python3
"""Query vault_skill_repo Chroma collection for skill/repo documents.
Stdin JSON: {"prompt": "...", "k": 5}
Stdout JSON: {"risultati": [{"testo": "...", "tipo": "skill|repo", "nome": "...", "percorso": "...", "distanza": 0.123}]}
Errori: {"errore": "..."} exit 0 (fail-open per non bloccare il caller)
"""
import json
import sys
import os

sys.path.insert(0, "/Users/apple/Desktop/LIA/database_sessions")
from store_sessions import embed

CHROMA_DIR = "/Users/apple/Desktop/LIA/database_vault/chroma"
COLLECTION = "vault_skill_repo"

def main():
    try:
        raw = sys.stdin.read()
        if not raw.strip():
            print(json.dumps({"errore": "stdin vuoto"}))
            return 0
        payload = json.loads(raw)
    except json.JSONDecodeError as e:
        print(json.dumps({"errore": f"JSON invalido: {e}"}))
        return 0

    prompt = payload.get("prompt", "").strip()
    k = payload.get("k", 5)
    if not isinstance(k, int) or k <= 0:
        k = 5
    if k > 50:
        k = 50

    if not prompt:
        print(json.dumps({"errore": "prompt richiesto"}))
        return 0

    try:
        import chromadb
        client = chromadb.PersistentClient(path=CHROMA_DIR)
        col = client.get_or_create_collection(COLLECTION)
        if col.count() == 0:
            print(json.dumps({"risultati": []}))
            return 0

        query_vec = embed(prompt)
        n_results = min(k, col.count())
        res = col.query(
            query_embeddings=[query_vec],
            n_results=n_results,
            include=["documents", "metadatas", "distances"]
        )

        risultati = []
        docs = (res.get("documents") or [[]])[0]
        metas = (res.get("metadatas") or [[]])[0]
        dists = (res.get("distances") or [[]])[0]
        for doc, meta, dist in zip(docs, metas, dists):
            if not isinstance(meta, dict):
                continue
            risultati.append({
                "testo": doc or "",
                "tipo": meta.get("tipo", ""),
                "nome": meta.get("nome", ""),
                "percorso": meta.get("percorso", ""),
                "distanza": float(dist) if dist is not None else 0.0
            })

        print(json.dumps({"risultati": risultati}, ensure_ascii=False))
        return 0
    except Exception as e:
        print(json.dumps({"errore": str(e)}))
        return 0

if __name__ == "__main__":
    try:
        sys.exit(main())
    except SystemExit:
        raise
    except Exception as e:
        print(json.dumps({"errore": str(e)}))
        sys.exit(0)
