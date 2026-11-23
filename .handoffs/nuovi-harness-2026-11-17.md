# Brief: nuovi harness su LIA (claude, codex, copilot, qwen)

## Contesto
LIA: backend Node/Express `backend/server.js` (894 righe), frontend vanilla.
Harness esistenti (7): opencode, aider, hermes, deepseek(dsh), vscode, cursor, antigravity.
Pattern da copiare: `runCursor` (server.js:704) — binario con path assoluto/env override,
`buildContextPrefix(conv)`, `spawnStream(bin, args, {cwd: conv.workdir}, onChunk->emit token)`,
errore esplicito se output vuoto o login richiesto.

## Task
Aggiungere 4 harness: `claude`, `codex`, `copilot`, `qwen`.

Binari (verificare con --help prima di scrivere gli args, NON inventare flag):
- claude: `~/.npm-global/bin/claude` (v2.1.216, NON in PATH) — headless atteso `claude -p "<prompt>"`
- codex: `~/.npm-global/bin/codex` — headless atteso `codex exec "<prompt>"`
- copilot: `~/.npm-global/bin/copilot` (1.0.113) — headless atteso `copilot -p "<prompt>"`
- qwen: `~/.npm-global/bin/qwen` — headless atteso `qwen -p "<prompt>"`

Punti da toccare in `backend/server.js`:
1. `AVAILABLE_HARNESSES` (riga 141): 4 nuove voci id/name/description (nota login dove serve).
2. `validateRouterChoice` (riga 159): validHarnesses += claude, codex, copilot, qwen.
3. Match esplicito utente (riga ~296, pattern cursor): nomi harness -> scelta diretta.
4. Nuove funzioni runClaude/runCodex/runCopilot/runQwen stile runCursor:
   binario = env override (CLAUDE_BIN ecc.) o path ~/.npm-global/bin/<nome>;
   errore chiaro se binario assente; errore "login richiesto" se output lo indica.
5. `RUNNERS` (riga 797): registrare i 4 runner.

## Vincoli
- NON modificare runner esistenti, router Nemotron, database_skills, frontend.
- Export per test in fondo al file: aggiungere i nuovi runner/validazione se il pattern lo prevede.
- Test esistenti in `test/lia-core.test.js`: aggiungere casi validateRouterChoice per i 4 id
  (accettati) seguendo lo stile dei casi cursor/antigravity gia presenti.

## Verifica obbligatoria
- `npm test` in /Users/apple/Desktop/LIA: prima 36/36, dopo tutti verdi (36 + nuovi).
- `node -e "require('./backend/server.js')"` non deve esplodere (il listen e gated da require.main).
- Riportare: flag headless reali da --help, diff riassuntivo, esito test.
