#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""Indicizza i file .handoffs/*.md nella collezione Chroma vault_handoffs.

Ingest automatico minimo dei documenti di handoff e dei recap di sessione,
cosi' che aggiornare Chroma diventi automatico (come graphify) invece di un
comando manuale del proprietario.

Embedding: embeddinggemma-2:740m via Ollama locale (768d), uguale alle altre
collezioni vault_*. ID stabili e upsert: nessuna cancellazione di documenti
esistenti, nessuna rimozione di collezioni.

Uso:

  /Users/apple/Desktop/LIA/.venv/bin/python \
    /Users/apple/Desktop/LIA/database_vault/ingest_handoffs.py
"""

import hashlib
import json
import os
import sys
import time
import urllib.request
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
HANDOFFS_DIR = ROOT / ".handoffs"
CHROMA_DIR = "/Users/apple/Desktop/LIA/database_vault/chroma"
COLLECTION = "vault_handoffs"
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


def stable_id(path: Path) -> str:
    """ID deterministico basato sul percorso relativo (nessuna cancellazione)."""
    rel = path.resolve().relative_to(ROOT.resolve()).as_posix()
    return "handoff:" + hashlib.sha256(rel.encode("utf-8")).hexdigest()[:32]


def main():
    # Scrittore esclusivo: nessun lettore Chroma deve aprire il vault
    # mentre questo ingest scrive (SIGSEGV multi-processo nei binding Rust).
    with chroma_lock():
        return _main_locked()


def _main_locked():
    if not HANDOFFS_DIR.exists():
        print(f"Directory handoff mancante: {HANDOFFS_DIR}", flush=True)
        return 0

    files = sorted(HANDOFFS_DIR.glob("*.md"))
    docs, ids, metas = [], [], []
    for p in files:
        try:
            text = p.read_text(encoding="utf-8", errors="ignore")
        except OSError as e:
            print(f"[handoff] skip {p.name}: read-error={e}", flush=True)
            continue
        if not text.strip():
            continue
        rel = p.resolve().relative_to(ROOT.resolve()).as_posix()
        docs.append(f"Documento handoff LIA: {p.name}\n{text[:6000]}")
        ids.append(stable_id(p))
        metas.append({
            "tipo": "handoff",
            "nome": p.name,
            "percorso": rel,
            "fonte": "handoffs",
        })

    if not docs:
        print("Nessun documento .handoffs/*.md da indicizzare.", flush=True)
        return 0

    col = chromadb.PersistentClient(path=CHROMA_DIR).get_or_create_collection(
        COLLECTION, metadata={"hnsw:space": "cosine"})
    before = col.count()
    added = 0
    started = time.time()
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
        "file_esaminati": len(files),
        "modello_embedding": MODEL,
        "dimensione": DIMS,
        "chroma_dir": CHROMA_DIR,
        "handoffs_dir": str(HANDOFFS_DIR),
        "secondi": round(time.time() - started, 1),
    }
    report_path = ROOT / "database_vault" / "ingest_handoffs_report.json"
    report_path.write_text(
        json.dumps(report, indent=2, ensure_ascii=False), encoding="utf-8")
    print(f"{COLLECTION}: {count} documenti, aggiunti ora {added}", flush=True)
    print(f"report: {report_path}", flush=True)
    return 0


if __name__ == "__main__":
    sys.exit(main())
