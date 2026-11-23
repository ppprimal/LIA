const test = require('node:test');
const assert = require('node:assert');
const path = require('path');
const { loadRegistry, runHarness, sanitizeOutput } = require('../backend/harness/runner');

const TEST_REGISTRY = path.join(__dirname, '../backend/harness/registry.json');

test('loadRegistry: loads valid registry from default path', () => {
  const registry = loadRegistry();
  assert.ok(registry, 'registry should be loaded');
  assert.ok(registry.harnesses, 'registry should have harnesses');
  assert.ok(registry.harnesses.opencode, 'should have opencode harness');
  assert.ok(registry.harnesses.aider, 'should have aider harness');
  assert.ok(registry.harnesses.claude, 'should have claude harness');
  assert.ok(Array.isArray(registry.skills), 'should have skills array');
  assert.ok(registry.skills.length >= 3, 'should have at least 3 skills');
});

test('loadRegistry: validates required fields', () => {
  const registry = loadRegistry();
  for (const [name, config] of Object.entries(registry.harnesses)) {
    assert.ok(config.cmd, `${name} should have cmd`);
    assert.ok(Array.isArray(config.args), `${name} should have args array`);
    assert.ok(typeof config.timeout_ms === 'number' && config.timeout_ms > 0, `${name} should have positive timeout_ms`);
  }
});

test('loadRegistry: throws clear error on missing cmd', () => {
  const invalidRegistry = {
    harnesses: {
      bad: { args: ['foo'], timeout_ms: 1000 }
    },
    skills: []
  };
  const tmpPath = path.join(__dirname, 'invalid-registry.json');
  require('fs').writeFileSync(tmpPath, JSON.stringify(invalidRegistry));
  try {
    loadRegistry(tmpPath);
    assert.fail('should have thrown');
  } catch (e) {
    assert.ok(e.message.includes('missing or invalid "cmd"'), 'error should mention missing cmd');
  } finally {
    require('fs').unlinkSync(tmpPath);
  }
});

test('loadRegistry: caches result', () => {
  const reg1 = loadRegistry();
  const reg2 = loadRegistry();
  assert.strictEqual(reg1, reg2, 'should return cached registry');
});

test('runHarness: returns not_found for unknown harness', async () => {
  const fakeSpawn = () => { throw new Error('should not spawn'); };
  const result = await runHarness('nonexistent', 'test prompt', { spawnFn: fakeSpawn, registry: loadRegistry() });
  assert.strictEqual(result.status, 'not_found');
  assert.strictEqual(result.output, '');
  assert.strictEqual(result.exit_code, null);
});

test('runHarness: replaces {prompt} placeholder as single argument', async () => {
  let capturedArgs = null;
  const fakeSpawn = (cmd, args) => {
    capturedArgs = args;
    return {
      stdout: { on: () => {} },
      stderr: { on: () => {} },
      on: (event, cb) => { if (event === 'close') cb(0); if (event === 'error') {} },
      kill: () => {}
    };
  };
  await runHarness('opencode', 'hello world', { spawnFn: fakeSpawn, registry: loadRegistry(), timeoutMs: 60000 });
  assert.ok(capturedArgs.includes('hello world'), 'prompt should be in args');
  assert.strictEqual(capturedArgs.filter(a => a === 'hello world').length, 1, 'prompt should appear exactly once');
});

test('runHarness: respects timeout', async () => {
  const fakeSpawn = () => ({
    stdout: { on: () => {} },
    stderr: { on: () => {} },
    on: (event, cb) => { if (event === 'close') {} },
    kill: () => {}
  });
  const result = await runHarness('opencode', 'test', { spawnFn: fakeSpawn, registry: loadRegistry(), timeoutMs: 60000 });
  await new Promise(r => setTimeout(r, 50));
  assert.strictEqual(result.status, 'timeout');
});

test('runHarness: captures stdout/stderr limited to 1MB', async () => {
  let dataCallback = null;
  let closeCallback = null;
  const fakeSpawn = () => ({
    stdout: { on: (event, cb) => { if (event === 'data') dataCallback = cb; } },
    stderr: { on: (event, cb) => { if (event === 'data') cb(Buffer.from('y'.repeat(500 * 1024))); } },
    on: (event, cb) => { if (event === 'close') closeCallback = cb; if (event === 'error') {} },
    kill: () => {}
  });
  const p = runHarness('opencode', 'test', { spawnFn: fakeSpawn, registry: loadRegistry(), timeoutMs: 60000 });
  dataCallback(Buffer.from('x'.repeat(2 * 1024 * 1024)));
  closeCallback(0);
  const result = await p;
  assert.ok(result.output.length <= 1024 * 1024, 'output should be capped at 1MB');
});

test('runHarness: non duplica i chunk di stderr', async () => {
  let stderrCb = null;
  let closeCb = null;
  const fakeSpawn = () => ({
    stdout: { on: () => {} },
    stderr: { on: (event, cb) => { if (event === 'data') stderrCb = cb; } },
    on: (event, cb) => { if (event === 'close') closeCb = cb; },
    kill: () => {}
  });
  const p = runHarness('opencode', 'test', { spawnFn: fakeSpawn, registry: loadRegistry(), timeoutMs: 60000 });
  stderrCb(Buffer.from('ERR'));
  closeCb(0);
  const result = await p;
  assert.strictEqual(result.output, 'ERR');
});

test('sanitizeOutput: redacts ntn_ pattern', () => {
  const { text, redacted, count } = sanitizeOutput('key: ntn_abc123');
  assert.ok(redacted);
  assert.ok(count >= 1);
  assert.ok(text.includes('[REDACTED]'));
  assert.ok(!text.includes('ntn_abc123'));
});

test('sanitizeOutput: redacts sk- pattern', () => {
  const { text, redacted, count } = sanitizeOutput('sk-test123-key');
  assert.ok(redacted);
  assert.ok(count >= 1);
  assert.ok(text.includes('[REDACTED]'));
  assert.ok(!text.includes('sk-test123-key'));
});

test('sanitizeOutput: redacts Bearer token', () => {
  const { text, redacted, count } = sanitizeOutput('Authorization: Bearer abc123def456');
  assert.ok(redacted);
  assert.ok(count >= 1);
  assert.ok(text.includes('Bearer [REDACTED]'));
  assert.ok(!text.includes('abc123def456'));
});

test('sanitizeOutput: redacts ghp_ pattern', () => {
  const { text, redacted, count } = sanitizeOutput('ghp_abcdefghijklmnop');
  assert.ok(redacted);
  assert.ok(count >= 1);
  assert.ok(text.includes('[REDACTED]'));
  assert.ok(!text.includes('ghp_abcdefghijklmnop'));
});

test('sanitizeOutput: redacts github_pat_ pattern', () => {
  const { text, redacted, count } = sanitizeOutput('github_pat_abcdefghijklmnop');
  assert.ok(redacted);
  assert.ok(count >= 1);
  assert.ok(text.includes('[REDACTED]'));
  assert.ok(!text.includes('github_pat_abcdefghijklmnop'));
});

test('sanitizeOutput: redacts api_key:"..." pattern', () => {
  const { text, redacted, count } = sanitizeOutput('api_key: "secret123"');
  assert.ok(redacted);
  assert.ok(count >= 1);
  assert.ok(text.includes('[REDACTED]'));
  assert.ok(!text.includes('secret123'));
});

test('sanitizeOutput: leaves clean text unchanged', () => {
  const { text, redacted, count } = sanitizeOutput('hello world, this is a test');
  assert.strictEqual(redacted, false);
  assert.strictEqual(count, 0);
  assert.strictEqual(text, 'hello world, this is a test');
});