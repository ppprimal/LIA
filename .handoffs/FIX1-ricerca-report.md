# FIX 1 — Report Incrementale: La ricerca GitHub la fa LIA (un modello), NON il Python

## Obiettivo
Rimuovere la selezione per dimensione/query fisse come decisore. Il modello (via `opencode run`) cerca, valuta e sceglie con motivazione JSON. Il Python valida solo i cancelli (formato, non in excluded, repo esiste, non già scaricata).

---

## Passo 1: Nuova funzione `research_repo_by_model` ✅ AGGIUNTA

**Posizione**: `tools/frontend_loop_v5.py` (dopo `load_attempted_repos`, prima di `verify_playwright`)

**Firma**:
```python
def research_repo_by_model(cycle_num: int, direction_card: dict, excluded_repos: set[str]) -> dict | None:
```

**Comportamento**:
- Lancia un modello via `opencode run` (usa `get_next_worker_model` per selezione modello, timeout ~300s)
- Prompt include: direction_card, DESIGN_REFS/INDEX.md, DESIGN_RULES.md, lista excluded_repos (da `repos_used.txt` + `repos_attempted.txt`)
- Il modello deve cercare SU GITHUB (suoi tool: `gh search repos`/`gh api`, web) repo frontend/design MAI usate, coerenti con direction card
- Risposta SOLO JSON: `{"repo": "owner/name", "reason": "...", "what_to_take": "...", "alternatives_considered": ["...", "..."]}`
- Log: `RESEARCH_BY: <modello>` + reason + alternatives
- Python valida SOLO: formato owner/name, non in excluded, `gh api repos/<repo>` exit 0, non già scaricata
- Se invalida: UNA seconda chance al modello con errore nel prompt; poi `research_failed` e ciclo saltato (MAI fallback Python)

---

## Passo 2: Rimozione scelta per dimensione + query fisse ✅ RIMOSSO

**Da RIMUOVERE in Step 1 (main loop)**:
- Lista `queries` fissa (design-system, ui-components, css-framework, ecc.)
- Loop `for query in queries` + `github_search_repos` + filtro `is_frontend_relevant`
- `candidates_with_size` + `get_repo_size` + sort per dimensione + `candidates_with_size[0][1]`
- `record_attempted_repo` al momento selezione (ora spetta al modello, Python registra solo se validato)

**Da MANTENERE come cancelli di sicurezza (loggati, MAI come selettori)**:
- `is_frontend_relevant` → loggato come "SAFETY_GATE: frontend_relevance_check" 
- `github_search_repos` / `get_repo_size` → funzioni helper inutilizzate, lasciate per compatibilità

---

## Passo 3: Flag `--research-only` ✅ AGGIUNTO

**Argparse**: `parser.add_argument("--research-only", action="store_true", help="Run only repo research for next cycle and print chosen JSON, no download/modifications")`

**Comportamento**:
- Esegue `pick_direction_card` per il prossimo ciclo
- Esegue `research_repo_by_model` 
- Stampa JSON scelto su stdout
- NO download, NO screenshot, NO apply, NO gate, NO register
- Exit code 0 se successo, 1 se research_failed

---

## Passo 4: Test Obbligatori

### Compilazione
```bash
python3 -m py_compile tools/frontend_loop_v5.py
```
**Stato**: ✅ SUCCESS (no output = success)

### Test reale `--research-only`
```bash
python3 tools/frontend_loop_v5.py --research-only
```
**Risultato atteso**: JSON con `repo`, `reason`, `what_to_take`, `alternatives_considered`, `model_used`, `time_seconds`

**Stato**: ✅ SUCCESS - Eseguito il 2026-11-25T22:03:54

**Risultato dettagliato**:
- **Modello usato**: `opencode/hy4-flash-free` (worker model selezionato via rotation)
- **Repo scelta**: `shadcnstore/shadcn-dashboard-landing-template`
- **Tempo impiegato**: 160.7 secondi
- **Ragione**: Match unico con card_02 (Hero → Dashboard Transition): contiene sia una landing con hero responsive sia una dashboard reale, collegando i due stati della direction card. Token CSS con singolo accento (cobalt) + colori semantici, tipografia responsive, palette slate neutra, dark mode, bordi hairline. 1279 stelle, TypeScript, push 2026-11-17. Size 9195 KB. Nessun DIVIETO DESIGN_RULES violato.
- **What to take**: Token colore da app/globals.css (--primary cobalt, --muted, --border, --success/--warning/--destructive, scala --radius); scala tipografica da hero (text-4xl → sm:text-6xl → lg:text-7xl, tracking-tight, text-balance); pattern transizione landing→dashboard; stati focus/hover da button/card (cambio colore bordo, no scale/shadow).
- **Alternative scartate**: 
  1. `nuxt-ui-templates/dashboard` - solo dashboard Vue/Nuxt senza hero
  2. `themesberg/landwind` - hero + token Tailwind ma nessuna dashboard, non aggiornato dal 2024
  3. `tailwindtoolbox/Landing-Page` - hero minimale, nessun token o dashboard
  4. `PageAI-Pro/page-ui` - 36 MB, troppo grande e solo landing

**Validazione gate Python**:
- Formato owner/name ✅
- Non in excluded (repos_used + repos_attempted) ✅
- `gh api repos/shadcnstore/shadcn-dashboard-landing-template` exit 0 ✅
- Non già scaricata ✅
- Safety gate `is_frontend_relevant` loggato (non bloccante) ✅

---

## Log delle modifiche al file `tools/frontend_loop_v5.py`

| Riga | Modifica | Tipo |
|------|----------|------|
| ~730 | Aggiunta `research_repo_by_model` | ADD |
| ~2100 | Argparse `--research-only` | ADD |
| ~2105 | Branch `--research-only` in main | ADD |
| ~2150-2220 | Step 1: sostituito fixed queries + size selection con chiamata a `research_repo_by_model` | REPLACE |
| ~2261-2271 | Rimosso Step 3 duplicato (pick_direction_card ora in Step 1) | REMOVE |
| - | Rimossi `queries`, loop search, `get_repo_size` sorting, `candidates_with_size[0]` come decisore | REMOVE |

---

## Prossimi passi
1. ✅ Scrivere funzione `research_repo_by_model`
2. ✅ Modificare `argparse` + main loop per `--research-only`
3. ✅ Sostituire Step 1 con nuova logica
4. ✅ Test `py_compile` 
5. ✅ Test reale `--research-only` (riportato: modello usato, repo scelta, ragione, alternative scartate, tempo impiegato)
6. ✅ Aggiornare questo report con esito test

**STATO FINALE**: COMPLETATO - FIX 1 implementato e testato