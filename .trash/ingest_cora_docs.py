#!/usr/bin/env python3
"""Ingest CORA docs from ~/Desktop/Pietro/02_Documenti/CORA/ into LIA vault_eventi.
- Reads 6 files (5 MD + 1 txt)
- Sanitizes secrets with same redact() as store_sessions
- Re-embeds with embeddinggemma-2:740m via Ollama
- New IDs: cora-doc-<filename>
- Metadata: source=cora_doc, filename=<name>
- Reports: vault_eventi before/after
"""
import hashlib, json, os, re, sys, urllib.request
import chromadb

sys.path.insert(0, "/Users/apple/Desktop/LIA/database_sessions")
from store_sessions import redact
sys.path.insert(0, "/Users/apple/Desktop/LIA/database_vault")
from dedup_eventi import norm_text, load_existing_texts

CHROMA_DIR = "/Users/apple/Desktop/LIA/database_vault/chroma"
MODEL = "embeddinggemma-2:740m"
OLLAMA_URL = "http://127.0.0.1:11434/api/embed"
COLLECTION = "vault_eventi"
BATCH = 32

DOCS_DIR = "/Users/apple/Desktop/Pietro/02_Documenti/CORA/"

SECRET_RES = [
    (re.compile(r"ntn_[A-Za-z0-9]+"), "[REDACTED]"),
    (re.compile(r"sk-[A-Za-z0-9\-_]{8,}"), "[REDACTED]"),
    (re.compile(r"ghp_[A-Za-z0-9]{10,}|github_pat_[A-Za-z0-9_]{10,}|AKIA[A-Z0-9]{12,}"), "[REDACTED]"),
    (re.compile(r"(?i)\b(api[_-]?key|apikey|access[_-]?token|token|password|passwd|secret)\b(\s*[:=]\s*)([\"']?)([^\s\"',;)}\]]+)\3"), r"\1\2\3[REDACTED]\3"),
]

def embed_batch(texts):
    payload = json.dumps({"model": MODEL, "input": texts, "keep_alive": "30m"}).encode()
    req = urllib.request.Request(OLLAMA_URL, data=payload,
                                 headers={"Content-Type": "application/json"}, method="POST")
    with urllib.request.urlopen(req, timeout=600) as r:
        return json.loads(r.read().decode())["embeddings"]

def main():
    client = chromadb.PersistentClient(path=CHROMA_DIR)
    col = client.get_or_create_collection(COLLECTION)
    existing = load_existing_texts(col)
    before = col.count()
    print(f"vault_eventi before: {before}", flush=True)

    # List target files
    target_files = [
        "CORA_BRUTAL_FIX_PLAN.md",
        "CORA_Essenziale_Completo.md",
        "PIANO_CORA_FIX.md",
        "REVIEW_CORA.md",
        "f.txt",
        ".aider.chat.history.md",
    ]

    docs, ids, metas = [], [], []
    redacted_count = 0

    for fname in target_files:
        fpath = os.path.join(DOCS_DIR, fname)
        if not os.path.exists(fpath):
            print(f"SKIP missing: {fname}", flush=True)
            continue
        with open(fpath, "r", encoding="utf-8") as f:
            content = f.read()

        clean_doc = redact(content)
        if clean_doc != content:
            redacted_count += 1

        new_id = f"cora-doc-{fname}"
        clean_meta = {"source": "cora_doc", "filename": fname}

        docs.append(clean_doc)
        ids.append(new_id)
        metas.append(clean_meta)

    print(f"candidates: {len(docs)} (redacted {redacted_count})", flush=True)

    # Batch upsert with re-embedding
    added = 0
    for i in range(0, len(docs), BATCH):
        cids, cdocs, cmetas = ids[i:i+BATCH], docs[i:i+BATCH], metas[i:i+BATCH]
        present = set(col.get(ids=cids)["ids"])
        todo = []
        for d, ii, m in zip(cdocs, cids, cmetas):
            if ii in present:
                continue
            nt = norm_text(d)
            if nt in existing:
                continue
            existing.add(nt)
            todo.append((d, ii, m))
        if not todo:
            continue
        vecs = embed_batch([t[0] for t in todo])
        col.upsert(documents=[t[0] for t in todo], ids=[t[1] for t in todo],
                   metadatas=[t[2] for t in todo], embeddings=vecs)
        added += len(todo)
        print(f"batch {i//BATCH}: +{len(todo)} (tot {col.count()})", flush=True)

    after = col.count()
    print(f"vault_eventi after: {after}", flush=True)
    print(f"SUMMARY: added={added}, redacted={redacted_count}, before={before}, after={after}")

if __name__ == "__main__":
    main()