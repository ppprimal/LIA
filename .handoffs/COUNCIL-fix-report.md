# COUNCIL-fix-report

**Progetto:** LIA — `/Users/apple/Desktop/LIA`
**File toccato:** `backend/amministratore/amministratore.js` (solo questo file; nessun altro file del repo, nessun database, porta 5000 non toccata, server non riavviato/fermato).
**Report:** `.handoffs/COUNCIL-fix-report.md`
**Ricerca web/GitHub/MCP:** non usata — il task riguarda un file locale e non richiede informazioni aggiornate dal web (dichiarato per vincolo task).

---

## 1) INNESCO RATE LIMIT — condizione di attivazione del ciclo 5 agenti NVIDIA

Prima: il ciclo `eseguiCicloCinqueAgentiNVIDIA` scattava solo in `decidiAmministratore` quando `models.length === 0` (riga ~711), ovvero solo quando nessun modello Zen era attivo nel DB.

Dopo: il ciclo scatta ANCHE quando i modelli Zen esistono ma sono inutilizzabili, coprendo due casi:

1. **Rate limit a livello DB**: `getActiveModels()` filtra già `WHERE m.attivo = 1 AND m.rate_limited = 0`; se tutti i modelli sono `rate_limited = 1`, `models.length === 0` → ciclo NVIDIA (comportamento già presente, ora esplicitato).
2. **Falle live delle fasi Zen**: nel flusso principale (FASE 1 `callAdministratorModel` Nemotron 120B, FASE 2 `callZenNemotron` OpenCode Zen), se entrambe restituiscono una decisione non valida/`null` oppure scatta il timeout `DECISION_TIMEOUT_MS`, il ramo `if (!finalDecision)` esegue ora `eseguiCicloCinqueAgentiNVIDIA(task, [])` + `sintesiUnicaCinqueAgenti(...)` con `canale = 'nvidia-cinque-agenti'`, invece del precedente `fallback-db` muto (decisione deterministica opencode senza pareri).

Quando Zen risponde bene (Fase 1 o Fase 2 valida), il percorso è invariato (`canale = 'nemotron-120b'` / `'zen-nemotron'`, validazione esistente intatta).

### Modifica (riga ~774, prima del ramo `canale = 'fallback-db'`)

Prima:
```js
        if (!finalDecision) {
            const bestModel = await getBestActiveModel();
            decision = { modello_zen: ..., harness: 'opencode', ... };
            canale = 'fallback-db';
        }
```

Dopo:
```js
        if (!finalDecision) {
            // Fasi Zen fallite/tornate null o timeout (anche per rate limit):
            // ripiega sul ciclo 5 agenti NVIDIA invece del fallback-db muto.
            const opinioni = await eseguiCicloCinqueAgentiNVIDIA(task, []);
            decision = sintesiUnicaCinqueAgenti(task, opinioni, models, harnessRegistry);
            canale = 'nvidia-cinque-agenti';
        }
```

Il ciclo NVIDIA resta `for...of await` singolo su `NVIDIA_AGENTI` (5 agenti: architetto, critico, implementatore, revisore-sicurezza, verificatore), zero `Promise.all`, invariato.

---

## 2) DECISIONE VALIDA — `validateDecision` accetta il canale `nvidia-cinque-agenti`

`sintesiUnicaCinqueAgenti` emette `{ modello_zen: null, harness: 'nvidia-nemotron-120b', ciclo_5_agenti: true, agenti_nvidia: [...] }`, che `validateDecision` respingeva (`modello_zen` non tra i modelli Zen, `harness` non tra gli harness registrati).

`validateDecision` ora riconosce esplicitamente il canale, senza toccare gli altri canali:

```js
    // Canale nvidia-cinque-agenti: decisione sintetica del ciclo sequenziale
    // di 5 agenti NVIDIA Nemotron 120B (modello_zen: null, harness nvidia-cinque-agenti).
    if (decision.ciclo_5_agenti === true && Array.isArray(decision.agenti_nvidia)) {
        return typeof decision.harness === 'string'
            && typeof decision.personalita === 'string'
            && typeof decision.motivo === 'string';
    }
```

Controlli esistenti su `modello_zen`/`harness`/`skills`/`repos`/`personalita`/`motivo` per tutti gli altri canali rimangono identici. `decidiAmministratore` restituisce quindi una decisione accettata dal chiamante (`server.js:2475` legge `harness`, `modello_zen`, `personalita`, `motivo` senza validazione rigida) e `validateDecision` restituisce `true` per il canale NVIDIA.

---

## 3) PROVA SEQUENZIALE REALE — esito

### Prova A (live API NVIDIA)
Script che importa il modulo, forza il ramo zero-modelli (DB mocked a `[]`, cioè tutti i modelli Zen in rate limit/assenti) e chiama `decidiAmministratore` con la vera API NVIDIA (`https://integrate.api.nvidia.com/v1/chat/completions`, chiave da `~/.config/opencode/.nvidia_api_key`).

Esito:
- NVIDIA reachable (HTTP 200).
- `ciclo_5_agenti: true`, `harness: 'nvidia-nemotron-120b'`, `modello_zen: null`.
- 5 pareri ottenuti (architetto, critico, implementatore, revisore-sicurezza, verificatore) in circa 18s.
- Esecuzione per agente attraverso `for...of await` → zero parallelismo intrinseco al ciclo.

### Prova B (controllo ordine e timestamp, ciclo reale `eseguiCicloCinqueAgentiNVIDIA`)
Risposte NVIDIA simulate localmente (nessuna rete), marchi `agente N di 5`; il ciclo reale del modulo esegue le 5 chiamate una per volta.

Esito:
- `ordine agenti: [1,2,3,4,5]`
- `timestamp: ["2026-12-01T21:20:25.666Z","2026-12-01T21:20:25.672Z","2026-12-01T21:20:25.678Z","2026-12-01T21:20:25.685Z","2026-12-01T21:20:25.691Z"]` → strettamente crescenti.
- `fetch calls: 5`, mai sovrapposte.
- `validateDecision(decision, [], { harnesses: {} }): true`
- `motivo: "... [canale: nvidia-cinque-agenti]"`

### Esito complessivo
Prova superata: ciclo 5 agenti NVIDIA sequenziale, marcatori Agente 1..5 in ordine con timestamp crescenti, decisione coerente e accettata da `validateDecision`, zero parallelismo.

---

## 4) VINCOLI DI CONSEGNA

- `node --check backend/amministratore/amministratore.js`: **passa**.
- Porta 5000 / `backend/server.js`: non toccata, server non riavviato né fermato.
- Coda task, Code Mode/MCP, Handy: non toccati.
- Disco: solo `backend/amministratore/amministratore.js` modificato + questo report. Script di prova temporanei creati ed eliminati da `/tmp` (nessun file residuo nel repo).
- Test esistenti (`test/amministratore-cinque-agenti.test.js`, `test/amministratore-supervisione.test.js`): non modificati; le aggiunte a `validateDecision` sono additive (early-return solo per `ciclo_5_agenti === true`), gli altri canali invariati.
