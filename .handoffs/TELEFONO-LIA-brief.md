# Brief LIA — LIA sul telefono (PWA + Tailscale sempre attivo)

## Contesto verificato dal watcher
- Server LIA ascolta su 127.0.0.1:5000 (bind localhost). Tailscale attivo sul Mac: 100.119.3.18 (`imac-di-apple-2`), telefono Xiaomi 15T già nella tailnet.
- Electron NON gira su telefono: l'equivalente è la web app installabile (PWA) servita dal PC via Tailscale — stessa interfaccia, task eseguiti sul Mac.
- `tailscale serve` NON è ancora abilitato (serve un click dell'utente nel pannello Tailscale): NON puoi abilitarlo tu. Documenta il passo esatto per l'utente.

## Task A — Frontend installabile come app (PWA)
In `frontend/` rendi LIA installabile:
1. `manifest.webmanifest`: name «LIA», short_name «LIA», display standalone, start_url `/`, icone 192/512 generate da `~/Desktop/LIA.app/Contents/Resources/LIA.icns` o dall'icona grafica già nel frontend (cerca il logo esistente; genera PNG su OMEGA o in frontend/assets, niente emoji).
2. In `frontend/index.html` (o entry servita): link manifest, meta theme-color coerente coi token DESIGN_RULES (niente gradienti viola/blu), apple-touch-icon, viewport già ok.
3. Service worker minimo solo se non rompe nulla: registrazione con skipWaiting e cache della sola shell statica; se rischioso, omettilo e dichiaralo (installabilità Android richiede SW: valuta e motiva nel report).
4. Test: test frontend node esistenti verdi; prova con Playwright viewport telefono (390x844) che la pagina carica da 127.0.0.1:5000 senza errori console e salva screenshot in `.handoffs/pwa-telefono.png`.

## Task B — Tailscale sempre acceso (ricerca + guida)
1. Ricerca web/GitHub su: persistenza `tailscale serve` su macOS (la config serve sopravvive ai riavvii? tailscaled parte da solo via LaunchDaemon?), «Run unattended»/avvio automatico, Android: impostazione VPN sempre attiva per Tailscale, MagicDNS per raggiungere `imac-di-apple-2` senza IP.
2. Scrivi `.handoffs/TELEFONO-LIA.md`: passi ESATTI e pochi per l'utente (abilitazione Serve dal pannello, cosa aprire sul telefono, «Aggiungi alla schermata Home» per avere l'icona LIA), cosa resta acceso da solo e cosa no, come si spegne (`tailscale serve reset`). Fonti citate (URL) per ogni affermazione chiave.
3. Verifica locale: riporta `tailscale serve status` e `tailscale status` attuali (screenshot/testo nel report `.handoffs/TELEFONO-LIA-report.md` insieme alla Task A).

## Vincoli
Non riavviare il server LIA (se devi ricaricare il frontend basta il file statico). Non toccare frontend_loop_v5.py né Instagram. Mai esporre LIA su internet pubblico (no Funnel pubblico: solo tailnet privata). Report finale con: file creati/modificati, esito test, screenshot path, passi utente rimasti (pochi).
