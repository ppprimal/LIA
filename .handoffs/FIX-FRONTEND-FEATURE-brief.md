# Brief — FIX punto 3: allega file in chat + selezione esplicita file (con ricerca GitHub)

Data: 2026-11-27. Delegato: LIA. Direttiva utente: «sul punto 3 cerca su GitHub con API/MCP o quello che hai o LIA direttamente e fixa anche questo.»

## Contesto verificato
Dalla lista bug originale (`FRONTEND-BUG-LIST.md`) restano NON fixati 2 punti (verifica orchestratore 2026-11-27):
1. «Aggiunta file alla chat» — oggi pulsante «Allega file» DISABILITATO con tooltip «non implementato» (`frontend/index.html`, verificato nel HTML servito).
2. «Selezione esplicita dei file da modificare» — mai implementata: l'utente non può indicare quali file esistenti l'agente deve toccare.

## Passo 0 obbligatorio — Ricerca GitHub PRIMA di scrivere codice
- Usa l'MCP `github` (o `gh` CLI / API) per cercare pattern e librerie riusabili per: upload file in chat web senza framework pesanti, file picker/workspace file selection per agenti, esempi multer/express upload minimali.
- Documenta nel report: query usate, almeno 3 repo trovati (nome, URL, perché utili o scartati), cosa hai riusato/adattato. Se l'MCP github non risponde, dichiaralo e usa `gh search` CLI; mai saltare la ricerca.

## Implementazione richiesta
### 1. Allegati reali in chat
- Pulsante «Allega file» ATTIVO: selezione file dal disco utente, upload verso il server LIA (endpoint dedicato, es. `POST /api/chat/upload`, storage temporaneo per-sessione, limiti dimensione dichiarati, niente path traversal).
- I nomi (e path server) degli allegati vengono mostrati in chat e INCLUSI nel prompt del task: il worker deve sapere quali file gli sono stati allegati e poterli leggere.
- Errori upload visibili in UI (mai fallimento silenzioso).

### 2. Selezione esplicita file da modificare
- UI per scegliere file esistenti (lista/picker navigabile del workspace LIA o path inseribili) da «mandare in modifica»: i file scelti compaiono come chip nell'area input.
- I file selezionati sono passati nel prompt del task in modo vincolante («modifica solo/anzitutto questi file: …») e riepilogati nella bolla task.

### 3. Coerenza pipeline
- Allegati e selezioni devono fluire in `POST /api/task` (campi dedicati nel body, retrocompatibili) ed essere visibili negli eventi/sommario del task.

## Vincoli
- MAI riavviare/killare il server porta 5000 (riavvio solo orchestratore). Backup frontend prima delle modifiche.
- Anti-slop: niente gradienti viola/blu, glassmorphism, hover:scale, emoji-icone, glow, statistiche finte (vedi `frontend/DESIGN_RULES.md`).
- Test: estendi `test/frontend-bubbles.test.js` o crea test dedicati (upload ok, upload troppo grande rifiutato, selezione file presente nel body task). Suite mirata verde: dichiarare conteggi nel report.
- Solo modelli NVIDIA per il lavoro; niente segreti; italiano.

## Report
`/Users/apple/Desktop/LIA/.handoffs/FIX-FRONTEND-FEATURE-report.md`: ricerca GitHub (repo + uso), file modificati file:linea, endpoint e campi nuovi, esito test, limiti noti. Italiano, prove reali, niente emoji.
