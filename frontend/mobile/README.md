# LIA Mobile - PWA per comandare LIA dal telefono

Interfaccia mobile (web app / PWA) per comandare LIA tramite l'API del backend.

## Architettura

- Backend LIA: `node backend/server.js` (porta `5000`, bind `127.0.0.1`, gestito da launchd `com.apple.lia-server`). **NON MODIFICATO, NON RIATTIVATO** in questo flusso.
- Mini-server (PWA): `frontend/mobile/server.js` - serve i file statici della PWA su `/mobile/` e fa proxy di:
  - `POST /api/task` -> `http://127.0.0.1:5000/api/task` (body `{ task, sessionId }`)
  - `GET /api/events` -> `http://127.0.0.1:5000/api/events?sessionId=...&since=...`

## Avvio mini-server

    node /Users/apple/Desktop/LIA/frontend/mobile/server.js

- Porta default: `5001` (override via env `PORT`).
- Bind default: `0.0.0.0` (override via env `HOST`) - necessario cosi' che telefono LAN / Tailscale possa raggiungere il PC.
- Upstream default: `127.0.0.1:5000` (override via env `LIA_UPSTREAM_HOST` / `LIA_UPSTREAM_PORT`).

## Uso

- Da PC: aprire `http://127.0.0.1:5001/mobile/`.
- Da telefono (stessa rete LAN): aprire `http://<IP_PC_LAN>:5001/mobile/` (IP PC LAN, es. `192.168.x.x`).
- Da telefono (fuori casa): via **Tailscale** (rete mesh privata PC <-> telefono).

### Fuori casa - scelta implementata: Tailscale

- Installare Tailscale sia sul PC sia sul telefono, attivare la rete mesh.
- Il PC riceve un IP Tailscale (range `100.x.x.x`).
- Dal telefono aprire: `http://<TAILSCALE_IP_PC>:5001/mobile/`.
- Impostazioni PWA -> Base URL: `http://<TAILSCALE_IP_PC>:5001`.

Scelta motivata: Tailscale e la via piu sicura rispetto al tunnel cloud (Cloudflare/ngrok) perche
- mesh privata WireGuard, senza porte aperte su internet;
- traffico cifrato end-to-end;
- nessun segnale pubblico, nessun token da gestire;
- il mini-server espone la porta solo sulla rete privata.

Alternativa tunnel cloud accettabile solo con autenticazione (es. Cloudflare Access) e secret - non implementata per semplicita e sicurezza.

## Flusso task

1. Inserire task nel campo testo e premere `Invia`.
2. App esegue `POST /api/task` con `{ task, sessionId }` e riceve `taskId`.
3. App fa polling a `GET /api/events?sessionId=<id>&since=<lastSeq>`.
4. Visualizzazione eventi: `status`, `tool`, `token` (stream in coda di risposta), `done` (testo finale), `error`.

## Verifica

- `node --check` sui file JS di `frontend/mobile/`.
- `curl` per smoke test del mini-server e del proxy.
- Browser reale per caricamento della PWA.

## Sicurezza

- Nessun segreto / API key nel codice.
- Base URL configurabile dall'utente (impostazioni PWA).
- Server upstream locale; nessuna esposizione diretta della porta 5000 al mondo esterno.
