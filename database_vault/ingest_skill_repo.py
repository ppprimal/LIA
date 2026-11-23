#!/usr/bin/env python3
"""Loop 1: vault Chroma delle skill/repo. Indicizza SKILL.md locali e registri
repo. Dalla Tranche 2 scrive tipo=repo in vault_repo e tipo=skill in vault_skill
(partizione per prefisso id repo:/skill:); vault_skill_repo resta solo come fallback
storico e non viene piu scritto. Stesso store OMEGA di vault_eventi.
Idempotente: id = hash contenuto; salta gia presenti. Embedding unico
embeddinggemma-2 via store_sessions.embed (batch manuale). Redazione fail-closed.
Uso: ingest_skill_repo.py [--limit N]"""
import hashlib, json, os, re, sys, glob
sys.path.insert(0, "/Users/apple/Desktop/LIA/database_sessions")
from store_sessions import embed, redact
import chromadb, urllib.request

CHROMA_DIR = "/Users/apple/Desktop/LIA/database_vault/chroma"
SKILL_DIRS = [os.path.expanduser("~/.config/opencode/skills"),
              os.path.expanduser("~/.agents/skills"),
              os.path.expanduser("~/.claude/skills"),
              os.path.expanduser("~/Documents/AI-Agent-Memory/10_skills")]
REPO_FILES = ["/Volumes/OMEGA_rw/LIA_NOTTE_2026-11-18/LOG/repos_used.txt"]

def embed_batch(texts):
    payload = json.dumps({"model": "embeddinggemma-2:740m", "input": texts, "keep_alive": "30m"}).encode()
    req = urllib.request.Request("http://127.0.0.1:11434/api/embed", data=payload,
                                 headers={"Content-Type": "application/json"}, method="POST")
    with urllib.request.urlopen(req, timeout=600) as r:
        return json.loads(r.read().decode())["embeddings"]

docs, ids, metas = [], [], []
for base in SKILL_DIRS:
    for f in glob.glob(os.path.join(base, "**", "SKILL.md"), recursive=True):
        try: txt = open(f, encoding="utf-8", errors="replace").read()
        except Exception: continue
        nome = os.path.basename(os.path.dirname(f))
        h = hashlib.sha256(txt.encode()).hexdigest()[:16]
        docs.append(redact(f"SKILL {nome} ({f}):\n" + txt[:8000]))
        ids.append(f"skill:{h}"); metas.append({"tipo": "skill", "nome": nome, "percorso": f, "hash": h})
for rf in REPO_FILES:
    if not os.path.exists(rf): continue
    for line in open(rf, encoding="utf-8", errors="replace"):
        repo = line.strip().strip("-* ")
        if "/" not in repo or " " in repo or len(repo) < 5: continue
        h = hashlib.sha256(repo.encode()).hexdigest()[:16]
        docs.append(redact(f"REPO GitHub usato da LIA: {repo} (fonte: {rf})"))
        ids.append(f"repo:{h}"); metas.append({"tipo": "repo", "nome": repo, "percorso": rf, "hash": h})

limit = int(sys.argv[sys.argv.index("--limit")+1]) if "--limit" in sys.argv else 0
if limit: docs, ids, metas = docs[:limit], ids[:limit], metas[:limit]
print(f"candidati: {len(docs)} (skill {sum(1 for m in metas if m['tipo']=='skill')}, repo {sum(1 for m in metas if m['tipo']=='repo')})", flush=True)

client = chromadb.PersistentClient(path=CHROMA_DIR)
cols = {"repo": client.get_or_create_collection("vault_repo"),
        "skill": client.get_or_create_collection("vault_skill")}
B = 32; added = {"repo": 0, "skill": 0}
for i in range(0, len(docs), B):
    cids, cdocs, cmetas = ids[i:i+B], docs[i:i+B], metas[i:i+B]
    bucket = {"repo": [], "skill": []}
    for d, ii, m in zip(cdocs, cids, cmetas):
        pref = ii.split(":", 1)[0]
        if pref in bucket:
            bucket[pref].append((d, ii, m))
        else:
            print(f"id con prefisso sconosciuto, saltato: {ii}", flush=True)
    for tipo, rows in bucket.items():
        if not rows: continue
        col = cols[tipo]
        present = set(col.get(ids=[r[1] for r in rows])["ids"])
        todo = [r for r in rows if r[1] not in present]
        if not todo: continue
        vecs = embed_batch([r[0] for r in todo])
        col.upsert(documents=[r[0] for r in todo], ids=[r[1] for r in todo],
                   metadatas=[r[2] for r in todo], embeddings=vecs)
        added[tipo] += len(todo)
        print(f"batch {i//B} [{tipo}]: +{len(todo)} (tot {col.count()})", flush=True)
print(f"vault_repo: {cols['repo'].count()} documenti, aggiunti ora {added['repo']}", flush=True)
print(f"vault_skill: {cols['skill'].count()} documenti, aggiunti ora {added['skill']}", flush=True)
