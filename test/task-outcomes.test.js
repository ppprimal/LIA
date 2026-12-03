'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const server = require('../backend/server.js');
const { appendTaskOutcome, readLastTaskOutcome, buildTaskOutcome, OUTCOMES_FILE } = server;

function tempOutcomesFile() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'lia-task-outcomes-'));
  return path.join(dir, 'task_outcomes.jsonl');
}

test('OUTCOMES_FILE punta a database_vault/task_outcomes.jsonl', () => {
  assert.equal(OUTCOMES_FILE, path.join('/Users/apple/Desktop/LIA', 'database_vault', 'task_outcomes.jsonl'));
});

test('buildTaskOutcome include solo i campi presenti', () => {
  const completo = buildTaskOutcome({
    taskId: 'task_1', sessionId: 's1', stato: 'completed',
    timestamp: '2026-01-01T00:00:00.000Z', harness: 'opencode',
    modello: 'nvidia/nemotron-3.5-super-vl-120b-a12b',
    verificationMissing: ['database_vault/task_outcomes.jsonl'], durata: 420
  });
  assert.deepEqual(completo, {
    taskId: 'task_1', sessionId: 's1', stato: 'completed',
    timestamp: '2026-01-01T00:00:00.000Z', harness: 'opencode',
    modello: 'nvidia/nemotron-3.5-super-vl-120b-a12b',
    verificationMissing: ['database_vault/task_outcomes.jsonl'], durata: 420
  });
  const parziale = buildTaskOutcome({ taskId: 'task_2', sessionId: 's2', stato: 'failed' });
  assert.equal(parziale.harness, undefined);
  assert.equal(parziale.modello, undefined);
  assert.equal(parziale.verificationMissing, undefined);
  assert.equal(parziale.durata, undefined);
  assert.ok(parziale.timestamp);
});

test('appendTaskOutcome scrive righe JSONL valide su file temporaneo', () => {
  const file = tempOutcomesFile();
  try {
    assert.equal(fs.existsSync(file), false);
    const ok1 = appendTaskOutcome({ taskId: 'task_a', sessionId: 's1', stato: 'completed', timestamp: '2026-01-01T00:00:00.000Z', harness: 'opencode', durata: 100 }, file);
    const ok2 = appendTaskOutcome({ taskId: 'task_b', sessionId: 's1', stato: 'failed', timestamp: '2026-01-01T00:00:01.000Z', modello: 'nvidia/nemotron-3.5-super-vl-120b-a12b' }, file);
    assert.equal(ok1, true);
    assert.equal(ok2, true);
    assert.equal(fs.existsSync(file), true);
    const raw = fs.readFileSync(file, 'utf8').trim().split('\n');
    assert.equal(raw.length, 2);
    const r1 = JSON.parse(raw[0]);
    const r2 = JSON.parse(raw[1]);
    assert.equal(r1.taskId, 'task_a');
    assert.equal(r1.stato, 'completed');
    assert.equal(r2.taskId, 'task_b');
    assert.equal(r2.stato, 'failed');
    assert.equal(r1.modello, undefined);
    assert.equal(r2.durata, undefined);
    assert.ok(r1.timestamp);
    assert.ok(r2.timestamp);
  } finally {
    fs.rmSync(path.dirname(file), { recursive: true, force: true });
  }
});

test('readLastTaskOutcome legge l ultimo esito per taskId', () => {
  const file = tempOutcomesFile();
  try {
    assert.equal(readLastTaskOutcome('task_x', file), null);
    assert.equal(readLastTaskOutcome('task_y', path.join(path.dirname(file), 'non-esiste.jsonl')), null);

    appendTaskOutcome({ taskId: 'task_1', sessionId: 's1', stato: 'completed', harness: 'opencode', durata: 420 }, file);
    appendTaskOutcome({ taskId: 'task_2', sessionId: 's1', stato: 'failed', harness: 'aider' }, file);
    appendTaskOutcome({ taskId: 'task_1', sessionId: 's1', stato: 'failed', harness: 'opencode', durata: 900 }, file);

    const last = readLastTaskOutcome('task_1', file);
    assert.equal(last.taskId, 'task_1');
    assert.equal(last.stato, 'failed'); // ultima riga vince
    assert.equal(last.durata, 900);
    assert.equal(last.sessionId, 's1');
    assert.equal(last.modello, undefined);

    const last2 = readLastTaskOutcome('task_2', file);
    assert.equal(last2.stato, 'failed');
    assert.equal(last2.harness, 'aider');

    assert.equal(readLastTaskOutcome('task_inesistente', file), null);
  } finally {
    fs.rmSync(path.dirname(file), { recursive: true, force: true });
  }
});
