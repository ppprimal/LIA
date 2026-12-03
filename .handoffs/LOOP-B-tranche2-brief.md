# Brief LIA — Loop B tranche 2 (lettura completa, batch da 5, checkpoint a ogni post)

## Stato verificato dal watcher (fidati)
- `vault_instagram` Chroma: **15 documenti** (12 vecchi checkpoint + 3 `browse_manual` verificati con ricerca semantica semantica funzionante, vettori 768 da `embeddinggemma-2:740m`).
- `stato_salvati.json`: coda **23 permalink**, processati 15, `posts_data` 15. SQLite `/Volumes/OMEGA_rw/LIA_INSTAGRAM_EXPORT/vault_instagram.sqlite3`: tabelle posts/analyses/media presenti ma **0 righe** (mai popolato).
- Ollama: il watcher lo tiene caldo (embedding 0,04–0,1s). Se un embedding impiega >30s, segnalo nel report: NON aspettare minuti, fermati e dichiara «modello freddo».
- Canale: browse su Chrome reale loggato `palumb_boss`. Mai password. Ritmo lento.

## Regola anti-perdita
Aggiorna `.handoffs/instagram-browse-report.md` (append sezione «Tranche 2») dopo OGNI post: permalink, esito, conteggi correnti (Chroma, SQLite posts, note).

## Task — batch di SOLI 5 post dalla coda (quelli non in processed_permalinks)
Per ogni post, in ordine:
1. Apri via browse (`/Users/apple/.local/bin/browse navigate <permalink>`, `snapshot`): estrai autore, data, caption/testo completo visibile, tipo (post/reel/carousel), like/commenti se visibili. Se reel: uno screenshot del frame principale in `/Volumes/OMEGA_rw/LIA_INSTAGRAM_EXPORT/screenshot/` (niente download video in questo batch).
2. Analisi contenuto (testo tuo, 3–6 righe): cosa mostra/dice, temi, a cosa può servire; «perché salvato» SOLO come IPOTESI etichettata `IPOTESI:`.
3. Scrivi TRE cose: (a) riga SQLite `posts` (+ `analyses` con l'analisi; dedup permalink UNIQUE, INSERT OR IGNORE); (b) documento Chroma `vault_instagram` con embedding embeddinggemma (riusa logica `database_vault/ingest_instagram.py`, timeout 120s); (c) nota Markdown in `/Volumes/OMEGA_rw/LIA_INSTAGRAM_EXPORT/note/<shortcode>.md` (autore, data, permalink, caption, contenuto, temi, ipotesi) — formato importabile in Notion.
4. Checkpoint: aggiorna `stato_salvati.json` (processed + posts_data) DOPO ogni post, mai a fine batch.
5. Su qualsiasi segnale di limite/checkpoint Instagram o errore embedding >30s: salva tutto, scrivi il blocco esatto nel report e FERMATI.

## Fine batch — report con conteggi reali
Chroma prima/dopo, SQLite posts/analyses prima/dopo, note create, permalink fatti (elenco), restanti in coda, errori. Mai successo senza numeri.

## Vincoli
Perimetro Loop B soltanto: non toccare frontend/loop A/server LIA (niente restart). Stop file: se esiste `/Volumes/OMEGA_rw/LIA_INSTAGRAM_EXPORT/STOP_INGESTER`, non partire nemmeno.
