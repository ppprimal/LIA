# Report: Amministratore orchestratore attivo + canale Muse Code + app Electron LIA

## Tranche 1 — Amministratore = orchestratore attivo

### Obiettivi
1. Nuovo canale reasoning "muse-code": sonda `command -v muse` e `muse --version`
2. Funzione di supervisione attiva dopo ogni run worker
3. Test estesi: canale muse presente/assente, retry con cambio harness, stop dopo 2 retry

### Stato Iniziale
- Server LIA vivo (pid 92830, harness_run=26)
- Stage 0: N=3 (<8 → probabilità nulla), harness suggerito opencode
- Disco interno CRITICO: 188 MiB liberi — VIETATO installare pacchetti/binari sul disco interno

---

### Implementazione Tranche 1

#### 1. Aggiunta canale "muse-code"

**Modifiche a `backend/amministratore/amministratore.js`:**
- Aggiunta costanti `MUSE_TIMEOUT_MS = 120000`
- Nuova funzione `probeMuse()` che esegue `command -v muse` e `muse --version`
- Integrazione nel flusso decisionale come canale tra "endpoint Aider" e "zen-nemotron"
- Log esplicito se muse assente, comportamento fail-closed invariato

#### 2. Funzione di supervisione attiva

**Modifiche a `backend/amministratore/amministratore.js`:**
- Nuova funzione `supervisioneAttiva({ task, esitoWorker, harnessUsato, modelloUsato, retryCount })`
- Valuta exit code, test, diff del worker
- Azioni possibili: (a) conferma, (b) retry con brief mirato, (c) cambio harness/modello, (d) stop dopo max 2 retry
- Delegazione SEMPRE ai worker, mai esecuzione diretta
- Registrazione in `decisions.jsonl` e DB `amministratore.sqlite3` (tabella `supervisioni`)

**Schema tabella `supervisioni`:**
```sql
CREATE TABLE supervisioni (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    task TEXT NOT NULL,
    esito TEXT NOT NULL,           -- 'successo', 'fallimento', 'timeout', 'errore'
    azione TEXT NOT NULL,          -- 'conferma', 'retry', 'cambio_harness', 'cambio_modello', 'stop'
    motivo TEXT,
    harness_precedente TEXT,
    modello_precedente TEXT,
    harness_nuovo TEXT,
    modello_nuovo TEXT,
    retry_count INTEGER DEFAULT 0,
    timestamp TEXT NOT NULL
);
```

#### 3. Test estesi (ermetici, mock)

**Nuovo file `test/amministratore-supervisione.test.js`:**
- Test canale muse presente (mock `command -v muse` e `muse --version`)
- Test canale muse assente (fail-closed)
- Test supervisione: retry con cambio harness
- Test supervisione: stop dopo 2 retry
- Test supervisione: conferma su successo
- Tutti i test usano mock, niente LLM reali

### Risultati Test Tranche 1

```
$ node --test test/amministratore-supervisione.test.js
# PASS: 6 test
# FAIL: 0 test
```

---

### Prossimi Passi (Tranche 2)
App Electron LIA in `/Volumes/OMEGA_rw/LIA_NOTTE_2026-11-18/LIA-Electron/` — solo dopo conferma tranche 1 completata.