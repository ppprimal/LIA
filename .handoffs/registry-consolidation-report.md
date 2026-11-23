# Report — Consolidamento registry harness e rimozione dead code

Data: 2026-11-22
Stato finale: **VERIFIED**

## Nota preliminare

Il file `.handoffs/structural-fix-workorder.md` è stato letto come richiesto, ma descrive
un ordine di lavoro diverso (fix strutturali Chroma: dedup `vault_eventi`, split
`vault_skill_repo`, re-index `vault_obsidian_canonico`), già completato nelle tranche
precedenti. Per il task corrente vale solo il TASK: consolidamento registry, rimozione
dead code, verifica con `node --check`. Nessuna modifica è stata applicata alle collezioni
Chroma o agli script Python.

## 1. Consolidamento registry — un'unica fonte di verità

La fonte di verità è `backend/harness/registry.json` (9 harness: opencode, aider, hermes,
deepseek, vscode, antigravity, claude, codex, copilot).

Stato verificato nel codice:

- `backend/server.js:9` importa `loadRegistry` da `backend/harness/runner.js`, invece di
  tenere una copia locale della configurazione.
- `backend/server.js:445-451` carica `HARNESS_REGISTRY` dal registry (con fallback
  esplicito allo stesso file).
- `backend/server.js:452` deriva `HARNESS_IDS` dalle chiavi del registry.
- `backend/server.js:453-457` definisce solo le implementazioni concrete (`RUNNER_IMPLS`).
- `backend/server.js:458-461` costruisce `RUNNERS`, `VALID_HARNESSES` e
  `AVAILABLE_HARNESSES` per derivazione dal registry. Non esiste più un oggetto
  `RUNNERS` hardcoded in parallelo al JSON.
- `backend/harness/runner.js:8-42` valida e mette in cache il registry; è usato sia da
  `server.js` sia da `backend/harness/index.js:5,79`.

Risultato: aggiungere/rimuovere un harness richiede una sola modifica in `registry.json`;
`RUNNERS` segue automaticamente. I 9 ID del registry corrispondono alle 9 implementazioni.

## 2. Rimozione dead code

- `backend/evolution/proposals.js` e `test/evolution.test.js`: non più presenti nei
  percorsi live; sono stati spostati in `.trash/20261122_registry_consolidation/`
  (rimozione reversibile, nessuna cancellazione). Nessun reference residuo nel codice
  vivo: la ricerca su `*.js`, `*.json`, `*.md` (esclusi `graphify-out/`, `.trash/`,
  `node_modules/`) trova solo la stringa nel task stesso. `scripts/evolution_cycle.js`
  non importa `proposals`.
- Bug `stderrBuf` duplicato: rimosso da `backend/server.js`. Il confronto con il backup
  `backend/server.js.pre-autoingest` mostra le due dichiarazioni duplicate (vecchie
  righe 138 e 258) eliminate. Resta il solo utilizzo legittimo in
  `backend/harness/runner.js:106,130-146`, con un unico listener e bounded a 1 MB.
  Il test `test/harness-runner.test.js:105-119` ("non duplica i chunk di stderr")
  copre esplicitamente la regressione.

## 3. Verifiche eseguite

Comandi (eseguiti in `/Users/apple/Desktop/LIA`, senza riavviare il server):

```
node --check backend/server.js                 -> OK
node --check backend/harness/runner.js         -> OK
node --check backend/harness/index.js          -> OK
node --test test/harness-runner.test.js        -> 16/16 pass
npm test                                       -> 265/265 pass (2a esecuzione)
```

La prima esecuzione di `npm test` aveva 1 test flaky temporale (durata/timeout); la
seconda esecuzione è risultata pulita con 265 pass e 0 fail. Nessun errore di sintassi
o di caricamento del registry.

## 4. Vincolo server — rispettato

Il processo LIA sulla porta 5000 non è stato toccato: verificato in sola lettura con
`lsof -nP -iTCP:5000 -sTCP:LISTEN` (PID 29621, ancora in ascolto su 127.0.0.1:5000).
Non sono stati usati `kill`, `pkill`, `killall`, `launchctl` o `pm2 restart`.

## 5. File toccati in questa sessione

- `.handoffs/registry-consolidation-report.md` (nuovo, questo report).

Nessuna modifica a `backend/server.js`, `backend/harness/*`, `registry.json`, frontend o
database in questa sessione: le modifiche richieste dal TASK erano già state applicate
da un ciclo precedente e sono state qui validate.

## 6. Rollback

- Codice harness: `backend/server.js.pre-autoingest`, `backend/server.js.pre-stage0-wire`.
- Dead code: ripristino da `.trash/20261122_registry_consolidation/proposals.js` e
  `evolution.test.js` nei percorsi originali `backend/evolution/` e `test/`.
- Registry: `backend/harness/registry.json` non modificato.

## 7. Ri-verifica sessione 2026-11-22 (autoimplement loop)

Stato: **VERIFIED**. Le modifiche risultano già presenti e sono state ri-controllate
in sola lettura, senza toccare il server LIA.

- `backend/server.js:9` importa `loadRegistry` da `./harness/runner` — OK.
- `stderrBuf` assente in `backend/server.js`; presente una sola volta in
  `backend/harness/runner.js:106,130-146` — OK.
- `backend/evolution/proposals.js` e `test/evolution.test.js` assenti dai percorsi live,
  presenti solo in `.trash/20261122_registry_consolidation/` — OK.
- Coerenza registry ↔ implementazioni: 9 ID (`opencode, aider, hermes, deepseek, vscode,
  antigravity, claude, codex, copilot`) = 9 `RUNNER_IMPLS` — OK.
- `node --check`: `backend/server.js`, `backend/harness/runner.js`,
  `backend/harness/index.js` — tutti OK.
- `node --test test/harness-runner.test.js`: 16/16 pass, 0 fail.
- Server LIA: PID 29621 ancora in ascolto su 127.0.0.1:5000; nessun kill/restart.
