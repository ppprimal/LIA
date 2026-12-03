# LOOP B — Instagram Salvati: lettura contenuto e note — SEPARATO dal Loop A frontend

## Perimetro (solo questo, nient'altro)
- Sorgente: Chrome reale loggato (`palumb_boss`) via **browse** (`/Users/apple/.local/bin/browse`, estensione connessa). Non toccare: frontend, styles.css, loop frontend, server LIA (niente restart).
- Stop: file `STOP_INGESTER` in `/Volumes/OMEGA_rw/LIA_INSTAGRAM_EXPORT/`; checkpoint `stato_salvati.json`; log `ingester.log` (stessa cartella OMEGA).

## Decisione watcher: guardare vs scaricare (più sicuro)
- **Guardare via browse = strada principale**: usa la sessione vera del browser, ritmo lento umano, nessun download massivo, nessun Instaloader (rischio checkpoint/blocco account), nessuna password mai.
- **Scaricare solo il minimo per-post, solo se serve a estrarre il contenuto**: frame/screenshot del reel e, per i reel, trascrizione audio; un post alla volta, file su OMEGA. Mai scraping a raffica, mai aggirare protezioni; su qualsiasi segnale di limite/checkpoint: salva stato e fermati in attesa.

## Decisione watcher: dove vanno le note del contenuto
- **Primario: database** — SQLite `/Volumes/OMEGA_rw/LIA_INSTAGRAM_EXPORT/vault_instagram.sqlite3` (posts/analyses/media, permalink unico, dedup, checkpoint) + Chroma `vault_instagram` per ricerca semantica. Motivo: offline, indicizzabile, riprendibile, conteggi verificabili.
- **Note leggibili: Markdown in vault Obsidian** (una nota per post: autore, data, permalink, caption, contenuto estratto, temi, «perché salvato» solo come IPOTESI etichettata) — importabile in Notion in qualsiasi momento.
- **Notion diretto: NO per ora** — richiederebbe token/integrazione cloud, niente lavoro offline, dedup e checkpoint deboli. Resta un export possibile sopra le note Markdown, non la fonte primaria.

## Fasi
1. **Tranche 1 (IN CORSO, worker già attivo)**: prova browse, primi 12 permalink da «Tutti i post», metadati in `vault_instagram`, report `.handoffs/instagram-browse-report.md` con conteggi reali. Il watcher riverifica i conteggi in Chroma prima di qualsiasi fase 2.
2. **Tranche 2 (solo dopo verifica tranche 1)**: per ogni post in coda — apri via browse, estrai caption/testo, screenshot (e frame+trascrizione se reel), analisi contenuto, scrivi riga SQLite + doc Chroma + nota Markdown Obsidian; checkpoint dopo OGNI post; batch piccoli con pause.
3. Enumerazione completa della griglia Salvati (lazy-load fino a esaurimento, raccolte incluse) dentro la tranche 2, dedup sempre per permalink. Scala dichiarata ~1000: procedere a batch, mai in un'unica chiamata.

## Vincoli
Redazione segreti fail-closed ovunque; mai certezze sulle intenzioni dell'utente (solo ipotesi etichettate); conteggi reali a ogni report (post trovati/fatti/restanti, doc in vault prima/dopo); non dichiarare successo senza conteggi.
