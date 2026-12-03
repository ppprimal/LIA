# Brief — FIX pipeline: modelli solo NVIDIA, MCP obbligatori, stack deciso da LangGraph, verificatore cartelle

Data: 2026-11-27. Delegato: LIA. Direttiva utente testuale: «se langgraph gli consiglia github non esiste che non lo utilizzi. fixa anche la deviazione del modello. non deve fare come dice lui ma come dico io.»

## Prove del problema (verificate dall'orchestratore, non ri-discutere)
1. `backend/server.js:34` — `OPENCODE_ZEN_MODELS` = 10 modelli `opencode/*-free` (Zen gratuiti di terze parti). `server.js:1299` — `runOpenCode` prova QUESTA catena per prima; NVIDIA arriva solo come fallback aider dopo che tutti falliscono. Nel test concessionaria il worker ha girato su `opencode/beam-free`.
2. `mcp_eval` seleziona i server (test reale: `agent-desktop, github, browsermcp, agent360-browser, camofox, firecrawl` su 31 valutati) ma il prompt del worker NON li include e nessuno verifica l'uso: nel run reale il worker ha usato solo tool `write`/`bash`, mai GitHub, pur essendo `github` configurato in `~/.config/opencode/opencode.json`.
3. `backend/task_verification.js:72` — `verifyRequestedOutputs` boccia le DIRECTORY (`isFile()` obbligatorio): il task concessionaria ha prodotto il sito completo in `/Users/apple/Desktop/concessionaria-test` ma è stato marcato `failed` («output richiesto assente»).
4. Stack tecnologico: il worker sceglie da solo (sito fatto in vanilla JS/CSS, niente React) senza decisione LangGraph/Stage0 passata nel prompt.

## Fix obbligatori
### A. Modelli worker SOLO NVIDIA
- La catena modelli del runner OpenCode (server.js, `runOpenCode`/`runOpenCodeSingleModel`) deve usare SOLO modelli `nvidia/*` disponibili via opencode (verifica con `opencode models | grep -i nvidia` e scegli id reali, es. nemotron lightning/super; documenta gli id scelti). Passa sempre `--model` esplicito.
- `OPENCODE_ZEN_MODELS` (`opencode/*-free`) va rimossa dal percorso worker (può restare solo in `amministratore/probe_zen.py`, uso amministrativo). Allinea anche `backend/harness/registry.json` (hermes/deepseek puntano a `*-free`): modelli NVIDIA o harness disabilitato con motivo.
- Gli eventi di stato devono mostrare il modello NVIDIA effettivamente usato; a fine task il sommario dichiara il modello.

### B. MCP consigliati = uso obbligatorio verificato
- Quando LangGraph/`mcp_eval` seleziona server MCP per un task, l'elenco va inserito nel prompt del worker come OBBLIGO: «Devi usare questi strumenti MCP: <elenco con scopo>. Nel sommario finale dichiara per ciascuno: usato (quale tool, per cosa) oppure non usato (motivo concreto).»
- Verifica lato server a fine run: dagli eventi/tool-call del worker rileva quali server MCP selezionati risultano effettivamente usati. Se un server selezionato non è stato usato E non c'è motivo dichiarato nel sommario, il task NON è `completed`: stato `failed` o `completed_con_avvertenze` con messaggio «MCP consigliati non utilizzati: <elenco>» (scegli la forma coerente con `deriveTaskStatus` esistente e documentala).
- Code Mode: `POST /api/mcp/code-mode` esiste ma nessun runner lo chiama. Valuta e, se sensato, istruisce il worker a comporre più chiamate MCP via Code Mode (uno script, solo il risultato in contesto) per i server selezionati; in ogni caso documenta nel report perché è/ non è stato integrato.

### C. Stack deciso a monte
- La decisione LangGraph/Stage0 deve includere, per task di costruzione (siti/app/frontend), la tecnologia consigliata (es. vanilla vs React/Vite) con motivo breve, basata su Stage0/Chroma/Graphify.
- La tecnologia scelta va nel prompt worker come vincolo: seguirla oppure dichiarare nel sommario perché un'altra è migliore. Per siti multi-pagina con componenti riutilizzabili il default consigliato è React (scaffold reale con package.json), salvo motivo contrario.

### D. Verificatore output: accettare le directory
- `verifyRequestedOutputs`: un path richiesto è soddisfatto se (file esistente non vuoto) OPPURE (directory esistente con almeno 1 file dentro). Aggiorna `test/task-verification.test.js` con casi: file ok, directory con file ok, directory vuota ko, path assente ko.

## Vincoli
- MAI riavviare/killare il server porta 5000 (riavvio solo orchestratore via LaunchAgent). Backup prima di modificare (`*.bak_orchestratore_<data>` o cartella backup datata).
- Niente modelli a pagamento; niente segreti in chiaro; italiano nei report.
- Test esistenti devono restare verdi: almeno `node --test test/task-verification.test.js test/langgraph-mcp.test.js test/harness-runner.test.js` + test nuovi per A/B/D.

## Report
`/Users/apple/Desktop/LIA/.handoffs/FIX-PIPELINE-MCP-MODELLI-report.md`: per ogni fix (A/B/C/D) cosa è cambiato (file:linea), id modelli NVIDIA scelti con prova `opencode models`, esito test con conteggi, decisioni Code Mode. Italiano, prove reali, niente emoji.
