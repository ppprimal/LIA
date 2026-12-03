# FIX 1 — La ricerca GitHub la fa LIA (un modello), NON il Python

## Ordine dell'utente (testuale, non negoziabile)
La ricerca NON deve farla uno script Python con query fisse e scelta per dimensione. Deve farla LIA, cioè un MODELLO che cerca, valuta e sceglie con una motivazione. Il Python del loop può solo: lanciare il modello, controllare i cancelli di sicurezza (repo mai usata, repo esistente), registrare la scelta. Se il modello fallisce, il ciclo si ferma con `research_failed`: MAI fallback alla selezione Python.

## Dove
`tools/frontend_loop_v5.py`, Step 1 del ciclo (oggi: `queries` fisse + `github_search_repos` + filtro keyword + scelta `candidates_with_size[0]` per dimensione minima — da RIMUOVERE come decisore).

## Cosa costruire
1. Nuova funzione `research_repo_by_model(cycle_num, direction_card, excluded_repos) -> dict | None`:
   - Lancia un modello via `opencode run` (riusa la machinery/modelli verificati già nel loop, es. `get_next_worker_model`; timeout esplicito ~300s) con un prompt di ricerca: il modello deve cercare LUI su GitHub (suoi tool: `gh search repos`/`gh api`, web) repo frontend/design MAI usate (lista esclusi passata nel prompt: usate+tentate, file `repos_used.txt`/`repos_attempted.txt`), coerenti con la direction card del ciclo e con `frontend/DESIGN_REFS/INDEX.md` + `frontend/DESIGN_RULES.md`.
   - Il modello risponde SOLO JSON: `{"repo": "owner/name", "reason": "...", "what_to_take": "...", "alternatives_considered": ["...", "..."]}`.
   - Log nel ciclo: `RESEARCH_BY: <modello>` + reason + alternatives (trasparenza: si deve vedere che ha scelto il modello e perché).
2. Il Python valida SOLO: repo nel formato owner/name, non in excluded, esiste (`gh api repos/<repo>` exit 0), non già scaricata. Se invalida: UNA seconda chance al modello con l'errore nel prompt; poi `research_failed` e ciclo saltato (niente scelta Python).
3. Rimuovi la scelta per dimensione e le query fisse come decisore (le funzioni helper possono restare inutilizzate o essere cancellate; `is_frontend_relevant` al massimo come cancello di sicurezza loggato, mai come selettore).
4. Aggiungi flag `--research-only`: esegue solo la ricerca del prossimo ciclo e stampa il JSON scelto, senza download/modifiche. Serve al test.
5. Report incrementale in `.handoffs/FIX1-ricerca-report.md` (creato subito, aggiornato per passo): funzione aggiunta, punti rimossi, esito test.

## Test obbligatorio (nel report)
- `python3 -m py_compile tools/frontend_loop_v5.py`
- UNA esecuzione `--research-only` reale: riporta modello usato, repo scelta, ragione, alternative scartate, tempo impiegato. Se il modello non risponde in 300s, riporta il timeout esatto (non inventare una scelta).

## Vincoli
Non avviare il loop completo (lo riavvia il watcher). Non riavviare il server LIA. Non toccare Loop B Instagram né Electron. UNA repo per ciclo resta la regola; mai repo già usate.
