# Report TELEFONO-LIA — Stato attuale (2026-11-26)

## Stato `tailscale serve status`
```
Warning: client version "1.102.2-teb67e5dcb" != tailscaled server version "1.102.2-t6cac91817-g6ff0ddc72"
No serve config
```
**Interpretazione**: Serve **non è abilitato** — nessun proxy configurato. L'utente deve:
1. Abilitare "Serve" nel pannello web https://login.tailscale.com/admin/machines per `imac-di-apple-2`
2. Eseguire `tailscale serve --bg 5000`

## Stato `tailscale status`
```
100.119.3.18    imac-di-apple-2  pietropalumbo.2004@  macOS    -
100.120.109.66  desktop-pe93e68  pietropalumbo.2004@  windows  active; relay "fra"; offline, last seen 1d ago
100.68.5.71     imac-di-apple-1  pietropalumbo.2004@  macOS    offline, last seen 112d ago
100.90.203.14   imac-di-apple    pietropalumbo.2004@  macOS    offline, last seen 113d ago
100.64.244.106  xiaomi-15t       pietropalumbo.2004@  android  -
```
**Interpretazione**:
- ✅ **Mac corrente** (`imac-di-apple-2`, `100.119.3.18`) **connesso e attivo**
- ✅ **Telefono Xiaomi 15T** (`xiaomi-15t`, `100.64.244.106`) **già nella tailnet**, connesso
- ⚠️ Altri dispositivi offline (non rilevanti)

## Tailnet name (per MagicDNS)
Da recuperare in: https://login.tailscale.com/admin/dns → "Tailnet name"
Formato atteso: `tailnet-XXXX.ts.net` (es. `tailnet-fe8c.ts.net`) oppure nome personalizzato (es. `yak-bebop.ts.net`)

## URL LIA da usare sul telefono
**MagicDNS (consigliato)**:
```
https://imac-di-apple-2.<tailnet>.ts.net
```
**IP diretto (fallback)**:
```
https://100.119.3.18
```
Entrambi terminano HTTPS su porta 443 → inoltro a `localhost:5000` (server LIA)

## Passi utente rimasti (pochi, ordinati)
1. **Pannello web** → https://login.tailscale.com/admin/machines → `imac-di-apple-2` → ⋯ → Edit Services → **Serve = ON** → Save
2. **Terminale Mac** → `tailscale serve --bg 5000`
3. **Verifica** → `tailscale serve status` deve mostrare proxy su `imac-di-apple-2.<tailnet>.ts.net:443`
4. **Telefono** → Impostazioni → VPN → Tailscale → ⚙️ → **VPN sempre attiva = ON**
5. **Telefono** → Chrome → apri URL MagicDNS → Menu ⋮ → **Aggiungi alla schermata Home** → Conferma

## File creati
- `/Users/apple/Desktop/LIA/.handoffs/TELEFONO-LIA.md` — Guida completa con fonti citate
- `/Users/apple/Desktop/LIA/.handoffs/TELEFONO-LIA-report.md` — Questo report

## Note operative
- **Nessun codice modificato** — solo documentazione
- **Nessun server riavviato** — LIA continua su `127.0.0.1:5000`
- **Nessun Funnel pubblico** — solo tailnet privata
- Persistenza Serve confermata: con `--bg` la config sopravvive a reboot via LaunchDaemon `tailscaled` (fonte: Tailscale CLI docs)
- Android Always-on VPN confermato: impostazione sistema, non app (fonte: GitHub #1844, #510, tailscale.tw)

---
*Report generato automaticamente — 2026-11-26*