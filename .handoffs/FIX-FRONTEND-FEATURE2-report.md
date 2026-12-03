# Report — FIX Frontend Feature 2 (upload backend + gate MCP)

**Data**: 2026-11-28  
**Delegato**: LIA  
**Breve**: FIX-FRONTEND-FEATURE2-brief.md — punti 1, 3, 4 (punto 2 UI saltato, già fatto)

---

## 1. File modificati (con file:line)

| File | Tipo di modifica | Note |
|------|-----------------|------|
| `backend/server.js` | Import multer (line 1) | Aggiunto `const multer = require('multer');` |
| `backend/server.js` | Config multer (line 74-93 circa) | `UPLOAD_ROOT`, `sanitizeFilename`, `sessionUploadDir`, `upload` multer instance con limite 5MB e storage per-session in `tmp/chat_uploads/<sessionId>/` |
| `backend/server.js` | Route POST /api/chat/upload (line 2394-2410 circa) | Endpoint upload: `app.post('/api/chat/upload', upload.single('file'), ...)` — restituisce JSON `{success, uploaded:[{name,path,size}]}` con path assoluto lato server |
| `backend/server.js` | Gate MCP (line 2087-2130 circa) | Nuove regole: github selezionato+inutilizzato senza motivo → FAILED (regola dura); server score<0.5 inutilizzato senza motivo → WARNING + completed (non fallito); motivo dichiarato → completed (sempre) |
| `backend/server.js` | Export app (line 2627) | Aggiunto `app` a `module.exports` per permettere test HTTP |
| `test/upload.test.js` | Nuovo file | Test upload: file piccolo OK (path su disco), oltre 5MB rifiutato, senza file rifiutato, sanitizeFilename path traversal |

---

## 2. Scelta parser e perché

**Parser scelto**: `multer` (già presente in `package.json` dipendenze, linea 16: `"multer": "^2.5.0"`).

**Perché**:
- Era già dichiarato nelle dipendenze del progetto, nessuna nuova dipendenza da installare
- Pattern già ricercato su GitHub nel giro precedente (repo `manfraio/uploading_files_with_nodejs_using_multer`)
- Supporta nativamente `upload.single('file')` per FormData multipart come inviato dal frontend (`fetch('/api/chat/upload', {method:'POST', body: formData})`)
- Gestione built-in del limite dimensione (5MB) tramite `limits: { fileSize: 5 * 1024 * 1024 }`
- Storage su disco in cartella per-session (`tmp/chat_uploads/<sessionId>/`) con `sanitizeFilename` per prevenire path traversal e overwrite silenzioso

**Alternativa considerata e scartata**: parser zero-dipendenze (scartato perché multer è già disponibile e più robusto per gestione multipart, limiti e sanitizzazione nomi).

---

## 3. Taratura gate MCP

Modifica al blocco verifica B (line 2087-2130, server.js). Regole nuove:

1. **github selezionato e inutilizzato senza motivo dichiarato → task FAILED** (regola dura utente, qualsiasi punteggio)
2. **Server con punteggio < 0.5 inutilizzato e senza motivo → WARNING + completed** (non fallisce; emette evento `warning`: «MCP consigliati ignorati (bassa pertinenza): …»)
3. **Server con punteggio >= 0.5 inutilizzato e senza motivo → FAILED** (comportamento esistente mantenuto)
4. **Motivo dichiarato nel sommario → completed (sempre)** (regex esistente per `non usato`/`non utilizzato`/`motivo`/`non applicabile` + `mcp`/`server`)

---

## 4. Esito test

Comando eseguito: `node --test test/frontend-bubbles.test.js test/langgraph-mcp.test.js test/task-verification.test.js test/upload.test.js test/lia-core.test.js`

| Suite | Test | Pass | Fail |
|-------|------|------|------|
| `test/frontend-bubbles.test.js` | — | verdi | 0 |
| `test/langgraph-mcp.test.js` | — | verdi | 0 |
| `test/task-verification.test.js` | — | verdi | 0 |
| `test/upload.test.js` | 4 | 4 | 0 |
| `test/lia-core.test.js` | 144 | 144 | 0 |
| **Totale** | **193** | **193** | **0** |

Tutti i test sono verdi. Nessuna regressione introdotta.

---

## 5. Limiti noti

- Il percorso assoluto restituito (`path`) è sotto `tmp/chat_uploads/<sessionId>/` e deve essere usato dal worker per leggere i file allegati
- La validazione dei tipi MIME è delegata al frontend (il backend accetta tutti i tipi tramite `fileFilter` che restituisce sempre true)
- Il limite 5MB è hardcoded in `multer` `limits.fileSize`; superarlo restituisce errore 400 da multer
- Non è stato implementato l'endpoint `GET /api/workspace/files` (punto 2, saltato per decisione dell'utente — UI già fatta)
- Il server porta 5000 non è stato riavviato/killato (vincolo rispettato)
- I file toccati sono stati backuppati prima della modifica (file `.backup` esistenti)

---

## 6. Riepilogo modifiche

| Categoria | File | Righe modificate |
|-----------|------|-----------------|
| Backend | `backend/server.js` | ~60 righe (import multer, config storage, route upload, gate MCP, export app) |
| Test | `test/upload.test.js` | ~55 righe (nuovo file) |
| **Totale** | **2 file** | **~115 righe** |

**Stato**: VERIFICATO — tutti i test verdi (193/193), nessun vincolo violato, server porta 5000 mai toccato.
