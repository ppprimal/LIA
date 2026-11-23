#!/usr/bin/env python3
"""Ingestione di database ChromaDB esterni nel vault LIA.

Sorgenti:
  1. chroma_datasets (StateOfTheUnion, PaulGrahamEssay, SciQ, HubermanPodcasts)
     -> collezione vault_ext_chroma_datasets
  2. gusdelact/rag-esl-islp-chromadb v2.2.0 (5 libri statistica/ML)
     -> collezione vault_ext_esl_islp

I documenti vengono ri-embeddati con embeddinggemma-2:740m (768d, cosine) via
Ollama per essere compatibili con query_vault.py. Il vettore usa i primi
EMBED_PREFIX_CHARS caratteri del chunk (il testo completo resta in Chroma).
Le Collection originali
usano all-MiniLM-L6-v2 (384d) oppure OpenAI ada-002: non vengono mai copiate
cosi' come sono. Operazione idempotente (id = sha256 sorgente+testo).

Uso:
  ingest_external_db.py --download-only     # solo download sorgenti
  ingest_external_db.py --ingest-only       # solo ingestione da cache locale
  ingest_external_db.py                     # download + ingestione
"""
import argparse
import hashlib
import importlib.util
import json
import os
import re
import sys
import time
import types
import urllib.request
from datetime import datetime, timezone

ROOT = "/Users/apple/Desktop/LIA"
VAULT_CHROMA = ROOT + "/database_vault/chroma"
RAW_DIR = ROOT + "/database_vault/external_raw"
HF_ESL_DIR = RAW_DIR + "/esl_islp_chromadb"
REPORT_JSON = ROOT + "/database_vault/external_db_report.json"
REPORT_MD = ROOT + "/database_vault/external_db_report.md"
HF_ESL_REPO = "gusdelact/rag-esl-islp-chromadb"
HF_ESL_REV = "v2.2.0"
COL_CHROMA_DATASETS = "vault_ext_chroma_datasets"
COL_ESL_ISLP = "vault_ext_esl_islp"
MODEL = "embeddinggemma-2:740m"
OLLAMA_URL = "http://127.0.0.1:11434/api/embed"
MAX_BATCH_ITEMS = 24
MAX_BATCH_CHARS = 18000
EMBED_PREFIX_CHARS = 700
TIMEOUT = 900

EXT_DATASETS = [
    ("StateOfTheUnion", "state_of_the_union", "data"),
    ("PaulGrahamEssay", "paul_graham_essay", "data"),
    ("SciQ", "sciq", "test"),
    ("HubermanPodcasts", "dexaai/huberman_on_exercise", "data"),
]
EXT_DATASETS_BY_NAME = {name: repo + " [" + split + "]"
                        for name, repo, split in EXT_DATASETS}
ESL_BOOKS = {"esl": "Elements of Statistical Learning",
             "islp": "Introduction to Statistical Learning",
             "fes": "Feature Engineering and Selection",
             "pdsh": "Python Data Science Handbook",
             "r4ds": "R for Data Science"}


def log(msg):
    print("[" + datetime.now(timezone.utc).strftime("%H:%M:%S") + "] " + str(msg), flush=True)


def install_langchain_shim():
    """chroma_datasets 0.1.5 importa langchain.text_splitter (rimosso in
    langchain>=0.2). Forniamo lo shim solo se langchain non e' installato."""
    if importlib.util.find_spec("langchain") is not None:
        return "real_langchain"
    if "langchain.text_splitter" in sys.modules:
        return "already_shimmed"
    pkg = types.ModuleType("langchain")
    sub = types.ModuleType("langchain.text_splitter")

    class CharacterTextSplitter:
        def __init__(self, chunk_size=1000, chunk_overlap=0, separator="\n"):
            self.chunk_size = chunk_size
            self.chunk_overlap = chunk_overlap
            self.separator = separator

        def split_text(self, text):
            pieces = text.split(self.separator) if self.separator else list(text)
            chunks, cur = [], ""
            for piece in pieces:
                add = piece if not cur else self.separator + piece
                if cur and len(cur) + len(add) > self.chunk_size:
                    chunks.append(cur)
                    cur = piece
                else:
                    cur += add
            if cur:
                chunks.append(cur)
            return chunks

    sub.CharacterTextSplitter = CharacterTextSplitter
    pkg.text_splitter = sub
    sys.modules["langchain"] = pkg
    sys.modules["langchain.text_splitter"] = sub
    return "compat_shim"


def download_sources():
    os.makedirs(RAW_DIR, exist_ok=True)
    from huggingface_hub import snapshot_download
    log("download HF " + HF_ESL_REPO + " rev=" + HF_ESL_REV)
    path = snapshot_download(repo_id=HF_ESL_REPO, repo_type="dataset",
                             revision=HF_ESL_REV, local_dir=HF_ESL_DIR,
                             max_workers=4)
    log("HF salvato in " + path)
    log("download chroma_datasets HF (4 sorgenti)")
    for name, repo, split in EXT_DATASETS:
        log("  " + name + " <- " + repo + " split=" + split)
    path2 = os.environ.get("HF_DATASETS_CACHE", os.path.expanduser("~/.cache/huggingface/datasets"))
    return {"esl_islp_path": path, "chroma_datasets_cache": path2}


def safe_meta(raw):
    out = {}
    src = dict(raw or {})
    nested = src.pop("metadata", None)
    if isinstance(nested, dict):
        for k, v in nested.items():
            src["src_" + str(k)] = v
    for k, v in src.items():
        if isinstance(v, (str, int, float, bool)):
            out[str(k)] = v
        elif v is None:
            continue
        else:
            out[str(k)] = str(v)[:400]
    return out


def extract_chroma_datasets():
    shim = install_langchain_shim()
    log("chroma_datasets import: " + shim)
    from datasets import load_dataset
    from chroma_datasets import (StateOfTheUnion, PaulGrahamEssay, SciQ,
                                 HubermanPodcasts)
    # I dataset HF sono cambiati dal 2023: colonna "document" invece di "text"
    # e alias "sciq" senza namespace. Richiamiamo sempre la logica di chunking
    # delle classi chroma_datasets, isolando le differenze di schema qui.
    sotu = load_dataset("chromadb/state_of_the_union", split="data")
    StateOfTheUnion.hf_data = {"text": sotu["document"]}
    SciQ.hf_data = load_dataset("allenai/sciq", split="test")
    classes = [StateOfTheUnion, PaulGrahamEssay, SciQ, HubermanPodcasts]
    rows, per_source = [], {}
    for cls in classes:
        payload = cls.to_chroma()
        ids = payload.get("ids") or []
        docs = payload.get("documents") or []
        metas = payload.get("metadatas") or []
        name = cls.__name__
        for i, (rid, doc) in enumerate(zip(ids, docs)):
            if not doc or not isinstance(doc, str) or not doc.strip():
                continue
            meta = safe_meta(metas[i] if i < len(metas) else None)
            meta.update({"source_dataset": name, "tipo": "dataset",
                         "nome": name, "doc_id": str(rid),
                         "repo_hf": dict(EXT_DATASETS_BY_NAME)[name]})
            rows.append({"id": "extcd:" + hashlib.sha256(
                (name + "\x00" + doc).encode("utf-8")).hexdigest()[:24],
                "document": doc.strip()[:12000], "metadata": meta})
        per_source[name] = len(payload.get("documents") or [])
        log("  " + name + ": " + str(per_source[name]) + " documenti")
    return rows, per_source, shim


def extract_esl_islp():
    import chromadb
    if not os.path.isfile(os.path.join(HF_ESL_DIR, "chroma.sqlite3")):
        raise RuntimeError("store Chroma ESL/ISLP mancante in " + HF_ESL_DIR)
    src = chromadb.PersistentClient(path=HF_ESL_DIR)
    rows, per_book = [], {}
    for col in src.list_collections():
        data = col.get(include=["documents", "metadatas"])
        docs = data.get("documents") or []
        metas = data.get("metadatas") or []
        for i, doc in enumerate(docs):
            if not doc or not isinstance(doc, str) or not doc.strip():
                continue
            meta = safe_meta(metas[i] if i < len(metas) else None)
            book = str(meta.get("book", col.name))
            label = ESL_BOOKS.get(book, book)
            meta.update({"source_dataset": "esl_islp:" + col.name,
                         "tipo": "libro", "nome": label,
                         "book": book, "collection_origin": col.name})
            rows.append({"id": "extbook:" + hashlib.sha256(
                (col.name + "\x00" + doc).encode("utf-8")).hexdigest()[:24],
                "document": doc.strip()[:12000], "metadata": meta})
        per_book[col.name] = len(docs)
        log("  " + col.name + ": " + str(len(docs)) + " chunk")
    return rows, per_book


def make_batches(rows):
    batch, size, out = [], 0, []
    for row in rows:
        n = len(row["document"])
        if batch and (len(batch) >= MAX_BATCH_ITEMS or size + n > MAX_BATCH_CHARS):
            out.append(batch)
            batch, size = [], 0
        batch.append(row)
        size += n
    if batch:
        out.append(batch)
    return out


def embed_batch(texts):
    payload = json.dumps({"model": MODEL, "input": texts,
                          "keep_alive": "30m"}).encode("utf-8")
    req = urllib.request.Request(OLLAMA_URL, data=payload,
                                 headers={"Content-Type": "application/json"},
                                 method="POST")
    for attempt in range(3):
        try:
            with urllib.request.urlopen(req, timeout=TIMEOUT) as resp:
                data = json.loads(resp.read().decode("utf-8"))
            vecs = data.get("embeddings") or []
            if len(vecs) != len(texts):
                raise RuntimeError("embedding count %d != %d" % (len(vecs), len(texts)))
            return vecs
        except Exception as e:
            if attempt == 2:
                raise
            log("  retry embedding " + str(e))
            time.sleep(2 * (attempt + 1))


def ingest_collection(client, name, rows):
    col = client.get_or_create_collection(name, metadata={"hnsw:space": "cosine"})
    before = col.count()
    added, skipped = 0, 0
    batches = make_batches(rows)
    log(name + ": " + str(len(rows)) + " candidati in " + str(len(batches)) + " batch")
    for bi, batch in enumerate(batches):
        ids = [r["id"] for r in batch]
        present = set(col.get(ids=ids)["ids"])
        todo = [r for r in batch if r["id"] not in present]
        skipped += len(batch) - len(todo)
        if todo:
            vecs = embed_batch([r["document"][:EMBED_PREFIX_CHARS] for r in todo])
            col.upsert(ids=[r["id"] for r in todo],
                       documents=[r["document"] for r in todo],
                       metadatas=[r["metadata"] for r in todo],
                       embeddings=vecs)
            added += len(todo)
        if (bi + 1) % 10 == 0 or bi + 1 == len(batches):
            log("  batch " + str(bi + 1) + "/" + str(len(batches)) +
                " +" + str(added) + " (tot " + str(col.count()) + ")")
    return {"collezione": name, "prima": before, "dopo": col.count(),
            "aggiunti": added, "giu_presenti": skipped,
            "candidati": len(rows), "batch": len(batches)}


def write_report(payload):
    with open(REPORT_JSON, "w", encoding="utf-8") as f:
        json.dump(payload, f, ensure_ascii=False, indent=2)
    lines = ["# Report integrazione database ChromaDB esterni", "",
             "Generato: " + payload["generato_utc"], "",
             "## Collezioni", "", "| Collezione | Documenti | Aggiunti |", "|---|---:|---:|"]
    for c in payload["collezioni"]:
        lines.append("| " + c["collezione"] + " | " + str(c["dopo"]) + " | " + str(c["aggiunti"]) + " |")
    lines += ["", "## Sorgenti", ""]
    for k, v in payload["sorgenti"].items():
        lines.append("- " + k + ": " + json.dumps(v, ensure_ascii=False))
    lines += ["", "## File", ""]
    for k, v in payload["file"].items():
        lines.append("- " + k + ": " + str(v))
    lines += ["", "Embedding: " + MODEL + " (768d, cosine) via Ollama; vettore dai primi "
              + str(payload["embedding_prefix_caratteri"]) + " caratteri del chunk.",
              "Idempotente: id sha256 sorgente+testo; nessuna cancellazione.", ""]
    with open(REPORT_MD, "w", encoding="utf-8") as f:
        f.write("\n".join(lines))
    log("report JSON: " + REPORT_JSON)
    log("report MD:   " + REPORT_MD)


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--download-only", action="store_true")
    ap.add_argument("--ingest-only", action="store_true")
    args = ap.parse_args()
    os.makedirs(RAW_DIR, exist_ok=True)
    download_info = {"esl_islp_path": HF_ESL_DIR,
                     "chroma_datasets_cache": "HF cache (vedi log)"}
    if not args.ingest_only:
        download_info = download_sources()
    if args.download_only:
        print(json.dumps(download_info, ensure_ascii=False))
        return 0

    log("estrazione chroma_datasets")
    cd_rows, cd_counts, shim = extract_chroma_datasets()
    log("estrazione esl_islp")
    esl_rows, esl_counts = extract_esl_islp()
    log("embedding e upsert")
    import chromadb
    client = chromadb.PersistentClient(path=VAULT_CHROMA)
    c1 = ingest_collection(client, COL_CHROMA_DATASETS, cd_rows)
    c2 = ingest_collection(client, COL_ESL_ISLP, esl_rows)
    payload = {
        "generato_utc": datetime.now(timezone.utc).isoformat(),
        "modello_embedding": MODEL,
        "embedding_prefix_caratteri": EMBED_PREFIX_CHARS,
        "vault_chroma": VAULT_CHROMA,
        "download": download_info,
        "sorgenti": {"chroma_datasets": cd_counts, "esl_islp": esl_counts,
                     "langchain_import": shim},
        "collezioni": [c1, c2],
        "file": {"script": os.path.abspath(__file__), "report_json": REPORT_JSON,
                 "report_md": REPORT_MD},
    }
    write_report(payload)
    print(json.dumps({"collezioni": [{"collezione": c["collezione"],
                                      "documenti": c["dopo"]} for c in (c1, c2)],
                      "report": REPORT_JSON}, ensure_ascii=False))
    return 0


if __name__ == "__main__":
    try:
        sys.exit(main())
    except Exception as e:
        log("ERRORE: " + str(e))
        print(json.dumps({"errore": str(e)}, ensure_ascii=False))
        sys.exit(1)
