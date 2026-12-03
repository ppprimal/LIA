# Brief — COMPLETAMENTO fix frontend feature + taratura gate MCP

Data: 2026-11-28. Delegato: LIA. Segue `FIX-FRONTEND-FEATURE-brief.md` (frontend fatto, report presente).

## Lacune verificate dall'orchestratore (non ri-discutere)
1. Il frontend chiama `POST /api/chat/upload` ma nel backend NON esiste nessuna route (grep vuoto) e in `package.json` non c'è nessun parser multipart (multer/busboy/formidable assenti). Quindi l'upload reale oggi fallisce: la feature è monca. Il brief precedente vietava di RIAVVIARE il server, non di modificare il backend.
2. La «selezione file da modificare» usa il picker locale del browser: il worker riceve nomi senza path reali del workspace Mac, quindi non può modificare quei file. Serve selezione di file REALI lato server.
3. Il nuovo gate MCP ha bocciato il task frontend (`MCP consigliati non utilizzati: filesystem, agent-desktop, reddit, slack, figma`) perché `mcp_eval` seleziona anche server irrilevanti per un task di codice (reddit/slack/figma) e il gate li tratta tutti come obbligatori. Nel run reale `github` ERA stato usato (eventi `github_search_repositories`): la regola dura dell'utente riguarda gli strumenti consigliati PERTINENTI, in primis github.

## Da fare
### 1. Backend upload vero
- Implementa `POST /api/chat/upload`: controlla prima le dipendenze esistenti; se nessun parser multipart è disponibile, aggiungi `multer` (pattern già ricercato su GitHub nel giro precedente) oppure parser zero-dipendenze giustificato nel report.
- Storage: cartella upload per-sessione sotto il workspace LIA (es. `tmp/chat_uploads/<sessionId>/`), nomi file sanificati (no path traversal, no overwrite silenzioso), limite 5MB coerente col frontend, rifiuto tipi non ammessi dal frontend.
- Risposta JSON `{name, path, size}` (path ASSOLUTO lato server) — è ciò che il frontend già si aspetta; allinea frontend/backend se i campi non combaciano.
- Il `path` restituito deve essere quello incluso in `attachedFiles` e quindi leggibile dal worker.

### 2. Selezione file reali del workspace
- Nuovo endpoint di sola lettura, es. `GET /api/workspace/files?dir=<sottocartella>` confinato nella radice workspace LIA (default: root del progetto), con protezione anti-traversal (mai fuori radice, mai dotfile sensibili/.env).
- UI: il picker «Seleziona file da modificare» elenca i file REALI da questo endpoint (non il picker locale browser); le chip mostrano il path reale; `selectedFiles` contiene path assoluti veri che il worker può aprire/modificare.

### 3. Taratura gate MCP (server.js, blocco verifica B ~riga 2061)
- `mcp_eval` deve esporre anche il punteggio per server scelto (se non già disponibile nella struttura, recuperalo da `evaluateMcpForTask`).
- Regola nuova: task `failed` SOLO se resta inutilizzato senza motivo dichiarato un server scelto con punteggio >= 0.5, OPPURE `github` quando selezionato (regola dura utente, qualsiasi punteggio).
- Server scelti con punteggio < 0.5 inutilizzati e senza motivo: NON fallire; emetti evento di avvertenza (es. `warning`: «MCP consigliati ignorati (bassa pertinenza): …») e il task può essere `completed`.
- Mantieni l'accettazione del motivo dichiarato nel sommario (regex esistente) per tutti i casi.

### 4. Test
- Nuovi test: upload ok (file piccolo, risposta con path esistente su disco), upload oltre limite rifiutato, upload senza file rifiutato; gate: github inutilizzato senza motivo → failed; server <0.5 inutilizzato → completed con warning; motivo dichiarato → completed.
- Riesegui e dichiara: `node --test test/frontend-bubbles.test.js test/langgraph-mcp.test.js test/task-verification.test.js` + i test nuovi. Tutti verdi.

## Vincoli
- MAI riavviare/killare il server porta 5000 (il riavvio lo fa l'orchestratore a fine verifica). Backup dei file toccati.
- Anti-slop DESIGN_RULES come nel giro precedente. Solo modelli NVIDIA. Italiano, prove reali, niente emoji, nessun segreto.

## Report
`/Users/apple/Desktop/LIA/.handoffs/FIX-FRONTEND-FEATURE2-report.md`: file:linea per 1/2/3, scelta parser e perché, esito test con conteggi, limiti noti.
