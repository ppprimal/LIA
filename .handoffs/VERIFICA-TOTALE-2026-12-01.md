# Verifica totale 2026-12-01 — Instagram, telefono, GitHub, harness e tool LIA

Orchestratore: sessione Muse (questa). Metodo: prove dal vivo su API LIA
(porta 5000/5001), `adb`, `gh`, `graphify`, conteggi reali su file/SQLite.
Nessun file media cancellato o spostato in questa verifica.

## 1. Instagram — stato reale

| Dove | Cosa c'e | Prova |
|---|---|---|
| Telefono (storico, 21 ott) | `/sdcard/Movies/ArchivioSocial/InstagramSaved/`: 849 post, 3.054 file (Instaloader) | report indagine 2026-11-21 |
| Telefono (notte 1 dic) | Spostati in `/storage/emulated/0/Instagram/`: **3.366 file** con `.nomedia` (nascosti dalla Galleria); galleria ripulita | [NOTTE-2026-12-01-report.md](/Users/apple/Desktop/LIA/.handoffs/NOTTE-2026-12-01-report.md) |
| Telefono (ora) | **Non verificabile: `adb devices` vuoto** — telefono scollegato | prova di questa sessione |
| Mac, indice post | SQLite vero: `~/Library/Application Support/LIA/ig_saved.sqlite` = **1.126 post** (818 video, 288 caroselli, 20 immagini), ultimo post 2026-11-29 | `python3 tools/ig_keeper/ig_index.py stats` |
| Mac, sorgente | `tools/ig_keeper/tmp/ig_saved.jsonl` = 1.129 righe, 819 `video_url` | conteggio di questa sessione |
| Mac, media nuovi | `tools/ig_keeper/tmp/ig_new_media/`: **55 file, 565 MB** (38 mp4 + 17 jpg) | `du`/`ls` di questa sessione |
| Mac, mancanti | `ig_missing.jsonl`: 56 post, 38 con `video_url` ancora da scaricare | conteggio di questa sessione |
| OMEGA | `LIA_INSTAGRAM_EXPORT/`: `media/` **vuota (0 B)**, `screenshot/` 30 file (8 MB), `note/` solo 4 Markdown, `stato_salvati.json` fermo al 25 nov (19 processati / 19 in coda) | `ls`/`du` di questa sessione |
| Trappola | `tools/ig_keeper/ig_saved.sqlite` = **0 byte** (placeholder vuoto): chi lo legge crede che l'indice non esista | `ls -la` di questa sessione |

Sessione Instagram: l'MCP `instagram-saved` (`ig_session_status`, provato ora)
risponde `valida: true — salvati accessibili come palumb_boss` tramite cookie
Chrome (`ig_web_saved.py`). La sessione Instaloader storica resta invece
scaduta/bloccata (`401 Please wait a few minutes`, `feedback_required` sul
feed salvati): il download funziona per singoli Reel via cookie/yt-dlp, non
in blocco dal feed. Vedi [CHROMA-AUDIT-2026-12-01.md](/Users/apple/Desktop/LIA/.handoffs/CHROMA-AUDIT-2026-12-01.md) e collezione Chroma `instagram_methods` (1 doc).

Screenshot IA sparsi: sul Mac risultano solo screenshot di lavoro in Desktop
(3 file) e i 30 screenshot IG gia in OMEGA. Gli screenshot sul telefono
(cartelle Screenshots/DCIM) **non sono verificabili ne spostabili finche il
telefono non e collegato via adb**: e il primo passo della delega.

## 2. App LIA sul telefono — perche non la vedi

Non esiste un'app nativa installata: esiste una **PWA** (`frontend/mobile/`,
mini-server su porta 5001) piu l'interfaccia completa servita dal backend.

Prove di questa sessione:

- `http://127.0.0.1:5001/mobile/` -> 200; `http://127.0.0.1:5000/mobile/` -> 200.
- Tunnel Cloudflare attivo: `https://parties-situations-words-plenty.trycloudflare.com/mobile/` -> 200 (URL volatile, cambia a ogni riavvio del tunnel).
- Tailscale: Mac `100.119.3.18`, telefono Xiaomi 15T `100.64.244.106` gia in tailnet.
- Attenzione: il backend 5000 ascolta solo su `127.0.0.1`; fuori casa via
  Tailscale funziona la **5001**, via tunnel la **5000/mobile/**.

Motivo per cui non la trovi sul telefono: la PWA non risulta installata nella
schermata Home (va aperta l'URL in Chrome e usato "Installa app / Aggiungi a
schermata Home"); con telefono scollegato da adb non e stato possibile
installarla/verificarla da qui. Il report notte conferma che il 1 dic era
stata aperta in Chrome e rispondeva, ma un'apertura in Chrome non lascia
un'icona permanente.

## 3. Valutazione GitHub

Autenticazione: `gh` da terminale OK (account `ppprimal`). **Il repo LIA non
ha nessun remote** (`git remote -v` vuoto, 1 solo commit baseline `dae1561`,
working tree molto sporco): su GitHub non esiste ancora una copia di LIA.

Repo citati nelle caption dei salvati (10 repo unici su 1.129 post; le
caption con link sono solo 15): tutti vivi e attivi a nov-dic 2026.
Stelle indicative: `heygen-com/hyperframes` 93k, `HKUDS/Vibe-Trading` 39k,
`anil-matcha/open-generative-ai` 37k, `Fincept-Corporation/FinceptTerminal`
34k, `FareedKhan-dev/kimi-k3-in-c` 12,8k, `jo-inc/camofox-browser` 12,5k,
`AgriciDaniel/claude-ads` 11,4k, `pocket-id/pocket-id` 10,5k,
`humanlayer/skills` 6k. Downloader: `yt-dlp/yt-dlp` 211k (aggiornato oggi),
`mikf/gallery-dl` 20,7k, `instaloader/instaloader` 14k (MIT, push 29 nov).

Conclusione: i repo dei post sono quasi tutti progetti reali e mantenuti;
il valore sta nel registrarli nell'indice (repo estratto dalla caption)
invece di clonare tutto. Clonare solo su richiesta esplicita per un repo.

## 4. Strategia di salvataggio — decisione

Ne video soli, ne solo Markdown, ne solo Chroma. **Ibrida a 3 livelli,
senza cancellare nulla in questa fase:**

| Livello | Ruolo | Stato |
|---|---|---|
| SQLite (`ig_index.py`, gia esiste) | Registro/fonte di verita: shortcode, autore, caption, date, tipo, URL media, percorso file, hash, repo GitHub, stato nota/trascrizione | 1.126 post, da estendere con colonne media/hash/repo/stato |
| Markdown per post | Conoscenza leggibile e riusabile: caption + analisi + repo + trascrizione/OCR; e cio che libera spazio domani | Solo 4 su OMEGA: da generare per tutti |
| ChromaDB `vault_instagram` | Ricerca semantica **solo sul testo** (caption + nota + trascrizione). Mai video dentro Chroma | 26 doc su 1.126: da ingerire tutti i testi |
| Video | Master su OMEGA `LIA_INSTAGRAM_EXPORT/media/` + copia telefono in cartella unica `/sdcard/Instagram/` (destinazione gia in `ig_keeper.py`: `PHOTOS_DIR=/sdcard/Instagram`) | OMEGA media vuota; 55 file nuovi solo in staging Mac |

Regola spazio: un video si puo cancellare da un supporto solo dopo
(1) nota Markdown completa, (2) trascrizione in Chroma, (3) hash verificato
su almeno un altro supporto. In questa delega **non si cancella nulla**:
si produce l'inventario che rende la cancellazione futura sicura.

YouTube: stesso schema (tabella/collezione separata `vault_youtube`),
sorgente playlist Salvati/Guarda piu tardi. Nessun Takeout trovato su disco;
esiste solo `database_vault/ingest_youtube.py` e una collezione di test
(2 doc). La delega tenta l'enumerazione via yt-dlp con cookie Chrome e, se
bloccata, dichiara il gate esatto (Google Takeout) senza insistere.

## 5. Harness e catena tool — verifica totale

Pipeline dichiarata (audit + codice): Nemotron (amministratore) -> Stage 0
(Chroma/Graphify) -> LangGraph sceglie gli MCP -> harness da
`backend/harness/registry.json` -> code-mode compone le chiamate MCP.

| Componente | Esito prova dal vivo | Dettaglio |
|---|---|---|
| Backend LIA | OK ma duplicato | **Due processi `server.js`** attivi (oltre a Electron e a un `npm test` in corso dalle 03:15 non lanciato da questa sessione); `/api/health` non esiste (404 Express) |
| Stage 0 / ChromaDB | OK | `/api/stage0/route` su prompt Instagram: ritorna eventi/sessioni/grafo pertinenti; `/api/db/status`: 4 store, 18 collezioni, 33.319 doc. `vault_instagram` 26, `instagram_methods` 1, `vault_lessico` 0 (da rimuovere), collezioni `*_test` in produzione |
| Graphify | Funziona, **grafo vecchio** | CLI `graphify explain/path` OK: `graph.json` 2.457 nodi / 3.505 archi, ma costruito il 23 nov sul commit baseline `dae1561`: non include tutte le modifiche non committate successive. `vault_graphify` 2.669 doc allineata al vecchio grafo |
| LangGraph | OK | `POST /api/langgraph/mcp-evaluate` (parametro `prompt`, non `task`): valuta 34 server, sceglie `firecrawl, github, exa, filesystem` per un task di ricerca. Test mirati in suite |
| MCP GitHub | **ROTTO** | `search_repositories` via `/api/mcp/call` -> `Authentication Failed: Bad credentials`. Il token inline in `~/.config/opencode/opencode.json` (sezione MCP github) e scaduto/revocato; `gh` da terminale usa un altro token (keyring) e funziona. Fix: nuovo PAT dell'utente o allineamento token — azione utente, mai delegare segreti all'agente |
| Exa | OK | `web_search_exa` risponde con risultati reali |
| Firecrawl | OK | `firecrawl_search` risponde `success: true` |
| Code Mode | OK | `POST /api/mcp/code-mode` con `servers:[filesystem]` -> `ok: true` |
| MCP instagram-saved | OK (cookie) | `ig_session_status` valida ora; 12 tool esposti |
| Harness registry | OK con note | 9 harness dichiarati; `vscode`/`antigravity` puntano a comandi IDE deboli, `copilot` richiede login. OpenCode e il percorso reale usato dai task |
| Task queue storica | Dichiarazioni da correggere | `tq_2` dice "ig_saved.sqlite circa 1126 post" ma il file in `tools/ig_keeper` e 0 byte (il vero DB e in Application Support); `tq_3` app telefono "completata" ma nessuna icona installata sul telefono |

Sicurezza (segnalazione, nessuna modifica fatta): in
`~/.config/opencode/opencode.json` ci sono chiavi API in chiaro nelle
sezioni MCP (il report le mostra redatte). Valutare lo spostamento in file
di credenziali separati come gia fatto per altri provider.

## 6. Blocchi esatti (azioni utente)

1. **Telefono**: collegare lo Xiaomi via USB/adb (ora `adb devices` e vuoto)
   per verifica cartella unica, spostamento screenshot IA e installazione PWA.
2. **GitHub MCP**: rigenerare il PAT usato dall'MCP github (quello attuale
   da Bad credentials); `gh` CLI non e toccato.
3. **Instagram feed salvati in blocco**: resta il gate sessione
   (`instaloader --login palumb_boss :saved` da terminale utente oppure
   attesa sblocco); i singoli Reel via cookie Chrome funzionano.
4. **YouTube**: se yt-dlp con cookie Chrome non elenca Guarda piu tardi,
   serve export Google Takeout dell'utente.

## 7. Delega attivata

Brief: [DELEGA-LOOP-IG-YT-2026-12-01-brief.md](/Users/apple/Desktop/LIA/.handoffs/DELEGA-LOOP-IG-YT-2026-12-01-brief.md).
Inviata a LIA via `POST /api/task` (sessione `loop-ig-yt-20261201`),
vincolo assoluto: nessuna cancellazione, nessuno spostamento irreversibile,
report finale in `.handoffs/DELEGA-LOOP-IG-YT-2026-12-01-report.md`.

## 8. Addendum YouTube (scoperto dopo la delega)

In `~/Downloads/archivio_social/youtube/`: `transcript_status.jsonl` con
302 video tentati, 259 trascrizioni ok (558 file in `transcripts/`), 43
errori (sottotitoli assenti). In `~/Downloads/archivio_social/state/` i
manifest IG da 849 righe (copia Mac del telefono). La cartella
`~/Downloads/WatchLater` e vuota. Per YouTube quindi il metodo
"trascrizione prima, video dopo" e gia dimostrato: mancano
indicizzazione Chroma/SQLite e aggiornamento playlist. Addendum per LIA:
`.handoffs/DELEGA-LOOP-IG-YT-2026-12-01-addendum.md`.

## 9. Esito delega e tranche orchestrata

Delega LIA (`loop-ig-yt-20261201`): 2 invii, entrambi falliti senza lavoro
svolto. Catena osservata: Stage 0 timeout 20s -> fallback opencode ->
modelli Zen/NVIDIA in rate limit (beam-free, Nemotron, flint-40b) ->
fallback Aider/NVIDIA che risponde senza accesso al terminale ("task non
eseguito"). Report LIA non creato. La delega va reinviata quando i modelli
tornano disponibili; il brief resta valido.

Tranche eseguita dall'orchestratore (script `/tmp/lia_ig_tranche1.py`,
deterministica, nessuna cancellazione): 20 note Markdown create in
`LIA_INSTAGRAM_EXPORT/note/` (totale 24 con le 4 storiche) e Chroma
`vault_instagram` da 26 a 46 documenti, embedding locali
`embeddinggemma-2:740m`. Restano ~1.102 post da convertire in note: e il
lavoro del loop appena LIA torna operativa.

## 10. Chiusura loop lato Mac (conteggi finali verificati)

Terzo invio delega a LIA: fallito come i precedenti (rate limit modelli,
fallback senza esecuzione). Il loop e stato quindi completato
dall'orchestratore con script deterministici (`/tmp/lia_loop_full.py`,
`/tmp/lia_yt_finish.py`), nessuna cancellazione:

- Instagram: **1.126/1.126 post con nota Markdown** in
  `LIA_INSTAGRAM_EXPORT/note/` (esclusi i file AppleDouble `._*`),
  SQLite aggiornato (colonne media_path, media_sha256, github_repo,
  nota_md, in_chroma): 1.126 in Chroma, 50 con media locale collegato,
  5 con repo GitHub estratto dalla caption (altri repo sono citati solo
  nel testo libero). Media locali: 55 file, 55 hash unici, **zero duplicati**.
- Chroma: `vault_instagram` **1.152** documenti (26 storici + 1.126 note),
  query semantica di prova riuscita.
- YouTube: **259/259 trascrizioni indicizzate**: note Markdown in
  `LIA_YOUTUBE_EXPORT/note/`, tabella SQLite `yt_posts` (259, tutti
  in_chroma), collezione nuova `vault_youtube` **259** documenti, query
  semantica di prova riuscita. I 43 video senza sottotitoli restano
  `bloccati: no_transcript`, non ritentati.
- Restano bloccati e NON eseguiti: spostamento screenshot IA e push sul
  telefono (adb scollegato), download in blocco dei salvati Instagram
  (gate login utente), titoli/canali YouTube (mancano nell'archivio
  locale: servono enumerazione playlist con cookie o Google Takeout),
  trascrizioni dei video Instagram (note marcate `da_trascrivere`).


## Esito finale deleghe T1-T7 (2026-12-01 sera)

Report operativo completo: `.handoffs/DELEGA-RISOLUZIONE-2026-12-01-report.md` (sezioni T1-T7 più correzioni orchestratore).

- T1 telefono/Instagram: 23 file spostati da Download in `/sdcard/Instagram/` (3.366 → 3.377), nessuna cancellazione.
- T2 PWA: URL funzionanti `http://100.119.3.18:5001/mobile/` (Tailscale) e `http://192.168.1.112:5001/mobile/` (LAN); installazione come icona resta azione manuale dell'utente, non dichiarata installata.
- T3 Instagram media: 1.126 post (818 video, 288 caroselli, 20 immagini), 50 con media, 1.076 mancanti; download bloccato da HTTP 403 su URL firmate scadute e sessione non valida: serve sessione browser valida dell'utente, nessun login automatizzato.
- T4 trascrizioni Instagram: 38 video locali senza trascrizione; Whisper non installato: 0 trascrizioni.
- T5 YouTube: 294 video (259 con sottotitoli, 38 senza); recupero yt-dlp bloccato (sottotitoli disabilitati, HTTP 429/IP bloccato, members-only): 0 recuperate, nessun video scaricato.
- T6 Graphify: step pre-task verificato negli eventi; grafo 25.347 nodi / 26.662 archi; explain funzionante.
- T7 tool: ChromaDB OK (50.566 documenti), MCP GitHub OK, Exa OK, Firecrawl OK, instagram-saved risponde ma sessione non valida senza browser Playwright; code-mode riparato dopo la tranche; LangGraph mcp-evaluate esistente ma intermittente.
- Archiviazione consigliata (invariata): SQLite fonte di verità, una nota Markdown per post/video, ChromaDB solo testi/trascrizioni, master video su OMEGA e copia telefono: nessuna cancellazione finché mancano trascrizione e copia verificata con hash su secondo supporto.

Blocchi che richiedono l'utente: sessione Instagram valida (cookie browser) per T3; installazione Whisper per T4; installazione icona PWA; spazio disco (volume dati quasi pieno, database OpenCode 4,2 GB in crescita).
