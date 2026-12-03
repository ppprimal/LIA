# LIA - Correzioni giro 2 (delega monitorata)

## Regole comuni (valgono per tutti i prompt)
- Mai riavviare, uccidere o fermare il server su porta 5000. Mai cancellare collezioni Chroma o dati utente.
- Niente file `.bak`: per annullare una modifica usa Git.
- Vietato chiudere il task con sole frasi di intenzione ("let me check...", "verifico..."). Il task e' completo solo se hai modificato i file necessari E eseguito i test/comandi di prova indicati.
- Nel messaggio finale elenca: file modificati (path), comandi di test eseguiti con esito numerico (es. "15/15 pass"), e cosa NON sei riuscito a fare.
- Se un canale/modello non risponde, dichiaralo e passa al piano B indicato; non restare fermo.
- Disco quasi pieno (100%): non generare file grandi, non lanciare ingest completi.

## R1 - P2: Stage 0 / Chroma restituisce sempre vuoto (PRIORITA' MASSIMA)
Sintomo misurato il 1 dic: `POST /api/stage0/route` impiega ~30 s e risponde con `n: 0`, `probabilita: null`, `confronti` tutti a 0, `grafo_semantico: []`, `eventi_top: []`, pur essendoci 47.558 documenti in 19 collezioni (`vault_graphify` 15.475, `vault_eventi` 12.057).
Lavoro:
1. Ripercorri la catena `backend/stage0/router.js` -> bridge Python `backend/stage0/query_vault.py` -> Chroma. Trova dove i risultati si perdono: timeout del bridge, eccezioni ingoiate, lock `chroma_lock.py`, path della collezione, embedding model diverso tra ingest e query.
2. Correggi la causa radice. Ogni errore del bridge deve diventare visibile (log + campo errore nella risposta), mai un vuoto silenzioso.
3. Prova obbligatoria: `POST /api/stage0/route` con prompt "trova nel codice dove viene gestito il routing dei task" deve rispondere in < 10 s con `n > 0` e almeno una lista semantica non vuota. Riporta i numeri reali.
4. Test: `node --test test/stage0-router.test.js test/api-task-stage0.test.js` deve passare; riporta il conteggio.

## R2 - P4: collegare il Council all'Amministratore
Stato reale: `backend/amministratore/council.js` esiste ma non e' mai importato dal flusso task; dopo il worker nessuno rivede il risultato.
Lavoro:
1. Importa e usa il Council in `backend/amministratore/amministratore.js` (o nel punto del flusso dove il worker dichiara `done`): il Council valuta il risultato e, se bocciato, rimanda UNA correzione mirata al worker (loop massimo 2 giri, poi accetta dichiarando il limite).
2. Emetti eventi SSE distinguibili (`council` con verdetto e motivi) cosi' la revisione e' osservabile da `GET /api/events`.
3. Se il Council non puo' girare (modelli gratuiti non disponibili), il task deve comunque chiudersi dichiarando `council: non disponibile` nell'evento, mai silenzio.
4. Test: aggiungi o aggiorna un test in `test/` che simula un risultato worker scarso e verifica che parta almeno una richiesta di correzione. Riporta il conteggio dei test.

## R3 - P5: frontend leggibile e veritiero
Problemi: contrasto insufficiente dei testi secondari, badge/stato che possono mostrare informazioni non verificate, file CSS con blocchi `:root` ripetuti.
Lavoro solo su `frontend/src/styles.css`, `frontend/src/app.js`, `frontend/src/ui-components.js`, `frontend/index.html`:
1. Porta il colore dei testi secondari (token tipo `--ink-dim` o equivalente) a un contrasto >= 4.5:1 sullo sfondo reale; dichiara i due valori esadecimali e il rapporto calcolato.
2. Unifica i blocchi `:root` duplicati in uno solo, senza cambiare i colori approvati.
3. Badge e indicatori di stato: se il dato non e' verificato dal backend, l'etichetta deve dirlo (es. "non verificato") invece di mostrare un valore inventato.
4. Non reintrodurre Antigravity. Non stravolgere il layout.
5. Prove: `node --check frontend/src/app.js` e indica come hai calcolato il contrasto (valori e formula/risultato).

## R4 - P8: la suite di test deve terminare
Sintomo: `npm test` (`node --test test/*.test.js`) non termina (oltre 30 minuti, nessun esito).
Lavoro:
1. Esegui i file di test uno a uno con timeout esterno (es. `timeout 120 node --test test/<file>`) e identifica quale file/test resta appeso e perche' (server in ascolto mai chiuso, timer, processo figlio, attesa di rete/modello).
2. Correggi la causa nei test o nel codice sotto test: chiudi server e handle, niente attese infinite su modelli remoti (usa mock/fixture gia' presenti nel repo). Vietato saltare o cancellare test per farli "passare": se un test va disattivato, lascialo attivo e documenta nel finale perche' resta rosso.
3. Aggiungi un guardiano: ogni file di test deve finire entro 120 s; se aggiungi uno script, deve stampare per-file esito e durata.
4. Prova obbligatoria: riporta la tabella per-file (nome, pass/fail, durata) e il totale finale di `npm test` con durata complessiva, qualunque sia l'esito.

## R5 - Finiture P1 + P6: avvio rapido reale e checkpoint verificato
P1 e' a meta': Graphify non blocca piu', ma un task banale impiega ancora oltre 60 s prima del primo evento del worker perche' la decisione (harness/modello) resta lenta.
1. Per task banali/corti (solo testo, nessuna modifica file richiesta) introduci un percorso rapido: decisione harness/modello con tetto di 5 s e fallback immediato al default gia' usato (`immediate-fallback`), poi worker. Obiettivo misurato: primo evento `harness` o `status: avvio agente reale` entro 15 s dall'invio su task "Rispondi solo con la parola: VELOCE_OK". Riporta i tempi misurati (timestamp eventi).
2. Graphify in background fallisce (`exit null` su file `apply.json` ecc.): rendi l'errore non rumoroso ma tracciato (un solo warning per task, gia' presente: verifica) e non ritentare l'update completo a ogni task se l'ultimo tentativo e' fallito da meno di 10 minuti (cooldown con timestamp persistente su file piccolo, es. `graphify-out/.last_update_attempt`).
3. P6: il checkpointer SQLite custom in `backend/langgraph/decision_graph.js` esiste e scrive in `database_checkpoints/`, ma manca la prova di persistenza: aggiungi/esegui un test che crea un checkpoint, crea una NUOVA istanza del grafo/checkpointer e verifica che lo stato si rilegga uguale. Riporta esito e path del DB usato dal test (usa un DB temporaneo, non quello reale).
4. Test esistenti `test/langgraph-decision.test.js` e `test/langgraph-mcp.test.js` devono restare verdi: riporta i conteggi.
