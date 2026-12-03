// Auto-ingest debounced: dopo ogni task completato, schedula l'ingest asincrono
// delle collection Chroma. Debounce: 5 minuti (override test: LIA_AUTO_INGEST_DEBOUNCE_MS).
const { spawn } = require('child_process');
const path = require('path');
const fs = require('fs');

const PY = '/Users/apple/Desktop/LIA/.venv/bin/python';
const ROOT = '/Users/apple/Desktop/LIA';
const LOG_DIR = process.env.LIA_AUTO_INGEST_LOG_DIR || '/Volumes/OMEGA_rw/LIA_LOGS';

// session_loop.py e' il productor reale delle sessioni: estrae le sessioni nuove,
// le classifica via LIA e chiama store_sessions.py add con i record su stdin.
// Chiamare store_sessions.py add senza stdin fallisce con "records required".
const INGEST_SCRIPTS = [
  { script: 'tools/session_loop.py', args: ['--batch-size', '5', '--batches', '1'], name: 'sessions' },
  { script: 'database_vault/ingest_grafo.py', args: [], name: 'grafo' },
  { script: 'database_vault/ingest_graphify.py', args: [], name: 'graphify' },
  { script: 'database_vault/ingest_handoffs.py', args: [], name: 'handoffs' },
  { script: 'database_vault/ingest_skill_repo.py', args: [], name: 'skill_repo' },
];

function debounceMs() {
  const v = Number(process.env.LIA_AUTO_INGEST_DEBOUNCE_MS);
  return Number.isFinite(v) && v >= 0 ? v : 5 * 60 * 1000;
}

let timer = null;
let running = false;
let rerunRequested = false;
let lastReason = null;
let lastScheduledAt = null;
let runner = null;

function setRunner(fn) {
  runner = typeof fn === 'function' ? fn : null;
}

function getState() {
  const delay = debounceMs();
  return {
    debounceMs: delay,
    timerActive: timer !== null,
    scheduledAt: lastScheduledAt,
    msRemaining: timer ? Math.max(0, lastScheduledAt + delay - Date.now()) : 0,
    running,
    lastReason,
    scripts: INGEST_SCRIPTS.map(s => s.script),
  };
}

function resetForTest() {
  if (timer) clearTimeout(timer);
  timer = null;
  running = false;
  rerunRequested = false;
  lastReason = null;
  lastScheduledAt = null;
  runner = null;
}

function scheduleIngest(reason) {
  const label = reason || 'task';
  if (timer) clearTimeout(timer);
  lastReason = label;
  lastScheduledAt = Date.now();
  timer = setTimeout(() => {
    timer = null;
    runIngest(label);
  }, debounceMs());
  console.log('[auto_ingest] schedulato ingest tra ' + Math.round(debounceMs() / 1000) + 's (reason: ' + label + ')');
  return getState();
}

function runIngest(reason) {
  if (running) {
    console.log('[auto_ingest] ingest gia in corso, richiedo rerun');
    rerunRequested = true;
    return getState();
  }
  running = true;
  const label = reason || lastReason || 'task';
  const execute = runner || spawnScripts;
  const finalize = () => {
    running = false;
    if (rerunRequested) {
      rerunRequested = false;
      scheduleIngest('rerun:' + label);
    }
  };
  try {
    Promise.resolve(execute(label)).then(finalize, (err) => {
      console.error('[auto_ingest] errore ingest:', (err && err.message) || err);
      finalize();
    });
  } catch (err) {
    console.error('[auto_ingest] errore ingest:', (err && err.message) || err);
    finalize();
  }
  return getState();
}

function spawnScripts(reason) {
  return new Promise((resolve) => {
    fs.mkdirSync(LOG_DIR, { recursive: true });
    const logStream = fs.createWriteStream(path.join(LOG_DIR, 'auto_ingest.log'), { flags: 'a' });
    logStream.write('\n=== auto_ingest ' + new Date().toISOString() + ' reason=' + reason + ' ===\n');

    let pending = INGEST_SCRIPTS.length;
    let finished = false;
    const finish = () => {
      if (finished) return;
      finished = true;
      logStream.end(resolve);
    };

    for (const { script, args, name } of INGEST_SCRIPTS) {
      let child;
      try {
        child = spawn(PY, [path.join(ROOT, script), ...args], {
          cwd: ROOT,
          stdio: ['ignore', 'pipe', 'pipe'],
          detached: true,
          env: { ...process.env, PYTHONUNBUFFERED: '1', ANONYMIZED_TELEMETRY: 'False' },
        });
      } catch (e) {
        logStream.write('[' + name + '] spawn-error=' + e.message + '\n');
        if (--pending <= 0) finish();
        continue;
      }
      child.unref();
      child.stdout.on('data', d => logStream.write('[' + name + '] ' + d));
      child.stderr.on('data', d => logStream.write('[' + name + '] ERR ' + d));
      child.on('error', e => logStream.write('[' + name + '] error=' + e.message + '\n'));
      let closed = false;
      child.on('close', (code) => {
        if (closed) return;
        closed = true;
        logStream.write('[' + name + '] exit=' + code + '\n');
        if (--pending <= 0) finish();
      });
    }
  });
}

module.exports = {
  scheduleIngest, runIngest, getState, setRunner, resetForTest,
  INGEST_SCRIPTS, debounceMs,
};
