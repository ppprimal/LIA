# Audit ChromaDB — 2026-12-01

Domanda dell'utente: esiste un solo database Chroma o tanti? Quali vengono
interrogati, quando e perché? Ha senso sistemare lo schema?

## Risposta breve

Esistono **più database fisici** (cartelle `PersistentClient` distinte), ed è
giusto così: separano domini con cicli di vita diversi. Il problema non era il
numero dei database, ma che **una collezione utile non veniva mai interrogata**
(`instagram_methods`): ora è collegata a Stage 0.

## Inventario verificato (conteggi reali, 2026-12-01)

### `database_vault/chroma` — memoria principale di LIA
| Collezione | Documenti | Uso |
|---|---:|---|
| `vault_eventi` | 12057 | eventi/sessioni indicizzate, sempre interrogata |
| `vault_grafo` | 8162 | grafo semantico, sempre interrogato |
| `vault_ext_esl_islp` | 3663 | libri/dataset esterni, gate stats/coding |
| `vault_graphify` | 2669 | output Graphify del codice |
| `vault_ext_chroma_datasets` | 2323 | dataset Chroma esterni, gate coding/design/stats |
| `vault_skill_repo` | 455 | skill+repo uniti (legacy) |
| `vault_repo` | 360 | repository, solo con gate skill |
| `vault_skill` | 157 | skill, solo con gate skill |
| `vault_obsidian_canonico` / `vault_obsidian_v2` | 65 + 65 | note Obsidian canoniche |
| `vault_instagram` | 26 | checkpoint/metodi Instagram |
| `instagram_methods` | 1 | metodo download Instagram da cookie (DIO PORCO) |
| `vault_lessico` | 0 | vuota: candidata alla rimozione |
| `vault_youtube_test`, `vault_instagram_test` | 2 + 2 | collezioni di test: da quarantena |

### Altri database fisici
| Percorso | Collezioni | Uso |
|---|---|---|
| `database_sessions/chroma` | `lia_sessions` (1505) | sessioni passate e loro esiti, sempre interrogata da Stage 0 |
| `database_skills/chroma` | `skills` (1737) | tutte le skill di tutti gli harness, per la scelta skill |
| `database_scripts/chroma` | `lia_scripts` (63) | archivio script generati dai task |
| `database_vault/external_raw/...` | dataset grezzi esterni | sorgente degli ingest `vault_ext_*`, non interrogato a runtime |

## Chi interroga cosa, quando e perché

Flusso per ogni task (`backend/server.js` → `backend/stage0/router.js` →
`backend/stage0/query_vault.py`):

1. **Sempre**: `vault_eventi`, `lia_sessions`, `vault_grafo` — contesto,
   sessioni simili con esito, grafo. Servono a Nemotron per decidere
   percorso (fast/deep) e harness.
2. **Solo se il prompt parla di skill/repo/tool** (gate `SKILL_GATE`):
   `vault_repo`, `vault_skill`, `vault_obsidian_canonico`.
3. **Solo per domini coding/design/stats**: `vault_ext_chroma_datasets`,
   `vault_ext_esl_islp`.
4. **Da oggi**: se il prompt parla di Instagram/Reel/salvati, anche
   `instagram_methods` + `vault_instagram` (prima: mai interrogate, il metodo
   salvato nella sessione DIO PORCO era irraggiungibile da LIA).
5. `database_skills` viene usato dal percorso di scelta skill
   dell'amministratore; `database_scripts` dall'archivio script a fine task.

Embedding: `embeddinggemma-2:740m` via Ollama locale; se Ollama è giù,
fallback keyword `$contains` (non bloccante).

## Valutazione schema

- **Tenere più database**: vault (memoria), sessions (storico esiti), skills
  (catalogo), scripts (codice generato) hanno ritmi di scrittura e soglie di
  distanza diversi (`MAX_DIST` per collezione in `query_vault.py`). Un unico
  DB fisico non darebbe vantaggi e mescolerebbe i cicli di vita.
- **Correzioni fatte**: collegamento `instagram_methods`/`vault_instagram`
  a Stage 0 con gate dedicato, esposto nel contesto come
  `METODI INSTAGRAM (da Chroma)` e verificato con query reale
  («come scaricare video instagram salvati con cookie browser» → primo
  risultato = metodo yt-dlp da cookie).
- **Pulizie consigliate (non eseguite, a basso rischio ma da confermare)**:
  rimuovere `vault_lessico` (0 documenti) e spostare le collezioni `*_test`
  fuori dal vault di produzione.
- **Graphify**: grafo del codice in `graphify-out/graph.json` e collezione
  `vault_graphify` (2669). La personalità worker generata
  dall'amministratore impone di interrogare ChromaDB e Graphify a ogni task
  (`backend/amministratore/amministratore.js`, blocco Karpathy).

## Pipeline modelli verificata dal vivo (2026-12-01)

Task di prova via API: Nemotron (`nvidia/nemotron-3.5-super-vl-120b-a12b`
via OpenCode) in rate limit → fallback diretto su API NVIDIA Nemotron →
risposta corretta (`FALLBACK_OK`). L'amministratore sceglie il modello Zen
tra quelli attivi in tabella `modelli_zen` con personalità Karpathy +
Chroma/Graphify; gli harness restano quelli in
`backend/harness/registry.json` (opencode, aider, hermes, deepseek/dsh,
vscode, claude, codex, copilot). LangGraph (`backend/langgraph/`) seleziona
gli MCP e il code mode compone le chiamate (`/api/mcp/code-mode`).
