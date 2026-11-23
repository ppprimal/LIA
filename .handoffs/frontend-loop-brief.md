# Loop frontend LIA: miglioramento estetico verificato a ogni ciclo

## Stato noto (verificato)
- Esistono `tools/frontend_loop_v5.py` (59K, 20/11), `tools/frontend_loop_v6.py` (8.5K, 22/11), `tools/autoimplement_loop.py` (22/11), gate `tools/frontend_loop_gate.py`; backup in `frontend/backup_cycle_*` fino al ciclo 557; nessun loop attivo ora. Repo gia usate in `/Volumes/OMEGA_rw/LIA_NOTTE_2026-11-18/LOG/repos_used.txt` (ultime: roninoss/rn-primitives, themesberg/flowbite, radix-ui/primitives).
- Problema storico: cicli che non cambiavano nulla o micro-ritocchi invisibili; l'utente giudica il frontend "fa pena" e vuole miglioramento estetico REALE e crescente.

## Task
1. Scegli UN solo loop (valuta v6 vs v5+gate; l'altro resta spento) e rendilo l'unico entrypoint, con file di STOP: creare `/Volumes/OMEGA_rw/LIA_NOTTE_2026-11-18/STOP_FRONTEND_LOOP` deve fermarlo entro un ciclo.
2. Ogni ciclo DEVE: (a) cercare su GitHub una repo frontend/design/CSS/animazione MAI usata (gate meccanico su repos_used.txt + repos_attempted.txt; tentata = esclusa); (b) backup `frontend/` prima; (c) applicare UNA modifica sostanziale e visibile ispirata alla repo (niente micro-ritocchi invisibili: deve cambiare layout/colori/tipografia/componenti in modo percepibile nello screenshot); (d) screenshot prima/dopo su OMEGA `LOG/screenshot/`; (e) review visiva con modello VL: punteggio estetico 0-10 prima e dopo + giudizio anti-slop (niente gradienti viola/blu, glassmorphism, hover:scale generico, emoji-icone); (f) TENERE la modifica SOLO se punteggio dopo > prima, altrimenti ripristinare il backup e loggare il rollback; (g) log JSON per ciclo in `LOG/cycle_N.json` con repo, diff righe, punteggi, esito.
3. Avvia il loop in background (processo detached, log in `LOG/frontend_loop_v6.log` o equivalente) e dimostra i primi 3 cicli reali nel report.

## Output
`.handoffs/frontend-loop-report.md`: loop scelto e perche, PID, esiti cicli 1-3 (repo, punteggi prima/dopo, tenuto/rollback), path screenshot. Divieti: non riavviare il server LIA; modifiche SOLO in `frontend/`; librerie/repo scaricate solo su OMEGA.
