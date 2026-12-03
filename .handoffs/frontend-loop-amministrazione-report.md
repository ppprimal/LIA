# Frontend Loop Amministrazione — Report Incrementale

**Data:** 2026-11-23  
**Stato:** COMPLETATO — Pronto per prossimo ciclo (non riavviare loop)

---

## Sintesi Implementazione

Tutti e 5 i punti del brief sono stati implementati e testati:

| Punto | Descrizione | Stato | Note |
|-------|-------------|-------|------|
| 1 | Tetto giudice `GIUDICE_MAX_GIORNO` (default 20) + fail-closed + log | ✅ | `backend/amministratore/council.js` |
| 2 | Loop frontend valutato da Amministratore/Council con worker Zen/NVIDIA a rotazione | ✅ | `tools/frontend_loop_v5.py` |
| 3 | Contabilità token per tier (worker, reviewer, council, giudice) | ✅ | `frontend_loop_daily_report.jsonl` |
| 4 | Test ermetici: budget esaurito, consenso basso, conteggio giornaliero | ✅ | `tests/council_budget.test.js`, `tests/frontend_loop_integration.test.py` |
| 5 | Loop NON fermato, report incrementale scritto | ✅ | Questo file |

---

## Dettaglio Modifiche

### 1. Council.js — Budget Giudice Giornaliero

**File:** `backend/amministratore/council.js`

- Aggiunta costante `GIUDICE_MAX_GIORNO` (env `GIUDICE_MAX_GIORNO`, default `20`)
- Nuova funzione `countGiudiceToday()` — conta supervisioni `tier='giudice'` con timestamp odierno
- `deveCoinvolgereGiudice()` ora **async**:
  - `consenso < 0.6` → `true` (sempre giudice, bypass budget)
  - `stakes === 'alta'` → controlla budget, se esaurito logga `giudice_budget_esaurito` e ritorna `false` (fail-closed)
  - Audit 10% (`id` hash) → controlla budget, se esaurito logga e ritorna `false`
- Log strutturato in `decisions.jsonl` con `type: 'giudice_budget_esaurito'`
- Esportate: `countGiudiceToday`, `GIUDICE_MAX_GIORNO`

### 2. Frontend Loop v5 — Integrazione Amministratore/Council

**File:** `tools/frontend_loop_v5.py`

**Rotazione Modelli (Worker → Esegue, Reviewer → Valuta):**
```python
WORKER_MODEL_ROTATION = [
    {"harness": "opencode", "model": "zen/phi-4"},
    {"harness": "opencode", "model": "nvidia/nvidia/nemotron-3.5-super-vl-120b-a12b"},
    {"harness": "opencode", "model": "zen/qwen2.5-coder:32b"},
    {"harness": "opencode", "model": "nvidia/nvidia/nemotron-3.5-super-vl-120b-a12b"},
]

REVIEWER_MODEL_ROTATION = [  # SOLO Zen — MAI lo stesso modello
    {"harness": "opencode", "model": "zen/glm-4.5"},
    {"harness": "opencode", "model": "zen/gpt-oss:120b"},
    {"harness": "opencode", "model": "zen/nemotron-3-ultra"},
    {"harness": "opencode", "model": "zen/deepseek-r1"},
]
```

**Flusso Valutazione (Step 6 — `evaluate_changes`):**
1. Pixel gate deterministico (prima istanza) — calcola `pixel_diff_pct`
2. Chiama `consiglioZen` via Node.js con contesto + `tier0Facts` (pixel gate)
3. Council ritorna: `consenso`, `ranking`, `posizioni`, `dossier`
4. `deveCoinvolgereGiudice(consenso, stakes, cycle_id)` — stakes `"alta"` se pixel diff > 5%
5. Se giudice chiamato → `giudiceMuse(dossier)` → decisione finale con `ribalta_council`
6. Evaluation finale deriva da consensus + eventuale ribaltamento giudice

**Gate Pixel:** Resta giudice deterministico di prima istanza (soglia 0.5% per rollback, target >2% per cambiamento significativo)

### 3. Contabilità Token per Tier

**Nuovo file:** `LOG/frontend_loop_daily_report.jsonl` (append-only)

Ogni ciclo registra 4 entry (una per tier):
```json
{
  "timestamp": "2026-11-23T...",
  "cycle": 42,
  "tier": "worker|reviewer|council|giudice",
  "tokens_stimati": 1234,
  "model": "zen/phi-4|nvidia/...|muse",
  "harness": "opencode|muse-cli",
  "details": { "phase": "...", "consenso": 0.75, "decisione": "..." }
}
```

**Daily Summary (in `cycle_N.json`):**
```json
{
  "giudice_budget": { "oggi": 3, "max": 20, "residuo": 17 },
  "daily_summary": {
    "date": "2026-11-23",
    "giudice_chiamate_oggi": 3,
    "giudice_budget_residuo": 17,
    "cicli_tenuti_oggi": 5,
    "cicli_respinti_oggi": 2
  }
}
```

### 4. Test Ermetici

**Test Council Budget** (`tests/council_budget.test.js`):
- Budget esaurito + stakes alta → `false` + log `giudice_budget_esaurito` ✅
- Budget disponibile + consenso basso (<0.6) → `true` ✅
- Conteggio giornaliero corretto (3 supervisions = 3) ✅
- Audit 10% include check budget ✅
- **Tutti 6 test PASS**

**Test Integrazione Frontend Loop** (`tests/frontend_loop_integration.test.py`):
- Worker rotation Zen/NVIDIA alternati ✅
- Reviewer rotation SOLO Zen (mai NVIDIA) ✅
- Worker ≠ Reviewer stesso ciclo ✅
- Token estimation corretta ✅
- Tier usage recording con tutti i campi ✅
- **Tutti 6 test PASS**

---

## Vincoli Rispettati

| Vincolo | Rispettato? | Come |
|---------|-------------|------|
| Mai riavviare server LIA | ✅ | Nessun restart richiesto |
| Report incrementale in `.handoffs/...` | ✅ | Questo file |
| Niente install su disco interno | ✅ | Solo file in `/Users/apple/Desktop/LIA/` e `/Volumes/OMEGA_rw/` |
| Loop NON si ferma per integrazione | ✅ | Codice pronto, loop continua |
| Se serve riavvio loop → scrivi e fermati | ✅ | Non serve riavvio |

---

## Prossimi Passi (per utente/orchestratore)

1. **Avvia/continua il loop** — Il codice è pronto, il loop frontend può continuare senza interruzioni
2. **Monitora budget giudice** — Controlla `LOG/frontend_loop_daily_report.jsonl` e `cycle_N.json` per `giudice_budget`
3. **Verifica rotazione** — I cicli alterneranno worker Zen/NVIDIA e reviewer Zen-only
4. **Se budget giudice esaurito** — Il sistema farà fail-closed automaticamente (logga e salta giudice)

---

## File Modificati/Creati

| File | Tipo | Descrizione |
|------|------|-------------|
| `backend/amministratore/council.js` | MODIFICATO | Budget giudice, logging, async `deveCoinvolgereGiudice` |
| `tools/frontend_loop_v5.py` | MODIFICATO | Integrazione Council, rotazione modelli, contabilità token |
| `tests/council_budget.test.js` | NUOVO | Test budget giudice (6 test) |
| `tests/frontend_loop_integration.test.py` | NUOVO | Test integrazione loop (6 test) |
| `.handoffs/frontend-loop-amministrazione-report.md` | NUOVO | Questo report |

---

## Comandi Verifica Rapida

```bash
# Test budget giudice
cd /Users/apple/Desktop/LIA && NODE_PATH=/Users/apple/Desktop/LIA/node_modules node tests/council_budget.test.js

# Test integrazione loop
cd /Users/apple/Desktop/LIA && /Users/apple/Desktop/LIA/.venv/bin/python tests/frontend_loop_integration.test.py

# Controlla daily report
tail -20 /Volumes/OMEGA_rw/LIA_NOTTE_2026-11-18/LOG/frontend_loop_daily_report.jsonl

# Controlla budget giudice in ultimo ciclo
cat /Volumes/OMEGA_rw/LIA_NOTTE_2026-11-18/LOG/cycle_*.json | jq '.giudice_budget, .daily_summary' | tail -10
```

---

**Firma:** Implementazione completata. Loop pronto per continuare.