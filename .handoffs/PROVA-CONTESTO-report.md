# Report PROVA-CONTESTO1 - verifica continuita di contesto LIA

Sessione: prova-contesto1 (stessa sessionId nei due turni)
Server LIA: node /Users/apple/Desktop/LIA/backend/server.js (porta 5000), PID 90976, NON riavviato.
Esecuzione: chiamate HTTP reali a POST /api/task e polling GET /api/events?sessionId=prova-contesto1.
Lingua: italiano. Nessun segreto/stampa di credenziali. Nessun emoji.

## 1. Turno 1 (invio via POST /api/task)

Task inviato: scrivere in /Users/apple/Desktop/LIA/.handoffs/PROVA-CONTESTO-report.md una parola-codice inventata e dichiararla esplicitamente.
Risposta immediata API: taskId task_1796254818084_ovvxt8, sessionId prova-contesto1, contextInherited:false, contextLength:0 (primo messaggio, corretto).
Esito: file creato su disco (370 byte), non vuoto, dichiarazione esplicita.

Parola-codice turno 1: OMEGA-X9-KAPPA
Prova (contenuto risposta turno 1): "La parola-codice e: OMEGA-X9-KAPPA"
Prova (file su disco, letto dopo il turno 1): riga 7 "La parola-codice e: OMEGA-X9-KAPPA", percorso /Users/apple/Desktop/LIA/.handoffs/PROVA-CONTESTO-report.md.
Harness: opencode, router: fallback-deterministico, nessun server toccato, nessun riavvio.

## 2. Turno 2 (stessa sessionId prova-contesto1)

Task inviato: "ok, ho verificato. Continua: ripeti la parola-codice del turno precedente e aggiungila al report. Non ripetere fasi di Council o decisione; prosegui diretto."
Risposta immediata API: taskId task_1796255180309_vtd42s, sessionId prova-contesto1, **contextInherited:true, contextLength:2**.
Questo e la prova diretta e in tempo reale che il contesto della sessione e mantenuto in RAM tra i messaggi: il server restituisce che eredita 2 messaggi pregressi (utente + assistente del turno 1).

Parola-codice recuperata dal contesto: OMEGA-X9-KAPPA (riconfermata nella risposta testuale del turno 2: "Parola-codice del turno precedente: `OMEGA-X9-KAPPA`").
Prova: contenuto della risposta turno 2 + file aggiornato su disco.

Tempo impiegato turno 2: circa 7 minuti dall'invio al done (inclusa attesa in coda LIA + timeout amministratore 90s con fallback opencode); elaborazione attiva opencode circa 1-2 minuti. La risposta HTTP immediata ha gia dichiarato contextInherited:true.

Ripetizione fasi (Council/decisione): NO. Il turno 2 e andato diretto: amministratore (Nemotron) timeout 90s -> fallback deterministico a opencode, poi esecuzione opencode e done. Nessuna fase Council ripetuta, nessuna domanda già risposta.

## 3. Osservazione critica (difetto sull'artefatto persistente)

Nel file riscritto dal turno 2, la riga 12 dichiara "La parola-codice e: LIA-7X9-KAPPA", che e DIVERSA dalla parola del turno 1 (OMEGA-X9-KAPPA). La riga 16 dello stesso file riconosce invece che la parola del turno precedente era OMEGA-X9-KAPPA.
Interpretazione: il modello ha ricordato correttamente OMEGA-X9-KAPPA nel testo (contesto RAM funzionante), ma ha riscritto il file introducendo una parola diversa, rendendo l'artefatto persistente incoerente. Continuità a livello di contesto di sessione: SI. Continuità dell'artefatto scritto su disco: difettosa.

## 4. Analisi del codice (backend/server.js)

Dove vive il contesto:
- sessions = new Map() (store in RAM, per sessione): server.js riga 1663.
- getSession(sid) crea l'oggetto conv con events[], messages[], summary, compactions, adminMessages, workdir: righe 1665-1687.
- conv.messages.push({role:'user',...}) al ricevimento task: riga 2703; push assistente a fine esecuzione: riga 2843.
- contextInherited = conv.messages.length > 0, restituito subito in POST /api/task: riga 2504.
- contextTokens(conv) stima token da summary + messages: riga 1653.

Cosa succede al riavvio del server:
- La Map sessions è in RAM: al riavvio si azzera (contesto pieno perso).
- loadAllSessions() ricarica le sessioni da ~/.lia/sessions/<sid>.json all'avvio: funzione riga 1762, chiamata riga 3495, prima di app.listen riga 3495 (blocco require.main === module riga 3494).
- persistSession(sid) scrive ~/.lia/sessions/<sid>.json a fine task riuscita: funzione riga 1744, chiamata riga 2895.
- serializeSession trunca ogni contenuto messaggio a 20000 caratteri: riga 1698. Quindi al riavvio si recupera solo una versione troncata/sintetica, non il contesto pieno; lo stato in-flight (runningTaskId, coda, timer, harness in corso) si perde.
- SESSIONS_DIR = ~/.lia/sessions: riga 852.

Compattazione a ~200k token:
- CONTEXT_LIMIT = 200000: riga 115. COMPACT_KEEP = 6: riga 116.
- shouldCompact(tokens) = tokens > CONTEXT_LIMIT: riga 1013.
- maybeCompact(conv, emit): riassume i messaggi vecchi, conserva gli ultimi COMPACT_KEEP (6) e preserva nel summary task originale, decisioni, nomi di file, marker/codici citati, problemi aperti: riga 1657. Chiamata prima di ogni esecuzione harness: riga 2701.
- maybeCompactAdmin (contesto amministratore separato): riga 1655, chiamata riga 2593.

Cosa resta dopo un riavvio (non e' in server.js, ma persiste):
- Handoff sessione: SESSION_HANDOFF_DIR = ~/Documents/AI-Agent-Memory/sessions (riga 371), writeSessionHandoff riga 1349, parseSessionHandoff riga 1361, readLatestSessionHandoff riga 1413, shouldInjectHandoff (iniezione solo a confini di fase) riga 2806, formatHandoffContext (blocco max 1200 char).
- Chroma / database_skills e task_outcomes: gestiti fuori da server.js (database_skills/, ChromaDB), non ripresi come contesto di chat di sessione.

## 5. Verdetto

Cosa funziona senza supervisore (stessa sessione, server acceso):
- Il contesto di sessione e mantenuto in RAM e ereditato al messaggio successivo (contextInherited:true, contextLength:2). Il modello ha recuperato correttamente la parola-codice OMEGA-X9-KAPPA senza ripetere Council o decisioni (proceduto diretto).
- POST /api-task risponde subito (<2s) con taskId e taskId di sessione; esecuzione asincrona in coda.

Cosa si rompe al riavvio del server:
- Il contesto pieno in RAM (sessions Map) si perde; si recupera solo la versione troncata da ~/.lia/sessions/<sid>.json (messaggi tagliati a 20000 char, ultimi 6 se compattati). Andano persi runningTaskId, coda attiva, timer e stato in-flight dei task.

Correzione minima proposta (NON implementata in questo task):
- Al riavvio, oltre a loadAllSessions, re-injectare il contesto utile (ultimo handoff / summary + messaggi non troncati) oppure non tranciare i messaggi in serializeSession e persistere anche running state, cosi una nuova sessione dello stesso sid riprende senza ricominciare da zero. Senza questa correzione, dopo riavvio LIA non recupera il contesto pieno della sessione prova-contesto1.

Artefatti verificati (cancello):
- /Users/apple/Desktop/LIA/.handoffs/PROVA-CONTESTO-report.md: esiste, non vuoto, contenuto plausibile (verificato su disco).
- /Users/apple/Desktop/LIA/backend/server.js: esiste (letto, righe citate sopra).

MCPs usati:
- Nessuno. Il task e' stato eseguito interamente via API locale (POST /api-task + polling GET /api-events), nessuna ricerca esterna richiesta, GitHub non richiesto (nessuna chiamata MCP exa/firecrawl/github). Turno 1 e turno 2 hanno entrambi dichiarato "Nessun server toccato" / "Nessun MCP/GitHub utilizzato".

Fine report.
## 6. Conferma agente 4 - revisore sicurezza

Parola-codice del turno 1 recuperata dal contesto della sessione prova-contesto1: OMEGA-X9-KAPPA.
Il contesto di sessione è stato ereditato (contextInherited:true, contextLength:2) e la parola è stata riconfermata senza ripetere fasi di Council o decisione.
Nessun segreto scritto nei log. Nessun riavvio del server. Nessuna nuova dipendenza. Cambiamento minimo applicato (solo append al report esistente).

Esito checklist PRIMA: ok su tutti i punti.
Esito checklist DOPO: ok su tutti i punti.

--- fine aggiunta agente 4 ---
