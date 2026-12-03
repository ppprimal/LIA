'use strict';

const fs = require('fs');
const path = require('path');
const { profiloPerServer, profiloRetrievalText, normalizeServerName } = require('./mcp_profili');

const MCP_CACHE_FILE = path.join(__dirname, '..', '..', 'database_vault', 'mcp_tools_cache.json');
const EVAL_CACHE_FILE = path.join(__dirname, '..', '..', 'database_vault', 'mcp_eval_cache.json');
const DISK_CACHE_TTL_MS = 24 * 60 * 60 * 1000; // 24h
const EVAL_CACHE_TTL_MS = 10 * 60 * 1000; // 10 min
const EVAL_CACHE_MAX = 200;

function loadDiskCache() {
  try {
    if (fs.existsSync(MCP_CACHE_FILE)) {
      const data = JSON.parse(fs.readFileSync(MCP_CACHE_FILE, 'utf8'));
      if (data && typeof data === 'object' && data._ts && (Date.now() - data._ts < DISK_CACHE_TTL_MS)) {
        const m = new Map();
        for (const [k, v] of Object.entries(data)) {
          if (k === '_ts') continue;
          m.set(k, { at: data._ts, value: v });
        }
        return m;
      }
    }
  } catch {}
  return new Map();
}

function saveDiskCache(cache) {
  try {
    const obj = { _ts: Date.now() };
    for (const [k, v] of cache.entries()) obj[k] = v.value;
    const dir = path.dirname(MCP_CACHE_FILE);
    if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
    fs.writeFileSync(MCP_CACHE_FILE, JSON.stringify(obj), 'utf8');
  } catch {}
}

function loadEvalCache() {
  try {
    if (fs.existsSync(EVAL_CACHE_FILE)) {
      const data = JSON.parse(fs.readFileSync(EVAL_CACHE_FILE, 'utf8'));
      if (data && data._ts && Date.now() - data._ts < DISK_CACHE_TTL_MS) return new Map(Object.entries(data.entries || {}));
    }
  } catch {}
  return new Map();
}
function saveEvalCache(map) {
  try {
    const entries = {};
    for (const [k, v] of map.entries()) entries[k] = v;
    const dir = path.dirname(EVAL_CACHE_FILE);
    if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
    fs.writeFileSync(EVAL_CACHE_FILE, JSON.stringify({ _ts: Date.now(), entries }), 'utf8');
  } catch {}
}

const SERVER_TIMEOUT_MS = 15000;
const TOTAL_TIMEOUT_MS = 30000;
const BATCH_SIZE = 6;
const HEALTH_TIMEOUT_MS = 5000;

const CAPABILITIES = {
  github: ['github', 'repo', 'codice', 'code', 'issue', 'pr', 'pull request', 'repository', 'commit', 'branch', 'frontend', 'react', 'typescript', 'vite'],
  browsermcp: ['browser', 'web', 'screenshot', 'naviga', 'navigazione', 'click', 'scroll', 'dom', 'ui test'],
  'agent360-browser': ['browser', 'web', 'screenshot', 'naviga', 'navigazione', 'automazione', 'playwright'],
  camofox: ['browser', 'web', 'screenshot', 'stealth', 'navigazione', 'fingerprint'],
  filesystem: ['file', 'cartella', 'leggi', 'scrivi', 'read', 'write', 'directory', 'ls', 'cat', 'mkdir'],
  exa: ['ricerca', 'web', 'notizie', 'search', 'news', 'ricerca web', 'deep research'],
  firecrawl: ['ricerca', 'web', 'scrape', 'crawl', 'estrazione', 'estrazione contenuto'],
  figma: ['design', 'grafica', 'ui', 'ux', 'figma', 'prototipo', 'componenti', 'layout'],
  canva: ['design', 'grafica', 'immagine', 'template', 'canva'],
  framer: ['framer', 'cms framer', 'sito framer', 'framer project'],
  motion: ['animazione', 'motion', 'framer-motion', 'transition', 'spring', 'react animation', 'animate', 'layoutId', 'useMotionValue'],
  unsplash: ['immagine', 'foto', 'stock', 'unsplash', 'sfondo'],
  pinterest: ['immagine', 'design', 'ispirazione', 'pinterest', 'moodboard'],
  'scrcpy-mcp': ['android', 'telefono', 'schermo', 'screen', 'mobile', 'device', 'scrcpy'],
  'code-exec': ['codice', 'esegui', 'script', 'python', 'javascript', 'node', 'run', 'eval'],
  sequentialthinking: ['ragiona', 'piano', 'complesso', 'step', 'ragionamento', 'planning', 'catena'],
  context7: ['documentazione', 'libreria', 'api', 'docs', 'lib', 'package', 'npm', 'versione'],
  slack: ['messaggio', 'canale', 'slack', 'chat', 'notifica', 'post'],
  reddit: ['reddit', 'subreddit', 'post', 'commento', 'community'],
  subito: ['annunci', 'subito', 'vendita', 'usato', 'marketplace', 'auto', 'casa'],
  'obsidian-memory': ['memoria', 'note', 'vault', 'obsidian', 'grafo', 'knowledge'],
  'memory-graph': ['memoria', 'grafo', 'knowledge graph', 'entita', 'relazioni'],
  'agent-memory': ['memoria', 'sessione', 'conversazione', 'long-term', 'ricorda'],
  joho: ['prezzi', 'prodotti', 'ricerca prodotti', 'price', 'product', 'shopping', 'ecommerce'],
  'n8n-mcp': ['workflow', 'automazione', 'n8n', 'automation', 'pipeline', 'orchestrazione'],
  vectorcraft: ['vettori', 'svg', 'illustrazione', 'vector', 'grafica vettoriale', 'drawing'],
  shot: ['screenshot', 'cattura', 'schermo', 'screen capture'],
  everything: ['generico', 'utility', 'tool', 'varie', 'misc'],
  openwork: ['generico', 'workspace', 'tool', 'utility']
};

const RUOLI_MCP = {
  amministrazione: ['github', 'obsidian-memory', 'agent-memory', 'memory-graph', 'exa', 'firecrawl', 'context7', 'sequentialthinking'],
  worker: null
};

function serverConsentitiPerRuolo(ruolo) {
  if (!ruolo) return null;
  const lista = RUOLI_MCP[ruolo];
  return Array.isArray(lista) ? new Set(lista) : null;
}

const TOOLS_CACHE = loadDiskCache();
const EVAL_CACHE = loadEvalCache();
const CACHE_TTL_MS = 5 * 60 * 1000;

function getMcpToolsCached(name, listMcpToolsFn) {
  const now = Date.now();
  const cached = TOOLS_CACHE.get(name);
  if (cached && now - cached.at < CACHE_TTL_MS) return Promise.resolve(cached.value);
  return listMcpToolsFn(name).then(result => {
    const toolsOk = result && Array.isArray(result.tools) && result.tools.length > 0;
    if (!toolsOk) return result;
    TOOLS_CACHE.set(name, { at: now, value: result });
    if (TOOLS_CACHE.size % 5 === 0 || TOOLS_CACHE.size <= 3) saveDiskCache(TOOLS_CACHE);
    return result;
  });
}

function tokenize(text) {
  return new Set(String(text || '').toLowerCase().match(/[a-zàèéìòù][a-zàèéìòù'_-]{2,}/gi) || []);
}

function taskEvidence(task) {
  const t = String(task || '');
  return {
    figmaLink: /figma\.com\/(file|design|proto)\//i.test(t),
    framerLink: /framer\.com\/|framer\.app\//i.test(t) || /\bprogetto framer\b/i.test(t),
    motionReact: /\b(motion|framer-motion|spring|transition|animazione|animate|layoutId|useMotionValue)\b/i.test(t) && /\b(react|vite|next|tsx|jsx|frontend|ui)\b/i.test(t),
  };
}

function defaultJudge({ task, server, tools }) {
  const taskLower = String(task || '').toLowerCase();
  const taskWords = tokenize(taskLower);
  const prof = profiloPerServer(server);
  const capabilities = [...new Set([...(CAPABILITIES[server] || []), ...((prof.taskTipici || []).map(x => String(x).toLowerCase()))])];
  const toolNames = (tools || []).map(t => String(t.name || '').toLowerCase());
  const toolDescs = (tools || []).map(t => String(t.description || '').toLowerCase());

  let score = 0;
  const matchedCapWords = [];
  for (const cap of capabilities) {
    const capL = String(cap).toLowerCase();
    if (taskWords.has(capL) || taskLower.includes(capL)) {
      matchedCapWords.push(capL);
      score += 0.18;
    }
  }

  for (const tool of toolNames) {
    const relevant = matchedCapWords.some(cap => tool.includes(cap) || cap.includes(tool)) ||
      [...taskWords].some(w => w.length > 3 && tool.includes(w));
    if (relevant) score += 0.04;
  }

  let descScore = 0;
  for (const desc of toolDescs) {
    for (const word of taskWords) {
      if (word.length > 3 && desc.includes(word)) { descScore += 0.02; break; }
    }
  }
  score += Math.min(descScore, 0.12);

  // Penalità per nonServePer
  const nonServe = (prof.nonServePer || []).map(x => String(x).toLowerCase());
  for (const ns of nonServe) {
    if (ns && taskLower.includes(ns)) score -= 0.08;
  }

  // Evidenza hard nel task
  const ev = taskEvidence(task);
  if (server === 'figma' && ev.figmaLink) score += 0.5;
  if (server === 'framer' && ev.framerLink) score += 0.5;
  if (server === 'motion' && ev.motionReact) score += 0.25;
  if (server === 'figma' && !ev.figmaLink) score -= 0.15; // Figma utile solo con link/evidenza forte
  if (server === 'framer' && !ev.framerLink) score -= 0.2;

  score = Math.max(0, Math.min(1, score));
  const utile = score >= 0.35;
  const categoria = score >= 0.45 ? 'necessario' : score >= 0.25 ? 'probabile' : 'irrilevante';
  const motivi = [];
  if (matchedCapWords.length) motivi.push(matchedCapWords.length + ' capacità/profili corrispondenti');
  if (ev.figmaLink && server === 'figma') motivi.push('link Figma nel task');
  if (ev.framerLink && server === 'framer') motivi.push('riferimento Framer nel task');
  if (ev.motionReact && server === 'motion') motivi.push('animazione/motion su contesto React/UI');
  if (!motivi.length) motivi.push('nessuna corrispondenza diretta');

  return { utile, categoria, punteggio: Number(score.toFixed(3)), motivo: motivi.join('; ') };
}

function similarity(a, b) {
  const ta = tokenize(a);
  const tb = tokenize(b);
  if (!ta.size || !tb.size) return 0;
  let inter = 0;
  for (const t of ta) if (tb.has(t)) inter++;
  return inter / Math.max(ta.size, tb.size);
}

function getEvalCache(task) {
  const now = Date.now();
  for (const [k, v] of EVAL_CACHE.entries()) {
    if (!v || now - v.at > EVAL_CACHE_TTL_MS) { EVAL_CACHE.delete(k); continue; }
    if (similarity(task, k) >= 0.92) return v.value;
  }
  return null;
}
function setEvalCache(task, value) {
  EVAL_CACHE.set(String(task || '').slice(0, 500), { at: Date.now(), value });
  while (EVAL_CACHE.size > EVAL_CACHE_MAX) EVAL_CACHE.delete(EVAL_CACHE.keys().next().value);
  saveEvalCache(EVAL_CACHE);
}

async function healthCheckServer(name, actualListTools, timeoutMs = HEALTH_TIMEOUT_MS) {
  const started = Date.now();
  try {
    const toolsResult = await Promise.race([
      actualListTools(name),
      new Promise((_, reject) => setTimeout(() => reject(Object.assign(new Error('timeout'), { code: 'TIMEOUT' })), timeoutMs))
    ]);
    const tools = (toolsResult && Array.isArray(toolsResult.tools)) ? toolsResult.tools : [];
    const err = toolsResult && toolsResult.error ? String(toolsResult.error) : '';
    if (err) {
      const isTimeout = /timeout/i.test(err);
      return { reachable: false, stato: isTimeout ? 'timeout' : 'errorediscovery', motivo: err.slice(0, 140), tools: [], ms: Date.now() - started };
    }
    return { reachable: true, stato: 'ok', motivo: 'reachable', tools, ms: Date.now() - started };
  } catch (err) {
    const msg = String((err && err.message) || err);
    const isTimeout = err && (err.code === 'TIMEOUT' || /timeout/i.test(msg));
    return { reachable: false, stato: isTimeout ? 'timeout' : 'errorediscovery', motivo: msg.slice(0, 140), tools: [], ms: Date.now() - started };
  }
}

function buildDefaultReturn(servers, stato, extra = {}) {
  return {
    valutazioni: [],
    scelti: [],
    probabili: [],
    scartati: [],
    stato,
    valutati: 0,
    totale_server: Array.isArray(servers) ? servers.length : 0,
    parziale: false,
    tempo_ms: 0,
    ...extra
  };
}

async function evaluateMcpForTask(task, deps = {}) {
  const {
    listServers,
    listTools,
    judge = defaultJudge,
    judgeLLM = null,
    ruolo = null,
    useCache = true,
    healthTimeoutMs = HEALTH_TIMEOUT_MS,
  } = deps;

  const start = Date.now();
  let servers;
  let actualListTools;

  if (listServers) {
    servers = listServers();
    actualListTools = listTools;
  } else {
    const { listMcpServers, listMcpTools } = require('../server');
    servers = listMcpServers();
    actualListTools = (name) => getMcpToolsCached(name, listMcpTools);
  }

  servers = Array.isArray(servers) ? servers : [];
  if (servers.length === 0) return buildDefaultReturn(servers, 'nessunoutile', { tempo_ms: Date.now() - start });

  const cacheable = useCache && !deps.listServers && !deps.listTools && !deps.judge && !deps.judgeLLM;
  if (cacheable) {
    const cached = getEvalCache(task);
    if (cached && Array.isArray(cached.scelti)) return { ...cached, fromCache: true, tempo_ms: Date.now() - start };
  }

  // 1) Health gate
  const reachable = [];
  const nonReachable = [];
  for (let i = 0; i < servers.length; i += BATCH_SIZE) {
    if (Date.now() - start >= TOTAL_TIMEOUT_MS) break;
    const batch = servers.slice(i, i + BATCH_SIZE);
    const checks = await Promise.all(batch.map(async (s) => {
      const name = s.name;
      const h = await healthCheckServer(name, actualListTools, healthTimeoutMs);
      return { server: s, name, ...h };
    }));
    for (const c of checks) {
      if (c.reachable) reachable.push(c);
      else nonReachable.push({ server: c.name, utile: false, punteggio: 0, motivo: 'non reachable: ' + c.motivo, n_tool: 0, reachable: false, stato: c.stato });
    }
  }

  // 2) Valutazione utilità solo sui reachable
  const valutazioni = [];
  for (let i = 0; i < reachable.length; i += BATCH_SIZE) {
    if (Date.now() - start >= TOTAL_TIMEOUT_MS) break;
    const batch = reachable.slice(i, i + BATCH_SIZE);
    const risultati = await Promise.all(batch.map(async (c) => {
      let evaluation;
      try {
        evaluation = judge({ task, server: c.name, tools: c.tools });
      } catch (err) {
        evaluation = { utile: false, categoria: 'irrilevante', punteggio: 0, motivo: 'errore judge: ' + String((err && err.message) || err).slice(0, 120) };
      }
      return {
        server: c.name,
        utile: !!evaluation.utile,
        categoria: evaluation.categoria || (evaluation.utile ? 'necessario' : 'irrilevante'),
        punteggio: Number(evaluation.punteggio || 0),
        motivo: String(evaluation.motivo || ''),
        n_tool: c.tools.length,
        reachable: true
      };
    }));
    valutazioni.push(...risultati);
  }

  // 3) Opzionale: judge LLM singolo passaggio sul topK (o tutti i reachable)
  if (typeof judgeLLM === 'function' && valutazioni.length > 0) {
    try {
      const topK = valutazioni.slice().sort((a, b) => b.punteggio - a.punteggio).slice(0, 8);
      const llmResult = await Promise.race([
        judgeLLM({ task, candidati: topK, profili: topK.map(v => ({ server: v.server, profilo: profiloPerServer(v.server), punteggio: v.punteggio, motivo: v.motivo })) }),
        new Promise((_, rej) => setTimeout(() => rej(new Error('llm judge timeout')), 8000))
      ]);
      if (llmResult && Array.isArray(llmResult.giudizi)) {
        const byServer = new Map(llmResult.giudizi.map(g => [String(g.server), g]));
        for (const v of valutazioni) {
          const g = byServer.get(v.server);
          if (!g) continue;
          if (g.categoria) v.categoria = g.categoria;
          if (typeof g.punteggio === 'number') v.punteggio = Math.max(0, Math.min(1, (v.punteggio * 0.5) + (g.punteggio * 0.5)));
          if (g.motivo) v.motivo = v.motivo + '; llm: ' + String(g.motivo).slice(0, 120);
          v.utile = v.categoria === 'necessario' || v.categoria === 'probabile' || v.punteggio >= 0.35;
        }
      }
    } catch (_) { /* judge LLM opzionale: degrada silenziosamente */ }
  }

  const tutti = [...valutazioni, ...nonReachable];
  const consentiti = serverConsentitiPerRuolo(ruolo);
  if (consentiti) {
    for (const v of tutti) {
      if (!consentiti.has(v.server)) { v.utile = false; v.categoria = 'irrilevante'; v.motivo = (v.motivo ? v.motivo + '; ' : '') + 'fuori ruolo'; }
    }
  }

  tutti.sort((a, b) => b.punteggio - a.punteggio);
  const scelti = tutti.filter(v => v.reachable !== false && (v.categoria === 'necessario' || (v.utile && v.punteggio >= 0.45))).slice(0, 6).map(v => v.server);
  const probabili = tutti.filter(v => v.reachable !== false && !scelti.includes(v.server) && (v.categoria === 'probabile' || (v.punteggio >= 0.25 && v.punteggio < 0.45))).slice(0, 6).map(v => v.server);
  const scartati = tutti.filter(v => !scelti.includes(v.server) && !probabili.includes(v.server)).map(v => ({ server: v.server, motivo: v.motivo, punteggio: v.punteggio, reachable: v.reachable !== false, stato: v.stato || (v.reachable === false ? 'errorediscovery' : 'ok') }));

  let stato = 'ok';
  if (scelti.length === 0 && probabili.length === 0) {
    const allTimeout = nonReachable.length > 0 && nonReachable.every(v => v.stato === 'timeout');
    const allErr = nonReachable.length > 0 && nonReachable.every(v => v.stato === 'errorediscovery' || v.stato === 'timeout');
    if (allTimeout) stato = 'timeout';
    else if (allErr && reachable.length === 0) stato = 'errorediscovery';
    else stato = 'nessunoutile';
  } else if (Date.now() - start >= TOTAL_TIMEOUT_MS) {
    stato = 'timeout';
  }

  const result = {
    valutazioni: tutti,
    scelti,
    probabili,
    scartati,
    stato,
    valutati: tutti.length,
    totale_server: servers.length,
    parziale: tutti.length < servers.length,
    tempo_ms: Date.now() - start,
    reachable: reachable.map(r => r.name),
    nonReachable: nonReachable.map(r => ({ server: r.server, stato: r.stato, motivo: r.motivo }))
  };

  if (cacheable && stato !== 'timeout') setEvalCache(task, result);
  return result;
}

module.exports = {
  RUOLI_MCP,
  serverConsentitiPerRuolo,
  CAPABILITIES,
  getMcpToolsCached,
  defaultJudge,
  evaluateMcpForTask,
  healthCheckServer,
  taskEvidence
};
