#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""Indicizza graphify-out/graph.json nella collezione Chroma vault_graphify.

Embedding: embeddinggemma-2:740m via Ollama locale (768d), gli stessi usati
dalle altre collezioni vault_*. ID stabili e upsert: nessuna cancellazione.
Solo path assoluti. Uso:

  /Users/apple/Desktop/LIA/.venv/bin/python \
    /Users/apple/Desktop/LIA/database_vault/ingest_graphify.py
"""

import json
import os
import time
import urllib.request
from collections import Counter, defaultdict
from pathlib import Path

os.environ.setdefault("ANONYMIZED_TELEMETRY", "False")
os.environ.setdefault("CHROMA_TELEMETRY_ENABLED", "False")

import chromadb

sys_path_hack = "/Users/apple/Desktop/LIA/database_vault"
import sys as _sys
if sys_path_hack not in _sys.path:
    _sys.path.insert(0, sys_path_hack)
from chroma_lock import chroma_lock

ROOT = Path("/Users/apple/Desktop/LIA")
GRAPH = ROOT / "graphify-out" / "graph.json"
REPORT_MD = ROOT / "graphify-out" / "GRAPH_REPORT.md"
REPORT_JSON = ROOT / "graphify-out" / "ingest_graphify_report.json"
CHROMA_DIR = "/Users/apple/Desktop/LIA/database_vault/chroma"
COLLECTION = "vault_graphify"
MODEL = "embeddinggemma-2:740m"
DIMS = 768
OLLAMA_URL = "http://127.0.0.1:11434/api/embed"
BATCH = 64


def embed_batch(texts):
    """Embedding batch via Ollama; verifica dimensione 768d."""
    payload = json.dumps({"model": MODEL, "input": [t[:4000] for t in texts]}).encode("utf-8")
    req = urllib.request.Request(
        OLLAMA_URL, data=payload,
        headers={"Content-Type": "application/json"}, method="POST")
    with urllib.request.urlopen(req, timeout=600) as resp:
        data = json.loads(resp.read().decode("utf-8"))
    vecs = data.get("embeddings") or []
    if len(vecs) != len(texts):
        raise RuntimeError(f"embedding: attesi {len(texts)} vettori, ricevuti {len(vecs)}")
    if any(len(v) != DIMS for v in vecs):
        raise RuntimeError(f"embedding: dimensione diversa da {DIMS}")
    return vecs


def main():
    # Scrittore esclusivo: nessun lettore Chroma deve aprire il vault
    # mentre questo ingest scrive (SIGSEGV multi-processo nei binding Rust).
    with chroma_lock():
        return _main_locked()


def _main_locked():
    if not GRAPH.exists():
        raise SystemExit(f"graph.json mancante: {GRAPH}")
    g = json.loads(GRAPH.read_text(encoding="utf-8"))
    nodes = g.get("nodes", [])
    edges = g.get("links") or g.get("edges") or []
    labels = {n.get("id"): n.get("label", n.get("id")) for n in nodes}

    docs, ids, metas = [], [], []
    for n in nodes:
        nid = n.get("id")
        if not nid:
            continue
        docs.append(
            f"Nodo knowledge graph {n.get('file_type', '?')}: "
            f"{n.get('label', nid)} (id {nid})")
        ids.append(f"nodo:{nid}")
        metas.append({
            "tipo": "nodo",
            "nodo_tipo": str(n.get("file_type", ""))[:40],
            "nome": str(n.get("label", ""))[:120],
            "fonte": "graphify",
        })

    # Un documento-connessioni per nodo: gli archi singoli sarebbero rumore.
    conn = defaultdict(Counter)
    dest = defaultdict(Counter)
    for e in edges:
        src = e.get("source")
        if not src:
            continue
        conn[src][e.get("relation", "?")] += 1
        dest[src][e.get("target", "?")] += 1
    for nid, rels in conn.items():
        top = ", ".join(
            f"{labels.get(d, d)} ({c})" for d, c in dest[nid].most_common(8))
        docs.append(
            f"Connessioni knowledge graph di {labels.get(nid, nid)}: "
            + ", ".join(f"{r} x{c}" for r, c in rels.most_common())
            + f". Destinazioni principali: {top}")
        ids.append(f"conn:{nid}")
        metas.append({
            "tipo": "connessioni",
            "nodo_tipo": "aggregato",
            "nome": str(labels.get(nid, nid))[:120],
            "fonte": "graphify",
        })

    if REPORT_MD.exists():
        docs.append(
            "Report graphify del codebase LIA: "
            + REPORT_MD.read_text(encoding="utf-8", errors="ignore")[:4000])
        ids.append("report:graphify")
        metas.append({
            "tipo": "report",
            "nodo_tipo": "documento",
            "nome": "GRAPH_REPORT.md",
            "fonte": "graphify",
        })

    started = time.time()
    col = chromadb.PersistentClient(path=CHROMA_DIR).get_or_create_collection(
        COLLECTION, metadata={"hnsw:space": "cosine"})
    before = col.count()
    added = 0
    for i in range(0, len(docs), BATCH):
        cids = ids[i:i + BATCH]
        present = set(col.get(ids=cids)["ids"])
        todo = [j for j, cid in enumerate(cids) if cid not in present]
        if not todo:
            continue
        vecs = embed_batch([docs[i + j] for j in todo])
        col.upsert(
            ids=[cids[j] for j in todo],
            documents=[docs[i + j] for j in todo],
            embeddings=vecs,
            metadatas=[metas[i + j] for j in todo])
        added += len(todo)
        if (i // BATCH) % 10 == 0:
            print(f"batch {i // BATCH}: {col.count()}", flush=True)

    count = col.count()
    report = {
        "collezione": COLLECTION,
        "conteggio": count,
        "prima": before,
        "aggiunti": added,
        "candidati": len(docs),
        "nodi_grafo": len(nodes),
        "archi_grafo": len(edges),
        "modello_embedding": MODEL,
        "dimensione": DIMS,
        "chroma_dir": CHROMA_DIR,
        "grafico": str(GRAPH),
        "secondi": round(time.time() - started, 1),
    }
    REPORT_JSON.write_text(
        json.dumps(report, indent=2, ensure_ascii=False), encoding="utf-8")
    print(f"{COLLECTION}: {count} documenti, aggiunti ora {added}", flush=True)
    print(f"report: {REPORT_JSON}", flush=True)


if __name__ == "__main__":
    main()
