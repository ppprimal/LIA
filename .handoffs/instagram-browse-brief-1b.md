# Brief LIA — Loop B tranche 1b (ripresa, SOLO 3 post)

## Perché questa tranche è piccola
La tranche 1 ha aggiornato `stato_salvati.json` (coda 26 permalink, totale stimato 38) ma è morta senza report e senza indicizzare: Ollama era spento/freddo (primo embedding >60s). Ora il watcher ha riavviato Ollama e il modello `embeddinggemma-2:740m` è CALDO (0,04s a embedding). Non perdere tempo: esegui subito, prima che il modello si scarichi (5 min di inattività).

## Regola anti-perdita (nuova)
Scrivi `.handoffs/instagram-browse-report.md` SUBITO all'inizio con stato `IN_CORSO` e aggiornalo dopo ogni passo. Se muori a metà, il watcher deve trovare il punto esatto.

## Task (max ~6 minuti, 3 post soltanto)
1. Report: crea il file con conteggio Chroma `vault_instagram` PRIMA (query PersistentClient su `/Users/apple/Desktop/LIA/database_vault/chroma`).
2. Prendi i primi 3 permalink da `queue_permalinks` in `/Volumes/OMEGA_rw/LIA_INSTAGRAM_EXPORT/stato_salvati.json` che NON sono in `processed_permalinks`.
3. Per ognuno: aprilo con browse (`/Users/apple/.local/bin/browse navigate <url>`, poi `snapshot`), estrai SOLO metadati testuali visibili (autore, caption/testo, data se visibile, tipo post/reel). Niente download media, niente vision.
4. Indicizza i 3 in Chroma `vault_instagram` riusando la logica di `database_vault/ingest_instagram.py` (embedding via `http://127.0.0.1:11434/api/embed`, model `embeddinggemma-2:740m`, timeout lunghi). Aggiorna `stato_salvati.json`: sposta i fatti in `processed_permalinks`, salva i metadati in `posts_data`, aggiorna `last_updated`.
5. Report finale: conteggio DOPO, permalink indicizzati, errori esatti. Conteggi reali o dichiara il blocco esatto — mai successo senza numeri.

## Vincoli
Niente password/credenziali (sessione Chrome già loggata via browse). Non toccare Loop A/frontend/SQLite in questa tranche. Non riavviare il server LIA. Ritmo lento tra un post e l'altro.
