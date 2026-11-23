const { test } = require('node:test');
const assert = require('node:assert');
const { execFileSync, spawnSync } = require('node:child_process');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const GATE = path.join(__dirname, '..', 'tools', 'frontend_loop_gate.py');

function cycle(events) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'gate-'));
  const log = path.join(dir, 'cycle.json');
  const used = path.join(dir, 'used.txt');
  fs.writeFileSync(used, 'vecchio/repo-usata\n');
  fs.writeFileSync(log, events.map(e => JSON.stringify(e)).join('\n'));
  return { log, used };
}
const run = (log, used, extra = []) =>
  spawnSync('python3', [GATE, '--log', log, '--used', used, ...extra], { encoding: 'utf8' });
const ev = (tool, input = {}) => ({ type: 'tool_use', part: { tool, state: { input } } });

test('gate: ciclo senza ricerca GitHub viene bloccato', () => {
  const { log, used } = cycle([ev('edit', { filePath: 'index.html' })]);
  const r = run(log, used);
  assert.notStrictEqual(r.status, 0);
  assert.match(r.stdout, /nessuna github_search/);
});

test('gate: repo gia usata viene rifiutata', () => {
  const { log, used } = cycle([
    ev('github_search_repositories', { query: 'css animations' }),
    ev('github_get_file_contents', { owner: 'vecchio', repo: 'repo-usata' }),
  ]);
  const r = run(log, used);
  assert.notStrictEqual(r.status, 0);
  assert.match(r.stdout, /gia' usate/);
});

test('gate: ricerca + repo nuova passa e viene registrata una sola volta', () => {
  const { log, used } = cycle([
    ev('github_search_repositories', { query: 'css animations' }),
    ev('github_get_file_contents', { owner: 'nuovo', repo: 'repo-fresca' }),
  ]);
  const r = run(log, used, ['--register']);
  assert.strictEqual(r.status, 0, r.stdout + r.stderr);
  assert.match(r.stdout, /nuovo\/repo-fresca/);
  const after = fs.readFileSync(used, 'utf8');
  assert.match(after, /nuovo\/repo-fresca/);
  // secondo ciclo con la stessa repo: ora deve essere rifiutata
  const r2 = run(log, used);
  assert.notStrictEqual(r2.status, 0);
});

test('gate review: valutazione completa passa, incompleta bloccata', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'gate-rev-'));
  const good = path.join(dir, 'good.json');
  fs.writeFileSync(good, JSON.stringify({ estetica: 4, performance: 6, bug_visivi: ['card che escono dal pannello'], verdetto: 'spazzatura', esito_correzione: 'nessuna' }));
  const ok = spawnSync('python3', [GATE, '--log', good, '--used', good, '--review-json', good], { encoding: 'utf8' });
  assert.strictEqual(ok.status, 0, ok.stdout);
  const bad = path.join(dir, 'bad.json');
  fs.writeFileSync(bad, JSON.stringify({ estetica: 99, verdetto: 'boh' }));
  const ko = spawnSync('python3', [GATE, '--log', bad, '--used', bad, '--review-json', bad], { encoding: 'utf8' });
  assert.notStrictEqual(ko.status, 0);
});
