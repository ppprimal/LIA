#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
Ingest CodeSearchNet Python subset into local ChromaDB test collection.
Uses embeddinggemma-2 via Ollama (768d, NO projection).
"""

import json
import os
import sys
import time
from pathlib import Path
from typing import Any

import chromadb
from datasets import load_dataset
from tqdm import tqdm

# Config
OLLAMA_URL = os.environ.get("CORA_OLLAMA_URL", "http://127.0.0.1:11434")
OLLAMA_MODEL = os.environ.get("CORA_OLLAMA_MODEL", "embeddinggemma-2:740m")
CHROMA_PATH = "/Volumes/OMEGA_rw/LIA_PREFATTI/chroma_test"
COLLECTION_NAME = "prefatti_codesearchnet_test"
DATA_DIR = "/Volumes/OMEGA_rw/LIA_PREFATTI/codesearchnet"
LOG_FILE = "/Volumes/OMEGA_rw/LIA_PREFATTI/cycle_1.json"
REPORT_FILE = "/Users/apple/Desktop/LIA/.handoffs/chroma-prefatti-ingest-report.md"
TARGET_PAIRS = 1000
FALLBACK_PAIRS = 1000
BATCH_SIZE = 100


def log_progress(step: str, status: str, details: dict[str, Any] | None = None):
    """Log progress to JSON file."""
    entry = {
        "timestamp": time.strftime("%Y-%m-%dT%H:%M:%S"),
        "step": step,
        "status": status,
        "details": details or {}
    }
    with open(LOG_FILE, "a", encoding="utf-8") as f:
        f.write(json.dumps(entry, ensure_ascii=False) + "\n")
    print(f"[{entry['timestamp']}] {step}: {status} {details or ''}")


def ollama_embed(texts: list[str]) -> list[list[float]]:
    """Get embeddings from Ollama."""
    import urllib.request
    import json as _json

    url = f"{OLLAMA_URL}/api/embed"
    out: list[list[float]] = []

    for i in range(0, len(texts), 32):
        chunk = [t[:4000] for t in texts[i:i + 32]]
        req = urllib.request.Request(
            url,
            data=_json.dumps({"model": OLLAMA_MODEL, "input": chunk}).encode("utf-8"),
            headers={"Content-Type": "application/json"}
        )
        with urllib.request.urlopen(req, timeout=120) as resp:
            data = _json.loads(resp.read().decode("utf-8"))
        vecs = data.get("embeddings") or []
        if len(vecs) != len(chunk):
            raise RuntimeError(f"Ollama returned {len(vecs)} embeddings for {len(chunk)} inputs")
        out.extend([[float(x) for x in v] for v in vecs])
    return out


def check_ollama() -> int:
    """Test Ollama and return embedding dimension."""
    vec = ollama_embed(["test embedding dimension"])
    dim = len(vec[0])
    log_progress("ollama_check", "success", {"model": OLLAMA_MODEL, "dimension": dim})
    return dim


def download_dataset(limit: int) -> list[dict]:
    """Download CodeSearchNet Python subset."""
    log_progress("download_start", "started", {"target": limit})

    ds = load_dataset("code-search-net/code_search_net", "python", split="train", streaming=True)

    pairs = []
    for i, row in enumerate(ds):
        if i >= limit:
            break
        code = row.get("whole_func_string", "") or row.get("code", "") or ""
        query = row.get("func_documentation_string", "") or row.get("query", "") or ""
        if code and query:
            pairs.append({
                "code": code,
                "query": query,
                "language": row.get("language", "python"),
                "repo": row.get("repo", ""),
                "path": row.get("path", ""),
                "sha": row.get("sha", ""),
                "id": f"csn_{i}"
            })

    log_progress("download_complete", "success", {"pairs": len(pairs)})
    return pairs


def save_pairs(pairs: list[dict]):
    """Save pairs to disk for reference."""
    Path(DATA_DIR).mkdir(parents=True, exist_ok=True)
    out_file = Path(DATA_DIR) / "codesearchnet_python.jsonl"
    with open(out_file, "w", encoding="utf-8") as f:
        for p in pairs:
            f.write(json.dumps(p, ensure_ascii=False) + "\n")
    log_progress("save_pairs", "success", {"file": str(out_file), "count": len(pairs)})


def ingest_to_chroma(pairs: list[dict], dim: int):
    """Ingest pairs into ChromaDB."""
    log_progress("chroma_init", "started", {"path": CHROMA_PATH, "collection": COLLECTION_NAME})

    client = chromadb.PersistentClient(path=CHROMA_PATH)
    col = client.get_or_create_collection(
        COLLECTION_NAME,
        metadata={"hnsw:space": "cosine"}
    )

    # Prepare batch data
    ids = []
    documents = []
    embeddings = []
    metadatas = []

    for i, p in enumerate(tqdm(pairs, desc="Preparing embeddings")):
        text = f"CODE:\n{p['code']}\n\nQUERY:\n{p['query']}"
        ids.append(p["id"])
        documents.append(text)
        metadatas.append({
            "source": "codesearchnet",
            "language": p["language"],
            "repo": p["repo"],
            "path": p["path"],
            "sha": p["sha"][:40] if p["sha"] else "",
            "has_code": bool(p["code"]),
            "has_query": bool(p["query"])
        })

    # Get embeddings in batches
    log_progress("embedding_start", "started", {"count": len(documents)})
    for i in range(0, len(documents), BATCH_SIZE):
        batch_docs = documents[i:i + BATCH_SIZE]
        batch_embs = ollama_embed(batch_docs)
        embeddings.extend(batch_embs)
        if (i // BATCH_SIZE) % 10 == 0:
            log_progress("embedding_progress", "ongoing", {"done": i + len(batch_docs), "total": len(documents)})

    log_progress("embedding_complete", "success", {"count": len(embeddings), "dim": len(embeddings[0]) if embeddings else 0})

    # Insert into ChromaDB
    log_progress("chroma_upsert", "started", {"count": len(ids)})
    for i in range(0, len(ids), BATCH_SIZE):
        part = slice(i, i + BATCH_SIZE)
        col.upsert(
            ids=ids[part],
            documents=documents[part],
            embeddings=[[float(x) for x in e] for e in embeddings[part]],
            metadatas=metadatas[part]
        )

    count = col.count()
    log_progress("chroma_complete", "success", {"collection_count": count})
    return count


def run_sample_queries() -> list[dict]:
    """Run 3 sample queries and return results."""
    log_progress("sample_queries", "started", {})

    client = chromadb.PersistentClient(path=CHROMA_PATH)
    col = client.get_collection(COLLECTION_NAME)

    queries = [
        "async http client python",
        "parse json",
        "read csv file"
    ]

    results = []
    for q in queries:
        q_emb = ollama_embed([q])[0]
        res = col.query(
            query_embeddings=[q_emb],
            n_results=5,
            include=["documents", "metadatas", "distances"]
        )

        hits = []
        for i in range(len(res["ids"][0])):
            hits.append({
                "rank": i + 1,
                "id": res["ids"][0][i],
                "distance": float(res["distances"][0][i]),
                "similarity": 1.0 - float(res["distances"][0][i]),
                "metadata": res["metadatas"][0][i],
                "preview": res["documents"][0][i][:300]
            })
        results.append({"query": q, "hits": hits})
        log_progress(f"query_{q.replace(' ', '_')}", "success", {"hits": len(hits)})

    return results


def generate_report(pairs_count: int, chroma_count: int, dim: int, query_results: list[dict]):
    """Generate final report."""
    lines = [
        "# Chroma Prefatti Ingest Report — CodeSearchNet Python",
        "",
        f"*Generated: {time.strftime('%Y-%m-%d %H:%M:%S')}*",
        "",
        "## Configurazione",
        "",
        "| Parametro | Valore |",
        "|-----------|--------|",
        f"| Dataset | code-search-net/code_search_net (python) |",
        f"| Coppie scaricate | {pairs_count} |",
        f"| Embedding model | {OLLAMA_MODEL} (Ollama) |",
        f"| Dimensione vettori | {dim}d (NO proiezione) |",
        f"| ChromaDB path | {CHROMA_PATH} |",
        f"| Collection | {COLLECTION_NAME} |",
        f"| Vettori in collection | {chroma_count} |",
        "",
        "## Query Campione",
        "",
    ]

    for qr in query_results:
        lines.append(f"### Query: `{qr['query']}`")
        lines.append("")
        lines.append("| Rank | ID | Distance | Similarity | Repo | Path |")
        lines.append("|------|-----|----------|------------|------|------|")
        for h in qr["hits"]:
            meta = h["metadata"]
            lines.append(
                f"| {h['rank']} | {h['id']} | {h['distance']:.4f} | {h['similarity']:.4f} | "
                f"{meta.get('repo', '')[:30]} | {meta.get('path', '')[:50]} |"
            )
        lines.append("")

    lines.extend([
        "---",
        "",
        "## Log Avanzamento",
        f"File: `{LOG_FILE}`",
        "",
        "## Note",
        "- Nessuna proiezione dimensionale: vettori 768d nativi da embeddinggemma-2",
        "- Collection separata di test (non tocca vault principale)",
        "- Server ChromaDB non riavviato (usa PersistentClient locale)",
        "- Dataset scaricato in streaming da HuggingFace",
    ])

    Path(REPORT_FILE).write_text("\n".join(lines), encoding="utf-8")
    log_progress("report_generated", "success", {"file": REPORT_FILE})


def main():
    """Main ingestion pipeline."""
    start_time = time.time()

    # Initialize log
    if Path(LOG_FILE).exists():
        Path(LOG_FILE).unlink()
    log_progress("pipeline_start", "started", {"target_pairs": TARGET_PAIRS})

    try:
        # 1. Check Ollama and get dimension
        dim = check_ollama()

        # 2. Download dataset (try 5000, fallback to 1000)
        try:
            pairs = download_dataset(TARGET_PAIRS)
        except Exception as e:
            log_progress("download_fallback", "warning", {"error": str(e), "fallback": FALLBACK_PAIRS})
            pairs = download_dataset(FALLBACK_PAIRS)

        if not pairs:
            log_progress("pipeline_failed", "error", {"reason": "No pairs downloaded"})
            return 1

        # 3. Save pairs
        save_pairs(pairs)

        # 4. Ingest to ChromaDB
        chroma_count = ingest_to_chroma(pairs, dim)

        # 5. Run sample queries
        query_results = run_sample_queries()

        # 6. Generate report
        generate_report(len(pairs), chroma_count, dim, query_results)

        elapsed = time.time() - start_time
        log_progress("pipeline_complete", "success", {"elapsed_seconds": round(elapsed, 1)})
        print(f"\n✅ Pipeline completata in {elapsed:.1f}s")
        print(f"📊 Report: {REPORT_FILE}")
        print(f"📝 Log: {LOG_FILE}")
        return 0

    except Exception as e:
        log_progress("pipeline_failed", "error", {"error": str(e), "type": type(e).__name__})
        import traceback
        traceback.print_exc()
        return 1


if __name__ == "__main__":
    sys.exit(main())