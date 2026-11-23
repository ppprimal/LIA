#!/usr/bin/env python3
"""Tranche 3: re-indicizza vault_obsidian_canonico in vault_obsidian_v2 con testo leggibile.

--dry-run (default): trova i file canonici, costruisce i testi, stampa 3 esempi e i
  conteggi. Nessuna scrittura su Chroma. Scrive solo il JSON di audit in .handoffs/.
--apply: crea vault_obsidian_v2 (spazio L2 default, nessun hnsw:space) e lo popola con
  embedding embeddinggemma-2:740m via Ollama, batch 32, timeout 600s. Upsert by id:
  nessuna cancellazione, nessuna collezione toccata. vault_obsidian_canonico resta
  intatto come fallback.

Adattato da database_vault/split_skill_repo.py (dry-run/apply, conteggi, JSON di audit)
e da database_vault/loop2_canonical.py (embed_batch, redact, ids, metadata).
"""
import argparse
import json
import os
import re
import sys
import unicodedata
import urllib.request
from datetime import datetime, timezone

os.environ.setdefault("ANONYMIZED_TELEMETRY", "False")
os.environ.setdefault("CHROMA_TELEMETRY_ENABLED", "False")
sys.path.insert(0, "/Users/apple/Desktop/LIA/database_vault")
import chromadb

CANON_ROOT = "/Volumes/OMEGA_rw/VAULT_OBSIDIAN_ORGANIZZATO/CANONICI"
CHROMA_DIR = "/Users/apple/Desktop/LIA/database_vault/chroma"
SOURCE = "vault_obsidian_canonico"
TARGET = "vault_obsidian_v2"
MODEL = "embeddinggemma-2:740m"
OLLAMA_URL = "http://127.0.0.1:11434/api/embed"
BATCH = 32
TIMEOUT = 600
ATTESI = 65
BODY_CHARS = 3000
DRYRUN_JSON = "/Users/apple/Desktop/LIA/.handoffs/obsidian_v2_dryrun.json"
APPLY_JSON = "/Users/apple/Desktop/LIA/.handoffs/obsidian_v2_apply.json"

SEGRETI = re.compile(r"(sk-[A-Za-z0-9_-]{8,}|ntn_[A-Za-z0-9]{8,}|ghp_[A-Za-z0-9]{8,})")
FM = re.compile(r"^---\s*\n(.*?)\n---\s*\n", re.S)


def stamp():
    return datetime.now(timezone.utc).isoformat()


def redact(x):
    return SEGRETI.sub("[REDACTED]", str(x))


def pulisci(v):
    v = (v or "").strip()
    if len(v) >= 2 and v[0] == v[-1] and v[0] in ("'", '"'):
        v = v[1:-1].strip()
    return v


def trova_file():
    out = []
    for root, dirs, names in os.walk(CANON_ROOT):
        for n in names:
            if (n.endswith(".md") and not n.startswith("INDICE")
                    and not n.startswith("REPORT") and not n.startswith("._")):
                out.append(os.path.join(root, n))
    return sorted(out)


def parse_file(path):
    raw = open(path, encoding="utf-8", errors="replace").read()
    m = FM.match(raw)
    fm = {}
    body = raw
    if m:
        for line in m.group(1).splitlines():
            kv = re.match(r"^([\w_]+):\s*(.*)$", line)
            if kv:
                fm[kv.group(1)] = pulisci(kv.group(2))
        body = raw[m.end():]

    tipo_raw = fm.get("tipo", "voce_canonica")
    if "gruppo" in tipo_raw:
        kind = "gruppo"
    elif "skill" in tipo_raw:
        kind = "skill"
    else:
        kind = "database"

    cid = fm.get("gruppo") or fm.get("skill") or fm.get("database")
    if not cid:
        mm = re.search(r"\b((?:DB|GRP|SKILL)-[A-Za-z0-9]+)", os.path.basename(path))
        cid = mm.group(1) if mm else os.path.splitext(os.path.basename(path))[0]

    titolo = fm.get("titolo_gruppo")
    if not titolo:
        h = re.search(r"^#\s+(.+)$", body, re.M)
        titolo = h.group(1).strip() if h else os.path.splitext(os.path.basename(path))[0]

    argomento = (fm.get("argomento") or fm.get("categoria")
                 or os.path.basename(os.path.dirname(path)))

    chiavi = ""
    for line in body.splitlines():
        if line.strip().lower().startswith("chiavi di richiamo:"):
            chiavi = line.strip()
            break

    corpo = re.sub(r"\n{3,}", "\n\n", body).strip()

    testo = (
        f"{tipo_raw} {kind}:{cid}: {titolo}. "
        f"Argomento: {argomento}. "
        f"Decisione: {fm.get('decisione', '')}. "
        f"Chiavi: {chiavi}. "
        f"Contenuto: {corpo[:BODY_CHARS]}"
    )
    testo = redact(unicodedata.normalize("NFKC", testo))
    meta = {"tipo": kind, "canonical_id": cid, "argomento": argomento,
            "percorso": path}
    return {"id": f"{kind}:{cid}", "metadata": meta, "text": testo}


def costruisci():
    files = trova_file()
    records = [parse_file(p) for p in files]
    ids = [r["id"] for r in records]
    dup = len(ids) - len(set(ids))
    return records, len(files), dup


def embed_batch(texts):
    payload = json.dumps({"model": MODEL, "input": texts,
                          "keep_alive": "30m"}).encode("utf-8")
    req = urllib.request.Request(OLLAMA_URL, data=payload,
                                 headers={"Content-Type": "application/json"},
                                 method="POST")
    with urllib.request.urlopen(req, timeout=TIMEOUT) as r:
        data = json.loads(r.read().decode("utf-8"))
    return data["embeddings"]


def write_json(path, payload):
    with open(path, "w", encoding="utf-8") as f:
        json.dump(payload, f, ensure_ascii=False, indent=2)
    print(f"JSON scritto: {path}", flush=True)


def esempi(records, n=3):
    picks = []
    idx = [0, len(records) // 2, len(records) - 1][:n]
    for i in idx:
        r = records[i]
        picks.append({"id": r["id"], "metadata": r["metadata"],
                      "testo": r["text"][:900], "lunghezza_testo": len(r["text"])})
    return picks


def main():
    ap = argparse.ArgumentParser(description="Re-index Obsidian canonico -> vault_obsidian_v2")
    ap.add_argument("--dry-run", action="store_true", help="default: nessuna scrittura")
    ap.add_argument("--apply", action="store_true", help="crea e popola vault_obsidian_v2")
    args = ap.parse_args()
    if args.apply and args.dry_run:
        ap.error("--apply e --dry-run sono mutuamente esclusivi")
    apply_mode = args.apply

    client = chromadb.PersistentClient(path=CHROMA_DIR)
    presenti = {c.name for c in client.list_collections()}
    source_count = client.get_collection(SOURCE).count() if SOURCE in presenti else "assente"
    target_count = client.get_collection(TARGET).count() if TARGET in presenti else "assente"

    records, nfiles, dup = costruisci()
    print(f"file_trovati={nfiles} records={len(records)} id_duplicati={dup} "
          f"{SOURCE}={source_count} {TARGET}={target_count} "
          f"modalita={'apply' if apply_mode else 'dry-run'} timestamp={stamp()}",
          flush=True)
    if nfiles != ATTESI:
        print(f"ATTENZIONE: attesi {ATTESI} file workorder, trovati {nfiles}", flush=True)
    if dup:
        print("ERRORE: id duplicati nei file canonici", flush=True)
        sys.exit(2)
    if len(records) != nfiles:
        print("ERRORE: records != file", flush=True)
        sys.exit(2)

    if not apply_mode:
        for e in esempi(records):
            print(f"[{e['id']}] lunghezza={e['lunghezza_testo']} meta={e['metadata']}",
                  flush=True)
            print(f"  {e['testo'][:600]}", flush=True)
        write_json(DRYRUN_JSON, {
            "modalita": "dry-run", "timestamp": stamp(),
            "root": CANON_ROOT, "attesi_workorder": ATTESI,
            "file_trovati": nfiles, "records": len(records), "id_duplicati": dup,
            SOURCE: source_count, TARGET: target_count,
            "modello": MODEL, "batch": BATCH, "timeout": TIMEOUT,
            "esempi": esempi(records),
            "records_completi": [{"id": r["id"], "metadata": r["metadata"],
                                  "testo": r["text"]} for r in records],
        })
        print("DRY-RUN OK: nessuna scrittura su Chroma", flush=True)
        return

    print(f"count_sorgente_prima={source_count} (invariato)", flush=True)
    col = client.get_or_create_collection(TARGET)
    print(f"collection {TARGET}: count_iniziale={col.count()} "
          "(spazio L2 default, nessun hnsw:space)", flush=True)
    scritti = 0
    for i in range(0, len(records), BATCH):
        batch = records[i:i + BATCH]
        vecs = embed_batch([r["text"] for r in batch])
        col.upsert(ids=[r["id"] for r in batch],
                   documents=[r["text"] for r in batch],
                   metadatas=[r["metadata"] for r in batch],
                   embeddings=vecs)
        scritti += len(batch)
        print(f"  batch {i // BATCH + 1}: +{len(batch)} "
              f"(tot {col.count()}) dim={len(vecs[0])}", flush=True)

    post_source = client.get_collection(SOURCE).count() if SOURCE in presenti else "assente"
    post_target = col.count()
    ok = (post_target == len(records) == nfiles and post_source == source_count)
    print(f"verifica={'OK' if ok else 'FALLITA'}: {TARGET}={post_target} "
          f"(atteso {len(records)}), {SOURCE}={post_source} "
          f"(prima {source_count})", flush=True)
    conf = col.configuration_json
    print(f"config {TARGET}: {json.dumps(conf, ensure_ascii=False)[:400]}", flush=True)
    write_json(APPLY_JSON, {
        "modalita": "apply", "timestamp": stamp(),
        "file_trovati": nfiles, "attesi_workorder": ATTESI,
        "scritti": scritti, "modello": MODEL, "batch": BATCH,
        "prima": {SOURCE: source_count, TARGET: target_count},
        "dopo": {SOURCE: post_source, TARGET: post_target},
        "verifica_ok": ok,
        "configuration_json": conf,
        "nota": "Nessuna cancellazione: vault_obsidian_canonico resta intatto come fallback.",
    })
    if not ok:
        sys.exit(3)


if __name__ == "__main__":
    main()
