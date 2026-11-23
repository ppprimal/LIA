# Brief: database_skills (ChromaDB + EmbeddingGemma) per LIA

## Obiettivo
Creare in `/Users/apple/Desktop/LIA/database_skills/` un database ChromaDB persistente
che contiene TUTTE le skill (file SKILL.md) di TUTTI gli harness, con embedding
EmbeddingGemma locale via Ollama, interrogabile per ricerca semantica dal router di LIA.

## Fatti verificati (non ridiscutere)
- Ollama e' attivo su http://localhost:11434 e ha il modello `embeddinggemma-2:740m`
  (EmbeddingGemma, vettori dim 768). Endpoint: POST /api/embed {"model": "...", "input": [testi]}.
  Velocita' misurata: ~0.04s/doc in batch. NON usare HuggingFace (modello gated, nessun token).
- Disco quasi pieno: NON installare torch/sentence-transformers. Solo chromadb in un venv del progetto.
- Radici skill (SKILL.md ricorsivi) e conteggi attesi:
  claude ~/.claude/skills (4), agents ~/.agents/skills (55), muse ~/.local/share/muse/skills (104),
  opencode ~/.config/opencode/skills (106), hermes ~/.hermes/skills (72),
  antigravity ~/.gemini/antigravity/skills (1460), cursor ~/.cursor/skills (1),
  cursor-builtin ~/.cursor/skills-cursor (27). Totale atteso 1829.

## Da creare
1. `/Users/apple/Desktop/LIA/.venv` con `uv venv --python 3.12` (se non esiste) e
   `uv pip install chromadb` nel venv del progetto (mai system python, mai /tmp).
2. `database_skills/ingest.py`:
   - Per ogni radice sopra: trova SKILL.md ricorsivi (segui anche eventuali symlink di directory).
   - Testo documento: nome skill (cartella o campo name del frontmatter) + description del
     frontmatter YAML (se presente) + primi 1500 caratteri del corpo.
   - Embedding a batch di 32 via Ollama /api/embed con model embeddinggemma-2:740m.
   - Chroma PersistentClient in database_skills/chroma/, collection `skills`
     (ricrearla da zero a ogni ingestione: delete se esiste).
   - id documento: `<harness>:<path relativo alla radice>` univoco.
   - metadata: harness, name, path assoluto, description (max 500 char).
   - Salta file illeggibili contandoli come errori, non fermarti.
   - Alla fine scrive `database_skills/manifest.json`:
     {"collection": "skills", "model": "embeddinggemma-2:740m", "total": N,
      "per_harness": {...}, "errors": N, "dims": 768, "built_at": iso}.
3. `database_skills/query_skills.py`:
   - Uso: `query_skills.py "<testo task>" [k=12]`. Stampa SOLO JSON su stdout:
     [{"name": ..., "harness": ..., "path": ..., "description": ..., "distance": ...}, ...]
   - Embedda la query con lo stesso modello e interroga la collection.
4. Esegui l'ingestione completa e poi 2 query di prova:
   - "cercare informazioni su GitHub e fare ricerca web" -> atteso in top-5 una skill `research`.
   - "debug di un errore in produzione e test in browser" -> atteso in top-8 skill di debugging/testing.
   Salva l'output delle prove in `database_skills/verify.txt`.

## Vincoli
- Non modificare backend/server.js, frontend/, test/ in questo task.
- Non stampare segreti. Non toccare nulla fuori da /Users/apple/Desktop/LIA tranne leggere le radici skill.
- Risposta finale breve: conteggi per harness, totale, esito query di prova.
