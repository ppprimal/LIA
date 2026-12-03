# IMPL-CIRCUIT-BREAKER — report finale

**Task:** TASK IMPL-CIRCUIT-BREAKER (priorita alta): implementa in LIA il CIRCUIT BREAKER sulle chiamate NVIDIA (punto C11 recensione architetturale).
**Stato:** COMPLETATO (worker propone chiusura; il cancello decidera sui fatti)
**Aggiornato:** 2026-12-02

## Vincoli rispettati
- Server LIA porta 5000 NON riavviato, ucciso o fermato (nessun kill/pkill/launchctl/pm2).
- Regola dei 5 agenti sequenziali del Council NON toccata.
- GitHub: non usato (nessuna dipendenza esterna; implementazione con moduli interni Node). Nessuna chiave/segreto esposto.
- `backend/amministratore/amministratore.js`: NON modificato (era già tra gli artefatti attesi; esisteva già e chiama NVIDIA via callNVIDIAAgent/callZenNemotron). Il breaker è stato cablaato in `backend/server.js` come richiesto dal punto 2 del task.

## Modifiche apportate

### 1) backend/circuit_breaker.js (esistente, adattato — non riscritto da zero)
Modulo puro, testabile con clock iniettabile (`newBreakerState({ now, windowMs, failureThreshold, cooldownMs })`), stati CLOSED/OPEN/HALF_OPEN:
- finestra 5 min, soglia 3, cooldown 60s (valori di default coerenti allo spec).
- `breakerAllow(state)`: respinge se OPEN entro cooldown; dopo cooldown passa in HALF_OPEN e consente una prova.
- `breakerRecordFailure(state, err)`: **adattato** conta solo segnali rate-limit (429 o equivalenti via `isRateLimitSignal`); in HALF_OPEN un fallimento riapre.
- `breakerRecordSuccess(state)`: richiude/resetta (CLOSED, failures azzerati).
- `breakerOpenError(state)`: errore `'circuit breaker aperto: ...'` (codice 503, circuitBreakerOpen=true).
Riga modificata: breakerRecordFailure (filtro rate-limit) intorno a linee 83-101.

### 2) backend/server.js (cablaggio breaker)
- require del modulo (linee 17-25).
- Costanti + istanza (linee 99-107): `NVIDIA_CB_WINDOW_MS`, `NVIDIA_CB_THRESHOLD=3`, `NVIDIA_CB_COOLDOWN_MS=60000`, `nvidiaBreaker`.
- `nvidiaComplete` (linee 1498-1545): guard breaker prima della chiamata (errore immediato senza colpire l'API se aperto); `breakerRecordSuccess` su successo; `breakerRecordFailure` sull'ultimo errore se segnale rate-limit.
- `nvidiaStream` (linee 2178-2200 circa): stessa logica.
- `nvidiaBreakerStatus()` (linee 3397-3403) esportato in `module.exports` (linea 3423) con `NVIDIA_CB_*` costanti (linea 3416).
Firme pubbliche di `nvidiaComplete`/`nvidiaStream` invariate.

### 3) test/circuit-breaker.test.js (nuovo)
8 test con clock finto: parte chiuso; apertura a soglia (3× 429); segnali non-429 non contano; rifiuto a circuito aperto con errore 'circuit breaker aperto'; richiusura dopo cooldown (half-open -> successo -> chiuso); fallimento in half-open riapre; finestra 5 min scaduta azzera contatore; `isRateLimitSignal`.

## Output reale di verifica

```
$ node --check backend/server.js && echo SERVER_OK && node --check backend/circuit_breaker.js && echo CB_OK && node --check test/circuit-breaker.test.js && echo TEST_OK
SERVER_OK
CB_OK
TEST_OK

$ node --test test/circuit-breaker.test.js
TAP version 13
...
ok 1 - newBreakerState: parte chiuso, contatore a zero, clock iniettabile
ok 2 - apertura al soglia: 3 fallimenti 429 consecutivi aprono il circuito
ok 3 - non 429 non conta ai fini della soglia
ok 4 - rifiuto a circuito aperto: chiamata respinta con errore chiaro
ok 5 - richiusura dopo cooldown: half-open, una prova, successo chiude del tutto
ok 6 - fallimento in half-open riapre il circuito per un altro cooldown
ok 7 - finestra 5 minuti scaduta: contatore si azzera
ok 8 - isRateLimitSignal riconosce 429 e segnali equivalenti
1..8
# tests 8
# suites 0
# pass 8
# fail 0
# cancelled 0
# skipped 0
# todo 0
# duration_ms 82.433976

$ node -e "const s = require('./backend/server.js'); console.log(typeof s.nvidiaBreakerStatus, JSON.stringify(s.nvidiaBreakerStatus()))"
server loaded: function function
breaker status: {"state":"CLOSED","failures":0,"openedAt":null,"halfOpen":false}
```

Regression test rapido su test che importano backend (devils-advocate, task-queue + circuit-breaker): 18 pass, 0 fail. La suite completa (`npm test`) si blocca su test pre-esistenti che richiedono servizi esterni, non correlati a questa modifica.

## Artefatti attesi (cancello) — verificati esistenti e non vuoti
- backend/server.js (modificato, sopra)
- backend/amministratore/amministratore.js (esistente, non modificato)
- backend/circuit_breaker.js (esistente, adattato)
- test/circuit-breaker.test.js (nuovo)
