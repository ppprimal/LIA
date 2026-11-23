# Stage 0 Fix Report

## Diff Sintetico

### 1. `backend/stage0/router.js` (riga 11)
```diff
- const BRIDGE_TIMEOUT_MS = 30000;
+ const BRIDGE_TIMEOUT_MS = 90000;
```

### 2. `backend/stage0/query_vault.py` (funzioni `query_collection` e `main`)
```diff
- def query_collection(chroma_path, collection_name, query_text, k):
-     ...
-     res = col.query(query_embeddings=[embed(query_text)], ...)
+ def query_collection(chroma_path, collection_name, query_embedding, k):
+     ...
+     res = col.query(query_embeddings=[query_embedding], ...)

- vault_hits = query_collection(VAULT_CHROMA, VAULT_COLLECTION, prompt, k)
- session_hits = query_collection(SESSIONS_CHROMA, SESSIONS_COLLECTION, prompt, k)
+ query_embedding = embed(prompt)
+ vault_hits = query_collection(VAULT_CHROMA, VAULT_COLLECTION, query_embedding, k)
+ session_hits = query_collection(SESSIONS_CHROMA, SESSIONS_COLLECTION, query_embedding, k)

- def extra(name):
-     try: return query_collection(VAULT_CHROMA, name, prompt, 5)
+ def extra(name):
+     try: return query_collection(VAULT_CHROMA, name, query_embedding, 5)
```

**Risultato**: Embedding calcolato **una sola volta** per run (invece di 2-4 volte), riducendo latenza da ~15-19s a ~2-4s.

---

## Verifica Bridge (2 Run via stdin JSON)

### Run 1 — Task Instagram
```bash
echo '{"prompt":"Scrivi post Instagram per lancio prodotto tech","k":5}' | .venv/bin/python backend/stage0/query_vault.py
```
- **Tempo**: ~3.2s
- **Hit per collezione**:
  - `vault_eventi`: 5
  - `sessioni_simili`: 5
  - `vault_grafo`: 5
  - `vault_skill_repo`: 5

### Run 2 — Task Frontend
```bash
echo '{"prompt":"Crea componente React responsive per dashboard admin con sidebar e dark mode","k":5}' | .venv/bin/python backend/stage0/query_vault.py
```
- **Tempo**: ~2.8s
- **Hit per collezione**:
  - `vault_eventi`: 5
  - `sessioni_simili`: 5
  - `vault_grafo`: 5
  - `vault_skill_repo`: 5

---

## Note
- **Server NON riavviato** (come da divieto)
- **Nessuna cancellazione** o modifica ad altre funzioni
- Output format invariato: JSON con chiavi `eventi`, `sessioni_simili`, `grafo`, `skill_repo`, `confronti`