#!/usr/bin/env python3
"""Registro parole chiave deterministico: per ogni parola (freq>=2 nei prompt
utente multi-harness) salva occorrenze con contesto, sessione, data, esito.
Output: VAULT/parole_chiave.jsonl — interrogabile e caricabile in Chroma."""
import json, re, os
from collections import defaultdict

VAULT = "/Volumes/OMEGA_rw/LIA_NOTTE_2026-11-18/VAULT"
TOK = re.compile(r"[a-zàèéìòù][a-zàèéìòù'_-]{2,}", re.I)
STOP = set("il lo la gli le uno una del della delle dei degli nel nella sul sulla questo questa questi queste come quando dove sono essere avere fare fatto voglio vuole deve devono perché perchè così anche più meno molto bene male ora poi dopo prima altro altra altri stessa viene vengono dire modo cosa cose roba tipo infatti praticamente appunto magari invece quindi allora comunque cioè solo file the and for with this that from http https www com users apple desktop".split())

prompts = [json.loads(l) for l in open(f"{VAULT}/prompts.jsonl")]
timeline = {json.loads(l)["sid"]: json.loads(l) for l in open(f"{VAULT}/timeline.jsonl")}

occ = defaultdict(list)
freq = defaultdict(int)
for p in prompts:
    seen = set()
    for m in TOK.finditer(p["text"].lower()):
        w = m.group(0).strip("'_")
        if w in STOP or len(w) < 3: continue
        freq[w] += 1
        if w not in seen and len(occ[w]) < 20:
            seen.add(w)
            s = max(0, m.start() - 70); e = min(len(p["text"]), m.end() + 90)
            t = timeline.get(p["sid"], {})
            occ[w].append({"sid": p["sid"], "harness": p["harness"], "data": str(p.get("date", "")),
                           "esito": t.get("esito"), "contesto": p["text"][s:e].replace("\n", " ")})
out = 0
with open(f"{VAULT}/parole_chiave.jsonl", "w") as fh:
    for w, n in sorted(freq.items(), key=lambda x: -x[1]):
        if n >= 2:
            fh.write(json.dumps({"parola": w, "freq": n, "occorrenze": occ[w]}, ensure_ascii=False) + "\n")
            out += 1
print(f"parole chiave registrate (freq>=2): {out} su {len(freq)} uniche")
for w in ("loop", "demone", "sistemare", "verifica", "github"):
    print(w, freq.get(w, 0))
