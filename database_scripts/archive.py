#!/usr/bin/env python3
"""Archivio script LIA: ChromaDB PersistentClient, embedding via Ollama. Solo idraulica deterministica."""

import hashlib
import json
import os
import sys
import urllib.request
from datetime import datetime, timezone

os.environ.setdefault("ANONYMIZED_TELEMETRY", "False")
os.environ.setdefault("CHROMA_TELEMETRY_ENABLED", "False")

import chromadb

MODEL = "embeddinggemma-2:740m"
OLLAMA_URL = "http://127.0.0.1:11434/api/embed"
HERE = os.path.dirname(os.path.abspath(__file__))
CHROMA_DIR = os.path.join(HERE, "chroma")
COLLECTION = "lia_scripts"


def eprint(*a):
    print(*a, file=sys.stderr)


def fail(msg):
    print(json.dumps({"error": str(msg)}, ensure_ascii=False))
    sys.exit(1)


def normalize_code(code):
    text = str(code).replace("\r\n", "\n").replace("\r", "\n")
    lines = [line.rstrip() for line in text.split("\n")]
    return "\n".join(lines).strip()


def embed(text):
    payload = json.dumps({"model": MODEL, "input": [text], "keep_alive": "30m"}).encode("utf-8")
    req = urllib.request.Request(
        OLLAMA_URL,
        data=payload,
        headers={"Content-Type": "application/json"},
        method="POST",
    )
    with urllib.request.urlopen(req, timeout=300) as resp:
        data = json.loads(resp.read().decode("utf-8"))
    vectors = data.get("embeddings")
    if not vectors or not isinstance(vectors, list) or not vectors[0]:
        raise RuntimeError("empty embedding from Ollama")
    return vectors[0]


def get_collection():
    os.makedirs(CHROMA_DIR, exist_ok=True)
    client = chromadb.PersistentClient(path=CHROMA_DIR)
    return client.get_or_create_collection(COLLECTION)


def do_add(payload):
    task_desc = payload.get("task_desc")
    code = payload.get("code")
    if not isinstance(task_desc, str) or not task_desc.strip():
        fail("task_desc required")
    if not isinstance(code, str) or not code.strip():
        fail("code required")
    lang = str(payload.get("lang") or "")
    harness = str(payload.get("harness") or "")
    entry = str(payload.get("entry") or "")
    outcome = str(payload.get("outcome") or "")
    source_task_id = str(payload.get("source_task_id") or "")
    task_desc_clean = task_desc.strip()
    normalized = normalize_code(code)
    doc_id = hashlib.sha256(normalized.encode("utf-8")).hexdigest()
    document = task_desc_clean + "\n" + code
    vector = embed(document)
    collection = get_collection()
    metadata = {
        "task_desc": task_desc_clean,
        "lang": lang,
        "harness": harness,
        "entry": entry,
        "outcome": outcome,
        "source_task_id": source_task_id,
        "created_at": datetime.now(timezone.utc).isoformat(),
    }
    collection.upsert(
        ids=[doc_id],
        embeddings=[vector],
        documents=[document],
        metadatas=[metadata],
    )
    print(json.dumps({"ok": True, "id": doc_id}, ensure_ascii=False))
    return 0


def do_search(payload):
    query = payload.get("query")
    if not isinstance(query, str) or not query.strip():
        fail("query required")
    topk = payload.get("topk", 3)
    try:
        topk = int(topk)
    except Exception:
        fail("topk must be int")
    if topk < 1:
        topk = 1
    if topk > 20:
        topk = 20
    vector = embed(query.strip())
    collection = get_collection()
    try:
        count = collection.count()
    except Exception:
        count = 0
    if count == 0:
        print(json.dumps({"hits": []}, ensure_ascii=False))
        return 0
    n = min(topk, count)
    result = collection.query(
        query_embeddings=[vector],
        n_results=n,
        include=["metadatas", "documents", "distances"],
    )
    ids = (result.get("ids") or [[]])[0]
    metadatas = (result.get("metadatas") or [[]])[0]
    documents = (result.get("documents") or [[]])[0]
    distances = (result.get("distances") or [[]])[0]
    hits = []
    for idx, doc_id in enumerate(ids):
        meta = metadatas[idx] if idx < len(metadatas) and metadatas[idx] else {}
        doc = documents[idx] if idx < len(documents) and documents[idx] else ""
        task_desc = str(meta.get("task_desc") or "")
        if task_desc and doc.startswith(task_desc):
            code = doc[len(task_desc):].lstrip("\n")
        elif task_desc and doc.startswith(task_desc.strip()):
            code = doc[len(task_desc.strip()):].lstrip("\n")
        else:
            code = doc
        hits.append({
            "id": doc_id,
            "task_desc": task_desc,
            "code": code,
            "lang": str(meta.get("lang") or ""),
            "harness": str(meta.get("harness") or ""),
            "entry": str(meta.get("entry") or ""),
            "outcome": str(meta.get("outcome") or ""),
            "source_task_id": str(meta.get("source_task_id") or ""),
            "distance": distances[idx] if idx < len(distances) else None,
            "document": doc,
        })
    print(json.dumps({"hits": hits}, ensure_ascii=False))
    return 0


def main():
    if len(sys.argv) < 2 or sys.argv[1] not in ("add", "search"):
        fail("usage: archive.py add|search  (JSON on stdin)")
    cmd = sys.argv[1]
    raw = sys.stdin.read()
    if not raw or not raw.strip():
        fail("empty stdin JSON")
    try:
        payload = json.loads(raw)
    except Exception as exc:
        fail(f"invalid JSON: {exc}")
    if not isinstance(payload, dict):
        fail("JSON object required")
    try:
        if cmd == "add":
            return do_add(payload)
        return do_search(payload)
    except SystemExit:
        raise
    except Exception as exc:  # noqa: BLE001
        fail(str(exc))


if __name__ == "__main__":
    try:
        sys.exit(main())
    except SystemExit:
        raise
    except Exception as exc:  # noqa: BLE001
        print(json.dumps({"error": str(exc)}, ensure_ascii=False))
        sys.exit(1)
