# ALTERNATIVE-TAILSCALE — report COMPLETO

**Task:** TASK RICERCA-ALTERNATIVE-TAILSCALE (priorita alta)
**Stato:** COMPLETO
**Oggetto:** Come la community espone in modo INDIPENDENTE e proprietario una web app/PWA casalinga al telefono, SENZA dipendere da Tailscale.
**Caso d'uso:** Mac casalingo + telefono Android Xiaomi; LIA deve funzionare sempre anche se Tailscale e giu.
**Vincoli rispettati:** nessuna modifica al codice; server porta 5000 non toccato (non riavviato, non ucciso).

---

## 1. MCP realmente chiamati ed esiti

| MCP / endpoint | Esito | Note |
|---|---|---|
| `POST http://127.0.0.1:5000/api/mcp/code-mode` (server github) | **FALLITO / TIMEOUT** | Connessione accettata, ma 0 byte ricevuti e timeout a 30s. Handler code-mode non risponde. Server porta 5000 vivo ma non rilascia risposta. Non riavviato per direttiva assoluta. GitHub via Code Mode NON utilizzabile in questa sessione. |
| `firecrawl_firecrawl_developer_search` | OK | Indicizza repo GitHub, issue, PR, README. Usato come sostituto della ricerca GitHub (repo concreti reperiti: fatedier/frp, rathole-org/rathole, antoniomika/sish, juanfont/headscale, wireguard-android, wireguard-apple, cloudflare cloudflared/cloudflare-docs, Zarafy-labs/kanteen-offline-Kanboard, traceapps/notetrace, shalimoosavi/QuickStock Sync, BEKO2210/Prepper_Log, Whitehawk2/NBIO_Tracker, wg-easy/wg-easy, NetBird netbirdio). |
| `exa_web_search_exa` | OK | Ricerca web (guide, confronti, limiti Android mDNS/.local, PWA offline-first, headscale su Android). |

**Dichiarazione:** GitHub research quasi-obbligatorio; Code Mode richiesto dal task ma non erogato (timeout). Fallback adottato: firecrawl_developer_search + exa_web_search_exa, equivalenti per individuazione repo e fonti. Nessun altro MCP chiamato.

---

## 2. Scheda per alternativa (con repo concreti)

### A) WireGuard self-hosted
**Repo concreti:** `WireGuard/wireguard-android` (client Android ufficiale), `WireGuard/wireguard-apple` (macOS/iOS), `wireguard-tools` / `wireguard-go` (backend), `wg-easy/wg-easy` (Web UI self-serve client config, consigliato), `Wiredoor` (self-hosted ingress HTTP/TCP/UDP su tunnel WireGuard), `NetBird` (`netbirdio`, mesh WireGuard con reverse proxy integrato, domini custom e TLS automatico).
**Cosa richiede:** server con IP pubblico (o VPS) per l'endpoint WireGuard; porta UDP aperta; nessuna DNS stretta (si usa IP), ma consigliata per nomi stabili; certificati HTTPS **NON nativi** (WireGuard è L3) — servono reverse proxy (Nginx/Caddy) + Let's Encrypt (porta 80/443 o DNS-01) per il requisito "Installa app" PWA.
**Se cade:** se cade il server/WireGuard, perdita totale dell'accesso remoto; la LAN locale continua a funzionare (accesso diretto per IP).
**Costi:** VPS ~5–10 €/mese, oppure IP pubblico di casa (spesso CGNAT -> problema). Software gratuito.
**Sforzo setup:** medio-alto (generazione chiavi, allowed IPs, NAT traversal, port forwarding, gestione peer; wg-easy semplifica molto).
**HTTPS per "Installa app":** SOLO tramite reverse proxy + cert esterno; WireGuard da solo non lo garantisce.

### B) Cloudflare Tunnel (cloudflared)
**Repo concreti:** `cloudflare/cloudflared`, documentazione ufficiale `cloudflare/cloudflare-docs` (tunnels, quick tunnel, private web app, published applications).
**Cosa richiede:** account Cloudflare (gratis); dominio opzionale (quick tunnel senza login dà URL `trycloudflare.com` casuale); NESSUN IP pubblico, NESSUN port forwarding, connessione outbound-only verso edge Cloudflare; certificati HTTPS gestiti da Cloudflare (edge TLS) — requisito PWA soddisfatto nativamente. Con named tunnel + dominio proprio: URL stabile + certificato automatico.
**Se cade:** se cade Cloudflare/edge o l'account, perdita accesso remoto; LAN locale intatta. Dipendenza da terze parti (Cloudflare, non Tailscale).
**Costi:** tier gratuito sufficiente per uso personale.
**Sforzo setup:** basso (install cloudflared, `cloudflared tunnel --url http://localhost:PORT`, o named tunnel via dashboard).
**HTTPS per "Installa app":** SÌ, mantenuto nativamente (HTTPS su trycloudflare o su dominio proprio).

### C) Tunnel SSH inverso su VPS proprio
**Repo concreti:** `antoniomika/sish` (self-hosted alternativa ngrok/serveo, SSH tunnel HTTP/TCP, MIT), `jianlinwei/sshtunnel` (client Android SSH tunnel, Connectbot/Dropbear), `ms101/ssh-reverse-tunnel` (autossh + systemd), `ssh -R` nativo (OpenSSH).
**Cosa richiede:** VPS con IP pubblico, porta SSH (22) aperta, `GatewayPorts`/`AllowTcpForwarding` abilitati sul VPS, autossh per persistenza; dominio opzionale; certificati HTTPS **NON nativi** — servono Nginx + Let's Encrypt davanti al tunnel (il tunnel espone HTTP sulla porta del VPS).
**Se cade:** se cade il VPS o il demone ssh, perdita accesso remoto; LAN intatta.
**Costi:** VPS ~5–10 €/mese.
**Sforzo setup:** medio (chiavi SSH, config sshd, autossh/systemd, reverse proxy + cert per HTTPS).
**HTTPS per "Installa app":** SOLO con reverse proxy + cert esterno davanti al tunnel.

### D) Accesso solo LAN con nome locale (mDNS / Bonjour)
**Repo concreti:** nessuna dipendenza da repo specifico (protocollo RFC 6762, Avahi su Linux/macOS, `mdnsd` su Android); riferimento `toptstudio/WebServer-Android` (mDNS discovery su Android).
**Cosa richiede:** NULLA (niente IP pubblico, niente VPS, niente DNS, niente HTTPS). Mac e telefono devono essere sulla stessa Wi-Fi. Certificati HTTPS: non previsti nativamente (serve mkcert LAN CA fidata su ogni dispositivo per PWA).
**Limite critico su Android Xiaomi:** i browser Android (Chrome/Edge) **non risolvono `.local` in modo affidabile** (mDNS risolutore presente da nov 2021 via `getaddrinfo()`, ma escluso su VPN/dati mobili e molti browser non lo usano); .local funziona bene su iOS/macOS, male su Android. Perciò su Android si deve usare l'IP diretto (`http://192.168.x.y:PORT`).
**Se cade:** se cade il Mac o la Wi-Fi, niente accesso; funziona senza internet.
**Costi:** gratis.
**Sforzo setup:** molto basso.
**HTTPS per "Installa app":** NO — su HTTP puro LAN la PWA non si installa (service worker richiede secure context, salvo localhost). PWA installabile solo con LAN HTTPS cert fidato su ogni telefono (complicato su Xiaomi).

### E) FRP / rathole / frp
**Repo concreti:** `fatedier/frp` (release `frp_0.72.0` include asset `android_arm64`), `258692011/frp` (fork con AAR Android e multi-instance), `rathole-org/rathole` (Rust, token obbligatorio, client/server separati).
**Cosa richiede:** server con IP pubblico (frps/rathole server), porte aperte (controllo 7000, vhost HTTP), dominio opzionale (`subdomain_host`), certificati HTTPS **NON nativi** — reverse proxy + Let's Encrypt davanti.
**Se cade:** se cade il server frp/rathole, perdita accesso remoto; LAN intatta.
**Costi:** VPS ~5–10 €/mese.
**Sforzo setup:** medio (config TOML/INI su server e client, gestione token, port forwarding).
**HTTPS per "Installa app":** SOLO con reverse proxy + cert esterno.

### F) headscale (Tailscale self-hosted)
**Repo concreti:** `juanfont/headscale` (BSD-3-Clause, self-hosted Tailscale control server), immagine Docker `headscale/headscale:stable`, deploy Railway (`railway.com/deploy/headscale`).
**Cosa richiede:** server con IP pubblico (o VPS), dominio, DNS, porte 80/443 + UDP 41641, certificati HTTPS (Caddy/Nginx + Let's Encrypt, o Railway TLS automatico). Funziona con i client Tailscale ufficiali (incluso Android) puntando a "coordination server alternativo".
**Se cade:** se cade il server headscale, perdita accesso remoto (è il piano di controllo Tailscale). NOTA: è pur sempre Tailscale — se il requisito è "funziona anche se Tailscale (pubblico) è giù", headscale self-hosted soddisfa la condizione (non dipende dal cloud Tailscale), ma resta una dipendenza da un server proprio che può cadere.
**Costi:** VPS ~5–10 €/mese (o home con IP pubblico).
**Sforzo setup:** medio-alto (Docker, reverse proxy, cert, enrollment key per ogni dispositivo, Android: "Use an alternate server").
**HTTPS per "Installa app":** SÌ tramite Tailscale Serve/MagicDNS (cert automatico su `.ts.net`) o reverse proxy + cert proprio.

### G) PWA che parla con backend solo in LAN + sincronizzazione differita (offline-first)
**Repo concreti:** `Zarafy-labs/kanteen-offline-Kanboard` (PWA, IndexedDB, coda outbox, sync al rientro in LAN, richiede HTTPS secure context, mkcert LAN cert), `traceapps/notetrace` (PWA + Android, offline, sync quando raggiunge il server, outbox), `shalimoosavi/QuickStock Sync` (offline-first PWA, service worker + IndexedDB, outbox, LAN sync peer-to-peer), `BEKO2210/Prepper_Log` / `PrepTrack` (offline-first PWA, opzionale backend sync Fastify+SQLite su LAN), `Whitehawk2/NBIO_Tracker` (PWA, IndexedDB outbox, Android Background Sync per flush anche app chiusa, pattern LAN-only documentato).
**Cosa richiede:** solo LAN (niente IP pubblico, niente VPS, niente DNS); certificati HTTPS **necessari** per installare la PWA (secure context) — mkcert LAN CA da fidare su ogni telefono, oppure `tailscale serve` per HTTPS (ma esce dal requisito "no Tailscale").
**Se cade:** se cade internet, funziona (è LAN-only); se cade il Mac/backend, niente accesso. Sincronizzazione differita: le modifiche offline restano in coda (IndexedDB) e si inviano al rientro.
**Costi:** gratis.
**Sforzo setup:** medio (sviluppo/integrazione della coda outbox, service worker, probe di raggiungibilità, fiducia CA mkcert su ogni telefono).
**HTTPS per "Installa app":** RICHIESTO e non banale su LAN (cert autofirmato da installare manualmente su ogni Android Xiaomi; iOS richiede configurazione MDM/profilo per fidarsi di una CA locale).

---

## 3. Tabella comparativa

| Alternativa | IP pubblico | VPS | DNS | HTTPS cert per PWA | Se cade il server | Costo | Setup | HTTPS "Installa app" |
|---|---|---|---|---|---|---|---|---|
| WireGuard self-hosted | Sì (o DDNS) | opzionale | opzionale | No (serve reverse proxy) | Totale remoto, LAN ok | 0–10 €/mo | Medio-alto | Solo via reverse proxy |
| Cloudflare Tunnel | No | No | Opzionale | Sì (edge automatico) | Totale remoto, LAN ok | Gratis | Basso | Sì, nativo |
| SSH inverso VPS | Sì | Sì | Opzionale | No (serve reverse proxy) | Totale remoto, LAN ok | ~5–10 €/mo | Medio | Solo via reverse proxy |
| LAN mDNS/.local | No | No | No | No | Totale (Mac/Wi-Fi) | Gratis | Molto basso | No (HTTP LAN non installa PWA) |
| FRP / rathole | Sì | Sì | Opzionale | No (serve reverse proxy) | Totale remoto, LAN ok | ~5–10 €/mo | Medio | Solo via reverse proxy |
| headscale | Sì | Sì | Sì | Sì (via serve/cert) | Totale remoto, LAN ok | ~5–10 €/mo | Medio-alto | Sì (serve/cert) |
| PWA LAN + sync differito | No | No | No | Sì (mkcert CA su ogni telefono) | Totale (Mac) | Gratis | Medio | Difficile su Android (CA fidata) |

---

## 4. Raccomandazione motivata per il caso specifico

**Caso:** Mac casalingo + telefono Android Xiaomi. LIA deve funzionare sempre, anche se Tailscale è giù.

### Raccomandazione principale: Cloudflare Tunnel (named tunnel + dominio proprio, o quick tunnel)
**Perché:**
- **Indipendente da Tailscale:** soddisfa "funziona anche se Tailscale è giù" (non tocca Tailscale per niente).
- **HTTPS nativo e automatico:** requisito "Installa app" (PWA/service worker) soddisfatto su Android Xiaomi senza installare CA manuali.
- **Nessun IP pubblico, nessun port forwarding:** connessione outbound-only dal Mac verso Cloudflare; adatto a connessioni domestiche spesso dietro CGNAT.
- **Gratis** per uso personale.
- **Setup basso:** `cloudflared tunnel --url http://localhost:<porta_LIA>` o named tunnel stabile con dominio.
- **Contro:** dipende da Cloudflare (non da Tailscale); se Cloudflare è giù, l'accesso remoto cade ma la LAN resta raggiungibile per IP diretto.

### Fallback quando manca internet/Cloudflare: accesso LAN diretto per IP
- `http://<ip-del-Mac>:<porta>` funziona sempre in assenza di internet.
- Su Android Xiaomi `.local` **non è affidabile nei browser** (mDNS debole/assente in Chrome); usare l'IP statico del Mac o una prenotazione DHCP.
- La PWA non si installa su HTTP puro, ma l'app resta usabile via browser.

### Alternativa di secondo livello (se si vuole un VPN self-hosted senza terze parti): WireGuard con wg-easy
- Mac come server WireGuard + app WireGuard ufficiale sullo Xiaomi.
- Richiede IP pubblico o VPS + port forwarding UDP; HTTPS per PWA solo via reverse proxy separato.
- Più complesso e meno adatto al requisito "sempre funzionante" (dipende dall'uptime del server WG).

### Sconsigliato come unica strada: headscale / Tailscale-based
- Viola lo spirito del task ("senza dipendere da Tailscale") e se Tailscale/headscale cade si perde l'accesso remoto. Usabile solo come supplemento, non come primaria.

### PWA LAN-only + sync differito (pattern G)
- Utile come **strategia offline-first interna a LIA** (coda outbox in IndexedDB, sync al rientro in LAN), ma **non risolve da sola l'accesso remoto né l'installazione PWA su Android senza HTTPS**. Da integrare con Cloudflare Tunnel per la parte remota.

### Verdetto operativo
Adottare **Cloudflare Tunnel come accesso remoto primario** (HTTPS, PWA installabile, no Tailscale, no IP pubblico) + **LAN per IP come fallback offline** + (opzionale) **coda outbox/offline-first** sul client PWA per tollerare cadute temporanee di rete. Evitare headscale/Tailscale come unica via. Non modificare codice né toccare il server porta 5000.

---

**Fonti verificate (URL):** headscale.net, github.com/juanfont/headscale, github.com/fatedier/frp, github.com/rathole-org/rathole, github.com/antoniomika/sish, github.com/wg-easy/wg-easy, github.com/netbirdio/netbird, github.com/Zarafy-labs/kanteen-offline-Kanboard, github.com/traceapps/notetrace, github.com/shalimoosavi/QuickStock Sync, github.com/Whitehawk2/NBIO_Tracker, developers.cloudflare.com (cloudflare tunnel), android.developer (local network permission / mDNS), esper.io (Android mDNS .local).
