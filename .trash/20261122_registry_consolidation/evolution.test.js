const test = require('node:test');
const assert = require('node:assert');
const {
  sanitizeProposalText,
  analyzeFailures,
  loadDecisionsJsonl,
  loadLatestNightlyReport,
  generateProposals,
  writeProposals
} = require('../backend/evolution/proposals');
const fs = require('fs');
const path = require('path');
const os = require('os');

const fixtureDecisions = [
  {
    timestamp: '2026-11-19T23:40:01.588Z',
    threadId: 'test_1',
    prompt: 'test task with low confidence and ntn_secret123',
    decision: { probabilita: null, n: 5, path: 'deep', lessico: [], harness_suggeriti: ['opencode'], intervallo: [0.5, 0.9], grafo: {}, eventi_top: [], requiresApproval: true, motivi: ['hit-rate 0.30 < 0.7'] },
    approved: false,
    status: 'rejected'
  },
  {
    timestamp: '2026-11-19T23:40:06.091Z',
    threadId: 'test_2',
    prompt: 'another task with sk-secretkey here',
    decision: { probabilita: null, n: 3, path: 'deep', lessico: [], harness_suggeriti: ['opencode'], intervallo: [0.5, 0.9], grafo: {}, eventi_top: [], requiresApproval: true, motivi: ['hit-rate 0.30 < 0.7'] },
    approved: false,
    status: 'rejected'
  },
  {
    timestamp: '2026-11-19T23:40:11.672Z',
    threadId: 'test_3',
    prompt: 'deep task about react component design',
    decision: { probabilita: 0.6, n: 10, path: 'deep', lessico: [], harness_suggeriti: ['opencode'], intervallo: [0.5, 0.9], grafo: {}, eventi_top: [], requiresApproval: true, motivi: [] },
    approved: false,
    status: 'rejected'
  },
  {
    timestamp: '2026-11-19T23:40:12.000Z',
    threadId: 'test_4',
    prompt: 'deep task about react hooks usage',
    decision: { probabilita: 0.5, n: 12, path: 'deep', lessico: [], harness_suggeriti: ['opencode'], intervallo: [0.5, 0.9], grafo: {}, eventi_top: [], requiresApproval: true, motivi: [] },
    approved: false,
    status: 'rejected'
  },
  {
    timestamp: '2026-11-19T23:40:13.000Z',
    threadId: 'test_5',
    prompt: 'failed task with badword1 in prompt',
    decision: {
      probabilita: 0.4, n: 15, path: 'shallow',
      lessico: [{ parola: 'badword1', log_odds: -2.0 }, { parola: 'okword', log_odds: 0.5 }],
      harness_suggeriti: ['opencode'], intervallo: [0.5, 0.9], grafo: {}, eventi_top: [], requiresApproval: true, motivi: []
    },
    approved: false,
    status: 'rejected'
  },
  {
    timestamp: '2026-11-19T23:40:14.000Z',
    threadId: 'test_6',
    prompt: 'another failed with badword1 again',
    decision: {
      probabilita: 0.3, n: 10, path: 'shallow',
      lessico: [{ parola: 'badword1', log_odds: -1.8 }, { parola: 'badword2', log_odds: -2.5 }],
      harness_suggeriti: ['opencode'], intervallo: [0.5, 0.9], grafo: {}, eventi_top: [], requiresApproval: true, motivi: []
    },
    approved: false,
    status: 'rejected'
  },
  {
    timestamp: '2026-11-19T23:40:15.000Z',
    threadId: 'test_7',
    prompt: 'third failure with badword2',
    decision: {
      probabilita: 0.2, n: 8, path: 'shallow',
      lessico: [{ parola: 'badword2', log_odds: -3.0 }],
      harness_suggeriti: ['opencode'], intervallo: [0.5, 0.9], grafo: {}, eventi_top: [], requiresApproval: true, motivi: []
    },
    approved: false,
    status: 'rejected'
  }
];

test('sanitizeProposalText: redacts ntn_ pattern', () => {
  const { text, redacted, count } = sanitizeProposalText('key: ntn_abc123');
  assert.ok(redacted);
  assert.ok(count >= 1);
  assert.ok(text.includes('[REDACTED]'));
  assert.ok(!text.includes('ntn_abc123'));
});

test('sanitizeProposalText: redacts sk- pattern', () => {
  const { text, redacted, count } = sanitizeProposalText('sk-test123-key');
  assert.ok(redacted);
  assert.ok(count >= 1);
  assert.ok(text.includes('[REDACTED]'));
  assert.ok(!text.includes('sk-test123-key'));
});

test('sanitizeProposalText: redacts Bearer token', () => {
  const { text, redacted, count } = sanitizeProposalText('Authorization: Bearer abc123def456');
  assert.ok(redacted);
  assert.ok(count >= 1);
  assert.ok(text.includes('Bearer [REDACTED]'));
  assert.ok(!text.includes('abc123def456'));
});

test('sanitizeProposalText: leaves clean text unchanged', () => {
  const { text, redacted, count } = sanitizeProposalText('hello world, this is a test');
  assert.strictEqual(redacted, false);
  assert.strictEqual(count, 0);
  assert.strictEqual(text, 'hello world, this is a test');
});

test('analyzeFailures: pattern (a) null/low probabilita -> calibration proposal', () => {
  const proposals = analyzeFailures(fixtureDecisions, []);
  const calProp = proposals.find(p => p.tipo === 'calibrazione_campione');
  assert.ok(calProp, 'should generate calibration proposal for null/low probabilita');
  assert.strictEqual(calProp.richiede_approvazione, true);
  assert.ok(calProp.evidenza.conteggi.decisioni_affette >= 2);
  assert.ok(calProp.evidenza.esempi_prompt.length <= 3);
  for (const ex of calProp.evidenza.esempi_prompt) {
    assert.ok(!ex.includes('ntn_'), 'examples should be redacted');
    assert.ok(!ex.includes('sk-'), 'examples should be redacted');
    assert.ok(ex.length <= 120, 'examples should be truncated to 120 chars');
  }
});

test('analyzeFailures: pattern (b) repeated deep path theme -> skill proposal', () => {
  const proposals = analyzeFailures(fixtureDecisions, []);
  const skillProp = proposals.find(p => p.tipo === 'skill_dedicata');
  assert.ok(skillProp, 'should generate skill proposal for repeated deep theme');
  assert.strictEqual(skillProp.richiede_approvazione, true);
  assert.ok(skillProp.titolo.includes('Skill dedicata per tema'));
  assert.ok(skillProp.evidenza.conteggi.deep_ripetuti >= 2);
});

test('analyzeFailures: pattern (c) negative log_odds words -> stage0 warning proposal', () => {
  const proposals = analyzeFailures(fixtureDecisions, []);
  const warningProps = proposals.filter(p => p.tipo === 'avvertenza_stadio0');
  assert.ok(warningProps.length >= 1, 'should generate at least one stage0 warning proposal');
  for (const wp of warningProps) {
    assert.strictEqual(wp.richiede_approvazione, true);
    assert.ok(wp.titolo.includes('badword1') || wp.titolo.includes('badword2'));
    assert.ok(wp.evidenza.conteggi.occorrenze_negative >= 2);
    assert.ok(wp.evidenza.conteggi.log_odds_medio < -1.5);
  }
});

test('analyzeFailures: caps at 3 proposals max', () => {
  const proposals = analyzeFailures(fixtureDecisions, []);
  assert.ok(proposals.length <= 3, 'should cap at 3 proposals');
});

test('analyzeFailures: empty input returns empty array', () => {
  const proposals = analyzeFailures([], []);
  assert.deepStrictEqual(proposals, []);
});

test('analyzeFailures: examples are redacted and truncated', () => {
  const proposals = analyzeFailures(fixtureDecisions, []);
  for (const p of proposals) {
    for (const ex of p.evidenza.esempi_prompt) {
      assert.ok(!ex.includes('ntn_'), 'example should not contain ntn_ secret');
      assert.ok(!ex.includes('sk-'), 'example should not contain sk- secret');
      assert.ok(ex.length <= 120, 'example should be truncated to 120 chars');
    }
  }
});

test('loadDecisionsJsonl: loads valid jsonl file', () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'lia-test-'));
  const tmpFile = path.join(tmpDir, 'decisions.jsonl');
  fs.writeFileSync(tmpFile, fixtureDecisions.map(d => JSON.stringify(d)).join('\n'));
  const loaded = loadDecisionsJsonl(tmpFile);
  assert.strictEqual(loaded.length, fixtureDecisions.length);
  fs.rmSync(tmpDir, { recursive: true });
});

test('loadDecisionsJsonl: returns empty array for missing file', () => {
  const loaded = loadDecisionsJsonl('/nonexistent/path/decisions.jsonl');
  assert.deepStrictEqual(loaded, []);
});

test('loadLatestNightlyReport: returns null for missing dir', () => {
  const report = loadLatestNightlyReport('/nonexistent/reports');
  assert.strictEqual(report, null);
});

test('writeProposals: writes proposals to dated file', () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'lia-test-'));
  const proposals = [{ id: 'test-1', tipo: 'test', titolo: 'Test', evidenza: {}, azione_suggerita: 'test', richiede_approvazione: true }];
  const outPath = writeProposals(proposals, tmpDir);
  assert.ok(fs.existsSync(outPath));
  const content = JSON.parse(fs.readFileSync(outPath, 'utf8'));
  assert.ok(content.generated_at);
  assert.strictEqual(content.proposals.length, 1);
  fs.rmSync(tmpDir, { recursive: true });
});