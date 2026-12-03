# Brief delega loop — Instagram + YouTube salvati (2026-12-01)

Delegato: LIA (harness opencode). Orchestratore/verificatore: sessione Muse.
Verifica di riferimento: `.handoffs/VERIFICA-TOTALE-2026-12-01.md` (leggerla prima).

## Vincoli assoluti

- NON cancellare nulla: nessun file video, foto, nota o record. Nessuna
  cancellazione proposta come "gia fatta": al massimo elenca candidati.
- NON riavviare/killare il server LIA porta 5000, NON toccare i loop gia
  attivi (frontend loop PID esistente), NON toccare `frontend/` principale.
- Mai password, login automatizzati o cookie scritti a mano. I cookie Chrome
  si usano solo tramite gli strumenti gia esistenti (`ig_web_saved.py`,
  MCP `instagram-saved`, yt-dlp `--cookies-from-browser chrome` in sola lettura).
- Telefono: ora `adb devices` e vuoto. Se resta vuoto, fai tutto il lavoro
  lato Mac/OMEGA e dichiara il blocco telefono con i comandi esatti pronti.
- Lavora in tranche piccole e verificabili; a ogni tranche aggiorna il report.

## Strategia decisa (non ridiscuterla, eseguila)

SQLite = fonte di verita; Markdown per post = conoscenza leggibile;
ChromaDB = solo testo (caption+nota+trascrizione), mai video;
video = master su OMEGA + copia telefono in `/sdcard/Instagram/`.

## Fase 1 — Instagram, inventario e indice (Mac)

1. Fonte: `tools/ig_keeper/tmp/ig_saved.jsonl` (1.129) e DB vero
   `~/Library/Application Support/LIA/ig_saved.sqlite` (1.126 post).
   Attenzione: `tools/ig_keeper/ig_saved.sqlite` e un placeholder da 0 byte:
   non usarlo e segnalarlo nel report.
2. Estendi/usa `tools/ig_keeper/ig_index.py`: per ogni post registra code,
   owner, caption, data, tipo, video_url, eventuale file locale
   (`tools/ig_keeper/tmp/ig_new_media/`), hash sha256 del file se presente,
   repo GitHub estratto dalla caption (regex `github.com/owner/repo`), stato
   (`media: presente/mancante`, `nota: si/no`, `chroma: si/no`).
3. Scarica SOLO i media mancanti gia elencati in
   `tools/ig_keeper/tmp/ig_missing.jsonl` (56 post, 38 con video_url) usando
   il metodo cookie gia verificato (collezione Chroma `instagram_methods`),
   in tranche da 10 con pausa; su 401/blocco: STOP e dichiara il blocco.
   Staging su disco interno Mac, poi copia (non spostamento) su OMEGA
   `/Volumes/OMEGA_rw/LIA_INSTAGRAM_EXPORT/media/` con nome `<code>.<ext>`.
   Non riscaricare cio che esiste gia (dedup per code + hash).

## Fase 2 — Note Markdown e Chroma (loop)

1. In loop per tranche da 20 post: genera la nota Markdown in
   `/Volumes/OMEGA_rw/LIA_INSTAGRAM_EXPORT/note/<code>.md` sul modello delle
   4 esistenti (permalink, autore, data, caption, analisi breve con temi,
   repo GitHub se presente, percorso media) partendo da caption/metadati
   SQLite. Per i video locali, se esiste gia uno strumento di trascrizione
   nel repo usalo; altrimenti lascia sezione `## Trascrizione` vuota con
   stato `da_trascrivere` (non inventare contenuti non osservati).
2. Ingerisci in Chroma collezione `vault_instagram` (store
   `database_vault/chroma`, pattern di `database_vault/ingest_instagram.py`)
   SOLO il testo: caption + nota + repo. Marca `chroma: si` in SQLite.
3. Screenshot OMEGA: i 30 file in `LIA_INSTAGRAM_EXPORT/screenshot/` devono
   risultare collegati alla nota del loro code; elenca quelli orfani.

## Fase 3 — Telefono (solo se adb connesso)

1. `adb devices`; inventario `/sdcard/Instagram/` (cartella unica attesa),
   `/sdcard/Movies/ArchivioSocial/InstagramSaved/`,
   `/sdcard/Pictures/Screenshots/`, `/sdcard/DCIM/Screenshots/`.
2. Sposta in `/sdcard/Instagram/` SOLO gli screenshot chiaramente Instagram
   o IA (nome con shortcode IG o screenshot dell'app IG): prima elenco nel
   report, poi spostamento, poi verifica conteggi prima/dopo. Nel dubbio: non spostare, elenca.
3. `adb push` dei media nuovi in `/sdcard/Instagram/` con dedup per nome;
   verifica `adb shell ls | wc -l` prima/dopo.
4. App LIA: apri sul telefono (adb/Chrome) l'URL PWA funzionante
   (`http://127.0.0.1:5001/mobile/` via `adb reverse`, oppure URL tunnel /
   Tailscale `100.119.3.18:5001`) e lascia istruzioni "Installa app" nel
   report; fai screenshot di prova e salvalo in `.handoffs/`.

## Fase 4 — YouTube salvati / Guarda piu tardi

1. Cerca un Google Takeout locale (Desktop, Download, OMEGA); se assente,
   tenta UNA enumerazione con `yt-dlp --cookies-from-browser chrome
   --flat-playlist` sulla playlist Watch Later / Salvati in sola lettura.
2. Se l'enumerazione riesce: salva l'elenco (id, titolo, canale, data, URL)
   in `tools/yt_keeper/yt_saved.jsonl` (crea la cartella), costruisci indice
   SQLite (stesso DB, tabella `yt_posts` o DB dedicato dichiarato nel report)
   e note Markdown in `/Volumes/OMEGA_rw/LIA_INSTAGRAM_EXPORT/../LIA_YOUTUBE_EXPORT/note/`
   solo se la cartella e scrivibile, altrimenti in `tools/yt_keeper/note/`.
   NON scaricare i video YouTube in questa fase: solo metadati + note.
3. Se bloccata (login/Takeout): STOP, dichiara il gate esatto con il singolo
   passo utente (export Google Takeout) e il comando da rilanciare dopo.

## Fase 5 — Report obbligatorio

Scrivi `.handoffs/DELEGA-LOOP-IG-YT-2026-12-01-report.md` con: conteggi
reali per fase (post indicizzati, media scaricati/già presenti/bloccati,
note create, doc Chroma aggiunti, file telefono per cartella), blocchi
esatti con singolo passo utente, file creati/modificati, e l'elenco
"candidati a liberare spazio" (duplicati per hash) SENZA cancellarli.
Rispondi in italiano, niente emoji, mai segreti nel report.
