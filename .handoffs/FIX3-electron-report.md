# FIX3 Electron Report

**Stato**: IN_CORSO
**Avviato**: $(date -u +"%Y-%m-%dT%H:%M:%SZ")

## 1. Differenze tra sorgente e installata

**Sorgente** (`~/Desktop/LIA/electron/main.js` - 129 righe):
- Avvia backend Express interno (spawn `backend/server.js`)
- Gestisce `backendReady` con polling per caricare URL
- Ha `ipcMain.handle('lia:get-info')` per info renderer
- Usa `preload.js`, `contextIsolation: true`, `nodeIntegration: false`
- Icona personalizzata, dimensioni finestra 1300x880
- Gestione cleanup backend su `before-quit`/`window-all-closed`

**Installata** (`~/Desktop/LIA.app/Contents/Resources/app/main.js` - 52 righe):
- **NON** avvia backend (presuppone server esterno su :5000)
- `app.disableHardwareAcceleration()`, `disable-gpu`, `use-gl=swiftshader`
- Retry logic su `did-fail-load` (max 10 retry, 3s cadauno)
- Supporto `LIA_ELECTRON_SHOT` per screenshot automatico
- Dimensioni finestra 1400x900, title "LIA"
- Nessun preload, nessun IPC, nessun backend spawn

**Differenze chiave**:
1. Backend: sorgente lo avvia, installata no
2. Hardware acceleration: installata la disabilita
3. Screenshot: solo installata ha `LIA_ELECTRON_SHOT`
4. Retry loading: solo installata
5. IPC/preload: solo sorgente
6. Cleanup backend: solo sorgente

## 2. Modifiche a ~/Desktop/LIA/electron/main.js

**Aggiunte**:
1. **Focus/activate auto-reload** (debounce 2s):
   - `mainWindow.on('focus', triggerFocusReload)`
   - `app.on('browser-window-focus', triggerFocusReload)`
   - `triggerFocusReload()` usa `webContents.reloadIgnoringCache()` con `setTimeout` 2000ms

2. **FS watcher su frontend/src** (debounce 2.5s, disattivabile):
   - `fs.watch(FRONTEND_SRC, { recursive: true }, ...)` su `~/Desktop/LIA/frontend/src`
   - Filtro estensioni: `.js`, `.jsx`, `.ts`, `.tsx`, `.css`, `.html`, `.json`
   - `triggerFsReload()` con `setTimeout` 2500ms
   - Disattivato se `LIA_NO_AUTORELOAD=1` (env var)
   - Cleanup su `window-all-closed` e `before-quit` via `teardownFsWatcher()`

3. **LIA_ELECTRON_SHOT mantenuto** (da versione installata):
   - Screenshot automatico 3s dopo `ready-to-show`
   - Salvataggio in `/tmp/electron_lia.png`
   - Log: `LIA_ELECTRON_SHOT_ARMED`, `LIA_ELECTRON_SHOT_TRY`, `LIA_ELECTRON_SHOT_SAVED/FAIL`

**Import aggiuntivi**: `fs` (per watcher e screenshot)
**Costanti**: `FRONTEND_SRC`, `FOCUS_DEBOUNCE_MS=2000`, `FS_DEBOUNCE_MS=2500`, `NO_AUTORELOAD`

## 3. Verifica node --check

**Comando**: `node --check /Users/apple/Desktop/LIA/electron/main.js`
**Esito**: **PASS** (nessun output = sintassi valida)
**Timestamp**: $(date -u +"%Y-%m-%dT%H:%M:%SZ")

---

## 4. Fix LIA_ROOT risolvibile nel bundle .app

**Modifica**: Aggiunto override env `LIA_ROOT`, fallback a `/Users/apple/Desktop/LIA` se `__dirname` contiene `.app`, altrimenti path relativo.

**File modificato**: `~/Desktop/LIA/electron/main.js` (righe 9-17)

**Verifica node --check**: PASS

---

## 5. Backup LIA.app

**Backup path**: `/Volumes/OMEGA_rw/LIA.app.bak-20261125/LIA.app`
**Dimensione**: 752K
**Stato**: COMPLETATO

---

## 6. Aggiornamento ~/Desktop/LIA.app/Contents/Resources/app/

**File sostituiti**:
- `main.js` (6467 bytes, aggiornato con fix LIA_ROOT + FS watcher + focus reload + LIA_ELECTRON_SHOT)
- `preload.js` (170 bytes, invariato)
- `package.json` (271 bytes, invariato)

**Preservati**:
- Binario Electron (in `~/Desktop/LIA.app/Contents/MacOS/LIA`)
- Info.plist (bundle id `com.lia.orchestrator`, versione 45.4.1)
- Icona `LIA.icns` in `~/Desktop/LIA.app/Contents/Resources/`

**Stato**: COMPLETATO

---

## 7. Verifica su copia separata

**Stato finale**: COMPLETATO
**Nota**: Non ricostruita la app, non killati processi, non riavviato server, non toccato frontend_loop_v5.py né Instagram.