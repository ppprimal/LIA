# Report integrazione database ChromaDB esterni

Generato: 2026-11-22T06:52:11.839009+00:00

## Collezioni

| Collezione | Documenti | Aggiunti |
|---|---:|---:|
| vault_ext_chroma_datasets | 2323 | 0 |
| vault_ext_esl_islp | 3663 | 3490 |

## Sorgenti

- chroma_datasets: {"StateOfTheUnion": 42, "PaulGrahamEssay": 104, "SciQ": 2000, "HubermanPodcasts": 293}
- esl_islp: {"esl_chapters": 1093, "fes_chapters": 465, "pdsh_chapters": 563, "r4ds_chapters": 684, "islp_chapters": 884}
- langchain_import: "compat_shim"

## File

- script: /Users/apple/Desktop/LIA/database_vault/ingest_external_db.py
- report_json: /Users/apple/Desktop/LIA/database_vault/external_db_report.json
- report_md: /Users/apple/Desktop/LIA/database_vault/external_db_report.md

Embedding: embeddinggemma-2:740m (768d, cosine) via Ollama; vettore dai primi 700 caratteri del chunk.
Idempotente: id sha256 sorgente+testo; nessuna cancellazione.
