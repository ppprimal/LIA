# RICERCA DATABASE CHROMADB PRE-FATTI — Report completo

Data: 2026-11-22. Ricerca approfondita su HuggingFace + GitHub + web. ~40+ database individuati.

## 1. Categoria: CONOSCENZA GENERALE / RAG

| # | Database | Chunks | Dim | Modello | Size | Licenza | URL |
|---|----------|--------|-----|---------|------|---------|-----|
| 1 | chroma_datasets (StateOfUnion, PaulGraham, SciQ, Huberman) | piccoli | 384 | default | 51KB-4.3MB | MIT | huggingface.co/chromadb |
| 2 | Charwraith/zh-wiki-384-embeddings | 1.49M | 384 | multilingual-e5-small | 3.55 GB | CC BY-SA 4.0 | huggingface.co/datasets/Charwraith/zh-wiki-384-embeddings |
| 3 | tylercosgrove/wikipedia-embeddings | 7.04M | 2560 | Qwen3-Embedding-4B | 104 GB | — | huggingface.co/datasets/tylercosgrove/wikipedia-embeddings |
| 4 | NotHotTryHard/wikipedia-en-harrier-270m-emb | 23.76M | 384 | harrier-oss-v1-270m | 67.5 GB | CC BY-SA 4.0 | huggingface.co/datasets/NotHotTryHard/wikipedia-en-harrier-270m-emb |
| 5 | EmergentMethods/en_qdrant_wikipedia | 130M (Qdrant) | sparse | SPLADE+BM25 | ~380 GB | CC BY-SA 4.0 | huggingface.co/datasets/EmergentMethods/en_qdrant_wikipedia |
| 6 | Sicheng-Chroma/wikipedia-en-splade-bge | ~7M | 1024 | BGE-M3 | — | CC BY-SA 4.0 | huggingface.co/datasets/Sicheng-Chroma/wikipedia-en-splade-bge |
| 7 | deadbits/wikipedia-chat | 485K | — | Cohere | 1.63 GB | — | github.com/deadbits/wikipedia-chat |
| 8 | OpenAI wikipedia_articles_embedded | — | 1536 | text-embedding-ada-002 | 700 MB | — | cdn.openai.com |

## 2. Categoria: MEDICINA / BIOMEDICINA

| # | Database | Chunks | Dim | Modello | Size | Licenza | URL |
|---|----------|--------|-----|---------|------|---------|-----|
| 9 | SkyWhal3/STXBP1-RAG-Database (v9) | 570K | 768 | BGE-base-en-v1.5 | 8-10 GB | — | huggingface.co/datasets/SkyWhal3/STXBP1-RAG-Database |
| 10 | SkyWhal3/STXBP1-RAG-Nemotron | 570K | 2048 | Nemotron | — | — | huggingface.co/datasets/SkyWhal3/STXBP1-RAG-Nemotron |
| 11 | huzaifa776/nhs-medical-rag-db | 16.6K | 384 | MiniLM-L6-v2 | 180 MB | — | huggingface.co/datasets/huzaifa776/nhs-medical-rag-db |
| 12 | meetara-lab/vectorstore-general_health | 6.9K | 384 | MiniLM-L6-v2 | 66 MB | — | huggingface.co/datasets/meetara-lab/vectorstore-general_health |
| 13 | meetara-lab/vectorstore-mental_health | 407 | 384 | MiniLM-L6-v2 | 27 MB | — | huggingface.co/datasets/meetara-lab/vectorstore-mental_health |

## 3. Categoria: LEGALE

| # | Database | Chunks | Dim | Modello | Size | Licenza | URL |
|---|----------|--------|-----|---------|------|---------|-----|
| 14 | dhlak/legal_chroma_embeddings | 3.13M | bge-m3 | bge-m3 | — | public domain | huggingface.co/datasets/dhlak/legal_chroma_embeddings |
| 15 | devankit7873/EpsteinFiles-Vector-Embeddings-ChromaDB | 100K+ | 384 | MiniLM-L6-v2 | 1.1 GB | MIT | huggingface.co/datasets/devankit7873/EpsteinFiles-Vector-Embeddings-ChromaDB |
| 16 | rizju/JuriMind-ChromaDB | — | — | — | 111 MB | — | huggingface.co/datasets/rizju/JuriMind-ChromaDB |

## 4. Categoria: MATEMATICA / RAGIONAMENTO

| # | Database | Contenuto | Size | Licenza | URL |
|---|----------|-----------|------|---------|-----|
| 17 | juihuichung/awakening-leansearch-v4.9.0 | 160,998 Mathlib declarations (Lean 4.9.0) | ~2.7 GB (HNSW) | — | huggingface.co/datasets/juihuichung/awakening-leansearch-v4.9.0 |
| 18 | reasoning-core/procedural-pile | 24.8M problemi di ragionamento (55 task families) | 13.6 GB | — | huggingface.co/datasets/reasoning-core/procedural-pile |
| 19 | richer-richard/arquimedes | 1,038,963 problemi matematici (9 dataset) | — | — | github.com/richer-richard/arquimedes |
| 20 | MathNet | 30,676 problemi olimpiadi math | — | — | mathnet.mit.edu |

## 5. Categoria: CODING / PROGRAMMAZIONE

| # | Database | Chunks | Dim | Modello | Size | Licenza | URL |
|---|----------|--------|-----|---------|------|---------|-----|
| 21 | nvidia/OpenCodeReasoning | 735K sample (28K problemi competitive) | — | — | — | commercial OK | huggingface.co/datasets/nvidia/OpenCodeReasoning |
| 22 | XythicK/CodeReasoningPro | 1.79M problemi coding | — | — | 919 MB | CC0 | huggingface.co/datasets/XythicK/CodeReasoningPro |
| 23 | tokenaii/the-forge-reasoning | 50K record (math, science, programming, cybersecurity, AI/ML) | — | — | — | CC BY 4.0 | huggingface.co/datasets/tokenaii/the-forge-reasoning |
| 24 | code-rag-mcp | tool per indicizzare codebase in ChromaDB | — | CodeRankEmbed | — | — | pypi.org/project/code-rag-mcp |

## 6. Categoria: STATISTICA / DATA SCIENCE

| # | Database | Chunks | Dim | Modello | Size | Licenza | URL |
|---|----------|--------|-----|---------|------|---------|-----|
| 25 | gusdelact/rag-esl-islp-chromadb | 3,689 (5 libri: ESL, ISLP, FES, PDSH, R4DS) | 384 | MiniLM-L6-v2 | — | Apache 2.0 | huggingface.co/datasets/gusdelact/rag-esl-islp-chromadb |
| 26 | Stephen-SMJ/RPKB | 8,191 funzioni R (CRAN) | — | DARE-R-Retriever | 173 MB | — | huggingface.co/datasets/Stephen-SMJ/RPKB |

## 7. Categoria: CONOSCENZA SPECIALIZZATA

| # | Database | Chunks | Dim | Modello | Size | Licenza | URL |
|---|----------|--------|-----|---------|------|---------|-----|
| 27 | iMeshal/GRC-ECC-Guide-VDB | compliance NCA ECC | — | sentence-transformers | 38.1 MB | — | huggingface.co/datasets/iMeshal/GRC-ECC-Guide-VDB |
| 28 | ralenjor/moriarty | Star Trek lore (Memory Alpha) | — | — | — | MIT | github.com/ralenjor/moriarty |
| 29 | renew-dev/nemotron-ab-persona-db-bge-m3 | 669K personas (koreano) | 1024 | bge-m3 | 11.2 GB | CC BY 4.0 | huggingface.co/datasets/renew-dev/nemotron-ab-persona-db-bge-m3 |

## 8. Categoria: RAG BENCHMARK / QA

| # | Database | Contenuto | URL |
|---|----------|-----------|-----|
| 30 | RUC-NLPIR/FlashRAG_datasets | 36 dataset QA pre-processati (NQ, TriviaQA, HotpotQA, SQuAD, MMLU, ecc.) | huggingface.co/datasets/RUC-NLPIR/FlashRAG_datasets |
| 31 | cs-552-2026-databand/general_knowledge_benchmark | 12K domande general knowledge (MMLU-Pro, MMLU-Redux, SuperGPQA) | huggingface.co/datasets/cs-552-2026-databand/general_knowledge_benchmark |

## RACCOMANDAZIONI PER LIA

### Tier 1 — Alta priorità (download immediato)

1. **chroma_datasets** (pip install chroma_datasets) — campioni rapidi per test (StateOfUnion, PaulGraham, SciQ, Huberman). 51KB-4.3MB. Ideale per validare il pipeline.
2. **gusdelact/rag-esl-islp-chromadb** — 5 libri statistica/ML (ESL, ISLP, FES, PDSH, R4DS), 3,689 chunks, 384 dim, Apache 2.0. Perfetto per task di coding/data science.
3. **Stephen-SMJ/RPKB** — 8,191 funzioni R con metadata, 173 MB. Utile per task statistici.
4. **dhlak/legal_chroma_embeddings** — 3.13M embedding legali (US federal + Iowa), bge-m3. Per task legali.

### Tier 2 — Media priorità (download on-demand)

5. **SkyWhal3/STXBP1-RAG-Database** — 570K chunks biomedicali, BGE 768 dim, 8-10 GB. Per task medici.
6. **nvidia/OpenCodeReasoning** — 735K sample coding competitive. Per task di coding/problem solving.
7. **XythicK/CodeReasoningPro** — 1.79M problemi coding, CC0. Per task di coding.
8. **juihuichung/awakening-leansearch-v4.9.0** — 160K Mathlib declarations. Per task matematici/formali.
9. **reasoning-core/procedural-pile** — 24.8M problemi di ragionamento. Per task di reasoning.
10. **devankit7873/EpsteinFiles-Vector-Embeddings-ChromaDB** — 100K+ chunks, MiniLM 384 dim, 1.1 GB, MIT. Per task di ricerca documentale.

### Tier 3 — Basso priorità / specializzati

11. **Charwraith/zh-wiki-384-embeddings** — 1.49M Wikipedia cinese. Per task multilingua.
12. **huzaifa776/nhs-medical-rag-db** — 16.6K chunks NHS, 180 MB. Per task medici UK.
13. **meetara-lab/vectorstore-general_health** — 6.9K chunks salute, 66 MB. Per task salute.
14. **iMeshal/GRC-ECC-Guide-VDB** — compliance cybersecurity, 38 MB. Per task GRC.
15. **ralenjor/moriarty** — Star Trek lore. Per task di intrattenimento.

### Note importanti per l'integrazione in LIA

- **Compatibilità embedding**: LIA usa `embeddinggemma-2:740m` (768 dim). I database con 384 dim (MiniLM) o 1024 dim (bge-m3) richiedono un modello di embedding compatibile o una re-indicizzazione.
- **Compatibilità ChromaDB**: Verificare la versione di ChromaDB (LIA usa 1.5.x). Alcuni database potrebbero essere incompatibili con versioni diverse.
- **Dimensione**: I database più grandi (Wikipedia 67-104 GB) richiedono spazio disco significativo.
- **Licenza**: Verificare sempre la licenza prima di usare un database in produzione.

### Strategia di integrazione consigliata

1. Scaricare i database Tier 1 in `/Volumes/OMEGA_rw/LIA_DB/` (o simile).
2. Creare uno script `ingest_external_db.py` che carica un database esterno come collezione separata (es. `vault_external_wiki`, `vault_external_code`).
3. Aggiungere le nuove collezioni a `query_vault.py` con soglie dedicate.
4. Aggiungere le chiavi corrispondenti a `router.js` output.
5. Cablare nel Stage 0 per interrogare anche i database esterni quando il dominio lo richiede.

## Fine report
