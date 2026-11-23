# Brief per LIA — Loop frontend v5 (delegato dall'orchestratore, LIA esegue)

Contesto vincolante:
- LIA è il progetto vincente e funzionante. CORA è fallito: LIA eredita SOLO la visione/direttive da `/Users/apple/Desktop/Pietro/02_Documenti/CORA_VISIONE_DIRETTIVE.md` (1292 estrazioni, ~480 sessioni OpenCode CORA). Non riaprire CORA.
- Orchestratore = solo watcher. Esegui tu (LIA/harness), non chiedere all'orchestratore di eseguire.

Task: riavvia il loop frontend notturno in autonomia, finché esiste il file STOP o finché l'utente non dice stop.

Regole obbligatorie per ciclo (una cosa per volta, sequenziale):
1. Rimuovi/ignora il vecchio stop solo creando un nuovo ciclo con file di controllo `STOP_FRONTEND_LOOP` in `/Volumes/OMEGA_rw/LIA_NOTTE_2026-11-18/STOP_FRONTEND_LOOP`: se il file esiste e contiene `STOP`, fermati. Il loop deve controllare il file a ogni ciclo.
2. A ogni ciclo: ricerca GitHub REALE (tool github_search_repositories o agent-reach) e scegli UNA repo MAI usata: confronta con `/Volumes/OMEGA_rw/LIA_NOTTE_2026-11-18/LOG/repos_used.txt` (26 già usate). Gate: `tools/frontend_loop_gate.py --log <log_ciclo> --used <repos_used.txt> --register` deve passare (exit 0). Se fallisce, ciclo invalido: non applicare nulla.
3. Prima di modificare: screenshot dello stato attuale del frontend (http://127.0.0.1:5000) e salvalo in `/Volumes/OMEGA_rw/LIA_NOTTE_2026-11-18/LOG/screenshot/`. Dopo la modifica: nuovo screenshot + valutazione JSON con campi `estetica` 1-10, `performance` 1-10, `bug_visivi` (lista), `verdetto` (migliore|invariata|spazzatura), `esito_correzione` (migliorata|peggiorata|neutra|nessuna). Gate review del gate script deve passare. Se verdetto=spazzatura o esito=peggiorata: rollback completo del ciclo (ripristina file frontend da backup del ciclo).
4. Base fotografica "più belli": mantieni in `/Volumes/OMEGA_rw/LIA_NOTTE_2026-11-18/LOG/screenshot/PIU_BELLI.md` l'elenco dei siti/screenshot valutati migliori per composizione (feedback umano quando presente, altrimenti tua valutazione motivata). Parti da quella base, non da zero.
5. Anti-slop: vietati gradienti viola/blu, glassmorphism ovunque, hover:scale generico, emoji come icone.
6. Installazioni solo su disco esterno `/Volumes/OMEGA_rw/LIA_NOTTE_2026-11-18/LIBRERIE/`, ordinate per peso fisico crescente: prima le repo che pesano meno, poi quelle più pesanti. Registra peso in MB nel log del ciclo. Mai installare sul disco interno.
7. Ogni repo usata deve finire nel vault Chroma in autonomo: dopo il ciclo verifica che il trigger auto-ingest (`vault_skill_repo`) abbia girato; se il conteggio non cresce, lancia `database_vault/ingest_skill_repo.py` con la venv di LIA e registra il conteggio prima/dopo.
8. NON riavviare/uccidere mai il server LIA (LaunchAgent com.apple.lia-server, porta 5000). Mai segreti in chiaro.
9. Log per ciclo in `/Volumes/OMEGA_rw/LIA_NOTTE_2026-11-18/LOG/cycle_<n>.json` + riga in `decisions` se disponibile.

Consegna di questo task (entro il timeout harness): crea/avvia il loop come processo detached che sopravvive alla risposta (script in `tools/frontend_loop_v5.py` o .js, log di avvio), esegui il ciclo 1 completo e riporta: script creato, PID/processo loop, esito gate ciclo 1, repo nuova usata, screenshot prima/dopo, verdetto, conteggio vault_skill_repo prima/dopo.
