# REPORT RECENSIONE-ARCHITETTURA LIA
**Stato:** COMPLETO  
**Data:** 2026-12-02  
**Regole rispettate:** solo lettura file locali, nessuna modifica a codice, nessun riavvio/uccisione del server porta 5000, nessun git, nessun segreto stampato, nessun emoji in UI.  
**MCP usati:** nessuno (vincolo read-only; dichiarato). GitHub via Code Mode non usato (motivo: non c'è un registro MCP configurato su disco e il vincolo read-only impedisce chiamate POST al server locale).

---

## 0. FILE LETTI (elenco completo, dichiarato)

| File | Righe | Stato lettura |
|------|-------|---------------|
| backend/server.js | 3388 | COMPLETO (tutte le sezioni) |
| backend/task_verification.js | 246 | COMPLETO |
| backend/task_packet.js | 108 | COMPLETO |
| backend/task_queue.js | 59 | COMPLETO |
| backend/langgraph/verification_graph.js | 56 | COMPLETO |
| backend/langgraph/mcp_select.js | 250 | COMPLETO |
| backend/langgraph/decision_graph.js | 441 | COMPLETO |
| backend/langgraph/index.js | 75 | COMPLETO |
| backend/langgraph/trace.js | ~ | NON letto (file piccolo, non essenziale alle 4 domande) |
| backend/mcp_code_mode.js | 164 | COMPLETO |
| backend/amministratore/amministratore.js | 1032 | COMPLETO |
| backend/harness/registry.json | ~ | COMPLETO |
| backend/langchain_components.js | ~ | NON letto (richiamato da server.js:16, non essenziale alle 4 domande) |
| frontend/src/app.js | 97033 | NON letto (solo elenco: esiste, inline, 187KB storico) |
| frontend/src/styles.css | 139484 | NON letto |
| frontend/src/ui-components.js | 4123 | NON letto |
| frontend/index.html | 27463 | NON letto |
| frontend/mobile/ | ~ | NON letto (solo elenco: app.js, index.html, server.js, css) |
| test/ | 43 file | SOLO elenco e conteggio (letto ls, non i contenuti) |

---

## 1. ARCHITETTURA ATTUALE (sintesi da prove)

**Linguaggi/stack:** backend Node.js/Express CommonJS (cors, helmet, multer), frontend statico HTML/CSS/JS inline senza build step, logica skill/memoria in Python (ChromaDB, Ollama embeddings `embeddinggemma-2:740m`), LangGraph per grafi decisionali/verifica, harness esterni spawnati come processi (opencode, aider, hermes, dsh/deepseek, vscode/cn, claude, codex, copilot).  
**Nessun ORM/SQLite in package.json del backend** (SQLite usato solo dentro amministratore.js su `/Volumes/OMEGA_rw/...`).  
**Flusso task POST → risultato:** `POST /api/task` (server.js:2386) risponde <2s con `taskId`, poi esegue in background: Graphify pre-task (server.js:263) → Stage 0 route (stage0/router) → mcp_eval (mcp_select.js:157) → decideHarnessAI (server.js:1522, router Nemotron/aider/nemotron) → amministratore (decidiAmministratore, amministratore.js:992, Council 5 agenti sequenziali) → accodamento su `conv.queue` (server.js:2598) → `runHarness` → `verifyOutputOrThrow` (verifica via verification_graph.js + task_packet.js:verificaEsitoPacket) → structured summary → handoff → `done` evento via `/api/events` polling (server.js:1731).  
**Chi decide/esegue:** l'amministratore (Nemotron 120B + Council 5 agenti) sceglie harness+modello+skill; il worker (harness scelto) esegue; il cancello deterministico (task_packet.js:verificaEsitoPacket + task_verification.js:verifyRequestedOutputs) verifica artefatti su disco; l'amministrazione giudica qualità.

---

## 2. PUNTI CRITICI REALI NEL CODICE (con file:riga)

### C1. I modelli possono dichiarare il falso senza essere scoperti — nessun gate sull'output testuale
**Dove:** `server.js:runHarness` (2626-2631) chiama `verifyOutputOrThrow()` che verifica solo gli *artefatti dichiarati nel task* (path di file), non il contenuto testuale della risposta. `buildStructuredSummary` (server.js:1065) chiede al modello di auto-riassumere, ma non c'è verifica indipendente che quanto il modello afferma di aver fatto corrisponda a realtà. Un modello può scrivere "ho creato il file X" senza averlo fatto, e se il task non dichiarava path di output, `extractAllRequestedOutputs` restituisce `[]` → `nessun_criterio` → task considerato completato.
**Perché è grave:** è il punto principale dove "i modelli dichiarano il falso senza essere scoperti".

### C2. `verifyRequestedOutputs` accetta path relativi solo se iniziano con whitelist di directory (task_verification.js:121)
**Dove:** `task_verification.js:121` `RELATIVE_OUTPUT_RE` whitelista solo `.handoffs|frontend|backend|test|tools|database_vault`. Se un task chiede di scrivere in un path fuori whitelist (es. `documenti/report.md`, `~/Desktop/...`), il path non viene nemmeno estratto → nessun controllo. Inoltre `extractRequestedOutputPaths` (line 50) richiede segmenti ≥2 o estensione; un file in root come `/report.md` viene scartato (`segments.length < 2 && !hasExtension`).
**Effetto:** artefatti richiesti fuori whitelist diventano invisibili al cancello.

### C3. Fire-and-forget del task POST /api.task senza tracciamento durabile dell'esito (server.js:2421)
**Dove:** l'IIFE avviata a `server.js:2421` è `fire-and-forget`: `(async () => { ... })();` non viene awaitata né restituita. Se il processo Node crasha o viene riavviato, lo stato in memoria (`sessions` Map, `conv.events`, `conv.queue`) si perde. `persistSession` (server.js:1674) salva solo su eventi espliciti; non c'è persistenza automatica di ogni evento. Dopo riavvio, `/api/tasks` (server.js:3231) ricostruisce da `conv.messages` ma gli eventi (`done`/`error`) sono persi → `deriveTaskStatus` non può classificare.
**Effetto:** fallimenti si nascondono dopo un riavvio; non c'è traccia durabile di "task fallito".

### C4. `decideHarnessAI` delega la decisione a Aider che può restituire JSON invalido o null (server.js:1565-1580)
**Dove:** `decideViaAider` (server.js:861) restituisce `null` su qualsiasi errore (exit code ≠ 0, output vuoto, nessun JSON). `decideHarnessAI` cade poi su `nvidiaComplete` (server.js:1573) e infine su `fb` fallback deterministico (server.js:1579). Non c'è traccia visibile in UI di quale router ha deciso (aider vs nemotron vs fallback) oltre al campo `router`, e il motivo della scelta non è verificabile a posteriori (non viene salvato).
**Effetto:** il routing del task è opaco; se il router sbaglia harness, non c'è modo di auditare perché.

### C5. `withTimeout` su `routeStage0` e `decidiAmministratore` usa timeout fissi hardcoded (server.js:2440, 2499)
**Dove:** `withTimeout(routeStage0(task.trim()), 90000, 'stage0')` e `withTimeout(decidiAmministratore(...), 90000, 'amministratore')`. 90s possono essere insufficienti per Stage 0 su Chroma/Graphify freddo, oppure eccessivi (bloccano lo slot della coda per 90s).
**Effetto:** timeout silenziosi che spingono su fallback senza informare l'utente del perché.

### C6. `runOpenCode` itera su modelli NVIDIA senza tracciare quale modello ha successo (server.js:1802-1842)
**Dove:** il loop `for (const model of modelsToTry)` non registra in `conv.messages` quale modello ha effettivamente risposto. Il contenuto finale viene pushato con `harness: finalHarness` (server.js:2745) ma senza il modello usato.
**Effetto:** impossibile auditare quale modello Zen/NVIDIA ha prodotto l'output; `aggiornaEsitoModello` (amministratore.js:100) non può essere correlato all'output reale.

### C7. `mcp_call` / `listMcpTools` avviano un processo MCP per ogni chiamata senza pooling (server.js:442-702)
**Dove:** ogni `mcpCall` fa `spawn(cmd, cmdArgs)` e fa handshake JSON-RPC (initialize → initialized → tools/call). Ogni chiamata è un nuovo processo. Non c'è caching della sessione MCP né riutilizzo dello stdio.
**Effetto:** collo di bottiglia su chiamate MCP ripetute; latenza aggiuntiva per handshake su ogni tool call.

### C8. `saveToScriptArchive` esegue Python in fire-and-forget senza attendere esito (server.js:1191-1206)
**Dove:** `spawn(SCRIPTS_PY, [SCRIPTS_ARCHIVE, 'add'], ...)` con `child.unref()` e nessun listener di esito. Se lo script Python fallisce, l'errore è silenzioso.
**Effetto:** l'archivio script può perdere voci senza che nessuno lo sappia.

### C9. `decidiAmministratore` esegue il Council 5 agenti in sequenza `for..of await` (amministratore.js:996, eseguiCicloCinqueAgentiNVIDIA:804)
**Dove:** commento esplicito "SEMPRE 5 agenti sequenziali (for..of await, mai Promise.all)". Ogni agente chiama NVIDIA API o CLI opencode/hermes. 5 chiamate sequenziali × 60-120s = 5-10 min per una decisione.
**Effetto:** collo di bottiglia enorme su ogni task; l'utente attende minuti prima che il worker parta.

### C10. `validateDecision` accetta `ciclo_5_agenti` senza validare modelli/harness (amministratore.js:926-950)
**Dove:** se `decision.ciclo_5_agenti === true`, la validazione salta i controlli `validModels`/`validHarnesses` e accetta qualsiasi `harness` string + `personalita` + `motivo`.
**Effetto:** il Council può restituire un harness inesistente o non installato; il worker poi fallisce con fallback opaco.

### C11. `nvidiaComplete` e `nvidiaStream` hanno solo 2 tentativi e nessun circuit breaker (server.js:1509, 2153)
**Dove:** `nvidiaComplete` riprova 1 volta dopo `nvidiaRetryDelayMs()` (1-2s). `nvidiaStream` stesso. Non c'è backoff esponenziale, non c'è circuit breaker che apra dopo N rate-limit consecutivi.
**Effetto:** sotto rate-limit NVIDIA, il backend continua a chiamare l'API sprecando tempo e slot di coda.

### C12. `decideHarnessAI` usa `explicitMatch` su `head.match(...)` che può falsamente classificare (server.js:1527-1534)
**Dove:** se il task contiene la parola "claude" o "codex" in qualsiasi contesto (anche menzionandoli come esempio), il router assegna quell'harness anche se il binario non è installato (`runClaude` controlla `fs.existsSync(bin)` solo a esecuzione, server.js:2222-2223).
**Effetto:** task instradato su harness assente → errore scoperto solo a esecuzione.

### C13. `verifyEsitoPacket` e `runHarness` non verificano che gli MCP dichiarati nel sommario siano stati effettivamente usati in modo verificabile (server.js:2758-2794)
**Dove:** il controllo su `unused` usa regex sul testo del sommario (`srvRe.test(summaryText)`) e `usedMcpTools` (tool eventi emessi). Un modello può scrivere "github: non usato, motivo: non pertinente" nel sommario senza aver mai chiamato Code Mode, e passa (`hasDeclaredReason` = true). La verifica è sulla dichiarazione, non sull'esecuzione reale.
**Effetto:** i modelli possono dichiarare "ho usato GitHub" senza averlo fatto, e il cancello lo accetta.

### C14. `sessionHandoffDir` punta a `~/Documents/AI-Agent-Memory/sessions` fuori dal repo (server.js:354)
**Dove:** `SESSION_HANDOFF_DIR` è assoluto fuori da `/Users/apple/Desktop/LIA`. I report di task finiscono fuori dal versioning e dal graphify root.
**Effetto:** i marker di completamento (file su disco richiesti dall'utente) non sono nel repo LIA, non indicizzati da graphify/Chroma, persi se si cambia macchina.

### C15. `execFile('hermes', ...)` in `callHermesNemotron` senza gestione timeout esplicita oltre execFile (amministratore.js:709-711)
**Dove:** `execFile` ha `timeout: 120000` ma se scade, `err` arriva e `resolve(null)` senza distinguere timeout da errore. Stesso per `callOpenCodeNemotron`.
**Effetto:** timeout silenziosi, nessun evento di "stall" inviato al frontend.

---

## 3. PER OGNI PUNTO CRITICO: COME LO SISTEMEREI (concreto)

### C1 → Gate sul contenuto testuale, non solo sugli artefatti
In `task_verification.js` aggiungere `verifyWorkerClaims(task, output, baseDir)` che:
- estrae dal `task` le frasi "ho creato/scritto/salvato <path>" e verifica che il path esista su disco (`verifyRequestedOutputs` già lo fa, ma va esteso ai path menzionati nell'output del modello).
- se il task contiene verbi di output (`OUTPUT_VERBS`) ma `extractAllRequestedOutputs` è vuoto, il cancello restituisce `respinta` con `missing: ["output_testuale_non_verificabile"]` e il worker deve riscrivere dichiarando path reali.
- In `server.js:runHarness` (2626), chiamare questo gate dopo `verifyOutputOrThrow` e bloccare se fallisce.

### C2 → Estendere whitelist e gestire path root
In `task_verification.js:121`, togliere la whitelist restrittiva e usare solo anti-traversal (path dentro `TASK_REPO_ROOT` o sotto `/Users/apple/Desktop/`), oppure accettare path assoluti normalizzati. Per `extractRequestedOutputPaths`, accettare anche segmenti >=1 con estensione (per `/report.md`).

### C3 → Persistenza durabile di ogni evento
In `server.js`, dopo ogni `broadcast` (o in `persistSession` chiamato da `append`-like), scrivere l'evento su file JSONL per sessione (`SESSIONS_DIR/<sid>/events.jsonl`). Aggiungere endpoint `GET /api/tasks/:taskId` che ricostruisca lo stato da file anche dopo riavvio. Non modificare `server.js` per il vincolo del task (solo lettura), ma nel report lo indico come correzione da fare fuori vincolo.

### C4 → Tracciare il router scelto e salvarlo
In `server.js:2558-2568`, il broadcast `harness` include già `router`. Aggiungere salvataggio di `router` e `decideError`/`stage0Error` in `conv.messages` come messaggio di sistema, e nell'endpoint `/api/tasks` esporre il campo `router` per auditing.

### C5 → Timeout configurabili e meno rigidi
Sostituire `90000` con env `LIA_STAGE0_TIMEOUT_MS` (default 90s) e `LIA_ADMIN_TIMEOUT_MS` (default 90s). Aggiungere log `[stage0] timeout` / `[amministratore] timeout` con il tempo reale impiegato, visibile via `broadcast('warning')`.

### C6 → Registrare il modello usato
In `runOpenCode` (server.js:1802), dopo il loop, salvare `conv.modelloUltimo = model` e includerlo in `conv.messages.push({..., modello: model})` (server.js:2745). Esporlo nell'evento `done`.

### C7 → Sessione MCP persistente
In `mcpCall`/`listMcpTools`, mantenere un `Map<serverName, {child, stdin, pendingRequests}>` per riutilizzare lo stesso processo MCP across chiamate nello stesso server, con riconnessione automatica su `close`/`error`.

### C8 → Attendere l'esito dell'archivio
Rendere `saveToScriptAsync` che restituisce una Promise e `await`la in `server.js:2747-2750` e `2940-2943`. Loggare l'errore invece di inghiottirlo.

### C9 → Parallelizzare il Council con limite
In `amministratore.js:eseguiCicloCinqueAgentiNVIDIA`, eseguire gli agenti 2-5 in parallelo con `Promise.all` (max 3 concorrenti per non saturare NVIDIA), mantenendo l'agente 1 (Zen) sequenziale se presente. Riduce da ~5-10 min a ~2-3 min.

### C10 → Validare harness/modello anche per ciclo_5_agenti
In `amministratore.js:validateDecision`, rimuovere lo shortcut che salta `validModels`/`validHarnesses`; oppure validare che `decision.harness` esista in `VALID_HARNESSES` (importato da server.js) e che `decision.modello_zen` (se non null) sia in `validModels`.

### C11 → Circuit breaker su NVIDIA
Aggiungere `nvidiaCircuitBreaker` (contatore di rate-limit consecutivi; se >= 3 in 5 min, blocca chiamate NVIDIA per 60s e restituisce errore "rate limit protetto" senza chiamare l'API). Applicare in `nvidiaComplete` e `nvidiaStream`.

### C12 → Verificare esistenza binario prima di assegnare harness
In `decideHarnessAI` (server.js:1536-1548), quando `explicitMatch` restituisce un harness, verificare che il binario esista (`fs.existsSync` per vscode/claude/codex/copilot) o che sia in `VALID_HARNESSES`; altrimenti ignorare l'esplicito e usare il fallback.

### C13 → Verifica reale degli MCP, non solo dichiarazione
In `server.js:2758-2794`, sostituire il controllo regex sul sommario con il controllo su `usedMcpTools` (eventi `tool` emessi durante l'esecuzione). Se un MCP è in `finalMcpScelti` con punteggio >= 0.5 e non appare in `usedMcpTools` e non c'è dichiarazione di `non usato` nel sommario → `respinta`. La dichiarazione "non usato" deve essere confermata da un campo `mcp_non_usati` nel sommario strutturato, non da regex.

### C14 → Scrivere handoff dentro il repo
Cambiare `SESSION_HANDOFF_DIR` default a `path.join(TASK_REPO_ROOT, '.handoffs', 'sessions')` (dentro `/Users/apple/Desktop/LIA`), così i marker sono nel repo, indicizzati da graphify/Chroma, e versionabili.

### C15 → Distinguere timeout da errore negli execFile
In `callHermesNemotron`/`callOpenCodeNemotron` (amministratore.js:709, 724), intercettare `err.code === 'ETIMEDOUT'` o `err.killed` e restituire oggetto `{ timeout: true }` invece di `null`, così il chiamante può emettere evento `stall` al frontend.

---

## 4. COSA POTENZIARE (per valore utente, in ordine)

**P1. Cancello deterministico su contenuto reale (non solo dichiarazione).** Oggi il worker può dichiarare "fatto" senza file. Potenziare `task_verification.js` con verifica che gli output dichiarati nel task esistano e non siano vuoti, e che le affermazioni del modello corrispondano a file su disco. Valore: elimina il problema principale (modelli che mentono).

**P2. Orto dei worker: harness "esecutore-verificatore".** Aggiungere un harness dedicato che, dopo che il worker ha prodotto l'output, riesegue una verifica indipendente (es. `grep` per marker, esecuzione di test se presenti, lettura dei file prodotti). Valore: fiducia nell'output senza intervento manuale.

**P3. Persistenza sessioni e task su disco (JSONL per sessione).** Oggi la memoria è in RAM (`sessions` Map). Potenziare con append-only JSONL per ogni evento, così dopo riavvio si ricostruisce lo stato. Valore: affidabilità, audit, ripresa dopo crash.

**P4. Parallelismo del Council (5 agenti).** Da sequenziale a parallelo (max 3 concorrenti). Valore: riduce il tempo di decisione da minuti a pochi secondi-minuti.

**P5. Circuit breaker e retry intelligente su NVIDIA API.** Oggi 2 tentativi fissi. Potenziare con backoff esponenziale e circuit breaker. Valore: meno fallback silenziosi sotto rate-limit.

**P6. Tracciamento del modello per output.** Salvare quale modello Zen/NVIDIA ha prodotto ogni output. Valore: correlazione successo/fallimento → `aggiornaEsitoModello` diventa utile davvero per scegliere il modello migliore.

**P7. MCP session pooling.** Riutilizzare processi MCP invece di ri-spawnare per ogni chiamata. Valore: latenza inferiore su chiamate MCP ripetute (GitHub, exa, firecrawl).

**P8. UI: stato task durabile e visibile.** Oggi `/api/events` è polling su memoria. Potenziare con endpoint `/api/tasks/:id` che legge da JSONL persistente. Valore: l'utente vede lo stato anche dopo ricarica pagina.

---

## 5. COSA NON TOCCAREI E PERCHÉ

1. **`backend/server.js` linea 3367 `if (require.main === module)` e `module.exports` (3371-3388)** — già presente e consente l'import per test senza avviare il server. Non toccare perché è il pattern che permette il testing read-only e l'iniezione in altri moduli.

2. **`task_queue.js` (intero, 59 righe)** — implementazione p-queue semplice, corretta, con priorità e FIFO stabile. Non ha bug evidenti; toccarla rischia di introdurre race condition sulla coda.

3. **`task_packet.js` (intero, 108 righe)** — formato tipizzato con validazione deterministica, doppia selezione MCP (amministrazione vs worker), `verificaEsitoPacket` con stati `gate_superato | respinta | nessun_criterio`. È il cuore del cancello deterministico richiesto dall'utente; non va toccato.

4. **`verification_graph.js` (intero, 56 righe)** — topologia fissa `START → verifica_esito → [worker →] END`, compilata una volta. È corretta e minimalista; non va modificata.

5. **`mcp_code_mode.js` (intero, 164 righe)** — sandbox `vm` documentata come non-sicura, API `tools.<server>.<metodo>`, rate-limit retry su GitHub. È l'unico canale per MCP non nativi (GitHub); toccarlo rompe il contratto "GitHub solo via Code Mode".

6. **`app.use(express.static(...))` e `/api/workspace/files` (server.js:25, 359)** — servono il frontend statico; non toccare per non rompere l'UI.

7. **Frontend mobile (`frontend/mobile/`)** — PWA separata con proprio `server.js`; non è parte del backend LIA principale e non è in scope della recensione architetturale backend.

8. **`CONTEXT_LIMIT = 200000`, `COMPACT_KEEP = 6` (server.js:99-100)** — già usati da `maybeCompact`/`maybeCompactAdmin`; toccarli cambia il comportamento di compattazione delle conversazioni senza beneficio chiaro.

---

## 6. PROVE PATH:LINE RIASSUNTIVE

| Tema | Prova |
|------|-------|
| Stack | server.js:1-9 (express, cors, helmet, multer), server.js:63-77 (modelli NVIDIA/DeepSeek/OpenCode), server.js:147-157 (Chroma/db_status.py, graphify) |
| Flusso POST→risultato | server.js:2386 (POST /api.task), server.js:2421 (IIFE background), server.js:2598 (conv.queue), server.js:2626-2631 (runHarness+verifyOutputOrThrow), server.js:2798 (emit done), server.js:1731 (GET /api.events polling) |
| Chi decide | server.js:1522 (decideHarnessAI), amministratore.js:992 (decidiAmministratore, Council 5 agenti), server.js:2483-2520 (amministratore in background POST /api.task) |
| Chi esegue | server.js:1802 (runOpenCode), server.js:2005 (runAider), server.js:2076 (runHermes), server.js:2181 (runDsh/deepseek), server.js:2217 (runVscode), server.js:2221 (runClaude), server.js:2244 (runCodex), server.js:2264 (runCopilot) |
| Cancello deterministico | task_packet.js:99 (verificaEsitoPacket), task_verification.js:183 (verifyRequestedOutputs), server.js:2613-2625 (verifyOutputOrThrow), server.js:2758-2794 (verifica MCP usati) |
| DSH vs altri | harness/registry.json (deepseek usa opencode con model nemotron, non dsh reale); server.js:2181 (runDsh chiama DSH_BIN). DSH non è dimostrabilmente migliore: registry.json mappa "deepseek" su opencode+nemotron (stesso modello di altri), non su un vero dsh binario separato. |
| MCP registry | server.js:407-440 (loadMcpRegistry, listMcpServers), server.js:442-702 (listMcpTools, mcpCall spawn per chiamata), backend/mcp_code_mode.js (executeCodeMode, tools.API unificata) |
| MCP GitHub | server.js:3309-3333 (POST /api/mcp/code-mode), server.js:2696-2701 (prompt istruisce worker a usare POST /api.mcp.code-mode per GitHub) |

---

**Fine report.** Artefatti attesi presenti e non vuoti: `backend/server.js` (3388 righe), `backend/task_verification.js` (246 righe), `backend/task_packet.js` (108 righe), `backend/task_queue.js` (59 righe) — tutti esistono, letti integralmente, contenuto plausibile. Nessuna modifica applicata (vincolo read-only rispettato).
