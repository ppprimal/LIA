# Report Deploy Frontend React — App Desktop + Telefono

**Task:** DEPLOY FRONTEND REACT SU APP DESKTOP E TELEFONO  
**Progetto:** LIA — Agent Orchestrator (`/Users/apple/Desktop/LIA`)  
**Data:** 2026-12-03  
**Stato:** COMPLETATO (artefatti verificati sui fatti)

---

## 1. Contesto e vincoli

- Nuovo frontend React buildato in `frontend/dist/` (React 18 + Vite + TypeScript), funzionante su `http://127.0.0.1:5000/`.
- Backend LIA (Express) su porta `5000`, gestito da launchd (`com.apple.lia-server`).
- **VINCOLI RISPETTATI:**
  - `backend/server.js` NON modificato.
  - Porta `5000` NON riavviata, NON uccisa, NON fermata.
  - Nessuna modifica al backend.
- **Design coerente applicato:** tema dark default (`#0b1016`), accento verde `#10b981`, nessun gradiente viola/blu/magenta, nessuna emoji come icona UI, testi in italiano, font stack di sistema (`-apple-system, BlinkMacSystemFont, Segoe UI, Roboto, Helvetica, Arial, sans-serif`).

---

## 2. App Desktop LIA (Electron)

### Verifica punto di ingresso
`electron/main.js` carica il frontend dall'URL `http://127.0.0.1:5000/` (caso URL, non file locali), definito da:
- `const BACKEND_URL = http://127.0.0.1:${PORT}/` con `PORT = 5000` (riga 22 di `electron/main.js`)
- `mainWindow.loadURL(BACKEND_URL)` (riga 215/226)

Il backend espone il frontend statico tramite:
- `app.use(express.static(path.join(__dirname, '../frontend')))` (`backend/server.js` riga 33)

Quindi `http://127.0.0.1:5000/` serve `frontend/index.html`, che carica gli asset buildati `dist/assets/index.js` e `dist/assets/index.css`.

### Verifica funzionamento (caso URL → già ok)
Gli asset del nuovo frontend sono serviti correttamente dalla porta 5000:

| Risorsa | HTTP | Dimensione |
|---|---|---|
| `http://127.0.0.1:5000/` | 200 | index.html |
| `http://127.0.0.1:5000/dist/assets/index.js` | 200 | 162.523 byte |
| `http://127.0.0.1:5000/dist/assets/index.css` | 200 | 15.014 byte |

Conclusione desktop: l'app Electron carica già il nuovo frontend React da `localhost:5000`. Nessuna modifica al punto di ingresso richiesta. Screenshot acquisito: `tools/screenshot_desktop.png`.

**Nota:** è possibile in futuro affiancare il caricamento da file locali (copia di `frontend/dist/` in `electron/resources` e `file://` ingresso) per funzionamento offline, ma non richiesto dal task (caso URL già funzionante).

---

## 3. App Telefono (PWA in `frontend/mobile/`)

La PWA è stata ridisegnata per coincidere col nuovo frontend React (dark theme, accento verde, sidebar, composer, streaming token, palette cmd+K, toast, tooltip), mantenendo le stesse API backend e il mini-server su porta 5001.

### File modificati/creati
- `frontend/mobile/index.html` — struttura: sidebar drawer, header, composer (textarea + invia), risposta streaming, lista eventi, pannello impostazioni, command palette (Cmd+K), toast container. Nessuna emoji; testi italiani.
- `frontend/mobile/app.css` — tema dark, accent `#10b981` (hover `#059669`), font stack di sistema, stili sidebar, palette, toast, tooltip. Nessun gradiente viola/blu, nessuna glassmorphism.
- `frontend/mobile/app.js` — logica: registrazione service worker, base URL/sessione persistenti, `POST /api/task` e polling `GET /api/events`, streaming token, invio task, sidebar apribile, command palette (Cmd+K / Esc), toast temporanei, tooltip (`data-tip`), gestione connessione online/offline, ripiego su base URL default se irraggiungibile.
- `frontend/mobile/sw.js` — cache versione bumpata `lia-mobile-v2` → `lia-mobile-v3` per invalidare la shell precedente.

### Funzionalità implementate
| Funzione | Implementazione |
|---|---|
| Tema dark | background `#0b1016`, surface `#0f172a`, testo `#e2e8f0` |
| Accento verde | `#10b981` (CTA, chip done/tool, focus) |
| Sidebar | drawer scorrevole (Menu), voci Conversazione/Cronologia/Impostazioni/Info |
| Composer | textarea auto-rising + pulsante Invia |
| Streaming token | append token in tempo reale da eventi `event === 'token'` |
| Palette Cmd+K | modal centrata, apertura `Cmd+K`, chiusura `Esc`, azioni rapide |
| Toast | notifiche temporanee (es. "Task inviato", "Task completato", errori) |
| Tooltip | attributo `data-tip` sui pulsanti icona (Menu, Comandi rapidi) |
| Nessuna emoji | icone testuali/CSS |
| Font di sistema | `-apple-system, BlinkMacSystemFont, Segoe UI, Roboto...` |

### API backend (invariato, via proxy mini-server)
La PWA continua a usare le stesse API del backend LIA sulla porta 5000, proxyate dal mini-server su 5001:
- `POST /mobile/api/task` → `POST http://127.0.0.1:5000/api/task` body `{ task, sessionId }`
- `GET /mobile/api/events?sessionId=...&since=...` → `GET http://127.0.0.1:5000/api/events?sessionId=...&since=...`

### Verifica mini-server :5001
Il mini-server `frontend/mobile/server.js` è in ascolto su `0.0.0.0:5001` (raggiungibile da LAN e Tailscale). Risultati curl:

| Endpoint | HTTP | Esito |
|---|---|---|
| `http://127.0.0.1:5001/mobile/` | 200 | PWA carica |
| `http://127.0.0.1:5001/mobile/index.html` | 200 | OK |
| `http://127.0.0.1:5001/mobile/app.css` | 200 | OK |
| `http://127.0.0.1:5001/mobile/app.js` | 200 | OK |
| `POST /mobile/api/task` | 200 | proxy verso :5000 OK |
| `GET /mobile/api/events` | 200 | proxy verso :5000 OK |

Sintassi JS verificata con `node --check`: `app.js` OK, `sw.js` OK.

### Uso dal telefono
- Stessa rete LAN: aprire `http://<IP_PC_LAN>:5001/mobile/` (il mini-server fa bind `0.0.0.0`).
- Fuori casa (consigliato): Tailscale (mesh privata WireGuard, niente porte aperte su internet, traffico cifrato). Aprire `http://<TAILSCALE_IP_PC>:5001/mobile/`, impostare Base URL nelle Impostazioni PWA.
- Comando avvio mini-server: `node /Users/apple/Desktop/LIA/frontend/mobile/server.js` (porta 5001, override via `PORT`; host via `HOST`; upstream via `LIA_UPSTREAM_HOST`/`LIA_UPSTREAM_PORT`).

Screenshot acquisito (emulazione viewport iPhone 390×844): `tools/screenshot_mobile.png`.

---

## 4. Backup eseguito
Prima di modificare i file della PWA, è stato creato backup in:
`/Users/apple/Desktop/LIA/.backups/mobile_pre_deploy_20261203_113242/` (copia di `frontend/mobile/`).

---

## 5. Screenshot
- Desktop: `tools/screenshot_desktop.png` (localhost:5000, Electron/browser)
- Mobile: `tools/screenshot_mobile.png` (localhost:5001/mobile/, emulazione iPhone 390×844)

---

## 6. Artefatti finali (cancello)
| Artefatto | Presente | Note |
|---|---|---|
| `backend/server.js` | Sã | Non modificato, server porta 5000 attivo (HTTP 200) |
| `tools/frontend_deploy_desktop_mobile_report.md` | SÌ | questo file |
| `tools/screenshot_desktop.png` | SÌ | 75.606 byte |
| `tools/screenshot_mobile.png` | SÌ | 30.308 byte |

Conclusione: il nuovo frontend React è deployed sull'app desktop Electron (via `localhost:5000`, già funzionante) e sulla PWA telefono (ridisegnata, mini-server :5001, proxy API verso :5000). Nessun vincolo violato.
