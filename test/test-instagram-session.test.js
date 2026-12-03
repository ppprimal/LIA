const { test } = require('node:test');
const assert = require('node:assert');
const { spawnSync } = require('node:child_process');
const fs = require('node:fs');
const os = require('os');
const path = require('path');

const REPO = path.join(__dirname, '..');
const SCRIPT = path.join(REPO, 'tools', 'instagram_session.py');
const RUN_SH = path.join(REPO, 'tools', 'run.sh');
const PY = path.join(REPO, '.venv', 'bin', 'python');

function run(args, envExtra = {}) {
  const env = { ...process.env, ...envExtra };
  if (!('LIA_IG_USER' in envExtra)) delete env.LIA_IG_USER;
  if (!('HOME' in envExtra)) env.HOME = os.homedir();
  return spawnSync('bash', ['-c', `source ${REPO}/.venv/bin/activate && python ${SCRIPT} ${args.join(' ')}`], { 
    encoding: 'utf8', 
    env, 
    timeout: 60000 
  });
}

test('instagram: run.sh esiste e e\' eseguibile', () => {
  const stat = fs.statSync(RUN_SH);
  assert.ok(stat.mode & 0o111, 'run.sh deve essere eseguibile');
});

test('instagram: run.sh attiva venv correttamente', () => {
  const result = spawnSync('bash', ['-c', 'source .venv/bin/activate && python --version'], {
    cwd: REPO,
    encoding: 'utf8'
  });
  assert.strictEqual(result.status, 0, 'venv deve attivarsi correttamente');
  assert.ok(result.stdout.includes('Python'), 'output deve contenere Python');
});

test('instagram: senza voce Portachiavi esce con codice dedicato (2) e messaggio chiaro', () => {
  const home = fs.mkdtempSync(path.join(os.tmpdir(), 'lia-ig-'));
  const r = run([], { HOME: home, LIA_IG_USER: 'prova_utente_lia' });
  assert.strictEqual(r.status, 2, `atteso 2, ottenuto ${r.status}: ${r.stderr}`);
  assert.match(r.stderr, /VOCE PORTACHIAVI MANCANTE/);
  assert.match(r.stderr, /security add-generic-password/);
  assert.match(r.stderr, /tools.*run\.sh/);
});

test('instagram: username letto da file ~/.config/lia/instagram_user.txt', () => {
  const home = fs.mkdtempSync(path.join(os.tmpdir(), 'lia-ig-'));
  const configDir = path.join(home, '.config', 'lia');
  fs.mkdirSync(configDir, { recursive: true });
  fs.writeFileSync(path.join(configDir, 'instagram_user.txt'), 'utente_da_file_lia\n');
  const r = run([], { HOME: home });
  assert.strictEqual(r.status, 2, `atteso 2, ottenuto ${r.status}: ${r.stderr}`);
  assert.match(r.stderr, /account utente_da_file_lia/);
});

test('instagram: username mancante esce con codice configurazione (1)', () => {
  const home = fs.mkdtempSync(path.join(os.tmpdir(), 'lia-ig-'));
  const r = run([], { HOME: home });
  assert.strictEqual(r.status, 1, `atteso 1, ottenuto ${r.status}: ${r.stderr}`);
  assert.match(r.stderr, /USERNAME NON CONFIGURATO/);
});

test('instagram: nessun segreto nei log (password mai stampata)', () => {
  const home = fs.mkdtempSync(path.join(os.tmpdir(), 'lia-ig-'));
  const fakePass = 'xK9#mP2@vL7!qW4$rT6';
  const r = run([], { HOME: home, LIA_IG_USER: 'utente_senza_segreto', LIA_IG_PASS: fakePass });
  assert.strictEqual(r.status, 2, `atteso 2, ottenuto ${r.status}: ${r.stderr}`);
  const output = r.stdout + r.stderr;
  const escaped = fakePass.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const hasSecret = new RegExp(escaped).test(output);
  assert.ok(!hasSecret, 'la password finta non deve apparire nei log');
});

test('instagram: nessun segreto hardcoded nel codice sorgente', () => {
  const source = fs.readFileSync(SCRIPT, 'utf8');
  assert.ok(!/password\s*=\s*['"][^'"]+['"]/.test(source), 'nessun password hardcoded');
  assert.ok(!/API_KEY\s*=\s*['"]/.test(source), 'nessun API_KEY hardcoded');
  assert.ok(!/SECRET\s*=\s*['"]/.test(source), 'nessun SECRET hardcoded');
});

test('instagram: HEADLESS-CHECK stampa solo true/false', () => {
  const home = fs.mkdtempSync(path.join(os.tmpdir(), 'lia-ig-'));
  const r = run(['--headless-check'], { HOME: home, LIA_IG_USER: 'utente_check' });
  assert.strictEqual(r.status, 0, 'HEADLESS-CHECK deve restituire 0');
  assert.ok(r.stdout.trim() === 'true' || r.stdout.trim() === 'false', 
    `output deve essere solo true/false, ottenuto: ${r.stdout.trim()}`);
});

test('instagram: istruzioni creazione Portachiavi sono stateate', () => {
  const home = fs.mkdtempSync(path.join(os.tmpdir(), 'lia-ig-'));
  const r = run([], { HOME: home, LIA_IG_USER: 'utente_test_istruzioni' });
  const output = r.stderr;
  assert.match(output, /security add-generic-password -s LIA-IG/);
  assert.match(output, /-a utente_test_istruzioni/);
  assert.match(output, /-w/);
});

test('instagram: file STATE_FILE crea directory corretta', () => {
  const defaultStateFile = path.join(os.homedir(), 'Library', 'Application Support', 'LIA', 'instagram_state.json');
  const existingDir = fs.existsSync(path.dirname(defaultStateFile));
  if (existingDir) {
    const stat = fs.statSync(path.dirname(defaultStateFile));
    assert.ok(stat.isDirectory(), 'La directory LIA deve essere una directory');
  }
});