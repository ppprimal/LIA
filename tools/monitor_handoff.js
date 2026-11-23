#!/usr/bin/env node
// Monitor dell'handoff LIA: verifica che i task di successo producano
// file datati + riga su HISTORY.md, senza segreti in chiaro, e che il
// processo in ascolto sia stato avviato dopo l'ultima modifica di server.js.
const fs = require('fs');
const path = require('path');
const os = require('os');
const { spawnSync } = require('child_process');

const DEFAULT_DIR = path.join(os.homedir(), 'Documents', 'AI-Agent-Memory', 'sessions');
const SERVER_JS = path.join(__dirname, '..', 'backend', 'server.js');
const PORT = process.env.PORT || '5000';
const HISTORY_MARKER = '— LIA —';
const FILE_MARKER = '# Handoff sessione LIA';
const SECRET_RE = /ntn_[A-Za-z0-9]+|sk-[A-Za-z0-9]+/;

function parseArgs(argv) {
  const opts = { dir: DEFAULT_DIR, watch: false, intervalMs: 60000, checkServer: true };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === '--watch') opts.watch = true;
    else if (a === '--no-server') opts.checkServer = false;
    else if (a === '--dir' && argv[i + 1]) opts.dir = path.resolve(argv[++i]);
    else if (a === '--interval' && argv[i + 1]) opts.intervalMs = Math.max(1000, parseInt(argv[++i], 10) || 60000);
    else if (a === '--help') { console.log('uso: node tools/monitor_handoff.js [--watch] [--interval MS] [--dir PATH] [--no-server]'); process.exit(0); }
  }
  return opts;
}

function historyEntries(dir) {
  const p = path.join(dir, 'HISTORY.md');
  if (!fs.existsSync(p)) return [];
  return fs.readFileSync(p, 'utf8').split(/\r?\n/).filter(l => l.includes(HISTORY_MARKER));
}

function stampOf(line) {
  const m = line.match(/(\d{4}-\d{2}-\d{2}) (\d{2}:\d{2})/);
  return m ? m[1] + '-' + m[2].replace(':', '') : null;
}

function checkHandoffs(dir) {
  const entries = historyEntries(dir);
  let files = [];
  try { files = fs.readdirSync(dir).filter(f => f.endsWith('.md')); } catch {}
  const missing = [];
  const leaks = [];
  let checked = 0;
  for (const line of entries) {
    const stamp = stampOf(line);
    if (!stamp) continue;
    const candidates = files.filter(f => f.startsWith(stamp + '-'));
    const liaFiles = candidates.filter(f => {
      try { return fs.readFileSync(path.join(dir, f), 'utf8').includes(FILE_MARKER); } catch { return false; }
    });
    if (liaFiles.length === 0) { missing.push(line); continue; }
    checked++;
    for (const f of liaFiles) {
      let content = '';
      try { content = fs.readFileSync(path.join(dir, f), 'utf8'); } catch {}
      if (SECRET_RE.test(content)) leaks.push(f);
    }
  }
  return { total: entries.length, checked, missing, leaks, latest: entries[entries.length - 1] || null };
}

function checkServer() {
  let pid = '';
  try {
    const listing = spawnSync('ps', ['-axo', 'pid=,command='], { encoding: 'utf8', timeout: 5000 });
    for (const row of (listing.stdout || '').split(/\r?\n/)) {
      const m = row.match(/^\s*(\d+)\s+(.*)$/);
      if (m && /backend\/server\.js/.test(m[2])) { pid = m[1].trim(); break; }
    }
  } catch {}
  if (!pid) return { status: 'down', pid: null };
  let started = NaN;
  try {
    const p = spawnSync('ps', ['-p', pid, '-o', 'lstart='], { encoding: 'utf8', timeout: 5000 });
    started = new Date((p.stdout || '').trim()).getTime();
  } catch {}
  let modified = NaN;
  try { modified = fs.statSync(SERVER_JS).mtimeMs; } catch {}
  if (!isNaN(started) && !isNaN(modified) && started < modified) {
    return { status: 'stale', pid, started: new Date(started).toISOString(), modified: new Date(modified).toISOString() };
  }
  return { status: 'fresh', pid, started: isNaN(started) ? null : new Date(started).toISOString() };
}

function snapshot(opts) {
  const handoffs = checkHandoffs(opts.dir);
  const server = opts.checkServer ? checkServer() : { status: 'skipped' };
  const healthy = server.status !== 'stale' && server.status !== 'down'
    && handoffs.missing.length === 0 && handoffs.leaks.length === 0;
  return { handoffs, server, healthy };
}

function render(s) {
  const lines = [];
  lines.push('[' + new Date().toISOString() + '] handoff LIA'
    + ' | voci=' + s.handoffs.total
    + ' | file verificati=' + s.handoffs.checked
    + ' | ultima=' + (s.handoffs.latest || 'nessuna'));
  lines.push('  server=' + s.server.status
    + (s.server.pid ? ' pid=' + s.server.pid : '')
    + (s.server.status === 'stale' ? ' (avviato ' + s.server.started + ' PRIMA della modifica ' + s.server.modified + ')' : ''));
  if (s.handoffs.missing.length) lines.push('  MANCANTI (' + s.handoffs.missing.length + '): ' + s.handoffs.missing.slice(0, 3).join(' || '));
  if (s.handoffs.leaks.length) lines.push('  SEGRETI IN CHIARO (' + s.handoffs.leaks.length + '): ' + s.handoffs.leaks.slice(0, 3).join(', '));
  lines.push('  esito=' + (s.healthy ? 'OK' : 'PROBLEMA'));
  return lines.join('\n');
}

function main() {
  const opts = parseArgs(process.argv.slice(2));
  const first = snapshot(opts);
  console.log(render(first));
  if (!opts.watch) process.exit(first.healthy ? 0 : 1);
  let prev = JSON.stringify(first);
  const timer = setInterval(() => {
    const s = snapshot(opts);
    const sig = JSON.stringify(s);
    if (sig !== prev) { console.log(render(s)); prev = sig; }
  }, opts.intervalMs);
  process.on('SIGINT', () => { clearInterval(timer); process.exit(0); });
}

if (require.main === module) main();
module.exports = { parseArgs, historyEntries, stampOf, checkHandoffs, snapshot, render };
