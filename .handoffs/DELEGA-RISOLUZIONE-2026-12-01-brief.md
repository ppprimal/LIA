# Delega LIA — Risoluzione completa (2026-12-01, brief corretto)

Sei LIA. L'orchestratore ha corretto la TUA architettura, non il lavoro operativo:
il lavoro operativo lo fai TU, in tranche piccole e verificabili.

## Correzioni architettura già applicate dall'orchestratore (non rifarle)
1. MCP GitHub: il registro `~/.cora/mcp_servers.json` conteneva un token vecchio
   (diverso da quello valido in `~/.config/opencode/.github_token` = token `gh`).
   Allineato. Ora `search_repositories` via MCP risponde: usalo pure.
2. Timeout primo output OpenCode portato da 30s a 120s: con contesto ampio ogni
   modello veniva ucciso prima del primo token. Ora hai tempo reale.
3. Timeout Stage 0 portato da 20s a 90s (il bridge Python ha timeout 90s).
4. Fallback azioni: prima cadevi su Aider, che NON ha shell e rispondeva senza
   eseguire. Ora le azioni cadono su OpenCode forzato Nemotron NVIDIA 120B.
   Nemotron via API NVIDIA è sano (misurato ~1s): se fallisci, il motivo è un
   altro e va dichiarato con l'errore esatto, mai "non posso".

## Perché hai sbagliato nelle deleghe precedenti (impara)
- Accettavi tranche enormi in un unico task e morivi in timeout senza report.
- Cadevi su Aider per azioni con shell: Aider è un editor git, non esegue comandi.
- Non scrivevi il report finale: un task senza report scritto è un task fallito.

## Regole dure
- Rispondi sempre in italiano, niente emoji.
- NON cancellare nulla. NON riavviare il server porta 5000. NON toccare il loop
  frontend attivo. Mai password/login automatizzati o cookie scritti a mano.
- Ogni tranche: esegui, verifica con conteggi reali, scrivi esito nel report
  `.handoffs/DELEGA-RISOLUZIONE-2026-12-01-report.md` (append). Se una tranche
  fallisce, scrivi errore esatto e comando che l'ha prodotto, poi prosegui.

## Tranche (una per task, in ordine)
T1 TELEFONO: `adb devices` deve mostrare il device. Verifica `/sdcard/Instagram/`
   (attesi ~3.366 file), elenca cartelle telefono con media IA/Instagram fuori
   posto (screenshot inclusi), sposta SOLO i file chiaramente Instagram/IA in
   `/sdcard/Instagram/` con `adb shell mv` (mai cancellare), riconta prima/dopo.
T2 APP TELEFONO: verifica PWA su porta 5001 percorso `/mobile/` e tunnel/Tailscale;
   dai all'utente l'URL esatto funzionante e i passi per installarla come icona
   (installazione icona è azione utente: non dichiararla fatta se non verificata).
T3 INSTAGRAM MEDIA: confronta SQLite `~/Library/Application Support/LIA/ig_saved.sqlite`
   (1.126 post) con media locali e telefono; scarica SOLO i mancanti con gli
   strumenti esistenti (`tools/ig_keeper/`), push su telefono con dedup per hash.
   Bulk feed bloccato da Instagram: se serve login, dichiara il blocco esatto.
T4 TRASCRIZIONI IG: per i media video locali senza trascrizione, genera
   trascrizione (Whisper locale se disponibile) e aggiorna nota Markdown +
   `vault_instagram` in ChromaDB. Tranche da 20 video, conteggi a ogni passo.
T5 YOUTUBE: elenca archivio `~/Downloads/archivio_social/youtube/` e note in
   `/Volumes/OMEGA_rw/LIA_YOUTUBE_EXPORT/note` (259 fatte, 43 senza sottotitoli);
   per i 43 prova recupero trascrizione alternativo (yt-dlp auto-subs), aggiorna
   `vault_youtube`. NON scaricare video nuovi senza playlist/Takeout utente:
   se manca, dichiara cosa serve.
T6 GRAPHIFY: aggiorna il grafo (`graphify` CLI) sul codice attuale — il grafo è
   fermo al 2026-11-23 — poi verifica con `graphify explain` su un nodo reale e
   riporta data e conteggio nodi/archi prima/dopo.
T7 TOOL: verifica dal vivo e riporta esito per: ChromaDB (conteggi collezioni),
   LangGraph `mcp-evaluate`, MCP GitHub `search_repositories`, Exa search,
   Firecrawl, code-mode (script `return 1+1` con campo `script`), MCP
   instagram-saved. Tabella tool/stato/evidenza nel report.

## Consegna
Report unico append in `.handoffs/DELEGA-RISOLUZIONE-2026-12-01-report.md`:
per ogni tranche stato, conteggi reali, blocchi esatti. Niente dichiarazioni
senza verifica eseguita.
