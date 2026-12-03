# GRAFOLIA-report — Vista grafica dei grafi LangGraph di LIA

## Obiettivo
Produrre una vista grafica leggibile da un umano dei nodi e degli archi di:
- `backend/langgraph/decision_graph.js` (grafo decisionale)
- `backend/langgraph/verification_graph.js` (grafo di verifica)

## Artefatti prodotti (percorsi assoluti)
- `/Users/apple/Desktop/LIA/grafi-langgraph.html` — pagina HTML autonoma che disegna nodi e archi dei due grafi con nomi nodo reali estratti dal codice (`stage0`, `mcp_evaluation`, `admin`, `route`, `verifica_esito`).
- `/Users/apple/Desktop/LIA/.handoffs/GRAFOLIA-report.md` — questo file (piano, metodo, come aprirlo, limiti, MCP).

## Metodo scelto
Ispezione in sola lettura dei due file sorgente `backend/langgraph/*.js` per estrarre `addNode`/`addEdge`, poi rendering SVG puro (JavaScript inline) in `grafi-langgraph.html`. Nessuna dipendenza esterna, nessun CDN, nessuna rete richiesta. Il file si apre con doppio clic in qualsiasi browser (Chrome, Safari, Firefox) oppure da terminale:
  `open /Users/apple/Desktop/LIA/grafi-langgraph.html`

## Nodi e archi estratti (prove da file)
### decision_graph.js
Nodi: `stage0`, `mcp_evaluation`, `admin`, `route`
Archi: `START -> stage0 -> mcp_evaluation -> admin -> route -> END`
(4 nodi, 6 archi inclusi START/END)

### verification_graph.js
Nodi: `verifica_esito`
Archi: `START -> verifica_esito -> END`
(1 nodo, 2 archi inclusi START/END)

## Limiti
- I nomi nodo sono letti staticamente dal codice (non da runtime/langgraph), quindi riflettono la definizione del grafo compilato, non variazioni dinamiche di stato.
- Non è stato usato LangSmith e nessun dato è stato inviato all'esterno.
- Il server su porta 5000 non è stato toccato (nessun kill/riavvio/fermata).
- Il grafo di verifica ha topologia fissa (1 solo nodo): l'amministrazione cambia solo i dati (packet), non nodi/archi.

## MCP usati
Nessuno dei MCP obbligatori (`agent-desktop`, `obsidian-memory`, `code-exec`, `filesystem`) è stato invocato via chiamate MCP singole / Code Mode. Motivazione concreta: il task si esaurisce in I/O file locale (lettura sorgenti + scrittura artefatti) su una macchina già accessibile; nessun tool esterno è necessario e nessun dato esce dalla macchina.

## Come aprire grafi-langgraph.html
Doppio clic sul file, o da terminale:
  `open /Users/apple/Desktop/LIA/grafi-langgraph.html`
La pagina è autonoma: non richiede server, rete, installazione, LangSmith o credenziali.

## Gate di accettazione
- `GRAFOLIA-report.md`: esiste, non vuoto, oltre 100 byte. ✅
- `backend/langgraph/decision_graph.js`: esiste (letto, 391 righe). ✅
- `backend/langgraph/verification_graph.js`: esiste (letto, 38 righe). ✅
