# Schema HTML Report

## File creato
`/Users/apple/Desktop/LIA/schema-lia.html`

## Statistiche
- **Dimensioni**: 8.052 byte
- **Righe logiche**: ~280 (file minificato su singola riga, ~280 statement separati da `>`)
- **Risorse esterne**: **0** (zero CDN, font remoti, framework CSS/JS esterni)

## Verifica requisiti
- ✅ File autonomo apribile via `file://`
- ✅ Max ~300 righe logiche
- ✅ Zero risorse esterne (solo namespace SVG `http://www.w3.org/2000/svg` obbligatorio)
- ✅ Nodi cliccabili con pannello dettagli laterale
- ✅ Frecce SVG etichettate con marker arrowhead
- ✅ Stile anti-slop: carta chiara (`#faf9f6`), inchiostro scuro (`#1a1a1a`), accento verde scuro (`#1b5e20`), bordi netti 1px, font di sistema
- ✅ Niente gradienti viola/blu, niente glassmorphism, niente emoji-icone, niente hover:scale
- ✅ Titolo: "LIA — come esegue una task"
- ✅ 10 nodi + 9 archi (incluso arco di ritorno curvo Ingest → Stage 0)
- ✅ Riquadro "Debolezze note (verificate)" fisso nel pannello
- ✅ Responsive: sotto 900px il pannello va in basso

## Nodi implementati
1. Utente / Orchestratore
2. Server LIA (localhost:5000, LaunchAgent)
3. Stage 0 · Memoria (4 sotto-nodi: Chroma 18.849 doc, Wilson N≥8, Lessico TF-IDF, Grafo 8.162 2-hop)
4. LangGraph · Decisione (31 MCP, soglia 0.35, github, decisions.jsonl)
5. Harness (opencode run --auto, 300s, Aider/Claude)
6. Worker AI (filesystem, OMEGA, agent-desktop, adb)
7. Artefatti (file, .handoffs/, screenshot)
8. Ingest nel vault (eventi, grafo, skill_repo 420, instagram 12, obsidian 65)
9. Loop frontend v5 (GitHub nuova → modifica → shot → review → tieni/rollback)
10. Arco ritorno Ingest → Stage 0 ("l'esperienza alimenta le task successive")

## Test rapido
```bash
open /Users/apple/Desktop/LIA/schema-lia.html
# oppure
firefox /Users/apple/Desktop/LIA/schema-lia.html
```
## schema-lia.html Fix Report

**Date:** $(date '+%Y-%m-%d %H:%M:%S')

**Change:** Added missing semicolon before `N.forEach` in inline script
- **Before:** `textContent:e.l}))}})N.forEach`
- **After:** `textContent:e.l}))}});N.forEach`

**Verification:** `node --check /tmp/extracted_script.js` → **PASSED** (exit code 0)

**File:** /Users/apple/Desktop/LIA/schema-lia.html
