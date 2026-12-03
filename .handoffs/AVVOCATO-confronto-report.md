# AVVOCATO DEL DIAVOLO — confronto critico (COMPLETO)

**Data**: 2026-12-02  
**Ambito**: sola lettura di `backend/devils_advocate.js` e cablaggio in `backend/server.js` (righe 2720-2742). Nessuna modifica di codice. Server LIA non riavviato né toccato.  
**MCP usati**: nessuno (analisi su file locali; nessuna ricerca esterna sui pattern di advocacy).

## Artefatti verificati sui fatti (cancello)
- `backend/devils_advocate.js` — presente, 73 righe, esporta `criticaConAvvocato`, `promptAvvocato`, `parseCriticita`, `giudicaCriticita`, `registraStipendio`, `leggiStipendio`, `PUNTI_PER_CRITICITA`.
- `backend/server.js` — presente; il blocco avvocato si attiva solo dopo il secondo fallimento del cancello (`verifyRetried`, `msg1.indexOf('non verificato') === 0`), righe 2731-2738.
- `database_vault/avvocato_ledger.jsonl` — presente, 3 righe di test (taskId "tx", 1 critica proposta / 1 sensata / 10 punti ciascuna).

---

## 1) Cosa funziona e cosa è debole

### Funziona
- **Separazione dei ruoli**: cancello deterministico (rifiuto) vs avvocato cinico (Nemotron) che elenca le falle. L'avvocato non rientra mai direttamente; il worker rientra su una critica alla volta.
- **Rientro mirato**: `server.js` re-invoca il harness con un prompt di correzione obbligatorio che attacca PRIMA la critica sensata più grave (`sensate[0]`), poi le altre. Non rispedisce l'intera task da capo.
- **Stipendio virtuale e ledger persistente**: 10 punti per critica sensata, append-only in `avvocato_ledger.jsonl` con timestamp, taskId, conteggi e totale cumulativo (`leggiStipendio` somma lo storico).
- **Parsing difensivo**: `parseCriticita` usa regex `{...}`, `slice` su titoli/prove, `try/catch` sul JSON, default `gravita: 'media'`, massimo 5 critiche.
- **Prompt esplicito**: dice al modello che le falle inventate senza prova non valgono, invita a cercare prove vere/scomode e imposta output JSON vincolato.

### Debole
- **Giudizio sulle critiche debole (euristica)**: `giudicaCriticita` senza `giudizioCouncil` considera sensata una critica se `prova.length >= 12` e non contiene "nessuna prova". Una prova finta ma lunga (>12 caratteri) passa. La regola "falle inventate senza prova non valgono nulla" è enunciata nel prompt ma non presidiata nel codice.
- **Punteggio piatto**: `PUNTI_PER_CRITICITA = 10` fisso, indipendente da `gravita` (alta/media/bassa letta ma mai usata per il punteggio).
- **Tetto rigido**: massimo 5 critiche e **un solo rientro** (`verifyRetried` diventa true, poi se il secondo tentativo fallisce si esce verso la logica di stall). Se il sistema risolve una critica ma ne resta un'altra, o il rientro fallisce di nuovo, non c'è un ulteriore ciclo avvocato.
- **Nessun dedup tra rientri**: le stesse critiche possono riesaminarsi ciclo dopo ciclo senza memoria di cosa è già stato attaccato.
- **Gravità inutilizzata**: il campo `gravita` viene parsato e restituito ma non influenza punteggio, ordine di attacco (oltre al slice del modello) né soglia di stop.
- **Errori inghiottiti**: `try { ... } catch {}` attorno al blocco avvocato (riga 2737) nasconde i fallimenti dell'avvocato; se `criticaConAvvocato` fallisce, `bloccoAvvocato` resta vuoto e il rientro perde il contraddittorio senza traccia.
- **Ledger debole**: nessuna taskId reale nei test attuali, nessun collegamento tra criticita e artefatto su disco, nessun collegamento tra stipendio e esito finale della task.

---

## 2) Proposte concrete di miglioramento (ordinate per valore)

1. **Sostituire l'euristica di prova con verifica su artefatto reale**: una critica è sensata solo se la `prova` cita un artefatto esistente su disco (file in `database_vault/` o `backend/`) o un errore specifico del cancello, verificabile lato server. Altrimenti non sensata. Evita falle inventate e doppioni.
2. **Punteggio differenziato per gravità**: alta = 20, media = 10, bassa = 5 (o moltiplicatore su 10 base). La `gravita` letta dal modello deve contare nello stipendio, non solo decorare.
3. **Dedup e stato delle critiche**: hash su (titolo, prova) per non riesaminare la stessa critica in rientri successivi; tracciare nello stato di task quali critiche sono già state attaccate e con quale esito.
4. **Soglia di stop basata sullo storico**: stoppare i rientri quando il numero di critiche sensate non si riduce per N cicli consecutivi, o quando l'incremento di stipendio si azzera. Evita loop infiniti.
5. **Uso attivo dello storico stipendio**: se il totale stipendio accumulato per una task/tipologia di critica supera una soglia, escalita a revisione umana o alza la soglia di accettazione; usa il ledger per imparare quali critiche si ripetono e prevenirle a monte.
6. **Non inghiottire errori avvocato**: se `criticaConAvvocato` fallisce, logga l'evento e procedi senza blocco ma con flag esplicito, invece di silenzio.
7. **Prova di risoluzione obbligatoria nel rientro**: il worker, per ogni critica risolta, deve allegare la prova della correzione (diff / artefatto nuovo); il cancello verifica quella prova prima di chiudere.

---

## 3) Una cosa che non abbiamo visto e che farebbe la differenza

Un **contraddittorio a due voci prima di contare il punto**: l'avvocato propone una critica con prova, e un secondo modello (o lo stesso worker in modalità di confutazione) deve confermare o smontare quella critica citando evidenza, prima che il punto-stipendio venga accreditato. Trasforma lo stipendio da "opinione del Council / euristica su lunghezza della prova" a "evidenza verificabile da due parti indipendenti". È il salto che rende l'avvocato uno strumento di qualità reale e non un esercizio di retorica cinica.

---  
Fine report. File consultati: `backend/devils_advocate.js`, `backend/server.js` (righi 2690-2759), `database_vault/avvocato_ledger.jsonl`. Nessun codice modificato.
