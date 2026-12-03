# Brief delega — Ripresa download salvati IG dopo login utente (destinazione SOLO telefono)

Data: 2026-11-27. Delegato: LIA (harness opencode). Segue `.handoffs/DELEGA-IG-TELEFONO-IA-brief.md` e report relativo.

## Fatto nuovo verificato
- L'utente ha eseguito sul suo terminale `/usr/local/bin/instaloader --login palumb_boss :saved`: esito `Logged in as palumb_boss`, sessione salvata in `~/.config/instaloader/session-palumb_boss` (aggiornata 15:26).
- MA il recupero `:saved` e fallito con `401 Unauthorized — "Please wait a few minutes before you try again."` sulla query graphql dei salvati: blocco temporaneo Instagram, non un problema di credenziali.

## Vincoli
- Destinazione SOLO telefono `/sdcard/Pictures/IA/`: NON scaricare/archiviare media su `/Volumes/OMEGA_rw/`. Staging solo su disco interno Mac (`/Users/apple/Desktop/LIA/tmp/ig_saved_staging/`); dopo push verificato, elimina le copie media dallo staging e dichiaralo (se la verifica e incompleta, conserva e dichiara).
- Mai `--password`, mai login automatizzato: usa solo `--sessionfile` esistente. Non toccare server porta 5000, `backend/harness/`, embeddings/semantica, processi altrui.
- Archivio gia sul telefono: 849 post in `/sdcard/Movies/ArchivioSocial/InstagramSaved/` (manifest `ig_saved_manifest.jsonl`, 849 righe, shortcode piu recente `DerIPDiNm4Y`). Non ridownloadare in massa cio che gia esiste: fermati quando raggiungi shortcode gia nel manifest.

## Esecuzione
1. ATTESA OBBLIGATORIA anti-rate-limit: prima di qualsiasi query a Instagram, attendi che siano passati almeno 15 minuti dalle 15:26 (login utente); verifica con `date`. Se parti prima, fai `sleep` fino a quel momento.
2. UN SOLO tentativo di download con sessione esistente, tranche conservativa:
   `/usr/local/bin/instaloader --sessionfile ~/.config/instaloader/session-palumb_boss --no-compress-json --resume-prefix resume_ --dirname-pattern /Users/apple/Desktop/LIA/tmp/ig_saved_staging/{target} --filename-pattern {shortcode}_{date_utc}_UTC :saved`
   Valuta `--count` in base a quanti salvati nuovi risultano prima di toccare shortcode gia nel manifest del telefono; documenta la scelta. Se ricompare il 401 "please wait", STOP: nessun secondo tentativo, nessun loop; dichiara blocco temporaneo e tempo di attesa consigliato dalle fonti/nel messaggio.
3. Se il download riesce: trasferisci i soli media nuovi in `/sdcard/Pictures/IA/` con `adb push`, poi verifica sul telefono (`adb shell ls` + conteggio + dimensione totale) e confronta col numero scaricato. Richiedi media scan se la Galleria non li mostra subito.
4. Report in `/Users/apple/Desktop/LIA/.handoffs/DELEGA-IG-RIPRESA-report.md`: comandi e output reali, attesa effettuata, file scaricati (conteggio, MB, primi/ultimi shortcode), file presenti in IA dopo il push, stato finale o BLOCCO esatto. Italiano, niente emoji, nessun segreto.
