#!/usr/bin/env python3
"""Ingest YouTube Saved/Watch Later content into vault_youtube collection.

Accepts these local sources (no login, no cookies, no video download):
a) Google Takeout export (cronologia/playlist Watch Later in JSON/HTML)
b) User-generated file (JSON/CSV with title, channel, date, URL)

Collection: vault_youtube (embedding embeddinggemma-2:740m)
Store: database_vault/chroma
Metadata only: text metadata (title, channel, date) redacted fail-closed. No media download.
"""
import hashlib
import json
import os
import re
import sys
import zipfile
from pathlib import Path

sys.path.insert(0, "/Users/apple/Desktop/LIA/database_sessions")
from store_sessions import redact

CHROMA_DIR = "/Users/apple/Desktop/LIA/database_vault/chroma"
MODEL = "embeddinggemma-2:740m"
OLLAMA_URL = "http://127.0.0.1:11434/api/embed"
COLLECTION = "vault_youtube"
BATCH = 32

DEFAULT_TAKEOUT_DIR = Path("/Volumes/OMEGA_rw/LIA_YOUTUBE_TAKEOUT")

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

def find_takeout_files(takeout_dir):
    """Find YouTube-related files in Google Takeout export."""
    takeout_path = Path(takeout_dir)
    if not takeout_path.exists():
        return None, None, []
    
    # Look for YouTube watch history, watch later, saved playlists
    json_files = list(takeout_path.rglob("*.json"))
    html_files = list(takeout_path.rglob("*.html"))
    
    watch_history = None
    watch_later = None
    saved_playlists = []
    
    for jf in json_files:
        name = jf.name.lower()
        if 'watch' in name and 'history' in name:
            watch_history = jf
        elif 'watch' in name and 'later' in name:
            watch_later = jf
        elif 'playlist' in name or 'saved' in name:
            saved_playlists.append(jf)
    
    # Also check HTML files for watch history
    for hf in html_files:
        name = hf.name.lower()
        if 'watch' in name and 'history' in name and not watch_history:
            watch_history = hf
    
    return watch_history, watch_later, saved_playlists

def parse_youtube_watch_history(json_path):
    """Parse YouTube watch history from Google Takeout JSON."""
    with open(json_path, 'r', encoding='utf-8') as f:
        data = json.load(f)
    
    records = []
    if isinstance(data, list):
        for idx, item in enumerate(data):
            if not isinstance(item, dict):
                continue
            
            text_parts = []
            meta = {}
            
            # Standard Takeout fields
            if 'title' in item:
                text_parts.append(str(item['title']))
                meta['title'] = str(item['title'])
            if 'channel' in item or 'channelName' in item:
                ch = item.get('channel') or item.get('channelName')
                text_parts.append(str(ch))
                meta['channel'] = str(ch)
            if 'time' in item or 'timestamp' in item:
                ts = item.get('time') or item.get('timestamp')
                text_parts.append(str(ts))
                meta['timestamp'] = str(ts)
            if 'url' in item:
                text_parts.append(str(item['url']))
                meta['url'] = str(item['url'])
            if 'videoId' in item:
                meta['video_id'] = str(item['videoId'])
            
            # Add all other fields as metadata
            for k, v in item.items():
                if k not in meta and isinstance(v, (str, int, float, bool)):
                    meta[k] = v
            
            full_text = "\n".join(text_parts) if text_parts else f"youtube_watch_{idx}"
            records.append({
                'text': full_text,
                'metadata': meta,
                'source': 'google_takeout_watch_history'
            })
    return records

def parse_youtube_watch_later(json_path):
    """Parse YouTube Watch Later playlist from Google Takeout JSON."""
    with open(json_path, 'r', encoding='utf-8') as f:
        data = json.load(f)
    
    records = []
    # Watch Later can be a playlist object with videos
    if isinstance(data, dict):
        # Might be a playlist object
        videos = data.get('videos', data.get('items', []))
        if isinstance(videos, list):
            for idx, item in enumerate(videos):
                if not isinstance(item, dict):
                    continue
                
                text_parts = []
                meta = {}
                
                if 'title' in item:
                    text_parts.append(str(item['title']))
                    meta['title'] = str(item['title'])
                if 'channel' in item or 'channelName' in item:
                    ch = item.get('channel') or item.get('channelName')
                    text_parts.append(str(ch))
                    meta['channel'] = str(ch)
                if 'time' in item or 'timestamp' in item or 'addedAt' in item:
                    ts = item.get('time') or item.get('timestamp') or item.get('addedAt')
                    text_parts.append(str(ts))
                    meta['timestamp'] = str(ts)
                if 'url' in item or 'videoUrl' in item:
                    url = item.get('url') or item.get('videoUrl')
                    text_parts.append(str(url))
                    meta['url'] = str(url)
                if 'videoId' in item:
                    meta['video_id'] = str(item['videoId'])
                
                for k, v in item.items():
                    if k not in meta and isinstance(v, (str, int, float, bool)):
                        meta[k] = v
                
                full_text = "\n".join(text_parts) if text_parts else f"youtube_watchlater_{idx}"
                records.append({
                    'text': full_text,
                    'metadata': meta,
                    'source': 'google_takeout_watch_later'
                })
    elif isinstance(data, list):
        # Direct list of videos
        for idx, item in enumerate(data):
            if not isinstance(item, dict):
                continue
            
            text_parts = []
            meta = {}
            
            if 'title' in item:
                text_parts.append(str(item['title']))
                meta['title'] = str(item['title'])
            if 'channel' in item or 'channelName' in item:
                ch = item.get('channel') or item.get('channelName')
                text_parts.append(str(ch))
                meta['channel'] = str(ch)
            if 'time' in item or 'timestamp' in item or 'addedAt' in item:
                ts = item.get('time') or item.get('timestamp') or item.get('addedAt')
                text_parts.append(str(ts))
                meta['timestamp'] = str(ts)
            if 'url' in item or 'videoUrl' in item:
                url = item.get('url') or item.get('videoUrl')
                text_parts.append(str(url))
                meta['url'] = str(url)
            if 'videoId' in item:
                meta['video_id'] = str(item['videoId'])
            
            for k, v in item.items():
                if k not in meta and isinstance(v, (str, int, float, bool)):
                    meta[k] = v
            
            full_text = "\n".join(text_parts) if text_parts else f"youtube_watchlater_{idx}"
            records.append({
                'text': full_text,
                'metadata': meta,
                'source': 'google_takeout_watch_later'
            })
    return records

def parse_user_file(file_path):
    """Parse user-generated file (JSON/CSV) with YouTube saved data."""
    path = Path(file_path)
    if not path.exists():
        return []
    
    records = []
    if path.suffix.lower() == '.json':
        with open(path, 'r', encoding='utf-8') as f:
            data = json.load(f)
        if isinstance(data, list):
            for idx, item in enumerate(data):
                if not isinstance(item, dict):
                    continue
                text_parts = []
                meta = {}
                for k, v in item.items():
                    if isinstance(v, (str, int, float, bool)):
                        meta[k] = v
                        if k in ('title', 'channel', 'channelName', 'timestamp', 'time', 'url', 'videoId', 'video_id'):
                            text_parts.append(str(v))
                full_text = "\n".join(text_parts) if text_parts else f"youtube_user_{idx}"
                records.append({
                    'text': full_text,
                    'metadata': meta,
                    'source': 'user_file_json'
                })
    elif path.suffix.lower() == '.csv':
        import csv
        with open(path, 'r', encoding='utf-8') as f:
            reader = csv.DictReader(f)
            for idx, row in enumerate(reader):
                text_parts = []
                meta = {}
                for k, v in row.items():
                    if v:
                        meta[k] = v
                        if k in ('title', 'channel', 'channelName', 'timestamp', 'time', 'url', 'videoId', 'video_id'):
                            text_parts.append(str(v))
                full_text = "\n".join(text_parts) if text_parts else f"youtube_user_{idx}"
                records.append({
                    'text': full_text,
                    'metadata': meta,
                    'source': 'user_file_csv'
                })
    return records

def main():
    import argparse
    import chromadb
    
    parser = argparse.ArgumentParser(description="Ingest YouTube Saved/Watch Later into vault_youtube")
    parser.add_argument('--takeout-dir', default=str(DEFAULT_TAKEOUT_DIR),
                       help=f"Google Takeout directory (default: {DEFAULT_TAKEOUT_DIR})")
    parser.add_argument('--user-file',
                       help="Path to user-generated JSON/CSV file with YouTube data")
    parser.add_argument('--dry-run', action='store_true',
                       help="Test with synthetic data, don't write to real collection")
    parser.add_argument('--test-collection', default='vault_youtube_test',
                       help="Test collection name for dry-run")
    args = parser.parse_args()
    
    records = []
    source_used = None
    
    # Try Google Takeout first
    watch_history, watch_later, saved_playlists = find_takeout_files(args.takeout_dir)
    
    if watch_history:
        print(f"Found YouTube watch history: {watch_history}")
        records = parse_youtube_watch_history(watch_history)
        source_used = 'google_takeout_watch_history'
    elif watch_later:
        print(f"Found YouTube Watch Later: {watch_later}")
        records = parse_youtube_watch_later(watch_later)
        source_used = 'google_takeout_watch_later'
    elif saved_playlists:
        print(f"Found YouTube saved playlists: {saved_playlists}")
        all_records = []
        for pl in saved_playlists:
            all_records.extend(parse_youtube_watch_later(pl))
        records = all_records
        source_used = 'google_takeout_playlists'
    elif args.user_file:
        print(f"Using user file: {args.user_file}")
        records = parse_user_file(args.user_file)
        source_used = 'user_file'
    
    if not records:
        if args.dry_run:
            print("DRY-RUN: No real source found, generating synthetic test data...")
            records = [
                {
                    'text': 'Synthetic YouTube video #1 - How to code in Python\nChannel: @codewithme\nTimestamp: 2024-01-15T10:30:00Z\nURL: https://youtube.com/watch?v=abc123',
                    'metadata': {
                        'title': 'How to code in Python - Complete Tutorial',
                        'channel': '@codewithme',
                        'timestamp': '2024-01-15T10:30:00Z',
                        'url': 'https://youtube.com/watch?v=abc123',
                        'video_id': 'abc123',
                    },
                    'source': 'synthetic'
                },
                {
                    'text': 'Synthetic YouTube video #2 - Machine Learning Basics\nChannel: @ml_guide\nTimestamp: 2024-01-20T14:22:00Z\nURL: https://youtube.com/watch?v=def456',
                    'metadata': {
                        'title': 'Machine Learning Basics for Beginners',
                        'channel': '@ml_guide',
                        'timestamp': '2024-01-20T14:22:00Z',
                        'url': 'https://youtube.com/watch?v=def456',
                        'video_id': 'def456',
                    },
                    'source': 'synthetic'
                }
            ]
            source_used = 'synthetic_dry_run'
        else:
            print("No YouTube source found.")
            print(f"  Checked Google Takeout at: {args.takeout_dir}")
            if args.user_file:
                print(f"  Checked user file at: {args.user_file}")
            print("\nTo ingest YouTube Saved/Watch Later:")
            print("  1. Download Google Takeout (takeout.google.com > YouTube > Watch history / Watch Later / Playlists)")
            print(f"     Extract it at: {args.takeout_dir}")
            print("  OR")
            print("  2. Create a JSON/CSV file with your saved videos (title, channel, timestamp, url, video_id)")
            print("     Then run this script with --user-file /path/to/your_file.json")
            print("\nCollection vault_youtube NOT created (empty).")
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
        
        new_id = f"yt-{source_used}-{idx}-{text_hash(clean_text)[:8]}"
        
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