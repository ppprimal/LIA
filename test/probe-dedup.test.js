const test = require('node:test');
const assert = require('node:assert');
const os = require('os');
const path = require('path');
const {
  PROBE_WINDOW_MS,
  PROBE_COOLDOWN_MS,
  isProbeTask,
  taskWordCount,
  dedupKey,
  shouldSkipProbe,
  recordProbeOutcome,
  resetProbeDedup
} = require('../backend/amministratore/probe_dedup');

process.env.LIA_PROBE_DEDUP_STATE = path.join(os.tmpdir(), 'lia_probe_dedup_test_' + Date.now() + '_' + Math.random().toString(36).slice(2, 8) + '.jsonl');

test('isProbeTask: rileva prompt brevi banali di probe/smoke-test', () => {
  assert.equal(isProbeTask('rispondi solo ciao'), true);
  assert.equal(isProbeTask('prova a rispondere ora'), true);
  assert.equal(isProbeTask('check se il modello opencode e attivo'), true);
  assert.equal(isProbeTask('quanto sei'), true);
  assert.equal(isProbeTask('sei l agente rispondi solo s'), true);
});

test('isProbeTask: non rileva task reali con azione o lunghi prompt', () => {
  assert.equal(isProbeTask('crea un sito web per la landing'), false);
  assert.equal(isProbeTask('fix il bug del login in auth.js'), false);
  assert.equal(isProbeTask('Leggi il brief in /Users/apple/Desktop/LIA/.handoffs/FIX-PROBE-DEDUP-brief.md ed eseguilo alla lettera'), false);
});

test('isProbeTask: conta parole della normalizzazione', () => {
  assert.equal(taskWordCount('Rispondi Solo Ciao!'), 3);
});

test('probe dedup: secondo probe identico entro finestra viene saltato e riusa esito ok', () => {
  resetProbeDedup();
  let first = shouldSkipProbe('rispondi solo ciao', { harness: 'claude', model: 'muse-wonder' });
  assert.equal(first.skip, false, 'nessun esito registrato -> non skip');

  const rec = recordProbeOutcome('rispondi solo ciao', { harness: 'claude', model: 'muse-wonder', ok: true, response: 'ciao', now: 1000000 });
  assert.equal(rec.recorded, true);
  assert.equal(rec.entry.outcome, 'ok');

  const second = shouldSkipProbe('rispondi solo ciao', { harness: 'claude', model: 'muse-wonder', now: 1000000 + 60 * 1000 });
  assert.equal(second.skip, true, 'secondo probe identico entro 30 min -> skip');
  assert.equal(second.savedOutcome.outcome, 'ok');
  assert.equal(second.savedOutcome.response, 'ciao');

  const afterWindow = shouldSkipProbe('rispondi solo ciao', { harness: 'claude', model: 'muse-wonder', now: 1000000 + PROBE_WINDOW_MS + 1000 });
  assert.equal(afterWindow.skip, false, 'oltre la finestra di 30 min -> nuovo probe');
});

test('probe dedup: dopo esito negativo il canale va in cooldown e il probe non spawna', () => {
  resetProbeDedup();
  const neg = recordProbeOutcome('prova a rispondere ora', { harness: 'opencode', model: 'nvidia/nemotron-3.5-super-vl-120b-a12b', ok: false, response: '', now: 2000000 });
  assert.equal(neg.entry.outcome, 'ko');
  assert.ok(neg.entry.blocked_until > 2000000, 'esito negativo -> blocked_until = now + cooldown');

  const duringCooldown = shouldSkipProbe('prova a rispondere ora', { harness: 'opencode', model: 'nvidia/nemotron-3.5-super-vl-120b-a12b', now: 2000000 + 1000 });
  assert.equal(duringCooldown.skip, true, 'prova identica durante cooldown -> skip (no spawn)');
  assert.equal(duringCooldown.reason, 'probe_dedup: cooldown attivo dopo esito negativo');

  const afterCooldown = shouldSkipProbe('prova a rispondere ora', { harness: 'opencode', model: 'nvidia/nemotron-3.5-super-vl-120b-a12b', now: 2000000 + PROBE_COOLDOWN_MS + 1000 });
  assert.equal(afterCooldown.skip, false, 'dopo il cooldown scaduto -> nuovo tentativo');
});

test('probe dedup: chiave harness/modello, con riuso cross-harness post-fallback', () => {
  resetProbeDedup();
  recordProbeOutcome('quanto sei', { harness: 'claude', model: 'muse-wonder', ok: true, response: 'io sono LIA', now: 3000000 });
  const sameHarness = shouldSkipProbe('quanto sei', { harness: 'claude', model: 'muse-wonder', now: 3000000 + 1000 });
  assert.equal(sameHarness.skip, true);
  // L'harness previsto dal router puo differire dall'effettivo (fallback):
  // l'esito ok dello stesso probe entro finestra viene comunque riusato.
  const otherHarness = shouldSkipProbe('quanto sei', { harness: 'opencode', model: 'muse-wonder', now: 3000000 + 1000 });
  assert.equal(otherHarness.skip, true);
  // Task diverso: nessun riuso.
  const otherTask = shouldSkipProbe('rispondi solo ciao', { harness: 'opencode', model: 'muse-wonder', now: 3000000 + 1000 });
  assert.equal(otherTask.skip, false);
});

