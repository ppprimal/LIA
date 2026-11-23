# Miglioramenti A2 - Report

Data: 2026-11-23

## Modifiche apportate

### 1. backend/harness/runner.js + backend/harness/index.js
- **Endpoint**: `POST /api/harness/run`
- **Parametro opzionale**: `timeout_ms` (min 60000, max 1800000)
- **Comportamento**: Se fornito, ha precedenza sul `timeout_ms` del registry per quella singola run; senza parametro, comportamento invariato (usa `harness.timeout_ms` o default 300000)
- **Validazione**: Lancia errore se `timeout_ms` fuori range

### 2. backend/stage0/router.js
- **Funzione**: `choosePath()`
- **Modifica**: Quando `probabilita === null` (causato da N < 8), il motivo ora è esplicito: `"N < 8 fallback: probabilita non stimabile"` invece del generico `"N < 8, probabilita incerta"`
- **Nota**: `probabilita` rimane `null`, cambia solo il messaggio in `motivi`

### 3. schema-lia.html
- **Problema**: Etichette archi (`.edge-label`) illeggibili: testo scuro (`var(--muted)` = #555) su sfondo nero
- **Fix**: Testo bianco (`fill:#fff`) con stroke nero sottile (`stroke:#000;stroke-width:0.5px;paint-order:stroke fill`) per leggibilità su qualsiasi sfondo

## Verifiche

- ✅ `node --check` su file JS modificati: **PASS**
- ✅ `node --test test/harness-runner.test.js`: **16/16 PASS**
- ✅ `node --test test/stage0-router.test.js`: **19/19 PASS**

## Note
- Server **NON riavviato** come richiesto
- Test `runHarness: respects timeout` ora usa timeout valido (60000ms) → durata test ~60s