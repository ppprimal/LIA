# Brief LIA — Loop A tranche metodo 2 (completamento, difetti già diagnosticati dal watcher)

## Diagnosi verificata dal watcher (fidati, non reinvestigare)
1. `record_screen()` (riga ~848) e `extract_frames_from_video()` (~931) esistono in `tools/frontend_loop_v5.py` ma NON sono MAI chiamati: codice morto. Sintassi OK (`py_compile` passa), ffmpeg presente.
2. Fix etichette tool «bash/write»: MAI fatto — le regole `.tool-line/.tool-name/.tool-title` in `frontend/src/styles.css` sono identiche a HEAD. Causa: `.tool-name` senza `white-space:nowrap`/`flex-shrink:0` viene schiacciato in colonna stretta e va a capo lettera per lettera.
3. Gate ciclo 13005: pixel diff before/after = **7,066%** (misurato dal watcher; soglia keep >2%); test frontend attuali **16/16 verdi** (`node --test test/frontend-loop-gate.test.js test/frontend-bubbles.test.js`). Manca SOLO la review a rubric con modello diverso dal worker 13005 (`opencode/iceman-free`).

## Regola anti-perdita
Crea SUBITO `.handoffs/LOOP-A-metodo-report.md` con stato IN_CORSO e aggiornalo a ogni passo completato.

## Task (max ~8 minuti)
1. **Collega la registrazione**: nel flusso ciclo di `tools/frontend_loop_v5.py`, dopo lo screenshot after, chiama `record_screen(...)`, poi `extract_frames_from_video(...)`, e passa i percorsi dei frame alla review (estendi `review_against_design_rules` con parametro opzionale `frames` e includili nel prompt review: il reviewer deve giudicare anche animazioni/fluidità dai frame). Mantieni compatibilità se video/frame falliscono (log e prosegui, mai crash del ciclo).
2. **Fix etichette**: in `frontend/src/styles.css` aggiungi a `.tool-line .tool-name` le proprietà `white-space: nowrap; flex-shrink: 0;` e a `.tool-line` `min-width: 0;` (e se serve `.tool-title { flex: 1; min-width: 0; }`). Edit minimo, solo queste regole.
3. **Gate 13005**: esegui la review DESIGN_RULES (rubric del loop, modello reviewer diverso da iceman-free) su `LOG/screenshot/before_13005.png`/`after_13005.png` per la modifica input (`.input-box` bordo/padding/focus). Verdetto: KEEP se rubric ≥4/5 e nessun divieto violato (pixel 7,066% e test già verificati); altrimenti ROLLBACK del solo hunk 13005 in styles.css (bordo 2px→1px var(--border), padding/gap/focus-ring ai valori pre-13005 documentati nel worker log) e registra l'esito in `LOG/frontend_loop_daily_report.jsonl`.
4. **Verifiche finali**: `python3 -m py_compile tools/frontend_loop_v5.py`, test frontend node (devono restare 16/16 o più), screenshot di verifica etichette se possibile.
5. **Report finale** in `.handoffs/LOOP-A-metodo-report.md`: recording collegata (punti esatti del codice), fix etichette (regole modificate), verdetto 13005 (KEEP/ROLLBACK + punteggio reviewer + modello usato), esiti test. Conteggi reali, mai successo senza prove.

## Vincoli
Perimetro Loop A soltanto: non toccare Instagram/Chroma/SQLite (Loop B). Non riavviare il server LIA. Non avviare `frontend_loop_v5.py` (lo riavvia il watcher dopo verifica).
