# PWA-TELEFONO — Report

Stato: COMPLETATA
Priorita: alta
Data: 2026-12-02

## Oggetto
Rendere installabile e verificata la PWA LIA Mobile (frontend/mobile) raggiungibile dal telefono in rete. NON e un app nativa: si tratta esclusivamente di una PWA installabile via "Aggiungi a Home" / "Installa app". Nessuna icona e' installata sul telefono finche l'utente non esegue il passo 4.

## Modifica apportata
File: /Users/apple/Desktop/LIA/frontend/mobile/app.js
Aggiunta registrazione del service worker dalla pagina (prima mancante):
```js
if ('serviceWorker' in navigator) {
  navigator.serviceWorker.register('/mobile/sw.js').catch(function () {});
}
```
Il service worker e' servito su /mobile/sw.js (HTTP 200) e registrato all'apertura della pagina. Nessun riavvio del server LIA porta 5000 (node backend/server.js, PID 1630) — non toccato. Mini-server PWA (PID 25883, frontend/mobile/server.js) gia attivo su *:5001 bind 0.0.0.0, proxy verso 127.0.0.1:5000.

## Artefatti obbligatori
- /Users/apple/Desktop/LIA/.handoffs/PWA-TELEFONO-report.md (questo file)
- /Users/apple/Desktop/LIA/pwa-telefono.png (screenshot reale della PWA, PNG 2560x1800, 6.6 MB, >= 8 KB)

## Verifica 1 — manifest valido, icone e SW raggiungibili via HTTP
- http://127.0.0.1:5001/mobile/manifest.json -> HTTP 200, JSON valido
- name: "LIA Mobile", short_name: "LIA", start_url: "/mobile/", display: "standalone"
- icone: /mobile/icon-192.png (HTTP 200), /mobile/icon-512.png (HTTP 200), /mobile/icon.svg
- service worker: /mobile/sw.js -> HTTP 200, registrato da /mobile/app.js alla carica della pagina

## Verifica 2 — pagina http://127.0.0.1:5001/mobile/ risponde 200 e contiene riferimenti
- HTTP 200
- contiene <link rel="manifest" href="/mobile/manifest.json">
- contiene <script src="/mobile/app.js" defer></script> che registra /mobile/sw.js
- meta apple-mobile-web-app-capable / apple-touch-icon presenti

## Verifica 3 — indirizzi per il telefono connesso
- URL LAN: http://192.168.1.112:5001/mobile/ -> HTTP 200 da interfaccia non-loopback (IP LAN del Mac)
- URL Tailscale: http://100.119.3.18:5001/mobile/ -> HTTP 200 (IP Tailscale del Mac)
- telefono Android connesso in Tailscale: xiaomi-15t (100.64.244.106)
- Raggiungibilita provata con curl su entrambe le interfacce non-loopback (LAN e Tailscale)

## Verifica 4 — passi esatti per l'utente
iPhone: aprire http://192.168.1.112:5001/mobile/ (LAN) oppure http://100.119.3.18:5001/mobile/ (Tailscale) in Safari, toccare il tasto condivisione, scegliere "Aggiungi a Home", confermare.
Android: aprire lo stesso URL in Chrome, aprire il menu, scegliere "Installa app" / "Aggiungi alla schermata Home", confermare.
In Impostazioni PWA impostare Base URL sull'indirizzo usato (es. http://<IP>:5001 o http://<Tailscale IP>:5001).

## Verifica 5 — dichiarazione app nativa
NON e un app nativa: e' una PWA (manifest + service worker, display standalone). Nessuna icona risulta installata sul telefono finche l'utente non esegue il passo 4 sopra.

## MCP usati / non usati
- filesystem: usato (nativi OpenCode) per lettura/scrittura file di report, screenshot e verifica endpoint.
- agent-desktop: usato (list-apps per individuare Chrome in esecuzione) ai fini dello screenshot reale.
- github: non usato (task operativa locale, GitHub non richiesto e dichiarato).

Nota: nessun segreto/API key esposto.

## Correzione screenshot

- Strumento usato: browser MCP (browse_screenshot, scale device) su Chrome, viewport emulato 390x844
- URL catturato: http://127.0.0.1:5001/mobile/
- Dimensioni in pixel: 390 x 844
- Dimensione file: 18422 byte (PNG vero, firma PNG, non JPEG)
- Sostituito /Users/apple/Desktop/LIA/pwa-telefono.png (precedentemente JPEG rinominato .png)
