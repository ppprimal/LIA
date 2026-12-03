# Skill: Council Zen (adattata da karpathy-llm-council-skill)

**Fonte originale:** https://github.com/hercialvitalis21/karpathy-llm-council-skill (SKILL.md)

## Panoramica

Implementa un consiglio di modelli LLM (Council Zen) per decisioni architetturali, debugging e tradeoff. Basato sulla skill "Karpathy LLM Council" con adattamenti per l'infrastruttura LIA (modelli OpenCode Zen, DB SQLite, gate deterministici Tier 0).

---

## Architettura a 3 Livelli

| Tier | Ruolo | Trigger | Output |
|------|-------|---------|--------|
| **Tier 0** | Gate deterministici (test, exit code, pixel diff) | Sempre primo | Pass/Fail immediato, nessun LLM |
| **Tier 1** | **Council Zen** (`consiglioZen`) | Tier 0 non decisivo | `{ posizioni, ranking, consenso (0-1), dossier }` max ~6000 token |
| **Tier 2** | **Giudice Muse** (`giudiceMuse`) | Gate `deveCoinvolgereGiudice` | Decisone finale + motivo + eventuale ribaltamento |

---

## Funzioni Esportate (council.js)

| Funzione | Descrizione |
|----------|-------------|
| `consiglioZen({ domanda, contesto, tipoDomanda, tier0Facts })` | Esegue Council completo (Stage 1 parallelo + Stage 2 ranking anonimo) |
| `deveCoinvolgereGiudice({ consenso, stakes, id })` | Gate booleano per decidere se coinvolgere il giudice |
| `LENTI_PER_TIPO` | Oggetto costante con lenti per tipo domanda |
| `MAX_DOSSIER_TOKENS` | Costante 6000 (limite dossier) |

---

## Lenti per Tipo Domanda (`LENTI_PER_TIPO`)

### `architettura` (default)
| Lente | Descrizione |
|-------|-------------|
| `first-principles` | Scomponi il problema in verità fondamentali, evita assunzioni |
| `rischio-operativo` | Valuta impatto produzione, rollback, osservabilità, on-call |
| `semplicita` | Cerca la soluzione più semplice che funziona (YAGNI), evita over-engineering |
| `attacco-premessa` | Metti in discussione la premessa del task: serve davvero? Esiste alternativa radicale? |

### `debugging`
| Lente | Descrizione |
|-------|-------------|
| `ipotesi-causa-radice` | Formula ipotesi falsificabili, cerca evidence contro non a favore |
| `bisect-minimo` | Isola il cambiamento minimo che riproduce il bug |
| `strumentazione` | Cosa manca nei log/metriche per diagnosticare senza indovinare? |
| `regressione-silenziosa` | Controlla se il bug era latente e cosa ha cambiato il trigger |

### `tradeoff`
| Lente | Descrizione |
|-------|-------------|
| `latency-vs-throughput` | Ottimizzi per latenza coda o throughput picco? Quantifica entrambi |
| `consistenza-vs-disponibilita` | CAP theorem: cosa sacrifichi? Strong/eventual consistency, read/write availability |
| `costo-vs-prestazioni` | $/request, $/GB, scaling lineare? Mostra numeri |
| `manutenibilita-vs-velocita` | Technical debt esplicito: quanto costa dopo 6 mesi? |

---

## Regole Fondamentali

### 1. Indipendenza (Stage 1)
- Ogni seggio riceve **la stessa domanda verbatim** + la propria lente
- I membri **NON sanno degli altri seggi** (nessun contesto condiviso)
- Chiamate **parallele** via harness `opencode` per evitare contaminazione sequenziale

### 2. Anonimato (Stage 2 + Dossier)
- Nel prompt di Stage 2 le risposte sono etichettate solo come **Response A, B, C...**
- **MAI** nomi modello, provider, o identificativi nel dossier o nei prompt
- Il Giudice Muse riceve **solo il dossier anonimo**
- L'anonimizzazione avviene in `anonymizeResponses()` prima di Stage 2

### 3. Attacco alla Premessa
- **Un seggio** (lente `attacco-premessa` per architettura, o equivalente) ha il mandato esplicito di mettere in discussione la domanda stessa
- Questo previene XY problem e over-engineering su premesse false

### 4. Dimensione Dossier (Cap 6000 token)
- Il dossier finale viene troncato a `MAX_DOSSIER_TOKENS = 6000` token (~21000 caratteri)
- Funzione `truncateToTokenLimit(text, maxTokens)` usa ~3.5 char/token
- Include: domanda, contesto, tipo, fatti Tier 0, posizioni seggi, ranking, giustificazioni, risposte complete (per conteggio token)

---

## Flusso Council Zen

```
consiglioZen({ domanda, contesto, tipoDomanda, tier0Facts })
    │
    ├─► getActiveModelsWithRotation() → modelli Zen ATTIVI da DB (rotazione, max 8)
    │
    ├─► selectSeggi(models, tipoDomanda, 4) → 3-4 seggi con lenti diverse
    │       (rotazione modelli, no duplicati, lenti per tipo)
    │
    ├─► Stage 1: PARALLELO
    │       ∀ seggio: buildStage1Prompt() → callZenModel() → response
    │       Prompt: "Sei Seggio N. Lente: X. DOMANDA (verbatim). CONTESTO."
    │
    ├─► Filtra risposte di successo
    │
    ├─► anonymizeResponses() → Response A, B, C...
    │
    ├─► Stage 2: buildStage2Prompt() → callRankingModel()
    │       Prompt: "Valutatore neutro. Ranking Response A/B/C. Criteri: correttezza, completezza, aderenza lente, actionability."
    │
    ├─► calculateConsensus(rankings) → 0-1 (accordo posizionale pairwise)
    │
    ├─► buildDossier() → troncato a 6000 token
    │
    └─► Return { posizioni, ranking, consenso, dossier, errore? }
```

---

## Gate Giudice Muse: `deveCoinvolgereGiudice`

Il giudice viene chiamato **SOLO** se **ALMENO UNA** condizione è vera:

```javascript
function deveCoinvolgereGiudice({ consenso, stakes, id }) {
    if (consenso === null || consenso === undefined) return true;  // Tier 0 non decisivo
    if (consenso < 0.6) return true;                              // Basso accordo
    if (stakes === 'alta') return true;                           // Operazioni distruttive/architetturali
    if (id !== undefined && id !== null) {                        // Audit 10% deterministico
        const hash = crypto.createHash('md5').update(String(id)).digest('hex');
        const sample = parseInt(hash.slice(0, 8), 16) % 10;
        if (sample === 0) return true;
    }
    return false;  // Altrimenti: vale esito council
}
```

### Casi d'uso `stakes === 'alta'`
- Operazioni distruttive (delete, drop, truncate, wipe)
- Scelte architetturali irreversibili (migrazione DB, cambio framework, API breaking)
- Cancellazioni dati/utenti
- Deploy produzione con rischio rollback complesso
- Modifiche sicurezza/auth/pagamenti

---

## Fallback e Fail-Closed

| Scenario | Comportamento |
|----------|---------------|
| Nessun modello Zen attivo | Fallback API NVIDIA (canale esistente `amministratore.js`) |
| Tutti i modelli Zen falliti (timeout/error) | Fallback NVIDIA |
| NVIDIA anche non disponibile | **Fail-closed**: `{ consenso: null, errore }`, dossier vuoto |
| Stage 2 ranking fallito | Consenso = 0, ranking = ordine alfabetico A/B/C |

---

## Logging e Persistenza

### Tabella `supervisioni` (estesa)
| Colonna | Tipo | Descrizione |
|---------|------|-------------|
| `tier` | TEXT | `'council'` \| `'giudice'` |
| `token_stimati` | INTEGER | `Math.ceil(dossier.length / 3.5)` |
| `esito_finale` | TEXT | `'council'` \| `'giudice'` |

### File `decisions.jsonl`
Ogni riga: JSON con `timestamp`, `id`, `type` ('council'|'giudice'), `tier`, `domanda`, `tipoDomanda`, `posizioni`, `ranking`, `consenso`, `token_stimati`, `esito_finale`

---

## Integrazione con `supervisioneAttiva` (worker NVIDIA)

```javascript
// In amministratore.js - supervisioneAttiva()
const { consiglioZen, deveCoinvolgereGiudice, giudiceMuse } = require('./council');

async function supervisioneAttiva(task, esito, ...) {
    // Tier 0 gate deterministici già eseguiti
    if (tier0Decisivo) return { azione: 'accetta', tier: 0 };

    // Tier 1: Council Zen
    const council = await consiglioZen({
        domanda: `Valuta esito supervisione: ${task}`,
        contesto: `Esito: ${esito}. Azione proposta: ${azione}`,
        tipoDomanda: 'debugging',  // o 'architettura'/'tradeoff'
        tier0Facts: tier0Facts
    });

    // Gate Giudice
    if (deveCoinvolgereGiudice({ 
        consenso: council.consenso, 
        stakes: calcolaStakes(task), 
        id: taskId 
    })) {
        const giudice = await giudiceMuse({ dossier: council.dossier });
        await registraDecisioneGiudice({ ... });
        return { azione: giudice.decisione, tier: 2, ribaltato: giudice.ribalta_council };
    }

    // Tier 1 sufficiente
    await registraDecisioneCouncil({ ... });
    return { azione: council.ranking[0], tier: 1 };
}
```

---

## Configurazione Modelli Zen (DB `amministratore.sqlite3`)

Tabella `modelli_zen`:
- `nome` (es. `qwen2.5-coder:3b`, `deepseek-coder:6.7b`, `codellama:7b`)
- `provider` (`ollama`, `lmstudio`, `vllm`)
- `attivo` (1/0)
- `rate_limited` (1/0 auto-aggiornato da probe)
- `latenza_ms_media`, `successi`, `fallimenti` (per rotazione pesata)

Tabella `personalita` (join su `modello`):
- `punti_forza`, `punti_deboli`, `task_ideali`, `note`

---

## Esempio Uso Diretto

```javascript
const { consiglioZen, deveCoinvolgereGiudice, giudiceMuse } = require('./council');

const result = await consiglioZen({
    domanda: 'Dovremmo migrare da SQLite a PostgreSQL per il vault?',
    contesto: 'Attuale: 2M record, 50GB, query complesse lente. Team: 3 dev.',
    tipoDomanda: 'architettura',
    tier0Facts: 'SQLite: no concurrent writes, no stored procs. Postgres: +ops overhead.'
});

console.log('Consenso:', (result.consenso * 100).toFixed(1) + '%');
console.log('Ranking:', result.ranking.join(' > '));
console.log('Dossier (truncated):', result.dossier.slice(0, 500));

if (deveCoinvolgereGiudice({ consenso: result.consenso, stakes: 'alta', id: 'migrate-001' })) {
    const giudice = await giudiceMuse({ dossier: result.dossier });
    console.log('Giudice:', giudice.decisione);
}
```

---

## Dipendenze

- `sqlite3` (già in package.json)
- `opencode` CLI (harness per chiamate modelli Zen)
- `amministratore.js` per `readAiderConfig()`, fallback NVIDIA

---

## Note Implementative

1. **Timeout**: `ZEN_TIMEOUT_MS = 120000` (2 min per chiamata modello)
2. **Concorrenza**: `MAX_CONCURRENT_SEGGI = 4` (controllato da `selectSeggi`)
3. **Rotazione**: Ordine per `successi DESC, latenza_ms_media ASC` per preferire modelli affidabili/veloci
4. **Anonimizzazione**: `String.fromCharCode(65 + i)` → A, B, C, D...
5. **Consenso**: Calcolato su accordo posizionale pairwise tra ranking (Kendall tau semplificato)
6. **Dossier**: Include risposte complete ANONIME in coda per conteggio token accurato