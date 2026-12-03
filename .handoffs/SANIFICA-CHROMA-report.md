# SANIFICA-CHROMA — Piano eseguibile di sanificazione e densificazione del vector DB Chroma di LIA

**Stato:** PIANO (solo lettura, nessuna esecuzione distruttiva)  
**Priorità:** bassa  
**Oggetto DB:** `/Users/apple/Desktop/LIA/database_vault/chroma_interno/chroma.sqlite3` (~212 MB)  
**Server Chroma:** `cora-chroma` (chromadb/chroma 1.0.0, :8000, dati `/Users/apple/docker-data/chroma`)  
**Modalità:** PIANO di sola lettura. **Divieto assoluto:** nessuna cancellazione di collezioni o documenti, nessuna modifica al DB, nessun riavvio/arresto del server LIA (node backend/server.js, porta 5000).  
**Generato da:** ricerca GitHub/web (Code Mode: github + firecrawl) + dati reali dal report `.handoffs/CHROMA-DENSITA-report.md`

---

## 1. Dati reali sullo stato attuale (prima) — da CHROMA-DENSITA-report.md (sola lettura)

| Metrica | Valore |
|---|---|
| Collezioni totali | 18 |
| Collezioni non vuote | 17 |
| Collezione vuota (zombie) | `vault_lessico` (0 doc, `dimension` NULL) |
| Documenti (embedding) totali | **50.449** (~50 k, in linea con i ~52 k dichiarati) |
| Dimensione vettori | 768 d (tutte le collezioni) — coerente con embeddinggemma-2 |
| Documenti vuoti / solo spazi | 0 |
| Duplicati esatti per `text_hash` | 3 gruppi = 6 doc (trascurabile) |
| Documenti con `hash` duplicato (possibile ri-ingestione / near-duplicate) | 455 gruppi = 910 doc (~1,8%) |

### Distribuzione per collezione (top)
| Collezione | N. doc | % sul totale | Carattere |
|---|---|---|---|
| `vault_graphify` | 21.543 | 42,7% | grafico nodi/connessioni (fonte=graphify) |
| `vault_eventi` | 12.057 | 23,9% | nodi tipo `sessione` |
| `vault_grafo` | 8.162 | 16,2% | grafo dipendenze |
| `vault_ext_esl_islp` | 3.663 | 7,3% | libri statistici (ESL/ISLP) |
| `vault_ext_chroma_datasets` | 2.323 | 4,6% | dataset esterni |
| `vault_instagram` | 1.152 | 2,3% | trascrizioni social |
| `vault_skill_repo` | 455 | 0,9% | skill/repo |
| `vault_repo` | 364 | 0,7% | repo |
| `vault_youtube` | 259 | 0,5% | trascrizioni video |
| resto (handoffs, skill, obsidian, test…) | ≤ 179 cad. | ≤ 0,4% | varie |
| **Top 3 collezioni** | **41.762** | **82,8%** | — |

### Fonti di rumore identificate (read-only)
1. `vault_graphify` (21.543 doc, 42,7%): `tipo=connessioni`, `nodo_tipo=document/code/aggregato` — basso valore semantico per retrieval, alto rumore strutturale.
2. `source=sqlite_note_loop` (1.106 doc, 2,2%): contenuto generato da loop (trascrizioni Instagram/social), bassa pertinenza coding.
3. `source=archivio_social_transcript` (259 doc, 0,5%): trascrizioni social.
4. Near-duplicate di codice: `deveCoinvolgereGiudice()` e `deveCoinvolgereGiudiceAsync()` (1.090 doc l'una) — sospetto codice duplicato/parallelo.
5. Collezione zombie `vault_lessico` vuota, senza dimensione.
6. Collezioni test con 1-2 doc: `vault_youtube_test`, `vault_instagram_test`, `instagram_methods`.

**Valutazione rumore:** circa il 45-48% del vault è rumore strutturale/loop/social (`graphify` + `sqlite_note_loop` + `archivio_social_transcript` + test).

---

## 2. Fonti di ricerca consultate (GitHub/web, citate con URL)

Ricerca eseguita via **Code Mode** (`POST http://127.0.0.1:5000/api/mcp/code-mode`) sui server `github` e `firecrawl`.

| # | Fonte | URL | Cosa fornisce per il piano |
|---|---|---|---|
| 1 | chroma-core/chroma issue #2588 "How can I avoid writing duplicate data" | https://github.com/chroma-core/chroma/issues/2588 | Chroma: usare lo **stesso ID** per lo stesso dato per evitare doppia memorizzazione; `add` logga `Add of existing embedding ID`. Stable ID sulla scrittura. |
| 2 | Mnemoverse "Why does my vector DB retrieval keep returning duplicate noise" | https://mnemoverse.com/docs/library/vector-search-duplicate-results | Tre cause dei duplicati e relativa contromisura: (1) look-alikes per vicinanza → **maximal marginal relevance (MMR)**; (2) chunk di un stesso documento → **raggruppa/collassa per campo documento**; (3) fatto memorizzato più volte → **stable ID sulla scrittura + regole di ciclo di vita per versione vecchia/nuova**. "Una soglia di similarità più alta non risolve nessuno dei tre." |
| 3 | LanceDB docs "Deduplicate near-duplicate records" | https://docs.lancedb.com/enterprise/v1-12-0/curation/dedupe | Near-duplicate = record senza chiave condivisa ma quasi identici, giudicati per **distanza tra embeddings**. `dedupe` e `duplicate_pairs` agiscono direttamente sull'indice vettoriale **senza scansione a coppie**; regola esplicita per tenere l'ultima versione per chiave nota. |
| 4 | LangChain Reddit "Avoid duplicates inside a chroma db" | https://www.reddit.com/r/LangChain/comments/1abkaif/avoid_duplicates_inside_a_chroma_db/ | Discussione su dedup in Chroma tramite ID / filtro `where` + `get` prima di `add`. (Pagina trovata via ricerca firecrawl; scraping del sito non supportato, citata come riferimento.) |
| 5 | GitHub repo `SapnilPatel/Silicon-Validation-Log-Analysis-Agent` | https://github.com/SapnilPatel/Silicon-Validation-Log-Analysis-Agent | Referenza per etichettatura/dedup dei fallimenti: parse (Drain3), classifica e deduplica fallimenti, clustering famiglie (HDBSCAN), RAG per incidenti simili. |

### Dichiarazione uso MCP server (obbligatoria)
- **`github` (via Code Mode `tools.github.search_repositories`):** USATO. 3 chiamate: query `chromadb deduplicate documents near duplicate vector db` (0 risultati), `chromadb dedup` (1 repo trovata: `SapnilPatel/Silicon-Validation-Log-Analysis-Agent`), `chroma near duplicate` (0 risultati). Usato per individuare il riferimento di dedup/etichettatura fallimenti e confermare che non esiste un tool Chroma ufficiale di dedup near-duplicate integrato.
- **`firecrawl` (via Code Mode `tools.firecrawl.firecrawl_search` + `tools.firecrawl.firecrawl_scrape`):** USATO. Ricerca web generica; scraping di issue Chroma #2588, doc Mnemoverse, doc LanceDB dedup. Lo scraping di Reddit è fallito (sito non supportato da Firecrawl): citato solo come riferimento di ricerca, non come contenuto estratto.
- **`exa`:** NON USATO. Motivo concreto: firecrawl ha già restituito tutte le fonti necessarie (issue Chroma, Mnemoverse, LanceDB, Reddit di riferimento); invocare exa sarebbe stato ridondante. Tenuto a disposizione se servissero fonti aggiuntive.

---

## 3. Principi guida del piano (nessuna cancellazione)

1. **Nessuna cancellazione di collezioni o documenti.** Tutto ciò che non si può/non si deve rimuovere viene **etichettato** ed **escluso di default dal retrieval**, non distrutto.
2. **Operatività read-only fino alla fase di etichettatura/metadati:** nessuna scrittura su vector (embedding) dei documenti esistenti; al massimo aggiunta di metadati/etichette e tabelle sidecar SQLite esterne a `chroma.sqlite3`.
3. **Backup prima di qualsiasi mutazione.**
4. **Metriche prima/dopo misurate su copie di lavoro / campioni**, mai sul vault live senza backup.
5. **Promozione nel vault principale solo dopo test su collezione separata.**

---

## 4. Piano eseguibile (passaggi numerati)

### Fase 0 — Backup e snapshot di riferimento (prima di ogni mutazione)
1. Fermare **solo** se necessario per copia file; altrimenti usare snapshot/copia del file `chroma.sqlite3` e della cartella `/Users/apple/docker-data/chroma` su disco esterno dedicato (il vault è ~212 MB; stimare spazio prima del download/copia). Non usare `kill/pkill` sul server LIA.
2. Esportare il catalogo collezioni (nome, n. doc, dimensione, metadati) in JSON di riferimento ("stato prima").
3. Verificare integrità del backup (rileggere il file copiato, confrontare conteggi collezioni/doc).
4. Documentare versione Chroma (1.0.0), modello embedding (embeddinggemma-2, 768d), dimensione vettori.

**Rischio:** copia di file DB mentre Chroma scrive può produrre uno snapshot inconsistente.  
**Mitigazione:** preferire copia a caldo con verifica conteggi post-copia, o snapshot del volume Docker se disponibile; se non sicuro, eseguire backup su directory di lavoro separata e validare conteggi prima di procedere.

### Fase 1 — Analisi e mappatura del rumore (sola lettura, sul backup o su `mode=ro`)
1. Elencare tutte le 18 collezioni con conteggi, dimensione vettori, metadati dominanti (fonte, tipo, source).
2. Calcolare duplicati esatti per `text_hash` (attesi: 3 gruppi = 6 doc) e per `hash` (attesi: 455 gruppi = 910 doc, ~1,8%).
3. Identificare collezioni rumorose a basso valore semantico: `vault_graphify` (42,7%), `source=sqlite_note_loop` (2,2%), `source=archivio_social_transcript` (0,5%), collezioni test (1-2 doc), `vault_lessico` zombie.
4. Identificare near-duplicate di codice sospetti (`deveCoinvolgereGiudice` x2, 1.090 doc l'una).
5. Produrre un inventario JSON delle candidate a etichetta/downrank con motivo.

**Risultato atteso:** mappa documentata del rumore, nessuna modifica al DB.

### Fase 2 — Dedup dei duplicati esatti (identificazione e etichetta, NON rimozione)
1. Per ogni gruppo di `text_hash` duplicato (6 doc) e `hash` duplicato (910 doc), eleggere un "documento canonico" (es. il più vecchio o il più completo) e marcare gli altri come `duplicato_esatto = true` con `hash_canonico` e `motivo = 'duplicato esatto ri-ingestione'`.
2. Scrivere le etichette in una **tabella sidecar SQLite separata** da `chroma.sqlite3` (es. `document_experience` / `document_dedup`), non nei metadati vettoriali Chroma (i metadati Chroma sono per filtri statici, non aggiornamenti frequenti).
3. Escludere i duplicati marcati dal retrieval di default (filtro di query `duplicato_esatto != true`).

**Rischio:** scegliere il canonico sbagliato e perdere varianti utili.  
**Mitigazione:** non eliminare nulla; etichetta e downrank, revisionabile. Mantieni traccia di entrambi i lati.

**Riferimento:** Chroma issue #2588 — stesso ID per stesso dato evita doppia memorizzazione; `add` logga `Add of existing embedding ID` ([github.com/chroma-core/chroma/issues/2588](https://github.com/chroma-core/chroma/issues/2588)).

### Fase 3 — Dedup dei near-duplicati (per distanza tra embeddings)
1. Sulle collezioni candidate (es. `vault_graphify`, `vault_eventi`, `vault_grafo`), calcolare coppie candidate di near-duplicate usando distanza cosinus/L2 tra embeddings **solo su sottogruppi limitati** (es. stesso `source` o stesso `tipo`), per evitare scansione a coppie O(n²) su 50 k doc.
2. Applicare soglia di distanza configurabile (es. 0.85–0.90 cosinuso simile) da tarare su campione manuale.
3. Per ogni coppia near-duplicate rilevata, etichettare il duplicato come `near_duplicato = true` con `near_dup_canonico` e `distanza`; non rimuovere.
4. Escludere i near-duplicati dal retrieval di default o collassarli per campo documento (gruppo/collassa per `document_id`).

**Rischio:** soglia troppo bassa → false positive (documenti diversi ma vicini etichettati duplicati); soglia troppo alta → near-duplicati non catturati.  
**Mitigazione:** tarare su campione etichettato a mano, iniziare con soglia conservativa, escludere mai cancellare.

**Riferimento:** LanceDB `dedupe` / `duplicate_pairs` agiscono sull'indice vettoriale senza scansione a coppie e usano distanza tra embeddings per record senza chiave condivisa ([docs.lancedb.com/enterprise/v1-12-0/curation/dedupe](https://docs.lancedb.com/enterprise/v1-12-0/curation/dedupe)). Mnemoverse: collassare per campo documento e usare MMR per i look-alikes ([mnemoverse.com/docs/library/vector-search-duplicate-results](https://mnemoverse.com/docs/library/vector-search-duplicate-results)).

### Fase 4 — Etichettatura dei fallimenti (esperienza del documento)
1. Creare tabella sidecar `document_experience` con campi: `esperienza` (positiva/negativa/neutra), `esito_task` (completato/fallito/mai_completato_con_successo), `motivo_fallimento` (testo libero), `timestamp_utc`, `etichettato_da` (utente/orchestratore/sistema), `session_id`.
2. Etichettare i documenti che hanno portato a task fallite (es. `esito_task='fallito'`) con `esperienza='negativa'` e motivo.
3. Escludere `esperienza='negativa'` e `esito_task='fallito'` dal retrieval di default; includerli solo su richiesta esplicita (post-mortem).
4. Mai rimuovere un documento per un fallimento: un'esperienza negativa è informazione su cosa non recuperare.

**Rischio:** etichettare come negativo un documento che in realtà era utile in altro contesto.  
**Mitigazione:** etichetta reversibile, esclusione di default non distruttiva, voto sovrascrivibile.

### Fase 5 — Downranking del rumore (riesame del ranking di retrieval)
1. Definire pesi configurabili per il riesame post-retrieval:
   `final_score(doc) = w_sem * (1 - distanza(doc, query)) + w_star * credito_stelle(doc)` (es. `w_sem=0.7`, `w_star=0.3`).
2. Applicare penalità ai documenti di collezioni rumorose (`vault_graphify`, `source=sqlite_note_loop`, `source=archivio_social_transcript`, collezioni test) e ai duplicati/near-duplicati etichettati.
3. Usare **maximal marginal relevance (MMR)** per evitare che look-alikes riempiano i top-k.
4. Collassare/raggruppare per campo documento così i chunk di uno stesso doc non occupano più posizioni.
5. Documenti senza voti partono da credito neutro (non penalizzati a priori).

**Rischio:** downranking eccessivo nasconde documenti utili.  
**Mitigazione:** pesi configurabili, soglia di esclusione morbida, credito neutro di default, epsilon-greedy leggero per riesaminare posizioni 2-10.

**Riferimento:** Mnemoverse TL;DR — tre cause dei duplicati e MMR / group-by-document / stable ID + ciclo di vita ([mnemoverse.com/docs/library/vector-search-duplicate-results](https://mnemoverse.com/docs/library/vector-search-duplicate-results)).

### Fase 6 — Re-ingestion selettiva (solo su collezione test, mai diretta nel vault principale)
1. Creare collezioni di TEST separate (es. `prefatti_<fonte>_test`) per ogni nuova fonte esterna.
2. Embedding dei documenti grezzi con embeddinggemma-2 (768d) — **mai mescolare vettori di modello/dimensione diversa nel vault principale**.
3. Eseguire 3 query campione su ciascuna collezione test; promuovere nel vault principale solo se i hit sono sensati.
4. Rispettare licenze (es. CC-BY-NC non commerciale → verificare prima di ogni ingest).
5. Stimare spazio su disco prima di espansioni massive (scaricare solo su disco esterno dedicato).

**Riferimento:** criteri già definiti in CHROMA-DENSITA-report.md (espansione esterna).

### Fase 7 — Metriche dopo e confronto prima/dopo
Raccogliere le stesse metriche della Fase 0/1 sullo stato post-piano (su copia di lavoro o dopo applicazione delle etichette sidecar):

| Metrica | Prima (reale) | Dopo (obiettivo) | Nota |
|---|---|---|---|
| Documenti totali | 50.449 | invariato (nessuna cancellazione) | conteggio doc stabile |
| Collezioni | 18 | invariato | nessuna rimozione collezione |
| Zombie (`vault_lessico`) | 1 | 1 (segnalata, non eliminata) | invariata per divieto cancellazione |
| Duplicati esatti `hash` | 910 doc (455 gruppi, ~1,8%) | 910 doc etichettati `duplicato_esatto` | etichettati, non rimossi |
| Duplicati esatti `text_hash` | 6 doc (3 gruppi) | 6 doc etichettati | etichettati, non rimossi |
| Near-duplicati rilevati | da misurare | etichettati `near_duplicato` | su campione/taratura |
| Doc rumorosi esclusi da default | ~45-48% del vault | etichettati `rumore_strutturale` / downrank | esclusione di default |
| Fallimenti etichettati | 0 (nessun meccanismo oggi) | tabella `document_experience` popolata | nuova sidecar |
| Collezioni test usate | 0 | ≥1 per fonte esterna | promozione solo post-test |
| Precision@k (stima) | da misurare | miglioramento atteso post downrank/MMR | da validare su query campione |

**Nota:** dato il divieto di cancellazione, il conteggio documenti resta invariato; il "dopo" si misura in etichette applicate, esclusione dal retrieval default, e miglioramento della precisione percepita, non in documenti rimossi.

---

## 5. Rischi e mitigazioni

| Rischio | Probabilità | Impatto | Mitigazione |
|---|---|---|---|
| Snapshot inconsistente (copia DB durante scrittura) | Media | Medio | Verifica conteggi post-copia; backup su directory separata; no kill del server |
| Soglia near-duplicate errata (false positive/negativo) | Media | Medio | Tarare su campione etichettato a mano; soglia conservativa; etichetta non distruttiva |
| Downranking nasconde doc utili | Media | Medio | Pesi configurabili, credito neutro di default, epsilon-greey su posizioni 2-10 |
| Etichetta fallimento sbagliata | Bassa | Medio | Etichetta reversibile, sovrascrivibile, esclusione di default non distruttiva |
| Mescolanza vettori modello/dimensione diversi | Bassa | Alta | Mai mescolare 768d con altre dimensioni nel vault principale; collezione test separata |
| Espansione disco non stimata | Bassa | Medio | Stima spazio prima del download; disco esterno dedicato |
| Violazione licenza fonte esterna | Bassa | Alto | Verificare licenza prima di ogni ingest (no CC-BY-NC commerciale senza check) |

---

## 6. Divieto rispettato

**Nessuna cancellazione di collezioni o documenti è stata eseguita né è prevista in questo piano.** Tutte le azioni di rimozione logica sono realizzate come **etichettatura + esclusione di default dal retrieval**, reversibili. Nessun file del DB è stato modificato; nessuna interruzione/riavvio del server LIA (porta 5000) è prevista o eseguita.

---

## 7. Prossimo passo (esecuzione, da autorizzare)

Il presente è un **piano**. L'esecuzione richiede autorizzazione esplicita per: (a) creazione tabelle sidecar SQLite esterne a `chroma.sqlite3`, (b) scrittura di etichette/metadati (non vettori), (c) creazione collezioni test. Nessuna cancellazione sarà richiesta né autorizzata.

---

*Fonti citate: GitHub chroma-core/chroma#2588; Mnemoverse vector-search-duplicate-results; LanceDB docs curation/dedupe; LangChain Reddit avoid-duplicates-chroma (riferimento di ricerca); GitHub SapnilPatel/Silicon-Validation-Log-Analysis-Agent; dati reali da .handoffs/CHROMA-DENSITA-report.md. Ricerca condotta via Code Mode su server github e firecrawl; exa non usato (ridondante).*
