# FIX-PICKER report

Micro-fix completato su LIA (senza riavvio della porta 5000).

## (1) frontend/src/app.js — picker Selezione file
Il bottone "File" (id `browseFilesBtn`) ora chiama `GET /api/workspace/files` al posto di aprire il `<input type="file">` locale del browser. L'endpoint (già esistente in `backend/server.js`) restituisce i file REALI con path assoluti (`/Users/apple/Desktop/LIA/...`), che vengono mostrati nelle chip `selectedFiles` (massimo 5) con nome e path assoluto. I file selezionati restano tracciati in `window.lastSelectedFiles` per il POST del task.

## (2) backend/server.js — error handler multer su POST /api/chat/upload
Aggiunto middleware di gestione errori multer dopo la route upload:
- `LIMIT_FILE_SIZE` (file > 5MB) → JSON `{error: "File too large"}` con status **413**
- altri errori multer → JSON `{error: ...}` con status 400
- errore generico → passa al next handler

Prima rispondeva con pagina HTML e stack trace.

## Backup
- `backend/server.js.bak_fixpicker_<ts>`
- `frontend/src/app.js.bak_fixpicker_<ts>`

## Test
- `test/frontend-bubbles.test.js`: 12/12 pass (verdi).
- `node --check` su entrambi i file: OK.

## Artifact
- `/tmp/fix-picker-done.txt` → `OK`
