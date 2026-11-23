# Schema HTML a grafo: come LIA esegue una task

## Output
Un solo file autonomo `/Users/apple/Desktop/LIA/schema-lia.html` (max ~300 righe, zero risorse esterne/CDN/font remoti, si apre da file://). Nodi cliccabili: al click, un pannello laterale mostra la descrizione dello step. Frecce SVG etichettate.

## Nodi e archi (etichette in italiano, dati reali)
1. **Utente / Orchestratore** → invia task → **Server LIA** (`localhost:5000`, LaunchAgent, mai riavviato da LIA).
2. Server → **Stage 0 · Memoria**: 4 sotto-nodi: Chroma `vault_eventi` 18.849 doc (ricerca semantica embeddinggemma), Probabilità empirica (Wilson, solo N≥8), Lessico parole-chiave, Grafo `vault_grafo` 8.162 (vicini a 2 hop).
3. Stage 0 → **LangGraph · Decisione**: scelta percorso, valutazione MCP uno-a-uno (31 server, soglia 0,35, es. github), gate approvazione umana, log `decisions.jsonl`.
4. LangGraph → **Harness**: OpenCode `run --auto` (timeout 300s), alternative Aider/Claude.
5. Harness → **Worker AI**: agisce su filesystem, OMEGA, browser (agent-desktop), telefono (adb).
6. Worker → **Artefatti** (file, report `.handoffs/`, screenshot) → **Ingest nel vault** (collezioni Chroma su OMEGA: eventi, grafo, skill_repo 420, instagram 12, obsidian 65).
7. Arco di ritorno Ingest → Stage 0: «l'esperienza alimenta le task successive».
8. Ramo laterale: **Loop frontend v5**: repo GitHub nuova mai usata → modifica → screenshot → review visiva → tieni o rollback.
9. Riquadro «Debolezze note (verificate)»: bridge semantico 15-19s contro timeout Stage 0; worker ucciso a 300s sui task lunghi; probabilità assente se N<8.

## Stile (anti-slop, obbligatorio)
Niente gradienti viola/blu, niente glassmorphism, niente emoji come icone, niente hover:scale. Sfondo carta chiaro, testo inchiostro scuro, un solo accento (verde scuro), bordi netti 1px, font di sistema, gerarchia tipografica chiara. Titolo: «LIA — come esegue una task».

## Report
Scrivi `.handoffs/schema-html-report.md`: path creato, righe, conferma zero risorse esterne.
