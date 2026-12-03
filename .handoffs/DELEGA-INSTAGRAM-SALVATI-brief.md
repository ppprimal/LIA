# Brief delega — Instagram: accesso Instaloader e download video/post salvati su disco esterno

Data brief: 2026-11-27. Delegato: LIA (harness opencode). Orchestratore: sessione Muse parallela.
NON interferire con l'altro operatore attivo su FIX-SEMANTICA: non toccare `backend/harness/`, route embeddings/semantica, non riavviare ne killare il server su porta 5000, non toccare processi esistenti.

## Contesto gia verificato dall'orchestratore (non riverificare in loop, una conferma basta)
- Instaloader installato: `/usr/local/bin/instaloader`, versione 4.16.
- File sessione presenti in `~/.config/instaloader/` (mai stampare il contenuto, mai esfiltrarlo).
- Disco esterno montato: `/Volumes/OMEGA_rw` (266 Gi liberi). Destinazione: `/Volumes/OMEGA_rw/LIA_INSTAGRAM_EXPORT/download/`.
- Precedente tranche FIX2 (`.handoffs/FIX2-download-report.md`): test sessione `:saved` = `Login required.` — SESSIONE SCADUTA su entrambe le sessioni provate. Comando download gia collaudato nel report FIX2.
- Username account noto dai report precedenti: vedi FIX2 (session file name); non scrivere password da nessuna parte.

## Obiettivo
Ripristinare l'accesso Instagram con Instaloader e scaricare i salvati (`:saved`) sul disco esterno, con ripresa/dedup. Se l'accesso richiede un'azione umana (login interattivo, 2FA, challenge), FERMARSI e dichiarare il blocco esatto con UN solo passo utente: non ritentare in loop, mai usare `--password`, mai chiedere password in chat o in file.

## Passo 1 — RICERCA GITHUB PROFONDA OBBLIGATORIA (prima di agire, da riportare nel report)
Cercare su GitHub (repo, issue, discussioni, wiki/docs ufficiali) e citare URL per ogni affermazione:
1. `instaloader/instaloader`: issue recenti (2024-2026) su `Login required` con sessionfile valido, sessioni che scadono, checkpoint/challenge, login con 2FA.
2. Modo ufficiale per creare/ripristinare la sessione senza esporre la password a script: login interattivo, import cookie da browser (flag/docs ufficiali tipo `--load-cookies` se esiste), riuso sessione da altra app.
3. Alternative open source mantenute per i salvati Instagram (es. gallery-dl o altri): supporto `:saved`/saved posts, autenticazione, limiti dichiarati. Valutare solo se Instaloader risulta impraticabile; non installare nulla senza motivarlo nel report.
4. Rate limit / rischio blocco account su `:saved`: pause, `--count` per tranche, resume con file di checkpoint.
Esito ricerca: tabella repo/issue -> cosa dice -> cosa cambia nella nostra procedura. Distinguere fatti citati da ipotesi.

## Passo 2 — Test sessione (una sola volta, sola lettura)
Comando tipo FIX2 con `--count 1 --no-pictures --no-videos --no-metadata-json --no-captions :saved` usando il sessionfile esistente piu recente.
- Se sessione VALIDA: procedere al Passo 3.
- Se `Login required` o challenge/2FA: STOP. Nessun altro tentativo di login da parte tua. Vai al Passo 4 (blocco).

## Passo 3 — Download (solo se sessione valida)
Usare il comando collaudato in FIX2 (sessionfile, `--no-compress-json`, `--resume-prefix resume_`, `--dirname-pattern /Volumes/OMEGA_rw/LIA_INSTAGRAM_EXPORT/download/{target}`, `--filename-pattern {shortcode}_{date_utc}_UTC`, target `:saved`), prima tranche `--count 15`. Riportare: numero file, MB, primi shortcode, eventuali errori per-post. Non cancellare nulla su OMEGA.

## Passo 4 — Report obbligatorio
Scrivere `/Users/apple/Desktop/LIA/.handoffs/DELEGA-INSTAGRAM-SALVATI-report.md` con:
- Sezione Ricerca GitHub (fonti con URL).
- Comandi esatti eseguiti e output reale (mai inventato).
- Stato finale: scaricati N file / oppure BLOCCO ESATTO + unico comando interattivo che l'utente deve lanciare nel suo terminale e cosa fare dopo.
Rispondere in italiano, niente emoji, niente segreti/cookie/password nel report.
