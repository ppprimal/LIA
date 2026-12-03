# Brief LIA — Instagram via browse (Chrome reale loggato), tranche 1

## Fatti verificati dal watcher (non ridiscuterli)
- Estensione **OpenCode Browse** 0.1.5 installata e connessa: `browse status --json` → connected:true, browser `chrome-imac-di-apple`.
- CLI: `/Users/apple/.local/bin/browse` (comandi: status, navigate, snapshot, eval, screenshot, tabs).
- Nel Chrome reale l'utente è GIÀ loggato su Instagram come `palumb_boss`: feed e pagina `https://www.instagram.com/palumb_boss/saved/` rispondono 200, tab "Elementi salvati" attivo, raccolte: Tutti i post / File audio / effetti fighi / Dio bono.
- Quindi: NIENTE password, NIENTE Playwright storage_state, NIENTE Instaloader per questa tranche. Non chiedere credenziali. Non riavviare il server LIA.

## Task (tranche piccola, max ~8 minuti)
1. Prova browse dal tuo ambiente: `/Users/apple/.local/bin/browse status --json` e riporta connected/browser id.
2. Apri (o riusa) la pagina Salvati e, con `snapshot`/`eval`, estrai i permalink dei PRIMI 12 post da "Tutti i post". Salva la coda in `/Volumes/OMEGA_rw/LIA_INSTAGRAM_EXPORT/stato_salvati.json` (dedup per permalink; se il file esiste, unisci senza duplicare).
3. Per quei 12 (o quelli nuovi trovati): raccogli SOLO metadati testuali (permalink, autore, data se visibile, caption/testo visibile) e indicizzali con `database_vault/ingest_instagram.py` (adattalo alla sorgente browse se serve) nella collection Chroma `vault_instagram`. Redazione segreti fail-closed. Niente download media, niente analisi vision in questa tranche.
4. Scrivi report in `.handoffs/instagram-browse-report.md` con CONTEGGI REALI: status browse, permalink trovati, nuovi indicizzati, totale documenti in vault_instagram prima/dopo (query Chroma), errori esatti se presenti. Non dichiarare successo senza conteggi.
5. Vincoli: non riavviare/killare il server LIA, non toccare il loop frontend, ritmo lento (pause tra le pagine), stop immediato su checkpoint/limite Instagram registrando il blocco nel report.
