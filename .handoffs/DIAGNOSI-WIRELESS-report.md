# DIAGNOSI-WIRELESS — report finale

**Stato:** CONCLUSO (verdetto probabilistico, non dichiarato risolto)  
**Task:** TASK DIAGNOSI-WIRELESS (priorita alta) — LIA sul telefono funziona via USB al Mac, in wireless segna "disconnesso".  
**Aggiornato:** 2026-12-02  
**Operatore:** LIA (server porta 5000 non toccato, nessun riavvio)

---

## 1. Dati certi del supervisore (già verificati)

| Dato | Valore |
|---|---|
| Mac porta 5000 | 200 |
| Mac porta 5001 | 200 |
| HTTPS https://imac-di-apple-2.tailedd3d2.ts.net/mobile/ | 200 |
| tailscale ping 100.64.244.106 (Xiaomi 15T) | DIRECT 192.168.1.137:55577, 145ms |
| tailscale status telefono | active; direct |
| Mac LAN IP | 192.168.1.112 |

## 2. Prove eseguite (tratto Mac→Serve)

```
curl https://imac-di-apple-2.tailedd3d2.ts.net/mobile/          -> HTTP 200, 0.016s, 2513 byte
curl https://imac-di-apple-2.tailedd3d2.ts.net/mobile/api/events -> HTTP 200, 0.014s, 56 byte
```

**Limite dichiarato:** queste prove valgono solo per il tratto Mac→Serve. Non provano nulla sul tratto telefono→Mac.

## 3. Analisi del codice mobile (prove a disco)

File `frontend/mobile/app.js`:
- riga 28: `baseUrl = localStorage.getItem('lia_mobile_base_url') || ''` — il Base URL usato in wireless è quello **salvato in localStorage**, non ricalcolato ogni volta.
- riga 35: se vuoto, default = `window.location.origin + '/mobile'` (quindi se la pagina e in HTTPS, default HTTPS).
- riga 117: `fetch(baseUrl + '/api/events?...')` con `credentials: 'same-origin'`.
- riga 174: `fetch(baseUrl + '/api/task', ...)` POST.
- righe 146-153: fallback all'origine DEFAULT solo se `baseUrl !== origineDefault` e la richiesta fallisce. Se `baseUrl` e' gia' uguale all'origine default ma non raggiungibile (es. HTTPS verso host non risolvibile), va in catch e chiama `setConn(false)` → "disconnesso".
- riga 156: errore "Impossibile contattare " + baseUrl.

File `frontend/mobile/sw.js`:
- righe 21-23: se `pathname` inizia con `/api/` o `/mobile/api/`, il service worker esegue `return;` (nessuna `respondWith`) → le chiamate API **non passano dalla cache**, vanno in rete diretta.

File `frontend/mobile/server.js`:
- mini-server Express porta 5001, proxy `GET/POST /mobile/api/*` → `127.0.0.1:5000` (UP_HOST di default localhost). Serve statico `/mobile`.

## 4. Ricerca eseguita (obblighi soddisfatti)

- **Code Mode (POST reale a http://127.0.0.1:5000/api/mcp/code-mode, server `github`, tool `search_issues`):** esito ok:true. Eseguita con successo (vedi esecuzione sopra). Dichiarato uso: si, GitHub via Code Mode.
- **Web (Firecrawl):** trovate fonti pertinenti, incluse categoria GitHub:
  - tailscale/tailscale#7709 "Android: DNS resolution fails with PrivateDNS=automatic" — DNS che fallisce su Android quando non in LAN locale.
  - tailscale/tailscale#15037 — ciclici fallimenti DNS su Android con MagicDNS attivo.

## 5. Verifica ipotesi una per una (prove a favore / contro)

### A) Browser/app telefono non risolve MagicDNS imac-di-apple-2.tailedd3d2.ts.net (Tailscale Android senza DNS attivo)
- A favore: issue GitHub tailscale/tailscale#7709 e #15037 documentano fallimenti DNS su Android con MagicDNS/PrivateDNS quando non in LAN. Dal Mac non si può provare la risoluzione dal telefono.
- Contro: se la pagina mobile carica sul telefono, il nome si risolve (il "disconnesso" viene dopo, dalle chiamate API).
- **Giudizio:** POSSIBILE ma non provabile dal Mac. Non e' dimostrato come causa unica.

### B) Base URL salvato vecchio (IP LAN HTTP o Tailscale IP HTTP), bloccato come contesto non sicuro da pagina HTTPS / non raggiungibile fuori LAN
- A favore: codice `app.js` legge `baseUrl` da `localStorage` (riga 28) e lo usa direttamente in `fetch` (righe 117, 174) senza upgrade automatico http->https. Se salvato in sessione USB come `http://192.168.1.112:5000/mobile` o `http://<tailscale-ip-mac>:5000/mobile`, in wireless (fuori LAN l'IP LAN non e' raggiungibile; da pagina HTTPS un fetch verso http e' mixed-content bloccato dal browser) → errore → `setConn(false)` → "disconnesso". Il fallback a origine default scatta solo se `baseUrl !== origineDefault` (riga 147), quindi se e' gia' salvato come origine default non valida non si autoguarisce.
- Contro: non si puo' leggere il localStorage del telefono senza accesso fisico al dispositivo.
- **Giudizio:** CAUSA PIU' PROBABILE. Coerente con "funziona via USB (dove l'IP LAN/Tailscale del Mac era raggiungibile e salvato), in wireless segna disconnesso".

### C) Tailscale Serve "tailnet only": fuori LAN telefono passa da DERP/relay e qualcosa si interrompe
- A favore: ---
- Contro: `tailscale ping` risulta **DIRECT** (non DERP) in 145ms; `tailscale status` telefono "active; direct". Il Mac e' 192.168.1.112 sulla LAN, stessa rete del telefono (192.168.1.137).
- **Giudizio:** SCARTATO. Prove contro concrete.

### D) Service worker serve shell da cache e fetch eventi fallisce solo in wireless per latenza/connessione
- A favore: ---
- Contro: `sw.js` righe 21-23 escludono esplicitamente `/api/` e `/mobile/api/` dalla cache (rete diretta per le chiamate eventi). La shell in cache non genera "disconnesso" (quel estado viene da `setConn(false)` nelle chiamate API fallite).
- **Giudizio:** SCARTATO per le chiamate API. Shell in cache e' irrilevante per lo stato connessione.

## 6. Verdetto

**Causa piu probabile: B** — Base URL salvato in localStorage (`lia_mobile_base_url`) da una sessione precedente (via USB/LAN), puntato a un URL HTTP/IP LAN o IP Tailscale del Mac che in modalita wireless (fuori LAN, o da contesto HTTPS) non e' raggiungibile o e' bloccato come mixed-content. Le chiamate `fetch(baseUrl + '/api/events')` e `POST /api/task` falliscono -> `setConn(false)` -> "disconnesso".

Ipotesi C e D sono smentite da prove concrete (DIRECT/active; direct; API escluse dalla cache). Ipotesi A e' possibile ma non provabile dal Mac.

## 7. Proposta di riparazione eseguibile (senza dichiarare risolto)

Non e' possibile dichiarare risolto senza accesso al telefono (non si puo' leggere localStorage né vedere la console del browser sul Xiaomi 15T).

**Azione sul telefono (da eseguire dall'utente):**
1. Aprire la PWA LIA in wireless (`https://imac-di-apple-2.tailedd3d2.ts.net/mobile/`).
2. Aprire Impostazioni e impostare Base URL a `https://imac-di-apple-2.tailedd3d2.ts.net/mobile` (Tailscale MagicDNS, HTTPS) oppure, se in LAN, `http://192.168.1.112:5000/mobile`.
3. Salvare e riprovare l'invio di un task; verificare che il pillola passi da "disconnesso" a "connesso".

**Azione sul codice (facoltativa, riduce il rischio di ricaduta):**
- In `frontend/mobile/app.js`, al caricamento, se `baseUrl` salvato inizia con `http://` e la pagina e' in `https://`, forzare l'upgrade a `https://` (evita mixed-content blocco).
- Nel `catch` di `fetchEvents`, applicare il fallback all'origine default anche quando `baseUrl === origineDefault` ma la richiesta fallisce (oggi il fallback e' condizionato a `baseUrl !== origineDefault`, riga 147).
- Aggiungere un pulsante "Reset Base URL" che cancella `localStorage` e ricalcola da `window.location.origin`.

## 8. Dichiarazioni uso MCP

- Code Mode (GitHub): USATO — POST reale a /api/mcp/code-mode con server `github`, tool `search_issues`, esito ok:true.
- Web/Firecrawl: USATO — ricerca problemi noti Tailscale + Android + DNS + PWA (fonti GitHub #7709, #15037).
- Nessun altro MCP usato.

---

*Non toccato il server su porta 5000. Nessun riavvio. Nessun segreto stampato.*
