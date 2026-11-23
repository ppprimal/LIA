# Audit LIA: modifiche recenti, punti di forza, debolezze, piano di auto-miglioramento

## Contesto (verificato dall'orchestratore, NON ridiscutere)
- Repo LIA senza commit git: tutto untracked, quindi l'inventario modifiche va fatto per data/ora di modifica file.
- Modelli recenti più deboli hanno toccato: `tools/frontend_loop_v6.py` (22/11), `tools/autoimplement_loop.py` (22/11), Stage 0, harness, MCP (sessione "LIA MCP tranches implementation and bug fixes" 22/11 22:05).
- Difetti già verificati dall'orchestratore (includili, non riscoprirli): (a) `schema-lia.html`: testo nodi SVG invisibile perche usa attributo textContent invece di nodi testo; (b) Stage 0 lento/timeout quando Ollama e conteso; (c) worker harness ucciso a 300s sui task lunghi; (d) nessuna probabilità se N<8 sessioni simili classificate.

## Task tranche 1 — SOLO audit e piano (nessuna modifica al codice)
1. Inventario: file di codice modificati dal 20/11 in poi (backend/, tools/, database_vault/, frontend/ esclusi backup_cycle_*), con data e dimensione; raggruppa per area (harness, stage0, langgraph, mcp, vault, loop, frontend).
2. Salute: esegui i test esistenti che trovi (test/, npm test, pytest) e riporta pass/fail reali con conteggi; prova gli endpoint principali (metrics, stage0/route con timeout generoso, harness list, mcp/servers) e riporta tempi/esiti.
3. Vault e grafo: conteggi collezioni reali via chromadb; una query Stage 0 campione con hit e distanze.
4. Punti di forza (max 6) e debolezze (max 8), ognuno con PROVA (file:riga, tempo misurato, test fallito) — niente affermazioni senza prova.
5. Piano di auto-miglioramento: elenco task ordinate per impatto/rischio, ognuna piccola e verificabile (test o misura prima/dopo), con file coinvolti. Segna quali sono sicure da fare in autonomia e quali richiedono approvazione.

## Output
`.handoffs/lia-audit-report.md` (max ~120 righe, tabelle). Divieti: non riavviare il server, non cancellare nulla, non modificare codice in questa tranche.
