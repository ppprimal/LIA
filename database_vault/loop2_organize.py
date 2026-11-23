#!/usr/bin/env python3
"""Loop 2: riordino vault Obsidian per argomento + verifica skill.
Copia organizzata su OMEGA (originali INTOCCATI), duplicati esatti esclusi e
registrati, skill verificate deterministicamente (frontmatter, stub, path rotti,
nomi in conflitto). Report JSON + MD. Nessuna cancellazione."""
import hashlib, json, os, re, shutil, sys
from collections import defaultdict, Counter

SRC = os.path.expanduser("~/Documents/AI-Agent-Memory")
DEST = "/Volumes/OMEGA_rw/VAULT_OBSIDIAN_ORGANIZZATO"
os.makedirs(DEST, exist_ok=True)

TOPICS = {
 "Orchestrazione_Agenti": ["orchestrat", "subagent", "multi-agent", "harness", "opencode", "aider", "handoff", "loop", "agent"],
 "Memoria_Vault": ["chroma", "vault", "memoria", "embedding", "lessico", "grafo", "graphify", "obsidian"],
 "CORA": ["cora"],
 "LIA": [" lia ", "lia-", "lia_"],
 "Frontend_Design": ["frontend", "css", "design", "ui", "ux", "animaz", "brand"],
 "Ricerca_Web_GitHub": ["github", "ricerca", "search", "repo", "web"],
 "Automazione_Script": ["script", "python", "automat", "scraping", "bot"],
 "Database_Dati": ["database", "sqlite", "dati", "sql"],
 "Sessioni_Storico": ["session", "storico", "history", "daily", "recap"],
}
def topic_of(path, text):
    hay = (path + " " + text[:600]).lower()
    best, score = "Altro", 0
    for t, kws in TOPICS.items():
        s = sum(hay.count(k) for k in kws)
        if s > score: best, score = t, s
    return best

files = []
for root, _, names in os.walk(SRC):
    if "/.git" in root or "/.obsidian" in root: continue
    for n in names:
        if n.endswith(".md"): files.append(os.path.join(root, n))
print(f"file MD: {len(files)}", flush=True)

by_hash = defaultdict(list); info = {}
for f in files:
    try: raw = open(f, "rb").read()
    except Exception: continue
    h = hashlib.sha256(raw).hexdigest()
    by_hash[h].append(f)
    info[f] = {"hash": h, "size": len(raw), "text": raw.decode("utf-8", "replace")}

dups = {h: v for h, v in by_hash.items() if len(v) > 1}
dup_files = {f for v in dups.values() for f in v[1:]}
print(f"gruppi duplicati esatti: {len(dups)}, file duplicati (copie oltre la prima): {len(dup_files)}", flush=True)

# verifica skill (cartella skills/ e Skill_Unificate/)
skill_names = defaultdict(list); skill_report = []
for f in files:
    if "/skills/" not in f and "Skill_Unificate" not in f: continue
    t = info[f]["text"]; name = os.path.basename(f)
    skill_names[name.lower()].append(f)
    problems = []
    if len(t.strip()) < 200: problems.append("stub_troppo_corta")
    if "---" not in t[:200] and "SKILL" not in t[:500].upper(): problems.append("frontmatter_assente")
    for m in re.findall(r'\(file://([^)]+)\)|\]\((/[^)]+)\)', t):
        p = m[0] or m[1]
        if p and not os.path.exists(p.split("#")[0]): problems.append(f"path_rotto:{p[:60]}")
    skill_report.append({"file": f.replace(SRC, ""), "problemi": problems})
conflicts = {k: v for k, v in skill_names.items() if len(v) > 1}
bad_skills = [s for s in skill_report if s["problemi"]]
print(f"skill verificate: {len(skill_report)}, con problemi: {len(bad_skills)}, nomi in conflitto: {len(conflicts)}", flush=True)

# copia organizzata (canonicali: prima copia per hash, mai duplicati)
copied = Counter(); index = defaultdict(list)
for f in sorted(files):
    if f in dup_files: continue
    t = topic_of(f.replace(SRC, ""), info[f]["text"])
    rel = os.path.relpath(f, SRC).replace("/", "__")
    dest_dir = os.path.join(DEST, t); os.makedirs(dest_dir, exist_ok=True)
    dest = os.path.join(dest_dir, rel)
    if not os.path.exists(dest): shutil.copyfile(f, dest)  # copyfile: macFUSE nega copystat/utime
    copied[t] += 1; index[t].append(rel)

for t, lst in index.items():
    with open(os.path.join(DEST, t, "INDICE.md"), "w") as fh:
        fh.write(f"# {t} ({len(lst)} note)\n\n" + "\n".join(f"- {x}" for x in sorted(lst)) + "\n")

report = {"file_totali": len(files), "gruppi_duplicati_esatti": len(dups),
          "file_duplicati_esclusi": len(dup_files),
          "duplicati": {h: [x.replace(SRC, "") for x in v] for h, v in dups.items()},
          "skill_verificate": len(skill_report), "skill_con_problemi": bad_skills,
          "skill_nomi_conflitto": {k: [x.replace(SRC, "") for x in v] for k, v in conflicts.items()},
          "copiati_per_argomento": dict(copied)}
json.dump(report, open(os.path.join(DEST, "REPORT_LOOP2.json"), "w"), ensure_ascii=False, indent=1)
with open(os.path.join(DEST, "REPORT_LOOP2.md"), "w") as fh:
    fh.write("# Loop 2 — riordino vault Obsidian\n\n")
    fh.write(f"- File totali: {len(files)}; duplicati esatti esclusi dalla copia: {len(dup_files)} in {len(dups)} gruppi\n")
    fh.write(f"- Skill verificate: {len(skill_report)}; con problemi: {len(bad_skills)}; nomi in conflitto: {len(conflicts)}\n\n## Per argomento\n")
    for t, c in copied.most_common(): fh.write(f"- {t}: {c}\n")
    fh.write("\nOriginali intoccati in ~/Documents/AI-Agent-Memory. Dettagli in REPORT_LOOP2.json.\n")
print(json.dumps({"copiati": dict(copied), "report": os.path.join(DEST, "REPORT_LOOP2.md")}, ensure_ascii=False))
