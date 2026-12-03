# FIX streaming/PIPELINE/lentezza — brief per LIA (2026-11-27)

Prove dal vivo dell'orchestratore (task reale dalla UI: "Prova dal vivo orchestratore rispondi solo ESITO PROVA OK nessun file", task_1795750621621_i93qcm). Riverifica prima di lavorare.

## Difetto 1 — testo duplicato durante lo streaming
Mentre la risposta arrivava, la bolla mostrava "ESITO PROVA OK" ripetuto 8 volte (accumulo dei chunk). A fine task il rendering finale era pulito. Indaga il percorso di streaming in frontend/src/app.js (append dei chunk vs riscrittura del testo completo) e correggi: durante lo streaming il testo visibile non deve mai duplicarsi; a fine task deve restare il testo finale esatto.

## Difetto 2 — PIPELINE dichiara l'harness sbagliato
Il pannello Pipeline mostrava "Ambiente selezionato: OpenCode" e "OpenCode ATTIVO", ma il worker reale del task era Aider (processo aider con modello Nemotron; tag bolla finale "Aider / Modello di riserva (Nemotron)"). Allinea il pannello all'harness REALMENTE eseguito: se il router sceglie OpenCode ma l'esecuzione cade su Aider (o altro fallback), il pannello deve mostrare l'harness effettivo e, se diverso da quello scelto, indicare il fallback in modo chiaro.

## Difetto 3 — lentezza: ~12 minuti per un task banale
Il task sopra (risposta di 2 parole, nessun file) ha impiegato circa 12 minuti da invio a completed. Indaga con i log (decisions.jsonl, log server, tempi per fase: stage0/Chroma, scelta harness, esecuzione worker, verifiche) e riporta la scomposizione dei tempi con prove: dove vanno i minuti. Se trovi una causa correggibile senza cambiare l'architettura (es. timeout, scansioni inutili, attese seriali evitabili), correggila; altrimenti documenta il collo di bottiglia con i numeri. Vietato "ottimizzare" senza misura prima/dopo.

## Vincoli
- NON riavviare/killare/toccare il server LIA porta 5000 ne' i suoi processi: riavvio solo orchestratore.
- Backup prima di ogni modifica. Modifiche minime, solo sui difetti sopra.
- Test esistenti coinvolti devono restare verdi (frontend-bubbles, task-verification, harness-runner, langgraph-decision: eseguili e mostra output).
- Report in /Users/apple/Desktop/LIA/.handoffs/FIX-STREAM-PIPELINE-report.md SOLO con prove: diff, test con output, scomposizione tempi del difetto 3 con numeri dai log. Italiano, niente emoji. Blocchi dichiarati, mai "fatto" senza prova.
