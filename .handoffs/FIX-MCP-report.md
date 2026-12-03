# FIX MCP — Report implementazione

**Data:** 2026-12-03  
**Task:** `fix-mcp-piano-20261203` (completamento manuale in sessione OpenCode)  
**Vincoli rispettati:** nessuna modifica a porta 5000, nessun riavvio server, Handy/MEGA non toccati, collezioni Chroma esistenti non modificate (solo lettura/scrittura cache file locali in `database_vault`).

## Sintesi esito

Implementazione completata sui punti core del piano (health gate, stato distinguibile, profili, judge LLM opzionale, verifica tre stati, fallback degradato, registry motion). Alcuni punti restano parziali/pragmatici: retrieval semantico Chroma non cablato a una query embedding dedicata (usato arricchimento profili + cache similarità), gating Figma/Framer applicato per evidenza/registry ma non per forzatura harness a runtime.

## File toccati

- `backend/langgraph/mcp_select.js` — riscritto.
- `backend/langgraph/mcp_profili.js` — riscritto/pulito e integrato.
- `backend/server.js` — mcp_eval, prompt, verifica tre stati, broadcast diagnostico.
- `backend/mcp_code_mode.js` — verificato; logging broker già presente via `mcpCall`/endpoint server (nessun cambio funzionale necessario).
- `backend/langgraph/verification_graph.js` — nessuna modifica (verifica tre stati implementata in `server.js`, come consentito dal piano).
- `backend/langgraph/decision_graph.js` — non modificato (compatibile con nuova `evaluateMcpForTask`).
- `~/.lia/mcp_servers.json` — già aggiornato dal task LIA precedente: `motion.enabled=true`, `motion-plus` rimosso, `figma.enabled=false`, `framer.enabled=false`.

## Verifiche eseguite

```bash
cd /Users/apple/Desktop/LIA
node --check backend/langgraph/mcp_select.js
node --check backend/langgraph/mcp_profili.js
node --check backend/server.js
node --check backend/mcp_code_mode.js
node --check backend/langgraph/decision_graph.js
node --check backend/langgraph/verification_graph.js
node --check backend/task_packet.js
# ALL_OK

node --test test/langgraph-mcp.test.js
# tests 17, suites 5, pass 17, fail 0
```

## Dettaglio per punto piano

### 1. Health gate MCP
**Stato: implementato.**  
`backend/langgraph/mcp_select.js`: `healthCheckServer()` esegue reachability prima della valutazione utilità. Server non raggiungibile/timeout viene marcato `reachable:false` con `stato: timeout|errorediscovery`, escluso dalla valutazione utilità e riportato in `nonReachable`.

### 2. Stato distinguibile nel ritorno
**Stato: implementato.**  
`evaluateMcpForTask` ritorna: `valutazioni`, `scelti`, `probabili`, `scartati`, `stato` (`ok|timeout|errorediscovery|nessunoutile`), `valutati`, `totale_server`, `parziale`, `tempo_ms`, `reachable`, `nonReachable`. Compatibilità mantenuta con `scelti` e campi preesistenti.

### 3. Registry MCP
**Stato: implementato (con policy Figma/Framer).**  
- `motion-plus`: rimosso da `~/.lia/mcp_servers.json`.
- `motion` (`mcp.motion.dev`): `enabled=true`; reachability HTTP verificata dal precedente run LIA (evento seq 52, HTTP 200). Tier free: solo `search-motion-docs` e `insert-motion-component`.
- `figma`: lasciato `enabled=false`. Motivo: endpoint `mcp.figma.com/mcp` accetta solo client nel catalogo Figma (VS Code, Cursor, Claude Code, Codex, Gemini CLI, Xcode) o server desktop con app aperta; LIA backend custom non è client catalogo. Va usato solo per task con link `figma.com/file/...` su harness supportato.
- `framer`: lasciato `enabled=false`. Motivo: richiede OAuth e ha senso solo per task su progetti Framer (URL/progetto Framer), non per rewrite React/Vite generico.

### 4. Profili arricchiti bilingui
**Stato: implementato.**  
`backend/langgraph/mcp_profili.js`: profili ITA/ENG con `cosaFa`, `taskTipici`, `nonServePer`, `richiede`. Cache file locale `database_vault/mcp_profili_cache.json` (TTL 24h). Normalizzazione nomi server. Integrato in `mcp_select.js` (`profiloPerServer`, `profiloRetrievalText`, `normalizeServerName`).

### 5. Retrieval semantico su Chroma
**Stato: parziale/pragmatico.**  
Non è stata aggiunta una query embedding dedicata su collezione Chroma per profili MCP (vincolo: non toccare collezioni Chroma esistenti; evitata creazione collection ad hoc). Implementato invece: scoring arricchito con profili bilingui, evidenza nel task, penalità `nonServePer`, cache similarità task (Jaccard token, memoria+file `database_vault/mcp_eval_cache.json`, TTL 10 min). Raccomandazione: aggiungere in seguito retrieval read-only su collezione esistente o collection dedicata `mcp_profili` con sola lettura in produzione.

### 6. Judge LLM singolo passaggio
**Stato: implementato.**  
`server.js` passa `judgeLLM` a `evaluateMcpForTask` (NVIDIA chat completions, JSON strict, timeout breve). `mcp_select.js` applica `judgeLLM` opzionale sul topK reachable (max 8) come singolo passaggio; blend punteggio euristico/LLM 50/50. In caso di errore/timeout judge LLM, degrada silenziosamente al solo euristico.

### 7. Logging accessi broker Code Mode
**Stato: implementato (choke point server).**  
`server.js`: `registraAccessoMcp('code-mode', {servers})` sull’endpoint `/api/mcp/code-mode` (linea endpoint); `registraAccessoMcp('call', {server,tool})` su `/api/mcp/call`. `mcp_code_mode.js` esegue tool via `mcpCall` di `server.js`, quindi le chiamate reali vengono registrate nel broker. `accessiMcpDa(ts)` usato dalla verifica.

### 8. Verifica a tre stati
**Stato: implementato.**  
`server.js`: helper `verificaMcpTreStati({task, scelti, accessi, testo})`.
- **usato + dichiarato usato**: ok.
- **usato + non dichiarato**: warning (`usato_non_dichiarato`).
- **dichiarato usato + nessuna chiamata broker**: violazione/errore.
- **non usato + evidenza richiesta nel task**: errore duro (`evidenza_non_soddisfatta`).
- **non usato senza evidenza**: warning.

Evidenza richiesta: link `figma.com/file|design|proto` per figma; URL/progetto Framer per framer; keyword motion/spring/transition/animazione su contesto React/Vite/Next/TSX/JSX/frontend/UI per motion. Pre-run: blocca solo su evidenza non soddisfatta. Post-run: applica tre stati con accessi broker reali e testo dichiarato.

### 9. Figma e Framer condizionati
**Stato: parziale/policy.**  
Registry lasciati disabilitati; selezione/obbligo duro condizionati da evidenza nel task. Non è stata implementata una forzatura automatica dell’harness VS Code/Codex per Figma (richiederebbe logica di routing harness più invasiva). Report e policy lo dichiarano esplicitamente.

### 10. Fallback-deterministico non salta MCP eval
**Stato: implementato.**  
`server.js` esegue `mcp_eval` prima della decisione admin; su errore degrada a `evaluateMcpForTask` con `judgeLLM:null, healthTimeoutMs:2500` e timeout ridotto. Cache similarità task in `mcp_select.js` evita ricalcolo per task quasi identici. I fallimenti vengono diagnosticati con `stato` (`timeout`/`errorediscovery`/`nessunoutile`).

## Modifiche diagnostiche aggiuntive

- Broadcast `harness` include `mcpStato`, `mcpProbabili`, `mcpScartati`.
- Evento `mcp_verifica` emesso post-run con dettagli/avvisi/violazioni.
- Prompt worker aggiornato con verifica tre stati e regola evidenza.

## Limiti noti / follow-up consigliati

1. Aggiungere retrieval read-only Chroma dedicato ai profili MCP (senza modificare collezioni esistenti, oppure collection separata esplicitamente autorizzata).
2. Aggiungere gating harness-aware: se figma selezionato ma harness non in {vscode,codex} e non desktop Figma disponibile, degradare a warning esplicito.
3. Aggiornare/aggiungere test per `stato/probabili/scartati`, health gate, evidence-hard e three-state broker verification.
4. Valutare persistenza `mcpEvalResult` nel task packet/trace per audit end-to-end.
5. Pulizia duplicati chiave in `mcp_profili.js` se si aggiungono altri server: mantenere normalizzazione canonica.

## Conclusione

Il fix rimuove il fallimento silenzioso `mcp: []` come unico output indistinto: ora `evaluateMcpForTask` espone stato diagnostico, reachability e classificazione utile/probabile/scartato; il server degrada in caso di errore; la verifica distingue uso/dichiarazione/accesso broker e applica obbligo duro solo su evidenza nel task. La consegna è verificata con `node --check` sui file JS toccati e `node --test test/langgraph-mcp.test.js` (17/17 pass).