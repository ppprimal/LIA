# Tranche 2 — Nodo Amministratore in LangGraph

## Contesto verificato
- Grafo decisionale: `stage0 -> mcp_evaluation -> route -> approval -> after_approval -> END` in `backend/langgraph/decision_graph.js` (nodi a riga ~127-140).
- Registro modelli vivo: `/Volumes/OMEGA_rw/LIA_NOTTE_2026-11-18/VAULT/amministratore.sqlite3` — OK (~43-47s): flint-40b-free, iceman-free, nemotron-3.5-lightning-free, beam-free, big-pickle, hy4-flash-free. KO: deepseek-v4.1-flash-free, mimo-v2.6-flash-free, nemotron-3.5-super-vl-free (timeout 120s), tidepool-alpha-free (errore 28s).
- Registry harness supporta gia `--model` per opencode (es. harness hermes/deepseek). Aider usa un endpoint OpenAI-compatibile configurato in `~/.aider.conf.yml` (NON stampare mai la chiave).

## Task
1. Nuovo modulo `backend/amministratore/amministratore.js` con funzione async `decidiAmministratore({task, stage0})` che:
   - Legge da SQLite i modelli Zen attivi e non rate_limited, ordinati per tasso di successo e latenza; prende i top 4 con la loro personalita (tabella `personalita`).
   - Costruisce un prompt COMPATTO (task, sintesi Stage0, top modelli+personalita, skill disponibili da registry, repo pertinenti da vault_skill_repo se disponibili).
   - Chiama il modello amministratore tramite l'endpoint gia configurato per Aider (stessa base/key/model da `~/.aider.conf.yml`, chiamata chat minima, timeout 60s) chiedendo SOLO un JSON: `{"modello_zen","harness","skills":[],"repos":[],"personalita","motivo"}`.
   - Valida: modello_zen deve essere tra gli attivi; harness tra quelli in registry; in caso di JSON invalido/timeout/errore -> fallback deterministico: harness `opencode`, modello = miglior attivo per statistiche DB. Mai eccezioni non gestite.
   - FALLBACK TOTALE: se nessun modello Zen e attivo -> decisione `{harness:"aider", modello_zen:null, fallback_totale:true}` (Nemotron/Aider esegue direttamente).
   - Scrive il file personalita del worker scelto in `backend/amministratore/personalita/<modello>.md` (dalla riga `personalita` + istruzioni per la task).
2. Integra un nodo `amministratore` nel grafo tra `mcp_evaluation` e `route`: la decisione viene salvata nello state (campo `amministratore`) e loggata in decisions.jsonl; il nodo `route` esistente resta come fallback se il nodo amministratore fallisce.
3. Test: esegui `POST /api/langgraph/run` (o il test esistente equivalente) con 2 task campione (una coding, una frontend) e riporta le decisioni prodotte (modello scelto, harness, fallback si/no) e i file personalita creati.

## Divieti
Non riavviare il server (lo fa l'orchestratore). Non stampare chiavi API in log/report. Non rimuovere nodi esistenti. Se l'endpoint amministratore non e raggiungibile, implementa comunque tutto con fallback funzionante e dichiaralo nel report.

## Report
`.handoffs/amministratore-zen-t2-report.md`: file creati/modificati, decisioni dei 2 test, comportamento fallback, eventuali problemi aperti.
