#!/usr/bin/env python3
"""Dedup di vault_eventi: normalizzazione NFKC + lower + spazi compattati.
--dry-run (default) non scrive sul DB e produce .handoffs/dedup_eventi_dryrun.json.
--apply cancella solo gli id duplicati, a batch di 500, mantenendo un keeper per gruppo.
"""
import argparse
import json
import os
import re
import sys
import unicodedata
from collections import defaultdict
from datetime import datetime, timezone

sys.path.insert(0, "/Users/apple/Desktop/LIA/database_vault")
import chromadb

CHROMA_DIR = "/Users/apple/Desktop/LIA/database_vault/chroma"
COLLECTION = "vault_eventi"
DRYRUN_JSON = "/Users/apple/Desktop/LIA/.handoffs/dedup_eventi_dryrun.json"
APPLY_JSON = "/Users/apple/Desktop/LIA/.handoffs/dedup_eventi_apply.json"
PAGE = 5000
BATCH = 500


def norm_text(testo):
    return re.sub(r"\s+", " ", unicodedata.normalize("NFKC", str(testo or "")).lower()).strip()


def load_existing_texts(col):
    existing = set()
    for offset in range(0, col.count(), PAGE):
        res = col.get(limit=PAGE, offset=offset, include=["documents"])
        existing.update(norm_text(d) for d in res["documents"])
    return existing


def meta_score(meta):
    if not meta:
        return 0
    return sum(1 for v in meta.values() if v is not None and v != "" and v != [] and v != {})


def load_all(col):
    records = {}
    total = col.count()
    for offset in range(0, total, PAGE):
        res = col.get(limit=PAGE, offset=offset, include=["documents", "metadatas"])
        for rid, doc, meta in zip(res["ids"], res["documents"], res["metadatas"]):
            records[rid] = (doc, meta)
        print(f"lettura pagina offset={offset}: {len(res['ids'])} documenti", flush=True)
    return records


def analyze(records):
    groups = defaultdict(list)
    for rid, (doc, meta) in records.items():
        groups[norm_text(doc)].append((rid, meta))

    duplicated = {k: v for k, v in groups.items() if len(v) > 1}
    delete_ids = []
    keepers = {}
    top = []
    metadati_diversi = 0

    for norm, members in duplicated.items():
        variants = {json.dumps(m or {}, sort_keys=True, ensure_ascii=False) for _, m in members}
        if len(variants) > 1:
            metadati_diversi += 1
        keeper = min(members, key=lambda x: (-meta_score(x[1]), x[0]))
        keepers[norm] = keeper[0]
        duplicates_ids = sorted(rid for rid, _ in members if rid != keeper[0])
        delete_ids.extend(duplicates_ids)
        top.append({
            "testo_normalizzato": norm[:160],
            "copie": len(members),
            "keeper": keeper[0],
            "meta_score_keeper": meta_score(keeper[1]),
            "varianti_metadati": len(variants),
            "da_cancellare": len(duplicates_ids),
        })

    top.sort(key=lambda x: -x["copie"])
    stats = {
        "totali": len(records),
        "unici": len(groups),
        "duplicati_extra": sum(len(v) - 1 for v in duplicated.values()),
        "gruppi_duplicati": len(duplicated),
        "gruppi_con_metadati_diversi": metadati_diversi,
    }
    return stats, sorted(delete_ids), keepers, top[:10]


def print_stats(label, stats):
    print(f"[{label}] totali={stats['totali']} unici={stats['unici']} "
          f"duplicati_extra={stats['duplicati_extra']} "
          f"gruppi_duplicati={stats['gruppi_duplicati']} "
          f"gruppi_con_metadati_diversi={stats['gruppi_con_metadati_diversi']}", flush=True)


def write_json(path, payload):
    with open(path, "w", encoding="utf-8") as f:
        json.dump(payload, f, ensure_ascii=False, indent=2)
    print(f"JSON scritto: {path}", flush=True)


def main():
    ap = argparse.ArgumentParser(description="Dedup testi di vault_eventi")
    ap.add_argument("--dry-run", action="store_true", help="default: nessuna scrittura")
    ap.add_argument("--apply", action="store_true", help="cancella i duplicati a batch di 500")
    args = ap.parse_args()
    if args.apply and args.dry_run:
        ap.error("--apply e --dry-run sono mutuamente esclusivi")
    apply_mode = args.apply

    os.environ.setdefault("ANONYMIZED_TELEMETRY", "False")
    client = chromadb.PersistentClient(path=CHROMA_DIR)
    col = client.get_collection(COLLECTION)
    print(f"collezione={COLLECTION} count_iniziale={col.count()} "
          f"modalita={'apply' if apply_mode else 'dry-run'} "
          f"timestamp={datetime.now(timezone.utc).isoformat()}", flush=True)

    records = load_all(col)
    stats, delete_ids, keepers, top = analyze(records)
    print_stats("PRIMA", stats)
    print(f"keeper calcolati: {len(keepers)}; id da cancellare: {len(delete_ids)}", flush=True)
    for i, g in enumerate(top, 1):
        print(f"top{i}: copie={g['copie']} keeper={g['keeper']} "
              f"varianti_meta={g['varianti_metadati']} testo={g['testo_normalizzato']!r}", flush=True)

    if not apply_mode:
        write_json(DRYRUN_JSON, {
            "modalita": "dry-run",
            "timestamp": datetime.now(timezone.utc).isoformat(),
            "collezione": COLLECTION,
            "count_chroma": col.count(),
            **stats,
            "id_da_cancellare": len(delete_ids),
            "top_gruppi": top,
        })
        if stats["duplicati_extra"] != len(delete_ids):
            print("ERRORE: conteggio duplicati inconsistente", flush=True)
            sys.exit(2)
        return

    cancellati = 0
    for i in range(0, len(delete_ids), BATCH):
        batch = delete_ids[i:i + BATCH]
        col.delete(ids=batch)
        cancellati += len(batch)
        print(f"delete batch {i // BATCH + 1}: -{len(batch)} (cancellati {cancellati}/{len(delete_ids)})", flush=True)

    after_records = load_all(col)
    after_stats, after_delete, after_keepers, after_top = analyze(after_records)
    print_stats("DOPO", after_stats)
    print(f"count_chroma_dopo={col.count()}", flush=True)
    write_json(APPLY_JSON, {
        "modalita": "apply",
        "timestamp": datetime.now(timezone.utc).isoformat(),
        "collezione": COLLECTION,
        "prima": stats,
        "dopo": after_stats,
        "cancellati": cancellati,
        "count_chroma_finale": col.count(),
        "verifica_attesa": 12057,
        "verifica_ok": col.count() == 12057 and after_stats["duplicati_extra"] == 0,
    })
    if col.count() != 12057 or after_stats["duplicati_extra"] != 0:
        print("VERIFICA FALLITA", flush=True)
        sys.exit(3)
    print("VERIFICA OK: count=12057, duplicati_extra=0", flush=True)


if __name__ == "__main__":
    main()
