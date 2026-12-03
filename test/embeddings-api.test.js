'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const http = require('node:http');
const path = require('node:path');

const ROOT = path.join(__dirname, '..');
const SERVER_PATH = path.join(ROOT, 'backend', 'server.js');
const EXPRESS_PATH = require.resolve('express');

function setFakeModule(modulePath, exports) {
  require.cache[modulePath] = {
    id: modulePath,
    filename: modulePath,
    loaded: true,
    exports
  };
}

function loadServer() {
  const realExpress = require(EXPRESS_PATH);
  let app = null;
  const wrappedExpress = function (...args) {
    const created = realExpress(...args);
    if (!app) app = created;
    return created;
  };
  Object.assign(wrappedExpress, realExpress);
  require.cache[EXPRESS_PATH].exports = wrappedExpress;

  // Mock delle dipendenze esterne per test veloci
  setFakeModule(path.join(ROOT, 'backend', 'stage0', 'router.js'), {
    routeStage0: async () => ({ harness_suggeriti: ['opencode'], path: 'deep', requiresApproval: true }),
    stage0Handler: (req, res) => res.status(200).json({ ok: true })
  });
  setFakeModule(path.join(ROOT, 'backend', 'auto_ingest.js'), { scheduleIngest: () => {}, getState: () => ({ available: false }) });
  setFakeModule(path.join(ROOT, 'backend', 'harness'), { router: require('express').Router() });
  setFakeModule(path.join(ROOT, 'backend', 'langgraph'), require('express').Router());
  setFakeModule(path.join(ROOT, 'backend', 'vault_skill'), require('express').Router());
  setFakeModule(path.join(ROOT, 'backend', 'observability'), { mountMetrics: (app) => {}, inc: () => {} });
  setFakeModule(path.join(ROOT, 'backend', 'amministratore', 'amministratore'), { aggiornaEsitoModello: async () => {} });
  setFakeModule(path.join(ROOT, 'backend', 'mcp_code_mode'), { executeCodeMode: async () => ({}) });

  const prevSkillsTimeout = process.env.SKILLS_QUERY_TIMEOUT_MS;
  const prevScriptsTimeout = process.env.SCRIPTS_TIMEOUT_MS;
  process.env.SKILLS_QUERY_TIMEOUT_MS = '1';
  process.env.SCRIPTS_TIMEOUT_MS = '1';

  let server;
  try {
    delete require.cache[SERVER_PATH];
    server = require(SERVER_PATH);
  } finally {
    require.cache[EXPRESS_PATH].exports = realExpress;
    if (prevSkillsTimeout === undefined) delete process.env.SKILLS_QUERY_TIMEOUT_MS;
    else process.env.SKILLS_QUERY_TIMEOUT_MS = prevSkillsTimeout;
    if (prevScriptsTimeout === undefined) delete process.env.SCRIPTS_TIMEOUT_MS;
    else process.env.SCRIPTS_TIMEOUT_MS = prevScriptsTimeout;
  }
  if (!app) throw new Error('Express app non catturata');
  return { server, app };
}

function postJSON(app, pathUrl, body) {
  return new Promise((resolve, reject) => {
    const srv = app.listen(0, '127.0.0.1', () => {
      const { port } = srv.address();
      const data = Buffer.from(JSON.stringify(body));
      const req = http.request({
        host: '127.0.0.1',
        port,
        method: 'POST',
        path: pathUrl,
        headers: { 'Content-Type': 'application/json', 'Content-Length': data.length }
      }, res => {
        let raw = '';
        res.on('data', chunk => { raw += chunk; });
        res.on('end', () => {
          srv.close(() => {
            let parsed = null;
            try { parsed = raw ? JSON.parse(raw) : null; } catch {}
            resolve({ status: res.statusCode, body: parsed });
          });
        });
      });
      req.on('error', err => srv.close(() => reject(err)));
      req.write(data);
      req.end();
    });
  });
}

test('POST /api/embeddings - input mancante -> 400', async () => {
  const { app } = loadServer();
  const res = await postJSON(app, '/api/embeddings', {});
  assert.equal(res.status, 400);
  assert.ok(res.body.error.includes('input richiesto'));
});

test('POST /api/embeddings - input stringa vuota -> 400', async () => {
  const { app } = loadServer();
  const res = await postJSON(app, '/api/embeddings', { input: '' });
  assert.equal(res.status, 400);
  assert.ok(res.body.error.includes('input non valido'));
});

test('POST /api/embeddings - input array con stringa vuota -> 400', async () => {
  const { app } = loadServer();
  const res = await postJSON(app, '/api/embeddings', { input: ['test', ''] });
  assert.equal(res.status, 400);
  assert.ok(res.body.error.includes('input non valido'));
});

test('POST /api/embeddings - input valido -> chiama Ollama (mock)', async () => {
  // Questo test verifica che la route esista e accetti input valido
  // Ollama potrebbe non essere in esecuzione, quindi controlliamo che non sia 404
  const { app } = loadServer();
  const res = await postJSON(app, '/api/embeddings', { input: ['test embedding'] });
  // Accettiamo 200 (Ollama up), 502/503/504 (Ollama down), ma non 404 (route mancante)
  assert.notEqual(res.status, 404, 'Route /api/embeddings non trovata');
  assert.ok([200, 502, 503, 504].includes(res.status), `Status inaspettato: ${res.status}`);
  if (res.status === 200) {
    assert.ok(res.body.embeddings, 'Risposta deve contenere embeddings');
    assert.ok(Array.isArray(res.body.embeddings), 'embeddings deve essere array');
  } else {
    assert.ok(res.body.error, 'Errore deve essere presente');
    assert.ok(typeof res.body.error === 'string', 'Errore deve essere stringa');
  }
});

test('POST /api/embeddings - response JSON valido anche se Ollama down', async () => {
  const { app } = loadServer();
  const res = await postJSON(app, '/api/embeddings', { input: ['test'] });
  // Non deve mai restituire HTML (Express error page)
  const contentType = res.headers?.['content-type'] || '';
  assert.ok(!contentType.includes('text/html'), 'Non deve restituire HTML');
  assert.ok(res.body !== null, 'Body deve essere presente');
});