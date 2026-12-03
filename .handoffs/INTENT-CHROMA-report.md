# Report TASK INTENT-DA-CHROMA

## Oggetto
Modulo `backend/user_intent.js` per l'espansione strutturata delle intenzioni utente da Chroma, con test in `test/user-intent.test.js` e report in `.handoffs/INTENT-CHROMA-report.md`.

## Stato
Completato. Artefatti verificati esistenti, non vuoti e con contenuto plausibile.

## Artefatti prodotti
- `backend/user_intent.js` (298 righe)
- `test/user-intent.test.js` (138 righe)
- `.handoffs/INTENT-CHROMA-report.md` (questo file)

## Design
Il modulo espone `espandiIntento(prompt, options)` che:
1. valida il prompt (stringa non vuota, max 4000 char);
2. interroga Chroma in sola lettura tramite l'helper esistente `backend/stage0/query_vault_v2.py` (child_process spawn, stesso pattern di `backend/stage0/router.js`);
3. considera come evidenza solo le sessioni simili con `esito === 'successo'`;
4. riconosce le azioni implicite da parole chiave (ricerca_github, report, verifica, implementazione, frontend_ui);
5. assegna confidenza per tipo (hit-rate empirico delle sessioni riuscite, campione, distanza media delle fonti) e confidenza complessiva;
6. cita le fonti (sessione, evento, grafo, skill_repo, obsidian) con testo, distanza, esito/campo/fonte;
7. restituisce solo una proposta (`esegueAutomaticamente: false`), senza eseguire nulla.

Il bridge è iniettabile (`creaModuloIntent({ runBridge })`) per rendere testabile il modulo senza toccare Chroma/Ollama in produzione.

## Test
Eseguiti con `node --test test/user-intent.test.js`: 9/9 passati.
Copertura: espansione con azioni/fonti/confidenza in [0,1]; solo sessioni riuscite come evidenza; prompt vuoto -> espansione vuota senza errori; assenza di sessioni riuscite -> hitRate null e confidenza bassa; errore bridge gestito con grazia (espansione vuota, errore in meta, nessun throw); riconoscimento keyword; esportazioni del modulo predefinito.

Regressione su test correlati (chroma-votes, circuit-breaker, devils-advocate, langchain-components): 37/37 passati, 0 falliti.

Il suite completo `node --test test/*.test.js` non e' stato eseguito per intero perché alcuni test di integrazione avviano il bridge Python/Chroma reale e superano il timeout; non e' correlato a queste modifiche.

## Vincoli rispettati
- Nessun riavvio, arresto o kill del server LIA (porta 5000).
- Nessuna scrittura su Chroma: sola lettura tramite `query_vault_v2.py` (`get_collection` + `query`).
- Nessun emoji nel codice e nel report.
- Nessun segreto stampato.
- Nessuna esecuzione automatica delle azioni proposte: solo proposta da mostrare/loggare.

## Prossimo passo (non eseguito qui)
Il worker propone la chiusura; il nodo finale deterministico decidera sugli artefatti, poi l'amministrazione giudichera la qualita. Si consiglia di integrare `user_intent` nel flusso `POST /api/task` di `server.js` come proposta preliminare prima dell'esecuzione, dietro approvazione.
