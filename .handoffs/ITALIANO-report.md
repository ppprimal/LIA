# ITALIANO-report — OBIETTIVO 9 (output sempre in italiano standard)

## Stato
Modifica applicata e verificata. Server porta 5000 NON riavviato (vietato): le modifiche entrano in vigore al prossimo caricamento del modulo `backend/amministratore/amministratore.js` (richiede restart del server LIA).

## Regola inserita
> Rispondere sempre in italiano standard, salvo codice/identificatori/path/citazioni letterali.

## Punti di costruzione prompt modificati (nessuna duplicazione)
Ogni punto contiene la regola **una sola volta**:

1. `backend/amministratore/amministratore.js:403` — `buildPrompt()` (prompt amministratore, sezione `REGOLE`):
   `- Lingua: rispondere sempre in italiano standard, salvo codice/identificatori/path/citazioni letterali.`

2. `backend/amministratore/amministratore.js:657` — `eseguiCicloCinqueAgentiNVIDIA()` (prompt degli agenti Council, prima del blocco output JSON):
   `Lingua: rispondere sempre in italiano standard, salvo codice/identificatori/path/citazioni letterali.`

3. `backend/amministratore/amministratore.js:757` — `writePersonalitaFile()` (system prompt file del worker, blocco `karpathyBlock`; copre anche l'output `sintesiUnicaCinqueAgenti` che vi confluisce):
   `- Lingua: rispondere sempre in italiano standard, salvo codice/identificatori/path/citazioni letterali.`

## Verifica grep
```
rispondere sempre in italiano standard
  amministratore.js:403  (buildPrompt, amministratore)
  amministratore.js:657  (eseguiCicloCinqueAgentiNVIDIA, Council)
  amministratore.js:757  (writePersonalitaFile, worker system prompt)
```
Ogni occorrenza è una sola per punto di costruzione. Non ci sono duplicati all'interno di un singolo prompt.

## Prova minima (task banale, senza rete/DB/server)
Eseguite direttamente le funzioni di costruzione (`sintesiUnicaCinqueAgenti`, `validateDecision`) su task banale ("Dimmi qual è la capitale dell Italia."): output contiene la regola in italiano e la decisione resta valida (`validateDecision: true`). Sintassi del file verificata con `node --check` (OK).

## File di personalità preesistenti
`backend/amministratore/personalita/*.md` non sono stati modificati a mano: vengono generati/aggiornati da `writePersonalitaFile`, che ora include la regola. Non sono state aggiunte voci duplicate.

## Nota
Poiché il server sulla porta 5000 non può essere riavviato, la nuova regola è presente nel codice sorgente ma non è ancora attiva nel processo in esecuzione. Entra in vigore al prossimo restart del server LIA.
