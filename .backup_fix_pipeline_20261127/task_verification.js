'use strict';

// Modulo puro di verifica esiti task. Nessuna dipendenza esterna:
// fs viene usato solo come default in verifyRequestedOutputs quando
// il chiamante non passa un fsLike (i test passano un fs finto).

const OUTPUT_VERBS = [
  'crea', 'creare', 'creato', 'scrivi', 'scrivere', 'scritto', 'salva', 'salvare', 'salvato',
  'genera', 'generare', 'generato', 'esporta', 'esportare', 'produci', 'produrre',
  'redigi', 'compila', 'costruisci',
  'create', 'write', 'save', 'generate', 'export', 'produce', 'build',
];

const ACTION_VERBS = [
  ...OUTPUT_VERBS,
  'implementa', 'implementare', 'modifica', 'modificare', 'aggiorna', 'aggiornare',
  'cancella', 'cancellare', 'elimina', 'eliminare', 'esegui', 'eseguire', 'lancia', 'lanciare',
  'avvia', 'avviare', 'installa', 'installare', 'correggi', 'correggere', 'aggiungi', 'aggiungere',
  'rimuovi', 'rimuovere', 'sposta', 'spostare', 'rinomina', 'rinominare', 'copia', 'copiare',
  'scarica', 'scaricare', 'carica', 'caricare', 'pubblica', 'pubblicare',
  'implement', 'modify', 'update', 'delete', 'remove', 'execute', 'run', 'install',
  'download', 'upload', 'fix', 'add', 'move', 'rename', 'copy', 'deploy', 'publish',
];

function escapeRe(s) {
  return String(s).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

const OUTPUT_VERB_RE = new RegExp('\\b(' + OUTPUT_VERBS.map(escapeRe).join('|') + ')\\b', 'i');
const ACTION_VERB_RE = new RegExp('\\b(' + ACTION_VERBS.map(escapeRe).join('|') + ')\\b', 'i');
const EXTERNAL_SEARCH_RE = /\b(cerca|ricerca|search|trova|find)\b[^.\n]{0,80}\b(github|web|internet|online|gh)\b|\b(github|web|internet)\b[^.\n]{0,40}\b(cerca|ricerca|search)\b/i;
const READ_FILE_RE = /\b(leggi|apri|read|open)\b[^.\n]{0,80}(\/[^\s]+|\bfile\b|\.(js|md|json|txt|html|css|py)\b)/i;

function isActionTask(task) {
  if (typeof task !== 'string') return false;
  const text = task.trim();
  if (!text) return false;
  if (extractRequestedOutputPaths(text).length > 0) return true;
  if (EXTERNAL_SEARCH_RE.test(text)) return true;
  if (READ_FILE_RE.test(text)) return true;
  return ACTION_VERB_RE.test(text);
}

function extractRequestedOutputPaths(task) {
  if (typeof task !== 'string' || !task) return [];
  const results = [];
  const seen = new Set();
  const re = /(?<![A-Za-z0-9_.\-/])(\/(?:[A-Za-z0-9._~\-]+\/)*[A-Za-z0-9._~\-]*[A-Za-z0-9_~\-](?:\.[A-Za-z0-9]{1,10})?)/g;
  let m;
  while ((m = re.exec(task)) !== null) {
    let p = m[1];
    if (!p) continue;
    p = p.replace(/[.)]+$/, '');
    if (!p || p === '/') continue;
    const segments = p.split('/').filter(Boolean);
    const hasExtension = /\.[A-Za-z0-9]{1,10}$/.test(p);
    if (segments.length < 2 && !hasExtension) continue;
    const start = m.index;
    const windowStart = Math.max(0, start - 160);
    let before = task.slice(windowStart, start);
    const boundary = Math.max(before.lastIndexOf('\n'), before.lastIndexOf(';'));
    if (boundary >= 0) before = before.slice(boundary + 1);
    if (!OUTPUT_VERB_RE.test(before)) continue;
    if (!seen.has(p)) {
      seen.add(p);
      results.push(p);
    }
  }
  return results;
}

function verifyRequestedOutputs(task, fsLike) {
  const paths = extractRequestedOutputPaths(task);
  const fsImpl = fsLike || require('fs');
  const missing = [];
  for (const p of paths) {
    let ok = false;
    try {
      if (typeof fsImpl.existsSync === 'function') {
        ok = Boolean(fsImpl.existsSync(p));
      } else if (typeof fsImpl.exists === 'function') {
        ok = Boolean(fsImpl.exists(p));
      }
      if (ok && typeof fsImpl.statSync === 'function') {
        const st = fsImpl.statSync(p);
        if (st) {
          if (typeof st.isFile === 'function' && !st.isFile()) ok = false;
          else if (typeof st.size === 'number' && st.size <= 0) ok = false;
        }
      }
    } catch {
      ok = false;
    }
    if (!ok) missing.push(p);
  }
  return { ok: missing.length === 0, missing };
}

function deriveTaskStatus(eventsForTask) {
  if (!Array.isArray(eventsForTask)) return 'unknown';
  let status = 'unknown';
  for (const e of eventsForTask) {
    let name = '';
    if (typeof e === 'string') name = e;
    else if (e && typeof e === 'object') name = e.event || e.name || e.type || '';
    if (name === 'user') status = 'running';
    else if (name === 'done') status = 'completed';
    else if (name === 'error') status = 'failed';
  }
  return status;
}

module.exports = {
  isActionTask,
  extractRequestedOutputPaths,
  verifyRequestedOutputs,
  deriveTaskStatus,
};
