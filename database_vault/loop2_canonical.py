#!/usr/bin/env python3
"""Loop 2 - completamento canonico.

Trasforma VAULT_OBSIDIAN_ORGANIZZATO in un vault canonico verificato:
- un ingresso canonico per ciascuno dei 18 gruppi quasi-duplicati e per le
  35 skill segnalate nel primo passaggio;
- copia organizzata superata spostata in quarantena reversibile su OMEGA,
  fuori dal vault risultante, con log JSONL/MD;
- inventario SQLite (solo metadati: tabelle/conteggi, mai righe di contenuto);
- verifiche testuali nel vault risultante e verifiche semantiche in una
  collection Chroma dedicata alle sole voci canoniche.

Gli originali in ~/Documents/AI-Agent-Memory non vengono toccati: la
quarantena riguarda le copie del vault organizzato/risultante.
"""
import hashlib
import json
import os
import re
import shutil
import sqlite3
import sys
import urllib.request
from collections import Counter, defaultdict
from datetime import datetime, timezone

sys.path.insert(0, "/Users/apple/Desktop/LIA/database_sessions")
try:
    from store_sessions import redact
except Exception:  # fallback minimo, mai stampare segreti noti
    def redact(x):
        return re.sub(r"(sk-[A-Za-z0-9_-]{8,}|ntn_[A-Za-z0-9]{8,}|ghp_[A-Za-z0-9]{8,})", "[REDACTED]", str(x))

SRC = os.path.expanduser("~/Documents/AI-Agent-Memory")
DEST = "/Volumes/OMEGA_rw/VAULT_OBSIDIAN_ORGANIZZATO"
QUAR = "/Volumes/OMEGA_rw/VAULT_OBSIDIAN_QUARANTENA_LOOP2"
CANON_ROOT = os.path.join(DEST, "CANONICI")
CHROMA_DIR = "/Users/apple/Desktop/LIA/database_vault/chroma"
REPORT_JSON = os.path.join(DEST, "REPORT_LOOP2_CANONICO.json")
REPORT_MD = os.path.join(DEST, "REPORT_LOOP2_CANONICO.md")
QLOG_JSONL = os.path.join(QUAR, "QUARANTINE_LOG.jsonl")
QLOG_MD = os.path.join(QUAR, "QUARANTINE_LOG.md")

TOPICS = {
    "Orchestrazione_Agenti": ["orchestrat", "subagent", "multi-agent", "harness", "opencode", "aider", "handoff", "loop", "agent"],
    "Memoria_Vault": ["chroma", "vault", "memoria", "embedding", "lessico", "grafo", "graphify", "obsidian"],
    "CORA": ["cora"],
    "LIA": [" lia ", "lia-", "lia_"],
    "Frontend_Design": ["frontend", "css", "design", "ui", "ux", "animaz", "brand"],
    "Ricerca_Web_GitHub": ["github", "ricerca", "search", "repo", "web", "research", "explore"],
    "Automazione_Script": ["script", "python", "automat", "scraping", "bot"],
    "Database_Dati": ["database", "sqlite", "dati", "sql", "db"],
    "Sessioni_Storico": ["session", "storico", "history", "daily", "recap", "handoff"],
}

SECRET_RX = re.compile(r"(sk-[A-Za-z0-9_-]{8,}|ntn_[A-Za-z0-9]{8,}|ghp_[A-Za-z0-9]{8,}|github_pat_[A-Za-z0-9_]{8,}|AIza[A-Za-z0-9_-]{8,}|xox[bpas]-[A-Za-z0-9-]{8,})")


def read_text(path):
    return open(path, encoding="utf-8", errors="replace").read()


def sha256_text(text):
    return hashlib.sha256(text.encode("utf-8", "replace")).hexdigest()


def slugify(text, max_len=64):
    s = (text or "senza-titolo").lower()
    s = re.sub(r"[^a-z0-9àèéìòù]+", "-", s).strip("-")
    return (s or "senza-titolo")[:max_len].strip("-") or "senza-titolo"


def topic_of(path, text):
    hay = (path + " " + text[:900]).lower()
    best, score = "Altro", 0
    for topic, kws in TOPICS.items():
        s = sum(hay.count(k) for k in kws)
        if s > score:
            best, score = topic, s
    return best


def first_heading(text):
    m = re.search(r"^#\s+(.+)$", text, re.M)
    if m:
        return m.group(1).strip()
    m = re.search(r"^title:\s*[\"']?(.+?)[\"']?\s*$", text, re.M | re.I)
    return m.group(1).strip() if m else ""


def normalize_body(text):
    lines = []
    for line in text.splitlines():
        x = re.sub(r"\s+", " ", line.strip()).lower()
        x = re.sub(r"\b\d{4}-\d{2}-\d{2}(?:[t ][0-9:.-]+)?\b", "<data>", x)
        x = re.sub(r"\b[a-f0-9]{16,}\b", "<id>", x)
        x = re.sub(r"\b\d{10,}\b", "<id>", x)
        if x:
            lines.append(x)
    return "\n".join(lines)


def local_reference_checks(source_path, text):
    """Verifica deterministica dei riferimenti locali concreti.

    I path web-relativi (/docs/, /login?...) non sono file locali e non
    vengono classificati come path rotti: erano il falso positivo del
    primo passaggio.
    """
    refs = set()
    for m in re.finditer(r"(?:file://)?((?:/Users|/Volumes|/System|/Applications|~)[^\s)\]>\"']+)", text):
        p = m.group(1).rstrip(".,;:")
        refs.add(os.path.expanduser(p))
    for m in re.finditer(r"\]\(([^)]+)\)", text):
        p = m.group(1).strip().split("#")[0]
        if not p or "://" in p or p.startswith(("#", "/", "mailto:", "data:")):
            continue
        refs.add(os.path.normpath(os.path.join(os.path.dirname(source_path), p)))
    existing, missing = [], []
    for p in sorted(refs):
        (existing if os.path.exists(p) else missing).append(p)
    wiki = re.findall(r"\[\[([^\]|#]+)", text)
    urls = re.findall(r"https?://[^\s)\]>\"']+", text)
    return {
        "riferimenti_locali": len(refs),
        "locali_esistenti": existing,
        "locali_mancanti": missing,
        "wiki_link": len(wiki),
        "url_assoluti": len(set(urls)),
    }


def verification_for(path, text):
    checks = local_reference_checks(path, text)
    problems = []
    if len(text.strip()) < 200:
        problems.append("contenuto_troppo_breve")
    if checks["locali_mancanti"]:
        problems.append("riferimenti_locali_mancanti")
    if SECRET_RX.search(text):
        problems.append("possibili_segreti_da_redigere")
    return {
        "byte": len(text.encode("utf-8", "replace")),
        "sha256": sha256_text(text),
        "frontmatter": text.lstrip().startswith("---"),
        "titolo": first_heading(text),
        "problemi_reali": problems,
        **checks,
    }

quarantine_records = []
canonical_entries = []  # {path, kind, canonical_id, topic, text}


def transformed_name(rel):
    return rel.lstrip("/").replace("/", "__")


def build_organized_index():
    idx = {}
    for root, dirs, names in os.walk(DEST):
        dirs[:] = [d for d in dirs if d != "CANONICI"]
        for name in names:
            if name.endswith(".md") and name != "INDICE.md":
                idx[name] = os.path.join(root, name)
    return idx


organized_index = build_organized_index()


def quarantine_organized_copy(rel, kind, canonical_id, reason, canonical_path):
    """Sposta la copia organizzata fuori dal vault risultante."""
    name = transformed_name(rel)
    src = organized_index.get(name)
    if not src or not os.path.exists(src):
        return None
    dest_dir = os.path.join(QUAR, kind, canonical_id)
    os.makedirs(dest_dir, exist_ok=True)
    dest = os.path.join(dest_dir, name)
    if os.path.exists(dest):
        dest = os.path.join(dest_dir, f"{canonical_id}__{os.path.basename(dest)}")
    os.rename(src, dest)  # stessa radice OMEGA: rename, niente copie
    rec = {
        "quando": datetime.now(timezone.utc).isoformat(),
        "tipo": kind,
        "canonical_id": canonical_id,
        "origine_vault_organizzato": src,
        "quarantena": dest,
        "motivo": reason,
        "voce_canonica": canonical_path,
        "originale_sorgente_non_toccato": os.path.join(SRC, rel.lstrip("/")),
    }
    quarantine_records.append(rec)
    organized_index.pop(name, None)
    return rec


def write_canonical(kind, canonical_id, topic, filename, content, metadata):
    dest_dir = os.path.join(CANON_ROOT, topic)
    os.makedirs(dest_dir, exist_ok=True)
    path = os.path.join(dest_dir, filename)
    with open(path, "w", encoding="utf-8") as fh:
        fh.write(content)
    canonical_entries.append({
        "path": path, "kind": kind, "canonical_id": canonical_id,
        "topic": topic, "text": content, "metadata": metadata,
    })
    return path


def unique_fragments(texts, canonical_text, max_chars=12000):
    seen = {re.sub(r"\s+", " ", x.strip()).lower() for x in canonical_text.splitlines()}
    out, used = [], 0
    for text in texts:
        for raw in text.splitlines():
            line = raw.strip()
            key = re.sub(r"\s+", " ", line).lower()
            if len(line) < 25 or len(line) > 320 or key in seen:
                continue
            if line.startswith(("session_id:", "model:", "date:", "created:")):
                continue
            seen.add(key)
            out.append(redact(line))
            used += len(line) + 1
            if used >= max_chars:
                return out
    return out


def process_groups(quasi):
    results = []
    items = sorted(quasi.items(), key=lambda kv: -len(kv[1]))
    for gi, (title, rels) in enumerate(items, 1):
        gid = f"GRP-{gi:02d}"
        sources = []
        for rel in rels:
            path = os.path.join(SRC, rel.lstrip("/"))
            if not os.path.exists(path):
                continue
            text = read_text(path)
            st = os.stat(path)
            ver = verification_for(path, text)
            sources.append({"rel": rel, "path": path, "text": text, "mtime": st.st_mtime,
                            "size": st.st_size, "ver": ver,
                            "norm_hash": sha256_text(normalize_body(text))})
        if not sources:
            results.append({"gruppo": gid, "titolo": title, "decisione": "sorgenti_mancanti",
                            "fonti": len(rels), "quarantena": 0})
            continue
        norm_counts = Counter(s["norm_hash"] for s in sources)
        top_norm_share = norm_counts.most_common(1)[0][1] / len(sources) if sources else 0
        display_title = title.strip() or "(titolo assente: note daily)"
        # Collisione di titolo, non duplicati: le note daily hanno date e
        # contenuti distinti; i riferimenti agente (claude.md) sono varianti
        # per modello. Per questi la voce canonica e un indice, nessuna
        # copia viene scartata perche nessuna e superata.
        is_collision = (title.strip() == "") or (title.strip().lower() == "claude.md")
        canonical_src = max(sources, key=lambda s: (len(s["text"]), s["mtime"]))
        topic = topic_of(canonical_src["rel"], canonical_src["text"])
        if title.strip() == "":
            topic = "Sessioni_Storico"
        fname = f"{gid}__{slugify(display_title)}.md"
        if is_collision:
            decisione = "collisione_titolo_voci_distinte_indice_canonico"
            lines = [
                "---", f"tipo: voce_canonica_gruppo", f"gruppo: {gid}",
                f"titolo_gruppo: {json.dumps(display_title, ensure_ascii=False)}",
                f"decisione: {decisione}", f"fonti_nel_gruppo: {len(sources)}",
                "quarantena: 0", "---", "",
                f"# Voce canonica {gid} - indice del gruppo {display_title}",
                "",
                "Verifica critica: stesso titolo (o titolo assente), contenuti distinti. "
                "Nessuna copia e superata: questa voce indicizza le fonti e resta il punto di richiamo unico.",
                "", "## Fonti distinte conservate nel vault risultante", "",
            ]
            for s in sorted(sources, key=lambda x: x["rel"]):
                lines.append(f"- `{s['rel']}` - byte {s['size']}, sha256 {s['ver']['sha256'][:12]}, titolo rilevato: {s['ver']['titolo'][:80]}")
            content = "\n".join(lines) + "\n"
            cpath = write_canonical("gruppo", gid, topic, fname, content,
                                    {"fonti": len(sources), "decisione": decisione,
                                     "canonico_sorgente": "indice", "titolo": display_title})
            results.append({"gruppo": gid, "titolo": display_title, "decisione": decisione,
                            "fonti": len(sources), "quarantena": 0, "voce_canonica": cpath,
                            "canonico_sorgente": None, "quota_corpo_normalizzato_dominante": round(top_norm_share, 3)})
            continue
        decisione = "fusione_canonica_una_voce"
        fragments = unique_fragments([s["text"] for s in sources], canonical_src["text"])
        lines = [
            "---", "tipo: voce_canonica_gruppo", f"gruppo: {gid}",
            f"titolo_gruppo: {json.dumps(display_title, ensure_ascii=False)}",
            f"decisione: {decisione}", f"fonti_nel_gruppo: {len(sources)}",
            f"canonico_sorgente: {json.dumps(canonical_src['rel'], ensure_ascii=False)}",
            f"sha256_canonico: {canonical_src['ver']['sha256']}",
            "stato_verifica: corpo canonico conservato; frammenti unici dalle varianti fusi; copie organizzate superate in quarantena esterna",
            "---", "",
            f"# {display_title} - voce canonica {gid}", "",
            "## Decisione e verifica", "",
            f"- Fonti quasi-duplicate: {len(sources)}; corpo normalizzato dominante: {top_norm_share:.0%} del gruppo.",
            f"- Canonico scelto: `{canonical_src['rel']}` (piu completo: {canonical_src['size']} byte; a parita, piu recente).",
            f"- Verifica canonico: frontmatter={canonical_src['ver']['frontmatter']}, riferimenti locali mancanti={len(canonical_src['ver']['locali_mancanti'])}, problemi={canonical_src['ver']['problemi_reali'] or 'nessuno'}.",
            "- Le copie organizzate delle varianti sono in quarantena reversibile fuori dal vault; gli originali sorgente restano intoccati.",
            "", "## Corpo canonico", "", redact(canonical_src["text"]).strip(), "",
        ]
        if fragments:
            lines += ["## Frammenti unici fusi dalle varianti superate", ""]
            lines += [f"- {x}" for x in fragments]
            lines.append("")
        content = "\n".join(lines) + "\n"
        cpath = write_canonical("gruppo", gid, topic, fname, content,
                                {"fonti": len(sources), "decisione": decisione,
                                 "canonico_sorgente": canonical_src["rel"], "titolo": display_title})
        qn = 0
        for s in sources:
            if quarantine_organized_copy(s["rel"], "gruppi", gid,
                                         "copia organizzata superata da voce canonica fusa", cpath):
                qn += 1
        results.append({"gruppo": gid, "titolo": display_title, "decisione": decisione,
                        "fonti": len(sources), "quarantena": qn, "voce_canonica": cpath,
                        "canonico_sorgente": canonical_src["rel"],
                        "quota_corpo_normalizzato_dominante": round(top_norm_share, 3),
                        "frammenti_unici_fusi": len(fragments)})
    return results


def process_skills(problematic):
    results = []
    for si, item in enumerate(problematic, 1):
        sid = f"SKILL-{si:02d}"
        rel = item["file"]
        path = os.path.join(SRC, rel.lstrip("/"))
        if not os.path.exists(path):
            results.append({"skill": sid, "file": rel, "decisione": "sorgente_mancante", "quarantena": 0})
            continue
        text = read_text(path)
        ver = verification_for(path, text)
        topic = topic_of(rel, text)
        old_problems = item.get("problemi", [])
        real_problems = ver["problemi_reali"]
        fname = f"{sid}__{os.path.basename(rel)}"
        header = [
            "---", "tipo: voce_canonica_skill", f"skill: {sid}",
            f"sorgente: {json.dumps(rel, ensure_ascii=False)}",
            f"sha256: {ver['sha256']}", f"argomento: {topic}",
        ]
        if real_problems:
            decisione = "non_verificata_canonico_di_decisione"
            lines = header + [
                f"decisione: {decisione}", "---", "",
                f"# {os.path.basename(rel)} - decisione canonica {sid}", "",
                "## Esito verifica critica", "",
                f"- Problemi reali dopo riverifica: {real_problems}.",
                f"- Segnalazioni primo passaggio (incl. falsi positivi web-relativi): {len(old_problems)} voci; i path /docs/, /login?... non sono file locali e non contano come path rotti.",
                f"- Riferimenti locali concreti: {ver['riferimenti_locali']} totali, {len(ver['locali_mancanti'])} mancanti: {ver['locali_mancanti'][:10]}.",
                "- Decisione: non promuovere il corpo come skill affidabile. La copia organizzata e in quarantena; questa voce conserva solo evidenza e provenienza, cosi il richiamo non restituisce il materiale non verificato.",
                "", "## Estratti di provenienza (testata)", "",
                "```text", redact(text[:1200]).strip(), "```", "",
            ]
            content = "\n".join(lines) + "\n"
        else:
            decisione = "canonizzata_dopo_riverifica"
            body = redact(text).strip()
            if not body.startswith("---"):
                body = "---\ntipo: skill_canonizzata\n---\n\n" + body
            lines = header + [
                f"decisione: {decisione}", "---", "",
                f"# {os.path.basename(rel)} - voce canonica {sid}", "",
                "## Verifica critica", "",
                f"- Primo passaggio: {len(old_problems)} segnalazioni, classificate come falsi positivi (path web-relativi scambiati per file locali) salvo prova contraria.",
                f"- Riverifica: riferimenti locali {ver['riferimenti_locali']}, mancanti {len(ver['locali_mancanti'])}, byte {ver['byte']}, frontmatter originale={ver['frontmatter']}.",
                "- Decisione: corpo conservato come unica voce canonica; copia organizzata originaria superata in quarantena per evitare doppio richiamo.",
                "", "## Corpo canonico verificato", "", body, "",
            ]
            content = "\n".join(lines) + "\n"
        cpath = write_canonical("skill", sid, topic, fname, content,
                                {"sorgente": rel, "decisione": decisione,
                                 "problemi_reali": real_problems,
                                 "segnalazioni_primo_passaggio": len(old_problems)})
        qn = 1 if quarantine_organized_copy(rel, "skill", sid,
                                            f"copia organizzata sostituita da voce canonica ({decisione})", cpath) else 0
        results.append({"skill": sid, "file": rel, "decisione": decisione, "argomento": topic,
                        "problemi_reali": real_problems,
                        "segnalazioni_primo_passaggio": len(old_problems),
                        "quarantena": qn, "voce_canonica": cpath})
    return results


def sqlite_inventory():
    candidates = {}

    def add(path, categoria):
        if path and os.path.isfile(path):
            candidates[os.path.realpath(path)] = categoria

    for root, dirs, names in os.walk(SRC):
        dirs[:] = [d for d in dirs if d not in (".git",)]
        for n in names:
            if n.lower().endswith((".db", ".sqlite", ".sqlite3")):
                add(os.path.join(root, n), "obsidian_o_progetto")
    for p in [
        os.path.expanduser("~/.local/share/opencode/opencode.db"),
        os.path.expanduser("~/Library/Application Support/app.helicon.desktop/helicon.db"),
        "/Users/apple/Desktop/LIA/database_sessions/chroma/chroma.sqlite3",
        "/Users/apple/Desktop/LIA/database_skills/chroma/chroma.sqlite3",
        "/Users/apple/Desktop/LIA/database_scripts/chroma/chroma.sqlite3",
        "/Users/apple/Desktop/LIA/database_vault/chroma/chroma.sqlite3",
    ]:
        add(p, "sorgente_dati_o_chroma")
    for p in [os.path.join(os.path.expanduser("~/.lia_state"), n)
              for n in os.listdir(os.path.expanduser("~/.lia_state"))
              if n.lower().endswith((".db", ".sqlite", ".sqlite3"))]:
        add(p, "stato_lia")
    for root, dirs, names in os.walk(os.path.expanduser("~/Desktop/CORA-Electron")):
        if "node_modules" in root or ".git" in root:
            dirs[:] = []
            continue
        for n in names:
            if n.lower().endswith((".db", ".sqlite", ".sqlite3")):
                add(os.path.join(root, n), "cora")

    aider_caches = []
    for root, _, names in os.walk(os.path.expanduser("~/.lia")):
        if "cache.db" in names and ".aider.tags.cache" in root:
            p = os.path.join(root, "cache.db")
            aider_caches.append({"path": p, "byte": os.path.getsize(p)})

    inventory = []
    for path, categoria in sorted(candidates.items()):
        st = os.stat(path)
        item = {"path": path, "categoria": categoria, "byte": st.st_size,
                "mtime": datetime.fromtimestamp(st.st_mtime, timezone.utc).isoformat(),
                "tabelle": {}, "errore": None,
                "decisione": "sorgente_preservata_non_fusa"}
        try:
            con = sqlite3.connect(f"file:{path}?mode=ro", uri=True, timeout=10)
            tables = [r[0] for r in con.execute(
                "SELECT name FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%' ORDER BY name")]
            for t in tables:
                try:
                    item["tabelle"][t] = con.execute(f'SELECT COUNT(*) FROM "{t}"').fetchone()[0]
                except Exception as e:
                    item["tabelle"][t] = f"errore: {str(e)[:80]}"
            con.close()
        except Exception as e:
            item["errore"] = str(e)[:160]
        if "chroma.sqlite3" in path:
            item["decisione"] = "store_chroma_derivato_da_pipeline_non_fondere_a_mano"
        elif "backup" in path.lower():
            item["decisione"] = "backup_freddo_preservato"
        inventory.append(item)
    return inventory, aider_caches


def process_sqlite(inventory, aider_caches):
    paths = []
    topic = "Database_Dati"
    master_lines = [
        "---", "tipo: catalogo_canonico_database", "decisione: inventario_metadati_sqlite",
        "---", "", "# Catalogo canonico dei database SQLite", "",
        "Inventario basato solo su percorso, dimensione, tabelle e conteggi. Nessuna riga di contenuto e stata copiata nelle note.",
        "", "| Database | Byte | Tabelle principali (righe) | Decisione |", "|---|---:|---|---|",
    ]
    for item in inventory:
        main = ", ".join(f"{k}={v}" for k, v in list(item["tabelle"].items())[:5]) or (item["errore"] or "nessuna tabella")
        master_lines.append(f"| `{item['path']}` | {item['byte']} | {main} | {item['decisione']} |")
    master_lines += ["", f"Cache Aider transitorie aggregate: {len(aider_caches)} file, {sum(x['byte'] for x in aider_caches)} byte. Decisione: cache rigenerabili, non voci canoniche individuali e non sorgenti da fondere.", ""]
    paths.append(write_canonical("database", "DB-CATALOGO", topic,
                                 "DB-CATALOGO__inventario-sqlite.md", "\n".join(master_lines) + "\n",
                                 {"fonti": len(inventory), "decisione": "catalogo"}))
    for i, item in enumerate(inventory, 1):
        did = f"DB-{i:02d}"
        base = os.path.basename(item["path"]) or "database"
        lines = [
            "---", "tipo: voce_canonica_database", f"database: {did}",
            f"percorso: {json.dumps(item['path'], ensure_ascii=False)}",
            f"categoria: {item['categoria']}", f"decisione: {item['decisione']}", "---", "",
            f"# Database {base} - voce canonica {did}", "",
            "## Metadati verificati", "",
            f"- Percorso: `{item['path']}`", f"- Byte: {item['byte']}", f"- Ultima modifica: {item['mtime']}",
            f"- Errore lettura: {item['errore'] or 'nessuno'}", "", "## Tabelle e conteggi", "",
        ]
        if item["tabelle"]:
            lines += [f"- `{k}`: {v} righe" for k, v in item["tabelle"].items()]
        else:
            lines.append("- Nessuna tabella leggibile o database vuoto/non valido.")
        lines += ["", "## Decisione", "", f"- {item['decisione']}.", 
                  "- Questa voce indicizza la sorgente; non sostituisce ne fonde il database binario.", ""]
        fname = f"{did}__{slugify(os.path.splitext(base)[0])}.md"
        paths.append(write_canonical("database", did, topic, fname, "\n".join(lines) + "\n",
                                     {"percorso": item["path"], "decisione": item["decisione"]}))
    return paths


def regenerate_indices():
    # Indici per-argomento: solo file attivi, mai quarantena (esterna al vault).
    for name in sorted(os.listdir(DEST)):
        d = os.path.join(DEST, name)
        if not os.path.isdir(d) or name == "CANONICI":
            continue
        files = sorted(f for f in os.listdir(d) if f.endswith(".md") and f != "INDICE.md")
        with open(os.path.join(d, "INDICE.md"), "w", encoding="utf-8") as fh:
            fh.write(f"# {name} ({len(files)} note attive)\n\n" +
                     "\n".join(f"- {f}" for f in files) + "\n")
    cdir = CANON_ROOT
    lines = ["# Indice voci canoniche Loop 2", ""]
    by_topic = defaultdict(list)
    for e in canonical_entries:
        by_topic[e["topic"]].append(e)
    for topic, entries in sorted(by_topic.items()):
        lines.append(f"## {topic}")
        lines += [f"- `{os.path.basename(e['path'])}` - {e['kind']} {e['canonical_id']}" for e in entries]
        lines.append("")
    with open(os.path.join(cdir, "INDICE_CANONICI.md"), "w", encoding="utf-8") as fh:
        fh.write("\n".join(lines) + "\n")


def active_markdown_files():
    out = []
    for root, dirs, names in os.walk(DEST):
        for n in names:
            if n.endswith(".md") and not n.startswith("REPORT") and n != "INDICE_CANONICI.md" and n != "INDICE.md":
                out.append(os.path.join(root, n))
    return out


def embed_batch(texts):
    payload = json.dumps({"model": "embeddinggemma-2:740m", "input": texts,
                          "keep_alive": "30m"}).encode()
    req = urllib.request.Request("http://127.0.0.1:11434/api/embed", data=payload,
                                 headers={"Content-Type": "application/json"}, method="POST")
    with urllib.request.urlopen(req, timeout=600) as r:
        return json.loads(r.read().decode())["embeddings"]


def semantic_checks(group_results, skill_results):
    import chromadb
    client = chromadb.PersistentClient(path=CHROMA_DIR)
    try:
        client.delete_collection("vault_obsidian_canonico")
    except Exception:
        pass
    col = client.create_collection("vault_obsidian_canonico")
    docs, ids, metas = [], [], []
    for e in canonical_entries:
        docs.append(redact(e["text"][:7000]))
        ids.append(f"{e['kind']}:{e['canonical_id']}")
        metas.append({"tipo": e["kind"], "canonical_id": e["canonical_id"],
                      "argomento": e["topic"], "percorso": e["path"]})
    for i in range(0, len(docs), 32):
        vecs = embed_batch(docs[i:i + 32])
        col.upsert(documents=docs[i:i + 32], ids=ids[i:i + 32],
                   metadatas=metas[i:i + 32], embeddings=vecs)
    checks = []

    def run(query, expected_id, label):
        r = col.query(query_embeddings=[embed_batch([query])[0]], n_results=5,
                      include=["metadatas", "distances"])
        found = [m.get("canonical_id") for m in (r.get("metadatas") or [[]])[0]]
        checks.append({"verifica": label, "query": query, "atteso": expected_id,
                       "top_canonical_id": found, "pass": expected_id in found})
    for g in group_results:
        run(g.get("titolo") or g["gruppo"], g["gruppo"], f"gruppo {g['gruppo']}")
    for s in skill_results:
        q = os.path.splitext(os.path.basename(s.get("file", "")))[0].replace("-", " ")
        run(q, s["skill"], f"skill {s['skill']}")
    run("database SQLite OpenCode sessioni tabelle conteggi", "DB-CATALOGO", "catalogo SQLite")
    return {"collection": "vault_obsidian_canonico", "documenti": col.count(),
            "pass": sum(1 for c in checks if c["pass"]), "totale": len(checks), "dettagli": checks}


def main():
    os.makedirs(QUAR, exist_ok=True)
    os.makedirs(CANON_ROOT, exist_ok=True)
    base_report = json.load(open(os.path.join(DEST, "REPORT_LOOP2.json")))
    quasi = json.load(open(os.path.join(DEST, "quasi_duplicati.json")))
    print(f"gruppi={len(quasi)} skill_problematiche={len(base_report['skill_con_problemi'])}", flush=True)

    group_results = process_groups(quasi)
    skill_results = process_skills(base_report["skill_con_problemi"])
    inventory, aider_caches = sqlite_inventory()
    db_paths = process_sqlite(inventory, aider_caches)
    regenerate_indices()

    # Log quarantena (fuori dal vault risultante)
    with open(QLOG_JSONL, "w", encoding="utf-8") as fh:
        for rec in quarantine_records:
            fh.write(json.dumps(rec, ensure_ascii=False) + "\n")
    with open(QLOG_MD, "w", encoding="utf-8") as fh:
        fh.write("# Quarantena reversibile Loop 2\n\n")
        fh.write(f"Record: {len(quarantine_records)}. Ripristino: spostare il file da `quarantena` al percorso `origine_vault_organizzato` indicato nel JSONL.\n\n")
        for rec in quarantine_records:
            fh.write(f"- [{rec['tipo']} {rec['canonical_id']}] `{os.path.basename(rec['quarantena'])}` - {rec['motivo']}\n")

    # Verifiche testuali sul vault risultante (quarantena esterna esclusa per costruzione)
    active = active_markdown_files()
    active_names = {os.path.basename(p) for p in active}
    text_checks = []
    for g in group_results:
        if g["decisione"] == "fusione_canonica_una_voce":
            leftovers = 0
            # i nomi trasformati dei sorgenti non devono restare attivi
            src = json.load(open(os.path.join(DEST, "quasi_duplicati.json"))).get(
                next((k for k in quasi if slugify(k or "(titolo assente: note daily)") == slugify(g["titolo"])), ""), [])
            for rel in src:
                if transformed_name(rel) in active_names:
                    leftovers += 1
            text_checks.append({"tipo": "gruppo_fuso", "id": g["gruppo"],
                                "copie_superate_attive_residue": leftovers,
                                "pass": leftovers == 0 and os.path.exists(g["voce_canonica"])})
        else:
            text_checks.append({"tipo": "gruppo_collisione", "id": g["gruppo"],
                                "fonti_distinte_conservate": g["fonti"],
                                "pass": os.path.exists(g["voce_canonica"])})
    for s in skill_results:
        leftover = transformed_name(s["file"]) in active_names
        text_checks.append({"tipo": "skill", "id": s["skill"],
                            "copia_originaria_attiva_residua": leftover,
                            "pass": (not leftover) and os.path.exists(s["voce_canonica"])})
    text_checks.append({"tipo": "database", "id": "DB-CATALOGO",
                        "voci_database": len(db_paths),
                        "pass": len(db_paths) >= 1 and all(os.path.exists(p) for p in db_paths)})

    sem = semantic_checks(group_results, skill_results)

    group_counts = Counter(g["decisione"] for g in group_results)
    skill_counts = Counter(s["decisione"] for s in skill_results)
    report = {
        "generato": datetime.now(timezone.utc).isoformat(),
        "vault_risultante": DEST,
        "quarantena_esterna": QUAR,
        "originali_sorgente_toccati": False,
        "gruppi": {"totale": len(group_results), "decisioni": dict(group_counts), "dettagli": group_results},
        "skill": {"totale": len(skill_results), "decisioni": dict(skill_counts), "dettagli": skill_results},
        "quarantena": {"record": len(quarantine_records),
                       "per_tipo": dict(Counter(r["tipo"] for r in quarantine_records)),
                       "log_jsonl": QLOG_JSONL, "log_md": QLOG_MD},
        "sqlite": {"fonti": len(inventory), "dettagli": inventory,
                   "aider_cache": {"file": len(aider_caches), "byte": sum(x["byte"] for x in aider_caches)},
                   "voci_canoniche": db_paths},
        "verifiche_testuali": text_checks,
        "verifiche_semantiche_chroma": sem,
        "voci_canoniche_totali": len(canonical_entries),
        "file_md_attivi_vault": len(active),
    }
    json.dump(report, open(REPORT_JSON, "w"), ensure_ascii=False, indent=1)

    lines = ["# Loop 2 - completamento canonico verificato", "",
             f"- Vault risultante: `{DEST}`", f"- Quarantena reversibile (fuori dal vault): `{QUAR}`",
             "- Originali in ~/Documents/AI-Agent-Memory: non toccati.", "",
             "## Gruppi quasi-duplicati (18)", ""]
    lines += [f"- {g['gruppo']} `{g.get('titolo','')}` - {g['decisione']}; fonti {g['fonti']}; quarantena {g['quarantena']}; canonico: `{os.path.basename(g['voce_canonica'])}`" for g in group_results]
    lines += ["", "## Skill problematiche riverificate (35)", ""]
    lines += [f"- {s['skill']} `{s['file']}` - {s['decisione']}; problemi reali: {s['problemi_reali'] or 'nessuno'}; quarantena {s['quarantena']}" for s in skill_results]
    lines += ["", "## Quarantena", "", f"- Record spostati: {len(quarantine_records)} ({dict(Counter(r['tipo'] for r in quarantine_records))}). Log: `{QLOG_MD}` e `{QLOG_JSONL}`.",
              "", "## SQLite oltre i Markdown", "",
              f"- Sorgenti inventariate: {len(inventory)}; cache Aider aggregate: {len(aider_caches)} file / {sum(x['byte'] for x in aider_caches)} byte (rigenerabili, non fuse).",
              f"- Voci canoniche database create: {len(db_paths)} (catalogo + una per sorgente). Dettagli tabelle/conteggi in REPORT_LOOP2_CANONICO.json.",
              "", "## Verifiche di richiamo", "",
              f"- Testuali: {sum(1 for c in text_checks if c['pass'])}/{len(text_checks)} PASS (copie fuse/sostituite non piu attive nel vault; indici e report esclusi).",
              f"- Semantiche Chroma `vault_obsidian_canonico`: {sem['pass']}/{sem['totale']} PASS su {sem['documenti']} sole voci canoniche indicizzate. Le copie scartate non sono nella collection e non possono essere restituite da quel richiamo.",
              "", "Dettagli completi: REPORT_LOOP2_CANONICO.json.", ""]
    open(REPORT_MD, "w", encoding="utf-8").write("\n".join(lines))
    print(json.dumps({"gruppi": dict(group_counts), "skill": dict(skill_counts),
                      "quarantena": len(quarantine_records), "sqlite_fonti": len(inventory),
                      "canoniche": len(canonical_entries),
                      "testuali_pass": f"{sum(1 for c in text_checks if c['pass'])}/{len(text_checks)}",
                      "semantiche_pass": f"{sem['pass']}/{sem['totale']}",
                      "report": REPORT_MD}, ensure_ascii=False), flush=True)


if __name__ == "__main__":
    main()
