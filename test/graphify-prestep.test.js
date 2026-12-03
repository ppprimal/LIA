const test = require('node:test');
const assert = require('node:assert');

test('Graphify pre-task: disabilitazione esplicita non lancia aggiornamenti', async () => {
  const prev = process.env.LIA_GRAPHIFY_PRE_TASK;
  process.env.LIA_GRAPHIFY_PRE_TASK = '0';
  try {
    const { ensureGraphifyUpdated } = require('../backend/server');
    const result = await ensureGraphifyUpdated(null, 'task-test');
    assert.equal(result.ok, false);
    assert.equal(result.skipped, true);
  } finally {
    if (prev === undefined) delete process.env.LIA_GRAPHIFY_PRE_TASK;
    else process.env.LIA_GRAPHIFY_PRE_TASK = prev;
  }
});

test('Pipeline unica: nessuna divisione semplice/complessa o fast-path nel backend', () => {
  const fs = require('node:fs');
  const path = require('node:path');
  const source = fs.readFileSync(path.join(__dirname, '..', 'backend', 'server.js'), 'utf8');
  assert.doesNotMatch(source, /isSimpleChat|_isSimpleChat|isFastPath|fast-path|routerType/);
  const graphifyIndex = source.indexOf('await ensureGraphifyUpdated');
  const stage0Index = source.indexOf("routeStage0(task.trim())", graphifyIndex);
  assert.ok(graphifyIndex >= 0, 'lo step Graphify deve essere invocato nella pipeline task');
  assert.ok(stage0Index > graphifyIndex, 'Graphify deve precedere la prima interrogazione Stage 0');
  assert.match(source, /const firstOutputTimeout = OPENCODE_FIRST_OUTPUT_TIMEOUT_MS;/);
});

test('Graphify: statistiche grafo leggibili dal file graph.json', () => {
  const { graphifyStats } = require('../backend/server');
  const stats = graphifyStats();
  assert.equal(typeof stats.nodes, 'number');
  assert.equal(typeof stats.edges, 'number');
  assert.ok(stats.nodes > 0, 'il grafo esistente deve avere nodi');
  assert.ok(stats.edges > 0, 'il grafo esistente deve avere archi');
});
