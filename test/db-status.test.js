const test = require('node:test');
const assert = require('node:assert/strict');
const http = require('node:http');
const path = require('node:path');
const { spawnSync } = require('node:child_process');

const ROOT = path.join(__dirname, '..');
const SERVER_PATH = path.join(ROOT, 'backend', 'server.js');
const ROUTER_PATH = path.join(ROOT, 'backend', 'stage0', 'router.js');
const AUTO_INGEST_PATH = path.join(ROOT, 'backend', 'auto_ingest.js');
const DB_STATUS_PATH = path.join(ROOT, 'backend', 'stage0', 'db_status.py');
const PY = path.join(ROOT, '.venv', 'bin', 'python');
const EXPRESS_PATH = require.resolve('express');

function setFakeModule(modulePath, exports) {
  require.cache[modulePath] = { id: modulePath, filename: modulePath, loaded: true, exports };
}

function loadServer(ingestState) {
  const realExpress = require(EXPRESS_PATH);
  let app = null;
  const wrappedExpress = function (...args) {
    const created = realExpress(...args);
    if (!app) app = created;
    return created;
  };
  Object.assign(wrappedExpress, realExpress);
  require.cache[EXPRESS_PATH].exports = wrappedExpress;
  setFakeModule(ROUTER_PATH, {
    routeStage0: () => {},
    stage0Handler: (req, res) => res.status(200).json({ ok: true })
  });
  setFakeModule(AUTO_INGEST_PATH, { scheduleIngest: () => {}, getState: () => ingestState });
  delete require.cache[SERVER_PATH];
  require(SERVER_PATH);
  require.cache[EXPRESS_PATH].exports = realExpress;
  if (!app) throw new Error('Express app non catturata');
  return app;
}

function getStatus(app) {
  return new Promise((resolve, reject) => {
    const srv = app.listen(0, '127.0.0.1', () => {
      const { port } = srv.address();
      http.get({ host: '127.0.0.1', port, path: '/api/db/status' }, (res) => {
        let body = '';
        res.on('data', (d) => { body += d; });
        res.on('end', () => {
          srv.close();
          resolve({ statusCode: res.statusCode, body: JSON.parse(body) });
        });
      }).on('error', (e) => { srv.close(); reject(e); });
    });
  });
}

test('GET /api/db/status: conteggi Chroma coerenti + stato ingest', { timeout: 30000 }, async () => {
  const ingestState = { debounceMs: 300000, timerActive: false, running: false, lastReason: 'test', scripts: ['a.py'] };
  const app = loadServer(ingestState);
  const { statusCode, body } = await getStatus(app);

  assert.equal(statusCode, 200);
  assert.equal(typeof body.generatedAt, 'string');
  assert.ok(Array.isArray(body.stores));
  assert.ok(Array.isArray(body.collections));
  assert.ok(body.collections.length > 0, 'almeno una collezione Chroma');
  for (const c of body.collections) {
    assert.equal(typeof c.name, 'string');
    assert.ok(Number.isInteger(c.count) && c.count >= 0, 'conteggio intero non negativo: ' + c.name);
  }
  assert.equal(body.totals.collections, body.collections.length);
  assert.equal(body.totals.documents, body.collections.reduce((s, c) => s + c.count, 0));
  assert.deepEqual(body.ingest, ingestState);
  assert.ok(Array.isArray(body.errors));
});

test('db_status.py: root configurabile via stdin, assente -> errore senza crash', () => {
  const input = JSON.stringify({ roots: [{ store: 'fake', path: '/tmp/lia-chroma-inesistente-9f3a' }] });
  const r = spawnSync(PY, [DB_STATUS_PATH], { input, encoding: 'utf8', timeout: 15000 });
  assert.equal(r.status, 0, r.stderr);
  const out = JSON.parse(r.stdout);
  assert.equal(out.collections.length, 0);
  assert.equal(out.stores[0].store, 'fake');
  assert.equal(out.stores[0].available, false);
  assert.ok(out.errors.length >= 1);
});
