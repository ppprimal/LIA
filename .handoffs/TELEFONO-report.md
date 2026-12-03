# TELEFONO — Report PWA dedicata (via PWA, porta 5001)

**Data:** 2026-12-02  
**Worker:** Zen (Nemotron 120B + Karpathy)  
**File prodotto:** `.handoffs/TELEFONO-report.md` (unico file scritto)

---

## 1. Stato PWA

La PWA mobile esiste già in `frontend/mobile/` (manifest, icone, `sw.js`, `index.html`, `app.css`, `app.js`).  
Il mini-server `frontend/mobile/server.js` (Express) serve i statici su `/mobile/` e proxy:
- `POST /mobile/api/task` → `http://127.0.0.1:5000/api/task`
- `GET /mobile/api/events` → `http://127.0.0.1:5000/api/events?sessionId=...&since=...`

**Verifica:** `GET http://127.0.0.1:5001/mobile/` → **HTTP 200** (serve `index.html` della PWA).

**Nota sul ciclo di vita:** il mini-server era **già attivo** sulla porta 5001 all'avvio di questa sessione (non l'ho avviato io). Per non interrompere un servizio pre-esistente **non l'ho fermato**. Il backend sulla porta 5000 (`node backend/server.js`) **non è mai stato riavviato, né toccato** (nessuna modifica a `backend/server.js` né ad altri file di codice). Nessun `git` eseguito.

## 2. Screenshot

- **File:** `.handoffs/telefono-pwa.png`
- **Modalità:** Chrome headless, `--window-size=390x844` (iPhone-like), URL `http://127.0.0.1:5001/mobile/`
- **Esito:** PNG valido, **390 × 844 px** (confermato con `file`).

**Difetti evidenti a 390px:** nessuno rilevato (layout a colonna singola, `.app` `max-width: 520px / width: 100%`, header 56px flex, toolbar input `flex: 1`, eventi scrollabile).  
**Correzioni CSS/HTML:** nessuna applicata (nessun difetto evidente → nessuna modifica a `frontend/mobile/app.css` né `index.html`, coerente con "cambiamento minimo").

## 3. Prova task banale via proxy

Invio una sola task tramite il proxy del mini-server:

```
POST http://127.0.0.1:5001/mobile/api/task
Content-Type: application/json
{ "task": "PWA_OK", "sessionId": "test-pwa-001" }
```

**Risposta:** HTTP 200, `{"success":true,"taskId":"task_1796178588887_z9743o","sessionId":"test-pwa-001","recommendedHarness":"opencode",...}` — il proxy 5001→5000 funziona.

**Verifica eventi:**
```
GET http://127.0.0.1:5001/mobile/api/events?sessionId=test-pwa-001&since=0
```
→ HTTP 200, eventi restituiti, tra cui:
- `event: user, data: { taskId: "task_1796178588887_z9743o", text: "PWA_OK" }` ✓ (la task `PWA_OK` risulta nella coda eventi)
- `event: status` (elaborazione in corso)
- `event: warning` (graphify update timeout — preesistente, non legato a questa prova)

**Esito prova:** SUPERATA — invio task via proxy e risposta negli eventi confermati.

## 4. URL per il telefono

- **Stessa rete LAN (Wi-Fi di casa):** `http://192.168.1.112:5001/mobile/`  
  (IP LAN del Mac: `192.168.1.112`, interfaccia `en1`)
- **Fuori casa (Tailscale):** `http://100.119.3.18:5001/mobile/`  
  (`100.119.3.18` è l'IP Tailscale del PC, range `100.x.x.x` come indicato nel README).  
  Nella PWA impostare "Indirizzo PC (base URL)" su `http://100.119.3.18:5001`.  
  Motivo Tailscale: mesh privata WireGuard, niente porte aperte su internet, traffico cifrato end-to-end, nessuna esposizione della porta 5000.

## 5. Comando esatto di avvio (mini-server temporaneo)

```bash
node /Users/apple/Desktop/LIA/frontend/mobile/server.js
```

- Porta default `5001` (override `PORT`).
- Bind default `0.0.0.0` (override `HOST`) — necessario affinché telefono LAN / Tailscale raggiunga il PC.
- Upstream default `127.0.0.1:5000` (override `LIA_UPSTREAM_HOST` / `LIA_UPSTREAM_PORT`).
- Verifica: `curl -s -o /dev/null -w "%{http_code}" http://127.0.0.1:5001/mobile/` → `200`.

## 6. Passo finale proposto (NON implementato)

Per uso permanente il mini-server dovrebbe essere gestito da un **LaunchAgent** (`com.apple.lia-mobile`, avvio all'accesso, riavvio su crash, log in `~/Library/Logs`).  
**Non l'ho creato:** proposto come passo finale da eseguire separatamente, come da vincolo del task.

---

**Vincoli rispettati:** backend porta 5000 mai riavviato/ucciso; nessun file di codice modificato; nessun `git`; un solo file scritto (questo report + lo screenshot già previsto).
