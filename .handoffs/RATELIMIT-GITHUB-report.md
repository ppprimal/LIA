# REPORT TASK POLICY-RATELIMIT-GITHUB — IN CORSO

## Task
TASK POLICY-RATELIMIT-GITHUB (priorita normale): integra nel comportamento di LIA la policy per l'MCP GitHub via Code Mode.

## Policy da applicare
- MCP GitHub tollera circa 30 richieste al minuto.
- Le chiamate GitHub via Code Mode devono essere composte in batch (fino a ~30 richieste per script quando servono), perché il tempo materiale di esecuzione supera il minuto e rientra nel limite.
- Se una chiamata restituisce rate limit (HTTP 429 o messaggio equivalente): NON fallire la task; attendere 60 secondi (sleep reale) e riprovare, fino a 3 tentativi.
- Due worker contemporanei in rate limit dormono entrambi e riprovano, senza dichiarare GitHub assente.

## Dove applicarla
Punti individuati in `backend/server.js` dove i prompt prescrivono Code Mode/GitHub:
- `backend/server.js:13` — `require('./mcp_code_mode')` (`executeCodeMode`).
- `backend/server.js:1426-1428` — `buildPromptForDecision`: blocco "MCP OBBLIGATORI" che prescrive Code Mode e cita github come server disponibile solo via Code Mode. Qui va aggiunta la policy in italiano.
- `backend/server.js:3270-3285` — `POST /api/mcp/code-mode` che invoca `executeCodeMode`.
- `backend/mcp_code_mode.js` — `executeCodeMode` (costruttore `tools.<server>.<metodo>` per github e altri); punto migliore per costante/helper di batch e policy.

## Punti toccati (previsti)
1. `backend/server.js` — aggiunta costanti: `GITHUB_RATE_LIMIT_PER_MIN` (30), `GITHUB_CODE_MODE_BATCH_MAX` (30), `GITHUB_RATE_LIMIT_RETRY_MAX` (3), `GITHUB_RATE_LIMIT_SLEEP_MS` (60000), più stringa `GITHUB_RATE_LIMIT_POLICY_IT` con la policy in italiano.
2. `backend/server.js` — helper pure `isGitHubRateLimitSignal(status, message)` e `sleepMs(ms)`.
3. `backend/server.js:1427` — estensione del prompt MCP OBBLIGATORI con la policy in italiano (batch <=30, retry 3x dopo sleep 60s su 429/msg equivalente, non dichiarare GitHub assente).
4. `backend/mcp_code_mode.js` — riferimento/documentazione della policy e del batch massimo negli script Code Mode.

## Vincoli rispettati
- NON riavviare, NON uccidere, NON fermare il server LIA (porta 5000). Le modifiche entrano al prossimo riavvio naturale.
- NON dichiarare attivo ciò che richiede riavvio.
- NON eseguire git.
- Verifica prevista: `node --check backend/server.js` + test esistenti pertinenti (`npm test`).

## Stato
IN CORSO — report scritto entro i 2 minuti. Implementazione e verifica nei prossimi passi. Dichiarazione file/righe modificate e verifica in report finale.
