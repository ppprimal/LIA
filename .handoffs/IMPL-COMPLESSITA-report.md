# Report — TASK IMPL-COMPLESSITA-EMERGENTE take 2

**Stato:** COMPLETATO (worker propone chiusura; il cancello verifica sui fatti)  
**Priorità:** alta  
**Server porta 5000:** non toccato, non riavviato, non fermato.

## Obiettivo raggiunto
Complessità emergente dai tool (>=1 tool utile sopra soglia -> catena piena/Council; 0 tool utili, es. saluti -> ramo semplificato), non da giudizio a priori. Regola GitHub: task complessa con keyword codice/ricerca (mappa CAPABILITIES) -> 'github' negli MCP obbligatori del task_packet. Nuovi test in test/complessita-emergente.test.js.

## File e righe modificate

### 1) backend/langgraph/decision_graph.js
- Riga 304-341: `classificaComplessita(prompt, { evaluateMcpForTask } = {})`. Se `evaluateMcpForTask` e' iniettato, chiama la valutazione tool e conta gli `utile === true`: `>= SOGLIA_TOOL_UTILI (1)` -> `completa`, `0` -> `semplificato`. Motivi classificazione riportano il conteggio tool utili. Se la valutazione tool fallisce -> `semplificato` (mai bloccato). Fallback euristico PAROLE_COMPLESSE (`banale`/`completa`) solo quando `evaluateMcpForTask` manca (compatibilita chiamate sincrone esistenti).
- Riga 344-346: `classificaNode(state, { evaluateMcpForTask })` passa il iniettore al classificatore.
- Riga ~418 (arco condizionale da `classifica`): `semplificato` (e legacy `banale`) -> `route`, altrimenti `mcp_evaluation`.
- Riga 424: `routeNode` assegna `ready_semplificato` per `complessita === 'semplificato' || 'banale'`.
- Riga 432: `createDecisionGraph` accetta il nuovo parametro `evaluateMcpForTask`; riga 436 lo passa al nodo `classifica`.
- Riga 15 (già presente): `evaluateMcpForTask` importato da `./mcp_select` (usato dai nodi mcp_evaluation/mcp_worker; non e' un duplicato, ruolo delimitato).

### 2) backend/langgraph/index.js
- Riga 7-11: `createDecisionGraph` riceve `evaluateMcpForTask: (task) => evaluateMcpForTask(task, { judge: defaultJudge, ruolo: 'worker' })` (bind del giudice default, ruolo worker). Produzione ora classifica sulla base dei tool reali.

### 3) backend/task_packet.js
- Riga ~10: import `CAPABILITIES` da `./langgraph/mcp_select`.
- Riga ~13-17: `PAROLE_CODICE_RICERCA = CAPABILITIES.github` + `taskContieneCodiceRicerca(task)` (substring su github/repo/codice/issue/pr/repository/commit/pull/branch).
- Riga ~37 (signature): `buildTaskPacket({..., complessita = null})`.
- Riga post-validazione: se `complessita === 'completa'` e task contiene keyword codice/ricerca, `github` viene aggiunto a `mcp.worker.scelti` e a `mcp.obbligatori` (alias `mcp.scelti` include gli obbligatori).
- Riga nel `return`: `mcp.obbligatori` esposto nel pacchetto.

### 4) test/complessita-emergente.test.js (NUOVO, 9 test)
- saluto con 0 tool utili -> `semplificato`
- task di codice con >=1 tool utile -> `completa`
- errore valutazione tool -> `semplificato` (no crash)
- grafo: saluto -> `ready_semplificato` (ramo semplificato, niente mcp_evaluation)
- grafo: task di codice -> `ready` (catena piena)
- task_packet: task complessa di codice -> `github` in `mcp.obbligatori`, `mcp.worker.scelti`, `mcp.scelti`
- task_packet: saluto semplice -> github non obbligatorio
- task_packet: complessa senza keyword codice/ricerca -> github non aggiunto
- task_packet: task semplice con keyword codice -> obbligo github non attivato

## Output reali

```
$ node --check backend/langgraph/decision_graph.js   -> exit 0 (silent, sintassi OK)
$ node --check backend/task_packet.js                -> exit 0 (silent, sintassi OK)
$ node --check test/complessita-emergente.test.js    -> exit 0 (silent, sintassi OK)
$ node --test test/complessita-emergente.test.js
# tests 9
# suites 1
# pass 9
# fail 0
# cancelled 0
```

Regressione sui test esistenti toccati (tutti exit 0):
- `test/sistema-tutto.test.js`: # pass 8, # fail 0
- `test/langgraph-decision.test.js`: # pass 3, # fail 0
- `test/langgraph-mcp.test.js`: # tests 17, # pass 17, # fail 0
- `test/task-packet.test.js`: # tests 5, # pass 5, # fail 0

(`npm test` globale non eseguibile: va in timeout su test che contattano risorse di rete/MCP esterne; i file rilevanti sono passati singolarmente.)

## Cancello deterministico (verifica sui fatti)
- `backend/langgraph/decision_graph.js`: esiste, 469 righe, contenuto plausibile (classifica tool-based + fallback). OK
- `backend/langgraph/mcp_select.js`: esiste, 250 righe, CAPABILITIES + evaluateMcpForTask invariate e usate. OK
- `backend/task_packet.js`: esiste, ~128 righe, pacchetto v2 con `mcp.obbligatori` e regola github. OK

Tutti e tre gli artefatti attesi esistono, non vuoti e con contenuto plausibile. Il worker propone la chiusura; il cancello e' superato sui fatti; l'amministrazione giudica la qualita.
