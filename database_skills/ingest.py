#!/usr/bin/env python3
"""Ingest all SKILL.md files into ChromaDB (Ollama EmbeddingGemma), merging duplicate/similar skill docs inside the DB only."""

import hashlib
import json
import os
import sys
import time
import urllib.request
from datetime import datetime, timezone

os.environ.setdefault("ANONYMIZED_TELEMETRY", "False")
os.environ.setdefault("CHROMA_TELEMETRY_ENABLED", "False")

import chromadb
import yaml

MODEL = "embeddinggemma-2:740m"
DIMS = 768
OLLAMA_URL = "http://localhost:11434/api/embed"
BATCH = 32
BODY_CHARS = 1500
DESC_META_CHARS = 500

HERE = os.path.dirname(os.path.abspath(__file__))
CHROMA_DIR = os.path.join(HERE, "chroma")
MANIFEST = os.path.join(HERE, "manifest.json")

MUSE_SKILLS = "/Users/apple/.local/share/muse/skills"
ROOTS = {
    "claude": "/Users/apple/.claude/skills",
    "agents": "/Users/apple/.agents/skills",
    "muse": MUSE_SKILLS,
    "opencode": "/Users/apple/.config/opencode/skills",
    "hermes": "/Users/apple/.hermes/skills",
    "antigravity": "/Users/apple/.gemini/antigravity/skills",
    "cursor": "/Users/apple/.cursor/skills",
    "cursor-builtin": "/Users/apple/.cursor/skills-cursor",
    "helicon": MUSE_SKILLS,
}


def find_skills(root):
    """Recursively find SKILL.md files, following directory symlinks without looping."""
    found = []
    seen_dirs = set()

    def walk(directory):
        real = os.path.realpath(directory)
        if real in seen_dirs:
            return
        seen_dirs.add(real)
        try:
            entries = os.listdir(directory)
        except OSError:
            return
        for entry in entries:
            path = os.path.join(directory, entry)
            if os.path.isfile(path) and entry == "SKILL.md":
                found.append(path)
            elif os.path.isdir(path):
                walk(path)

    walk(root)
    return sorted(found)


def parse_skill(path):
    """Return (name, description, body) from a SKILL.md file."""
    with open(path, "r", encoding="utf-8") as fh:
        raw = fh.read()

    name = os.path.basename(os.path.dirname(path)) or "skill"
    description = ""
    body = raw

    if raw.startswith("---"):
        end = raw.find("\n---", 3)
        if end != -1:
            header = raw[3:end].strip("\n")
            body = raw[end + 4:].lstrip("\n")
            try:
                meta = yaml.safe_load(header) or {}
                if isinstance(meta, dict):
                    if meta.get("name"):
                        name = str(meta["name"])
                    if meta.get("description"):
                        description = str(meta["description"])
            except yaml.YAMLError:
                pass

    return name, description, body


def norm(value):
    return " ".join(str(value).lower().split())


def content_hash(name, description, body):
    key = norm(name) + "\x00" + norm(description) + "\x00" + norm(body)
    return hashlib.sha256(key.encode("utf-8")).hexdigest()


def embed(texts, retries=4):
    """Embed a batch of texts via Ollama /api/embed."""
    payload = json.dumps({"model": MODEL, "input": texts}).encode("utf-8")
    last_err = None
    for attempt in range(retries):
        try:
            req = urllib.request.Request(
                OLLAMA_URL,
                data=payload,
                headers={"Content-Type": "application/json"},
                method="POST",
            )
            with urllib.request.urlopen(req, timeout=120) as resp:
                data = json.loads(resp.read().decode("utf-8"))
            vectors = data["embeddings"]
            if len(vectors) != len(texts):
                raise ValueError(f"expected {len(texts)} embeddings, got {len(vectors)}")
            return vectors
        except Exception as exc:  # noqa: BLE001
            last_err = exc
            time.sleep(1.5 * (attempt + 1))
    raise RuntimeError(f"Ollama embed failed after {retries} attempts: {last_err}")


def main():
    os.makedirs(CHROMA_DIR, exist_ok=True)
    client = chromadb.PersistentClient(path=CHROMA_DIR)
    try:
        client.delete_collection("skills")
    except Exception:  # noqa: BLE001
        pass
    collection = client.create_collection("skills")

    raw = []
    per_harness = {h: 0 for h in ROOTS}
    errors = 0

    for harness, root in ROOTS.items():
        if not os.path.isdir(root):
            print(f"WARN missing root: {root}", file=sys.stderr)
            continue
        for path in find_skills(root):
            try:
                name, description, body = parse_skill(path)
                rel = os.path.relpath(path, root)
                chunk = body[:BODY_CHARS]
                text = f"{name}\n{description}\n{chunk}"
                raw.append(
                    {
                        "harness": harness,
                        "name": name,
                        "description": description,
                        "body": chunk,
                        "text": text,
                        "path": os.path.abspath(path),
                        "doc_id": f"{harness}:{rel}",
                    }
                )
                per_harness[harness] += 1
            except Exception as exc:  # noqa: BLE001
                errors += 1
                print(f"ERROR reading {path}: {exc}", file=sys.stderr)

    raw_total = len(raw)

    # Group by normalized name, then merge docs sharing normalized description
    # (or an identical normalized name+description+body hash) inside the DB only.
    by_name = {}
    for doc in raw:
        by_name.setdefault(norm(doc["name"]), []).append(doc)

    merged_docs = []
    merged_groups = 0
    for name_key, group in by_name.items():
        # Identical normalized text implies an identical description, so
        # grouping by normalized name + description covers both merge rules.
        by_desc = {}
        for doc in group:
            by_desc.setdefault(norm(doc["description"]), []).append(doc)
        for docs in by_desc.values():
            canonical = max(docs, key=lambda d: len(d["body"]))
            sources = sorted({d["harness"] for d in docs})
            paths = sorted({d["path"] for d in docs})
            h = content_hash(canonical["name"], canonical["description"], canonical["body"])
            if len(docs) > 1:
                merged_groups += 1
                doc_id = f"merged:{name_key}:{h[:12]}"
            else:
                doc_id = canonical["doc_id"]
            metadata = {
                "name": canonical["name"],
                "harness": sources[0] if sources else "",
                "description": canonical["description"][:DESC_META_CHARS],
                "path": canonical["path"],
                "harnesses": ",".join(sources),
                "paths": json.dumps(paths, ensure_ascii=False),
                "merged_from": len(docs),
            }
            merged_docs.append(
                {"id": doc_id, "text": canonical["text"], "metadata": metadata}
            )

    collection_total = len(merged_docs)
    for start in range(0, collection_total, BATCH):
        end = min(start + BATCH, collection_total)
        batch = merged_docs[start:end]
        vectors = embed([d["text"] for d in batch])
        collection.add(
            ids=[d["id"] for d in batch],
            embeddings=vectors,
            documents=[d["text"] for d in batch],
            metadatas=[d["metadata"] for d in batch],
        )
        print(f"ingested {end}/{collection_total}", file=sys.stderr)

    manifest = {
        "collection": "skills",
        "model": MODEL,
        "total": collection_total,
        "per_harness": per_harness,
        "errors": errors,
        "dims": DIMS,
        "built_at": datetime.now(timezone.utc).isoformat(),
        "raw_total": raw_total,
        "collection_total": collection_total,
        "merged_groups": merged_groups,
        "merged_away": raw_total - collection_total,
    }
    with open(MANIFEST, "w", encoding="utf-8") as fh:
        json.dump(manifest, fh, indent=2, ensure_ascii=False)

    print(json.dumps(manifest, indent=2, ensure_ascii=False))


if __name__ == "__main__":
    main()
