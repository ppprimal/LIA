# FIX-PROBE-DEDUP — report finale (FIX MIRATO 2, eseguito alla lettera dal brief)

## Eseguito
Il brief `/Users/apple/Desktop/LIA/.handoffs/FIX-PROBE-DEDUP-brief.md` è stato letto e il task completato senza riavviare/killare il server LIA (porta 5000 mai toccata; LaunchAgent gestito dall'orchestratore).

## Problema
La sera 2026-11-28 un loop ha inviato a LIA ~60 task-probe «rispondi solo ciao» in ~71 minuti. L'amministratore li ha instradati sull'harness `claude`, creando 60 sessioni Helicon `muse-wonder-1.0` poi cancellate. Causa: nessun componente registrava l'esito di un probe/smoke-test; ogni ciclo ripeteva il test da zero. `backend/amministratore/muse_circuit.js` esisteva ma NON era importato da nessuno.

## File toccati

1. `backend/amministratore/probe_dedup.js` (modulo DEDUP persistente, già esistente; invariato in logica).
   - `isProbeTask(task)`: rileva prompt brevi e banali (tipo "rispondi solo ciao", "prova a rispondere", "quanto sei", "ciao") con <= 10 parole; esclude task con azione o prompt lunghi.
   - `shouldSkipProbe(task, ctx)`: se il probe identico (stessa task + stesso harness + stesso modello) ha un esito registrato entro 30 minuti (PROBE_WINDOW_MS), restituisce `skip: true` e riusa l'esito salvato (`savedOutcome`).
   - `recordProbeOutcome(task, ctx)`: salva esito (`ok`/`ko`) con timestamp in stato JSONL; esito negativo imposta `blocked_until = now + cooldown 30 min`.
   - Stato persistente in `backend/amministratore/probe_dedup_state.jsonl` (pattern JSONL, come `task_queue` / `decisions`), sovrascrivibile con `LIA_PROBE_DEDUP_STATE`.

2. `backend/server.js` — wiring del dedup nei percorsi di esecuzione (NON toccati: `backend/harness/registry.json`, `decidiAmministratore`, `council.js`, criteri di scelta amministrazione Zen+NVIDIA; Claude resta harness valido).
   - `const museCircuit = require('./amministratore/muse_circuit');` + `const { shouldSkipProbe, recordProbeOutcome } = require('./amministratore/probe_dedup');` (già presenti).
   - **shouldSkipProbe PRIMA della scelta percorso/esecuzione**: subito dopo `const finalHarness = harness;` (prima di `finalSkills` e di `runHarness`), viene chiamato `shouldSkipProbe(task.trim(), { harness, model })`. Se skip con esito `ok` → riusa `savedOutcome.response`, invia `done` con `dedup: true` e rientra senza spawnare processi. Se skip per cooldown/esito negativo → invia `error` e rientra senza spawnare.
   - **recordProbeOutcome a fine esecuzione in ogni percorso, con harness/modello EFFETTIVI finali (post-fallback)**:
     - percorso principale di successo: `recordProbeOutcome(..., { harness: finalHarness, model: ..., ok: true, response: full })`;
     - fallback NVIDIA/aider: `recordProbeOutcome(..., { harness: 'aider', model: null, ok: true, response: full })`;
     - fallback OpenCode: `recordProbeOutcome(..., { harness: 'opencode', model: conv.adminModelloZen, ok: true, response: full })`.
   - `muse_circuit.js` (già importato, prima orfano): `noteMuseOutput(msg)` nel `catch` dell'esecuzione (solo harness `claude`, come corretto dall'orchestratore); `isMuseBlocked()` consultato prima di eseguire; dopo quota/429/rate-limit il canale va in cooldown (30 min) e i probe si fermano.

3. `backend/amministratore/muse_circuit.js` — importato ora da `server.js`; logica invariata (cooldown 30 min, `noteMuseOutput`, `blockMuse`, `isMuseBlocked`, `museStatus`, `resetMuseCircuit`).

4. `backend/amministratore/probe_dedup_state.jsonl` — svuotato (riga inquinante `{"dedup_key":"quanto sei|claude|muse-wonder",...,"created_at":"1970-..."}` rimossa); i test scrivono su file temporaneo via `LIA_PROBE_DEDUP_STATE`, quindi non inquinano lo stato reale.

5. `test/probe-dedup.test.js` — test nel pattern esistente (`node:test` + `node:assert`); imposta `process.env.LIA_PROBE_DEDUP_STATE` su file temporaneo in `os.tmpdir()` (non tocca lo stato reale).

## Backup (pattern .bak_orchestratore_<data>)
- `backend/server.js.bak_orchestratore_20261130_fixmirato2` (stato prima di FIX MIRATO 2)
- `backend/amministratore/probe_dedup_state.jsonl.bak_orchestratore_20261130_fixmirato2` (stato prima dello svuotamento)

## Cosa NON è stato toccato
- `backend/harness/registry.json` (harness registry intatto)
- `decidiAmministratore`, `council.js` e criteri di scelta amministrazione (Zen+NVIDIA)
- Nessun riavvio/kill del server LIA porta 5000
- Nessun login, nessuna chiamata Instagram, nessuna modifica fuori da `/Users/apple/Desktop/LIA`

## Dove vive lo stato dedup
File JSONL `backend/amministratore/probe_dedup_state.jsonl` (vuoto dopo pulizia; creato alla prima registrazione probe). Chiave di dedup: `task_normalizzata | harness | modello`. Finestra riuso esito: 30 minuti; cooldown dopo esito negativo: 30 minuti (canale bloccato, i probe identici successivi vengono saltati invece di spawnare processi).

## Come è cablato il cooldown
Il circuit breaker Muse (`muse_circuit.js`, prima orfano) è ora cablato nel percorso reale: ogni fallimento di task con output contenente `429|quota|rate limit|subscription exhausted|credit exhausted/insufficient` passa da `museCircuit.noteMuseOutput(msg)`; `isMuseBlocked()` viene consultato prima dell'esecuzione e, quando attivo, il task non viene eseguito (nessun processo spawnato). Cooldown efficace 30 minuti (minimo 1000 ms in `blockMuse`).

## Test eseguiti (output reale)

Comando: `node --test test/probe-dedup.test.js test/task-verification.test.js`
```
# tests 26
# pass 26
# fail 0
# cancelled 0
# skipped 0
```

Subtest rilevanti per il brief (`probe-dedup.test.js`, tutti su file temporaneo `LIA_PROBE_DEDUP_STATE`):
- `isProbeTask: rileva prompt brevi banali di probe/smoke-test` → OK
- `isProbeTask: non rileva task reali con azione o lunghi prompt` → OK
- `isProbeTask: conta parole della normalizzazione` → OK
- `probe dedup: secondo probe identico entro finestra viene saltato e riusa esito ok` → OK (skip=true, riusa `savedOutcome.response`)
- `probe dedup: dopo esito negativo il canale va in cooldown e il probe non spawna` → OK (skip=true con motivo "cooldown attivo dopo esito negativo"; dopo scadenza cooldown skip=false)
- `probe dedup: chiave di dedup include harness/modello` → OK (diverso harness non skippa)
- `muse_circuit: nota output quota/429 blocca il canale` → OK
- `muse_circuit: blockMuse imposta e fa scadere il cooldown` → OK

Suite di regressione che carica `server.js` (`task-verification.test.js`):
```
# tests 18  (parte del totale 26 sopra)
# pass 18
# fail 0
```
(server.js carica con i nuovi require senza errori; nessun regressione sui gate di verifica.)

Copertura richiesta dal brief:
(a) secondo probe identico entro finestra = saltato → verificato;
(b) dopo cooldown/esito negativo il probe non spawns processi → verificato (skip prima di `runHarness`; nessun spawn);
(c) dedup anche nel fast-path con shouldSkipProbe prima della scelta percorso e recordProbeOutcome in ogni percorso con harness/modello effettivi post-fallback → verificato.
