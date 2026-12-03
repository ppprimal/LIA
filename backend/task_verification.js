'use strict';

const path = require('path');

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
    if (/^\/api(\/|$)/i.test(p) || /^\/(v1|health|static|assets|mcp)(\/|$)/i.test(p)) continue;
    const start = m.index;
    const windowStart = Math.max(0, start - 160);
    let before = task.slice(windowStart, start);
    const boundary = Math.max(
      before.lastIndexOf('\n'),
      before.lastIndexOf(';'),
      before.lastIndexOf('. '),
      before.lastIndexOf('? '),
      before.lastIndexOf('! ')
    );
    if (boundary >= 0) before = before.slice(boundary + 1);
    if (/\b(GET|POST|PUT|PATCH|DELETE|HEAD|OPTIONS)\s*$/i.test(before)) continue;
    if (/(https?:\/\/|\/\/)[^\s]*$/i.test(before)) continue;
    if (!OUTPUT_VERB_RE.test(before)) continue;
    if (!seen.has(p)) {
      seen.add(p);
      results.push(p);
    }
  }
  return results;
}

function hasFileInsideDir(dirPath, fsImpl, seen) {
  seen = seen || new Set();
  if (seen.has(dirPath)) return false;
  seen.add(dirPath);
  let entries = null;
  try {
    if (typeof fsImpl.readdirSync === 'function') entries = fsImpl.readdirSync(dirPath);
    else if (typeof fsImpl.readdir === 'function') entries = fsImpl.readdir(dirPath);
  } catch {
    entries = null;
  }
  if (!Array.isArray(entries)) return false;
  if (entries.length === 0) return false;
  for (const entry of entries) {
    const name = (entry && typeof entry === 'object' && entry.name) ? entry.name : entry;
    const child = path.join(dirPath, String(name));
    let st = null;
    try {
      if (typeof fsImpl.statSync === 'function') st = fsImpl.statSync(child);
    } catch {
      st = null;
    }
    if (st && typeof st.isDirectory === 'function' && st.isDirectory()) {
      if (hasFileInsideDir(child, fsImpl, seen)) return true;
    } else if (st && typeof st.isFile === 'function' && st.isFile()) {
      return true;
    } else if (st === null) {
      return true;
    }
  }
  return false;
}

// Percorsi relativi di output dichiarati nel task (es. ".handoffs/X-report.md",
// ".handoffs/foto.png", "frontend/src/app.js").
// Il modulo storico riconosceva solo path assoluti: per questo intere task
// della notte (report e screenshot con path relativi) risultavano "completate"
// senza che nessun artefatto esistesse davvero.
const RELATIVE_OUTPUT_RE = /(?<![A-Za-z0-9_.\-/])((?:\.handoffs|frontend|backend|test|tools|database_vault)\/[A-Za-z0-9._~\-/]*[A-Za-z0-9_~\-]\.(?:md|png|jpg|jpeg|json|js|html|css|py|txt|log))/g;

function extractRelativeOutputPaths(task) {
  if (typeof task !== 'string' || !task) return [];
  const results = [];
  const seen = new Set();
  let m;
  RELATIVE_OUTPUT_RE.lastIndex = 0;
  while ((m = RELATIVE_OUTPUT_RE.exec(task)) !== null) {
    const p = m[1];
    if (!p || seen.has(p)) continue;
    seen.add(p);
    results.push(p);
  }
  return results;
}

function extractAllRequestedOutputs(task) {
  const all = [...extractRequestedOutputPaths(task), ...extractRelativeOutputPaths(task)];
  return [...new Set(all)];
}

const PNG_SIGNATURE = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];

function checkOutputContent(p, fsImpl) {
  // Restituisce null se l'artefatto e' accettabile, altrimenti il motivo.
  let st = null;
  try {
    if (typeof fsImpl.statSync === 'function') st = fsImpl.statSync(p);
  } catch {
    return 'inesistente';
  }
  if (!st) return 'inesistente';
  if (typeof st.isDirectory === 'function' && st.isDirectory()) {
    return hasFileInsideDir(p, fsImpl) ? null : 'cartella vuota';
  }
  if (typeof st.size === 'number' && st.size <= 0) return 'file vuoto';
  const ext = path.extname(p).toLowerCase();
  if (ext === '.md' && p.includes('.handoffs') && typeof st.size === 'number' && st.size < 100) return 'report troppo corto (<100 byte)';
  if (ext === '.json') {
    try {
      const raw = typeof fsImpl.readFileSync === 'function' ? fsImpl.readFileSync(p, 'utf8') : null;
      if (raw != null) JSON.parse(String(raw));
    } catch {
      return 'json non valido';
    }
  }
  if (ext === '.png') {
    if (typeof st.size === 'number' && st.size < 8000) return 'screenshot troppo piccolo (<8 KB), probabile cattura vuota';
    try {
      if (typeof fsImpl.readFileSync === 'function') {
        const buf = fsImpl.readFileSync(p);
        const head = Array.from(buf.slice(0, 8));
        if (!PNG_SIGNATURE.every((b, i) => head[i] === b)) return 'png senza firma PNG valida';
      }
    } catch {
      return 'png illeggibile';
    }
  }
  return null;
}

function verifyRequestedOutputs(task, fsLike, baseDir) {
  const paths = extractAllRequestedOutputs(task);
  const fsImpl = fsLike || require('fs');
  const missing = [];
  const details = [];
  const base = baseDir || process.cwd();
  for (const p of paths) {
    const resolved = path.isAbsolute(p) ? p : path.join(base, p);
    let reason = null;
    try {
      if (typeof fsImpl.existsSync === 'function' && !fsImpl.existsSync(resolved)) {
        reason = 'inesistente';
      } else {
        reason = checkOutputContent(resolved, fsImpl);
      }
    } catch {
      reason = 'inesistente';
    }
    if (reason) {
      // missing resta la lista di soli path (contratto storico);
      // il motivo per esteso vive in details.
      missing.push(p);
      details.push(p + ' (' + reason + ')');
    }
  }
  return { ok: missing.length === 0, missing, details };
}

// Criteri di accettazione dichiarati PRIMA dell'esecuzione e verificati DOPO:
// il worker propone la chiusura, il cancello deterministico decide sui fatti.
// Il giudizio semantico (qualita', aderenza alla richiesta) resta
// all'amministrazione/Council, che riceve questi esiti come evidenza.
function buildAcceptanceCriteria(task) {
  const outputs = extractAllRequestedOutputs(task).map((p) => ({
    type: 'artefatto',
    path: p,
    atteso: 'esiste, non vuoto, contenuto plausibile per estensione',
  }));
  return { outputs, richiedeArtefatti: outputs.length > 0, azione: isActionTask(task) };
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
  extractRelativeOutputPaths,
  extractAllRequestedOutputs,
  buildAcceptanceCriteria,
  verifyRequestedOutputs,
  deriveTaskStatus,
};
