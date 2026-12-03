'use strict';
const { test } = require('node:test');
const assert = require('node:assert');
const cb = require('../backend/circuit_breaker');

function clockAt(start) {
  let t = start;
  return { now: () => t, advance: ms => { t += ms; } };
}

function err429() {
  const e = new Error('NVIDIA API 429 - troppe richieste');
  e.status = 429;
  return e;
}

function errNet() {
  return new Error('fetch network error: connect ECONNREFUSED');
}

function err5xx() {
  const e = new Error('NVIDIA API 503');
  e.status = 503;
  return e;
}

test('newBreakerState: parte chiuso, contatore a zero, clock iniettabile', () => {
  const clk = clockAt(1000);
  const s = cb.newBreakerState({ now: clk.now, windowMs: 5 * 60 * 1000, failureThreshold: 3, cooldownMs: 60 * 1000 });
  assert.strictEqual(s.state, 'CLOSED');
  assert.strictEqual(s.failures, 0);
  assert.strictEqual(cb.breakerAllow(s), true);
});

test('apertura al soglia: 3 fallimenti 429 consecutivi aprono il circuito', () => {
  const clk = clockAt(1000);
  const s = cb.newBreakerState({ now: clk.now, failureThreshold: 3, cooldownMs: 60 * 1000 });
  cb.breakerRecordFailure(s, err429());
  cb.breakerRecordFailure(s, err429());
  assert.strictEqual(s.state, 'CLOSED');
  assert.strictEqual(s.failures, 2);
  const opened = cb.breakerRecordFailure(s, err429());
  assert.strictEqual(opened.opened, true);
  assert.strictEqual(s.state, 'OPEN');
  assert.ok(s.openedAt);
  assert.strictEqual(cb.breakerAllow(s), false); // ancora dentro cooldown
});

test('non 429 non conta ai fini della soglia', () => {
  const clk = clockAt(1000);
  const s = cb.newBreakerState({ now: clk.now, failureThreshold: 3 });
  cb.breakerRecordFailure(s, errNet());
  cb.breakerRecordFailure(s, err5xx());
  cb.breakerRecordFailure(s, errNet());
  assert.strictEqual(s.state, 'CLOSED');
  assert.strictEqual(s.failures, 0);
});

test('rifiuto a circuito aperto: chiamata respinta con errore chiaro', () => {
  const clk = clockAt(1000);
  const s = cb.newBreakerState({ now: clk.now, failureThreshold: 1, cooldownMs: 60 * 1000 });
  cb.breakerRecordFailure(s, err429()); // apre subito (soglia 1)
  assert.strictEqual(cb.breakerAllow(s), false);
  const err = cb.breakerOpenError(s);
  assert.match(err.message, /circuit breaker aperto/i);
  assert.strictEqual(err.circuitBreakerOpen, true);
  assert.strictEqual(err.status, 503);
});

test('richiusura dopo cooldown: half-open, una prova, successo chiude del tutto', () => {
  const clk = clockAt(1000);
  const s = cb.newBreakerState({ now: clk.now, failureThreshold: 1, cooldownMs: 60 * 1000 });
  cb.breakerRecordFailure(s, err429()); // aperto fino al 61000
  assert.strictEqual(cb.breakerAllow(s), false);
  // passato il cooldown: half-open, prova ammessa
  clk.advance(60 * 1000);
  assert.strictEqual(cb.breakerAllow(s), true);
  assert.strictEqual(s.state, 'HALF_OPEN');
  // prova riuscita -> chiuso del tutto, contatore azzerato
  cb.breakerRecordSuccess(s);
  assert.strictEqual(s.state, 'CLOSED');
  assert.strictEqual(s.failures, 0);
});

test('fallimento in half-open riapre il circuito per un altro cooldown', () => {
  const clk = clockAt(1000);
  const s = cb.newBreakerState({ now: clk.now, failureThreshold: 1, cooldownMs: 60 * 1000 });
  cb.breakerRecordFailure(s, err429());
  clk.advance(60 * 1000);
  assert.strictEqual(cb.breakerAllow(s), true); // half-open
  cb.breakerRecordFailure(s, err429()); // prova di controllo fallita
  assert.strictEqual(s.state, 'OPEN');
  assert.strictEqual(cb.breakerAllow(s), false);
});

test('finestra 5 minuti scaduta: contatore si azzera', () => {
  const clk = clockAt(1000);
  const s = cb.newBreakerState({ now: clk.now, windowMs: 100, failureThreshold: 2, cooldownMs: 60 * 1000 });
  cb.breakerRecordFailure(s, err429());
  assert.strictEqual(s.failures, 1);
  clk.advance(200); // finestra scaduta
  cb.breakerRecordFailure(s, err429());
  assert.strictEqual(s.state, 'CLOSED');
  assert.strictEqual(s.failures, 1);
});

test('isRateLimitSignal riconosce 429 e segnali equivalenti', () => {
  assert.strictEqual(cb.isRateLimitSignal(429, 'NVIDIA API 429'), true);
  assert.strictEqual(cb.isRateLimitSignal(200, 'ok'), false);
  assert.strictEqual(cb.isRateLimitSignal(429, 'too many requests'), true);
  assert.strictEqual(cb.isRateLimitSignal(429, 'rate limit exceeded'), true);
  assert.strictEqual(cb.isRateLimitSignal(429, 'quota esaurita'), true);
  assert.strictEqual(cb.isRateLimitSignal(undefined, 'fetch network error'), false);
  assert.strictEqual(cb.isRateLimitSignal(null, ''), false);
});
