#!/usr/bin/env python3
"""Ingest CORA legacy chroma_embeddings into LIA vault_eventi.
- Reads from /Volumes/OMEGA_rw/cora/chroma_db.sqlite (read-only)
- Sanitizes secrets with same redact() as store_sessions
- Re-embeds with embeddinggemma-2:740m (never copies old vectors)
- New IDs prefixed 'cora-legacy-' + original id
- Metadata: source=cora_legacy + cleaned original metadata
- Dedupe: skip if text hash already in vault_eventi
- Reports: read, added, skipped-duplicates, redacted, vault_eventi before/after
"""
import hashlib, json, os, re, sys, sqlite3, urllib.request

sys.path.insert(0, "/Users/apple/Desktop/LIA/database_sessions")
from store_sessions import redact
sys.path.insert(0, "/Users/apple/Desktop/LIA/database_vault")
from dedup_eventi import norm_text, load_existing_texts

CHROMA_DIR = "/Users/apple/Desktop/LIA/database_vault/chroma"
SRC_DB = "/Volumes/OMEGA_rw/cora/chroma_db.sqlite"
MODEL = "embeddinggemma-2:740m"
OLLAMA_URL = "http://127.0.0.1:11434/api/embed"
COLLECTION = "vault_eventi"
BATCH = 32

SECRET_RES = [
    (re.compile(r"ntn_[A-Za-z0-9]+"), "[REDACTED]"),
    (re.compile(r"sk-[A-Za-z0-9\-_]{8,}"), "[REDACTED]"),
    (re.compile(r"ghp_[A-Za-z0-9]{10,}|github_pat_[A-Za-z0-9_]{10,}|AKIA[A-Z0-9]{12,}"), "[REDACTED]"),
    (re.compile(r"(?i)\b(api[_-]?key|apikey|access[_-]?token|token|password|passwd|secret)\b(\s*[:=]\s*)([\"']?)([^\s\"',;)}\]]+)\3"), r"\1\2\3[REDACTED]\3"),
]

def redact(text):
    out = str(text or "")
    for rx, rep in SECRET_RES:
        out = rx.sub(rep, out)
    return out

def embed_batch(texts):
    payload = json.dumps({"model": MODEL, "input": texts, "keep_alive": "30m"}).encode()
    req = urllib.request.Request(OLLAMA_URL, data=payload,
                                 headers={"Content-Type": "application/json"}, method="POST")
    with urllib.request.urlopen(req, timeout=600) as r:
        return json.loads(r.read().decode())["embeddings"]

def text_hash(text):
    return hashlib.sha256(text.encode()).hexdigest()[:16]

def main():
    import chromadb
    client = chromadb.PersistentClient(path=CHROMA_DIR)
    col = client.get_or_create_collection(COLLECTION)
    existing_texts = load_existing_texts(col)
    before = col.count()
    print(f"vault_eventi before: {before}", flush=True)

    # Fetch all records from source
    conn = sqlite3.connect(f"file:{SRC_DB}?mode=ro", uri=True)
    conn.row_factory = sqlite3.Row
    cur = conn.execute("SELECT id, document, metadata FROM chroma_embeddings")
    rows = cur.fetchall()
    conn.close()

    total = len(rows)
    print(f"read from source: {total}", flush=True)

    # Check existing hashes in vault_eventi for dedupe
    # We'll check batch by batch using get()
    docs, ids, metas = [], [], []
    skipped_dupe = 0
    redacted_count = 0

    for row in rows:
        orig_id = row["id"]
        doc = row["document"] or ""
        meta = json.loads(row["metadata"] or "{}")

        # Sanitize
        clean_doc = redact(doc)
        if clean_doc != doc:
            redacted_count += 1

        # Hash for dedupe
        h = text_hash(clean_doc)
        new_id = f"cora-legacy-{orig_id}"

        # Check if this hash already exists in vault_eventi
        # We'll do a quick query by fetching the document if id exists
        existing = col.get(ids=[new_id])
        if existing["ids"]:
            skipped_dupe += 1
            continue

        nt = norm_text(clean_doc)
        if nt in existing_texts:
            skipped_dupe += 1
            continue
        existing_texts.add(nt)

        # Prepare metadata
        clean_meta = {"source": "cora_legacy"}
        for k, v in meta.items():
            if isinstance(v, str):
                clean_meta[k] = redact(v)
            else:
                clean_meta[k] = v
        clean_meta["orig_id"] = orig_id
        clean_meta["text_hash"] = h

        docs.append(clean_doc)
        ids.append(new_id)
        metas.append(clean_meta)

    print(f"candidates after dedupe: {len(docs)} (skipped {skipped_dupe} dupes, redacted {redacted_count})", flush=True)

    # Batch upsert with re-embedding
    added = 0
    for i in range(0, len(docs), BATCH):
        cids, cdocs, cmetas = ids[i:i+BATCH], docs[i:i+BATCH], metas[i:i+BATCH]
        # Double-check in case of race
        present = set(col.get(ids=cids)["ids"])
        todo = [(d, ii, m) for d, ii, m in zip(cdocs, cids, cmetas) if ii not in present]
        if not todo:
            continue
        vecs = embed_batch([t[0] for t in todo])
        col.upsert(documents=[t[0] for t in todo], ids=[t[1] for t in todo],
                   metadatas=[t[2] for t in todo], embeddings=vecs)
        added += len(todo)
        if (i // BATCH) % 20 == 0:
            print(f"batch {i//BATCH}: +{len(todo)} (tot {col.count()})", flush=True)

    after = col.count()
    print(f"vault_eventi after: {after}", flush=True)
    print(f"SUMMARY: read={total}, added={added}, skipped_dupes={skipped_dupe}, redacted={redacted_count}, before={before}, after={after}")

if __name__ == "__main__":
    main()