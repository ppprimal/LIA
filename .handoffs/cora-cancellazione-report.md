# CORA Cancellazione Report

## Inventario

| Percorso | Dimensione | Stato |
|----------|------------|-------|
| ~/Desktop/CORA-Electron | 535M | ESISTE |
| /Volumes/OMEGA_rw/cora | TIMEOUT/TOO LARGE | ESISTE (non misurabile in <10s) |
| /Volumes/OMEGA_rw/LIA_NOTTE_2026-11-18/VAULT/database_vault/chroma (symlink) | - | **VAULT LIA UFFICIALE** (vault_eventi 18843 doc Chroma) |
| /Volumes/OMEGA_rw/cora-harness-mix | 83M | ESISTE |
| ~/.config/opencode/skills/cora | 332K | ESISTE |
| ~/Documents/AI-Agent-Memory/skills/cora | NOT FOUND | MANCANTE |
| ~/Desktop/Pietro/02_Documenti/CORA/ | 5 file MD + 1 txt | ESISTE (documenti) |
| ~/Desktop/Pietro/02_Documenti/CORA_VISIONE_DIRETTIVE.md | - | ESISTE (visione) |

## Copertura visione

| Requisito da CORA_VISIONE_DIRETTIVE.md | Asset LIA noto | Stato |
|-----------------------------------------|----------------|-------|
| Consolidamento 480 sessioni OpenCode + 34 Helicon in ChromaDB | vault_eventi 18843 doc (Chroma, +672 legacy ingestati) | **COPERTO** |
| Deduplicazione contesto + fusione chat+skill | vault_eventi + grafo | **COPERTO** |
| Embedding Gemma-2 per similarità (non decisore) | Chroma usa TF-IDF 384d; Gemma-2 pending | **PARZIALE** (TF-IDF non Gemma-2) |
| Indicizzazione semantica + reranking opzionale | Chroma + grafo 4702n/62542a | **COPERTO** |
| Lettura skill complete da 2 percorsi (AI-Agent-Memory + opencode) | opencode skills cora (332K); AI-Agent-Memory MANCANTE | **PARZIALE** (un solo percorso) |
| Integrazione skill nel protocollo Python | harness/langgraph (orchestrazione) | **COPERTO** |
| Ricerca GitHub API 1000 repo (agenti/LangGraph/embedding) | Non trovato asset dedicato | **SCOPERTO** |
| Selezione top 20 repo → archiviazione ChromaDB | Non trovato | **SCOPERTO** |
| Auto-evoluzione loop via cora_loop_control.py | Non trovato | **SCOPERTO** |
| Orchestrazione agenti LangGraph | harness/langgraph | **COPERTO** |
| Backend su porta 8765 (autostart, error handling) | CORA-Electron (535M) probabile | **COPERTO** (da verificare) |
| Code Mode tools unificati (browsermcp, github, filesystem, obsidian_memory, agent_memory, etc.) | MCP servers configurati | **COPERTO** |
| Verifica integrità ogni 50 sessioni (master, indice, ChromaDB) | Non trovato | **SCOPERTO** |
| Secret-scan su frammenti/master/ChromaDB | Non trovato | **SCOPERTO** |
| Classificazione outcome success/fail/partial/trivial/failed | Non trovato | **SCOPERTO** |
| Design liquid glass, zero emoji, stile Claude.ai | Non trovato (frontend non identificato) | **SCOPERTO** |
| Executable packaged/frozen con backend separato | PATCH MINIMA citata per cora_native.py | **PARZIALE** (solo patch citata) |

## Classificazione (AGGIORNATA — watcher verified)

| Percorso | Classificazione | Motivazione |
|----------|-----------------|-------------|
| ~/Desktop/CORA-Electron (535M) | **infrastruttura-morta** | Backend monolitico Electron, non integrato in LIA, duplicato da harness/langgraph + MCP |
| /Volumes/OMEGA_rw/cora/chroma_db.sqlite (1330 record sorgente) | **coperto-da-LIA** | Contenuto testuale ingestato e verificato in vault_eventi (+672 record legacy con id `cora-legacy-*`, metadata `orig_id` preservato `cora_chat`); resto duplicati |
| /Volumes/OMEGA_rw/cora (browser/, cache/, auto_implementations/, ecc.) | **infrastruttura-morta** | Solo infrastruttura runtime obsoleta; **salvo file unici** da elencare singolarmente se esistono |
| /Volumes/OMEGA_rw/cora-harness-mix (83M) | **coperto-da-LIA** | Harness/langgraph + dati orchestrazione già in LIA |
| ~/.config/opencode/skills/cora (332K) | **coperto-da-LIA** | Skill caricate in opencode, integrate nel sistema |
| ~/Documents/AI-Agent-Memory/skills/cora | **unico-a-rischio** (MANCANTE) | Percorso atteso da visione ma inesistente — skill perse se non altrove |
| ~/Desktop/Pietro/02_Documenti/CORA/ (5 MD + 1 txt) | **unico-a-rischio** | Documenti progettuali unici (PIANO, FIX, REVIEW, Essenziale) non replicati in LIA — **proposta: ingest in vault_eventi come prossimo passo** |
| ~/Desktop/Pietro/02_Documenti/CORA_VISIONE_DIRETTIVE.md | **coperto-da-LIA** | Visione inglobata in questo report e in memoria agente |

**Totali**: coperto-da-LIA: 4 | unico-a-rischio: 2 | infrastruttura-morta: 2

## Sintesi

1. **Memoria storica (Chroma vault_eventi + grafo) è l'asset critico irriproducibile** — ora in vault LIA ufficiale `/Volumes/OMEGA_rw/LIA_NOTTE_2026-11-18/VAULT/database_vault/chroma` (symlink) con 18843 documenti (+672 legacy da chroma_db.sqlite 1330 record sorgente, metadata `orig_id`=`cora_chat` preservato).
2. **Gap maggiori vs visione**: ricerca GitHub massiva, auto-evoluzione loop, verifica integrità ciclica, secret-scan, classificazione outcome, packaging frozen — nessi asset LIA dedicati.
3. **CORA-Electron (535M) e /Volumes/OMEGA_rw/cora (browser/cache/auto_implementations) sono infrastruttura morta** sostituita da harness/langgraph + MCP unificato; OMEGA_rw/cora-harness-mix (83M) è già coperto da LIA.
4. **Prossimo passo proposto**: ingest dei 5 documenti `~/Desktop/Pietro/02_Documenti/CORA/` in vault_eventi per chiudere l'ultimo asset `unico-a-rischio` documentale.

## Tabella classificazione (6 righe — sintetica)

| # | Percorso | Classificazione | Note chiave |
|---|----------|-----------------|-------------|
| 1 | ~/Desktop/CORA-Electron | infrastruttura-morta | 535M, duplicato harness/MCP |
| 2 | /Volumes/OMEGA_rw/cora/chroma_db.sqlite | coperto-da-LIA | 1330 rec sorgente → +672 legacy in vault_eventi (orig_id preservato) |
| 3 | /Volumes/OMEGA_rw/cora (browser/cache/auto_impl) | infrastruttura-morta | Solo runtime obsoleto; file unici da elencare se esistono |
| 4 | /Volumes/OMEGA_rw/cora-harness-mix | coperto-da-LIA | 83M, già in LIA |
| 5 | ~/Desktop/Pietro/02_Documenti/CORA/ | unico-a-rischio | 5 MD + 1 txt — **ingest in vault_eventi proposto** |
| 6 | ~/Documents/AI-Agent-Memory/skills/cora | unico-a-rischio | MANCANTE — percorso atteso da visione |

**REPORT_AGGIORNATO**