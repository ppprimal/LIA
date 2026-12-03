# Guida Telefono LIA — PWA + Tailscale sempre attivo (solo documentazione)

---

## 1) Abilitare Tailscale Serve sul Mac (passi esatti)

### Prerequisito: Tailscale attivo e loggato
- Tailscale installato sul Mac (Standalone o Mac App Store)
- `tailscale status` mostra il Mac connesso (es. `imac-di-apple-2` a `100.119.3.18`)

### Passo 1 — Abilitare "Serve" nel pannello web Tailscale (richiesto una volta)
1. Apri browser: https://login.tailscale.com/admin/machines
2. Trova il tuo Mac (`imac-di-apple-2`)
3. Clicca i tre puntini (⋯) → **Edit route settings** / **Services**
4. Attiva **Serve** (toggle ON)
5. Salva

> **Fonte**: Tailscale CLI reference — "Effects of rebooting and restarting: If you use the `tailscale serve` command with the `-bg` flag, it runs persistently in the background until you disable it. When you reboot the device or restart Tailscale... Serve automatically resumes sharing." — https://tailscale.com/docs/reference/tailscale-cli/serve

### Passo 2 — Avviare Serve in background sulla porta 5000
```bash
tailscale serve --bg 5000
```
Output atteso:
```
Available within your tailnet:
https://imac-di-apple-2.<tailnet>.ts.net

|-- / path  http://127.0.0.1:5000
Serve started and running in the background.
To disable the proxy, run: tailscale serve off
```

### Passo 3 — Verificare che Serve sia attivo
```bash
tailscale serve status
```
Output atteso (JSON o testo):
```
Web:
  imac-di-apple-2.<tailnet>.ts.net:443
    Handlers:
      /: Proxy -> http://127.0.0.1:5000
```

### Persistenza ai riavvii (cosa succede da solo)
- La configurazione Serve viene salvata nello state di `tailscaled` (Keychain/prefs su macOS Standalone)
- `tailscaled` gira come **LaunchDaemon** (`/Library/LaunchDaemons/com.tailscale.tailscaled.plist`) con `RunAtLoad=true` — parte al boot prima del login utente
- Al riavvio del Mac: `tailscaled` riparte → legge la config Serve salvata → ristabilisce il proxy in background automaticamente
- **Non serve** ri-lanciare `tailscale serve --bg 5000` dopo il reboot

> **Fonti**:
> - Persistenza Serve con `--bg`: https://tailscale.com/docs/reference/tailscale-cli/serve ("Serve automatically resumes sharing")
> - `tailscaled` come LaunchDaemon su macOS: https://github.com/tailscale/tailscale/wiki/Tailscaled-on-macOS (`tailscaled install-system-daemon` scrive plist in `/Library/LaunchDaemons/com.tailscale.tailscaled.plist`)
> - Plist generato senza `KeepAlive` (nota: bug noto #21453, ma `RunAtLoad` garantisce avvio al boot): https://github.com/tailscale/tailscale/blob/main/cmd/tailscaled/install_darwin.go

---

## 2) Configurazione telefono Android Xiaomi 15T

### Passo 1 — Installare e loggare Tailscale (stesso account tailnet)
1. Play Store → cerca "Tailscale" → Installa
2. Apri app → "Sign in" → stesso account (Google/GitHub/Microsoft) usato sul Mac
3. Accetta richiesta VPN → connessione attiva (verde)

### Passo 2 — Attivare "VPN sempre attiva" (Always-on VPN) — **fondamentale**
**Percorso tipico Xiaomi (MIUI/HyperOS):**
```
Impostazioni → Rete e Internet → VPN → Tailscale → ⚙️ (ingranaggio) → "VPN sempre attiva" → ON
```
Altri percorsi possibili:
- `Impostazioni → Connessione e condivisione → VPN → Tailscale → VPN sempre attiva`
- `Impostazioni → Altro → VPN → Tailscale → ⚙️ → VPN sempre attiva`

**Nota**: "Blocca connessioni senza VPN" (Block connections without VPN) **lasciare OFF** a meno che non usi Exit Node — altrimenti il telefono non naviga se Tailscale non è ancora connesso.

> **Fonti**:
> - Tailscale GitHub issue #1844: "This is done in Settings > Network & Internet > VPN. With Tailscale connected, select the gear icon next to its name and enable 'Always-on VPN'" — https://github.com/tailscale/tailscale/issues/1844#issuecomment-1159384122
> - Documentazione community tailscale.tw (2026-10): "Always-on VPN: sistema apre macchina, riconnette rete o cambia Wi-Fi/dati, automaticamente rimette Tailscale in connessione, senza aprire app manualmente" — https://tailscale.tw/platforms/ios-android/
> - Fix autostart Android (v1.65+): "Tailscale will automatically restart upon a system restart when set to always-on" — https://github.com/tailscale/tailscale/issues/510#issuecomment-2049275321
> - Nota importante: su Android <14 o con keystore hardware, Tailscale si connette **dopo primo sblocco schermo** (chiave derivata da PIN/pattern) — https://github.com/tailscale/tailscale/issues/10013#issuecomment-2563649872

### Passo 3 — Aprire LIA sul telefono
**Opzione A — MagicDNS (consigliato, niente IP da ricordare):**
```
https://imac-di-apple-2.<tailnet>.ts.net
```
- `<tailnet>` = nome del tuo tailnet (es. `tailnet-fe8c.ts.net` o nome personalizzato tipo `yak-bebop.ts.net`)
- Lo trovi in: https://login.tailscale.com/admin/dns → "Tailnet name"

**Opzione B — IP Tailscale diretto (fallback):**
```
https://100.119.3.18
```
- Porta 443 (HTTPS terminato da Tailscale Serve), inoltro a `localhost:5000`

> **Fonti**:
> - MagicDNS format: "Fully qualified domain name: `<device-name>.<tailnet-name>.ts.net`" — https://tailscale.com/docs/features/magicdns
> - Tailnet DNS name: "Format `tail.ts.net` where `` is hex string... find in DNS page of admin console" — https://tailscale.com/docs/concepts/tailnet-name
> - Machine name sanitization: OS hostname → RFC 1035 label (lowercase, hyphens, no `.local`) — https://www.urhoba.net/en/post/tailscale-magicdns-100x-addresses-device-naming

### Passo 4 — Installare come app (PWA) — icona LIA in Home
1. Apri l'URL LIA in **Chrome** (o browser di sistema Xiaomi)
2. Menu browser (⋮) → **"Aggiungi alla schermata Home"** / **"Installa app"**
3. Conferma nome "LIA" → **Aggiungi**
4. Icona LIA appare in Home / App drawer → tap per aprire a schermo intero (standalone)

**Requisiti PWA già soddisfatti lato server**:
- `manifest.webmanifest` servito da `frontend/` con `name: "LIA"`, `short_name: "LIA"`, `display: "standalone"`, `start_url: "/"`, icone 192×192 e 512×512 PNG
- `Content-Type: application/manifest+json`
- HTTPS servito da Tailscale Serve (certificato valido `*.ts.net`)

---

## 3) Come spegnere tutto

### Disabilitare Serve (temporaneo, mantiene config)
```bash
tailscale serve off
```

### Reset completo (cancella config Serve salvata)
```bash
tailscale serve reset
```
- Rimuove tutta la configurazione Serve dallo state di `tailscaled`
- Al prossimo riavvio, Serve **non** riparte automaticamente
- Per riattivare: rifare Passo 1 (pannello web) + Passo 2 (`tailscale serve --bg 5000`)

> **Fonte**: https://tailscale.com/docs/reference/tailscale-cli/serve ("To clear out the current `tailscale serve` configuration, use the `reset` subcommand.")

### Disconnettere telefono (se serve)
- App Tailscale → toggle OFF
- Oppure: Impostazioni → VPN → Tailscale → disattiva "VPN sempre attiva" + disconnetti

---

## 4) Avvertenze critiche

| Cosa | Regola |
|------|--------|
| **Funnel pubblico** | **MAI** abilitare `tailscale funnel` — espone LIA su internet pubblico |
| **Tailnet** | Solo **tailnet privata** (dispositivi tuoi, stesso account) |
| **Porta 5000** | Bind su `127.0.0.1:5000` (localhost only) — non su `0.0.0.0` |
| **HTTPS** | Terminato da Tailscale Serve (certificati `*.ts.net` gestiti auto) — non serve certificato locale |
| **Exit Node** | Se usi Exit Node sul telefono, allora "Blocca connessioni senza VPN" ha senso; altrimenti **OFF** |

---

## Riferimenti rapidi comandi

| Comando | Effetto |
|---------|---------|
| `tailscale serve --bg 5000` | Avvia proxy bg porta 5000 (persistente) |
| `tailscale serve status` | Mostra config attiva (JSON con `--json`) |
| `tailscale serve off` | Ferma proxy (config resta salvata) |
| `tailscale serve reset` | Cancella config Serve definitivamente |
| `tailscale status` | Mostra dispositivi tailnet + IP 100.x |
| `tailscale up / down` | Connetti / disconnetti da tailnet |

---

## Checklist utente (da fare una sola volta)

- [ ] Pannello web Tailscale: abilita "Serve" per `imac-di-apple-2`
- [ ] Terminale Mac: `tailscale serve --bg 5000`
- [ ] Verifica: `tailscale serve status` mostra proxy su `imac-di-apple-2.<tailnet>.ts.net`
- [ ] Telefono: installa Tailscale, stesso account, connetti
- [ ] Telefono: Impostazioni → VPN → Tailscale → **VPN sempre attiva = ON**
- [ ] Telefono: Chrome → apri `https://imac-di-apple-2.<tailnet>.ts.net` → **Aggiungi alla schermata Home**
- [ ] Test: tap icona LIA → apre a schermo intero, funziona

---
*Documento generato: 2026-11-26 — Solo documentazione, nessun codice modificato, nessun server riavviato.*