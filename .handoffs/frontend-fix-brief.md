# Brief: LIA — prima i BUG funzionali, poi la grafica vera

Ordine obbligatorio: FASE 1 (funzionamento) completa e verificata, solo dopo FASE 2 (grafica). Usa l'Amministratore/Council per le scelte di redesign in Fase 2 (giudice Muse solo via gate esistente). Report incrementale SUBITO in .handoffs/frontend-fix-report.md. Mai riavviare il server LIA (se serve riavvio, scrivilo nel report e fermati: lo fa l'orchestratore).

## Diagnosi già verificata dall'orchestratore (non riscoprirla)
1. POST /api/task resta appeso >30s anche per "ciao": backend/server.js riga ~1788 attende in sincrono `routeStage0()` (bridge Chroma/Ollama lento) e poi `decideHarnessAI()` (decisione LLM 40s+) PRIMA di rispondere. La UI quindi sembra morta.
2. frontend/src/app.js `send()`: in catch fa solo metroReset/stepReset SENZA mostrare alcun errore all'utente.
3. Se index.html viene aperto da file:// mostra "Server offline" e la chat è morta senza spiegazione.
4. UI vuota/sprecata (screenshot utente): centro enorme vuoto, card giganti "0 Task / 0 Contesto" con sparkline piatte, doppio pulsante ⌘K, lista Pipeline statica che occupa una colonna intera.
5. Run combinata test: 68 pass / 3 fail — test/test-council, gestione-contesto, harness-runner, amministratore-supervisione insieme: i test probeMuse in amministratore-supervisione.test.js mockano il VECCHIO spawn('command',...) e falliscono col codice corretto (probe via /bin/sh + PATH assoluto); un test supervisione va in timeout (cancelledByParent ~10s).

## FASE 1 — bug funzionali
1. /api/task: rispondi ENTRO 2s con { success, taskId } creando il task subito; Stage 0 e decisione harness girano in background ed emettono gli eventi esistenti (harness/skills) via broadcast quando pronti; il runner parte quando la decisione arriva. Se Stage 0/decisione falliscono: fallback deterministico (harness di default da registry) + evento di errore VISIBILE in UI, mai hang.
2. app.js send(): ogni errore mostra un messaggio leggibile nella chat (bolla errore con causa: server offline, timeout, HTTP code), mai reset silenzioso.
3. Guard file://: se protocollo file:, banner fisso "Stai vedendo la copia su disco: la chat non può funzionare. Apri l'app LIA Electron oppure http://127.0.0.1:5000" e input disabilitato.
4. Test: aggiorna i mock probeMuse al comportamento corretto (sh -c command -v + candidati assoluti), sistema il timeout del test supervisione; obiettivo: le 4 suite verdi SIA singolarmente SIA in run unica combinata. Conteggi reali nel report.
5. Verifica Fase 1 (scrivila nel report): curl POST /api/task "ciao" deve rispondere <2s; poi eventi con esito del runner visibili via /api/events.

## FASE 2 — grafica (solo dopo Fase 1 verde)
1. Rimuovi/riduci la roba inutile: un solo ⌘K, via le card giganti a zero (o compatte e solo con dati reali), colonna Pipeline collassabile, centro vuoto con empty-state sobrio e compatto.
2. Restyle VERO degli elementi visibili (layout, tipografia, spaziature, sidebar, input, pipeline): obiettivo diff pixel >2% misurato con screenshot Electron prima/dopo (env LIA_ELECTRON_SHOT, runtime su /Volumes/OLLAMA_IMG) e compute_pixel_diff esistente; anti-slop invariato (no gradienti viola/blu, no glassmorphism, no hover:scale, no emoji-icone). Niente nuove librerie su disco interno.
3. Tieni la modifica solo se: diff >0,5%, test frontend verdi (frontend-bubbles, frontend-loop-gate), chat funzionante. Screenshot prima/dopo salvati in /Volumes/OMEGA_rw/LIA_NOTTE_2026-11-18/LOG/ con nomi frontend_fix_before.png / frontend_fix_after.png e linkati nel report.
