# Loop ricerca database Chroma/dataset prefatti per LIA (su disco esterno)

## Obiettivo
Aumentare copertura del vault per task di coding e altro con banche dati gia pronte, scaricate su OMEGA. Dettagli e idee sono nella sessione OpenCode "helicon" e nelle sessioni sui database prefatti (cercale nel vault prima di partire).

## Avvertenza tecnica obbligatoria (verificala per ogni candidato)
Il vault LIA usa `embeddinggemma-2:740m` (512 dimensioni). Una collezione Chroma prefatta con embedding di modello/dimensione diversi NON e interrogabile con embeddinggemma: per ogni candidato dichiara modello e dimensione dei vettori, e la strategia (tenere il suo modello, oppure re-indicizzare i documenti grezzi con embeddinggemma). Mai mescolare vettori incompatibili nel vault principale.

## Task (loop, un candidato per ciclo)
1. Cerca su GitHub, HuggingFace e web: collezioni Chroma condivise, dataset di codice/documentazione/skill gia vettorizzati o pronti da indicizzare (es. dataset HF con testi di codice, docs, StackOverflow, API docs). Priorizza: pertinenza coding, licenza libera, dimensione gestibile, documenti grezzi disponibili.
2. Per ogni candidato: scheda con fonte/URL, licenza, dimensione, n. documenti, modello embedding, dimensione vettori, strategia di integrazione, spazio su OMEGA.
3. Scarica SOLO su `/Volumes/OMEGA_rw/LIA_PREFATTI/<nome>/` (mai sul disco interno), importa in una collezione di TEST separata (es. `prefatti_<nome>_test`), esegui 3 query campione pertinenti e riporta hit/distanze.
4. Promuovi nel vault principale solo se le query campione danno hit sensati; altrimenti lascia in test e logga il motivo.
5. Log per ciclo in `/Volumes/OMEGA_rw/LIA_PREFATTI/cycle_N.json`; STOP creando `/Volumes/OMEGA_rw/LIA_PREFATTI/STOP`.

## Output
`.handoffs/chroma-prefatti-report.md`: candidati valutati (tabella), scaricati, esiti test query, spazio occupato. Divieti: non riavviare il server; nessun download sul disco interno; niente collezioni nel vault principale senza test superato.
