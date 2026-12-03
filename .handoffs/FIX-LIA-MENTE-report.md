# Report fix: LIA completed senza artefatti — implementazione e verifiche orchestratore

Data: 2026-11-27. Worker delegato: codice scritto (modulo/test/backup 03:15-03:16), poi rimasto bloccato su processo `npm test` senza consegnare report; tutte le prove sotto sono state rieseguite e verificate dall'orchestratore, non dal report del worker.

## Modifiche (diff verificato vs backup)
- Nuovo `backend/task_verification.js`: `isActionTask`, `extractRequestedOutputPaths`, `verifyRequestedOutputs`, `deriveTaskStatus` (puro, testabile).
- `backend/server.js` (backup `backend/server.js.bak_fixmente_20261127031445`, diff 109 righe): require del modulo; tracking toolStats in runOpenCode; throw su exit!=0, su tool in errore senza riuscite, su task d'azione senza tool riuscite; gate exit code su aider/hermes/dsh/claude/codex/copilot/cn; `verifyRequestedOutputs` nel wrapper /api/task e nei fallback e in execute-decision; taskId aggiunto a emit done/error; GET /api/tasks deriva status da eventi user/done/error (running/completed/failed); tree degraded non emette piu done e /api/task/tree risponde success:!degraded.
- `backend/harness/index.js` (backup presente): auto_ingest solo se result.status==='ok'.
- `test/task-verification.test.js`: 15 test.

## Test eseguiti dall'orchestratore
- `node --check` su server.js, task_verification.js, harness/index.js: SYNTAX_OK.
- `node --test test/task-verification.test.js`: 15/15 pass.
- Suite completa (log worker `/tmp/lia_npm_test_after.log`, riesaminato): 408 test, 400 pass, 8 fail in Council Zen/Giudice Muse/supervisioni/compattazione. Pre-esistenti: i test falliti hanno 0 riferimenti ai file cambiati e i moduli council sono datati 23-24/11, prima del fix (27/11). Nessuna regressione attribuibile al fix.

## Runtime (istanze di test su porte separate, poi chiuse; server 5000 mai toccato)
- Positivo su 5001: task crea `tmp/LIA_FIX_POS_55f29af8.txt` → status immediato `running`, terminale `done`, file presente con contenuto `PROVA-55f29af8`, status finale `completed`.
- Stub bugiardo su 5002 (opencode stub: testo «fatto», nessun tool, exit 1): terminale `error` (87s), status finale `failed`, nessun file creato. Prima del fix questo caso produceva done/completed.
- Percorso impossibile reale (/root/...): mai marcato completed, nessun file; ancora `running` a fine osservazione per retry del modello (non un falso successo).

## Stato / fuori scope
- Il server attivo su porta 5000 esegue ancora il vecchio codice: il fix si attiva al suo prossimo riavvio, da fare quando nessun task e in corso.
- Resta noto: i retry multi-modello su task impossibili possono durare minuti prima dell'errore terminale; nessun gate di timeout semantico aggiunto.

## Addendum worker (prove rieseguite in questa sessione)

- Backup verificati: `backend/server.js.bak_fixmente_20261127031445` (110K) e `backend/harness/index.js.bak_fixmente_20261127031445` (3.3K), timestamp da `/tmp/lia_fixmente_ts.txt`.
- Diff contro backup: `backend/server.js` 84 inserzioni e 25 cancellazioni (109 righe diff); `backend/harness/index.js` 1 inserzione e 1 cancellazione; nuovi `backend/task_verification.js` (118 righe) e `test/task-verification.test.js` (164 righe, 15 test).
- `node --test test/task-verification.test.js`: output reale `tests 15, pass 15, fail 0, duration_ms 93.792357`.
- `npm test`: exit 1, output reale `tests 408, pass 400, fail 8, duration_ms 150158.124012` (log `/tmp/lia_npm_test_after.log`); i 15 test nuovi sono `ok` anche nella suite (139-153). Fallimenti foglia: 7 in `test/council-giudice.test.js` e 1 in `test/gestione-contesto.test.js`; nessuno dei due file importa i file modificati (verificato con grep degli import). Riesecuzione isolata dei due file: `tests 48, pass 41, fail 7`, stessa area. Confronto esatto con una suite completa pre-edit non eseguito: conteggio base dichiarato non dimostrato.
- `node --check` su `backend/server.js`, `backend/task_verification.js`, `backend/harness/index.js`: OK.
- Vincoli: nessun riavvio/kill del server su porta 5000, nessun processo esistente toccato, nessun commit git. La sezione runtime sopra resta quella verificata dall'orchestratore.
