# Brief delega UNICO — Instagram salvati sul telefono (cartella "IA") + ricostruzione metodo storico

Data brief: 2026-11-27. Delegato: LIA (harness opencode). Orchestratore: sessione Muse parallela.
Questo brief ASSORBE e sostituisce `DELEGA-INSTAGRAM-SALVATI-brief.md` e `DELEGA-TELEFONO-PONTE-brief.md`: eseguire solo questo.

## VINCOLO DESTINAZIONE (utente, 2026-11-27 — sostituisce ogni indicazione precedente su OMEGA)
I video Instagram NON vanno scaricati/archiviati sul disco esterno OMEGA. Destinazione finale SOLO telefono: `/sdcard/Pictures/IA/`. Per il download usa una cartella temporanea sul disco interno del Mac (es. `/Users/apple/Desktop/LIA/tmp/ig_saved_staging/`), poi `adb push` in IA e verifica conteggi sul telefono; non usare `/Volumes/OMEGA_rw/` per i media di questa task.

## DIRETTIVA UTENTE PRIORITARIA (2026-11-27, vale su ogni altra ipotesi di accesso)
L'utente conferma: sull'app Instagram del telefono l'accesso e GIA attivo — entra con un click, nessun login da fare. E molto plausibile che in passato LIA abbia fatto l'accesso Instagram proprio dal telefono e poi scaricato tutto.
Conseguenze operative obbligatorie:
- NON dichiarare la sessione Instaloader del PC scaduta come blocco finale senza aver prima provato la via telefono.
- In Fase A VERIFICA sul telefono via adb che l'app Instagram e aperta e loggata (avvio app via adb + screenshot in `.handoffs/ig-app-telefono.png`; non digitare credenziali, non toccare impostazioni account).
- In Fase C usa il telefono come canale di accesso PRIMARIO: valuta con la piccola ricerca GitHub e con prove reali, in ordine: (a) conferma/autorizzazione dall'app per sbloccare challenge o nuova sessione sul PC; (b) riuso dell'accesso gia attivo sul telefono (browser/app) verso Instaloader o altro tool, senza mai scrivere cookie/sessione/valori segreti in report o file non protetti; (c) ottenere dall'app sul telefono la lista/link dei salvati (shortcode) e poi scaricare su PC e `adb push` nella cartella `IA`. Scegli la prima via che funziona con prove; se serve un solo click/conferma dell'utente nell'app, fermati e chiedigli SOLO quel click.

## Vincoli anti-conflitto (altro operatore attivo su FIX-SEMANTICA)
- Non toccare `backend/harness/`, route embeddings/ricerca semantica, non riavviare ne killare il server su porta 5000, non toccare processi esistenti.
- Se un file risulta in modifica da altri (diff attivi non tuoi), non toccarlo: dichiara il conflitto nel report e prosegui sulle altre fasi.
- Mai password/cookie in chat, file di report o log: mai usare `--password`. Se serve un login Instagram interattivo o una conferma sul telefono, FERMATI su quel punto e dichiara il blocco esatto con UN solo passo utente.

## Contesto gia verificato dall'orchestratore (confermare una volta, non in loop)
- Telefono Xiaomi 15T collegato via USB e autorizzato: `adb devices` mostra il seriale come `device`; `adb` = `/usr/local/bin/adb`. Telefono anche su rete locale e in tailnet.
- Instaloader: `/usr/local/bin/instaloader` versione 4.16; file sessione in `~/.config/instaloader/` (mai stamparne il contenuto). Precedente test `:saved` = `Login required.` (sessione scaduta, vedi `.handoffs/FIX2-download-report.md`).
- Disco esterno montato `/Volumes/OMEGA_rw` (266 Gi liberi), archivio precedente atteso in `/Volumes/OMEGA_rw/LIA_INSTAGRAM_EXPORT/`.
- Server LIA `127.0.0.1:5000` attivo. Report storici utili: `.handoffs/instagram-*.md`, `.handoffs/FIX2-download-report.md`, `.handoffs/TELEFONO-LIA*.md`.

## FASE A — Ricostruzione storica: come furono scaricati in passato TUTTI i salvati (prova con Chroma DB + piccola ricerca GitHub)
1. Interroga i Chroma DB di LIA (vault/sessioni/skills: cerca nei database presenti nel workspace e negli script stage0 gia esistenti, senza modificarli) con query tipo: "instagram salvati download telefono", "instaloader sessione telefono", "accesso instagram telefono IA", "download video salvati instagram completato". Riporta collezioni interrogate, query e risultati rilevanti (citazione breve + fonte).
2. Leggi i report `.handoffs/instagram-*.md` e FIX2: ricostruisci la sequenza storica: chi fece l'accesso a Instagram (telefono?), con quale strumento poi furono scaricati i video (instaloader o altro), in quale cartella, fino a quale data/shortcode si arrivo.
3. Piccola ricerca GitHub (citando repo/issue/URL): come si accede a Instagram dal telefono e si riusa quell'accesso sul PC (esportazione cookie/sessione da browser mobile verso instaloader o gallery-dl, sessione da app, limiti e rischi checkpoint/2FA dichiarati dai progetti). Solo fonti che cambiano la procedura nel nostro caso.
Esito Fase A nel report: metodo storico ricostruito (con prove) oppure "non ricostruibile" motivato; ultimo punto noto dei salvati scaricati (data/shortcode/cartella).

## FASE B — Cartella "IA" sul telefono e punto di aggiornamento della galleria
1. Via adb crea la cartella galleria `IA` sul telefono (percorso visibile in Galleria Xiaomi, es. `/sdcard/Pictures/IA/` o `/sdcard/DCIM/IA/`: scegli quello indicizzato dalla galleria e dichiaralo; verifica con `adb shell ls` e media scan se serve).
2. Inventaria i contenuti gia in `IA` (e, se esiste gia una raccolta di salvati IG sul telefono, anche quella): conteggio video, intervallo date, nomi file. Confrontalo con l'archivio su OMEGA e col punto storico della Fase A.
3. Determina FINO A DOVE e aggiornata la galleria dei salvati IG: ultimo video presente (data/nome/shortcode se ricavabile) = punto di ripresa. Se il confronto col set attuale dei salvati richiede l'accesso IG e la sessione e scaduta, dichiararlo qui e proseguire solo fino al punto possibile, poi blocco esatto.

## FASE C — Ripresa del download dei salvati IG sul telefono da dove si era interrotto
1. Ripristina l'accesso IG SOLO col metodo risultato praticabile dalla Fase A (preferire riuso accesso gia esistente/telefono; mai login automatizzato con password da parte tua). Se serve il passo utente (login interattivo sul suo terminale o conferma/app sul telefono), STOP e blocco esatto con UN passo.
2. Scarica i salvati mancanti dal punto di ripresa (prima sul PC in cartella di appoggio su OMEGA con pattern/dedup gia collaudati in FIX2 e resume, poi trasferimento nella cartella `IA` del telefono via `adb push`), oppure direttamente sul telefono se il metodo storico faceva cosi e risulta funzionante: motiva la scelta con la Fase A.
3. Verifica finale sul telefono: `adb shell ls` della cartella `IA`, conteggio e dimensione totale, ultimo video presente dopo la ripresa. Dedup: non duplicare video gia presenti in galleria.

## Report obbligatorio
Scrivere `/Users/apple/Desktop/LIA/.handoffs/DELEGA-IG-TELEFONO-IA-report.md` con sezioni Fase A/B/C:
- Fonti: collezioni Chroma interrogate + query + risultati, repo/issue GitHub con URL, report storici usati.
- Comandi esatti e output reali (mai inventati), prove adb sul telefono, conteggi prima/dopo.
- Stato finale per fase: fatto / parziale / BLOCCO ESATTO con unico passo utente.
Rispondere in italiano, niente emoji, nessun segreto nel report.
