#!/usr/bin/env python3
"""Ingest Instagram posts from checkpoint JSON into vault_instagram collection.

Reads from /Volumes/OMEGA_rw/LIA_INSTAGRAM_EXPORT/stato_salvati.json
Collection: vault_instagram (embedding embeddinggemma-2:740m)
Store: database_vault/chroma
Metadata only: text metadata redacted fail-closed. No media download.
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

CHECKPOINT_PATH = Path("/Volumes/OMEGA_rw/LIA_INSTAGRAM_EXPORT/stato_salvati.json")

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

def parse_checkpoint_posts(checkpoint_path):
    """Parse Instagram posts from checkpoint JSON."""
    with open(checkpoint_path, 'r', encoding='utf-8') as f:
        data = json.load(f)
    
    records = []
    for idx, post in enumerate(data.get('posts_data', [])):
        text_parts = []
        meta = {}
        
        # Extract text metadata
        if 'caption' in post and post['caption']:
            text_parts.append(str(post['caption']))
            meta['caption'] = str(post['caption'])
        if 'author' in post and post['author']:
            text_parts.append(str(post['author']))
            meta['author'] = str(post['author'])
        if 'date' in post and post['date'] and post['date'] != 'unknown':
            text_parts.append(str(post['date']))
            meta['timestamp'] = str(post['date'])
        if 'permalink' in post:
            meta['permalink'] = str(post['permalink'])
            text_parts.append(str(post['permalink']))
        if 'type' in post:
            meta['media_type'] = str(post['type'])
        if 'likes' in post:
            meta['likes'] = str(post['likes'])
        
        # Media info
        if 'media_path' in post and post['media_path']:
            meta['media_path'] = str(post['media_path'])
        if 'media_size_mb' in post:
            meta['media_size_mb'] = post['media_size_mb']
        if 'media_done' in post:
            meta['media_downloaded'] = post['media_done']
        if 'media_reason' in post and post['media_reason']:
            meta['media_reason'] = str(post['media_reason'])
        
        # Screenshot info
        if 'screenshot_path' in post and post['screenshot_path']:
            meta['screenshot_path'] = str(post['screenshot_path'])
        if 'screenshot_done' in post:
            meta['screenshot_done'] = post['screenshot_done']
        
        # Status
        if 'media_done' in post and 'screenshot_done' in post:
            if post['media_done'] and post['screenshot_done']:
                meta['status'] = 'complete'
            elif post['screenshot_done']:
                meta['status'] = 'incomplete_media'
            else:
                meta['status'] = 'incomplete'
        
        # Add all other fields as metadata
        for k, v in post.items():
            if k not in meta and isinstance(v, (str, int, float, bool)):
                meta[k] = v
        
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
    
    parser = argparse.ArgumentParser(description="Ingest Instagram posts from checkpoint into vault_instagram")
    parser.add_argument('--checkpoint', default=str(CHECKPOINT_PATH),
                       help=f"Checkpoint JSON path (default: {CHECKPOINT_PATH})")
    parser.add_argument('--dry-run', action='store_true',
                       help="Test with synthetic data, don't write to real collection")
    parser.add_argument('--test-collection', default='vault_instagram_test',
                       help="Test collection name for dry-run")
    args = parser.parse_args()
    
    # Parse checkpoint
    if not Path(args.checkpoint).exists():
        print(f"Checkpoint file not found: {args.checkpoint}")
        return 1
    
    records = parse_checkpoint_posts(args.checkpoint)
    source_used = 'checkpoint'
    
    if not records:
        print("No posts found in checkpoint.")
        return 0
    
    print(f"Source: {source_used}")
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
        
        new_id = f"ig-{source_used}-{idx}-{text_hash(clean_text)[:8]}"
        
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
    print(f"SUMMARY: source={source_used}, read={len(records)}, added={added}, skipped_dupes={skipped_dupe}, redacted={redacted_count}, before={before}, after={after}")
    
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