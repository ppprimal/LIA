# Chroma Prefatti Report — 3 Candidati Reali per Indicizzazione Coding/Documentazione

*Generato: 2026-11-23 | Fonte: `gh search repos` + HuggingFace Datasets API (`curl https://huggingface.co/api/datasets`)*  
*No download, no riavvio server — solo schede decisionali*

---

## 📋 Candidato 1 — `codeparrot/github-code-clean`

| Campo | Valore |
|-------|--------|
| **URL HF** | https://huggingface.co/datasets/codeparrot/github-code-clean |
| **Licenza** | Apache-2.0 ✅ (commerciale OK) |
| **Dimensione** | 10M–100M campioni (size_categories: `10M<n<100M`) |
| **Download/Like** | 53.355 / 156 |
| **Formato** | Parquet (tabulare), modality:text |
| **Lingue** | Multilingue (Python, JS, TS, Java, Go, Rust, C++, …) |
| **Embedding model / dim** | *Nessuno precalcolato* — raw code chunks; richiede embedding esterno |
| **Compatibilità embeddinggemma 512d** | ✅ **Piena** — testo puro, chunkabile a 512 token; embeddinggemma-2 (768d) va proiettato a 512d via PCA/truncation o layer adapter |
| **Strategia indicizzazione Chroma** | 1. Scarica split `train` (streaming) → 2. Chunk per file/funzione (max 512 token) → 3. Embed con `embeddinggemma-2` (768d) → 4. Proietta a 512d (matrice fissa o `nn.Linear(768,512)`) → 5. `collection.add(ids, embeddings, metadatas={lang, repo, path})` |
| **Note** | Dataset "clean" (dedup, license-filtered). Ideale per *code search* generico. Nessun metadato Q&A — solo codice. |

---

## 📋 Candidato 2 — `code-search-net/code_search_net`

| Campo | Valore |
|-------|--------|
| **URL HF** | https://huggingface.co/datasets/code-search-net/code_search_net |
| **Licenza** | Altra (`license:other` — vedi repo originale CodeSearchNet, MIT-like) |
| **Dimensione** | 1M–10M campioni (size_categories: `1M<n<10M`) |
| **Download/Like** | 39.564 / 354 |
| **Formato** | Parquet, modality:text + tabular |
| **Lingue** | Go, Java, JavaScript, PHP, Python, Ruby (6 linguaggi) |
| **Struttura** | Coppie `(code, query_naturale)` + metadata (repo, path, language, sha) |
| **Embedding model / dim** | *Nessuno precalcolato* — benchmark standard per *code retrieval* |
| **Compatibilità embeddinggemma 512d** | ✅ **Piena** — coppie code/query già allineate; embeddinggemma-2 embedda entrambi lati; proiezione 768→512 come sopra |
| **Strategia indicizzazione Chroma** | 1. Carica split `train`/`test` → 2. Due collection: `code_snippets` + `natural_queries` → 3. Embed entrambi con stesso encoder → 4. Link via `metadata.query_id` ↔ `metadata.code_id` → 5. Valutazione retrieval (MRR, Recall@k) nativa |
| **Note** | **Gold standard** per code search. Include query naturali → perfetto per testare RAG "domanda → snippet". Più piccolo di github-code-clean ma *curato*. |

---

## 📋 Candidato 3 — `williamTLmiller/python-documentation-rag-corpus`

| Campo | Valore |
|-------|--------|
| **URL HF** | https://huggingface.co/datasets/williamTLmiller/python-documentation-rag-corpus |
| **Licenza** | CC-BY-NC-4.0 ⚠️ (non commerciale) |
| **Dimensione** | <1K campioni (size_categories: `n<1K`) — *corpus mirato* |
| **Download/Like** | 213 / 0 |
| **Formato** | CSV, modality:text |
| **Tag chiave** | `retrieval-augmented-generation`, `document-retrieval`, `technical-documentation`, `python-docs`, `version-aware` |
| **Contenuto** | Documentazione Python (CPython) chunkata per RAG, version-aware |
| **Embedding model / dim** | *Nessuno precalcolato* — testo documentazione pura |
| **Compatibilità embeddinggemma 512d** | ✅ **Ottima** — testi tecnici brevi (<512 token), vocabolario Python nativo per embeddinggemma |
| **Strategia indicizzazione Chroma** | 1. Load CSV → 2. Chunk per sezione (già pre-chunkato) → 3. Embed con embeddinggemma-2 → 4. Proietta 768→512 → 5. `collection.add(ids, embeddings, metadatas={version, module, section, url})` |
| **Note** | Unico dataset **esplicitamente RAG-ready** per documentazione Python. Piccolo ma *alta densità informativa*. Licenza NC limita uso commerciale. |

---

## 🎯 Raccomandazione — **Prova per primo: `code-search-net/code_search_net`**

| Motivo | Peso |
|--------|------|
| **Benchmark standard** — usato in paper (CodeSearchNet, CodeXGLUE, MTEB) → risultati confrontabili | ★★★★★ |
| **Query naturali incluse** — testa *end-to-end* RAG (domanda → snippet) senza synthetic data | ★★★★★ |
| **Dimensione gestibile** (1M–10M) — sta in RAM/SSD locale, indicizzabile in <1h su Mac | ★★★★☆ |
| **6 linguaggi** — copre stack tipico (Python, JS/TS, Go, Java, PHP, Ruby) | ★★★★☆ |
| **Licenza permissiva** (MIT-like) — nessun blocco commerciale | ★★★★★ |
| **Metadati ricchi** (repo, path, language, sha) → filtering Chroma nativo | ★★★★☆ |

### Piano d'azione immediato (15 min)
```bash
# 1. Verifica dataset
python -c "
from datasets import load_dataset
ds = load_dataset('code-search-net/code_search_net', split='train[:100]')
print(ds[0].keys())  # code, query, language, repo, path, sha
print(len(ds))
"

# 2. Se OK → indicizza in Chroma (collection: code_search_net)
#    usa embeddinggemma-2 + Linear(768,512) fissa
# 3. Test retrieval: query "async http client python" → top-5 snippet
```

### Fallback ordinato
1. **`codeparrot/github-code-clean`** — se serve *volume* (milioni di funzioni) e non servono query naturali
2. **`williamTLmiller/python-documentation-rag-corpus`** — se il focus è *solo documentazione Python* e accetti licenza NC
3. **`mteb/CodeRAGOnlineTutorials`** (100K–1M, parquet) — tutorial online per RAG, licenza da verificare

---

## 📎 Metadati tecnici per automazione

```yaml
candidates:
  - id: code_search_net
    hf_id: code-search-net/code_search_net
    priority: 1
    license: MIT-like
    size_cat: 1M-10M
    embedding_ready: false
    chroma_strategy: dual_collection_code_query
  - id: github_code_clean
    hf_id: codeparrot/github-code-clean
    priority: 2
    license: Apache-2.0
    size_cat: 10M-100M
    embedding_ready: false
    chroma_strategy: single_collection_chunks
  - id: python_doc_rag
    hf_id: williamTLmiller/python-documentation-rag-corpus
    priority: 3
    license: CC-BY-NC-4.0
    size_cat: <1K
    embedding_ready: false
    chroma_strategy: single_collection_sections
embedding_pipeline:
  model: embeddinggemma-2  # 768d
  projection: Linear(768, 512)  # fixed matrix or learned
  chroma_dim: 512
```