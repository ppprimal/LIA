# Report TELEFONO-SERVE — Attivazione Serve (2026-11-27)

## 1. Verifica server LIA su localhost (NON riavviato)
```
$ curl -sS -o /dev/null -w "%{http_code}\n" http://127.0.0.1:5000/
200
```
LIA risponde 200 su 127.0.0.1:5000. Nessun riavvio/kill eseguito.

## 2. Comando tailscale serve (tentativo)
```
$ tailscale serve --bg 5000
Warning: client version "1.102.2-teb67e5dcb" != tailscaled server version "1.102.2-t6cac91817-g6ff0ddc72"

Serve is not enabled on your tailnet.
To enable, visit:

         https://login.tailscale.com/f/serve?node=nkAbJhMuT311CNTRL
```
**Risultato**: Serve NON è abilitato sulla tailnet. Il CLI non ha configurato alcun proxy. Nessun funnel pubblico attivato (vincolo rispettato).

## 3. Stato Serve (dopo tentativo)
```
$ tailscale serve status
Warning: client version "1.102.2-teb67e5dcb" != tailscaled server version "1.102.2-t6cac91817-g6ff0ddc72"
No serve config
```
Nessuna config Serve attiva.

## 4. Nome DNS tailnet (da tailscale status --json)
```
Self.DNSName = imac-di-apple-2.tailedd3d2.ts.net.
Self.TailscaleIPs[0] = 100.119.3.18
```
Tailnet: `tailedd3d2.ts.net` — host: `imac-di-apple-2`.

## 5. Verifica HTTPS tailnet
NON eseguita: Serve non attivo, quindi l'URL HTTPS non risponde. Da rifare dopo abilitazione.

## 6. URL finale da aprire sul telefono (dopo abilitazione Serve)
```
https://imac-di-apple-2.tailedd3d2.ts.net
```
Fallback IP diretto (serve HTTPS su 443 → localhost:5000):
```
https://100.119.3.18
```

## 7. PASSO UTENTE ESATTO (obbligatorio, non automatizzabile)
Serve è disabilitato a livello tailnet: il CLI richiede abilitazione dal pannello web admin. Non esistono alternative CLI.

1. Apri nel browser (Mac): `https://login.tailscale.com/f/serve?node=nkAbJhMuT311CNTRL`
2. Accedi con account Tailscale (pietropalumbo.2004@) se richiesto.
3. Nella pagina di abilitazione Serve, conferma/attiva "Serve" per il nodo `imac-di-apple-2` (node id `nkAbJhMuT311CNTRL`).
4. Torna al terminale ed esegui:
   ```
   tailscale serve --bg 5000
   tailscale serve status
   ```
   Atteso: proxy HTTPS su `imac-di-apple-2.tailedd3d2.ts.net:443` → `http://127.0.0.1:5000`.
5. Verifica con:
   ```
   curl -sS -o /dev/null -w "%{http_code}\n" https://imac-di-apple-2.tailedd3d2.ts.net/
   ```
   Atteso: 200.
6. Sul telefono Xiaomi 15T (Tailscale connesso, IP 100.64.244.106):
   - Impostazioni → VPN → Tailscale → ⚙️ → "VPN sempre attiva" = ON
   - Chrome → apri `https://imac-di-apple-2.tailedd3d2.ts.net` → Menu ⋮ → "Aggiungi alla schermata Home"

## Vincoli rispettati
- Nessun `tailscale funnel` eseguito (solo Serve privato tailnet).
- Server LIA su porta 5000 non riavviato, non ucciso.
- Nessun comando distruttivo.

## File creati
- `/Users/apple/Desktop/LIA/.handoffs/TELEFONO-SERVE-report.md` (questo)
- Report precedente: `/Users/apple/Desktop/LIA/.handoffs/TELEFONO-LIA-report.md`

---
*Report generato — 2026-11-27 — Serve non abilitato: attesa azione utente sul pannello web.*
