# Chroma Prefatti Ingest Report — CodeSearchNet Python

*Generated: 2026-11-23 07:52:37*

## Configurazione

| Parametro | Valore |
|-----------|--------|
| Dataset | code-search-net/code_search_net (python) |
| Coppie scaricate | 1000 |
| Embedding model | embeddinggemma-2:740m (Ollama) |
| Dimensione vettori | 768d (NO proiezione) |
| ChromaDB path | /Volumes/OMEGA_rw/LIA_PREFATTI/chroma_test |
| Collection | prefatti_codesearchnet_test |
| Vettori in collection | 1000 |

## Query Campione

### Query: `async http client python`

| Rank | ID | Distance | Similarity | Repo | Path |
|------|-----|----------|------------|------|------|
| 1 | csn_992 | 0.5988 | 0.4012 |  |  |
| 2 | csn_420 | 0.6057 | 0.3943 |  |  |
| 3 | csn_729 | 0.6176 | 0.3824 |  |  |
| 4 | csn_993 | 0.6339 | 0.3661 |  |  |
| 5 | csn_173 | 0.6367 | 0.3633 |  |  |

### Query: `parse json`

| Rank | ID | Distance | Similarity | Repo | Path |
|------|-----|----------|------------|------|------|
| 1 | csn_961 | 0.4574 | 0.5426 |  |  |
| 2 | csn_960 | 0.4721 | 0.5279 |  |  |
| 3 | csn_520 | 0.5529 | 0.4471 |  |  |
| 4 | csn_909 | 0.5557 | 0.4443 |  |  |
| 5 | csn_966 | 0.5667 | 0.4333 |  |  |

### Query: `read csv file`

| Rank | ID | Distance | Similarity | Repo | Path |
|------|-----|----------|------------|------|------|
| 1 | csn_662 | 0.5944 | 0.4056 |  |  |
| 2 | csn_908 | 0.6356 | 0.3644 |  |  |
| 3 | csn_93 | 0.6379 | 0.3621 |  |  |
| 4 | csn_239 | 0.6452 | 0.3548 |  |  |
| 5 | csn_907 | 0.6521 | 0.3479 |  |  |

---

## Log Avanzamento
File: `/Volumes/OMEGA_rw/LIA_PREFATTI/cycle_1.json`

## Note
- Nessuna proiezione dimensionale: vettori 768d nativi da embeddinggemma-2
- Collection separata di test (non tocca vault principale)
- Server ChromaDB non riavviato (usa PersistentClient locale)
- Dataset scaricato in streaming da HuggingFace