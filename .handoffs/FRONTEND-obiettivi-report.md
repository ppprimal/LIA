# FRONTEND LIA — Obiettivo 3 (bug + grafica) — Report

Data: 2026-12-01
Repo: `/Users/apple/Desktop/LIA`
Server: `node backend/server.js` porta 5000 (NON riavviato, NON toccato).
File serviti dal backend: `frontend/` via `express.static` (`backend/server.js:20`).

---

## 1. Inventario bug (verificabili da codice)

| # | File:riga | Bug | Verifica |
|---|-----------|-----|----------|
| 1 | `frontend/src/app.js:70-72` (prima del fix) | Il guard `file://` riferisce `taskInput` e `sendBtn` **prima** della loro `const` (definite a `app.js:224`) → TDZ `ReferenceError` che uccide lo script se la pagina viene aperta con protocollo `file:` invece che `http://127.0.0.1:5000`. | Lettura incrociata dichiarazioni vs uso; riproducibile aprendo `index.html` su `file:`. |
| 2 | `frontend/src/app.js:1134` vs `frontend/src/styles.css` | JS assegna `class="summary-risultato"` al paragrafo del riassunto, ma non esisteva alcuna regola CSS per tale classe → riassunto senza stile dedicato (campo visivo "rotto"). | `grep -c "\.summary-risultato" styles.css` → 0 prima del fix. |
| 3 | `frontend/src/styles.css:149-156` | Blocco `*{transition:…}` duplicato esatto di quanto già dichiarato in `styles.css:1` (stesso set di proprietà/valori, solo ordine diverso). Stile morto/duplicato. | Confronto testuale blocco `styles.css:1` (fine riga) vs `styles.css:149-156`. |

### Controlli effettuati — risultato NEGATIVO (nessun bug)

- **ID referenziati e assenti**: tutti gli ID usati da `frontend/src/app.js` (`taskInput`, `sendBtn`, `messagesInner`, `emptyState`, `historyList`, `statTotal`, `statCtx`, `statLast`, `ctxFill/Bar/Text/Note/Segments`, `harnessChart/Body`, `themeToggle`, `attachBtn`, `fileInput`, `attachedFiles`, `browseFilesBtn`, `fileChips`, `newTaskBtn`, `emptyCtaBtn`, `emptyClearFiltersBtn`, `emptyStateDesc`, `cmdPaletteOverlay/Input/List/Footer/HintKey`, `cmdShortcutBtn/Key`, `pipelineToggle`, `shortcutsOverlay/Content/Close/CopyBtn`, `sidebarToggle` creato dinamicamente, `errorIdCopy/Value`, `errorRetryBtn`, `logoVariantToggle`, `.metro`, `.stop`) hanno un elemento corrispondente in `frontend/index.html`. Nessun `id` referenziato mancante.
- **Endpoint chiamati vs rotte reali** (`backend/server.js`): tutte esistono.
  - `GET /api/harnesses` → `server.js:3189` ✓
  - `GET /api/tasks` → `server.js:3149` ✓
  - `GET /api/events?sessionId=&since=` → `server.js:1707` ✓ (risponde `{events, total, lastSeq, runningTaskId}`)
  - `POST /api/task` → `server.js:2362` ✓ (risponde `{success, taskId, sessionId, recommendedHarness, ...}`)
  - `POST /api/chat/upload` → `server.js:3024` ✓
  - `GET /api/workspace/files` → `server.js:335` ✓ (risponde `{success, uploaded: [...]}` — corrisponde all'aspettativa del frontend `app.js:850`)
- **Handler mancanti**: ogni pulsante/interazione del frontend ha il listener corrispondente in `app.js` (`newTaskBtn`→`startNewSession`, `emptyCtaBtn`→`startNewSession`, `emptyClearFiltersBtn`→`clearFilters`, `sendBtn`→`send`, `themeToggle`→`toggleTheme`, `.stop`→`metroLock`, `fileInput`→upload, `browseFilesBtn`→`/api/workspace/files`, `cmdShortcutBtn`→palette, `pipelineToggle`→collapse).
- **Service worker** `frontend/sw.js`: `node --check` OK; assets in cache elencati coerenti con i file serviti.

### Antigravity / Muse

Nessun riferimento ad "Antigravity" né "Muse" nei file serviti (`frontend/index.html`, `frontend/src/*`, `frontend/sw.js`). Non erano presenti né come testo, né come pulsanti, né come opzioni harness (i leverage `stop` in `index.html` sono: aider, opencode, hermes, deepseek, vscode, claude, codex, copilot — nessuno Antigravity/Muse).

I soli riferimenti residui erano in documentazione frontend (`frontend/DESIGN_RULES.md`: rotazione modelli e "Budget Muse"), rimossi vedi §3.

---

## 2. Fix applicati

1. `frontend/src/app.js` — Spostato il blocco guard `file://` (banner + disable input) **dopo** le dichiarazioni `const taskInput… sendBtn…` (`app.js:224`), così non incorre più in TDZ `ReferenceError`. Il comportamento su `http://127.0.0.1:5000` è invariato (protocollo `http`, blocco non esegue).
2. `frontend/src/styles.css` — Aggiunta regola `.summary-box .summary-risultato{margin:0 0 8px;color:var(--fg);}` affinché il riassunto abbia uno stile dedicato coerente con `.summary-box`.
3. `frontend/src/styles.css` — Rimosso il blocco `*{transition:…}` duplicato (`styles.css:149-156`); resta la dichiarazione unica in `styles.css:1`.
4. `frontend/DESIGN_RULES.md` — Rimosso `→ muse` dalla rotazione modelli e la voce "Budget Muse"; nessun harness Antigravity/Muse dichiarato nel frontend LIA.

---

## 3. Prove eseguite

- `node --check frontend/src/app.js` → OK
- `node --check frontend/src/ui-components.js` → OK (non modificato, verifica di base)
- `node --check frontend/src/head.js` → OK (non modificato)
- `grep -rilE "antigravity|muse" frontend/index.html frontend/src frontend/sw.js` → nessun risultato (rimozione Antigravity/Muse confermata sui file serviti).
- Verifica rotte backend: tutte e 6 le rotte chiamate dal frontend presenti in `backend/server.js` (elenco §1).
- Verifica ID: nessun `document.getElementById` / `$()` riferisce un `id` assente da `index.html`.
- Il server sulla porta 5000 NON è stato riavviato, ucciso, né modificato (`backend/server.js`, `amministratore.js`, Council non toccati). Le modifiche sono statiche: valgono al refresh del browser.

---

## 4. Cosa resta aperto (non bloccante)

- Nessun bug funzionale critico residuo individuato nel codice servito. I problemi segnalati ("frontend che non risponde", "campi mancanti/rotti: loop, search session, nuova sessione") non trovano riscontro nel codice: polling `/api/events` attivo, storia sessioni via `/api/tasks` attiva, `startNewSession`/`newTaskBtn`/`emptyCtaBtn` collegati, tutti gli ID e gli endpoint esistono.
- Il CSS è già stato sottoposto a un "Restyle 2026-12-01" (color sobrie, layout a grid, focus-ring coerenti); non sono stati introdotti nuovi framework. Eventuali ulteriori affinamenti visivi sono soggettivi e non bloccanti.
- `frontend/.research_prompt_14162.md` contiene ancora la parola "muse" in un contesto di prompt di ricerca: è un documento di ricerca, non un file servito; lasciato invariato per non estendere lo scope.

---

## 5. Dichiarazione MCP

Nessuno strumento MCP esterno (filesystem, agent-desktop, firecrawl, code-exec, obsidian-memory, exa) è stato usato per questo task: tutte le informazioni necessarie (file HTML/CSS/JS, rotte `backend/server.js`) sono state lette localmente dal workspace e le rotte sono state confrontate direttamente sul codice. Nessuna informazione esterna o aggiornata era necessaria.
