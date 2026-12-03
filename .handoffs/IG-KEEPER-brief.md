# Brief — IG KEEPER: accesso Instagram permanente senza login manuale ricorrente

Data: 2026-11-27. Delegato: LIA. Direttiva utente: «io faccio L'ULTIMO ACCESSO da terminale e poi non lo faccio mai più, crea un python, un MCP, inventati qualcosa per accedere senza che ogni volta debba farlo io manualmente. aiutati con GitHub.»

## Contesto verificato (orchestratore)
- Login utente 2026-11-27 15:26 → sessionfile `~/.config/instaloader/session-palumb_boss` aggiornato, ma il tentativo `:saved` delle 21:14 ha risposto `Login required.` (log `/Users/apple/agent_workspace/long_tasks/ig_saved_ripresa.log`, report `DELEGA-IG-RIPRESA-report.md`). La sessione salvata NON basta più: Instagram invalida/ sfida le sessioni Instaloader tra un uso e l'altro.
- Telefono Xiaomi riconnesso via adb (verificato: device presente). Archivio telefono: 849 post in `/sdcard/Movies/ArchivioSocial/InstagramSaved/` (manifest solo sul telefono). Destinazione nuovi media: SOLO telefono `/sdcard/Pictures/IA/`; staging solo disco interno Mac; MAI media su OMEGA.
- L'utente farà UN ultimo login interattivo da terminale. Dopo quel momento il sistema deve cavarsela da solo.

## Passo 0 obbligatorio — Ricerca GitHub
- Cerca con MCP github / `gh` / web: longevità sessioni Instaloader (issue note: session expiry, `load_session`, cookie refresh), alternative mantenibili (gallery-dl cookies, instagrapi session reuse, export cookie da browser loggato), pattern «session keeper» (uso periodico leggero per non far scadere la sessione).
- Report: almeno 3 fonti (repo/issue, URL) e come cambiano il design. Niente soluzioni che richiedano password salvate o login automatizzati con credenziali: VIETATI.

## Da costruire
### 1. Modulo Python `ig_keeper` (in `tools/ig_keeper/` o path coerente col repo)
Funzioni minime:
- `session_status()`: verifica LEGGERA e onesta se la sessione salvata è valida (una sola chiamata a basso impatto, es. profilo proprio via Instaloader API); output strutturato {valida: bool, motivo, ultimo_check}. Mai tentativi di login.
- `refresh_gentle()`: attività minima periodica con la sessione esistente per mantenerla viva (rate bassissimo, una azione), con log datato; se la sessione è morta si ferma e dichiara, non insiste.
- `download_saved(count, staging)`: UN tentativo `:saved` con `--sessionfile`, tranche conservativa, staging su disco interno, stop quando incontra shortcode già nel manifest (path manifest configurabile), output {scaricati, shortcode[], mb, blocco_esatto}.
- `push_phone(staging)`: `adb push` dei soli media nuovi in `/sdcard/Pictures/IA/` + verifica (`adb shell ls`, conteggio, confronto col download) + media scan se serve.
- Stato persistente in un JSON locale (ultimo login rilevato, ultimo successo, conteggi) per sapere sempre «a che punto siamo» senza chiedere all'utente.

### 2. MCP server `instagram-saved` per LIA
- Espone i tool: `ig_session_status`, `ig_download_saved`, `ig_push_phone` (wrapping del modulo, parametri tipizzati, errori onesti e strutturati).
- Registralo nel registry MCP di LIA in modo che compaia in `GET /api/mcp/servers` e i tool in `GET /api/mcp/tools/instagram-saved` (trova tu come sono registrati gli altri server; se serve riavvio per registrarlo, DICHIARALO nel report: il riavvio lo fa l'orchestratore, tu non riavviare mai la porta 5000).

### 3. Istruzioni «ultimo login» per l'utente (nel report, passo-passo)
Comando esatto da terminale, cosa aspettarsi (eventuale challenge in app), dopo cosa succede da solo (status check → download tranche → push telefono → verifica conteggi).

## Vincoli
- Mai `--password`, mai login automatizzati, mai cookie scritti a mano da noi: si usa SOLO il sessionfile creato dal login interattivo utente.
- UN tentativo per run; su 401/«please wait»/«Login required»: STOP, dichiara blocco e attesa consigliata. Niente loop aggressivi (rischio ban account).
- Mai media su OMEGA; staging solo `/Users/apple/Desktop/LIA/tmp/ig_saved_staging/`; MAI riavviare/killare server porta 5000; processi altrui intoccati.
- Test: unit test del modulo con mock (sessione valida/scaduta, blocco rate-limit, push con conteggi) + prova reale SOLO di `session_status` sullo stato attuale (atteso: non valida, va dichiarato come prova onesta). Suite dichiarata nel report con conteggi.

## Report
`/Users/apple/Desktop/LIA/.handoffs/IG-KEEPER-report.md`: ricerca GitHub (fonti + impatto), file creati file:linea o path, tool MCP registrati (prova: output di /api/mcp/tools/instagram-saved o dichiarazione riavvio necessario), esito test, istruzioni ultimo login. Italiano, prove reali, niente emoji, nessun segreto.
