# Brief: aggiornamento graphify LIA + nodi database

Stato verificato: graphify-out aggiornato 23/11 02:26, 1.972 nodi / 3.002 archi da 154 file, MA hub inquinati da backup_cycle_*/src/app.js (decine di copie) e manca tutto il codice scritto dopo (amministratore orchestratore, council.js, supervisioni, Electron). Inoltre il grafo copre solo FILE: le collezioni Chroma del vault non sono nodi.

## Task
1. Rigenera il grafo graphify su /Users/apple/Desktop/LIA ESCLUDENDO: frontend/backup_cycle_*, frontend/backup_*, **/*.bak*, graphify-out stessa, node_modules, .handoffs. Includi backend/, tools/, frontend/src/, test/, server.
2. Aggiungi nodi-database: per ogni collezione Chroma del vault (database_vault/chroma via symlink OMEGA): un nodo `collection:<nome>` con conteggio documenti reale (leggi via chromadb o sqlite chroma), collegato con archi ai moduli che la interrogano (stage0, ingest_*, query_vault) se li trovi nel codice. NON creare nodi per singoli documenti (29.960: troppi), solo livello collezione + eventuali entità top già presenti in GRAPH_REPORT.
3. Output: graphify-out/ aggiornato (graph.json, graph.html, GRAPH_REPORT.md) + report in .handoffs/graphify-update-report.md con: nodi/archi prima/dopo, data generazione, elenco collezioni aggiunte con conteggi, conferma esclusione backup.
4. Verifica tu stessa: il nuovo graph.json contiene nodi per council.js, amministratore.js, supervisione e almeno le collezioni principali (vault_eventi, vault_sessioni o nomi reali letti dal DB).

## Vincoli
- Mai riavviare il server LIA. Niente install su disco interno (cache su OMEGA se serve).
- Se graphify CLI non è disponibile, usa lo script/metodo già presente nel repo (cerca come fu generato il grafo del 23/11: manifest.json in graphify-out) e documentalo nel report.
