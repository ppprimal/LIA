# Brief 3: decisore Nemotron ospitato in Aider (router primario), fallback invariati

Modifica SOLO `/Users/apple/Desktop/LIA/backend/server.js` e aggiungi test in `/Users/apple/Desktop/LIA/test/lia-core.test.js`.
Non toccare altro. Comportamento esistente da preservare: scelta esplicita utente, fallback API Nemotron,
fallback a regole, compattazione, runner, searchSkills.

## Prova di fattibilita' gia' eseguita (non ridiscutere)
`aider --chat-mode ask --message "<prompt router>" ...` in una git workspace vuota risponde in ~8s con
JSON valido nella sezione ANSWER. Il modello dentro Aider e' Nemotron via NVIDIA (openai/<ROUTER_MODEL>).

## Implementazione richiesta in server.js
1. Costanti:
   - `ROUTER_WORKDIR = path.join(os.homedir(), '.lia', 'router-workspace')`
   - `ROUTER_AIDER_TIMEOUT_MS = parseInt(process.env.ROUTER_AIDER_TIMEOUT_MS || '120000', 10)`
2. `ensureRouterWorkspace()`: mkdir recursive; se manca .git, spawnSync git init -q + config user.email lia@local + user.name LIA; flag modulo per farlo una volta sola; try/catch totale.
3. `decideViaAider(prompt)` -> Promise<string|null>:
   - ensureRouterWorkspace(); history file effimero unico in ROUTER_WORKDIR: `router-history-<Date.now()>-<random>.md`, cancellato in finally/close.
   - spawn('aider', args, { cwd: ROUTER_WORKDIR, env NO_COLOR, stdio ignore/pipe/pipe }):
     args = ['--chat-mode','ask','--message',prompt,'--yes-always','--no-auto-commits','--no-show-model-warnings','--no-check-model-accepts-settings','--no-gitignore','--model','openai/'+ROUTER_MODEL,'--openai-api-base',NVIDIA_BASE,'--openai-api-key',NVIDIA_KEY||'x','--reasoning-effort','minimal','--thinking-tokens','0','--chat-history-file',histFile]
   - Timer proprio ROUTER_AIDER_TIMEOUT_MS: kill SIGKILL e risolvi null. Errori spawn -> null. Mai lanciare.
   - A close: estrai la sezione dopo il marcatore ANSWER (regex come runAider: /►\s*\*{0,2}ANSWER\*{0,2}\s*\n?([\s\S]*?)(?:\nTokens:|$)/i), altrimenti tutto output.
     In ask mode il modello puo ragionare prima e ripetere il JSON: risolvi con l'ULTIMO match /\{[\s\S]*?\}/g del testo estratto, o null se nessuno.
4. In `decideHarnessAI`, dopo la costruzione del `prompt` esistente (che gia contiene candidati skill da database_skills):
   - Prima prova: `const rawAider = await decideViaAider(prompt); const va = rawAider ? validateRouterChoice(rawAider, task, candidates) : null;`
     Se va valido: ritorna come oggi ma con `router: 'aider-nemotron'` (e skills/skillCandidates invariati).
   - Se non valido: percorso attuale identico (nvidiaComplete -> validate -> router:'nemotron'), poi fallback regole (router:'fallback').
   - Aggiungi al prompt esistente, nelle Regole skill, la frase: "Nei skills scrivi SOLO il nome nudo della skill, senza parentesi ne harness." (Aider ask tende a eco del formato "- nome (harness)".)
5. Normalizzazione nomi skill in `validateRouterChoice` e `resolveSkills` (stessa logica, riusa resolveSkills dentro validate se possibile senza rompere i test):
   - Match tollerante: nome candidato confrontato case-insensitive, e il nome richiesto viene ripulito da eventuale suffisso tra parentesi (es. "research (agents)" -> "research") e da spazi.
   - Restano: solo candidati esistenti, max 3, niente duplicati, oggetti completi restituiti.

## Test da aggiungere (non rimuovere i 23 esistenti)
- validateRouterChoice accetta skill scritta "research (agents)" e la risolve al candidato `research`.
- validateRouterChoice match case-insensitive del nome skill.
- resolveSkills normalizza il suffisso tra parentesi.

## Verifica
- `cd /Users/apple/Desktop/LIA && npm test` tutto PASS. Riporta conteggio test.
- Nessun segreto stampato, nessuno stile/framework nuovo.
