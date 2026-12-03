#!/usr/bin/env python3
"""Test domande dure multi-hop su grafo + Chroma vault (deterministico).
Ogni domanda: PASS se risponde con evidenze (archi/documenti), FAIL altrimenti."""
import json, sys
sys.path.insert(0, "/Users/apple/Desktop/LIA/database_sessions")
from store_sessions import embed
import chromadb

ROOT = "/Volumes/OMEGA_rw/LIA_NOTTE_2026-11-18"
g = json.load(open("/Users/apple/Desktop/LIA/database_vault/vault_grafo/grafo.json"))
nodes = {n["id"]: n for n in g["nodes"]}
adj = {}
for e in g["edges"]:
    adj.setdefault(e["source"], []).append(e)
    adj.setdefault(e["target"], []).append(e)

client = chromadb.PersistentClient(path="/Users/apple/Desktop/LIA/database_vault/chroma")
ev = client.get_collection("vault_eventi")

def sem(q, k=5, campo=None):
    w = {"campo": campo} if campo else None
    r = ev.query(query_embeddings=[embed(q)], n_results=k, where=w)
    return [d for d in r["documents"][0] if d]

def hop(nid, rels=None, depth=2):
    seen, frontier = set(), [(nid, 0)]
    out = []
    while frontier:
        cur, d = frontier.pop(0)
        if cur in seen or d > depth: continue
        seen.add(cur)
        for e in adj.get(cur, []):
            if rels and e["relation"] not in rels: continue
            out.append(e)
            nxt = e["target"] if e["source"] == cur else e["source"]
            frontier.append((nxt, d + 1))
    return out

risultati = []
def check(nome, ok, evidenza):
    risultati.append((nome, "PASS" if ok else "FAIL", evidenza))

# 1. Parole associate a fallimento (grafo, 1 hop parola->esito)
archi_fall = [e for e in g["edges"] if e["target"] == "esito:fallito" and e["relation"] == "associata"]
check("Parole associate a fallimento", len(archi_fall) >= 3,
      f"{len(archi_fall)} archi, es. {[e['source'] for e in archi_fall[:5]]}")
# 2. Concetto 'loop': sessioni collegate e loro esiti (2 hop)
archi_loop = hop("parola:loop", depth=2)
esiti_loop = {e["target"] for e in archi_loop if e["relation"] == "esito"}
check("Concetto loop -> sessioni/esiti (2 hop)", len(archi_loop) >= 5,
      f"{len(archi_loop)} archi entro 2 hop, esiti toccati {sorted(esiti_loop)}")
# 3. Direttive utente (semantico, campo=direttive)
d = sem("orchestratore autonomo loop sessioni memoria", campo="direttive")
check("Direttive storiche recuperabili (semantico)", len(d) >= 3, f"{len(d)} documenti")
# 4. Anti-obiettivi / errori da evitare (semantico)
a = sem("non riavviare server non perdere contesto errore da evitare", campo="anti")
check("Anti-obiettivi recuperabili", len(a) >= 3, f"{len(a)} documenti")
# 5. Cosa significa 'loop' per l'utente (lessico+direttive fuse)
l = sem("cosa intende l'utente con loop, come deve funzionare", campo=None)
check("Significato personale di 'loop' (fuso)", len(l) >= 3, f"{len(l)} documenti")
# 6. Item che citano 'chroma' e campo funzionalita collegata (grafo)
archi_chroma = [e for e in g["edges"] if e["target"] == "parola:chroma" and e["relation"].startswith("cita_")]
check("Item->chroma per campo (grafo)", len(archi_chroma) >= 3,
      f"{len(archi_chroma)} archi, campi {sorted({e['relation'] for e in archi_chroma})}")
# 7. Harness con piu sessioni fallite (grafo, aggregazione)
from collections import Counter
c = Counter()
for e in g["edges"]:
    if e["relation"] == "usata_da":
        pass
fall_per_harness = Counter()
sess_esito = {e["source"]: e["target"] for e in g["edges"] if e["relation"] == "esito"}
for e in g["edges"]:
    if e["relation"] == "usata_da" and sess_esito.get(e["source"]) == "esito:fallito":
        fall_per_harness[e["target"]] += 1
check("Fallimenti per harness (aggregazione grafo)", sum(fall_per_harness.values()) >= 10,
      str(dict(fall_per_harness)))
# 8. Citazioni con fonte (provenance)
cit = sem("voglio che funzioni in loop sulle sessioni", campo="citazione")
check("Citazioni con provenance", len(cit) >= 2, f"{len(cit)} citazioni")

npass = sum(1 for _, s, _ in risultati if s == "PASS")
for nome, s, evd in risultati: print(f"{s}  {nome} — {evd}")
print(f"\nTOTALE: {npass}/{len(risultati)} PASS")
