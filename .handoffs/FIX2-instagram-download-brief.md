# FIX 2 — Instagram: PRIMA scaricare tutto con Instaloader, POI (e solo poi) analizzare offline

## Ordine dell'utente (testuale, non negoziabile)
Basta guardare i post uno a uno dal browser su Instagram: rischio ban. Strategia nuova: **download completo prima** (Instaloader o equivalente, usando la sessione esistente), **analisi solo offline dopo**, sui file locali. Da ora: NESSUNA navigazione browse sui post per l'ingest. Lo stato Chroma/SQLite già fatto (18 doc) resta, ma non si aggiungono post via browse.

## Fatti (watcher)
- Instaloader installato: `/usr/local/bin/instaloader`. Sessioni esistenti in `~/.config/instaloader/`: `session-palumb_boss` (20 nov) e `session-palumb_boss-fresh` (3 nov). MAI password: se la sessione è scaduta ti FERMI e scrivi il blocco esatto (l'utente farà UN login interattivo dal suo terminale).
- Export dir: `/Volumes/OMEGA_rw/LIA_INSTAGRAM_EXPORT/` (già: stato_salvati.json, note/, screenshot/, vault sqlite). Download in `/Volumes/OMEGA_rw/LIA_INSTAGRAM_EXPORT/download/`.
- Scala dichiarata: ~1000 salvati (enumerazione nota finora: 38 permalink in stato_salvati.json — il download deve puntare alla lista Salvati completa dell'account, non solo a quei 38).

## Task tranche (bounded, max ~9 minuti)
1. Verifica il comando esatto da `instaloader --help` per scaricare i post SALVATI del proprio account (target `:saved` o equivalente documentato) con metadati JSON, e le opzioni di ripresa/checkpoint (resume file) e di rate-limit. Riporta il comando scelto nel report PRIMA di lanciarlo.
2. Test sessione in sola lettura (il comando più leggero possibile che la valida). Se invalida/scaduta: STOP, report con il blocco esatto e l'UNICO comando interattivo che l'utente deve lanciare. Non ritentare in loop.
3. Se valida: avvia il download dei Salvati in `download/` con: metadati JSON attivi, niente commenti massivi (solo post salvati: media+caption+metadati), checkpoint/resume attivo, ritmo conservativo (pausa tra le richieste se l'opzione esiste). Dopo i PRIMI 15 post scaricati (conteggio file reale), fermati in modo pulito e riprendibile (o lascia il processo distaccato SOLO se il brief del watcher lo dice — in questa tranche: fermati pulito).
4. Report incrementale `.handoffs/FIX2-download-report.md` (creato subito): comando esatto, esito test sessione, post scaricati (n. file, MB, elenco shortcode dei primi 15), come si riprende il download, errori esatti. Conteggi reali o blocco esatto.

## Vincoli
- Analisi contenuto: VIETATA in questa tranche (solo download). L'analisi offline parte a download completato, con altra tranche.
- Non cancellare nulla di già scaricato/indicizzato. Non toccare Loop A/frontend/Electron. Non riavviare il server LIA. Mai credenziali in file/chat.
