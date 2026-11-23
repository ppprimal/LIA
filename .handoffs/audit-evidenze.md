# Audit LIA — evidenze verificate dall'orchestratore (2026-11-23)

## Sessione helicon (conclusa 02:36, modello beam-free Zen)
- Fix timeout Zen: `OPENCODE_FIRST_OUTPUT_TIMEOUT_MS = 120000` in backend/server.js:34, rotazione al modello successivo se nessun primo output. VERIFICATO su disco.
- Modelli Zen: 7/10 rispondono (dalle sonde amministratore: OK flint-40b 42,9s, iceman 42,9s, nemotron-3.5-lightning 43,6s, beam-free 43,7s, big-pickle 45,7s, hy4-flash 47,2s; KO deepseek, mimo, nemotron-super-vl per timeout 120s, tidepool errore 28s).
- Cache MCP: database_vault/mcp_tools_cache.json ESISTE (32K, aggiornata 03:24). Alcune voci con tools vuoti/errore "process exited early" (high, low).
- npm test: helicon dichiara 269/269 verdi; riverifica orchestratore IN CORSO (lenta: test/langgraph-decision.test.js attende timeout lunghi).

## Inventario modifiche dal 20/11 (per data file, repo senza commit git)
- backend/: server.js (2332 righe), langgraph/{index,mcp_select,decision_graph}.js, stage0/{router.js, query_vault.py, query_vault_v2.py, db_status.py}, harness/{runner,index}.js, amministratore/{amministratore.js 521 righe, probe_zen.py}, vault_skill/{index.js, query_skill_repo.py}, observability.js, auto_ingest.js, mcp_code_mode.js. Presenti molti .bak/.pre-* (segno di modifiche iterative senza git).
- tools/: frontend_loop_v6.py (235 righe, 22/11), autoimplement_loop.py (22/11), frontend_loop_v5.py (59K, 20/11).
- database_vault/: ingest_* multipli (skill_repo, instagram, cora_legacy, youtube, external_db), split_skill_repo.py, loop2_organize.py.

## Verifiche funzionali orchestratore (questa sessione)
- Stage 0: hit semantici pertinenti quando il bridge risponde (es. "Phone gallery/adb per post Instagram" dist 0,317; sessioni simili con esiti successo). Latenza bridge 10-22s; sotto contesa Ollama va in timeout >60s.
- Probabilita empirica: funziona (fast path con hit-rate >=0,7 e N>=8 su task coding simili); null se N<8.
- LangGraph + Amministratore: /api/langgraph/run -> stage0 -> mcp_evaluation -> amministratore -> route -> gate approvazione. Decisione Zen REALE ottenuta (canale zen-nemotron, modello scelto nemotron-3.5-lightning-free, log in decisions.jsonl, file personalita creato). Fallback deterministico DB verificato quando i canali LLM non rispondono; endpoint Aider (api.meta.ai) non ha mai risposto finora.
- Harness: worker opencode ucciso a 300s sui task lunghi (ripetuto: audit, report, fix multipli morti senza output). I task >5 min vanno spezzati in tranche.
- Vault (chromadb verificato): vault_eventi 18849, vault_grafo 8162, vault_skill_repo 420, vault_obsidian_canonico 65, vault_instagram 12, vault_lessico 0.
- Frontend: loop esistenti v5/v6/autoimplement, gate repos, backup fino a ciclo 557; nessun loop attivo. Utente giudica interfaccia "fa pena"; storico loop: micro-ritocchi invisibili.
- schema-lia.html: grafo renderizzato ma etichette nodi invisibili (textContent su SVG) — difetto aperto.
- Server: LaunchAgent, riavvii multipli durante i lavori helicon (pid cambiati piu volte); decisions.jsonl 340 righe.

## Punti da valutare nella sintesi (non conclusioni, tracce)
Forza candidati: memoria esperienziale reale e interrogabile; decisione amministratore LLM con fallback onesto; gate approvazione; test suite ampia (269) se confermata; sonde Zen con dati empirici.
Debolezza candidati: harness 300s vs task lunghi; Stage 0 lento/conteso; endpoint amministratore primario morto; modifiche senza git (niente diff/rollback affidabili, molti .bak); vault_lessico vuoto; frontend senza miglioramento visivo dimostrato; server riavviato da agenti in passato.

## Esito test (riverifica orchestratore per file, timeout 150s/file)
247 PASS, 0 FAIL su 11 file: lia-core 144, vault-skill 26, stage0-router 19, harness-runner 16, frontend-bubbles 12, observability 11, api-task-stage0 8, auto-ingest 4, frontend-loop-gate 4, db-status 2, session-extract 1. TIMEOUT >150s: langgraph-decision.test.js, langgraph-mcp.test.js (integrazione con chiamate LLM reali, non ermetici). Totale helicon 269 plausibile ma non riprodotto entro 150s/file. Endpoint vivi: 9 harness, 31 MCP attivi, decisions.jsonl 345 righe.
