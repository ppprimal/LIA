#!/usr/bin/env python3
"""Vault LIA: grafo leggero + caricamento Chroma dagli strati gia estratti.
Sorgenti (OMEGA/LIA_NOTTE_2026-11-18): VAULT/{prompts,timeline,lessico}.json*,
CORA_VISIONE/estra/*.json (estrazioni AI con citazioni).
Output: VAULT/grafo.json (nodi/archi), Chroma locale in database_vault/chroma
collection vault_eventi + vault_lessico. Idraulica deterministica, embedding Ollama.
Incrementale: rilanciabile, upsert per id stabile."""
import json, os, re, sys, glob
sys.path.insert(0, "/Users/apple/Desktop/LIA/database_sessions")
from store_sessions import embed, redact  # riuso: embedding Ollama + redazione fail-closed
import chromadb
sys.path.insert(0, "/Users/apple/Desktop/LIA/database_vault")
from dedup_eventi import norm_text, load_existing_texts

ROOT = "/Volumes/OMEGA_rw/LIA_NOTTE_2026-11-18"
VAULT = f"{ROOT}/VAULT"
CHROMA_DIR = "/Users/apple/Desktop/LIA/database_vault/chroma"
os.makedirs(CHROMA_DIR, exist_ok=True)
os.environ.setdefault("ANONYMIZED_TELEMETRY", "False")

lessico = json.load(open(f"{VAULT}/lessico.json"))
timeline = [json.loads(l) for l in open(f"{VAULT}/timeline.jsonl")]
estra = []
for f in glob.glob(f"{ROOT}/CORA_VISIONE/estra/*.json"):
    try: estra.append(json.load(open(f)))
    except: pass

# ---------- GRAFO ----------
nodes, edges = {}, []
def node(nid, label, ntype):
    nodes.setdefault(nid, {"id": nid, "label": label, "type": ntype})
def edge(s, t, rel, **kw):
    edges.append({"source": s, "target": t, "relation": rel, **kw})

esito_node = {"successo": "esito:successo", "fallito": "esito:fallito", "parziale": "esito:parziale"}
for e in esito_node.values(): node(e, e.split(":")[1], "esito")
top_words = {w for w, c in lessico["top_parole"] if c >= 30}
# Parole frequenti nei prompt utente (occorrenze, non solo top-120 per sessioni):
# senza questo ampliamento concetti centrali come 'loop'/'chroma' restano fuori dal grafo.
TOK = re.compile(r"[a-zàèéìòù][a-zàèéìòù'_-]{2,}", re.I)
for l in open(f"{VAULT}/parole_chiave.jsonl"):
    _d = json.loads(l)
    if _d["freq"] >= 200: top_words.add(_d["parola"])
for w in top_words: node(f"parola:{w}", w, "parola")
corr = {c["parola"]: c for c in lessico["parole_associate_successo"] + lessico["parole_associate_fallimento"]}
for w, c in corr.items():
    node(f"parola:{w}", w, "parola")
    tgt = "esito:successo" if c["log_odds"] > 0 else "esito:fallito"
    edge(f"parola:{w}", tgt, "associata", log_odds=c["log_odds"], n=c["in_successo"] + c["in_fallito"])
for t in timeline:
    sid = t["sid"]
    node(f"sessione:{sid}", (t.get("titolo") or sid)[:80], "sessione")
    if t.get("esito") in esito_node: edge(f"sessione:{sid}", esito_node[t["esito"]], "esito")
    node(f"harness:{t['harness']}", t["harness"], "harness")
    edge(f"sessione:{sid}", f"harness:{t['harness']}", "usata_da")
for ex in estra:
    src = f"item:{ex.get('id','?')}"
    node(src, str(ex.get("id", "?"))[:80], "item")
    for campo in ("visione", "funzionamento", "direttive", "funzionalita", "anti"):
        for b in ex.get(campo) or []:
            if not isinstance(b, str): continue
            for w in top_words & set(TOK.findall(b.lower())):
                edge(src, f"parola:{w}", f"cita_{campo}")
json.dump({"nodes": list(nodes.values()), "edges": edges},
          open(f"{VAULT}/grafo.json", "w"), ensure_ascii=False)
print(f"grafo: {len(nodes)} nodi, {len(edges)} archi, item AI {len(estra)}")

# ---------- CHROMA ----------
client = chromadb.PersistentClient(path=CHROMA_DIR)
ev = client.get_or_create_collection("vault_eventi")
existing = load_existing_texts(ev)
lx = client.get_or_create_collection("vault_lessico")

docs, ids, metas = [], [], []
for ex in estra:
    for campo in ("visione", "funzionamento", "direttive", "funzionalita", "anti"):
        for i, b in enumerate(ex.get(campo) or []):
            if isinstance(b, str) and len(b) > 15:
                docs.append(redact(b)); ids.append(f"{ex.get('id')}|{campo}|{i}")
                metas.append({"fonte": str(ex.get("id", "?")), "campo": campo})
    for c in ex.get("cita") or []:
        if isinstance(c, dict) and c.get("testo"):
            docs.append(redact(c["testo"])); ids.append(f"{ex.get('id')}|cita|{len(ids)}")
            metas.append({"fonte": str(c.get("fonte", ex.get("id", "?"))), "campo": "citazione"})
for w, cnt in lessico["top_parole"]:
    c = corr.get(w, {})
    docs.append(redact(f"Parola '{w}': frequenza {cnt}. " + (f"Associazione esiti: log-odds {c.get('log_odds')}, in {c.get('in_successo',0)} successi e {c.get('in_fallito',0)} fallimenti (correlazione, non causa)." if c else "Nessuna associazione esito significativa (N<8).")))
    ids.append(f"lessico:{w}"); metas.append({"fonte": "lessico", "campo": "lessico", "freq": cnt})

# Embedding in BATCH (32 testi/richiesta, stesso modello: lo spazio vettoriale
# di una collection deve restare unico) e salto dei documenti gia presenti.
import urllib.request as _ur
def embed_batch(texts):
    payload = json.dumps({"model": "embeddinggemma-2:740m", "input": texts, "keep_alive": "30m"}).encode()
    req = _ur.Request("http://127.0.0.1:11434/api/embed", data=payload, headers={"Content-Type": "application/json"}, method="POST")
    with _ur.urlopen(req, timeout=600) as r:
        return json.loads(r.read().decode())["embeddings"]
B = 32
for i in range(0, len(docs), B):
    cids, cdocs, cmetas = ids[i:i+B], docs[i:i+B], metas[i:i+B]
    present = set(ev.get(ids=cids)["ids"])
    todo = []
    for d, ii, m in zip(cdocs, cids, cmetas):
        if ii in present:
            continue
        nt = norm_text(d)
        if nt in existing:
            continue
        existing.add(nt)
        todo.append((d, ii, m))
    if not todo: continue
    vecs = embed_batch([t[0] for t in todo])
    ev.upsert(documents=[t[0] for t in todo], ids=[t[1] for t in todo],
              metadatas=[t[2] for t in todo], embeddings=vecs)
    print(f"batch {i//B}: +{len(todo)} (tot {ev.count()})", flush=True)
print(f"vault_eventi: {ev.count()} documenti")
lx_docs = [d for d, m in zip(docs, metas) if m["campo"] == "lessico"]
print(f"lessico nel vault_eventi: {len(lx_docs)} voci (collection unica con metadati, query per campo)")
