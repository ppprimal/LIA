# Prompt di correzione per LIA — esito critica severa 2026-12-01

Regole comuni a tutti i prompt: italiano, niente emoji, mai riavviare o uccidere il server su porta 5000, mai cancellare collezioni Chroma o dati utente, backup prima di modificare, verifica reale prima di dichiarare fatto (sintassi `node --check`, test mirato, chiamata API reale), report finale con file toccati e prove.

## P1 — Graphify fuori dal percorso critico (priorità massima)

Sei LIA. Problema misurato: ogni `POST /api/task` esegue prima `ensureGraphifyUpdated` in `backend/server.js` (`graphify update` su tutto il repo + `ingest_graphify.py`, timeout 900000 ms, lock globale). Un task banale ("rispondi solo OK") resta bloccato oltre 65 secondi con zero token.
Intervento: 1) il pre-step NON deve bloccare l'avvio del worker: rendilo asincrono in background, il worker parte subito e Stage 0 legge il grafo esistente; 2) sostituisci l'update completo con aggiornamento incrementale sui file cambiati (hash SHA-256, come fanno i progetti GitHub pi-code-graph e codegraph-network) oppure, se Graphify non supporta l'incrementale, limita l'update ai percorsi toccati dal task; 3) timeout pre-step massimo 30 s con warning visibile in UI, mai 15 minuti; 4) mantieni `LIA_GRAPHIFY_PRE_TASK=0` come interruttore di emergenza.
Verifica: invia "Rispondi solo con la parola: VELOCE_OK" e misura che il primo token/evento worker arrivi entro 15 secondi; riporta tempi prima/dopo.

## P2 — ChromaDB: un solo scrittore, niente crash

Sei LIA. Problema misurato: `query_vault.py` e `ingest_graphify.py` aprono lo stesso `PersistentClient` su `database_vault/chroma` in parallelo; macOS segnala SIGSEGV in `chromadb_rust_bindings.abi3.so` e `POST /api/stage0/route` risponde "bridge fallito dopo 4 tentativi: bridge stdout vuoto" con probabilità nulla. Chroma embedded è single-writer (confermato da issue GitHub chroma-mcp/claude-mem 2638 e MemPalace 1202).
Intervento: 1) serializza tutti gli accessi Chroma con un lock file inter-processo (un solo processo per volta su ogni store); 2) gli ingest non devono mai girare mentre una query Stage 0 è in corso e viceversa; 3) se il bridge fallisce, Stage 0 deve dichiararlo in UI come degrado esplicito, non restituire array vuoti silenziosi; 4) valuta in un report separato la migrazione a Chroma in modalità client/server.
Verifica: 5 chiamate consecutive a `POST /api/stage0/route` devono restituire eventi e sessioni simili non vuoti, senza nuovi crash nei log di sistema.

## P3 — Valutazione MCP parallela

Sei LIA. Problema misurato: `POST /api/langgraph/mcp-evaluate` non risponde entro 25 secondi: `evaluateMcpForTask` in `backend/langgraph/mcp_select.js` scorre 34 server in sequenza, ognuno con timeout fino a 15 s.
Intervento: 1) valuta i server con concorrenza limitata (`Promise.all` a lotti di 6); 2) usa sempre la cache su disco esistente (`mcp_tools_cache.json`) prima di chiamare `tools/list`; 3) timeout per server 3 s, timeout totale 10 s con risultati parziali dichiarati.
Verifica: `mcp-evaluate` con prompt "cerca su github una libreria react" deve rispondere entro 10 secondi indicando github tra i scelti.

## P4 — Collegare il Council all'Amministratore

Sei LIA. Problema misurato: `backend/amministratore/council.js` (assemblea di modelli Zen con lenti diverse, giudice e tetto giornaliero) non è mai importato dal flusso task: `decidiAmministratore` fa una sola chiamata Nemotron. Il concetto voluto è: assemblea di modelli OpenCode Zen gratuiti con personalità, skill e repo diversi che si confrontano sulla task (prima valutano Graphify e Chroma), decidono insieme, passano il piano al worker Nemotron/NVIDIA sull'harness scelto (con cambio harness in corsa se serve), a fine worker il Council rivede il risultato e rimanda correzioni in loop finché non approva.
Intervento: 1) cabla `council.js` dentro `decidiAmministratore` mantenendo il fallback attuale se il Council fallisce o supera il budget; 2) ogni seggio riceve lo stesso dossier (task, esito Stage 0/Chroma, dipendenze Graphify pertinenti) ma personalità e skill diverse; 3) il verdetto del giudice diventa la decisione harness/modello/piano passata al worker; 4) a fine worker, il Council riceve risultato e verifica (`task_verification.js`) e può imporre un giro di correzione, massimo 2 giri.
Verifica: task di prova con file da creare; riporta dossier, verdetti dei seggi, decisione del giudice ed eventuale giro di correzione.

## P5 — Frontend: leggibilità e verità

Sei LIA. Problemi misurati da screenshot reale: in tema chiaro lo stato vuoto, le chip di esempio e le descrizioni della Pipeline sono illeggibili (contrasto insufficiente); tutti gli ambienti mostrano badge ATTIVO anche a riposo.
Intervento solo su `frontend/index.html`, `frontend/src/styles.css`, `frontend/src/app.js`: 1) porta il testo secondario ad almeno 4,5:1 di contrasto in entrambi i temi, senza cambiare layout; 2) il badge ATTIVO compare solo sull'harness realmente selezionato dal task in corso; 3) descrivi in Pipeline solo gli harness restituiti da `GET /api/harnesses` (8: opencode, aider, hermes, deepseek, vscode, claude, codex, copilot), nessun nome cablato altrove; 4) niente nuovi file .bak: usa Git.
Verifica: screenshot prima/dopo con lo strumento Electron interno (`LIA_ELECTRON_SHOT`) e controllo contrasto dichiarato per i colori scelti.

## P6 — Checkpoint LangGraph persistente

Sei LIA. Problema: `backend/langgraph/decision_graph.js` usa `MemorySaver`: approvazioni e thread si perdono a ogni riavvio.
Intervento: sostituisci con checkpointer su file/SQLite locale nella cartella dati LIA, mantenendo la stessa interfaccia `createDecisionGraph`.
Verifica: avvia `/api/langgraph/run` su task deep, approva con `/resume` dopo una ri-lettura dello stato e dimostra che il thread sopravvive alla ricreazione del grafo.

## P7 — Code Mode: chiamarla sandbox è scorretto

Sei LIA. Problema: `backend/mcp_code_mode.js` presenta `vm` di Node come sandbox, ma `vm` non è un confine di sicurezza.
Intervento: 1) correggi commenti e nomi: è un esecutore comodo, non una sandbox; 2) consenti solo i server MCP scelti per quel task (lista passata dal chiamante), non tutti i 34; 3) mantieni timeout 30 s.
Verifica: uno script Code Mode che prova a usare un server non consentito deve fallire con errore esplicito.

## P8 — Suite test che non termina

Sei LIA. Problema misurato: `npm test` (`node --test test/*.test.js`, 26 file) resta appeso oltre 30 minuti senza output.
Intervento: esegui i file uno a uno con timeout 60 s ciascuno, identifica i file che si bloccano (probabili cause: Chroma, rete NVIDIA, processi figli non chiusi), correggi la causa nel test o nel codice senza saltare né indebolire i test.
Verifica: `npm test` completo termina con riepilogo pass/fail in meno di 10 minuti; riporta i file corretti.
