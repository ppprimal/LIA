# Brief: Council Zen (skill Karpathy) + Giudice Muse nell'Amministratore

Fonte skill: https://github.com/hercialvitalis21/karpathy-llm-council-skill (SKILL.md: stage1 opinioni indipendenti parallele stessa domanda verbatim, stage2 ranking ANONIMO A/B/C, stage3 chairman; regole: indipendenza, anonimato fino alla fine, un seggio attacca la premessa; 3-4 seggi con lenti diverse).

## Architettura da implementare (backend/amministratore/)
Gerarchia a 3 livelli sopra i worker NVIDIA:
- Tier 0 (esiste): gate deterministici (test, exit code, pixel diff). Decide lui quando può; nessun LLM.
- Tier 1 Council: funzione `consiglioZen({ domanda, contesto, tipoDomanda })` in nuovo file `council.js`:
  - 3-4 seggi = modelli OpenCode Zen ATTIVI da DB sonde (rotazione per non bruciare rate limit), ognuno con personalità/lente diversa (riusa `personalita/*.md`; per tipo "architettura": first-principles, rischio operativo, semplicità, attacco-alla-premessa; per "debugging" e "tradeoff" usa la tabella della skill).
  - Stage 1: chiamate parallele via harness opencode, stessa domanda verbatim + riga del seggio; i membri NON sanno degli altri.
  - Stage 2: ogni seggio ranka le risposte ANONIMIZZATE (Response A/B/C, mai nomi modello).
  - Output: `{ posizioni, ranking, consenso (0-1), dossier }` — dossier = domanda + risposte anonime + ranking + fatti Tier 0, MAX ~6000 token.
  - Se tutti gli Zen sono in rate limit: fallback API NVIDIA (canale esistente); se anche quello giù: `{ consenso: null, errore }` fail-closed.
- Tier 2 Giudice Muse (muse-wonder): funzione `giudiceMuse({ dossier })` via CLI `muse` in modalità non interattiva (scopri con `muse --help` il flag headless/print; percorso assoluto /Users/apple/.local/bin/muse, probeMuse() esistente). Il giudice NON riceve nomi dei modelli né log grezzi: solo il dossier anonimo. Restituisce decisione finale + motivo.
- Gate `deveCoinvolgereGiudice({ consenso, stakes, id })`: chiama il giudice SOLO se (a) consenso < 0.6, oppure (b) stakes = 'alta' (operazioni distruttive, scelte architetturali, cancellazioni), oppure (c) audit a campione deterministico 10% (hash di id % 10 == 0) per misurare quanto spesso il giudice ribalta il council. Altrimenti vale l'esito del council.
- Supervisione esistente: council anche come MONITOR dei worker NVIDIA: `supervisioneAttiva` usa il council per valutare esiti ambigui (Tier 0 non decisivo), il giudice solo via gate sopra. Mai monitoraggio Muse diretto sui log grezzi.
- Logging: estendi tabella supervisioni con colonne `tier` ('council'|'giudice'), `token_stimati`, `esito_finale`; ogni decisione council/giudice in decisions.jsonl.

## Adattamento skill
Salva la skill adattata in `backend/amministratore/skill-council.md` (citare il repo fonte in testa): lenti per tipo domanda, regole indipendenza/anonimato/premessa, dimensione dossier.

## Test (ermetici, mock, in test/)
- council: anonimizzazione (nel dossier e nei prompt di stage 2 NON compaiono nomi modello), stage1 parallelo con stessa domanda, consenso calcolato dal ranking.
- gate giudice: consenso alto + stakes bassa + fuori campione → NO giudice; consenso < 0.6 → giudice; stakes alta → giudice; campione 10% deterministico.
- giudice: mock CLI muse, dossier > limite viene troncato.
Riporta conteggi reali con output di `node --test`.

## Vincoli
- MAI riavviare/killare il server LIA; mai eseguire tu le task dei worker.
- Report incrementale SUBITO in .handoffs/council-giudice-report.md (aggiorna a ogni sotto-passo).
- Disco interno ~pieno: niente install; solo file di codice/test.
