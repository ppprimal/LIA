# Brief per LIA — Inventario CORA e verifica eredità (SOLO report, nessuna cancellazione)

Contesto: CORA progetto fallito, LIA vincente ne eredita visione da `/Users/apple/Desktop/Pietro/02_Documenti/CORA_VISIONE_DIRETTIVE.md`. L'utente chiede se si possono cancellare tutti i file CORA. Il watcher NON autorizza cancellazioni ora: prima inventario e prova di copertura.

Task:
1. Inventaria tutti i percorsi legati a CORA (solo elenco + dimensione, nessuna lettura di segreti, nessun move/delete):
   - ~/Desktop/CORA-Electron, /Volumes/OMEGA_rw/cora*, /Volumes/OMEGA_rw/cora-harness-mix
   - ~/.config/opencode/skills/cora, ~/Documents/AI-Agent-Memory/skills/cora (e riferimenti CORA in AI-Agent-Memory)
   - file con "CORA" nel nome su ~/Desktop/Pietro e ~/Desktop (maxdepth ragionevole)
   - database/sessioni CORA già estratti in LIA (database_sessions, database_vault)
2. Per ogni voce della visione nel MD (sezioni Visione / Come doveva funzionare / Direttive): indica dove vive ORA in LIA (vault_eventi, vault_grafo, grafo.json, MD visione, skill canonizzate, harness/langgraph) con conteggi verificabili, oppure segna SCOPERTO se manca.
3. Classifica ogni percorso inventariato: `coperto-da-LIA` (contenuto già in vault/MD/skill), `unico-a-rischio` (contenuto che NON risulta in LIA: elenca cosa), `infrastruttura-morta` (build/venv/cache rigenerabili).
4. Scrivi il report in `/Users/apple/Desktop/LIA/.handoffs/cora-cancellazione-report.md` con tabelle e totali MB/GB per classe. NON cancellare, NON spostare, NON rinominare nulla. Non riavviare il server LIA.

Consegna: path report + 5 righe di sintesi (coperti, unici a rischio, infrastruttura morta, totale recuperabile se quarantena).
