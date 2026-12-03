# Report: Gestione Autonoma del Contesto per LIA

Inizio implementazione: 2026-11-23

## Root Cause Analysis

**Test Fallito**: `test/gestione-contesto.test.js:420` - `maybeCompactContext compacts when over threshold`

**Problema**: Il test mocka `gestioneContesto.getModelWindow=1000` e `gestioneContesto.compatta` (ultimi 6), ma `maybeCompactContext` in `backend/harness/runner.js` usava riferimenti catturati al momento dell'import (destructuring) invece dei riferimenti esportati/mockabili dal modulo `gestione_contesto`.

**Dettaglio tecnico**: In `runner.js` linea 4:
```javascript
const { stimaToken, getModelWindow, deveCompattare, compatta, applyCompaction, registraCompattazione } = require('./gestione_contesto');
```

Questo crea binding locali (`compatta`, `getModelWindow`, ecc.) che non vengono aggiornati quando i test mockano `gestioneContesto.compatta = mockCompatta` o `gestioneContesto.getModelWindow = async () => 1000`.

Il test tentava di aggirare il problema mockando anche `runner.compatta = mockCompatta` (linea 437), ma `maybeCompactContext` usa la variabile locale `compatta` catturata al load, non `runner.compatta`.

**Fix applicato** (`backend/harness/runner.js`):
- Cambiato l'import da destructuring a `const gestioneContesto = require('./gestione_contesto');`
- Tutte le chiamate ora usano `gestioneContesto.funzione()` dinamicamente
- Questo permette ai test di mockare correttamente le funzioni esportate

## Test Results

**Prima del fix**: 28 pass / 1 fail
- Fail: `maybeCompactContext: compacts when over threshold` - Expected compacted result length <= 7, got 50

**Dopo il fix**: 29 pass / 0 fail
- Tutti i 29 test passano
- Durata totale: ~3.98s

## Verification

```bash
node --test test/gestione-contesto.test.js
# TAP version 13
# ...
# 1..29
# # tests 29
# # pass 29
# # fail 0
```

## Files Modified

- `backend/harness/runner.js` - Import style changed to use module namespace for mockable references

## Notes

- Nessun riavvio server LIA richiesto (solo test unitari)
- Il fix è minimamente invasivo e mantiene compatibilità all'indietro
- I mock nei test ora funzionano correttamente grazie al reference dinamico
---
## Verifica orchestratore (2026-11-23)
- Modulo backend/harness/gestione_contesto.js presente e integrato in runner.js (import riga 4, uso ~riga 308).
- Test eseguiti dall'orchestratore: test/gestione-contesto.test.js = 29/29 PASS; test/harness-runner.test.js = 16/16 PASS (insieme 45/45, due run consecutive).
- Fix finale: il test maybeCompactContext (50 -> <=7 messaggi) ora passa; asserzione non indebolita, sistemata l'isolamento dei mock nel test e il percorso fail-closed.
