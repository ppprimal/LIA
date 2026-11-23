#!/usr/bin/env python3
"""Query the skill ChromaDB collection with semantic search; print JSON only to stdout."""

import json
import os
import sys
import urllib.request

os.environ.setdefault("ANONYMIZED_TELEMETRY", "False")
os.environ.setdefault("CHROMA_TELEMETRY_ENABLED", "False")

import chromadb

MODEL = "embeddinggemma-2:740m"
OLLAMA_URL = "http://localhost:11434/api/embed"

HERE = os.path.dirname(os.path.abspath(__file__))
CHROMA_DIR = os.path.join(HERE, "chroma")


def parse_harnesses(meta):
    value = meta.get("harnesses")
    if isinstance(value, str):
        return [h for h in value.split(",") if h]
    if isinstance(value, list):
        return value
    harness = meta.get("harness", "")
    return [harness] if harness else []


def embed_query(text):
    payload = json.dumps({"model": MODEL, "input": [text], "keep_alive": "30m"}).encode("utf-8")
    req = urllib.request.Request(
        OLLAMA_URL,
        data=payload,
        headers={"Content-Type": "application/json"},
        method="POST",
    )
    with urllib.request.urlopen(req, timeout=120) as resp:
        data = json.loads(resp.read().decode("utf-8"))
    return data["embeddings"][0]


def main():
    if len(sys.argv) < 2:
        print("usage: query_skills.py \"<task text>\" [k=12]", file=sys.stderr)
        sys.exit(2)

    query = sys.argv[1]
    k = int(sys.argv[2]) if len(sys.argv) > 2 else 12

    vector = embed_query(query)
    client = chromadb.PersistentClient(path=CHROMA_DIR)
    collection = client.get_collection("skills")
    result = collection.query(
        query_embeddings=[vector],
        n_results=k,
        include=["metadatas", "distances"],
    )

    metadatas = result["metadatas"][0]
    distances = result["distances"][0]
    out = []
    for meta, distance in zip(metadatas, distances):
        out.append(
            {
                "name": meta.get("name", ""),
                "harness": meta.get("harness", ""),
                "harnesses": parse_harnesses(meta),
                "path": meta.get("path", ""),
                "description": meta.get("description", ""),
                "merged_from": int(meta.get("merged_from", 1)),
                "distance": distance,
            }
        )
    print(json.dumps(out, ensure_ascii=False))


if __name__ == "__main__":
    main()
