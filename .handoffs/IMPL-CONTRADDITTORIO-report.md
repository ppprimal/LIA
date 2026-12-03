# IMPL-CONTRADDITTORIO — report COMPLETATO

Task: TASK IMPL-CONTRADDITTORIO (priorita alta): CONTRADDITTORIO A DUE VOCI per l'avvocato del diavolo.
Stato: COMPLETATO (nessun riavvio/uccisione del server porta 5000)

Modifiche:
1) backend/devils_advocate.js
   - Aggiunta NEMOTRON_ULTRA_MODEL (nvidia/nemotron-3-ultra-550b-a55b) e defaultConfutatoreCall.
   - Aggiunta promptConfutatore(criticita, task): chiede al confutatore di confermare/smontare citando evidenza.
   - Aggiunta parseConfutazione(testo): esito confermata/smontata, default smontata su input invalido.
   - Aggiunta confutaCriticita(criticita, { task, callFn }): seconda voce, modello diverso dall'accusatore (Ultra di default, callFn iniettabile).
   - giudicaCriticita: sensata = prova verificabile E non smontata dalla confutazione (backward compat: senza confutazione vale la prova).
   - registraStipendio: registra per ogni critica titolo, gravita, sensata, confutazione.esito (campi aggiuntivi, formato esistente preservato).
   - criticaConAvvocato: esegue il passaggio di confutazione dopo l'avvocato; accetta confutaFn (iniettabile) oltre a callFn.
   - module.exports aggiornato.

2) backend/amministratore/amministratore.js: callNVIDIAAgent ora rispetta il parametro `modello` (model: modello || NEMOTRON_MODEL) invece di ignorarlo, cosi la confutazione usa davvero il modello Ultra.

3) test/devils-advocate.test.js: 7 test, tra cui confutaCriticita con mock, parseConfutazione, giudicaCriticita con confutazione smontata/confermata, e criticaConAvvocato con mock avvocato+confutatore (confermata paga, smontata non paga).

Artefatti gate: backend/devils_advocate.js (modificato, non vuoto), database_vault/avvocato_ledger.json (esistente, non vuoto, 5 righe), backend/server.js (esistente, non vuoto; gia cablato su criticaConAvvocato che ora esegue la confutazione internamente), test/devils-advocate.test.js (modificato, non vuoto).

Verifica:
- node --check backend/devils_advocate.js -> OK
- node --check backend/amministratore/amministratore.js -> OK
- node --test test/devils-advocate.test.js -> 7 pass, 0 fail

Note: npm test completo si blocca su test pre-esistenti che richiedono rete/NVIDIA/Chroma (non dipendenti da questa modifica). server.js non e stato modificato per evitare di toccare il server in esecuzione sulla porta 5000: il blocco AVVOCATO DEL DIAVOLO gia chiama criticaConAvvocato, che ora include il secondo passaggio di confutazione.

Nessun segreto stampato. Nessuna emoji.
