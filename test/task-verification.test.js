const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');
const {
  isActionTask,
  extractRequestedOutputPaths,
  verifyRequestedOutputs,
  deriveTaskStatus,
} = require('../backend/task_verification');

test('isActionTask: positivi per task d azione', () => {
  assert.strictEqual(isActionTask('crea il file /tmp/report.md con il riepilogo'), true);
  assert.strictEqual(isActionTask('scrivi un report sulle vendite'), true);
  assert.strictEqual(isActionTask('implementa la funzione di login'), true);
  assert.strictEqual(isActionTask('esegui il comando ls nella cartella'), true);
  assert.strictEqual(isActionTask('cerca su GitHub librerie per grafi e confrontale'), true);
  assert.strictEqual(isActionTask('salva il risultato in /tmp/out.json'), true);
  assert.strictEqual(isActionTask('modifica backend/server.js per correggere il bug'), true);
});

test('isActionTask: negativi per chat semplice', () => {
  assert.strictEqual(isActionTask('ciao, come stai?'), false);
  assert.strictEqual(isActionTask('che ore sono?'), false);
  assert.strictEqual(isActionTask('spiegami cos e un grafo in parole simple'), false);
  assert.strictEqual(isActionTask('cosa significa idempotente?'), false);
  assert.strictEqual(isActionTask(''), false);
  assert.strictEqual(isActionTask(null), false);
  assert.strictEqual(isActionTask(undefined), false);
});

test('extractRequestedOutputPaths: crea/scrivi con path assoluto', () => {
  assert.deepStrictEqual(
    extractRequestedOutputPaths('crea il file /tmp/report.md con il riepilogo'),
    ['/tmp/report.md']
  );
  assert.deepStrictEqual(
    extractRequestedOutputPaths('scrivi il report in /Users/apple/Desktop/LIA/.handoffs/out.md e salvalo'),
    ['/Users/apple/Desktop/LIA/.handoffs/out.md']
  );
  assert.deepStrictEqual(
    extractRequestedOutputPaths('genera un file di output: `/tmp/dati.json`.'),
    ['/tmp/dati.json']
  );
  assert.deepStrictEqual(
    extractRequestedOutputPaths('salva il risultato in /tmp/a.txt e crea anche /tmp/b.md'),
    ['/tmp/a.txt', '/tmp/b.md']
  );
});

test('extractRequestedOutputPaths: nessun path su task testuale o citazioni generiche', () => {
  assert.deepStrictEqual(extractRequestedOutputPaths('spiegami come funziona /tmp/report.md'), []);
  assert.deepStrictEqual(extractRequestedOutputPaths('il file /etc/hosts esiste sul sistema?'), []);
  assert.deepStrictEqual(extractRequestedOutputPaths('crea un report sulle vendite'), []);
  assert.deepStrictEqual(extractRequestedOutputPaths('parlami di /Users/apple e delle sue cartelle'), []);
  assert.deepStrictEqual(extractRequestedOutputPaths('leggi /tmp/input.txt e riassumilo'), []);
  assert.deepStrictEqual(extractRequestedOutputPaths(null), []);
  assert.deepStrictEqual(extractRequestedOutputPaths(''), []);
});

test('verifyRequestedOutputs: presente non vuoto ok con fs finto', () => {
  const fakeFs = {
    existsSync: (p) => p === '/tmp/report.md',
    statSync: (p) => ({ size: 42, isFile: () => true }),
  };
  const r = verifyRequestedOutputs('crea il file /tmp/report.md', fakeFs);
  assert.strictEqual(r.ok, true);
  assert.deepStrictEqual(r.missing, []);
});

test('verifyRequestedOutputs: assente o vuoto risulta missing', () => {
  const missingFs = {
    existsSync: () => false,
    statSync: () => { throw new Error('ENOENT'); },
  };
  const r1 = verifyRequestedOutputs('crea il file /tmp/report.md', missingFs);
  assert.strictEqual(r1.ok, false);
  assert.deepStrictEqual(r1.missing, ['/tmp/report.md']);

  const emptyFs = {
    existsSync: () => true,
    statSync: () => ({ size: 0, isFile: () => true }),
  };
  const r2 = verifyRequestedOutputs('scrivi il file /tmp/vuoto.txt', emptyFs);
  assert.strictEqual(r2.ok, false);
  assert.deepStrictEqual(r2.missing, ['/tmp/vuoto.txt']);
});

test('verifyRequestedOutputs: directory con file dentro ok', () => {
  const os = require('os');
  const fs = require('fs');
  const path = require('path');
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'lia-verifydir-'));
  try {
    const d = path.join(dir, 'outdir');
    fs.mkdirSync(d);
    fs.writeFileSync(path.join(d, 'index.html'), '<html></html>');
    const task = 'crea la cartella ' + d;
    const r = verifyRequestedOutputs(task);
    assert.strictEqual(r.ok, true);
    assert.deepStrictEqual(r.missing, []);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('verifyRequestedOutputs: directory vuota ko', () => {
  const os = require('os');
  const fs = require('fs');
  const path = require('path');
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'lia-verifyempty-'));
  try {
    const d = path.join(dir, 'emptydir');
    fs.mkdirSync(d);
    const task = 'crea la cartella ' + d;
    const r = verifyRequestedOutputs(task);
    assert.strictEqual(r.ok, false);
    assert.deepStrictEqual(r.missing, [d]);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('verifyRequestedOutputs: directory con file ok con fs finto', () => {
  const fakeFs = {
    existsSync: (p) => p === '/tmp/mydir',
    statSync: (p) => ({ isFile: () => false, isDirectory: () => true }),
    readdirSync: (p) => ['index.html'],
  };
  // child stat
  const origStat = fakeFs.statSync;
  fakeFs.statSync = (p) => {
    if (p === '/tmp/mydir') return { isFile: () => false, isDirectory: () => true };
    return { isFile: () => true, isDirectory: () => false, size: 10 };
  };
  const r = verifyRequestedOutputs('crea la cartella /tmp/mydir', fakeFs);
  assert.strictEqual(r.ok, true);
  assert.deepStrictEqual(r.missing, []);
});

test('verifyRequestedOutputs: nessun output richiesto e sempre ok', () => {
  const r = verifyRequestedOutputs('spiegami cosa e un grafo', { existsSync: () => false });
  assert.strictEqual(r.ok, true);
  assert.deepStrictEqual(r.missing, []);
});

test('verifyRequestedOutputs: funziona con fs reale su file temporaneo', () => {
  const os = require('os');
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'lia-verify-'));
  try {
    const f = path.join(dir, 'out.txt');
    fs.writeFileSync(f, 'contenuto');
    const task = 'crea il file ' + f;
    assert.strictEqual(verifyRequestedOutputs(task).ok, true);
    fs.unlinkSync(f);
    const r = verifyRequestedOutputs(task);
    assert.strictEqual(r.ok, false);
    assert.deepStrictEqual(r.missing, [f]);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

test('deriveTaskStatus: solo user = running', () => {
  assert.strictEqual(deriveTaskStatus([{ event: 'user', data: { taskId: 't1' } }]), 'running');
});

test('deriveTaskStatus: user+done = completed', () => {
  assert.strictEqual(deriveTaskStatus([
    { event: 'user', data: { taskId: 't1' } },
    { event: 'done', data: { taskId: 't1' } },
  ]), 'completed');
});

test('deriveTaskStatus: user+error = failed', () => {
  assert.strictEqual(deriveTaskStatus([
    { event: 'user', data: { taskId: 't1' } },
    { event: 'error', data: { taskId: 't1' } },
  ]), 'failed');
});

test('deriveTaskStatus: done poi error = failed, ultimo rilevante vince', () => {
  assert.strictEqual(deriveTaskStatus([
    { event: 'user', data: { taskId: 't1' } },
    { event: 'done', data: { taskId: 't1' } },
    { event: 'error', data: { taskId: 't1' } },
  ]), 'failed');
  assert.strictEqual(deriveTaskStatus([
    { event: 'user', data: { taskId: 't1' } },
    { event: 'error', data: { taskId: 't1' } },
    { event: 'done', data: { taskId: 't1' } },
  ]), 'completed');
});

test('deriveTaskStatus: eventi irrilevanti ignorati, input non valido = unknown', () => {
  assert.strictEqual(deriveTaskStatus([
    { event: 'user', data: {} },
    { event: 'token', data: {} },
    { event: 'status', data: {} },
  ]), 'running');
  assert.strictEqual(deriveTaskStatus([]), 'unknown');
  assert.strictEqual(deriveTaskStatus(null), 'unknown');
});

test('server.js usa task_verification e contiene i gate (test statico leggero)', () => {
  const src = fs.readFileSync(path.join(__dirname, '../backend/server.js'), 'utf8');
  assert.ok(src.includes("require('./task_verification')"), 'server.js deve richiedere task_verification');
  assert.ok(src.includes('verifyRequestedOutputs'), 'server.js deve usare verifyRequestedOutputs');
  assert.ok(src.includes('non verificato: output richiesto assente'), 'deve esistere il gate output mancante');
  assert.ok(src.includes('deriveTaskStatus'), 'GET /api/tasks deve usare deriveTaskStatus');
});

test('harness/index.js dichiara auto_ingest avviato solo su status ok (test statico)', () => {
  const src = fs.readFileSync(path.join(__dirname, '../backend/harness/index.js'), 'utf8');
  assert.ok(src.includes("result.status === 'ok'"), 'auto_ingest deve essere condizionato a status ok');
});
