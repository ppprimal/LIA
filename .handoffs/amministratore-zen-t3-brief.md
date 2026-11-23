# Tranche 3 — Decisione amministratore reale + runner col modello scelto + feedback

## Stato verificato dall'orchestratore
- Nodo `amministratore` attivo in produzione: `/api/langgraph/run` restituisce `amministratore.modello_zen` e si ferma al gate `awaiting_approval`.
- Problema: la decisione arriva SEMPRE dal fallback deterministico perche la chiamata al modello amministratore (endpoint configurato per Aider) non risponde o risponde invalida. Il fallback funziona, ma l'intelligenza dell'amministratore non e ancora reale.

## Task
1. **Decisione reale**: in `backend/amministratore/amministratore.js`, dopo il tentativo sull'endpoint Aider, aggiungi un secondo tentativo via OpenCode Zen: `opencode run -m opencode/nemotron-3.5-lightning-free` (verificato OK, 43,5s) con prompt breve che chiede SOLO il JSON decisione. Timeout complessivo decisione <= 150s. Ordine: endpoint veloce -> Zen Nemotron -> fallback deterministico DB. Registra nel campo `motivo` quale canale ha deciso (`endpoint`, `zen-nemotron`, `fallback-db`).
2. **Runner col modello scelto**: quando LangGraph approva ed esegue via harness opencode, l'invocazione deve includere `--model <modello_zen>` scelto dall'amministratore (se `modello_zen` e null e fallback_totale, usa harness aider). Trova il punto reale di esecuzione e collegalo senza rompere il percorso esistente: se il collegamento e rischioso, implementa la funzione `comandoWorker(decisione)` testabile e lasciala agganciata dietro flag `ADMIN_ZEN_ATTIVO=1` nelle env del server (default ON dopo il test).
3. **Rate limit e feedback**: se il worker opencode fallisce con segnali di rate limit/timeout modello, marca `rate_limited=1` e `ultimo_errore` nel DB `amministratore.sqlite3` per quel modello; a fine run (successo/fallimento) aggiorna `successi`/`fallimenti`. Un helper unico `aggiornaEsitoModello(nome, esito, errore)` usato dal runner.
4. **Test reali**: (a) una run langgraph completa con approvazione su task banale ("rispondi solo: test amministratore") dimostrando modello scelto, canale decisione, worker partito col `--model` giusto; (b) un test del fallback totale simulando (solo in test, senza toccare i dati reali: usa una copia o una funzione con modelli forzati vuoti) nessun modello attivo -> decisione harness aider.

## Report
`.handoffs/amministratore-zen-t3-report.md`: canale decisione nei test, comando worker risultante, aggiornamenti DB prima/dopo, problemi aperti. Divieti: non riavviare il server (orchestratore), non stampare chiavi, non alterare i conteggi reali del DB per i test (la sonda iniziale resta la base; i test vanno marcati nel report).
