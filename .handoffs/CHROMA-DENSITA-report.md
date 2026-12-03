# CHROMA-DENSITA — Report di analisi rumore e progetto memorie-esperienza

**Stato:** IN CORSO  
**Priorità:** normale  
**Generato:** 2026-12-03  
**Oggetto DB:** `/Users/apple/Desktop/LIA/database_vault/chroma_interno/chroma.sqlite3` (~212 MB)  
**Modalità:** solo lettura (`mode=ro`). Nessuna cancellazione, nessuna modifica al DB, nessun riavvio del server LIA.

---

## 1. Numeri reali sul rumore (Chroma, sola lettura)

| Metrica | Valore |
|---|---|
| Collezioni totali | 18 |
| Collezioni non vuote | 17 |
| Collezione vuota (zombie) | `vault_lessico` (0 doc, `dimension` NULL) |
| Documenti (embedding) totali | **50.449** (~50 k, in linea con i ~52 k dichiarati) |
| Dimensione vettori | 768 d (tutte le collezioni) — coerente con embeddinggemma-2 |
| Documenti vuoti / solo spazi | **0** |
| Documenti duplicati per `text_hash` | 3 gruppi = 6 doc (trascurabile) |
| Documenti con `hash` duplicato | 455 gruppi = 910 doc (~1,8%) — possibile ri-ingestione / near-duplicate |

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
1. **`vault_graphify` (21.543 doc, 42,7%):** `tipo=connessioni` (6.288), `nodo_tipo=document/code/aggregato`. Sono nodi e spigole del grafo Graphify: basso valore semantico per retrieval, alto rumore strutturale.
2. **`source=sqlite_note_loop` (1.106 doc, 2,2%):** contenuto generato da loop (es. trascrizioni Instagram/social). Bassa pertinenza coding.
3. **`source=archivio_social_transcript` (259 doc, 0,5%):** trascrizioni social.
4. **Near-duplicate di codice:** `deveCoinvolgereGiudice()` e `deveCoinvolgereGiudiceAsync()` (1.090 doc l'uno) — sospetto codice duplicato/parallelo.
5. **Collezione zombie:** `vault_lessico` vuota, senza dimensione.
6. **Collezioni test con 1-2 doc:** `vault_youtube_test`, `vault_instagram_test`, `instagram_methods`.

**Valutazione rumore:** circa il 45-48% del vault è rumore strutturale/loop/social (`graphify` + `sqlite_note_loop` + `archivio_social_transcript` + test). Il restante è documentazione/eventi/skill di valore variabile.

---

## 2. STELLE DI UTILITÀ — dove registrare, chi vota, quando

Non esiste oggi alcun meccanismo stelle/voti (nessuna tabella o collezione dedicata trovata in read-only).

### Dove registrare i voti
**Non nei metadati Chroma** (i metadati di Chroma sono pensati per filtri statici, non per aggiornamenti frequenti di punteggio). Usare una **tabella SQLite sidecar separata** dal file `chroma.sqlite3`, ad esempio:

```sql
CREATE TABLE IF NOT EXISTS document_votes (
    vote_id       TEXT PRIMARY KEY,
    collection    TEXT NOT NULL,       -- es. vault_eventi
    embedding_id  TEXT NOT NULL,       -- id del documento Chroma
    voter_id      TEXT NOT NULL,       -- chi vota (utente / orchestratore / sub-agente)
    voter_tipo    TEXT NOT NULL,       -- 'utente' | 'orchestratore' | 'subagente' | 'sistema'
    score         INTEGER NOT NULL,    -- -1 = negativa, 0 = neutra, +1 = positiva (o 1-5 stelle)
    timestamp_utc TEXT NOT NULL,       -- ISO8601 UTC del voto
    session_id    TEXT,                -- sessione OpenCode in cui è avvenuto il voto
    motivo        TEXT,                -- motivo facoltativo del voto
    contesto      TEXT                 -- query che ha portato al documento
);
CREATE INDEX IF NOT EXISTS idx_votes_doc ON document_votes(collection, embedding_id);
CREATE INDEX IF NOT EXISTS idx_votes_voter ON document_votes(voter_id, timestamp_utc);
```

Alternative Chroma-nativa (solo se si vuole restare dentro Chroma): una collezione `vault_stars` con un documento per voto, ma è meno adatta a aggiornamenti/conti frequenti.

### Chi vota
- **Utente** (utente finale che valuta il risultato di una ricerca).
- **Orchestratore/nodo deterministico** (segna un documento come utile/inutile dopo esecuzione task).
- **Sub-agente** (marca documenti usati con esito positivo/negativo).
Ogni voto registra `voter_id` e `voter_tipo` per tracciabilità e per poter escludere o ponderare i voti automatici.

### Quando
Al momento del consumo del documento: dopo una query Chroma, quando l'utente/apertura seleziona un risultato, al termine di una task che ha usato quel documento, o su feedback esplicito (pollice su/giù). `timestamp_utc` fissa l'istante.

### Ricerca futura: vicinanza + stelle
Punteggio combinato in fase di ricampionamento post-retrieval (Chroma restituisce i top-k per vicinanza, poi si rieordina):

```
final_score(doc) = w_sem * (1 - distanza(doc, query)) + w_star * credito_stelle(doc)
credito_stelle(doc) = media_ponderata(stelle_doc)  [bayesian shrinkage se pochi voti]
```

- `w_sem` e `w_star` sono pesi configurabili (es. 0,7 / 0,3).
- Documenti senza voti partono da credito neutro (non penalizzati a priori).
- Opzionale: filtro di soglia (es. mostra solo doc con `credito_stelle >= -0.2`) o esclusione dei doc con voto negativo ricorrente.

---

## 3. ESPLORAZIONE — risultati 2-10, misura cosa funziona, alimenta le stelle

Non fidarsi della sola posizione 1.

### Logging delle esplorazioni
Per ogni query registrare i top-k (k = 10) con:
- query, posizione (1..10), `collection`, `embedding_id`, distanza Chroma, `timestamp_utc`, `session_id`
- esito: `cliccato` / `usato` / `ignorato`, `voto` (stella), `task_completata` (sì/no)

Tabella sidecar `search_exploration`:

```sql
CREATE TABLE IF NOT EXISTS search_exploration (
    exploration_id TEXT PRIMARY KEY,
    query          TEXT NOT NULL,
    posizione      INTEGER NOT NULL,
    collection     TEXT NOT NULL,
    embedding_id   TEXT NOT NULL,
    distanza       REAL NOT NULL,
    timestamp_utc  TEXT NOT NULL,
    session_id     TEXT,
    usato          INTEGER DEFAULT 0,   -- 0/1
    votato         INTEGER DEFAULT 0,
    task_completata INTEGER DEFAULT 0
);
```

### Misure (metriche reali da raccogliere)
- **CTR per posizione:** quante volte un documento in posizione p viene selezionato.
- **Precision@k:** frazione di top-k giudicati utili (stella +).
- **Posizione del primo documento utile:** se scende sotto 1, il ranking va ritarato.
- **Conversion position → stella:** documenti in posizione 2-10 che ricevono stella positiva sono segnali di sotto-valutazione; vanno promossi (`credito_stelle` +) e riesaminati per il ri-ranking.
- **Esplorazione vs sfruttamento:** occasionalmente (epsilon-greedy leggero) mostrare anche documenti in posizioni 6-10 per misurarne l'utilità reale e non fossilizzarsi sulla posizione 1.

### Alimentare le stelle
Ogni volta che un documento in posizione 2-10 viene usato o votato positivamente, si aggiorna `document_votes` e quindi `credito_stelle`, influenzando le ricerche successive.

---

## 4. ESPANSIONE da fonti esterne (GitHub, docs, dataset) e rischi

### Candidati già valutati (da `chroma-prefatti-report.md`, 2026-11-23)
| Fonte | Licenza | N. doc | Embedding / dim | Strategia |
|---|---|---|---|---|
| `codeparrot/github-code-clean` | Apache-2.0 ✅ | 10M-100M campioni | Nessuno precalcolato (raw code) | Chunk file/funzione → embed embeddinggemma-2 → proietta 768→512 se necessario → collezione test |
| `code-search-net/code_search_net` | Altra (MIT-like) | 1M-10M | Nessuno precalcolato | Coppie code/query → due collection linkate via `query_id`/`code_id`, test MRR/Recall@k |
| `williamTLmiller/python-documentation-rag-corpus` | CC-BY-NC-4.0 ⚠️ (non commerciale) | <1K | Nessuno precalcolato | Doc Python già chunkate → embed → metadati versione/modulo/sezione |

### Rischi di espansione
1. **Incompatibilità vettori:** le collezioni prefatte potrebbero usare modelli/dimensione diversi da 768d (embeddinggemma-2). **Mai mescolare vettori incompatibili nel vault principale.** Ogni candidato richiede dichiarazione di modello e dimensione, e strategia (tenere il suo modello oppure re-indicizzare i documenti grezzi con embeddinggemma-2).
2. **Licenze:** CC-BY-NC limita uso commerciale; verificare prima di ogni ingest.
3. **Iniezione di rumore:** fonti esterne non curate aggiungono rumore; usare collezione di TEST separata (`prefatti_<nome>_test`) e promuovere nel vault principale solo dopo 3 query campione con hit sensati.
4. **Spazio su disco:** dataset grandi (10M-100M campioni) richiedono stima spazio prima del download (scaricare solo su disco esterno dedicato, mai sul disco interno per il vault principale).
5. **Dimensione del vault:** il vault è già a ~50 k doc; espansioni massive devono essere ponderate rispetto al beneficio retrieval.

### Regola operativa
Nessuna collezione nel vault principale senza test superato. Log per ciclo in formato JSON con fonte, URL, licenza, dimensione, n. documenti, modello embedding, dimensione vettori, strategia, spazio occupato, esiti test query.

---

## 5. Fallimenti nel DB — etichettare o rimuovere? Motivazione

**Raccomandazione: ETICHETTARE, non rimuovere.**

### Motivi per l'etichettatura (no pulizie distruttive)
1. **Vincolo utente esplicito:** "Nessuna cancellazione", "no pulizie distruttive". La rimozione è irreversibile e viola il principio.
2. **Un'esperienza negativa è comunque informazione:** un documento che ha portato a un task fallito segnala cosa NON recuperare. L'etichetta consente di escluderlo a query time senza perdere la traccia.
3. **Reversibilità:** un'etichetta si può cambiare; una rimozione no. Se l'etichettatura era sbagliata, si corregge.
4. **Audit trail:** mantenere il fallimento con motivo permette di capire pattern ricorrenti (es. certe fonti o tipi di documento falliscono sempre).

### Schema di etichetta
Aggiungere campi nei metadati o nella tabella sidecar `document_experience`:

| Campo | Valori |
|---|---|
| `esperienza` | `positiva` / `negativa` / `neutra` |
| `esito_task` | `completato` / `fallito` / `mai_completato_con_successo` |
| `motivo_fallimento` | testo libero (es. "documento irrilevante", "codice obsoleto", "dati mancanti") |
| `timestamp_utc` | istante dell'etichettazione |
| `eterché` | chi ha etichettato (utente/orchestratore/sistema) |

### Quando si può rimuovere (eccezioni ristrette)
Solo per: documenti vuoti/corrotti (oggi **0** trovati), duplicati esatti con hash identico (6 doc oggi, trascurabili), o contenuto chiaramente dannoso. Tutto il resto: etichetta + esclusione da ricerca di default.

### Ricerca con fallimenti etichettati
Query di default escludono `esperienza = 'negativa'` e `esito_task = 'fallito'`. Inclusione esplicita solo se l'utente chiede di rivedere i fallimenti (analisi post-mortem).

---

## 6. Sintesi e prossimi passi (non distruttivi)

| Area | Azione | Priorità |
|---|---|---|
| Misurazione rumore | Fatto (read-only): 50.449 doc, 42,7% graphify, 2,2% loop, 0,5% social, 0 vuoti | — |
| Stelle di utilità | Creare tabella sidecar `document_votes`; definire pesi `w_sem`/`w_star` | Alta |
| Esplorazione 2-10 | Creare tabella `search_exploration`; raccogliere CTR/precision@k; alimentare stelle | Alta |
| Espansione esterna | Collezioni test separate; niente vettori misti; rispettare licenze | Media |
| Fallimenti DB | Etichetta `esperienza/esito_task/motivo`; esclusione da default, no rimozione | Alta |
| Collezione zombie | `vault_lessico` vuota: segnalare, non eliminare | Bassa |

**Artefatti:** nessun artefatto modificato nel DB. Questo report è l'unico output.  
**Prossimo:** implementazione delle tabelle sidecar e del log esplorazione (codice, non dati Chroma), poi eventuale espansione test su collezione separata.

---
*Fine report. Nessuna modifica al server LIA, nessuna cancellazione, sola lettura di Chroma.*