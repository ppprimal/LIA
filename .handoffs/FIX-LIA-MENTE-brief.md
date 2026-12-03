# Brief: fix LIA completed senza artefatti (implementazione)

## Contesto verificato (non ridiscutere)
Report: `.handoffs/LIA-MENTE-report.md`. Cause: gate solo-testo in backend/server.js:1432 e :1928-1932, done incondizionato :1989, tool_use solo telemetria :1394-1397, spawnStream exit code scartato :1281-1284, GET /api/tasks completed dal solo evento user :2362-2366. Semantica corretta gia in backend/harness/runner.js:152-162 ma non usata dalla catena /api/task.

## Obiettivo
Un task NON deve risultare completed/done se: processo exit!=0, oppure (harness con telemetria tool) task d'azione senza alcuna tool call riuscita, oppure percorso di output esplicitamente richiesto (crea/scrivi/salva/genera ... <path assoluto>) assente o vuoto dopo l'esecuzione. GET /api/tasks deve riflettere running/completed/failed dagli eventi reali.

## Implementazione richiesta
1. Nuovo modulo puro `backend/task_verification.js` (CommonJS, nessuna dipendenza): esporta almeno `isActionTask(task)`, `extractRequestedOutputPaths(task)`, `verifyRequestedOutputs(task, fsLike)` (ritorna {ok, missing[]}), `deriveTaskStatus(eventsForTask)` o funzione equivalente per derivare stato da sequenza eventi user/done/error. Logica conservativa: niente falsi positivi su citazioni generiche; solo path assoluti richiesti come output.
2. `backend/server.js`:
   - Backup `backend/server.js.bak_fixmente_<timestamp>` prima di editare (stesso pattern .bak esistenti).
   - runOpenCode/runOpenCodeSingleModel: traccia conteggio tool_use per stato (completed/running/error); propaga stats; dopo attempt: throw se code!==0 e code!=null; throw se tool error presenti e zero tool riuscite; throw se isActionTask(task) e zero tool riuscite (harness opencode). Mantieni ritorno stringa per compatibilita RUNNERS.
   - Runner basati su spawnStream (runAider, runHermes, runVscode/runCn, runClaude, runCodex, runCopilot dove applicabile): se result.code!==0 e !=null -> throw con code, prima di accettare testo. Non cambiare spawnStream per altri usi.
   - Wrapper runHarness in POST /api/task: dopo out non vuoto, verifyRequestedOutputs(task) su fs reale; se missing -> throw `non verificato: output richiesto assente: <path>`. Questo gate deve valere per ogni harness.
   - emit done/error in POST /api/task: includi taskId nel payload (done ed error/fallback) cosi lo stato e ricostruibile.
   - GET /api/tasks: costruisci stato per taskId dagli eventi della sessione: user->running, done->completed, error->failed (ultimo evento rilevante vince); NON piu completed dal solo user. Mantieni forma risposta {tasks:[{id,sessionId,task,status}]}.
   - executeTreeTask: se rawResult vuoto/runner fallito -> safeEmit tree status 'degraded' (non 'done') e node.degraded=true; rotta /api/task/tree risponde success: !tree.degraded.
   - Se agevole senza stravolgere: in /api/task/execute-decision non registrare 'successo' prima che il runner abbia superato gli stessi gate; altrimenti lascia nota nel report, non toccare.
3. `backend/harness/index.js`: auto_ingest 'avviato' solo se result.status==='ok'; backup prima di editare.
4. Test nuovi `test/task-verification.test.js` (node:test, come suite esistente): isActionTask positivi/negativi (chat semplice), extractRequestedOutputPaths (crea/scrivi path; nessun path su task testuale), verifyRequestedOutputs con fs finto (presente ok, assente/vuoto missing), deriveTaskStatus (solo user=running, user+done=completed, user+error=failed, done poi error=failed). Se server.js espone funzioni interne non importabili, testa il modulo puro + un test statico leggero che server.js richieda task_verification e contenga il gate (niente import di server.js: avvia listener).

## Vincoli assoluti
- NON riavviare/killare il server su porta 5000, NON toccare processi esistenti. Al riavvio/test runtime pensa l'orchestratore su porta separata.
- Backup prima di ogni edit. Niente commit git. Niente credenziali.
- Esegui: `node --test test/task-verification.test.js` e suite completa `npm test` (node --test test/*.test.js); riporta output reale (pass/fail), segnalando eventuali fallimenti pre-esistenti con confronto se possibile.
- Scrivi report con PROVE REALI in `.handoffs/FIX-LIA-MENTE-report.md`: file modificati, diff summary (righe), comandi eseguiti e output, cosa resta fuori scope. In italiano, niente emoji. Se bloccato, dichiaralo invece di inventare.
