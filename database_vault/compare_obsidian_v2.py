#!/usr/bin/env python3
"""Tranche 3.2: confronto qualita vault_obsidian_canonico vs vault_obsidian_v2.

Interroga entrambe le collezioni con le 3 query del workorder, top-3, riportando
distanze e canonical_id. Scrive .handoffs/obsidian_v2_confronto.json.
Sola lettura: nessuna scrittura su Chroma.
"""
import json
import os
import sys
import urllib.request
from datetime import datetime, timezone

os.environ.setdefault("ANONYMIZED_TELEMETRY", "False")
os.environ.setdefault("CHROMA_TELEMETRY_ENABLED", "False")
sys.path.insert(0, "/Users/apple/Desktop/LIA/database_vault")
import chromadb

CHROMA_DIR = "/Users/apple/Desktop/LIA/database_vault/chroma"
MODEL = "embeddinggemma-2:740m"
OLLAMA_URL = "http://127.0.0.1:11434/api/embed"
TIMEOUT = 600
QUERIES = ["handoff sessione", "skill note", "database sqlite"]
COLLECTIONS = ["vault_obsidian_canonico", "vault_obsidian_v2"]
OUT = "/Users/apple/Desktop/LIA/.handoffs/obsidian_v2_confronto.json"
TOP = 3
ATTESI = {"handoff sessione": "GRP-02", "skill note": None,
          "database sqlite": "DB-CATALOGO"}


def embed(text):
    payload = json.dumps({"model": MODEL, "input": [text],
                          "keep_alive": "30m"}).encode("utf-8")
    req = urllib.request.Request(OLLAMA_URL, data=payload,
                                 headers={"Content-Type": "application/json"},
                                 method="POST")
    with urllib.request.urlopen(req, timeout=TIMEOUT) as r:
        return json.loads(r.read().decode("utf-8"))["embeddings"][0]


def main():
    client = chromadb.PersistentClient(path=CHROMA_DIR)
    cols = {n: client.get_collection(n) for n in COLLECTIONS}
    risultati = {}
    for q in QUERIES:
        vec = embed(q)
        risultati[q] = {}
        for name, col in cols.items():
            r = col.query(query_embeddings=[vec], n_results=TOP,
                          include=["metadatas", "documents", "distances"])
            metas = (r.get("metadatas") or [[]])[0]
            docs = (r.get("documents") or [[]])[0]
            dists = (r.get("distances") or [[]])[0]
            hits = []
            for m, d, dist in zip(metas, docs, dists):
                hits.append({"canonical_id": (m or {}).get("canonical_id", ""),
                             "tipo": (m or {}).get("tipo", ""),
                             "distanza": round(float(dist), 4),
                             "anteprima": (d or "")[:90].replace("\n", " ")})
            risultati[q][name] = {
                "top": hits,
                "distanza_media_top3": round(sum(h["distanza"] for h in hits) / len(hits), 4)
                if hits else None,
                "top1_pertinente": (hits[0]["canonical_id"] == ATTESI[q])
                if (ATTESI[q] and hits) else None,
            }

    print("=" * 78, flush=True)
    for q in QUERIES:
        print(f"QUERY: {q!r}   atteso_top1={ATTESI[q]}", flush=True)
        for name in COLLECTIONS:
            e = risultati[q][name]
            ids = " > ".join(f"{h['canonical_id']}({h['distanza']:.4f})" for h in e["top"])
            print(f"  {name:26s} media={e['distanza_media_top3']} "
                  f"top1_ok={e['top1_pertinente']}  {ids}", flush=True)
    print("=" * 78, flush=True)

    v2_migliori = 0
    for q in QUERIES:
        a = risultati[q][COLLECTIONS[0]]["distanza_media_top3"]
        b = risultati[q][COLLECTIONS[1]]["distanza_media_top3"]
        if b is not None and a is not None and b < a:
            v2_migliori += 1
    top1_ok = all(
        risultati[q][COLLECTIONS[1]]["top1_pertinente"] is not False
        for q in QUERIES if ATTESI[q]
    )
    decisione = (v2_migliori == len(QUERIES) and top1_ok)
    print(f"v2 media piu bassa in {v2_migliori}/{len(QUERIES)} query; "
          f"top1 pertinente={top1_ok}; DECISIONE={'ADOPT v2' if decisione else 'NON adottare v2'}",
          flush=True)

    with open(OUT, "w", encoding="utf-8") as f:
        json.dump({"timestamp": datetime.now(timezone.utc).isoformat(),
                   "modello": MODEL, "top": TOP, "query": QUERIES,
                   "attesi_top1": ATTESI, "risultati": risultati,
                   "v2_media_piu_bassa": f"{v2_migliori}/{len(QUERIES)}",
                   "top1_pertinente": top1_ok, "decisione_adotta_v2": decisione},
                  f, ensure_ascii=False, indent=2)
    print(f"JSON scritto: {OUT}", flush=True)


if __name__ == "__main__":
    main()
