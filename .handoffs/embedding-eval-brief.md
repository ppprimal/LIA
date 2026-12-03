# Valutazione embedding: modelli aggiuntivi per estendere la ricerca semantica

## Fatti verificati dall'orchestratore (base di partenza, non ridiscuterli)
- Il vettore reale di `embeddinggemma-2:740m` via Ollama e **768 dimensioni** (misurato: /api/embed). Il "512" visto in giro e `embedding_length` interno; `embedding_length_out` = 768.
- TUTTE le collezioni vault sono 768d: vault_grafo 8162, vault_skill_repo 455, vault_instagram 12 (verificate con peek). vault_eventi: conteggi discordanti (18.849 in una misura, 12.057 in un'altra) — da riconciliare.
- Disco interno: **solo 2,0 GiB liberi** (87% usato). OMEGA: **274 GiB liberi**. ~/.ollama/models oggi 3,6G. Qualsiasi modello nuovo deve vivere su OMEGA.
- Throughput misurato finora: ~1,3 doc/s con chiamate singole (ingest prefatti 1000 doc in ~11 min di embedding). Da rimisurare con batch.

## Task (solo valutazione e test, NESSUNA migrazione)
1. **Riconta** tutte le collezioni del vault (nome, count, dimensione da peek) e spiega la discordanza su vault_eventi.
2. **Benchmark throughput**: misura doc/s del modello attuale con chiamate batch (input multipli per richiesta: batch 16/32/64) su testi misti italiano+coding; riporta tempi per batch size. Da questo deriva il costo reale di re-indicizzazione per collezione.
3. **Candidati** scaricabili via Ollama (almeno 4): per ognuno dimensione su disco, dimensione vettori, supporto italiano e codice, evidenze di qualita (MTEB o equivalenti, con fonte), licenza. Candidati suggeriti da verificare: nomic-embed-text, mxbai-embed-large, bge-m3, qwen3-embedding (taglie diverse), snowflake-arctic-embed. Dimensioni vettore diverse da 768 sono OK: le collezioni nuove nascono separate.
4. **Piano disco**: dove mettere i modelli (OMEGA), come farli vedere a Ollama senza rompere il setup attuale (OLLAMA_MODELS, symlink, o istanza separata su porta diversa per i test), spazio totale richiesto. Il disco interno non si tocca.
5. **Test comparativo reale** (il cuore): crea una collezione di test per il candidato migliore (scaricalo su OMEGA se <=2GB, altrimenti motiva e prova il piu piccolo utile): re-indicizza gli stessi 1000 documenti CodeSearchNet gia in prefatti_codesearchnet_test + 300 documenti campione da vault_eventi; esegui un set fisso di 8 query (italiano, coding, miste) su entrambe le collezioni (embeddinggemma 768 vs candidato) e confronta top-3 hit e distanze, con giudizio di pertinenza riga per riga.
6. **Raccomandazione finale con numeri**: tenere solo embeddinggemma / affiancare modello X per collezioni Y / sostituire; costi di re-indicizzazione per collezione (tempo stimato dai benchmark); cosa NON fare e perche.

## Divieti
Download solo su OMEGA. Non toccare le collezioni di produzione. Non riavviare il server LIA (eventuali restart li fa l'orchestratore). Non cancellare nulla.

## Output
`.handoffs/embedding-eval-report.md` con tabelle misurati (non stime): conteggi, benchmark, schede modelli, esiti test comparativo, raccomandazione.
