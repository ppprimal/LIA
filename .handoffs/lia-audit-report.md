# Audit LIA — Sintesi (2026-11-23)

## 1. Modifiche dal 20/11 per area (inventario per data file, repo senza git)

| Area | File modificati (data, dimensione) |
|------|-------------------------------------|
| **backend/** | server.js (2332 righe), langgraph/index.js, langgraph/mcp_select.js, langgraph/decision_graph.js, stage0/router.js, stage0/query_vault.py, stage0/query_vault_v2.py, stage0/db_status.py, harness/runner.js, harness/index.js, amministratore/amministratore.js (521 righe), amministratore/probe_zen.py, vault_skill/index.js, vault_skill/query_skill_repo.py, observability.js, auto_ingest.js, mcp_code_mode.js |
| **tools/** | frontend_loop_v6.py (235 righe, 22/11), autoimplement_loop.py (22/11), frontend_loop_v5.py (59K, 20/11) |
| **database_vault/** | ingest_skill_repo.py, ingest_instagram.py, ingest_cora_legacy.py, ingest_youtube.py, ingest_external_db.py, split_skill_repo.py, loop2_organize.py |
| **Note** | Molti file `.bak` e `.pre-*` indicano modifiche iterative senza commit git |

---

## 2. Punti di forza (max 6, SOLO con prove citate)

| # | Punto di forza | Prova (file:riga / dato misurato) |
|---|----------------|-----------------------------------|
| 1 | Memoria esperienziale reale e interrogabile | `audit-evidenze.md:19` vault_eventi 18849, vault_grafo 8162, vault_skill_repo 420, vault_obsidian_canonico 65 |
| 2 | Decisione amministratore LLM con fallback onesto | `audit-evidenze.md:17` /api/langgraph/run → stage0 → mcp_evaluation → amministratore → route → gate; decisione Zen REALE (canale zen-nemotron, modello nemotron-3.5-lightning-free, log decisions.jsonl) |
| 3 | Gate approvazione umano nel flusso | `audit-evidenze.md:17` gate approvazione presente e funzionante |
| 4 | Sonde Zen con dati empirici di latenza | `audit-evidenze.md:5` 7/10 modelli rispondono: flint-40b 42.9s, iceman 42.9s, nemotron-3.5-lightning 43.6s, beam-free 43.7s, big-pickle 45.7s, hy4-flash 47.2s |
| 5 | Cache MCP persistente | `audit-evidenze.md:6` database_vault/mcp_tools_cache.json ESISTE (32K, aggiornata 03:24) |
| 6 | Test suite ampia (269 dichiarati, 247 verificati) | `audit-evidenze.md:28` 247 PASS, 0 FAIL su 11 file (lia-core 144, vault-skill 26, stage0-router 19, harness-runner 16, frontend-bubbles 12, observability 11, api-task-stage0 8, auto-ingest 4, frontend-loop-gate 4, db-status 2, session-extract 1) |

---

## 3. Debolezze (max 8, SOLO con prove citate)

| # | Debolezza | Prova (file:riga / dato misurato) |
|---|-----------|-----------------------------------|
| 1 | Harness worker ucciso a 300s sui task lunghi | `audit-evidenze.md:18` "worker opencode ucciso a 300s sui task lunghi (ripetuto: audit, report, fix multipli morti senza output)" |
| 2 | Stage 0 lento/conteso sotto carico Ollama | `audit-evidenze.md:15` "Latenza bridge 10-22s; sotto contesa Ollama va in timeout >60s" |
| 3 | Endpoint amministratore primario (Aider api.meta.ai) mai risposto | `audit-evidenze.md:17` "endpoint Aider (api.meta.ai) non ha mai risposto finora" |
| 4 | Modifiche senza git (niente diff/rollback affidabili) | `audit-evidenze.md:10` "Presenti molti .bak/.pre-* (segno di modifiche iterative senza git)" |
| 5 | vault_lessico vuoto | `audit-evidenze.md:19` "vault_lessico 0" |
| 6 | Frontend senza miglioramento visivo dimostrato | `audit-evidenze.md:20` "Utente giudica interfaccia 'fa pena'; storico loop: micro-ritocchi invisibili" |
| 7 | schema-lia.html: etichette nodi SVG invisibili | `audit-evidenze.md:21` "grafo renderizzato ma etichette nodi invisibili (textContent su SVG) — difetto aperto" |
| 8 | Server riavviato da agenti in passato (pid cambiati) | `audit-evidenze.md:22` "LaunchAgent, riavvii multipli durante i lavori helicon (pid cambiati più volte)" |
| 9 | Nessuna probabilità se N<8 sessioni simili | `audit-evidenze.md:16` "Probabilità empirica: funziona (fast path con hit-rate >=0.7 e N>=8); null se N<8" |
| 10 | Test langgraph non ermetici (timeout >150s) | `audit-evidenze.md:28` "TIMEOUT >150s: langgraph-decision.test.js, langgraph-mcp.test.js (integrazione con chiamate LLM reali, non ermetici)" |

---

## 4. Piano di auto-miglioramento (task piccole, ordinate per impatto/rischio)

| # | Task | File coinvolti | Verifica misurabile | Autonomia LIA | Note |
|---|------|----------------|---------------------|---------------|------|
| 1 | **Fix timeout harness 300s → task a tranche** | `tools/harness/runner.js`, `tools/harness/index.js` | Task >5min completano (prima morivano a 300s); log mostrano tranche consecutive | ✅ Autonomo (tranche 1) | Spezzare task lunghi in sottotask <5min |
| 2 | **Fix schema-lia.html textContent SVG** | `schema-lia.html` | Etichette nodi visibili in browser (snapshot PNG) | ✅ Autonomo (tranche 1) | Sostituire textContent con `<text>` elements |
| 3 | **Stage 0: cache hit per Ollama conteso** | `backend/stage0/router.js`, `backend/stage0/query_vault.py` | Latenza <5s sotto carico (prima 10-22s, timeout >60s) | ✅ Autonomo (tranche 1) | Aggiungere cache locale hit prima di chiamare Ollama |
| 4 | **Aggiungere commit git + .gitignore per .bak** | Tutto repo (init) | `git status` pulito; diff disponibili; rollback testato | 🔒 **Richiede approvazione utente** | Non modificare codice, solo versioning |
| 5 | **Popolare vault_lessico (da vault_skill_repo/vault_grafo)** | `database_vault/ingest_*.py`, `backend/vault_skill/query_skill_repo.py` | `vault_lessico` >0 entries; query lessicale restituisce risultati | ✅ Autonomo (tranche 2) | Pipeline ingest lessico da skill repo |
| 6 | **Test langgraph ermetici (mock LLM)** | `test/langgraph-decision.test.js`, `test/langgraph-mcp.test.js` | Tutti i test <30s; 0 timeout; CI verde | ✅ Autonomo (tranche 2) | Sostituire chiamate reali con fixture/mock |
| 7 | **Fix endpoint Aider (api.meta.ai) o rimuoverlo come primario** | `backend/amministratore/amministratore.js`, `backend/mcp_code_mode.js` | Endpoint risponde o fallback documentato usato senza errore | 🔒 **Richiede approvazione utente** | Dipende da credenziali/accesso esterno |
| 8 | **Monitor server: evitare riavvii agenti** | `backend/server.js`, LaunchAgent plist | Uptime >24h senza riavvio pid durante lavori | ✅ Autonomo (tranche 2) | Health check + restart policy sicuro |
| 9 | **Frontend: loop misurabile (non micro-ritocchi)** | `tools/frontend_loop_v6.py`, `tools/autoimplement_loop.py` | Metrica visiva (es. Lighthouse/accessibility score) migliora tra run | 🔒 **Richiede approvazione utente** | Definire KPI visivi con utente prima |
| 10 | **Soglia N<8: fallback esplicito + logging** | `backend/stage0/router.js` | Log mostra "N<8, fallback a euristica X" invece di null | ✅ Autonomo (tranche 3) | Documentare euristica usata |

---

**Legenda autonomia**: ✅ = LIA può eseguire in tranche successive senza chiedere; 🔒 = richiede approvazione utente (credenziali esterne, policy git, KPI soggettivi).

**Ordine suggerito**: 1→2→3 (alto impatto, basso rischio, autonomi) → 4 (bloccante per tutto il resto) → 5→6→8 (medio impatto, autonomi) → 7→9 (richiedono utente) → 10 (basso impatto, autonomo).
---

## Micro-fix: SVG textContent attribute bug (2026-11-23)

**Problema**: Le etichette dei nodi SVG non si vedevano perché il codice creava elementi `<text>` passando `textContent` come attributo via `setAttribute()`, che non lo renderizza.

**Fix applicato** in `/Users/apple/Desktop/LIA/schema-lia.html`:
```javascript
// Prima (rotto)
function c(k,v){const e=document.createElementNS("http://www.w3.org/2000/svg",k);
Object.entries(v).forEach(([a,b])=>e.setAttribute(a,b));return e}

// Dopo (corretto)
function c(k,v){const e=document.createElementNS("http://www.w3.org/2000/svg",k);
Object.entries(v).forEach(([a,b])=>{if(a==="textContent")e.textContent=b;else e.setAttribute(a,b)});return e}
```

**Verifica**:
- ✅ `node --check` sullo script estratto: **Syntax OK**
- ✅ DOM dump headless (jsdom): 18 elementi text trovati, inclusi tutti i 9 node-label ("Utente / Orchestratore", "Server LIA", "Stage 0 · Memoria", "LangGraph · Decisione", "Harness", "Worker AI", "Artefatti", "Ingest nel vault", "Loop frontend v5") e 9 edge-label

**Nota**: Server non riavviato (file statico servito direttamente).
