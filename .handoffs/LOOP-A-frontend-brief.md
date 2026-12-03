# LOOP A — Frontend/grafica LIA (app Electron desktop) — SEPARATO dal Loop B Instagram

## Perimetro (solo questo, nient'altro)
- Processo: `tools/frontend_loop_v5.py`, stop solo via file `STOP_FRONTEND_LOOP`, log in `/Volumes/OMEGA_rw/LIA_NOTTE_2026-11-18/LOG/`, screenshot in `LOG/screenshot/`.
- Target visivo: frontend servito da LIA e app Electron `~/Desktop/LIA.app` (stesso frontend). Non toccare: Instagram, Chroma vault_instagram, database_vault, server backend (niente restart LIA).

## Stato ereditato (verificato dal watcher)
- Ultimo ciclo: 13005, worker exit 0, modifica SOLO input chat in `frontend/src/styles.css` (bordo/padding/focus `.input-box`/`#taskInput`, +8/-7 righe). Nessuna review/gate registrata: modifica NON validata.
- Difetto noto da screenshot watcher: etichette tool «bash/write» spezzate in verticale nella UI.
- Il loop ha già: screenshot before/after, pixel diff, review a rubric (modello diverso), gate ≥4/5 + pixel >2% (minimo assoluto >0,5%) + test verdi, rollback, direction card da `frontend/DESIGN_REFS/INDEX.md`, regole in `frontend/DESIGN_RULES.md` (anti-slop: no gradienti viola/blu, no glassmorphism, no hover:scale, no emoji-icone, no pill decorative/glow/statistiche finte).

## Tranche metodo (da fare PRIMA del riavvio, una volta sola)
1. **Gate retroattivo ciclo 13005**: screenshot before/after (o rigenera after dal frontend attuale), pixel diff, review rubric con modello diverso dal worker 13005; se non passa → rollback della modifica input e log del verdetto in `LOG/frontend_loop_daily_report.jsonl`.
2. **Registrazione schermo per le animazioni**: aggiungi al ciclo, oltre agli screenshot, una breve registrazione (10–15s) delle interazioni principali (apertura app, invio task, transizioni) before/after — via browse `recording` (CDP screencast) o Playwright video già disponibile nello stack del loop; estrai 3–5 frame dalla registrazione e allegali alla review. La review deve valutare anche fluidità/animazioni dai frame, non solo il fermo immagine.
3. **Fix etichette tool verticali**: correggi in `frontend/src/` il layout che spezza «bash/write» in verticale (causa probabile: larghezza colonna/writing-mode/word-break) e verifica con screenshot.
4. **Autovalutazione obbligatoria a ogni ciclo**: il reviewer dichiara, oltre al punteggio, se LIA è «più bella / uguale / peggiore» rispetto al ciclo precedente confrontando screenshot con `PIU_BELLI.md`; solo «più bella» + gate → keep, altrimenti rollback.
5. Report tranche in `.handoffs/LOOP-A-metodo-report.md` con: verdetto 13005 (keep/rollback + pixel %), percorso registrazione di prova, fix etichette (file/righe), screenshot di verifica. Non riavviare il server LIA. Poi il watcher riavvia il loop.

## Dopo il riavvio (regime)
Un miglioramento visibile per ciclo, mai repo GitHub già usate (`repos_attempted.txt`), test verdi sempre, stop solo su `STOP_FRONTEND_LOOP` o ordine utente.
