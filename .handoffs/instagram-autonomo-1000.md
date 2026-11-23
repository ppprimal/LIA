# Brief per LIA — Permessi totali + Instagram autonomo ~1000 salvati (delegato)

Obiettivo utente: devi essere autonoma. Niente più blocchi dichiarati senza aver preparato tutto il preparabile.

## Parte A — Permessi (prepara e auto-verifica tu)
1. Esegui la diagnostica permessi di agent-desktop e del tuo stack browser: quali voci servono in Privacy e sicurezza (Accessibilita, Registrazione schermo, Disco completo se serve) e per quali app/binari esatti (agent-desktop, Terminal, Chrome, node/opencode che ti lanciano).
2. Apri tu le pagine esatte di Impostazioni di Sistema per l'utente (una alla volta) e scrivi `.handoffs/permessi-checklist.md`: voce, app da attivare, fatto si/no secondo la TUA verifica tecnica (agent-desktop status deve risultare operativo, non fidarti del click dichiarato).
3. Se mancano toggle che solo l'utente puo dare: lascia un monitor tuo che ricontrolla ogni pochi minuti e, appena i permessi risultano attivi, prosegue da solo alla Parte B senza nuove deleghe.

## Parte B — Instagram ~1000 salvati, autonomo e riprendibile
Scala reale: l'utente dichiara ~1000 post salvati (la prima enumerazione a griglia parziale ne vedeva 26: era incompleta). Costruisci un ingester autonomo detached (modello: il loop frontend, con checkpoint e STOP), non lavori dentro una singola chiamata harness:
1. Enumerazione COMPLETA: scorri tutta la griglia Salvati (e tab/collezioni presenti) fino a esaurimento reale, gestendo lazy-load; salva coda permalink in `/Volumes/OMEGA_rw/LIA_INSTAGRAM_EXPORT/stato_salvati.json` (i 12 gia fatti restano validi, dedup per permalink).
2. Per ogni post: dettaglio, screenshot, metadati (autore, data, caption, tipo, permalink), analisi con modello vision (contenuto visivo, temi, perche potrebbe essere stato salvato come IPOTESI etichettata, mai certezze sulle intenzioni), tentative media solo se consentito dal browser senza aggirare protezioni.
3. Doppio store: (a) SQLite dedicato `/Volumes/OMEGA_rw/LIA_INSTAGRAM_EXPORT/vault_instagram.sqlite3` (tabelle posts, analyses, media con indici e permalink unico); (b) Chroma `vault_instagram` come gia avviato. Redazione segreti fail-closed ovunque.
4. Ritmo anti-blocco (pause, batch, backoff su qualsiasi segnale di limite/checkpoint: salva stato e riprova piu tardi da solo, mai forzare), checkpoint dopo ogni post, log continuo in `/Volumes/OMEGA_rw/LIA_INSTAGRAM_EXPORT/ingester.log`, stop solo su file STOP_INGESTER o richiesta utente.
5. Usa il browser gia loggato dell'utente via agent-desktop appena i permessi sono attivi; se la sessione cade, registra il blocco esatto e attendi (monitor permessi/sessione), non chiedere password.

Consegna di questo giro: checklist permessi scritta, ingester creato e (se permessi gia attivi) avviato con PID e primi conteggi reali; altrimenti stato di attesa monitorata dichiarato. Non riavviare il server LIA.
