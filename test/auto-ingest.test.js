const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const ROOT = path.join(__dirname, '..');
const MODULE_PATH = path.join(ROOT, 'backend', 'auto_ingest.js');
const wait = ms => new Promise(r => setTimeout(r, ms));

function loadModule(debounceOverride) {
  delete require.cache[require.resolve(MODULE_PATH)];
  if (debounceOverride === undefined) delete process.env.LIA_AUTO_INGEST_DEBOUNCE_MS;
  else process.env.LIA_AUTO_INGEST_DEBOUNCE_MS = String(debounceOverride);
  const mod = require(MODULE_PATH);
  mod.resetForTest();
  return mod;
}

test('auto_ingest: default 5min e i quattro ingest corretti', () => {
  const mod = loadModule();
  const st = mod.getState();
  assert.equal(st.debounceMs, 300000);
  assert.equal(st.timerActive, false);
  assert.equal(st.running, false);
  assert.deepEqual(st.scripts, [
    'tools/session_loop.py',
    'database_vault/ingest_grafo.py',
    'database_vault/ingest_graphify.py',
    'database_vault/ingest_skill_repo.py',
  ]);
});

test('auto_ingest: timer non scatta subito, scatta dopo il delay e coalesce i task ravvicinati', async () => {
  const mod = loadModule(100);
  const calls = [];
  mod.setRunner(reason => { calls.push(reason); });

  mod.scheduleIngest('task:1');
  assert.equal(mod.getState().timerActive, true);
  assert.equal(calls.length, 0, 'nessuna esecuzione immediata');

  await wait(40);
  mod.scheduleIngest('task:2');
  assert.equal(calls.length, 0, 'primo reset: ancora nessuna esecuzione');

  await wait(40);
  mod.scheduleIngest('task:3');
  assert.equal(calls.length, 0, 'secondo reset: ancora nessuna esecuzione');

  await wait(130);
  assert.equal(calls.length, 1, 'una sola esecuzione dopo l ultimo reset');
  assert.equal(calls[0], 'task:3');
  assert.equal(mod.getState().timerActive, false);
  assert.equal(mod.getState().running, false);
  mod.resetForTest();
});

test('auto_ingest: ingest in corso richiede un rerun invece di perdere il task', async () => {
  const mod = loadModule(60);
  let release;
  const gate = new Promise(r => { release = r; });
  const calls = [];
  mod.setRunner(() => { calls.push('start'); return gate; });

  mod.runIngest('manual');
  assert.equal(mod.getState().running, true);
  mod.scheduleIngest('task:durante-ingest');

  await wait(80);
  assert.equal(calls.length, 1, 'nessun nuovo ingest finche il primo e in corso');
  assert.equal(mod.getState().timerActive, false);

  release();
  await wait(90);
  assert.equal(calls.length, 2, 'rerun schedulato dopo la fine del primo ingest');
  mod.resetForTest();
});

test('server.js: hook collegato a entrambi i path di completamento task', () => {
  const src = fs.readFileSync(path.join(ROOT, 'backend', 'server.js'), 'utf8');
  assert.match(src, /require\(['"]\.\/auto_ingest['"]\)/);
  assert.match(src, /scheduleIngest\(['"]task:['"]\s*\+\s*taskId\)/);
  assert.match(src, /scheduleIngest\(['"]task-fallback:['"]\s*\+\s*taskId\)/);
  const done1 = src.indexOf("emit('done'");
  const done2 = src.indexOf("emit('done'", done1 + 1);
  const call1 = src.indexOf("scheduleIngest('task:' + taskId)");
  const call2 = src.indexOf("scheduleIngest('task-fallback:' + taskId)");
  assert.ok(done1 >= 0 && call1 > done1, 'scheduleIngest dopo emit(done) primario');
  assert.ok(done2 >= 0 && call2 > done2, 'scheduleIngest dopo emit(done) fallback');
});
