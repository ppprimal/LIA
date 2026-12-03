# COUNCIL-AUDIT-report

**Task:** TASK AUDIT-COUNCIL-ESCALATION (priorita normale)  
**Artefatti esaminati:** `backend/amministratore/amministratore.js` (1032 righe), `backend/devils_advocate.js` (162 righe)  
**Registro consultato:** `/Volumes/OMEGA_rw/LIA_LOGS/nemotron_sequential.log`, `decisions.jsonl`, `tasks.jsonl`  
**Modifiche al codice:** nessuna (sola lettura). Server LIA non toccato.  
**MCP usati:** nessuno. Lettura diretta dei file locali con gli strumenti del file system.  
**GitHub:** non consultato. `github_motivo_non_uso`: task di analisi statica su file locali, nessun codice da scrivere e nessuna ricerca web richiesta; nessun accesso esterno necessario.  
**Code Mode:** non usato (nessuna chiamata MCP composta).

---

## PARTE A — amministratore.js: ciclo 5 agenti, critico, sintesi, pesi

### 1. Le 5 personalita sono diverse e utili?

`NVIDIA_AGENTI` (amministratore.js:617-623) definisce 5 agenti con angolazioni distinte:

| id | nome | personalita | angolazione | skill |
|----|------|-------------|-------------|-------|
| 1 | agente-architetto | architetto | design di sistema, struttura, modularita, dipendenze | architetto-pianificazione-karpathy.md |
| 2 | agente-critico | critico severo | critica, punti deboli, rischi, obiezioni | critico-scomposizione-adhd.md |
| 3 | agente-implementatore | implementatore | codice, fattibilita, realizzazione pratica, tempistiche | implementatore-think-before-answering.md |
| 4 | agente-revisore-sicurezza | revisore sicurezza | sicurezza, vulnerabilita, protezione dati, compliance | revisore-sicurezza-checklist-rischi.md |
| 5 | agente-verificatore | verificatore | test, validazione, qualita, copertura, verifica | verificatore-prove-e-test.md |

**Giudizio:** sì, le 5 personalita sono diverse (ciascuna ha skill dedicata in `backend/amministratore/skill/` e angolazione esplicita) e utili per coprire design, critica, implementazione, sicurezza e verifica. Limite: parziale sovrapposizione tra critico (2) e revisore sicurezza (4) sul tema "rischi", e tra implementatore (3) e verificatore (5) su fattibilita/qualita — ma non sono duplicate esatte, quindi non e un difetto strutturale.

### 2. Il critico duplica l'avvocato (devils_advocate.js)?

**No, non duplica. Lavorano in momenti e modi diversi.**

- **Critico (agente 2 del Council):** entra **prima/durante** il ciclo, come uno dei 5 agenti del `eseguiCicloCinqueAgentiNVIDIA` (amministratore.js:800). Riceve il contesto dell'agente 1, emette un'opinione che entra nel voto pesato del Council. E' una voce interna, preventiva, sequenziale.
- **Avvocato del diavolo (devils_advocate.js):** è un modulo **separato e reattivo**, attivato solo dopo una respinta del cancello deterministico (`criticaConAvvocato`, devils_advocate.js:150). Elenca al massimo 5 criticita con prove, poi un **confutatore** (voce diversa, modello Ultra di default, devils_advocate.js:18-21) esamina ogni critica, il Council convalida quali sono "sensate", e i punti-stipendio virtuali vanno al ledger (`registraStipendio`, devils_advocate.js:123). Il worker risana **una critica alla volta**.

**Conclusione:** il critico non duplica l'avvocato. Critico = in-cycle, preventivo, opinione nel voto. Avvocato = post-respinta, correttivo, critiche con prove + confutazione + ledger. Sono complementari.

### 3. Dibattito vero (sequenziale con contesto) o cooperazione?

E' un **dibattito monoruoto sequenziale con contesto**, non cooperazione indipendente.

Evidenza nel codice (`eseguiCicloCinqueAgentiNVIDIA`, amministratore.js:800-884):
- `for..of await` su `NVIDIA_AGENTI`: **zero parallelismo** (linea 996 del commento in `decidiAmministratore`: "SEQUENZIALMENTE, mai Promise.all").
- Ogni agente riceve `contestoPrecedente` (opinioni degli agenti precedenti serializzate, linee 805-807): ciascuno legge ciò che hanno scritto i predecessori -> c'è contesto, quindi c'e struttura di dibattito.
- Ogni agente parla **una sola volta**: non esiste un secondo turno di replica/replica-della-replica, non c'e obbligo di convergenza, non c'e negoziazione iterata. Ogni opinione e immutabile una volta emessa.

Esempio dai registri reali (`nemotron_sequential.log`, 2026-12-01T20:34:58): ciclo 5 agenti sequenziale (Architetto -> Sicurezza -> Semplicita -> Attacco-premessa -> Tradeoff), ciascuno ~12-13s, poi SINTESI ~18s, `FALLBACK COMPLETATO ok=true`. Conferma il pattern sequenziale con durate e log per agente.

### 4. La sintesi scarta idee minoritarie buone?

**Sì.** `sintesiUnicaCinqueAgenti` (amministratore.js:886) produce UNA `personalita`, UNA `motivo`, un singolo `harness` derivati dal vincitore di `votoPesatoCouncil` (amministratore.js:782) più l'eventuale direttiva Zen. Le opinioni minoritarie perdenti restano solo in `agenti_nvidia` e nella stringa `sintesi_opinioni` (troncata a 300 caratteri ciascuna): **non vengono reintegrate nella decisione, non c'e clausola di protezione delle minoranze, nessuna "buona idea minoritaria recuperata"**.

Esempio concreto di perdita: 4 Nemotron votano X (peso 4) e Zen vota Y (peso 3) -> Y perde nonostante sia un parere ragionato. Un'idea buona espressa da un singolo Nemotron verrebbe scartata senza tracce nella decisione finale.

### 5. Pesi Zen=3 e Ultra agente 5: senso e modifiche concrete

**Zen = peso 3** (amministratore.js:790, `votoPesatoCouncil`): il voto di Zen (modello gratuito/veloce, `opencode/nemotron-3.5-super-vl-free`) vale il triplo di un Nemotron. Senso: dare voce pesata al modello economico senza farlo diventare dominante. Vincoli: 3 < 4, quindi Zen **non può ribaltare 4 Nemotron unanimi**; vince solo in caso di parità (`voto_decisivo_zen`, linea 796). La direttiva Zen è dichiarata "vincolante salvo prova contraria dei test" (linea 916).

**Ultra = agente 5** (amministratore.js:18 commento, linea 814 `callAgente`): l'agente 5 (verificatore) chiama `NEMOTRON_ULTRA_550B` quando non c'è adattatore esterno e non è Zen. Senso: la verifica/QA merita il modello migliore ("membro anziano del Council, lento, usato con parsimonia"); si paga in latenza solo per un agente.

**Modifiche concrete consigliate (nessuna modifica al codice richiesta in questa task):**
1. **Protezione delle minoranze:** allegare alla sintesi le raccomandazioni minoritarie con peso >= 1 come "note di minoranza" invece di gettarle; oppure richiedere Zen + maggioranza per scartare un'idea.
2. **Secondo turno di replica:** dopo il giro iniziale, ogni agente riceve le obiezioni altrui e può revisionare la propria opinione (dibattito vero iterato, oggi assente).
3. **Peso Zen su sicurezza:** Zen=3 non basta contro 4 Nemotron su temi sicurezza/dati (agente 4); prevedere peso maggiore o veto Zen su sicurezza/protezione dati.
4. **Ultra ruotato:** non limitare l'Ultra solo all'agente 5; usarlo a rotazione anche per il critico, per evitare che solo la verifica abbia il modello migliore.
5. **Tempi documentati:** il ciclo 5 agenti impiega ~80-110s (log: 5 x ~12,5s + sintesi 18s), dentro `DECISION_TIMEOUT_MS` 150s ma stretto; documentare il budget.

---

## PARTE B — Politica di escalation dopo fallimento totale

Stato attuale del codice: `supervisioneAttiva` (amministratore.js:343-399) prevede retry 0 (stesso harness), retry 1 (cambio harness), poi `stop` a `retryCount >= 2` ("Massimo 2 retry raggiunti"). Non esiste una politica di escalation esplicita sulle idee scartate, né tetti di tempo globali, né una "resa documentata".

**Politica di escalation proposta (da dichiarare, non implementare):**

### Tetti precisi
- **Tentativi:** massimo 3 tentativi totali nella catena worker -> avvocato -> rientro worker. Dopo il 3° fallimento, si apre l'escalation al Council.
- **Tempo per agente:** timeout 120s per Zen (`ZEN_TIMEOUT_MS`, linea 19), 60s per chiamata NVIDIA (`callNVIDIAAgent`, linea 481).
- **Tempo per ciclo Council:** `DECISION_TIMEOUT_MS` 150s (linea 76); il ciclo 5 agenti misurato ~80-110s, quindi compatibile ma senza margine.
- **Tempo totale di escalation:** hard cap 600s (10 min) dal primo fallimento; scaduto il cap, si passa alla resa documentata.

### Council sulle idee scartate
Dopo il fallimento totale (worker + avvocato + rientro falliti), convocare un Council dedicato che:
1. Ripesca le **idee scartate** dal voto pesato (minoranze perdenti, inclusa eventuale diretiva Zen bocciata).
2. Riesamina le **critiche dell'avvocato** anche quelle smontate dal confutatore ma con prova parzialmente fondata (`provaVerificabile`, devils_advocate.js:97).
3. Riesamina il **piano statico di fallback** (`pianoStaticoCouncil`, amministratore.js:745) scartato in favore del switcher.
4. Produce una nuova raccomandazione esplicita, votata con gli stessi pesi (Zen 3, Nemotron 1), verbalizzata nel log delle decisioni.

### Strategie nuove (prima di arrendersi)
Il Council sull'escalation deve proporre, in ordine:
- Cambio harness (opencode <-> nvidia-api <-> hermes <-> aider, vedi `CANALI_NEMOTRON`, linee 690-695).
- Cambio modello (Nemotron 120B -> Ultra 550B o Zen, a seconda della natura del task).
- Scomposizione del task in sottotask più piccoli e riesecuzione indipendente.
- Semplificazione del task (rider Karpathy già presente nel prompt, linea 815).
- Fallback deterministico (`decidiAmministratore` catch, linee 1016-1029) come ultima opzione prima della resa.

### Resa documentata
La resa e ammessa **solo** dopo esaurimento di tutti i tetti sopra (tentativi, tempo, strategie). Deve essere documentata con:
- motivo scritto (quali tetti esauriti, quali strategie provate e fallite),
- ledger delle decisioni (`decisions.jsonl` / `appendDecisionLog`, amministratore.js:331),
- consegnata all'utente con la proposta di ridefinire il task.

### Preferenza dell'utente
L'utente preferisce **continuare piuttosto che arrendersi**: il default deve essere "continua finché i tetti non sono esauriti"; l'arrendersi è l'ultima ratio e deve essere esplicitamente documentata, mai implicita.

---

### Sintesi operativa
- Il critico (agente 2) e l'avvocato (devils_advocate.js) sono ruoli distinti e complementari, non duplicati.
- Il ciclo e' dibattito sequenziale con contesto, ma monoruoto: le idee minoritarie buone vengono scartate dalla sintesi winner-take-all.
- Pesati: Zen=3 (voce pesata ma non dominante, vince solo a pari); Ultra 550B solo sull'agente 5 (verifica, modello migliore, usato con parsimonia).
- Dopo fallimento totale: nessun escalation formale esiste oggi (solo stop a retryCount>=2). Proposta: tetti 3 tentativi / 600s totali, Council dedicato sulle idee scartate, strategie nuove (cambio harness/modello/scomposizione), resa solo documentata e ultima ratio, in linea con la preferenza utente di continuare.

**MCP dichiarati:** nessuno (analisi di sola lettura su file locali). **GitHub:** non usato (`github_motivo_non_uso`: nessun codice da scrivere né ricerca web richiesta).
