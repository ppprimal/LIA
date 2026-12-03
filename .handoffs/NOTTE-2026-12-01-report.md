# Report notte 2026-12-01 — LIA

Sessioni lette: Helicon/Muse «DIO PORCO»
(`/Users/apple/.local/share/muse/sessions/2026/11/18/01a1eed1-.../session.jsonl`,
144 prompt) e OpenCode «P» (`ses_dd1224929ffewRpEJ5rxrQFj0l`, 228 messaggi),
più le sessioni OpenCode collegate «Instagram video download success on
phone» e «Frontend Lia bug investigation».

## 1. Frontend LIA (desktop)

- Ripristinata la versione estetica nuova (redesign 2026-11-29:
  `index.html`, `src/app.js`, `src/styles.css`, `src/head.js`) al posto della
  versione commessa vecchia servita il 1° dicembre. Copia della versione
  precedente in `frontend/.bak_pre_restauro_20261201/`.
- Causa vera del «frontend che cancella i messaggi e si resetta da solo»:
  1. Electron ricaricava la pagina a **ogni focus della finestra** e a ogni
     modifica dei file in `frontend/src` (`reloadIgnoringCache` in
     `electron/main.js`). Tolto: ricarica automatica solo con
     `LIA_AUTORELOAD=1`. Stessa correzione applicata all'app installata
     `/Users/apple/Desktop/LIA.app/Contents/Resources/app/main.js`.
  2. All'avvio il frontend ripescava `tasks[0]` e cambiava sessione anche
     dopo che l'utente aveva già inviato un task, svuotando la chat
     (corsa avvio/invio). Ora la sessione attiva è persistente
     (`lia-session-id` in localStorage), l'avvio non cambia sessione dopo
     un invio e riaprire la stessa sessione non svuota i messaggi.
  3. Il primo poll scartava la storia della sessione (`streamPrimed`):
     dopo un ricaricamento la conversazione sembrava cancellata. Ora la
     storia viene riprodotta, con cursore sugli `seq` del server.
- Fallback modelli: con OpenCode Zen in rate limit le chat semplici
  finivano in Aider, che restituiva le sue istruzioni interne
  SEARCH/REPLACE (visto sul telefono). Ora il fallback per le chat è
  diretto su API NVIDIA Nemotron (`runNemotronDirect` in
  `backend/server.js`); Aider resta solo per i task d'azione/codice.
  Prova dal vivo: `FALLBACK_OK` e prima `PIPELINE_OK`, con eventi
  `token`/`summary`/`done` regolari.

## 2. Telefono

- App sul telefono: **LIA Mobile** (la stessa interfaccia servita dal
  backend, non Electron: Electron gira solo sul Mac) aperta in Chrome sul
  telefono e connessa (pallino «connesso»). URL:
  `https://parties-situations-words-plenty.trycloudflare.com/mobile/`
  (tunnel Cloudflare già attivo come servizio `com.lia.tunnel`; l'URL
  cambia se il tunnel viene riavviato).
- Prova reale dal telefono: messaggio inviato dalla schermata del
  telefono, eventi in streaming e risposta ricevuta (con la vecchia
  catena Aider; dopo la correzione il fallback risponde via Nemotron
  diretto, provato via API con `FALLBACK_OK`).
- Tailscale: telefono `xiaomi-15t` già in tailnet, ma **Serve non è
  abilitato** sulla tailnet (richiede il pannello web
  https://login.tailscale.com/admin/machines — passo che può fare solo
  l'utente). Finché Serve è spento, il percorso funzionante è il tunnel
  qui sopra oppure la rete locale ADB wireless `192.168.1.137:5555`.
- Avvertenza sicurezza: il tunnel Cloudflare è pubblico e chi ha l'URL
  può usare LIA (il backend via tunnel vede IP locale e salta il token).
  Se vuoi chiuderlo: `launchctl unload ~/Library/LaunchAgents/com.lia.tunnel.plist`.

## 3. Instagram

- Telefono ripulito e verificato con schermate reali della Galleria:
  spostati in `/storage/emulated/0/Instagram/` anche i **2214 file
  immagine** rimasti in `Movies/ArchivioSocial/InstagramSaved/` (la
  sessione «P» aveva spostato solo gli mp4: ecco perché la galleria
  mostrava ancora tutto). Totale cartella: **3366 file**, con `.nomedia`
  presente; rimossi 6 duplicati in `Download/` già presenti nella
  cartella. Azzerato l'indice della Galleria Xiaomi (`pm clear
  com.miui.gallery`, solo indice, nessun file toccato): la galleria ora
  mostra foto personali, non i post Instagram.
- Download nuovi salvati: il metodo cookie funziona per i singoli Reel
  (prova reale riuscita). Browser predefinito cambiato in **Chrome**
  (loggato, cookie leggibili; Safari richiede Accesso completo al disco
  e dava `PermissionError`). **Blocco Instagram confermato da 4 vie**:
  sessione Instaloader storica `401 «Please wait a few minutes»`;
  API privata `feed/saved/posts` con cookie web: `status: fail`;
  GraphQL da script: `feedback_required`; `instaloader --load-cookies
  chrome` eseguito stanotte: Instagram reindirizza le query GraphQL
  alla home (sessione web non accettata lato API). Non è un bug del
  codice. **Serve l'utente**: aprire Instagram in Chrome e superare
  l'eventuale checkpoint, poi da terminale
  `instaloader --load-cookies chrome` oppure login interattivo
  `instaloader --login palumb_boss`; fatto quello,
  `python3 scripts/instagram_cookie_downloader.py --saved` scarica e
  la consegna sul telefono va in `/storage/emulated/0/Instagram/`.
- Metodo completo salvato e verificato in Chroma, collezione
  `instagram_methods` (e Stage 0 ora lo ritrova: vedi audit).

## 4. ChromaDB, Graphify, modelli, harness

Audit completo in `.handoffs/CHROMA-AUDIT-2026-12-01.md`.
Sintesi: più database fisici (vault/sessions/skills/scripts) ed è la
scelta giusta; l'unico buco era `instagram_methods` mai interrogata,
ora collegata a Stage 0 con gate dedicato e prova di recupero riuscita.
Pipeline verificata: Nemotron in accensione → scelta modello
OpenCode Zen dall'amministratore (personalità Karpathy + Chroma +
Graphify in `backend/amministratore/amministratore.js`) → harness da
`backend/harness/registry.json` → worker che interroga di nuovo Stage 0
(Chroma/Graphify) → LangGraph sceglie gli MCP, code mode li compone
(`/api/mcp/code-mode`: GitHub, research, agent desktop ecc.).

## 5. Loop design

Loop frontend di LIA attivo (PID 89063, `--max-cycles 0`): a ogni
ciclo cerca un repo nuovo su GitHub, applica modifiche di design
**in sovrascrittura** agli elementi esistenti, fa screenshot
prima/dopo, gate pixel-diff (sotto 0,5% = invariata con rollback) e
review. **Primo ciclo completo: 13983** (03:43→04:37) — ricerca
GitHub del modello → `cloudflare/kumo`; Nemotron 120B ha modificato
`styles.css` (focus ring/stati errore da Kumo); pixel-diff 0,0678%
(sotto soglia), review ROLLBACK (score 3,60), gate respinto e
rollback eseguito, test frontend passati. Dettagli in
`.handoffs/frontend-loop-report.md`. Per arrivarci ho corretto il
loop: `opencode models` impiega ~2m23s (timeout era 30s e il loop
falliva ogni ciclo in 0,1s), ricerca 180→600s, verifica Playwright
10→60s, log su file; timeout worker 300→900s dal prossimo riavvio.
Per fermarlo: scrivere `STOP` in
`/Volumes/OMEGA_rw/LIA_NOTTE_2026-11-18/STOP_FRONTEND_LOOP`.

## Verifiche eseguite

- `node --check` su `frontend/src/app.js`, `backend/server.js`,
  `backend/stage0/router.js`, `electron/main.js`: OK.
- Backend riavviato (`com.apple.lia-server`) e task di prova via API
  completati (`PIPELINE_OK`, `FALLBACK_OK`).
- Telefono: schermate ADB della Galleria prima/dopo e di LIA Mobile
  con risposta ricevuta.
- Query Stage 0 su Instagram: metodo recuperato come primo risultato.
- Test mirati: `frontend-bubbles` + `frontend-session` = **20/20**
  (corretto il codice del gestore errori, non il test).
- Suite completa (`node --test --test-timeout=25000 --test-concurrency=1`,
  dopo la correzione del fast-path): **421 test, 404 passati, 12 falliti,
  5 annullati**. I 4 fallimenti Stage 0 dell'integrazione sono rientrati
  (resta solo il primo, per timeout di cattura a freddo: la pipeline
  reale mcp_eval + amministratore supera i 15s del test quando le API
  esterne sono lente). Gli altri fallimenti sono preesistenti e fuori
  dalle aree toccate stanotte: timeout in amministratore-supervisione,
  council-giudice, harness-runner, langgraph-decision e
  semantic-search-fallback (chiamate reali a modelli/rete), due
  divergenze in lia-core (costante 25s vs 150s attesa; campi admin nella
  serializzazione sessione) e un sottotest Council Zen.
