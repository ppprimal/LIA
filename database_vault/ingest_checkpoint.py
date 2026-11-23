#!/usr/bin/env python3
"""Ingest Instagram checkpoint JSON into vault_instagram collection.
Adapted from ingest_instagram.py to read from stato_salvati.json checkpoint.
"""
import hashlib
import json
import os
import re
import sys
from pathlib import Path

sys.path.insert(0, "/Users/apple/Desktop/LIA/database_sessions")
from store_sessions import redact

CHROMA_DIR = "/Users/apple/Desktop/LIA/database_vault/chroma"
MODEL = "embeddinggemma-2:740m"
OLLAMA_URL = "http://127.0.0.1:11434/api/embed"
COLLECTION = "vault_instagram"
BATCH = 32

CHECKPOINT_PATH = "/Volumes/OMEGA_rw/LIA_INSTAGRAM_EXPORT/stato_salvati.json"

# Redaction patterns (same as store_sessions)
SECRET_RES = [
    (re.compile(r"ntn_[A-Za-z0-9]+"), "[REDACTED]"),
    (re.compile(r"sk-[A-Za-z0-9\-_]{8,}"), "[REDACTED]"),
    (re.compile(r"ghp_[A-Za-z0-9]{10,}|github_pat_[A-Za-z0-9_]{10,}|AKIA[A-Z0-9]{12,}"), "[REDACTED]"),
    (re.compile(r"(?i)\b(api[_-]?key|apikey|access[_-]?token|token|password|passwd|secret)\b(\s*[:=]\s*)([\"']?)([^\s\"',;)}\]]+)\3"), r"\1\2\3[REDACTED]\3"),
]

def embed_batch(texts):
    import urllib.request
    payload = json.dumps({"model": MODEL, "input": texts, "keep_alive": "30m"}).encode()
    req = urllib.request.Request(OLLAMA_URL, data=payload,
                                 headers={"Content-Type": "application/json"}, method="POST")
    with urllib.request.urlopen(req, timeout=600) as r:
        return json.loads(r.read().decode())["embeddings"]

def text_hash(text):
    return hashlib.sha256(text.encode()).hexdigest()[:16]

def parse_checkpoint(json_path):
    """Parse Instagram saved posts from checkpoint JSON."""
    with open(json_path, 'r', encoding='utf-8') as f:
        data = json.load(f)
    
    records = []
    posts = data.get('posts_data', [])
    for idx, item in enumerate(posts):
        if not isinstance(item, dict):
            continue
        
        text_parts = []
        meta = {}
        
        # Fields from checkpoint
        if 'caption' in item and item['caption']:
            text_parts.append(str(item['caption']))
            meta['caption'] = str(item['caption'])
        if 'author' in item and item['author']:
            text_parts.append(str(item['author']))
            meta['author'] = str(item['author'])
        if 'permalink' in item and item['permalink']:
            text_parts.append(str(item['permalink']))
            meta['permalink'] = str(item['permalink'])
        if 'type' in item and item['type']:
            meta['type'] = str(item['type'])
        if 'likes' in item and item['likes']:
            meta['likes'] = str(item['likes'])
        if 'date' in item and item['date']:
            meta['date'] = str(item['date'])
        if 'screenshot_path' in item and item['screenshot_path']:
            meta['screenshot_path'] = str(item['screenshot_path'])
        if 'media_path' in item and item['media_path']:
            meta['media_path'] = str(item['media_path'])
        if 'media_size_mb' in item:
            meta['media_size_mb'] = item['media_size_mb']
        if 'screenshot_done' in item:
            meta['screenshot_done'] = item['screenshot_done']
        if 'media_done' in item:
            meta['media_done'] = item['media_done']
        if 'media_reason' in item and item['media_reason']:
            meta['media_reason'] = str(item['media_reason'])
        
        # Shortcode from permalink
        shortcode = item.get('permalink', '').split('/p/')[-1].rstrip('/')
        if shortcode:
            meta['shortcode'] = shortcode
        
        full_text = "\n".join(text_parts) if text_parts else f"instagram_checkpoint_{idx}"
        records.append({
            'text': full_text,
            'metadata': meta,
            'source': 'checkpoint'
        })
    return records

def main():
    import argparse
    import chromadb
    
    parser = argparse.ArgumentParser(description="Ingest Instagram checkpoint into vault_instagram")
    parser.add_argument('--checkpoint', default=CHECKPOINT_PATH, help=f"Checkpoint JSON path (default: {CHECKPOINT_PATH})")
    parser.add_argument('--dry-run', action='store_true', help="Test with test collection")
    parser.add_argument('--test-collection', default='vault_instagram_test', help="Test collection name for dry-run")
    args = parser.parse_args()
    
    if not os.path.exists(args.checkpoint):
        print(f"Checkpoint not found: {args.checkpoint}")
        return 1
    
    records = parse_checkpoint(args.checkpoint)
    
    if not records:
        print("No records found in checkpoint")
        return 1
    
    print(f"Source: checkpoint")
    print(f"Records to ingest: {len(records)}")
    
    # Sanitize and prepare
    docs, ids, metas = [], [], []
    redacted_count = 0
    
    for idx, rec in enumerate(records):
        clean_text = redact(rec['text'])
        if clean_text != rec['text']:
            redacted_count += 1
        
        clean_meta = {"source": rec['source']}
        for k, v in rec['metadata'].items():
            if isinstance(v, str):
                clean_meta[k] = redact(v)
            else:
                clean_meta[k] = v
        clean_meta['text_hash'] = text_hash(clean_text)
        
        new_id = f"ig-checkpoint-{idx}-{text_hash(clean_text)[:8]}"
        
        docs.append(clean_text)
        ids.append(new_id)
        metas.append(clean_meta)
    
    print(f"After redaction: {redacted_count} records had secrets redacted")
    
    if args.dry_run:
        collection_name = args.test_collection
        print(f"DRY-RUN: Would write to test collection '{collection_name}'")
    else:
        collection_name = COLLECTION
    
    # Connect to ChromaDB
    client = chromadb.PersistentClient(path=CHROMA_DIR)
    col = client.get_or_create_collection(collection_name)
    before = col.count()
    print(f"Collection '{collection_name}' before: {before}")
    
    # Check existing for dedupe
    existing = set(col.get(ids=ids)["ids"])
    todo = [(d, i, m) for d, i, m in zip(docs, ids, metas) if i not in existing]
    skipped_dupe = len(docs) - len(todo)
    
    if not todo:
        print("All records already exist (duplicates skipped).")
        return 0
    
    print(f"Adding {len(todo)} new records (skipped {skipped_dupe} duplicates)")
    
    # Batch upsert with re-embedding
    added = 0
    for i in range(0, len(todo), BATCH):
        cdocs, cids, cmetas = zip(*todo[i:i+BATCH])
        vecs = embed_batch(list(cdocs))
        col.upsert(documents=list(cdocs), ids=list(cids), metadatas=list(cmetas), embeddings=vecs)
        added += len(cdocs)
        print(f"  Batch {i//BATCH + 1}: +{len(cdocs)} (total {col.count()})")
    
    after = col.count()
    print(f"Collection '{collection_name}' after: {after}")
    print(f"SUMMARY: source=checkpoint, read={len(records)}, added={added}, skipped_dupes={skipped_dupe}, redacted={redacted_count}, before={before}, after={after}")
    
    if args.dry_run:
        print(f"\nDRY-RUN SUCCESS: Test collection '{collection_name}' has {after} records.")
        print("Run without --dry-run to ingest into real collection.")
    
    return 0

if __name__ == "__main__":
    try:
        sys.exit(main())
    except SystemExit:
        raise
    except Exception as exc:
        print(json.dumps({"error": str(exc)}, ensure_ascii=False))
        sys.exit(1)