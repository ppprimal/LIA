# ADR-001: Instagram con cookie del browser; PEC non implementata

## Stato
Accettata

## Data
2026-12-01

## Contesto
LIA doveva scaricare video e post salvati di Instagram. I tentativi storici
con login da terminale (`instaloader --login`) producevano sessioni invalide
e HTTP 401 ricorrenti. La sessione OpenCode "Implementazione instagram"
(2026-10-21) ha invece avuto successo importando la sessione gia' aperta
nel browser. CORA e' eliminata; la PEC e' stata chiusa dall'utente con
istruzione esplicita di non parlarne piu'.

## Decisione
1. Instagram: usare solo i cookie della sessione browser gia' attiva
   (Safari di default su macOS; `--browser chrome|firefox|edge|brave`
   se il login e' in un altro browser). Singolo video con
   `yt-dlp --cookies-from-browser`; post salvati con Instaloader
   (`--load-cookies` / `get_saved_posts()`). Nessuna password gestita.
   Implementazione: `scripts/instagram_cookie_downloader.py`.
2. Metodo salvato in ChromaDB (`database_vault/chroma`, collezione
   `vault_instagram`, documento
   `metodo-download-salvati-cookie-safari-2026-10-21`, etichette
   `instagram, cookie, video-downloader, open-code`), senza credenziali.
3. PEC: non implementare nulla. Le sessioni Helicon relative sono state
   cancellate; l'argomento resta chiuso salvo nuova istruzione dell'utente.

## Alternative considerate
- Login da terminale con username/password: scartata, e' la causa storica
  dei 401 e dei blocchi checkpoint.
- API ufficiali Instagram: scartate per questo scopo, non coprono il
  download dei post salvati dell'account personale.

## Conseguenze
- Serve che l'utente sia loggato nel browser scelto; su macOS la lettura
  dei cookie Safari puo' richiedere Accesso completo al disco per il
  terminale, altrimenti si riusa la sessione Instaloader gia' creata in
  `~/.config/instaloader/session-<username>`.
- Le sessioni scadono: in caso di HTTP 401 va rigenerata la sessione con
  `instaloader --load-cookies <browser>`, mai con login da terminale.
