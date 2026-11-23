# Brief: integrazione router LIA — harness + skill da database_skills, nuovi harness Cursor/Antigravity

File da modificare: `/Users/apple/Desktop/LIA/backend/server.js`, `/Users/apple/Desktop/LIA/frontend/index.html`,
`/Users/apple/Desktop/LIA/test/lia-core.test.js`. NON toccare altro. NON cambiare comportamento esistente
(router Nemotron, compattazione 200K, runner esistenti) se non dove indicato.

## Contesto esistente (verificato in server.js)
- `decideHarnessAI(task, conv)`: Nemotron via NVIDIA (`nvidiaComplete`, ROUTER_MODEL) sceglie l'harness,
  risposta JSON validata da `validateRouterChoice(raw, task)` che accetta solo
  ['opencode','aider','hermes','deepseek','vscode']. Scelta esplicita utente rispettata.
- `POST /api/task` chiama decideHarnessAI, broadcasta 'harness', poi esegue RUNNERS[harness] con queue per sessione.
- database_skills (creato da LIA, vedi database-skills.md): Chroma in `database_skills/chroma/`,
  collection `skills`, embedding EmbeddingGemma via Ollama. Query:
  `/Users/apple/Desktop/LIA/.venv/bin/python /Users/apple/Desktop/LIA/database_skills/query_skills.py "<task>" 12`
  stampa JSON [{"name","harness","path","description","distance"}]. Ogni documento ha il file SKILL.md in `path`.

## Modifiche backend (server.js)
1. Costanti: `SKILLS_QUERY` (path query_skills.py), `SKILLS_PY` (.venv/bin/python), `SKILLS_TOPK = 12`,
   timeout query 30s, `SKILL_BODY_MAX = 1200` caratteri per skill caricata, max 3 skill caricate.
2. `AVAILABLE_HARNESSES`: aggiungi
   - { id: 'cursor', name: 'Cursor', description: 'Cursor Agent CLI (cursor-agent), richiede login Cursor' }
   - { id: 'antigravity', name: 'Antigravity', description: 'Agente Continue (cn) con workspace in Antigravity IDE, per task precise' }
3. `searchSkills(task)`: spawnSync di query_skills.py con timeout; parse JSON; su QUALSIASI errore
   (DB assente, venv assente, timeout) ritorna [] senza mai lanciare. Funzione pura di recupero: NON decide nulla.
4. Estendi `validateRouterChoice(raw, task, candidates)`:
   - harness validi ora: opencode, aider, hermes, deepseek, vscode, cursor, antigravity.
   - parse anche `skills`: array di nomi; tieni SOLO nomi presenti in `candidates` (match per `name`),
     max 3, senza duplicati. Se candidates vuoto/undefined -> skills: [].
   - ritorna { harness, reason, skills } (array di oggetti candidato completi risolti da candidates, non solo nomi).
   - Mantieni la guardia esistente: task shell/gh verso aider -> null.
5. `decideHarnessAI(task, conv)`:
   - Prima della chiamata Nemotron: `const candidates = searchSkills(task)`.
   - Nel prompt aggiungi la lista candidati (name + harness di origine + description breve) e istruisci:
     rispondi SOLO JSON {"harness": "...", "skills": ["nome", ...], "reason": "..."} scegliendo 0-3 skill
     SOLO tra i candidati elencati, solo se davvero utili al task; harness cursor solo se task lo nomina o
     chiede esplicitamente Cursor; antigravity per task precise su file come vscode.
   - Scelta esplicita utente (regex esistente): estendi con cursor/antigravity; in quel caso skills = primi
     candidati? No: skills = [] e router 'user-explicit' (l'utente ha gia scelto; niente skill imposte).
     Eccezione: se l'utente nomina anche una skill per nome nel task e combacia con un candidato, includila.
     Semplifica: per user-explicit restituisci skills calcolate solo per match esatto del nome nel task.
   - Ritorna anche `skills` (array candidati) e `skillCandidates: candidates.length`.
   - Fallback esistente: skills = [] (mai bloccare il task se DB/router giu).
6. Caricamento skill per l'esecutore:
   - `loadSkillBodies(skills)`: per ogni skill scelta, leggi il file `path` (max SKILL_BODY_MAX char,
     taglia con marcatore), ritorna testo "SKILL CARICATA <name> (da <harness>):\n<body>".
     Errori di lettura -> salta quella skill.
   - In `/api/task`: dopo la decisione, `conv.pendingSkills = d.skills || []` prima di accodare;
     nel runner wrapper (dentro la queue, prima di RUNNERS[...]) costruisci
     `taskWithSkills = skillText ? skillText + '\n\nTASK:\n' + task : task` e passa taskWithSkills
     SOLO al runner (il messaggio utente salvato in conv.messages resta il task originale).
     Attenzione: i runner gia antepongono buildContextPrefix; va bene cosi.
   - Broadcast 'harness' esteso con `skills: [nomi...]`, e nuovo evento 'skills'
     { taskId, skills: [{name, harness}], candidates: n } emesso sempre (anche vuoto).
   - La risposta JSON di /api/task include `skills: [nomi]` e `skillCandidates`.
7. Runner Cursor `runCursor(task, conv, sid, taskId, emit)`:
   - Binario: `cursor-agent` in ~/.local/bin (risolvi path assoluto come DSH_BIN: CURSOR_AGENT_BIN env o ~/.local/bin/cursor-agent).
   - Args: ['-p', promptConContesto, '--force', '--output-format', 'text'] con cwd conv.workdir.
     Streaming onChunk -> token. Output vuoto -> errore chiaro.
   - Se il processo esce con output che contiene 'Authentication required'/'not logged in' -> lancia
     Error('cursor: login richiesto (cursor-agent login)'): il fallback OpenCode esistente lo intercettera.
8. Runner Antigravity `runAntigravity(...)`: come runVscode ma apre la workspace in Antigravity IDE:
   binario '/Applications/Antigravity IDE.app/Contents/Resources/app/bin/antigravity-ide' con
   ['--reuse-window', conv.workdir] detached, poi stesso cn di runVscode.
   Estrai la parte cn comune in helper `runCn(task, conv, sid, taskId, emit, label)` riusato da
   runVscode e runAntigravity, senza cambiare il comportamento di runVscode.
9. RUNNERS: aggiungi cursor e antigravity.
10. module.exports: aggiungi searchSkills? No (sync/fs): esporta `validateRouterChoice` (gia),
    `selectSkills` se la crei, e `SKILL_BODY_MAX`. Esporta una funzione pura
    `resolveSkills(names, candidates)` usata da validateRouterChoice, per i test.

## Frontend (index.html)
- Nella Pipeline Ambienti aggiungi le fermate Cursor e Antigravity con stesso pattern visivo
  delle esistenti (niente emoji). Aggiungi descrizioni brevi coerenti.
- Quando arriva l'evento 'harness' con `skills` (o evento 'skills'), mostra nella bolla del task
  le skill caricate: riga piccola "Skill: nome1, nome2" se non vuota; se vuota non mostrare nulla.
  Non rompere streaming/busy/scroll esistenti.

## Test (test/lia-core.test.js) — aggiungi, non rimuovere i 12 esistenti
- validateRouterChoice accetta harness cursor e antigravity.
- validateRouterChoice filtra skills non in candidates e limita a 3, risolve oggetti completi.
- validateRouterChoice senza JSON valido -> null (invariato).
- resolveSkills: nomi sconosciuti scartati, duplicati rimossi.

## Verifica attesa dopo le modifiche
- `cd /Users/apple/Desktop/LIA && npm test` tutto PASS.
- Nessun segreto stampato. Stile coerente col file (niente framework nuovi).
