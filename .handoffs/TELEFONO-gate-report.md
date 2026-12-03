# TELEFONO-GATE — Report PWA (porta 5001)

**Data:** 2026-12-02  
**Obiettivo:** rendere la PWA telefono in `frontend/mobile` raggiungibile e provata, con artefatti reali.  
**Stato:** COMPLETATO — entrambi gli artefatti esistono e la prova proxy è documentata.

## Cosa è stato avviato
- Mini-server `frontend/mobile/server.js` (Express) avviato su porta **5001**, bind **0.0.0.0**, upstream `127.0.0.1:5000` (backend LIA).
- Comando: `node /Users/apple/Desktop/LIA/frontend/mobile/server.js` (processo in background, log in `/tmp/lia-mobile.log`).
- Backend porta 5000: **non toccato, non riavviato, non ucciso** (per vincolo assoluto). Risulta già attivo e raggiungibile.

## Verifica raggiungibilità pagina /mobile/
- `GET http://127.0.0.1:5001/mobile/` → **HTTP 200**, restituisce `index.html` della PWA.
- La PWA è servita da `express.static(path.join(__dirname))` sotto `/mobile/` con manifest, icone e service worker.

## Prova reale invio messaggio via proxy verso backend 5000
- Richiesta: `POST http://127.0.0.1:5001/mobile/api/task` con body `{"task":"telefono-gate prova invio messaggio via proxy","sessionId":"gate-test-001"}`.
- Risposta: **HTTP 200**, `{"success":true,"taskId":"task_1796217883700_u1q5dt","sessionId":"gate-test-001","recommendedHarness":"opencode",...}` — il proxy 5001→5000 funziona.
- Verifica eventi: `GET http://127.0.0.1:5001/mobile/api/events?sessionId=gate-test-001&since=0` → HTTP 200, eventi restituiti tra cui `event: user` (task ricevuta) e `event: status` (coda LIA).
- **Esito prova:** SUPERATA — invio via proxy e risposta negli eventi confermati.

## URL per il telefono
- **Stessa rete LAN (Wi-Fi):** `http://192.168.1.112:5001/mobile/` (IP LAN del Mac: `192.168.1.112`).
- **Fuori casa (Tailscale):** `http://100.119.3.18:5001/mobile/` (IP Tailscale del PC, mesh privata WireGuard, traffico cifrato, nessuna porta 5000 esposta su internet).
- Nella PWA impostare "Indirizzo PC (base URL)" su l'URL desiderato (consigliato Tailscale fuori casa).

## Stato servizio permanente (LaunchAgent)
- Nessun LaunchAgent dedicato al servizio mobile 5001 presente in `~/Library/LaunchAgents` (non esiste `com.apple.lia-mobile` né simili per la porta 5001).
- Esiste solo `com.lia.server.plist` (backend porta 5000).
- Il mini-server mobile è attualmente in esecuzione come processo in background temporaneo, **non come servizio permanente**. Nessun LaunchAgent inventato: lo stato reale è "assente".

## Artefatti prodotti (percorsi assoluti)
- `/Users/apple/Desktop/LIA/.handoffs/TELEFONO-gate-report.md` (questo file, > 100 byte).
- `/Users/apple/Desktop/LIA/telefono-gate-pwa.png` — screenshot reale della PWA, PNG valido 390×844, 15523 byte (>= 8 KB), acquisito con Chrome headless da `http://127.0.0.1:5001/mobile/`.

## MCP usati
- filesystem: lettura/scrittura file di report e screenshot, verifica esistenza artefatti (usato tramite tool di sistema del contesto).
- browser (browse_screenshot): tentato ma browser non connesso al momento (paired-offline); non usato. Screenshot acquisito invece con Chrome headless locale (`--headless=new --screenshot`).

## Vincoli rispettati
- Backend porta 5000 mai riavviato/ucciso/fermo; nessun `kill`/`pkill`/`launchctl` su di esso.
- Nessun file di codice modificato (nessun edit a `backend/server.js` né a `frontend/mobile/*`).
- Nessun `git` eseguito.
- Nessun segreto stampato.
