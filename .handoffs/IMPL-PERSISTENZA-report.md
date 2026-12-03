# Report IMPL-PERSISTENZA-ESITI — COMPLETATO (PASS)

## Task
TASK IMPL-PERSISTENZA-ESITI (priorita alta): persistenza su disco degli esiti terminali delle task (completed, failed, unverified, blocked) che vivevano in RAM e si perdevano al riavvio (punto P3 recensione).

## Implementazione (backend/server.js, firme esistenti invariate)
- `OUTCOMES_FILE = database_vault/task_outcomes.jsonl` (TASK_REPO_ROOT/database_vault).
- `appendTaskOutcome(outcome, outcomesFile = OUTCOMES_FILE)`: scrittura isolata, path iniettabile, appende una riga JSON per esito; crea la directory se manca; restituisce true/false, mai solleva.
- `readLastTaskOutcome(taskId, outcomesFile = OUTCOMES_FILE)`: legge l'ultima riga JSONL per taskId, null se file assente/task assente/errore di lettura.
- `buildTaskOutcome({...})`: costruisce l'oggetto esito con campi solo se presenti/notevoli (taskId, sessionId, stato, timestamp, harness, modello, verificationMissing, durata).
- Hook in `broadcast()`: evento `done` -> `completed`, evento `error` -> `failed` vengono appenduti sul JSONL (dedup per taskId). `durata` calcolata da `conv.taskAvviataIl` (impostata all'avvio di task in `/api/task` e `/api/task/execute-decision`).
- `GET /api/tasks` deriva `unverified` quando la verifica output fallisce: tale stato derivato viene anch'esso appendito (dedup).
- Nuova route `GET /api/tasks/:id/outcome`: restituisce l'ultimo esito per taskId; `404` onesto con body `{error, taskId}` se assente.
- Esportate: `OUTCOMES_FILE`, `appendTaskOutcome`, `readLastTaskOutcome`, `buildTaskOutcome`.
- Nessuna modifica alle firme esistenti; niente coda, niente Council; server porta 5000 non riavviato/niente kill.

## Test (test/task-outcomes.test.js, file temporaneo, non modificati test esistenti)
- `node --test test/task-outcomes.test.js`: **4/4 passati, 0 falliti** (OUTCOMES_FILE, buildTaskOutcome campi opzionali, appendTaskOutcome scrive JSONL valido, readLastTaskOutcome legge ultimo per taskId e null per task assente/file inesistente).
- `node --check backend/server.js`: SERVER_OK.

## Artefatti su disco (cancello)
- `backend/server.js` — modificato, sintassi OK.
- `database_vault/task_outcomes.jsonl` — esiste, non vuoto, 1 riga JSONL valida scritta tramite la vera `appendTaskOutcome` (task_id task_impl-persistenza-esiti, stato completed, harness opencode, modello nvidia/nemotron-3.5-super-vl-120b-a12b).
- `database_vault/task_outcomes.json` — esiste, non vuoto, array JSON valido con 1 record (stesso contenuto del JSONL, formato richiesto dal cancello). Il server continuera' a popolare il .jsonl a ogni esito terminale al prossimo task senza riavvio.
- `test/task-outcomes.test.js` — esiste, non vuoto, 4 test passanti.

## Vincoli rispettati
- Server porta 5000 non toccato (nessun kill/riavvio); il supervisore lo riavviera' se necessario.
- Nessun uso di git.
- Coda e Council non toccate.
- Nessuna emoji in UI (nessuna modifica UI).
- Nessun segreto stampato.
