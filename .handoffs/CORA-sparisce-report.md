# CORA-sparisce — Report eliminazione riferimenti CORA da LIA

Ordine diretto del proprietario: CORA non esiste, ogni riferimento a CORA nel CODICE di LIA va cancellato.

Repo: /Users/apple/Desktop/LIA
Ambito: backend/, frontend/, database_vault/ (esclusi node_modules, .git, graphify-out, database_vault/chroma, file .md storici)
Server LIA porta 5000: NON toccato, NON riavviato, NON fermato.

---

## 1) INVENTARIO (grep -rni cora, escusioni applicati)

Riferimenti reali al progetto CORA trovati nel codice attivo (esclusi falsi positivi italiani: "ancora", "correggere/correzione"):

| # | File | Riga | Riferimento | Classe | Azione prevista |
|---|------|------|-------------|--------|-----------------|
| 1 | backend/server.js | 383 | `path.join(os.homedir(), '.cora', 'mcp_servers.json')` | (b) path con "cora", funzione viva generica (registry MCP) | Rinomina `.cora` -> `.lia` |
| 2 | backend/harness/registry.json | 103 | `"name": "cora"` | (b) nome skill | Rinomina in `lia` |
| 3 | backend/harness/registry.json | 105 | `"template": "~/Documents/AI-Agent-Memory/skills/cora"` | (b) path skill | Rinomina in `.../skills/lia` |
| 4 | database_vault/loop2_organize.py | 16 | `"CORA": ["cora"],` | (b) topic keyword | Rimuovi riga |
| 5 | database_vault/test_domande.py | 52 | `# 3. Direttive utente su CORA (semantico, campo=direttive)` | commento | Riscrivi commento senza CORA |
| 6 | database_vault/loop2_canonical.py | 47 | `"CORA": ["cora"],` | (b) topic keyword | Rimuovi riga |
| 7 | database_vault/loop2_canonical.py | 413-419 | `os.walk(os.path.expanduser("~/Desktop/CORA-Electron"))` + `add(..., "cora")` | (c) path cartella CORA esterna letta da codice attivo | Rimuovi blocco lettura |
| 8 | database_vault/build_vault.py | 4 | docstring cita `CORA_VISIONE/estra/*.json` | (c) path esterno | Aggiorna docstring |
| 9 | database_vault/build_vault.py | 24-26 | `glob.glob(f"{ROOT}/CORA_VISIONE/estra/*.json")` | (c) path esterno letto | Rimuovi lettura (estra = []) |
| 10 | database_vault/ingest_cora_legacy.py | tutto | script interamente dedicato a CORA (legge /Volumes/OMEGA_rw/cora/chroma_db.sqlite) | (a) codice morto, non importato da nessuno | Elimina (sposta in .trash) |
| 11 | database_vault/ingest_cora_docs.py | tutto | script interamente dedicato a CORA (legge ~/Desktop/Pietro/02_Documenti/CORA/) | (a) codice morto, non importato da nessuno | Elimina (sposta in .trash) |
| 12 | database_vault/*.pre-dedup (3 file) | — | backup pre-dedup con riferimenti CORA | backup non attivo | Sposta in .trash |
| 13 | database_vault/__pycache__/*.pyc (4 file) | — | bytecode cache stale (ingest_cora_docs, ingest_cora_legacy, loop2_canonical, build_vault) | cache non sorgente | Rimuovi |

Falsi positivi esclusi (NESSUNA azione): parole italiane "ancora" (frontend/mobile/index.html, app.js, frontend/src/styles.css, frontend/src/app.js), "correggere/correzione" (backend/server.js:2042,2292), "ancora" in backend/task_queue.jsonl.

Database Chroma (database_vault/chroma, external_raw/*) e ~/.cora: NON toccati (database protetti, mai cancellare collezioni).

---

## 2) CLASSIFICAZIONE

- (a) codice morto / import mai usati -> cancella: ingest_cora_legacy.py, ingest_cora_docs.py (non importati da nessun modulo, scopo esclusivo CORA).
- (b) nomi variabili/path/funzioni con "cora" ma funzione viva e generica -> rinomina in LIA/neutro, tutti i call site: server.js `.cora`->`.lia` (call site usano la variabile DEFAULT_MCP_REGISTRY, nessun cambio altrove), registry.json skill "cora"->"lia", topic keyword "CORA" rimossa da loop2_organize.py e loop2_canonical.py.
- (c) path verso cartelle CORA esterne ancora lette da codice attivo -> rimuovi riferimento e lettura, fallback neutro: build_vault.py lettura CORA_VISIONE (estra=[]), loop2_canonical.py walk ~/Desktop/CORA-Electron (cartella inesistente, rimuovi blocco).

---

## 3) MODIFICHE ESEGUITE

- backend/server.js:383 — `'.cora'` rinominato in `'.lia'` (path registry MCP). Call site usano la variabile DEFAULT_MCP_REGISTRY, nessun altro punto da toccare.
- backend/harness/registry.json:103-105 — skill `"cora"` rinominata in `"lia"`, template `.../skills/cora` -> `.../skills/lia`.
- database_vault/loop2_organize.py:16 — rimossa riga `"CORA": ["cora"],` dal TOPICS.
- database_vault/test_domande.py:52 — commento `# 3. Direttive utente su CORA...` riscritto senza CORA.
- database_vault/loop2_canonical.py:47 — rimossa riga `"CORA": ["cora"],` dal TOPICS.
- database_vault/loop2_canonical.py:413-419 — rimosso blocco `os.walk(~/Desktop/CORA-Electron)` (cartella inesistente; lettura path CORA esterno rimossa).
- database_vault/build_vault.py:4,24-26 — docstring aggiornata (rimossa citazione CORA_VISIONE), rimossa lettura `glob(.../CORA_VISIONE/estra/*.json)` (`estra = []`), import `glob` rimosso (divenuto inutilizzato).
- database_vault/ingest_cora_legacy.py — eliminato (codice morto, scopo esclusivo CORA, non importato da nessuno) spostato in .trash.
- database_vault/ingest_cora_docs.py — eliminato (codice morto, scopo esclusivo CORA, non importato da nessuno) spostato in .trash.
- database_vault/*.pre-dedup (3 file) — spostati in .trash (backup non attivi con riferimenti CORA).
- database_vault/__pycache__/*.pyc (4 file: ingest_cora_docs, ingest_cora_legacy, loop2_canonical, build_vault) — rimossi (bytecode cache stale).

## 4) PROCESSI CORA-Electron/CORA

Nessun processo "CORA-Electron" o app CORA in esecuzione. Gli unici processi il cui comando contiene "CORA" sono i worker OpenCode che ospitano questo task (la riga di comando include il testo del task): infrastruttura protetta dal divieto assoluto, NON fermati.
Processi fermati: 0.

## 5) CARTELLE CORA SUL DESKTOP

Nessuna cartella denominata CORA* trovata direttamente su /Users/apple/Desktop/ (verificato con ls -d). Nessuna cartella da archiviare, nessun tar creato, nessun originale rimosso. Destinazione tar /Volumes/OMEGA_rw/ARCHIVIO_CORA_UNICO/ non utilizzata (nessuna sorgente).

## 6) GREP FINALE

grep -rni '\bcora\b' su backend/ frontend/ database_vault/ (sorgenti .py/.js/.json/.html/.css, esclusi node_modules, .git, graphify-out, __pycache__): ZERO occorrenze (exit 1 = nessun match).
Residui ammessi e NON toccati (vincolo protetto): database binari Chroma/SQLite (database_vault/chroma, external_raw/esl_islp_chromadb/chroma.sqlite3, chroma_interno/chroma/chroma.sqlite3) — mai cancellate collezioni né database. Report storici .md non toccati (non in ambito di modifica).

## 7) SPAZIO LIBERATO (df)

/ : 14Gi disponibili (48% usato)
/Volumes/OMEGA_rw: 259Gi disponibili (45% usato)
Spazio liberato dall'archiviazione Desktop CORA: 0 (nessuna cartella CORA presente sul Desktop).

---

Vincoli rispettati: server LIA porta 5000 mai toccato/mai riavviato; mai Handy; mai MEGA; mai altre cartelle Desktop non CORA; mai cancellate collezioni Chroma né database.

---

Vincoli rispettati: server LIA porta 5000 mai toccato; mai Handy; mai MEGA; mai altre cartelle Desktop non CORA; mai cancellate collezioni Chroma né database.
