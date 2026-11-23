# Brief: DeepSeek harness, VS Code harness, router Nemotron, compattazione 200K

## Richieste utente (vincolanti)
1. DeepSeek: oggi in LIA e solo API NVIDIA senza tool. Se esiste un harness DeepSeek su GitHub installabile e headless, installarlo e configurarlo come harness LIA vero (con tool).
2. VS Code: installato (app 1.136.1). Nota: `code` su PATH punta a Cursor; il binario vero e `/Applications/Visual Studio Code.app/Contents/Resources/app/bin/code`. Valutare harness VS Code per task precise (Continue CLI / code chat / estensioni gia presenti: Continue, Claude Code, Aider).
3. Scelta harness: NON regex/python. Deve decidere un modello Nemotron via API NVIDIA con memoria separata (router stateless: vede solo task + capacita harness + sintesi sessione; l'esecutore nel harness scelto ha la memoria di sessione). Guardie di capacita restano solo come vincolo di sicurezza (chi non ha shell/tool non riceve task shell/file), fail-closed: output router invalido o API giu -> default sicuro OpenCode, mai indebolire i permessi per far passare il routing.
4. Compattazione: soglia 200K token stimati. Oltre soglia LIA deve compattare da sola (sintesi Nemotron dei turni vecchi + ultimi turni intatti) e deve esistere una barra contesto in UI aggiornata in tempo reale via eventi (token usati / 200K / % / compattazione avvenuta).

## Stato verificato (orchestratore, comandi reali)
- Server LIA attivo su 127.0.0.1:5000, GET /api/harnesses: opencode, aider, hermes, deepseek (API).
- backend/server.js 409 righe: decideHarness() a regex + guardia capacita gh/git/path -> OpenCode. NEMOTRON_MODEL=nvidia/nemotron-3.5-lightning-30b-a3b, DEEPSEEK_MODEL=deepseek-ai/deepseek-v4.1-flash, OPENCODE_MODEL=opencode/hy4-flash-free, timeout runner 600s.
- Runner: OpenCode --auto, Aider --yes-always, Hermes -z (bypass approvazioni di design), DeepSeek solo nvidiaStream senza tool.
- Frontend single-file frontend/index.html 779 righe, metro a destra, eventi via polling /api/events.

## Sicurezza (fail-closed, non indebolire)
- Ogni harness: verificare meccanismo permessi e comportamento su input non valido; output del modello = input non fidato (mai in shell/eval senza validazione; router: JSON validato contro allowlist harness).
- CORS solo localhost e bind 127.0.0.1 gia presenti: non allargare. Nessun segreto in output/log.
- Install da GitHub: solo repo verificati (esistenza/stelle/comando install ufficiale); niente script di install non ispezionati eseguiti alla cieca.

## Verifica obbligatoria (mai fidarsi del report worker)
- curl /api/harnesses mostra i nuovi harness; task live per ciascuno con marker e file su disco nella workspace sessione.
- Router: task shell -> mai harness senza tool; task spiegazione -> scelta motivata dal modello (evento harness con reason del router); follow-up con eredita contesto.
- Compattazione: sessione sintetica oltre soglia -> evento context con compacted=true e risposte successive coerenti; barra visibile in UI (screenshot/DOM check).
- Permessi: per ogni harness, un task lecito fuori workspace consentito solo dove previsto e un deny esplicito rispettato dove il harness lo supporta.

## Fatti verificati dall'orchestratore (non ridiscutere)
- Report LIA su disco: ~/.lia/workspaces/ricerca_harness_ds_vscode/report-harness.md (84 righe), verificato con wc/grep.
- dsh ufficiale deepseek-ai/deepseek-harness installato: ~/.nvm/versions/node/v24.22.3/bin/dsh (v0.2.2-rc.1, Node >=24.9 via nvm; default sistema resta 22).
- Profilo headless in ~/.dsh/profiles/headless/cordis.patch.yml: provider custom nvidia (baseURL integrate.api.nvidia.com/v1, apiKeyEnv NVIDIA_API_KEY), default nvidia/nemotron-3.5-super-vl-120b-a12b. Modelli deepseek-* su NVIDIA ritirati (410 EOL 2026-11-16, /v1/models non li elenca). Mai scrivere chiavi in file versionati.
- dsh headless provato in /tmp/dsh-probe: creato prova-dsh.txt con MARKER-DSH-1. Policy default: sandbox workspace-write su cwd, approval ask (fail-closed). NON usare --approval-policy never ne DSH_PERMISSION_MODE=danger-full-access. Output plain contiene blocchi "dsh: reasoning:" da scartare.
- Continue CLI cn v1.5.47 installato (prefix Node 24). Provato in /tmp/cn-probe: crea file con tool. Root cause 401: cn NON usa OPENAI_API_KEY da env se apiKey vuota/assente; serve apiKey letterale in config. Template: ~/.lia/continue-config.yaml (apiKey: ""). Il runner genera config effimera 0600 nella workdir con chiave iniettata e la cancella a fine run, senza stamparla.
- VS Code vero: /Applications/Visual Studio Code.app/Contents/Resources/app/bin/code (v1.136.1); `code` su PATH e Cursor, non usarlo. VS Code CLI apre GUI, non headless: harness vscode = cn headless + apertura workspace in VS Code vero.
- Disco quasi pieno: liberate solo cache rigenerabili updater. Non cancellare altro.

## Implementazione richiesta (worker: test prima, poi codice)
Backend backend/server.js:
1. Esporta per test senza avviare: if (require.main === module) app.listen(...); module.exports = { estimateTokens, validateRouterChoice, shouldCompact, CONTEXT_LIMIT }.
2. Costanti: CONTEXT_LIMIT=200000, COMPACT_KEEP=6, prefix Node24 ~/.nvm/versions/node/v24.22.3/bin per DSH_BIN/CN_BIN con fallback PATH, VSCODE_BIN percorso vero sopra.
3. estimateTokens(t)=ceil(len/3.5); shouldCompact(tokens)=tokens>CONTEXT_LIMIT; contextTokens(conv)=token(summary)+somma token(messages).
4. validateRouterChoice(rawText, task): estrae JSON {harness, reason}; harness in [opencode, aider, hermes, deepseek, vscode]; se task richiede shell/git/gh/path/Desktop o file (regex capacita esistente) harness non puo essere aider; invalido -> null, mai eccezioni.
5. decideHarnessAI(task, conv): prompt router italiano per Nemotron (NEMOTRON_MODEL) via nvidiaComplete() non-streaming (timeout 15s, max 300 token, temperature 0). Vede SOLO task, tabella capacita 5 harness, harness precedente, n. turni, estratto sintesi max 800 char. Mai tutta la history (memoria separata). Output validato; errore/invalid -> fallback sicuro (shell/path->opencode, codice->aider, resto opencode) con router:'fallback'. Ritorna {harness, previousHarness, changed, inherited, historyCount, reason, router}. POST /api/task async: attende decisione prima di res.json (stessi campi + router). La regex decideHarness non decide piu.
6. maybeCompact(conv, emit): se contextTokens>CONTEXT_LIMIT e messages.length>8: riassumi turni vecchi tranne ultimi 6 con Nemotron (nvidiaComplete, 1500 token, italiano; preserva task originale, decisioni, nomi file, marker, problemi aperti; taglia tentativi falliti e verbosi), accoda a conv.summary, tieni ultimi 6, conv.compactions++, emit('context', {...compacted:true, token prima/dopo}). Su errore sintesi: ometti comunque con nota '[sintesi non disponibile]', degraded:true. buildContextPrefix(conv)=sintesi+ultimi scambi; usala in Hermes (sostituisce hist), prompt dsh e cn, OpenCode solo entrando da altro harness o senza ocSession. Evento 'context' a inizio e fine task: {tokens, limit, pct, compacted, compactions}.
7. runDeepseek diventa dsh reale: spawn DSH_BIN ['--profile','headless','--json', prompt] (+ '--session-id' conv.dshSession se presente), cwd workdir, env PATH Node24 + NVIDIA_API_KEY. Prima sonda `dsh --profile headless --json "Rispondi solo OK"` in /tmp/dsh-probe e adatta il parser agli eventi reali; fallback plain scartando 'dsh: reasoning:'. Salva id sessione in conv.dshSession. Nessun flag che allarga permessi. Se dsh manca: errore 'deepseek harness (dsh) non installato'.
8. runVscode: config effimera .lia-cn-config.yaml (0600) dal template ~/.lia/continue-config.yaml con chiave iniettata; spawn CN_BIN ['-p', promptConPrefisso, '--config', cfg, '--allow','Read','--allow','Write','--allow','Edit'] (+ '--allow','Bash' solo se task richiede shell), cwd workdir, PATH Node24; apre VS Code vero sulla workdir (--reuse-window, detached, errori ignorati) + status; cancella config in finally. RUNNERS += vscode. AVAILABLE_HARNESSES: deepseek 'DeepSeek Harness (dsh) con tool, modello Nemotron via NVIDIA'; vscode {name:'VS Code', description:'Agente Continue (cn) con workspace in VS Code, per task precise'}.
9. Non toccare: CORS localhost, bind 127.0.0.1, --auto OpenCode, --yes-always Aider, -z Hermes. Nessun segreto in log. Nessuna nuova dipendenza.
Frontend frontend/index.html:
10. HARNESSES += vscode; fermata metro vscode (colore piatto #0098ff, no gradienti/glow/emoji). Barra contesto sotto le stats metro: label 'Contesto sessione', role=progressbar aria-*, testo 'X / 200K token stimati - Y%', nota 'compattazione automatica' se compacted; evento 'context' aggiorna larghezza/testo (giallo piatto >75%, rosso piatto >90%). Stile coerente, tastiera ok.
Test (niente framework nuovi):
11. test/lia-core.test.js con node:test: estimateTokens monotona/ceil; validateRouterChoice (valido ok; harness ignoto null; shell->aider null; non-JSON null); shouldCompact (200000 false, 200001 true). package.json: "test": "node --test test/". Sequenza: scrivi test, eseguilo sul codice attuale registrando il fallimento, implementa, riesegui fino a verde. Nel riepilogo finale riporta: esiti test prima/dopo, file toccati, forma eventi --json dsh osservata.
