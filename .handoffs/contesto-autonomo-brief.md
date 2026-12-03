# Brief: gestione autonoma del contesto (/compact) per TUTTI i modelli su LIA

Problema (utente): ogni modello/harness su LIA deve gestire il proprio contesto in autonomia, come /compact: quando la conversazione/task si allunga, compattare prima di perdere qualità o sbattere nel limite — nessun intervento umano.

## Da implementare (backend/harness/ + amministratore)
1. Modulo `backend/harness/gestione_contesto.js`:
   - `stimaToken(testo)`: stima economica (caratteri/4 ok) senza dipendenze nuove.
   - `deveCompattare({ tokenStimati, finestraModello, soglia=0.7 })`: true sopra 70% della finestra nota del modello (mappa finestre per modelli Zen/NVIDIA noti da DB amministratore; default 32k se ignota).
   - `compatta({ cronologia, mantieniUltimi=6 })`: produce un "riassunto di compattazione" strutturato (obiettivo, decisioni prese, file toccati, errori aperti, prossimo passo) generato dal modello PIÙ ECONOMICO attivo (sonde DB: es. flint/lightning) — mai dal giudice Muse — e sostituisce la cronologia vecchia con [riassunto + ultimi N messaggi]. Fail-closed: se il compattatore fallisce, tronca meccanicamente tenendo testa/coda e logga.
   - Ogni compattazione registrata in supervisioni (tier='contesto', token prima/dopo) e decisions.jsonl.
2. Integrazione in `backend/harness/runner.js`: prima di ogni chiamata worker e tra un retry e l'altro, se il contesto supera soglia → compatta automaticamente. Vale per TUTTI gli harness (opencode, aider, hermes, deepseek...): la compattazione avviene nel payload che LIA prepara, indipendente dal supporto nativo dell'harness.
3. Integrazione Council: il dossier per il giudice Muse riceve SOLO contesto già compattato (cap esistente 6000 token invariato).
4. Test ermetici `test/gestione-contesto.test.js`: soglia (sotto/sopra), compattazione con compattatore mock (struttura riassunto, ultimi N preservati), fallback meccanico se il compattatore lancia, registrazione supervisioni mock. Conteggi reali via node --test nel report.

## Vincoli
- Mai riavviare il server LIA; niente install (disco interno quasi pieno).
- Report incrementale subito: .handoffs/contesto-autonomo-report.md.
- Non rompere i 269 test esistenti: a fine lavoro esegui i test dei moduli toccati e riporta i conteggi.
