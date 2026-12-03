'use strict';

/**
 * FIX-PROBE-DEDUP: dedup persistente per task-probe/smoke-test.
 *
 * Un probe e' un task breve e banale che verifica l'esito di un canale
 * (harness/modello): es. "rispondi solo ciao", "prova a rispondere", "check se
 * il modello e attivo". Prima del FIX nessun componente registrava l'esito di
 * un probe: ogni ciclo ripeteva il test da zero (60 probe in ~71 minuti ->
 * 60 sessioni harness).
 *
 * Qui: l'esito del probe viene salvato (JSONL, stesso pattern di task_queue /
 * decisions del progetto) con timestamp; un nuovo probe identico entro la
 * finestra di 30 minuti viene saltato e riusa l'esito salvato. Un esito
 * negativo (rate limit / 429 / quota) blocca il canale per il cooldown di 30
 * minuti: i probe successivi identici vengono saltati invece di spawnare processi.
 */

const fs = require('fs');
const path = require('path');

const PROBE_WINDOW_MS = 30 * 60 * 1000;
const PROBE_COOLDOWN_MS = 30 * 60 * 1000;

const PROBE_RE = /\b(rispondi\s+solo|risposta\s+sola|rispondi\s+(?:anche\s+)?(?:solo|soltanto)|prova\s+(?:a\s+)?(?:di\s+)?(?:far|fare|rispond|rispondere)|provaci|smoke\s+test|probe|ping|check\s+(?:se|stato|se\s+stai)|test\s+(?:di|se|con|se\s+il)|verifica\s+(?:se|che)|controlla\s+(?:se|se\s+stai|che)|quanto\s+sei|chi\s+sei|cosa\s+sei|come\s+stai|sei\s+(?:l'|un'|vivo|attivo|online|pronto|presente|qui|anche\s+tu|tu)|ciao|hello|ok\s+(?:vale|va|ben|perfetto|bene)|va\s+(?:bene|benissimo)|benissimo|perfetto|bene)\b/i;

const PROBE_MAX_WORDS = 10;

const STATE_FILE = process.env.LIA_PROBE_DEDUP_STATE || path.join(__dirname, 'probe_dedup_state.jsonl');

function normalizeTask(task) {
  return String(task || '')
    .toLowerCase()
    .replace(/[?!.,;:"'()]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function taskWordCount(task) {
  return normalizeTask(task).split(' ').filter(Boolean).length;
}

function isProbeTask(task) {
  const norm = normalizeTask(task);
  if (!norm) return false;
  if (taskWordCount(task) > PROBE_MAX_WORDS) return false;
  return PROBE_RE.test(norm);
}

function dedupKey(task, harness, model) {
  return [normalizeTask(task), String(harness || 'any'), String(model || 'any')].join('|');
}

function loadState() {
  const entries = [];
  try {
    if (fs.existsSync(STATE_FILE)) {
      const raw = fs.readFileSync(STATE_FILE, 'utf8');
      for (const line of raw.split('\n')) {
        const t = String(line || '').trim();
        if (!t) continue;
        try {
          const e = JSON.parse(t);
          if (e && e.dedup_key) entries.push(e);
        } catch { /* riga corrupta: skip */ }
      }
    }
  } catch { /* stato non leggibile: vuoto */ }
  return entries;
}

function saveState(entries) {
  try {
    fs.writeFileSync(STATE_FILE, entries.map(e => JSON.stringify(e)).join('\n') + '\n', 'utf8');
  } catch { /* persistenza non critica */ }
}

let stateCache = null;

function getState() {
  if (stateCache) return stateCache;
  stateCache = loadState();
  return stateCache;
}

function resetProbeDedup() {
  stateCache = [];
  try { fs.writeFileSync(STATE_FILE, '', 'utf8'); } catch { /* noop */ }
  return { cleared: true };
}

function shouldSkipProbe(task, ctx) {
  const opts = ctx || {};
  if (!isProbeTask(task)) return { skip: false };
  const now = Number(opts.now) || Date.now();
  const entries = getState();
  const key = dedupKey(task, opts.harness, opts.model);
  let entry = null;
  let idx = -1;
  for (let i = entries.length - 1; i >= 0; i--) {
    if (entries[i].dedup_key === key) { entry = entries[i]; idx = i; break; }
  }
  if (!entry) {
    // Fallback effettivo (es. opencode->aider): la chiave registrata usa
    // l'harness che ha davvero eseguito, quella decisa usa il previsto.
    // Un probe verifica che il sistema risponda: riusa l'esito ok dello
    // stesso task entro finestra anche se l'harness effettivo differisce.
    const norm = normalizeTask(task);
    for (let i = entries.length - 1; i >= 0; i--) {
      if (entries[i].task === norm) { entry = entries[i]; idx = i; break; }
    }
  }
  if (!entry) return { skip: false };
  const created = Date.parse(entry.created_at || '') || 0;
  const age = now - created;
  if (age < 0 || age >= PROBE_WINDOW_MS) return { skip: false };
  if (entry.outcome === 'ok') {
    return { skip: true, reason: 'probe_dedup: riusa esito ok entro 30 min', savedOutcome: entry, dedup_key: key };
  }
  const blockedUntil = Number(entry.blocked_until || 0);
  if (blockedUntil > now) {
    return { skip: true, reason: 'probe_dedup: cooldown attivo dopo esito negativo', savedOutcome: entry, dedup_key: key };
  }
  return { skip: false };
}

function recordProbeOutcome(task, ctx) {
  const opts = ctx || {};
  const out = { recorded: false };
  if (!isProbeTask(task)) return out;
  const now = Number(opts.now) || Date.now();
  const entries = getState();
  const key = dedupKey(task, opts.harness, opts.model);
  let idx = -1;
  for (let i = entries.length - 1; i >= 0; i--) {
    if (entries[i].dedup_key === key) { idx = i; break; }
  }
  const entry = {
    dedup_key: key,
    task: normalizeTask(task),
    harness: String(opts.harness || 'any'),
    model: String(opts.model || 'any'),
    outcome: opts.ok ? 'ok' : 'ko',
    response: String(opts.response || ''),
    created_at: new Date(now).toISOString(),
    blocked_until: opts.ok ? 0 : (now + PROBE_COOLDOWN_MS)
  };
  if (idx >= 0) entries[idx] = entry;
  else entries.push(entry);
  saveState(entries);
  out.recorded = true;
  out.entry = entry;
  return out;
}

module.exports = {
  PROBE_WINDOW_MS,
  PROBE_COOLDOWN_MS,
  isProbeTask,
  normalizeTask,
  taskWordCount,
  dedupKey,
  shouldSkipProbe,
  recordProbeOutcome,
  resetProbeDedup,
  getState
};
