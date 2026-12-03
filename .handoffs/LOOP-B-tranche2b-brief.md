# Brief LIA — Loop B tranche 2b (batch 5 + backfill SQLite)

## Stato verificato e RIPARATO dal watcher (fidati)
- Chroma `vault_instagram`: **18 doc**. Coda: **20 permalink**; processati 18 (il watcher ha riconciliato `DgIZc0GmtB6`, finito nei DB ma non nello stato).
- SQLite `vault_instagram.sqlite3`: posts/analyses **3** (solo tranche 2). I 15 vecchi processati NON sono in SQLite: vanno recuperati (backfill sotto).
- Difetto tranche 2: un post è morto tra scrittura DB e checkpoint stato. Regola nuova obbligatoria: **prima di aprire un post in coda, controlla SQLite per permalink; se già presente, saltalo ai DB, segnalo «già presente» e aggiorna solo lo stato.**

## Regole anti-perdita
- Report `.handoffs/instagram-browse-report.md`: append sezione «Tranche 2b», aggiornata DOPO OGNI post con conteggi correnti.
- Checkpoint `stato_salvati.json` immediatamente dopo le scritture di ogni post; se muori, il prossimo giro deduplica da SQLite (regola sopra).

## Task
1. **Backfill SQLite (deterministico, niente browse)**: per i 15 permalink in `posts_data` di `stato_salvati.json` assenti in SQLite, inserisci riga `posts` dai metadati già in `posts_data` (permalink, author, caption, type, date) + riga `analyses` con analisi breve dal testo disponibile (o `analyses` con nota «backfill: analisi da caption, contenuto visivo non ancora letto»). INSERT OR IGNORE. Riporta: prima/dopo posts e analyses.
2. **Batch 5 post** dalla coda (dopo dedup SQLite): per ognuno come tranche 2 — browse navigate+snapshot, autore/data/caption/tipo/like, screenshot se reel in `.../screenshot/`, analisi contenuto 3–6 righe con `IPOTESI:` per il perché, scritture SQLite+Chroma (embedding embeddinggemma, timeout 120s)+nota Markdown in `.../note/`, checkpoint stato.
3. **Embedding**: se un embedding impiega >30s, NON aspettare: annota «modello freddo» nel report e fermati (il watcher lo riscalda).
4. Stop immediato su checkpoint/limite Instagram: salva e dichiara il blocco esatto.

## Fine — conteggi reali nel report
Chroma prima/dopo, SQLite posts/analyses prima/dopo, note totali, queue/processed prima/dopo, elenco permalink del batch, errori. Mai successo senza numeri.

## Vincoli
Perimetro Loop B soltanto: niente frontend/Loop A, niente riavvio server LIA, mai password. Se esiste `STOP_INGESTER` in `/Volumes/OMEGA_rw/LIA_INSTAGRAM_EXPORT/`, non partire.
