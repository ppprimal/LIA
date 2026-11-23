# Handoff sessione "A" (LIA) — 2026-11-17

Utente: italiano, vuole prove concrete (file su disco, marker, test), delega tutto agli agenti (LIA/worker), orchestratore verifica e sintetizza breve. Niente script Python sostitutivi delle task: le task le fa LIA. Niente emoji in UI. Mai stampare segreti.

## Cos'è LIA (stato: funzionante)
- Repo `/Users/apple/Desktop/LIA`: backend Node/Express (`backend/server.js`), frontend vanilla single-file (`frontend/index.html`, sidebar metropolitana), test `node --test` via `npm test` → **36/36 PASS**.
- Avvio: `cd ~/Desktop/LIA && node backend/server.js` → http://localhost:5000/ (bind 127.0.0.1). Stato in RAM: al riavvio si perde la chat, restano i workspace in `~/.lia/workspaces/<sessionId>`.
- Flusso: POST /api/task → router Nemotron ospitato su Aider (`decideViaAider`, stateless, memoria separata) sceglie harness + skill → runner CLI reale (OpenCode, Aider, Hermes, DeepSeek=dsh, VS Code=Continue `cn`, Cursor, Antigravity) esegue con tool reali → eventi via polling. Fallback OpenCode se l'harness scelto fallisce.
- Skill: `database_skills` ChromaDB + EmbeddingGemma (Ollama `embeddinggemma-2:740m`, 768d): 1737 doc fusi da 1933 grezzi (skill di claude/agents/muse/opencode/hermes/antigravity/cursor + helicon=catalogo Muse). Router riceve 12 candidati semantici e carica 0–3 skill (policy confermata da ricerca: cap 3 va bene, budget 6–8K token).
- UI: metro a destra con fermate harness; step 1 "Scelta ambiente" con slot che cicla i nomi e si ferma sullo scelto; step 2 "Skill utilizzate"; barra contesto 200K con compattazione automatica (riassume, tiene ultimi 6 turni).
- Bug bolle replay corretto: registro Map per taskId; test `test/frontend-bubbles.test.js`. Verifica browser: replay sessione multi-task ok (0 bolle bloccate).
- Timeout NVIDIA mitigati (ricerca in `~/.lia/workspaces/timeout-research/timeout-nvidia.md`): watchdog risposta 150s + 1 retry backoff/jitter su 429/5xx/rete; watchdog inattività spawn 600s (`stalled`), tetto totale 1800s; auto-continue stesso harness su timeout/stallo prima del fallback.
- Cursor: harness configurato ma `cursor-agent` non autenticato → errore chiaro + fallback. Serve login dell'utente.

## Disco (critico, ricorrente)
- Interno spesso ~0–2 GB liberi. Backup OpenCode 1,25 GB spostato in `/Volumes/CORA_TOOLS/spostati-da-disco-interno/` (verificato MD5 testa/coda).
- CORA_TOOLS: 50GB, ~41GB liberi, scrivibile, ma LENTO: ~0,6–0,9 MB/s lettura/scrittura (misurato). Audit completo in `~/.lia/workspaces/disk-audit/disk-audit.md`. Grandi consumatori: ~/Library 26G, ~/agent_workspace 19G, ~/MEGA 15G, Desktop 7,3G, Ollama 3,5G, OpenCode ~3,3G.
- Ollama: modelli copiati su CORA_TOOLS (`/Volumes/CORA_TOOLS/ollama/models`) ma LIVE tornati su disco interno (`~/.ollama/models`): da CORA_TOOLS il cold load embedding ≈35 min, incompatibile con query router (tetto 30s). Embed interno: 200 in ~5s. DECISIONE APERTA: se l'utente accetta keep-alive permanente + primo load lento, si può riattivare da CORA_TOOLS. `OLLAMA_MODELS` launchctl è stato rimosso.
- Modelli locali: `spark-x2.5-1.7b` (1,7B, piccolo: solo micro-task) + `embeddinggemma-2:740m`. NON è un modello da 1M contesto.

## CORA (vecchio tentativo dell'utente)
- `/Users/apple/Desktop/CORA-Electron` (Python): sembra "scriptata" per risposte canned, fallback a stringhe fisse, keyword "Rizzo" che vincono sul modello, fast-path che saltano l'IA, catene fisse 3×Nemotron senza function calling vero. Analisi: `~/.lia/workspaces/arch-compare/architettura-confronto.md`. Report altri: `skills-policy.md`, `delegazione-albero.md`, `animazione-metro.md` nelle rispettive workspace LIA.

## Compattazione chat Helicon (questa sessione)
- Compact rifiutato con turno attivo: `session/compact rejected: run_active` (provato). Funziona solo TRA un turno e l'altro; sessioni ferme a lungo danno `sessionNotLoaded` (riaprirle prima). In questa sessione 4 compattazioni manuali ok in passato (ultima a sequence 21552; log a ~31661+).
- L'azione programmata per compattare dall'interno non può funzionare: il controllo stesso è un turno attivo. Istruire l'utente: Stop → Compatta, a turno chiuso.

## Idee valutate, NON ancora costruite (serve via libera utente)
- Albero di delegazione sequenziale: LIA → subagenti → sub-subagenti, 1–3 attivi, profondità max 3, riassunti strutturati (max ~2000 token) che risalgono; traslazioni multi-harness solo ai confini di fase. Fasi proposte in `delegazione-albero.md`. Coordinatore = Nemotron, mai spark 1.7B.
- Sfruttare free tier: OpenCode Zen (`opencode models` lista free), Copilot Free ~50 chat/mese, NVIDIA free (429 facili). Antigravity non verificato.

## Regole operative
- Riavvio server LIA è processo di sessione: si ferma a fine sessione Muse.
- Harness LIA con permessi: OpenCode `--auto` solo headless LIA; non esporre LIA fuori localhost (no auth).
- A fine sessione: handoff con `~/Desktop/CORA-Electron/.venv/bin/python ~/bin/session_handoff.py --agent muse-orchestrator --title ... --summary ...`.

## Recupero contesto completo (sessione precedente)
- Sessione Helicon/Muse: id `01a1e57c-078e-7f90-bbe0-010663bc326e`, titolo "A", workspace `/Users/apple/Desktop/LIA`.
- Log completo: `/Users/apple/.local/share/muse/sessions/2026/11/16/01a1e57c-078e-7f90-bbe0-010663bc326e/session.jsonl` (sola lettura; leggere la coda, non tutto).
- Per riprendere il filo: skill `bundled:read-session`, oppure `muse resume 01a1e57c-078e-7f90-bbe0-010663bc326e`, export redatto con `muse export --session 01a1e57c-078e-7f90-bbe0-010663bc326e --redacted --out <file>`.
