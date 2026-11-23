const fs = require('fs');
const path = require('path');

const MCP_CACHE_FILE = path.join(__dirname, '..', '..', 'database_vault', 'mcp_tools_cache.json');
const DISK_CACHE_TTL_MS = 24 * 60 * 60 * 1000; // 24h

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
    for (const [k, v] of cache.entries()) {
      obj[k] = v.value;
    }
    fs.writeFileSync(MCP_CACHE_FILE, JSON.stringify(obj), 'utf8');
  } catch {}
}

const CAPABILITIES = {
  github: ['github', 'repo', 'codice', 'issue', 'pr', 'repository', 'commit', 'pull', 'branch'],
  browsermcp: ['browser', 'web', 'screenshot', 'naviga', 'navigazione', 'click', 'scroll', 'dom'],
  'agent360-browser': ['browser', 'web', 'screenshot', 'naviga', 'navigazione', 'automazione', 'playwright'],
  camofox: ['browser', 'web', 'screenshot', 'stealth', 'navigazione', 'fingerprint'],
  filesystem: ['file', 'cartella', 'leggi', 'scrivi', 'read', 'write', 'directory', 'ls', 'cat', 'mkdir'],
  exa: ['ricerca', 'web', 'notizie', 'search', 'news', 'ricerca web', 'deep research'],
  firecrawl: ['ricerca', 'web', 'scrape', 'crawl', 'estrazione', 'estrazione contenuto'],
  figma: ['design', 'grafica', 'immagine', 'ui', 'figma', 'prototipo'],
  canva: ['design', 'grafica', 'immagine', 'template', 'canva'],
  framer: ['design', 'grafica', 'animazione', 'framer', 'motion', 'react'],
  motion: ['animazione', 'motion', 'framer-motion', 'transition', 'spring'],
  unsplash: ['immagine', 'foto', 'stock', 'unsplash', 'sfondo'],
  pinterest: ['immagine', 'design', 'ispirazione', 'pinterest', 'moodboard'],
  'scrcpy-mcp': ['android', 'telefono', 'schermo', 'screen', 'mobile', 'device', 'scrcpy'],
  'code-exec': ['codice', 'esegui', 'script', 'python', 'javascript', 'node', 'run', 'eval'],
  sequentialthinking: ['ragiona', 'piano', 'complesso', 'step', 'ragionamento', 'planning', 'catena'],
  context7: ['documentazione', 'libreria', 'api', 'docs', 'lib', 'package', 'npm', 'versione'],
  slack: ['messaggio', 'canale', 'slack', 'chat', 'notifica', 'post'],
  reddit: ['reddit', 'subreddit', 'post', 'commento', 'community'],
  subito: ['annunci', 'subito', 'vendita', 'usato', 'marketplace', 'auto', 'casa'],
  'obsidian-memory': ['memoria', 'note', 'vault', 'obsidian', 'graf', 'grafo', 'knowledge'],
  'memory-graph': ['memoria', 'grafo', 'knowledge graph', 'entita', 'relazioni'],
  'agent-memory': ['memoria', 'sessione', 'conversazione', 'long-term', 'ricorda'],
  joho: ['prezzi', 'prodotti', 'ricerca prodotti', 'price', 'product', 'shopping', 'ecommerce'],
  'n8n-mcp': ['workflow', 'automazione', 'n8n', 'automation', 'pipeline', 'orchestrazione'],
  vectorcraft: ['vettori', 'svg', 'illustrazione', 'vector', 'grafica vettoriale', 'drawing'],
  shot: ['screenshot', 'cattura', 'schermo', 'screen capture'],
  everything: ['generico', 'utility', 'tool', 'varie', 'misc'],
  openwork: ['generico', 'workspace', 'tool', 'utility']
};

const TOOLS_CACHE = loadDiskCache();
const CACHE_TTL_MS = 5 * 60 * 1000;

function getMcpToolsCached(name, listMcpToolsFn) {
  const now = Date.now();
  const cached = TOOLS_CACHE.get(name);
  if (cached && now - cached.at < CACHE_TTL_MS) {
    return Promise.resolve(cached.value);
  }
  return listMcpToolsFn(name).then(result => {
    TOOLS_CACHE.set(name, { at: now, value: result });
    // Persist to disk (debounced: save every 5 fetches)
    if (TOOLS_CACHE.size % 5 === 0 || TOOLS_CACHE.size <= 3) {
      saveDiskCache(TOOLS_CACHE);
    }
    return result;
  });
}

function defaultJudge({ task, server, tools }) {
  const taskLower = String(task || '').toLowerCase();
  const taskWords = new Set(taskLower.match(/[a-zàèéìòù][a-zàèéìòù'_-]{2,}/gi) || []);
  const capabilities = CAPABILITIES[server] || [];
  const toolNames = (tools || []).map(t => String(t.name || '').toLowerCase());
  const toolDescs = (tools || []).map(t => String(t.description || '').toLowerCase());

  let score = 0;
  let matchedCaps = 0;
  let matchedTools = 0;

  const matchedCapWords = [];
  for (const cap of capabilities) {
    if (taskWords.has(cap) || taskLower.includes(cap)) {
      matchedCaps++;
      matchedCapWords.push(cap);
      score += 0.2;
    }
  }

  // Rilevanza tool misurata contro il TASK (parole task e capacita gia
  // corrispondenti al task), non contro le capacita del server stesso:
  // altrimenti ogni server si auto-premia con i propri tool.
  for (const tool of toolNames) {
    const relevant = matchedCapWords.some(cap => tool.includes(cap) || cap.includes(tool)) ||
      [...taskWords].some(w => w.length > 3 && tool.includes(w));
    if (relevant) {
      matchedTools++;
      score += 0.05;
    }
  }

  let descScore = 0;
  for (const desc of toolDescs) {
    for (const word of taskWords) {
      if (desc.includes(word)) {
        descScore += 0.03;
        break;
      }
    }
  }
  score += Math.min(descScore, 0.15);

  score = Math.min(1, score);
  const utile = score >= 0.35;

  const motivi = [];
  if (matchedCaps) motivi.push(matchedCaps + ' capacita corrispondenti');
  if (matchedTools) motivi.push(matchedTools + ' tool rilevanti');
  if (!motivi.length) motivi.push('nessuna corrispondenza diretta');

  return { utile, punteggio: Number(score.toFixed(3)), motivo: motivi.join('; ') };
}

async function evaluateMcpForTask(task, deps = {}) {
  const { 
    listServers, 
    listTools, 
    judge = defaultJudge 
  } = deps;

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

  const valutazioni = [];

  for (const server of servers) {
    const toolsResult = await actualListTools(server.name);
    const tools = toolsResult.tools || [];
    const evaluation = judge({ task, server: server.name, tools });
    valutazioni.push({
      server: server.name,
      utile: evaluation.utile,
      punteggio: evaluation.punteggio,
      motivo: evaluation.motivo,
      n_tool: tools.length
    });
  }

  valutazioni.sort((a, b) => b.punteggio - a.punteggio);

  const scelti = valutazioni
    .filter(v => v.utile)
    .slice(0, 6)
    .map(v => v.server);

  return {
    valutazioni,
    scelti,
    valutati: valutazioni.length
  };
}

module.exports = {
  CAPABILITIES,
  getMcpToolsCached,
  defaultJudge,
  evaluateMcpForTask
};
