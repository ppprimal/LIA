# PWA-INSTALLABILITA — report LIA Mobile

**Task:** PWA-INSTALLABILITA (priorita alta) — verifica DETERMINISTICA dell'installabilita reale della PWA LIA Mobile sul telefono.
**Stato:** CONCLUSO — NON INSTALLABILE allo stato attuale (blocco abilitazione utente).
**Data esecuzione:** 2026-12-02
**Eseguito da:** worker (letto terminale, nessun tool MCP singolo; Code Mode non disponibile in questa sessione, fallback CLI/bash per curl e tailscale).

---

## 1. Stato risorse PWA su http://127.0.0.1:5001/mobile/

Verifica eseguita con `curl` (esiti HTTP reali, non dichiarati):

| Risorsa | HTTP | Content-Type | Content-Length | Esito |
|---|---|---|---|---|
| /mobile/ | 200 OK | — | — | OK (servito) |
| /mobile/manifest.json | 200 OK | application/json; charset=UTF-8 | 715 | OK |
| /mobile/sw.js | 200 OK | application/javascript; charset=UTF-8 | 687 | OK |
| /mobile/icon-192.png | 200 OK | image/png | 4060 | OK |
| /mobile/icon-512.png | 200 OK | image/png | 9991 | OK |

Contenuto `manifest.json` (valido, 715 byte):
- name: "LIA Mobile"
- short_name: "LIA"
- start_url: "/mobile/"
- display: "standalone"
- orientation: "portrait"
- icons: 192x192 (any), 512x512 (any), 512x512 (maskable), icon.svg (any)

Esito step 2: **tutte le risorse PWA rispondono 200 su http://127.0.0.1:5001/mobile/**. Il bundle PWA (manifest + service worker + icone) e presente e integro.

---

## 2. Tailscale Serve

Comando eseguito: `tailscale serve status`

Output reale:
```
Warning: client version "1.102.2-teb67e5dcb" != tailscaled server version "1.102.2-t6cac91817-g6ff0ddc72"
No serve config
```

Esito step 3: **`tailscale serve` risulta NON abilitato sulla tailnet ("No serve config").**
Non esiste configurazione serve attiva, quindi non e ricavabile alcuna URL `https://imac-di-apple-2.tailedd3d2.ts.net` funzionante e non e possibile verificare con `curl -I` in HTTPS.

Abilitazione richiesta dall'utente (non eseguibile da questo worker):
https://login.tailscale.com/f/serve?node=nkAbJhMuT311CNTRL

---

## 3. Criteri di installabilita veri (Chrome Android)

Per che Chrome Android offra "Installa app" e registri il service worker, sono necessari TUTTI i seguenti:

1. **Contesto sicuro (HTTPS):** l'URL deve essere servito su HTTPS. `http://127.0.0.1:5001` e `http://100.119.3.18:5001` NON sono contesti sicuri → service worker non registrato, "Installa app" non offerto.
2. **Tailscale Serve abilitato:** serve deve essere attivo sulla tailnet per esporre HTTPS (URL atteso `https://imac-di-apple-2.tailedd3d2.ts.net`). Al momento e DISABILITATO.
3. **Manifest valido:** presente e valido su /mobile/manifest.json (verificato OK).
4. **Service worker registrabile:** sw.js presente su /mobile/sw.js (verificato OK), ma registrabile solo in contesto sicuro.
5. **Icone:** icon-192.png e icon-512.png presenti (verificate OK).
6. **Ultimo passo fisico (spetta all'utente):** aprire l'URL HTTPS sul telefono Android e toccare "Installa app". Questo passo NON puo essere dichiarato completato da screenshot desktop o da verifica remota.

---

## 4. Conclusione deterministica

| Criterio | Esito |
|---|---|
| Bundle PWA locale (manifest, sw.js, icone) | PRESENTE / OK (HTTP 200 su 5001) |
| Contesto sicuro HTTPS | MANCANTE (solo HTTP 5001) |
| Tailscale Serve abilitato | NO ("No serve config") |
| URL HTTPS verificabile | NON DISPONIBILE |
| Service worker registrabile su telefono | NO (manca HTTPS) |
| "Installa app" offerta da Chrome Android | NO |
| Ultimo passo fisico utente | DA ESEGUIRE |

**Verdetto: NON INSTALLABILE allo stato attuale.**
La PWA e tecnicamente pronta sul server (risorse OK), ma non e installabile sul telefono finche l'utente non abilita Tailsdale Serve aprendo il link sopra. Solo dopo l'abilitazione si potra ripetere la verifica con `curl -I` su `https://imac-di-apple-2.tailedd3d2.ts.net/mobile/`, manifest e sw.js (attesi 200 in HTTPS), e infine l'utente dovra aprire l'URL sul telefono e toccare "Installa app".

**Divieti rispettati:** nessun riavvio/arresto del server (porta 5000 non toccata; lettura solo su 5001), nessuna dichiarazione di app installata, nessuno screenshot desktop usato come prova di installazione.
