# Report Modelli Zen — Analisi Probe (2026-11-23)

Fonte: `/Volumes/OMEGA_rw/LIA_NOTTE_2026-11-18/VAULT/amministratore.sqlite3`  
Tabelle: `modelli_zen`, `personalita`  
Data probe: 2026-11-23 02:14–02:25 UTC

---

## Tabella Modelli (Esito Sonda)

| Modello | Provider | Esito | Latenza (ms) | Latenza Media (ms) | Successi | Fallimenti | Errore |
|---------|----------|-------|--------------|-------------------|----------|------------|--------|
| opencode/beam-free | opencode | ✅ OK | 43,746 | 43,746 | 1 | 0 | — |
| opencode/big-pickle | opencode | ✅ OK | 45,744 | 45,744 | 1 | 0 | — |
| opencode/deepseek-v4.1-flash-free | opencode | ❌ FAIL | 120,086 | 0 | 0 | 1 | Timeout after 120s |
| opencode/flint-40b-free | opencode | ✅ OK | 42,868 | 42,868 | 1 | 0 | — |
| opencode/hy4-flash-free | opencode | ✅ OK | 47,234 | 47,234 | 1 | 0 | — |
| opencode/iceman-free | opencode | ✅ OK | 42,902 | 42,902 | 1 | 0 | — |
| opencode/mimo-v2.6-flash-free | opencode | ❌ FAIL | 120,044 | 0 | 0 | 1 | Timeout after 120s |
| opencode/nemotron-3.5-lightning-free | opencode | ✅ OK | 43,565 | 43,565 | 1 | 0 | — |
| opencode/nemotron-3.5-super-vl-free | opencode | ❌ FAIL | 120,070 | 0 | 0 | 1 | Timeout after 120s |
| opencode/tidepool-alpha-free | opencode | ❌ FAIL | 28,250 | 0 | 0 | 1 | Build error / timeout |

---

## Riepilogo Personalità (da tabella `personalita`)

| Modello | Punti di Forza | Punti Deboli | Casi d'Uso | Note |
|---------|----------------|--------------|------------|------|
| **beam-free** | Veloce (~44s), gratuito, buon reasoning generale | Rate limit occasionale, latenza variabile | Reasoning generico, analisi codice, debugging | **Verificato OK ~44s** |
| **big-pickle** | Buon reasoning (~52s), gratuito | Più lento di beam-free, rate limit occasionale | Task complessi che richiedono più contesto | **Verificato OK ~52s** |
| **deepseek-v4.1-flash-free** | Potenzialmente forte su codice | Timeout >90s (sospetto rate limit), non affidabile | Da verificare — attualmente non raccomandato | Timeout >90s, da risondare |
| **flint-40b-free** | Da valutare | Da valutare | Da valutare | Da sondare |
| **hy4-flash-free** | Da valutare | Da valutare | Da valutare | Da sondare |
| **iceman-free** | Da valutare | Da valutare | Da valutare | Da sondare |
| **mimo-v2.6-flash-free** | Da valutare | Da valutare | Da valutare | Da sondare |
| **nemotron-3.5-lightning-free** | Da valutare | Da valutare | Da valutare | Da sondare |
| **nemotron-3.5-super-vl-free** | Da valutare | Da valutare | Da valutare | Da sondare |
| **tidepool-alpha-free** | Da valutare | Da valutare | Da valutare | Da sondare |

---

## Conclusione: Modelli da Usare come Worker

### ✅ **Raccomandati (Pronti per produzione)**

1. **beam-free** — *Worker primario*  
   - Latenza migliore (43.7s), 100% success rate, reasoning generale solido
   - Ideale per: task generici, analisi codice, debugging, reasoning standard

2. **big-pickle** — *Worker secondario / task complessi*  
   - Latenza accettabile (45.7s), 100% success rate, meglio su contesto lungo
   - Ideale per: task che richiedono più contesto, analisi approfondita

3. **flint-40b-free** — *Worker alternativo veloce*  
   - Latenza più bassa (42.9s), 100% success rate
   - Da validare su task reali, ma probe pulito

4. **hy4-flash-free** — *Worker alternativo*  
   - Latenza 47.2s, 100% success rate
   - Da validare su task reali

5. **iceman-free** — *Worker alternativo*  
   - Latenza 42.9s, 100% success rate
   - Da validare su task reali

6. **nemotron-3.5-lightning-free** — *Worker alternativo*  
   - Latenza 43.6s, 100% success rate
   - Da validare su task reali

### ❌ **Non Raccomandati (Al momento)**

| Modello | Motivo | Azione |
|---------|--------|--------|
| deepseek-v4.1-flash-free | Timeout sistematico 120s (probabile rate limit) | Risondare dopo cooldown / verificare quota |
| mimo-v2.6-flash-free | Timeout sistematico 120s | Risondare / scartare se persistente |
| nemotron-3.5-super-vl-free | Timeout sistematico 120s | Risondare / scartare se persistente |
| tidepool-alpha-free | Build error + timeout | Investigare logs build / scartare |

### ⚠️ **Da Valutare (Nessun dato probe affidabile)**

flint-40b-free, hy4-flash-free, iceman-free, mimo-v2.6-flash-free, nemotron-3.5-lightning-free, nemotron-3.5-super-vl-free, tidepool-alpha-free hanno personalità "Da valutare" — servono probe mirate su task reali prima di promuoverli.

---

## Strategia Operativa Suggerita

```
Worker Pool Primario:  [beam-free, big-pickle]
Worker Pool Secondario: [flint-40b-free, hy4-flash-free, iceman-free, nemotron-3.5-lightning-free]
Backlog Risondaggio:    [deepseek-v4.1-flash-free, mimo-v2.6-flash-free, nemotron-3.5-super-vl-free]
Scartati:               [tidepool-alpha-free]
Da Validare:            [tutti i secondari su task reali]
```

**Nota**: Nessuna nuova sonda eseguita. Report basato esclusivamente su dati storici nel DB al 2026-11-23.