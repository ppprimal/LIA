# Report — TASK POPUP-CONFERMA-HANDOFF (priorita bassa)

Stato: **solo disegno, nessuna implementazione** (vedi sezione "Decisione soglia 30 righe").

## 1. Verifica stato attuale (come avviene oggi handoff + ingest)

### Handoff
- `SESSION_HANDOFF_DIR` = `path.join(os.homedir(), 'Documents', 'AI-Agent-Memory', 'sessions')` — `backend/server.js:371`
- `sessionHandoffMarkdown()` redige il markdown del sommario — `backend/server.js:1299-1347`
- `redactSecrets()` oscura segreti (sk-, ntn_, bearer, pat, chiavi private, api_key/password/secret) — `backend/server.js:1275-1287`
- `writeSessionHandoff({task, harness, summary, now, root})` scrive `<timestamp>-<slug>.md` e appende riga a `HISTORY.md` — `backend/server.js:1349-1359`
- `handoffOnSuccess(harnessUsed, summary)` chiama `writeSessionHandoff` (errori di scrittura solo `console.error`, non bloccano) — `backend/server.js:2740-2746`, definito dentro la closure di `/api/task`
- Chiamate a `handoffOnSuccess` a fine task riuscita (6 siti):
  - `backend/server.js:2894` (path principale `/api/task`)
  - `backend/server.js:2922` (fallback NVIDIA opencode->aider)
  - `backend/server.js:2948` (fallback opencode)
  - `backend/server.js:3044` (`/api/task/execute-decision`, amministratore)
  - `backend/server.js:3076` (execute-decision fallback NVIDIA)
  - `backend/server.js:3101` (execute-decision fallback opencode)
- Ogni sito fa poi `persistSession(sid)`, `emit('done', {...})`, `scheduleIngest(...)`
- Esportazioni modulo: `backend/server.js:3509` esporta `writeSessionHandoff`, `SESSION_HANDOFF_DIR`, ecc.

### Ingest (Chroma + SQLite)
- `scheduleIngest(reason)` in `backend/auto_ingest.js:61-72`: debounce 5 minuti (`LIA_AUTO_INGEST_DEBOUNCE_MS`, default 300000ms), esegue `runIngest`
- `runIngest` lancia gli script Python di `INGEST_SCRIPTS` — `backend/auto_ingest.js:14-20`:
  - `tools/session_loop.py` (sessions)
  - `database_vault/ingest_grafo.py` (grafo)
  - `database_vault/ingest_graphify.py` (graphify)
  - `database_vault/ingest_handoffs.py` (handoffs → Chroma/SQLite)
  - `database_vault/ingest_skill_repo.py` (skill_repo)
- Chiamate a `scheduleIngest` dopo `emit('done')`: `backend/server.js:2897, 2925, 2951, 3047, 3079, 3104`
- Hook già testato staticamente: `test/auto-ingest.test.js:79-89` (presenza `scheduleIngest('task:' + taskId)` e `task-fallback` dopo `emit('done')`)

### Evento di conferma esistente
- **Non esiste.** Nessun riferimento a `LIA_REQUIRE_CONFIRM`, `conferma_richiesta`, `conferma_scaduta`, `pendingConfirm` o simile in `backend/`, `frontend/`, `electron/`, `test/`.
- Flag `LIA_REQUIRE_CONFIRM`: **non definito da nessuna parte** nel repo.

### Frontend attuale su evento `done`
- Desktop (`frontend/src/app.js:1180`): `finishBubble`, conteggio harness, gestione `summary`, `finishTask`. Componenti modal già disponibili: `liaModal`/`liaConfirm` in `frontend/src/ui-components.js:35-75`.
- Mobile (`frontend/mobile/app.js:136`): `addEvent('done', ...)` + `showFinal`. Nessun componente di conferma.
- Electron (`electron/main.js`): nessun IPC dialog/confirm.

### Test esistenti pertinenti
- `test/lia-core.test.js:690-720` (`describe('writeSessionHandoff')`)
- `test/auto-ingest.test.js:79-89` (hook `scheduleIngest` sui due path di completamento)

---

## 2. Disegno preciso (non implementato)

### Principio
Default sicuro: **nessuna ingest senza conferma esplicita**. Con `LIA_REQUIRE_CONFIRM=1`, a fine task riuscita LIA non scrive handoff e non avvia l'ingest Chroma/SQLite finché l'utente non conferma "Sì". Con "No", timeout o silenzio: niente ingest (memoriale non inquinato da falsi successi). Con `LIA_REQUIRE_CONFIRM` assente/diverso da `1`: comportamento invariato (handoff + ingest immediati, come oggi).

### Flag
- `LIA_REQUIRE_CONFIRM=1` attiva il passaggio di conferma. Default: non attivato (compatibile al 100%).
- `LIA_CONFIRM_TIMEOUT_MS` timeout attesa conferma, default 300000 ms (5 min).

### Lato server (`backend/server.js`)
1. Aggiunta in cima al modulo (o vicino agli altri flag):
   ```js
   const REQUIRE_CONFIRM = process.env.LIA_REQUIRE_CONFIRM === '1';
   const CONFIRM_TIMEOUT_MS = Number(process.env.LIA_CONFIRM_TIMEOUT_MS || 300000);
   const pendingConfirm = new Map(); // taskId -> { sid, harness, summary, full, timer, resolved }
   ```
2. Nuova funzione `richiediConferma(sid, taskId, harness, summary, full)`:
   - inserisce entry in `pendingConfirm` con `setTimeout` (default sicuro: alla scadenza, cancella l'entry, emette `conferma_scaduta` `{taskId}`, **nessun handoff, nessun ingest**)
   - emette evento `conferma_richiesta` `{ taskId, summary, harness, timeoutMs }` sulla sessione
3. Nuova funzione `completaConferma(taskId, ok)`:
   - se `ok === true`: `handoffOnSuccess(harness, summary)`, `persistSession(sid)`, `emit('done', {taskId, text: full, harness, confirmato: true})`, `scheduleIngest('task:' + taskId)`
   - se `ok === false`: emette `conferma_rifiutata` `{taskId}`, niente handoff/ingest
   - in entrambi i casi rimuove l'entry da `pendingConfirm` e cancella il timer
4. Nuovo endpoint `POST /api/task/confirm` body `{ sessionId, taskId, conferma: boolean }`:
   - recupera `pendingConfirm[taskId]`, 404 se assente/scaduto
   - chiama `completaConferma(taskId, conferma === true)`
   - risponde `{ ok: true, conferma: boolean }`
5. Sostituzione della coda identica (6 siti, linee 2894-2897, 2922-2925, 2948-2951, 3044-3047, 3076-3079, 3101-3104):
   ```js
   if (REQUIRE_CONFIRM) { richiediConferma(sid, taskId, finalHarness, summary, full); clearInterval(hb); return; }
   handoffOnSuccess(finalHarness, summary);
   persistSession(sid);
   emit('done', {...});
   try { scheduleIngest(...) } catch {}
   ```
   (nei path con `clearInterval(hb); return;` già presenti, inserire prima di essi; nei path senza, aggiungere `clearInterval(hb)` se necessario)

### Eventi server nuovi
- `conferma_richiesta` — popup da mostrare all'utente
- `conferma_rifiutata` — utente ha scelto No
- `conferma_scaduta` — timeout raggiunto, default sicuro (no ingest)
- `done` con `confirmato: true` solo dopo conferma Sì (oggi `done` è sempre emesso)

### Lato stato
- `conv.runningTaskId` resta valorizzato finché la conferma non si chiude (il buffer eventi non considera la task terminata).
- Stato sessione "in attesa di conferma" gestito da `pendingConfirm` in memoria; persiste solo per la durata dell'attesa.

### UI Desktop (`frontend/src/app.js`)
- Nel gestore eventi WebSocket/SSE, nuovo ramo `eventName === 'conferma_richiesta'`:
  ```js
  window.liaConfirm(
    'LIA ha eseguito correttamente la task?',
    d.summary?.risultato || d.text?.slice(0, 200) || '',
    () => fetch('/api/task/confirm', { method: 'POST', body: JSON.stringify({ sessionId: sid, taskId: d.taskId, conferma: true }), headers: {'Content-Type':'application/json'} }),
    () => fetch('/api/task/confirm', { method: 'POST', body: JSON.stringify({ sessionId: sid, taskId: d.taskId, conferma: false }), headers: {'Content-Type':'application/json'} })
  );
  ```
- Riutilizza `liaConfirm` già presente (`frontend/src/ui-components.js:70`), nessun emoji, testo italiano.

### UI Mobile (`frontend/mobile/app.js`)
- Nel gestore `fetchEvents`, ramo `e.event === 'conferma_richiesta'`:
  ```js
  if (window.confirm('LIA ha eseguito correttamente la task?')) { fetch POST /api/task/confirm conferma=true }
  else { fetch POST /api/task/confirm conferma=false }
  ```
- Stesso endpoint, stessa logica server.

### Electron (opzionale, fuori MVP)
- Popup nativo via `ipcMain`/`dialog.showMessageBox` da `electron/main.js`, collegato allo stesso endpoint HTTP. Non necessario per il cablaggio minimo.

### Sicurezza
- Il `summary` già passato attraverso `redactSecrets` in `sessionHandoffMarkdown`/`handoffOnSuccess`; il popup mostra al massimo `risultato` già sanificato, non stampa mai segreti in chiaro (vedi vincolo del task).

### Test da aggiungere (se si implementa)
- `test/lia-core.test.js`: `requireConferma` blocca `handoffOnSuccess`/`scheduleIngest` fino a `POST /api/task/confirm`; `conferma=false` → niente file handoff, niente ingest; timeout → `conferma_scaduta`, niente ingest; `LIA_REQUIRE_CONFIRM` assente → comportamento invariato (mock di `scheduleIngest`).
- `test/auto-ingest.test.js`: estendere il controllo statico per verificare che con flag attivo `scheduleIngest` sia chiamato solo dentro `completaConferma` (ok === true).

---

## 3. Decisione soglia "<30 righe lato server + evento"

Stima onesta del cablaggio necessario per un'implementazione completa e sicura:
- Server: flag + `pendingConfirm` + 2 funzioni helper + nuovo endpoint `POST /api/task/confirm` + modifica di 6 siti di chiamata + gestione timer/timeout ≈ **55-75 righe** tra aggiunte e modifiche a `backend/server.js`.
- Frontend desktop + mobile: ≈ **25-35 righe**.
- Test: ≈ **40-60 righe**.

**Supera la soglia delle 30 righe lato server + evento.** Per contratto del task, si consegna **solo il disegno** in questo report; nessuna modifica a `backend/server.js`, `frontend/`, `test/` è stata fatta. Il server sulla porta 5000 non è stato toccato/riavviato.

Per passare all'implementazione serve conferma esplicita (sovrascrittura della soglia) oppure una riduzione dello scope (es. solo server senza UI, o solo desktop senza mobile).

---

## 4. Artefatti e verifiche fatte
- `backend/server.js` letto: righe 371, 1275-1359, 1789-1820, 2740-2746, 2894-2898, 2922-2925, 2948-2951, 3044-3047, 3076-3079, 3101-3104, 3509.
- `backend/auto_ingest.js` letto per intero (148 righe).
- `frontend/src/app.js:1180`, `frontend/src/ui-components.js:35-75`, `frontend/mobile/app.js:136`, `frontend/mobile/index.html`, `electron/main.js` ispezionati.
- `test/lia-core.test.js:690-720`, `test/auto-ingest.test.js:79-89` ispezionati.
- Ricerca `LIA_REQUIRE_CONFIRM` / eventi di conferma nel repo: nessuna corrispondenza.
- Test di base eseguiti (`node --test test/lia-core.test.js test/auto-ingest.test.js`): 150 test, 147 pass, 3 fail **pre-esistenti** (non correlati a questo task: `serializeSession` round-trip, timeout constants, elenco script auto_ingest). Nessuna modifica apportata al codice.

Report scritto in: `/Users/apple/Desktop/LIA/.handoffs/POPUP-HANDOFF-report.md`
