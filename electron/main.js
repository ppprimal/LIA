'use strict'

const { app, BrowserWindow, ipcMain } = require('electron')
const path = require('path')
const { spawn } = require('child_process')
const fs = require('fs')
const net = require('net')

// Root del progetto LIA (cartella che contiene electron/, backend/, frontend/)
// Risolvibile dentro il bundle .app: override env LIA_ROOT, altrimenti se __dirname contiene .app usa /Users/apple/Desktop/LIA, altrimenti path relativo attuale
let LIA_ROOT
if (process.env.LIA_ROOT) {
  LIA_ROOT = process.env.LIA_ROOT
} else if (__dirname.includes('.app')) {
  LIA_ROOT = '/Users/apple/Desktop/LIA'
} else {
  LIA_ROOT = path.join(__dirname, '..')
}
const BACKEND_ENTRY = path.join(LIA_ROOT, 'backend', 'server.js')
const FRONTEND_SRC = path.join(LIA_ROOT, 'frontend', 'src')
const PORT = parseInt(process.env.LIA_PORT || '5000', 10)
const BACKEND_URL = `http://127.0.0.1:${PORT}/`

let serverProc = null
let mainWindow = null
let backendReady = false
let pendingURL = BACKEND_URL

// Auto-reload state
let focusReloadTimer = null
let fsWatcher = null
let fsReloadTimer = null
const FOCUS_DEBOUNCE_MS = 2000
const FS_DEBOUNCE_MS = 2500
const NO_AUTORELOAD = process.env.LIA_NO_AUTORELOAD === '1'

// ---------------------------------------------------------------------------
// Backend LIA (Express su :5000). Lo avviamo SOLO se LIA_SPAWN_BACKEND=1
// E la porta è libera. Usa node di sistema, mai Electron. UN solo tentativo,
// mai respawn in loop. Di default NESSUN spawn (backend gestito da LaunchAgent).
// ---------------------------------------------------------------------------
function isPortFree(port) {
  return new Promise((resolve) => {
    const tester = net.createConnection({ port, host: '127.0.0.1' })
    tester.once('connect', () => {
      tester.destroy()
      resolve(false)
    })
    tester.once('error', (err) => {
      if (err.code === 'ECONNREFUSED') {
        resolve(true)
      } else {
        resolve(false)
      }
    })
    tester.setTimeout(500, () => {
      tester.destroy()
      resolve(false)
    })
  })
}

async function startBackend() {
  if (serverProc) return
  if (process.env.LIA_SPAWN_BACKEND !== '1') {
    console.log('[LIA] Backend spawn disabilitato (LIA_SPAWN_BACKEND!=1), backend gestito da LaunchAgent')
    return
  }
  const free = await isPortFree(PORT)
  if (!free) {
    console.error(`[LIA] Porta ${PORT} occupata, backend NON avviato (evita respawn storm)`)
    return
  }
  const nodeBin = '/usr/local/bin/node'
  const useElectronAsNode = process.env.ELECTRON_RUN_AS_NODE === '1'
  const execPath = useElectronAsNode ? process.execPath : nodeBin
  const env = { ...process.env, PORT: String(PORT), NODE_ENV: 'production' }
  if (useElectronAsNode) env.ELECTRON_RUN_AS_NODE = '1'
  serverProc = spawn(execPath, [BACKEND_ENTRY], {
    cwd: LIA_ROOT,
    stdio: ['ignore', 'pipe', 'pipe'],
    env
  })

  let out = ''
  serverProc.stdout.on('data', (d) => {
    out += d.toString()
    if (!backendReady && /listening|Server running|port|5000/i.test(out)) {
      backendReady = true
      if (mainWindow) mainWindow.loadURL(BACKEND_URL)
    }
  })
  serverProc.stderr.on('data', (d) => {
    const s = d.toString()
    if (/Error|error|fail|fail/i.test(s)) console.error('[LIA backend]', s.trim().slice(0, 300))
  })
  serverProc.on('close', (code) => {
    serverProc = null
    backendReady = false
    if (code !== 0 && code !== null) {
      console.error('[LIA backend] uscito con codice', code)
    }
  })
  serverProc.on('error', (err) => {
    console.error('[LIA backend] spawn error:', err.message)
  })
}

function stopBackend() {
  if (serverProc) {
    try { serverProc.kill('SIGTERM') } catch {}
    serverProc = null
  }
}

function triggerFocusReload() {
  // Disattivato: ricaricare la pagina a ogni focus cancellava i messaggi
  // della chat in corso (reset apparentemente casuale dell'interfaccia).
  // La pagina si ricarica solo manualmente o con LIA_AUTORELOAD=1.
  return
}

function triggerFsReload() {
  if (!mainWindow || mainWindow.isDestroyed()) return
  if (fsReloadTimer) clearTimeout(fsReloadTimer)
  fsReloadTimer = setTimeout(() => {
    if (mainWindow && !mainWindow.isDestroyed()) {
      console.log('[LIA] FS watcher reload: webContents.reloadIgnoringCache()')
      mainWindow.webContents.reloadIgnoringCache()
    }
  }, FS_DEBOUNCE_MS)
}

function setupFsWatcher() {
  // Auto-reload solo su richiesta esplicita: il loop di design riscrive i file
  // del frontend in continuazione e ricaricare a ogni modifica interrompeva
  // le chat in corso. Attivazione: LIA_AUTORELOAD=1 (e non LIA_NO_AUTORELOAD=1).
  if (NO_AUTORELOAD || process.env.LIA_AUTORELOAD !== '1') {
    console.log('[LIA] Auto-reload disattivato (impostare LIA_AUTORELOAD=1 per attivarlo)')
    return
  }
  if (!fs.existsSync(FRONTEND_SRC)) {
    console.warn('[LIA] Frontend src non trovato:', FRONTEND_SRC)
    return
  }
  try {
    fsWatcher = fs.watch(FRONTEND_SRC, { recursive: true }, (eventType, filename) => {
      if (filename && /\.(js|jsx|ts|tsx|css|html|json)$/i.test(filename)) {
        console.log('[LIA] FS change:', filename, eventType)
        triggerFsReload()
      }
    })
    console.log('[LIA] FS watcher attivo su', FRONTEND_SRC)
  } catch (err) {
    console.error('[LIA] FS watcher error:', err.message)
  }
}

function teardownFsWatcher() {
  if (fsWatcher) {
    try { fsWatcher.close() } catch {}
    fsWatcher = null
  }
  if (fsReloadTimer) {
    clearTimeout(fsReloadTimer)
    fsReloadTimer = null
  }
}

function createWindow() {
  mainWindow = new BrowserWindow({
    width: 1300,
    height: 880,
    minWidth: 960,
    minHeight: 640,
    title: 'LIA — Agent Orchestrator',
    show: false,
    icon: path.join(LIA_ROOT, 'electron', 'resources', 'LIA.png'),
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false
    }
  })

  mainWindow.once('ready-to-show', () => {
    if (!mainWindow.isDestroyed()) mainWindow.show()
  })

  // Focus/activate reload (debounced 2s)
  mainWindow.on('focus', triggerFocusReload)
  app.on('browser-window-focus', triggerFocusReload)

  // LIA_ELECTRON_SHOT support (from installed version)
  const shot = process.env.LIA_ELECTRON_SHOT
  if (shot) {
    console.log('LIA_ELECTRON_SHOT_ARMED')
    mainWindow.once('ready-to-show', () => mainWindow.show())
    setTimeout(async () => {
      console.log('LIA_ELECTRON_SHOT_TRY')
      try {
        const img = await mainWindow.capturePage()
        fs.writeFileSync('/tmp/electron_lia.png', img.toPNG())
        console.log('LIA_ELECTRON_SHOT_SAVED /tmp/electron_lia.png')
      } catch (err) {
        console.log(`LIA_ELECTRON_SHOT_FAIL ${err.message}`)
      }
    }, 3000)
  }

  // Se il backend e' gia pronto carico subito, altrimenti provo appena e' up
  // Se non spawniamo il backend (LIA_SPAWN_BACKEND!=1), carichiamo comunque l'URL
  // dopo un breve timeout per dare tempo al backend esterno di essere pronto.
  if (backendReady) {
    mainWindow.loadURL(BACKEND_URL)
  } else {
    const tryLoad = () => {
      if (mainWindow.isDestroyed()) return
      if (backendReady) {
        mainWindow.loadURL(BACKEND_URL)
        return
      }
      // Se non stiamo spawnando il backend, carichiamo comunque dopo 5 tentativi (~2s)
      // per supportare backend gestito esternamente (LaunchAgent)
      if (process.env.LIA_SPAWN_BACKEND !== '1' && tryLoad.attempts >= 5) {
        mainWindow.loadURL(BACKEND_URL)
        return
      }
      tryLoad.attempts = (tryLoad.attempts || 0) + 1
      setTimeout(tryLoad, 400)
    }
    setTimeout(tryLoad, 400)
  }

  mainWindow.on('closed', () => {
    mainWindow = null
  })
}

app.whenReady().then(() => {
  startBackend()
  createWindow()
  setupFsWatcher()

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow()
  })
})

app.on('window-all-closed', () => {
  teardownFsWatcher()
  if (process.platform !== 'darwin') {
    stopBackend()
    app.quit()
  }
})

app.on('before-quit', () => {
  teardownFsWatcher()
  stopBackend()
})

// Espone al renderer info utili (es. che gira in Electron)
ipcMain.handle('lia:get-info', () => ({
  name: 'LIA',
  version: app.getVersion(),
  platform: process.platform,
  backendUrl: BACKEND_URL
}))