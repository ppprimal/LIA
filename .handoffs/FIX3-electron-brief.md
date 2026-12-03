# FIX 3 — App Electron LIA: allineata al frontend e con ricarica automatica

## Problema (verificato dal watcher)
- L'app installata `~/Desktop/LIA.app` contiene SOLO un `main.js` ridotto che carica `http://127.0.0.1:5000` una volta all'avvio: **nessuna ricarica**, quindi l'utente non vede MAI le modifiche del loop frontend finché non riapre l'app.
- La sorgente vera è `~/Desktop/LIA/electron/` (`main.js` più completo, avvia anche il backend; `preload.js`, `package.json`): l'app installata NON è allineata a questa sorgente.
- Il server serve già i file correnti (`frontend/` statico, CSS identico per hash, cache max-age=0): il collo di bottiglia è solo la finestra Electron.

## Task
1. Leggi `~/Desktop/LIA/electron/main.js` e l'app installata (`~/Desktop/LIA.app/Contents/Resources/app/main.js`): elenca le differenze nel report prima di toccare nulla.
2. Nella SORGENTE `~/Desktop/LIA/electron/main.js` aggiungi:
   - ricarica automatica `webContents.reloadIgnoringCache()` quando la finestra torna in primo piano (`activate`/focus) — debounce 2s;
   - menu/visualizza con Reload funzionante (scorciatoia Cmd+R) se manca;
   - watcher sui file serviti (`frontend/src/`) con ricarica debounced (2–3s) SOLO se la finestra è aperta: le modifiche approvate dal loop si vedono da sole. Deve essere disattivabile via env `LIA_NO_AUTORELOAD=1`.
   - mantieni il meccanismo screenshot `LIA_ELECTRON_SHOT` (o equivalente) per la verifica del watcher.
3. Ricostruisci/aggiorna `~/Desktop/LIA.app` DALLA SORGENTE con il metodo già usato in questo progetto (cercalo: runtime Electron in `/Volumes/OLLAMA_IMG/LIA-Electron-runtime`, bundle id `com.lia.orchestrator`, icona `LIA.icns` — preservali). Backup della vecchia app in OMEGA prima di sostituirla (`LIA.app.bak-<data>` su `/Volumes/OMEGA_rw/`), mai cancellazione secca.
4. Verifica: lancia la NUOVA app (senza killare l'istanza utente già aperta: usa la copia con screenshot), cattura `/tmp/electron_lia.png`, conferma nel report che (a) carica il frontend attuale, (b) toccando un file CSS di prova (modifica innocua e subito ripristinata, es. un commento in styles.css) la finestra si ricarica da sola / al focus. Riporta screenshot e esiti.
5. Report incrementale `.handoffs/FIX3-electron-report.md`: differenze trovate, modifiche in sorgente (righe), metodo di build usato, percorso backup, esito verifica (a)+(b).

## Vincoli
Non killare processi dell'utente (la sua LIA.app aperta resta dov'è; al massimo l'utente la riapre). Non riavviare il server backend LIA (porta 5000). Non toccare Loop A (frontend_loop_v5.py, styles.css a parte il tocco di prova ripristinato) né Loop B Instagram.
