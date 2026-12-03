# APP-DESKTOP-report — OBIETTIVO 5 (app LIA desktop nativa Electron)

**Data:** 2026-12-01  
**Progetto:** LIA (`~/Desktop/LIA`)  
**Autore:** amministratore LIA (Nemotron 120B + Karpathy)  
**Stato:** completato (minimo funzionante, non impacchettato)

---

## 1. Cosa esisteva già (prima del task)

Nel repo `~/Desktop/LIA` (il repo di lavoro `/Users/apple/.lia/workspaces/obiettivo-app-desktop` è vuoto, nessun commit):

| Elemento | Percorso | Stato |
|----------|----------|-------|
| Scheletro Electron | `electron/main.js` | Presente, valido (`node --check` OK) |
| Preload | `electron/preload.js` | Presente, valido (`node --check` OK) |
| package.json Electron | `electron/package.json` | Presente (`name: LIA`, `main: main.js`, script `start`/`dev`) |
| Backend Express | `backend/server.js` | Presente, serve la UI sulla porta 5000 (NON toccato) |
| Frontend | `frontend/` | Presente (`index.html`, `src/`, ecc.) |
| node_modules | `node_modules/` | Presente, ma **senza** `electron` |
| package.json root | `package.json` | `lia-backend`, senza `electron` in dipendenze |
| Icona | `electron/resources/LIA.png` | **Assente** |
| Electron installato | `node_modules/.bin/electron` | **Assente** (nessun network disponibile per `npm install`) |
| Build precedenti / dmg | — | Nessuna |

`electron/main.js` carica già `http://127.0.0.1:5000/` in una `BrowserWindow` nativa intitolata `LIA — Agent Orchestrator`, con `icon: .../electron/resources/LIA.png`, `contextIsolation: true`, `nodeIntegration: false`, e non spawn il backend di default (`LIA_SPAWN_BACKEND=1` richiesto esplicitamente), quindi rispetta il divieto di non toccare il server porta 5000.

---

## 2. Cosa ho creato

| File | Percorso | Descrizione |
|------|----------|-------------|
| Icona generata | `electron/resources/LIA.png` | PNG 256×256, 8-bit RGB, generato con Node.js built-in (`zlib`), zero dipendenze esterne. Sfondo gradiente blu, anello esterno, cerchio interno bianco, puntino centrale. Riferita già da `main.js:178`. |
| Script di avvio | `scripts/start-electron.sh` | Eseguibile (`chmod +x`). Esegue `node --check` su `main.js` e `preload.js`, imposta `LIA_ROOT`, `LIA_PORT=5000`, `LIA_SPAWN_BACKEND=0` (non tocca il server esistente), poi lancia `electron main.js` da `electron/`. |

**Verifica sintassi:**
```
node --check electron/main.js      -> OK
node --check electron/preload.js   -> OK
```

---

## 3. Come si lancia

1. Installare Electron (richiede network, non eseguito qui per assenza di rete):
   ```bash
   cd ~/Desktop/LIA/electron
   npm install --save-dev electron
   ```
2. Avviare l'app (il backend sulla 5000 deve essere già attivo; NON viene riavviato):
   ```bash
   cd ~/Desktop/LIA
   ./scripts/start-electron.sh
   ```
   oppure direttamente:
   ```bash
   cd ~/Desktop/LIA/electron
   LIA_SPAWN_BACKEND=0 electron main.js
   ```

L'app apre una finestra nativa "LIA" che carica `http://127.0.0.1:5000/`.

---

## 4. Cosa manca per il dmg (non impacchettato)

- **Electron non installato**: `npm install --save-dev electron` dentro `electron/` richiede network (non disponibile in questa sessione).
- **Nessun tool di impacchettamento**: `electron-builder` / `electron-packer` non presenti.
- **macOS**: per un dmg serve inoltre `icona .icns`, cod signing e notarization (Apple Developer ID).

**Comando esatto da lasciare per il dmg (da eseguire quando c'è network e gli strumenti):**
```bash
cd ~/Desktop/LIA/electron
npm install --save-dev electron
# poi, una volta aggiunto un packager (es. electron-builder):
npx electron-builder --mac --dmg
```
Attualmente nessun packager è installato e nessun comando dmg è stato eseguito.

---

## 5. Vincoli rispettati

- Server backend (`node backend/server.js`, porta 5000) **non riavviato, non ucciso, non fermato**. `LIA_SPAWN_BACKEND=0` di default nello script e in `main.js`.
- Nessun `kill/pkill/killall/launchctl/pm2 restart` usato.
- Cambiamento minimo (Karpathy): scheletro esistente completato con icona + script avvio, nessuna riscrittura.
