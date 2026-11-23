#!/usr/bin/env python3
"""Tranche 2: split di vault_skill_repo in vault_repo (tipo=repo) e vault_skill (tipo=skill).

--dry-run (default): nessuna scrittura sul DB; stampa conteggi e 2 esempi per collezione.
--apply: crea/popola vault_repo e vault_skill con gli STESSI id, documenti, metadata e
embedding già presenti in vault_skill_repo (nessun nuovo embedding, nessuna cancellazione).

La collection vault_skill_repo resta intatta come fallback. Nessun hnsw:space impostato:
le nuove collection restano nello spazio L2 di default.
"""
import argparse
import json
import os
import sys
from datetime import datetime, timezone

os.environ.setdefault("ANONYMIZED_TELEMETRY", "False")
os.environ.setdefault("CHROMA_TELEMETRY_ENABLED", "False")
sys.path.insert(0, "/Users/apple/Desktop/LIA/database_vault")
import chromadb

CHROMA_DIR = "/Users/apple/Desktop/LIA/database_vault/chroma"
SOURCE = "vault_skill_repo"
TARGETS = {"repo": "vault_repo", "skill": "vault_skill"}
DRYRUN_JSON = "/Users/apple/Desktop/LIA/.handoffs/split_skill_repo_dryrun.json"
APPLY_JSON = "/Users/apple/Desktop/LIA/.handoffs/split_skill_repo_apply.json"
PAGE = 5000
BATCH = 100
ATTESI = {"repo": 297, "skill": 155}


def stamp():
    return datetime.now(timezone.utc).isoformat()


def carica_sorgente(col):
    """Legge tutti i documenti con embeddings, a pagine. Ritorna (records, conteggi)."""
    records = []
    total = col.count()
    for offset in range(0, total, PAGE):
        res = col.get(limit=PAGE, offset=offset,
                      include=["documents", "metadatas", "embeddings"])
        for rid, doc, meta, emb in zip(res["ids"], res["documents"],
                                       res["metadatas"], res["embeddings"]):
            records.append((rid, doc, meta, emb))
        print(f"lettura pagina offset={offset}: {len(res['ids'])} documenti", flush=True)
    return records


def partiziona(records):
    part = {"repo": [], "skill": []}
    ignoti = []
    for rid, doc, meta, emb in records:
        tipo = (meta or {}).get("tipo")
        if tipo in part:
            part[tipo].append((rid, doc, meta, emb))
        else:
            ignoti.append({"id": rid, "tipo": tipo})
    return part, ignoti


def esempi(rows):
    out = []
    for rid, doc, meta, emb in rows[:2]:
        out.append({"id": rid, "nome": (meta or {}).get("nome", ""),
                    "documento": (doc if doc is not None else "")[:200],
                    "embedding_dim": (len(emb) if emb is not None else 0)})
    return out


def conteggi(client, names):
    presenti = {c.name for c in client.list_collections()}
    return {n: (client.get_collection(n).count() if n in presenti else "assente")
            for n in names}


def write_json(path, payload):
    with open(path, "w", encoding="utf-8") as f:
        json.dump(payload, f, ensure_ascii=False, indent=2)
    print(f"JSON scritto: {path}", flush=True)


def main():
    ap = argparse.ArgumentParser(description="Split vault_skill_repo -> vault_repo + vault_skill")
    ap.add_argument("--dry-run", action="store_true", help="default: nessuna scrittura")
    ap.add_argument("--apply", action="store_true", help="crea e popola le due collection")
    args = ap.parse_args()
    if args.apply and args.dry_run:
        ap.error("--apply e --dry-run sono mutuamente esclusivi")
    apply_mode = args.apply

    client = chromadb.PersistentClient(path=CHROMA_DIR)
    source = client.get_collection(SOURCE)
    print(f"sorgente={SOURCE} count={source.count()} modalita="
          f"{'apply' if apply_mode else 'dry-run'} timestamp={stamp()}", flush=True)

    records = carica_sorgente(source)
    part, ignoti = partiziona(records)
    n_repo, n_skill = len(part["repo"]), len(part["skill"])
    print(f"partizione: repo={n_repo} skill={n_skill} ignoti={len(ignoti)} "
          f"totale={len(records)} (sorgente={source.count()})", flush=True)
    for tipo, n in ATTESI.items():
        reale = n_repo if tipo == "repo" else n_skill
        delta = reale - n
        print(f"  {tipo}: atteso_workorder={n} reale={reale} delta={delta:+d}", flush=True)
    if ignoti:
        print("ERRORE: documenti con tipo non riconosciuto:", ignoti[:5], flush=True)
        sys.exit(2)
    if len(records) != source.count():
        print("ERRORE: conteggio letto != conteggio sorgente", flush=True)
        sys.exit(2)

    ante = {"totale": len(records), "repo": n_repo, "skill": n_skill,
            "attesi_workorder": ATTESI, "sorgente_invariata": source.count()}

    if not apply_mode:
        for tipo in ("repo", "skill"):
            print(f"[{TARGETS[tipo]}] esempi:", flush=True)
            for e in esempi(part[tipo]):
                print(f"  {e}", flush=True)
        write_json(DRYRUN_JSON, {
            "modalita": "dry-run", "timestamp": stamp(), "sorgente": SOURCE,
            **ante,
            "esempi": {TARGETS[t]: esempi(part[t]) for t in ("repo", "skill")},
            "destinazioni_gia_presenti": conteggi(client, list(TARGETS.values())),
        })
        print("DRY-RUN OK: nessuna scrittura eseguita", flush=True)
        return

    print(f"count_sorgente_prima={source.count()}", flush=True)
    scritti = {}
    for tipo in ("repo", "skill"):
        name = TARGETS[tipo]
        col = client.get_or_create_collection(name)
        print(f"collection {name}: count_iniziale={col.count()} (spazio L2 default, "
              f"nessun hnsw:space)", flush=True)
        aggiunti = 0
        rows = part[tipo]
        for i in range(0, len(rows), BATCH):
            batch = rows[i:i + BATCH]
            col.upsert(ids=[r[0] for r in batch],
                       documents=[r[1] for r in batch],
                       metadatas=[r[2] for r in batch],
                       embeddings=[r[3] for r in batch])
            aggiunti += len(batch)
            print(f"  batch {i // BATCH + 1}: +{len(batch)} (tot {col.count()})", flush=True)
        scritti[name] = aggiunti

    post = conteggi(client, list(TARGETS.values()) + [SOURCE])
    print(f"count_dopo: {post}", flush=True)
    ok = (post["vault_repo"] == n_repo and post["vault_skill"] == n_skill
          and post[SOURCE] == ante["sorgente_invariata"])
    print(f"verifica={'OK' if ok else 'FALLITA'}: vault_repo={post['vault_repo']} "
          f"(atteso reale {n_repo}), vault_skill={post['vault_skill']} "
          f"(atteso reale {n_skill}), {SOURCE}={post[SOURCE]} "
          f"(invariato {ante['sorgente_invariata']})", flush=True)
    write_json(APPLY_JSON, {
        "modalita": "apply", "timestamp": stamp(), "sorgente": SOURCE,
        "prima": ante, "scritti": scritti, "dopo": post,
        "verifica_ok": ok,
        "nota": "Attesi workorder 297/155; dati reali 300/155. Nessun documento scartato.",
    })
    if not ok:
        sys.exit(3)


if __name__ == "__main__":
    main()
