# Brief: Amministratore orchestratore attivo + canale Muse Code + app Electron LIA

Contesto verificato dall'orchestratore (23/11): server LIA vivo (pid 92830, harness_run=26); Stage 0 su questa task: N=3 (<8 → probabilità nulla), harness suggerito opencode; sessione simile: app Electron CORA esito PARZIALE con 2 errori tool (attenzione a completezza). Disco interno CRITICO: 188 MiB liberi — VIETATO installare pacchetti/binari sul disco interno.

## Tranche 1 — Amministratore = orchestratore attivo (backend/amministratore/)
Oggi l'Amministratore sceglie solo modello/harness/skill/repo/personalità. Estendilo:
1. Nuovo canale reasoning "muse-code": sonda `command -v muse` e `muse --version`; se presente, registralo tra i canali di decisione (accanto a endpoint Aider → zen-nemotron → fallback-db), con sonda salute come per i Zen e timeout 120s. Se assente, log esplicito e comportamento invariato (fail-closed).
2. Funzione di supervisione attiva: dopo ogni run worker (harness/runner), l'Amministratore valuta l'esito (exit code, test, diff) e può: (a) confermare, (b) richiedere correzione con brief di retry mirato, (c) cambiare harness/modello per il retry, (d) fermare dopo max 2 retry. Deve SEMPRE delegare l'esecuzione ai worker, mai eseguire task al posto loro. Registra ogni decisione in decisions.jsonl e nel DB amministratore.sqlite3 (nuova tabella supervisioni: task, esito, azione, motivo).
3. Test: estendi i test esistenti amministratore/langgraph con mock (ermetici, niente LLM reali): canale muse presente/assente, retry con cambio harness, stop dopo 2 retry.

## Tranche 2 — App Electron LIA (SOLO dopo report tranche 1)
1. Crea `LIA-Electron/` in /Volumes/OMEGA_rw/LIA_NOTTE_2026-11-18/LIA-Electron/ (node_modules e binari Electron su OMEGA, mai sul disco interno). App minimale: finestra che carica http://127.0.0.1:5000 (frontend servito da LIA: frontend/index.html + src/), titolo "LIA", ricarica automatica se il server non risponde.
2. Script di avvio documentato (README.md nella cartella): comando esatto per lanciarla.
3. Verifica: screenshot o log di avvio che provi che la finestra carica il frontend; se Electron non si installa su OMEGA, fermati e scrivi il blocco nel report (non forzare sul disco interno).

## Vincoli (sempre)
- MAI riavviare/killare il server LIA (LaunchAgent com.apple.lia-server): se serve un riavvio, scrivilo nel report e fermati.
- Report incrementale SUBITO in .handoffs/amministratore-orchestratore-report.md: aggiornalo a fine tranche 1 prima di iniziare la 2.
- Anti-slop frontend invariato; nessuna modifica a frontend/src in questa task.
- Test: node --test sui file toccati, riporta conteggi reali nel report.
