'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const http = require('node:http');
const path = require('node:path');

const ROOT = path.join(__dirname, '..');
const SERVER_PATH = path.join(ROOT, 'backend', 'server.js');
const ROUTER_PATH = path.join(ROOT, 'backend', 'stage0', 'router.js');
const AUTO_INGEST_PATH = path.join(ROOT, 'backend', 'auto_ingest.js');
const EXPRESS_PATH = require.resolve('express');

process.env.LIA_GRAPHIFY_PRE_TASK = '0';

const MARKERS = {
  evento: 'EVT_STAGE0_INTEGRATION_9F3A',
  sessione: 'SES_STAGE0_INTEGRATION_7B21',
  grafo: 'GRF_STAGE0_INTEGRATION_4C88',
  obsidian: 'OBS_STAGE0_INTEGRATION_1D55',
  skill: 'SKR_STAGE0_INTEGRATION_2E67'
};

const TASK_TEXT = 'Controlla lo stato dei file con opencode';
const STAGE0_HEADER = 'CONTESTO STAGE 0 (Chroma, memoria LIA):\n';

function setFakeModule(modulePath, exports) {
  require.cache[modulePath] = {
    id: modulePath,
    filename: modulePath,
    loaded: true,
    exports
  };
}

function loadServer(routeStage0Impl) {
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
    routeStage0: routeStage0Impl,
    stage0Handler: (req, res) => res.status(200).json({ ok: true })
  });
  setFakeModule(AUTO_INGEST_PATH, { scheduleIngest: () => {} });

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

function postTask(app, body) {
  return new Promise((resolve, reject) => {
    const srv = app.listen(0, '127.0.0.1', () => {
      const { port } = srv.address();
      const data = Buffer.from(JSON.stringify(body));
      const req = http.request({
        host: '127.0.0.1',
        port,
        method: 'POST',
        path: '/api/task',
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

async function capturePrompt(routeStage0Impl, task) {
  const { server, app } = loadServer(routeStage0Impl);
  const originalRunner = server.RUNNERS.opencode;
  let captured = null;
  let resolveCapture;
  const capturedPromise = new Promise(resolve => { resolveCapture = resolve; });
  server.RUNNERS.opencode = async prompt => {
    captured = prompt;
    resolveCapture();
    return '';
  };

  try {
    const response = await postTask(app, {
      task,
      sessionId: 'stage0-integration-' + Date.now()
    });
    const timer = setTimeout(() => resolveCapture(), 15000);
    await capturedPromise;
    clearTimeout(timer);
    return { response, captured, server };
  } finally {
    server.RUNNERS.opencode = originalRunner;
  }
}

test('POST /api/task inietta il contesto Stage 0 nel prompt passato all harness', async () => {
  const stage0 = {
    eventi_top: [MARKERS.evento],
    sessioni_simili: [MARKERS.sessione],
    grafo_semantico: [MARKERS.grafo],
    obsidian: [MARKERS.obsidian]
  };

  const { response, captured } = await capturePrompt(async () => stage0, TASK_TEXT);

  assert.equal(response.status, 200);
  assert.equal(response.body.recommendedHarness, 'opencode');
  assert.equal(typeof captured, 'string', 'runner deve ricevere un prompt');

  assert.ok(
    captured.startsWith(STAGE0_HEADER),
    'il prompt deve iniziare con l header del contesto Stage 0'
  );
  assert.ok(captured.includes('EVENTI SIMILI: ' + MARKERS.evento));
  assert.ok(captured.includes('SESSIONI SIMILI: ' + MARKERS.sessione));
  assert.ok(captured.includes('GRAFO: ' + MARKERS.grafo));
  assert.ok(captured.includes('OBSIDIAN: ' + MARKERS.obsidian));

  const ctxIndex = captured.indexOf('CONTESTO STAGE 0');
  const taskIndex = captured.indexOf(TASK_TEXT);
  assert.ok(ctxIndex >= 0 && taskIndex > ctxIndex, 'contesto Stage 0 prima del task');
});

test('POST /api/task non inietta il contesto quando Stage 0 restituisce errore', async () => {
  const { response, captured } = await capturePrompt(
    async () => ({ errore: 'chroma non disponibile' }),
    TASK_TEXT
  );

  assert.equal(response.status, 200);
  assert.equal(typeof captured, 'string');
  assert.ok(!captured.includes(STAGE0_HEADER));
  assert.ok(captured.includes(TASK_TEXT));
});

test('POST /api/task non inietta il contesto quando Stage 0 e vuoto', async () => {
  const { response, captured } = await capturePrompt(async () => ({}), TASK_TEXT);

  assert.equal(response.status, 200);
  assert.equal(typeof captured, 'string');
  assert.ok(!captured.includes(STAGE0_HEADER));
  assert.ok(captured.includes(TASK_TEXT));
});

test('POST /api/task inietta SKILL/REPO e omette le categorie assenti', async () => {
  const stage0 = { skill_repo: [{ nome: MARKERS.skill }] };

  const { response, captured } = await capturePrompt(async () => stage0, TASK_TEXT);

  assert.equal(response.status, 200);
  assert.ok(captured.startsWith(STAGE0_HEADER));
  assert.ok(captured.includes('SKILL/REPO: ' + MARKERS.skill));
  assert.ok(!captured.includes('EVENTI SIMILI:'));
  assert.ok(!captured.includes('SESSIONI SIMILI:'));
  assert.ok(!captured.includes('GRAFO:'));
  assert.ok(!captured.includes('OBSIDIAN:'));
  assert.ok(captured.indexOf(MARKERS.skill) < captured.indexOf(TASK_TEXT));
});

test('POST /api/task formatta voci oggetto e limita a 6 elementi per categoria', async () => {
  const eventi = Array.from({ length: 9 }, (_, i) => ({ testo: 'EVT_FMT_ITEM_0' + i }));
  const { response, captured } = await capturePrompt(
    async () => ({ eventi_top: eventi }),
    TASK_TEXT
  );

  assert.equal(response.status, 200);
  assert.ok(
    captured.includes(
      'EVENTI SIMILI: EVT_FMT_ITEM_00 | EVT_FMT_ITEM_01 | EVT_FMT_ITEM_02 | ' +
      'EVT_FMT_ITEM_03 | EVT_FMT_ITEM_04 | EVT_FMT_ITEM_05'
    ),
    'voci oggetto usate come testo, unite con " | " e troncate a 6'
  );
  assert.ok(!captured.includes('EVT_FMT_ITEM_06'), 'oltre il sesto elemento non deve comparire');
});

test('POST /api/task passa a routeStage0 il task ripulito', async () => {
  let received = null;
  const { response, captured } = await capturePrompt(async t => {
    received = t;
    return {};
  }, '  verifica con opencode  ');

  assert.equal(response.status, 200);
  assert.equal(received, 'verifica con opencode');
  assert.ok(captured.includes('verifica con opencode'));
  assert.ok(!captured.includes(STAGE0_HEADER));
});

test('POST /api/task degrada senza contesto quando Stage 0 lancia un errore', async () => {
  const { response, captured } = await capturePrompt(async () => {
    throw new Error('chroma non raggiungibile');
  }, TASK_TEXT);

  assert.equal(response.status, 200);
  assert.equal(typeof captured, 'string');
  assert.ok(!captured.includes(STAGE0_HEADER), 'nessun header se routeStage0 lancia');
  assert.ok(captured.includes(TASK_TEXT), 'il task deve comunque arrivare all harness');
});

test('POST /api/task conserva il guard e non duplica il contesto Stage 0', async () => {
  const stage0 = {
    eventi_top: [MARKERS.evento],
    obsidian: [MARKERS.obsidian]
  };

  const { response, captured, server } = await capturePrompt(async () => stage0, TASK_TEXT);

  assert.equal(response.status, 200);
  assert.equal(captured.indexOf(STAGE0_HEADER), 0, 'header in cima al prompt');
  assert.equal(captured.split(STAGE0_HEADER).length - 1, 1, 'contesto iniettato una sola volta');
  const guardIndex = captured.indexOf(server.NO_RESTART_GUARD);
  assert.ok(guardIndex > 0, 'DIVIETO ASSOLUTO presente');
  assert.ok(guardIndex > captured.indexOf(STAGE0_HEADER), 'guard dopo il contesto');
  assert.ok(captured.includes(TASK_TEXT));
});
