# Frontend LIA — Report fix 2026-11-29

Stato: VERIFIED (test reali eseguiti, vedi sezione Prove).

## Bug corretti

| # | Bug | Causa | Fix | File |
|---|-----|-------|-----|------|
| 1 | Layout schiacciato, chat 221px, pipeline 120px | `.system-banner` era un flex-child largo 779px | `.app` in CSS grid 280/1fr/320, banner su riga dedicata | `frontend/src/styles.css` |
| 2 | Pipeline vuota | `data-pipeline` mai impostato, colonna chiusa di default | `head.js` imposta `expanded` di default, toggle persistito in localStorage | `frontend/src/head.js`, `frontend/src/app.js` |
| 3 | Streaming bloccato su "opencode al lavoro..." | `done`/`error` sbloccavano solo se `taskId === pendingTaskId`; race con la risposta POST | `finishTask()` sblocca sempre salvo task diverso davvero pendente | `frontend/src/app.js` |
| 4 | Eventi persi o riprocessati dopo il taglio del buffer | indice locale invece di sequenza server | `seq` monotono per sessione in `broadcast`, client usa `lastEventSeq` e salta la storia al primo poll | `backend/server.js`, `frontend/src/app.js` |
| 5 | Cronologia vuota al primo caricamento e dopo riavvio | `renderHistory()` non chiamata all'avvio; eventi non persistiti | chiamata iniziale + ricostruzione task da `conv.messages` | `frontend/src/app.js`, `backend/server.js` |
| 6 | Conversazioni duplicate | dedupe su `label|count` | dedupe per titolo normalizzato, tiene la più recente | `frontend/src/app.js` |
| 7 | `ReferenceError: attached is not defined`, script morto | `let attached` dentro un blocco `if`, usata da `renderAttachedFiles()` fuori | dichiarata fuori dal blocco | `frontend/src/app.js` |
| 8 | Upload allegati falliva ("Unexpected file field") | frontend invia `files`, backend accettava solo `file` | backend accetta `files` (max 10) e `file` (retrocompatibile) | `backend/server.js` |
| 9 | Etichette tool in verticale | `.tool-name` senza `nowrap` | `white-space: nowrap` su `.tool-line .tool-name` | `frontend/src/styles.css` |
| 10 | Pulsante senza etichetta (icona griglia) | solo icona, nessun testo visibile | bottone con icona + label "Logo" | `frontend/index.html`, `frontend/src/styles.css` |
| 11 | Nome utente spezzato in verticale nel footer | footer troppo stretto con label tema | nome `nowrap` + ellissi, label tema nascosta sotto 1400px | `frontend/src/styles.css` |
| 12 | Lista file workspace inutile (directory e file senza estensione) | endpoint restituiva tutto | solo file con estensione ammessa, ordinati per mtime | `backend/server.js` |

## Prove

- UI Playwright 1400x900: banner 1400x45, sidebar 280, chat 800, pipeline 320; pipeline visibile; 63 conversazioni; zero errori console.
- Smoke task reale dalla UI ("Rispondi solo con: OK TEST UI"): pulsante invio sbloccato, bolla con risposta, zero errori.
- Allegati: upload `lia_attach_test.txt`, chip visibile, `window.lastAttachedFiles` popolato, rimozione OK.
- Selezione file esplicita: 5 chip con path assoluti, `window.lastSelectedFiles` popolato.
- App Electron `/Users/apple/Desktop/LIA.app`: layout 3 colonne, cronologia popolata, footer corretto.
- Instagram: 14 test unitari verdi (`tools/ig_keeper/tests/test_ig_web_saved.py`), sessione valida, 42 post in 2 pagine.

## Backup

- `frontend/src/styles.css.bak_frontendfix_20261129_013815`
- `frontend/src/app.js.bak_frontendfix_20261129_013815`
- `frontend/src/head.js.bak_frontendfix_20261129_013815`
- `backend/server.js.bak_seqfix_20261129_013815`

## Residui noti

- La UI non aggiorna la sidebar in tempo reale durante un task: serve reload o nuovo task.
- Il task smoke ha impiegato 155s per un task banale (routing Aider + fallback Nemotron): problema di orchestrazione, non di UI.
- Il banner "Divieto assoluto" resta visibile ma è dismissibile e non schiaccia più il layout.
