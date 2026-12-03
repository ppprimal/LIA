// ---------------------------------------------------------------------------
// backend/circuit_breaker.js
// Circuit breaker per chiamate NVIDIA (punto C11 recensione architetturale).
//
// Stati:
//   CLOSED   -> normale: conta fallimenti consecutivi (429 / segnali equivalenti).
//   OPEN     -> respinte subito, errore 'circuit breaker aperto', senza colpire l'API.
//   HALF_OPEN -> dopo cooldown, una sola prova: successo => CLOSED, fallimento => riapri.
//
// Parametri:
//   windowMs        finestra temporale per contare i fallimenti (default 5 min)
//   failureThreshold soglia di apertura (default 3 fallimenti consecutivi)
//   cooldownMs      tempo di apertura prima di passare a HALF_OPEN (default 60s)
//   now             clock iniettabile (default Date.now) per test deterministici
//
// Esporta:
//   createCircuitBreaker(options)  -> oggetto con metodi (per test con clock finto)
//   newBreakerState(options?)      -> oggetto stato (per uso in server.js)
//   breakerAllow(state)            -> true se la chiamata puo' procedere
//   breakerRecordSuccess(state)    -> registra successo, restituisce { state }
//   breakerRecordFailure(state, err)-> registra fallimento, restituisce { opened, state }
//   breakerOpenError(state)        -> Errore 'circuit breaker aperto'
//   isRateLimitSignal(status, message)-> true se HTTP 429 o segnale equivalente
//
// Tutte le funzioni sono pure e testabili con clock iniettabile.
// ---------------------------------------------------------------------------

const DEFAULT_WINDOW_MS = 5 * 60 * 1000;      // 5 minuti
const DEFAULT_FAILURE_THRESHOLD = 3;          // soglia di apertura
const DEFAULT_COOLDOWN_MS = 60 * 1000;        // 60 secondi

function defaultNow() { return Date.now(); }

function newBreakerState(options = {}) {
  const now = options.now || defaultNow;
  const windowMs = Number(options.windowMs || DEFAULT_WINDOW_MS);
  const failureThreshold = Number(options.failureThreshold || DEFAULT_FAILURE_THRESHOLD);
  const cooldownMs = Number(options.cooldownMs || DEFAULT_COOLDOWN_MS);
  const t = now();
  return {
    state: 'CLOSED',        // CLOSED | OPEN | HALF_OPEN
    failures: 0,
    windowStart: t,
    openedAt: null,
    halfOpenAttempts: 0,
    now,
    windowMs,
    failureThreshold,
    cooldownMs,
  };
}

function resetWindow(state) {
  state.failures = 0;
  state.windowStart = state.now();
}

function isWindowExpired(state) {
  return state.now() - state.windowStart >= state.windowMs;
}

// true se la prossima chiamata puo' procedere.
function breakerAllow(state) {
  const t = state.now();
  if (state.state === 'OPEN') {
    if (state.openedAt && t - state.openedAt >= state.cooldownMs) {
      state.state = 'HALF_OPEN';
      state.halfOpenAttempts = 0;
      return true;
    }
    return false;
  }
  if (state.state === 'HALF_OPEN') {
    return state.halfOpenAttempts === 0;
  }
  // CLOSED
  if (isWindowExpired(state)) resetWindow(state);
  return true;
}

// Registra un fallimento (es. HTTP 429 o errore retryable).
// Restituisce { opened: boolean, state }.
function breakerRecordFailure(state, err) {
  const t = state.now();
  if (state.state === 'HALF_OPEN') {
    state.state = 'OPEN';
    state.openedAt = t;
    state.halfOpenAttempts = 0;
    state.failures = 0;
    return { opened: true, state };
  }
  // CLOSED: conta solo segnali di rate-limit (429 o equivalenti)
  if (isWindowExpired(state)) resetWindow(state);
  if (!isRateLimitSignal(err.status, err.message)) return { opened: false, state };
  state.failures += 1;
  if (state.failures >= state.failureThreshold) {
    state.state = 'OPEN';
    state.openedAt = t;
    return { opened: true, state };
  }
  return { opened: false, state };
}

// Registra un successo: richiude/resetta il breaker.
function breakerRecordSuccess(state) {
  if (state.state === 'HALF_OPEN') {
    state.state = 'CLOSED';
    state.failures = 0;
    state.halfOpenAttempts = 0;
    state.windowStart = state.now();
    return { state: 'CLOSED' };
  }
  if (state.state === 'CLOSED') {
    state.failures = 0;
    if (isWindowExpired(state)) resetWindow(state);
  }
  return { state: state.state };
}

// Errore restituito quando il circuito e' aperto: chiamata respinta subito.
function breakerOpenError(state) {
  const err = new Error('circuit breaker aperto: chiamate NVIDIA temporaneamente sospese (rate limit persistente)');
  err.circuitBreakerOpen = true;
  err.status = 503;
  err.retryable = false;
  return err;
}

// true se HTTP 429 o segnale di rate limit equivalente.
function isRateLimitSignal(status, message) {
  const s = Number(status);
  if (Number.isFinite(s) && s === 429) return true;
  const msg = String(message == null ? '' : message).toLowerCase();
  return /rate\s*[-_]?limit|429|too many|quota (esaurita|superata)|limite (di |delle )?richieste/.test(msg);
}

// Oggetto con metodi (utile per test con clock iniettabile).
function createCircuitBreaker(options = {}) {
  const state = newBreakerState(options);
  return {
    canProceed: () => breakerAllow(state),
    recordFailure: (err) => breakerRecordFailure(state, err),
    recordSuccess: () => breakerRecordSuccess(state),
    openError: () => breakerOpenError(state),
    getState: () => state.state,
    getFailures: () => state.failures,
  };
}

module.exports = {
  createCircuitBreaker,
  newBreakerState,
  breakerAllow,
  breakerRecordSuccess,
  breakerRecordFailure,
  breakerOpenError,
  isRateLimitSignal,
  DEFAULT_WINDOW_MS,
  DEFAULT_FAILURE_THRESHOLD,
  DEFAULT_COOLDOWN_MS,
};
