#!/usr/bin/env python3
"""Copia semantica del grafo (VAULT/grafo.json) su Chroma: collection vault_grafo.
Nodi e archi diventano documenti ricercabili semanticamente accanto a
vault_eventi e vault_skill_repo, stesso embedding (embeddinggemma-2).
Idempotente per id stabile. Uso: ingest_grafo.py"""
import json, sys, urllib.request
sys.path.insert(0, "/Users/apple/Desktop/LIA/database_sessions")
from store_sessions import redact
import chromadb

GRAFO = "/Users/apple/Desktop/LIA/database_vault/vault_grafo/grafo.json"
CHROMA_DIR = "/Users/apple/Desktop/LIA/database_vault/chroma"

def embed_batch(texts):
    payload = json.dumps({"model": "embeddinggemma-2:740m", "input": texts, "keep_alive": "30m"}).encode()
    req = urllib.request.Request("http://127.0.0.1:11434/api/embed", data=payload,
                                 headers={"Content-Type": "application/json"}, method="POST")
    with urllib.request.urlopen(req, timeout=600) as r:
        return json.loads(r.read().decode())["embeddings"]

g = json.load(open(GRAFO))
docs, ids, metas = [], [], []
labels = {n["id"]: n.get("label", n["id"]) for n in g["nodes"]}
for n in g["nodes"]:
    docs.append(redact(f"Nodo grafo {n['type']}: {n.get('label', n['id'])} (id {n['id']})"))
    ids.append(f"nodo:{n['id']}"); metas.append({"tipo": "nodo", "nodo_tipo": n["type"], "nome": str(n.get("label", ""))[:120]})
# Archi aggregati per nodo (62542 archi singoli sarebbero rumore semantico):
# un documento-connessioni per nodo con conteggi per relazione e destinazioni top.
from collections import Counter, defaultdict
conn = defaultdict(Counter); dest = defaultdict(Counter)
for e in g["edges"]:
    conn[e["source"]][e["relation"]] += 1
    dest[e["source"]][e["target"]] += 1
for nid, rels in conn.items():
    top_dest = ", ".join(f"{labels.get(d, d)} ({c})" for d, c in dest[nid].most_common(8))
    docs.append(redact(f"Connessioni grafo di {labels.get(nid, nid)}: " +
                       ", ".join(f"{r} x{c}" for r, c in rels.most_common()) +
                       f". Destinazioni principali: {top_dest}"))
    ids.append(f"conn:{nid}"); metas.append({"tipo": "connessioni", "nodo_tipo": "aggregato", "nome": str(labels.get(nid, nid))[:120]})
print(f"candidati grafo: {len(docs)} (nodi {len(g['nodes'])}, archi {len(g['edges'])})", flush=True)

col = chromadb.PersistentClient(path=CHROMA_DIR).get_or_create_collection("vault_grafo")
B = 32; added = 0
for i in range(0, len(docs), B):
    cids, cdocs, cmetas = ids[i:i+B], docs[i:i+B], metas[i:i+B]
    present = set(col.get(ids=cids)["ids"])
    todo = [(d, ii, m) for d, ii, m in zip(cdocs, cids, cmetas) if ii not in present]
    if not todo: continue
    vecs = embed_batch([t[0] for t in todo])
    col.upsert(documents=[t[0] for t in todo], ids=[t[1] for t in todo],
               metadatas=[t[2] for t in todo], embeddings=vecs)
    added += len(todo)
    if (i // B) % 50 == 0: print(f"batch {i//B}: tot {col.count()}", flush=True)
print(f"vault_grafo: {col.count()} documenti, aggiunti ora {added}")
