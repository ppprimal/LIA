# Brief LIA — Loop A metodo 3: tre difetti del ciclo 13007 (diagnosi watcher, verificata)

## Difetti (prove del watcher, non reinvestigare)
1. **Test appesi 35 min**: `run_frontend_tests` lancia `npm test` = TUTTA la suite `node --test test/*.test.js` (inclusi test di rete/harness lenti); un test è rimasto appeso e npm è morto bloccato su I/O FUSE (cache npm su OMEGA). Il ciclo 13007 si è piantato lì; il watcher ha ucciso i figli e fermato il loop.
2. **Typecheck inesistente**: il loop chiama `npm run typecheck`, ma in `package.json` quello script non esiste → fallimento fasullo a ogni ciclo.
3. **Recording timeout 42s**: `record_screen` scrive il video direttamente su OMEGA (FUSE lento) → timeout; registrazione fallita (il ciclo è proseguito, ma senza frame per la review).

## Correzioni richieste (solo `tools/frontend_loop_v5.py`, report incrementale `.handoffs/LOOP-A-metodo3-report.md`)
1. `run_frontend_tests`: esegui SOLO i test frontend esistenti (`node --test test/frontend-loop-gate.test.js test/frontend-bubbles.test.js`, scopri i file `test/frontend*.test.js` presenti) con `subprocess` timeout 180s e kill del process group allo scadere; MAI `npm test` completo nel gate. Esito booleano loggato con conteggi pass/fail.
2. Typecheck: se lo script npm `typecheck` non esiste in `package.json`, SALTA il passo con log `typecheck: skipped (script assente)` invece di FAILED. Non aggiungere script finti a package.json.
3. `record_screen`: registra in directory LOCALE temporanea (`/tmp/lia_recordings/`) e solo a registrazione chiusa copia il .webm in `LOG/screenshot/`; timeout complessivo ≥90s; se la copia su OMEGA fallisce, tieni il percorso locale e loggalo (frame comunque estraibili). Mai crash del ciclo.
4. Test tuoi: `python3 -m py_compile tools/frontend_loop_v5.py`; esegui la funzione test aggiornata una volta (via piccolo runner o `--dry-run` limitato) e riporta durata+esito; verifica che la registrazione produca un .webm >0 in locale o su OMEGA in UNA prova (frontend su 127.0.0.1:5000 già attivo).

## Stato del frontend (non toccare)
La modifica del ciclo 13007 è già stata ROLLBACKATA dal watcher (pixel 0,077% < minimo 0,5%; `styles.css` ripristinato da `backup_cycle_13007`, verdetto registrato). Non riapplicarla. Non riavviare il server LIA né il loop (riavvia il watcher). Perimetro Loop A soltanto.
