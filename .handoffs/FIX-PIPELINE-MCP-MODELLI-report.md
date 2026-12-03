# Report — FIX pipeline: modelli solo NVIDIA, MCP obbligatori, stack deciso da LangGraph, verificatore cartelle

Data: 2026-11-27. Esecutore: LIA (opencode). Server porta 5000 non riavviato/ucciso.

## Backup
Cartella: `/Users/apple/Desktop/LIA/.backup_fix_pipeline_20261127/` con copie di `server.js`, `task_verification.js`, `runner.js`, `registry.json`, `router.js`, `decision_graph.js`.

## A. Runner OpenCode SOLO modelli nvidia/*
- `backend/server.js`: aggiunta costante `OPENCODE_NVIDIA_MODELS` (linea ~35) con id reali verificati via `opencode models`:
  - `nvidia/nvidia/nemotron-3.5-lightning-30b-a3b`
  - `nvidia/nvidia/nemotron-3.5-super-vl-120b-a12b`
- `backend/server.js:runOpenCode` (linea ~1293): la catena usa solo `OPENCODE_NVIDIA_MODELS`; rimosso l'uso di `OPENCODE_ZEN_MODELS` dal percorso worker. Ogni tentativo passa `--model` esplicito a `runOpenCodeSingleModel`. Stato/emissione mostrano il modello NVIDIA effettivamente provato/usato. Errore finale: `opencode: tutti i modelli NVIDIA hanno fallito (...)`.
- Fallback in `/api/task` (linee ~2040, ~2185): condizione aggiornata a `tutti i modelli (Zen|NVIDIA) hanno fallito|rate|429|limit`.
- `backend/harness/registry.json`: `hermes` e `deepseek` puntano a `nvidia/nvidia/nemotron-3.5-lightning-30b-a3b` invece di `opencode/*-free`.
- `OPENCODE_ZEN_MODELS` resta definita per uso amministrativo (`amministratore/probe_zen.py`), non nel percorso worker.

Prova modelli:
```
$ opencode models | grep -i nvidia
nvidia/nvidia/nemotron-3.5-lightning-30b-a3b
nvidia/nvidia/nemotron-3.5-super-vl-120b-a12b
```

## B. MCP consigliati = uso obbligatorio verificato
- `backend/server.js` (~linea 1893): `evaluateMcpForTask` viene awaited e i server scelti (`mcpScelti`) sono catturati in `finalMcpScelti`.
- Broadcast `harness` include `mcp: mcpScelti` (~linea 1941).
- `buildPrompt` (~linea 2027): inserisce blocco `MCP OBBLIGATORI (LangGraph/mcp_eval)` con elenco e obbligo di dichiarazione nel sommario. Include istruzione Code Mode (`POST /api/mcp/code-mode`) per comporre piu chiamate MCP in un solo script.
- Verifica lato server a fine run (~linea 2061+): rileva dai tool-call (`usedMcpTools`) quali server MCP selezionati risultano usati. Se un server selezionato non e usato e non c'e motivo dichiarato nel sommario/full output, lancia `MCP consigliati non utilizzati: <elenco>` -> task in stato `failed` (coerente con `deriveTaskStatus` esistente, dove `error` -> `failed`).

## C. Stack tecnologico deciso a monte
- `backend/stage0/router.js`: aggiunta `recommendStack(prompt)` che per task di costruzione (sito/app/frontend/web/...) restituisce `{ tecnologia: 'React (scaffold reale con package.json)', motivo: ... }`. Esportato nei campi `stack_consigliato`, `tecnologia_consigliata`, `tech_stack` del risultato di `routeStage0`.
- `backend/server.js` (~linea 1884): lo Stage 0 context include la riga `STACK CONSIGLIATO (LangGraph/Stage0): ...`.
- `buildPrompt` (~linea 2033): aggiunge vincolo `STACK TECNOLOGICO (vincolo Stage0/LangGraph)` con default React (scaffold reale con package.json), salvo motivo contrario dichiarato nel sommario.

## D. Verificatore output: accetta directory non vuote
- `backend/task_verification.js:verifyRequestedOutputs`: un path e soddisfatto se (file esistente non vuoto) OPPURE (directory esistente con almeno 1 file dentro, ricerca ricorsiva). Helper `hasFileInsideDir`.
- `test/task-verification.test.js`: aggiunti casi file ok, directory con file ok, directory vuota ko, path assente ko (real fs + fs finto).

## Code Mode
- `POST /api/mcp/code-mode` esiste in `backend/mcp_code_mode.js`. Non invocato automaticamente dal runner CLI; il worker viene istruito (nel prompt) a usarlo per comporre piu chiamate MCP in un solo script, riducendo il contesto. Decisione: integrazione leggera via istruzione prompt, non orchestrata server-side, per evitare dipendenze runtime dal sandbox vm durante il run.

## Test
Comando: `node --test test/task-verification.test.js test/langgraph-mcp.test.js test/harness-runner.test.js`
Esito: 49 pass, 0 fail (suites 5, durata ~60s).
- `test/task-verification.test.js`: 18 pass.
- `test/langgraph-mcp.test.js`: 15 pass.
- `test/harness-runner.test.js`: 16 pass.
- `node --check` ok su `backend/server.js`, `backend/task_verification.js`, `backend/stage0/router.js`.

## Stato finale
VERIFIED (modifiche applicate, backup presente, server porta 5000 non toccato, test verdi).
