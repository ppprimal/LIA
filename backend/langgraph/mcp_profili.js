'use strict';

/**
 * MCP Profili - profili arricchiti bilingui (ITA/ENG) per ogni server MCP del registry.
 * I profili descrivono cosaFa, taskTipici, nonServePer, richiede (credenziali o nullo).
 * Cache su file JSON (database_vault/mcp_profili_cache.json). Solo lettura/scrittura cache locale.
 */

const fs = require('fs');
const path = require('path');

const CACHE_FILE = path.join(__dirname, '..', '..', 'database_vault', 'mcp_profili_cache.json');
const CACHE_TTL_MS = 24 * 60 * 60 * 1000; // 24h

// richiede: null = nessuna credenziale, altrimenti oggetto { tipo, variabileEnv }.
const PROFILI_BASE = {
  github: {
    nome: 'GitHub',
    cosaFa: { ita: 'Accesso a repository, issue, pull request, codice e ricerca su GitHub.', eng: 'Repository, issues, pull requests, code and search on GitHub.' },
    taskTipici: ['clonare repo', 'aprire PR', 'cercare codice', 'gestire issue', 'code review', 'cloning repos', 'opening PRs', 'searching code', 'managing issues', 'code review'],
    nonServePer: ['disegno UI Figma', 'animazioni motion', 'scraping generico web', 'Figma UI design', 'motion animations', 'generic web scraping'],
    richiede: { tipo: 'token', variabileEnv: 'GITHUB_PERSONAL_ACCESS_TOKEN' }
  },
  figma: {
    nome: 'Figma',
    cosaFa: { ita: 'Lettura di file/progetti Figma tramite link o node-id per design e prototipazione UI.', eng: 'Read Figma files/projects via link or node-id for UI design and prototyping.' },
    taskTipici: ['leggere file Figma', 'estrarre componenti UI da Figma', 'inspect design', 'figma.com/file link', 'extract UI components from Figma', 'design inspection'],
    nonServePer: ['codice backend', 'ricerca web generica', 'animazioni motion', 'riscrittura frontend senza link Figma', 'backend code', 'generic web research', 'motion animations', 'frontend rewrite without Figma link'],
    richiede: { tipo: 'oauth/catalog-client', nota: 'Accettato solo da client nel catalogo Figma (VS Code, Cursor, Claude Code, Codex, Gemini CLI, Xcode) o server desktop con app aperta.' }
  },
  framer: {
    nome: 'Framer',
    cosaFa: { ita: 'Gestione di progetti e siti pubblicati su Framer (pagine, layout, CMS).', eng: 'Manage Framer projects and published sites (pages, layout, CMS).' },
    taskTipici: ['progetti Framer', 'pubblicare sito Framer', 'modificare CMS Framer', 'Framer project', 'publish Framer site', 'edit Framer CMS'],
    nonServePer: ['riscrittura React/Vite di repo esterno', 'design Figma', 'codice backend generico', 'React/Vite rewrite of external repo', 'Figma design', 'generic backend code'],
    richiede: { tipo: 'oauth', nota: 'Richiede OAuth; utile solo per task su progetti Framer.' }
  },
  motion: {
    nome: 'Motion',
    cosaFa: { ita: 'Documentazione ufficiale Motion (ex Framer Motion) e metadati esempi; inserimento componenti Motion.', eng: 'Official Motion docs (ex Framer Motion) and example metadata; Motion component insertion.' },
    taskTipici: ['animazione React', 'framer-motion', 'transition spring', 'motion/react API', 'layoutId', 'useMotionValue', 'React animation', 'spring transitions'],
    nonServePer: ['design in Figma', 'siti Framer', 'generazione animazioni custom avanzate (tier Plus)', 'Figma design', 'Framer sites', 'advanced custom animation generation (Plus tier)'],
    richiede: null
  },
  filesystem: {
    nome: 'Filesystem',
    cosaFa: { ita: 'Lettura e scrittura file e cartelle sul disco locale.', eng: 'Read and write files and directories on the local disk.' },
    taskTipici: ['leggere file', 'scrivere file', 'elenco cartelle', 'creare directory', 'read files', 'write files', 'list directories', 'create directory'],
    nonServePer: ['accesso remoto', 'design UI', 'remote access', 'UI design'],
    richiede: null
  },
  browsermcp: {
    nome: 'BrowserMCP',
    cosaFa: { ita: 'Automazione browser web: screenshot, navigazione, DOM, click, form.', eng: 'Web browser automation: screenshots, navigation, DOM, click, forms.' },
    taskTipici: ['screenshot pagina', 'navigare sito', 'estrazione DOM', 'web scraping interattivo', 'browse site', 'DOM extraction', 'interactive web scraping'],
    nonServePer: ['design statico', 'codice backend puro', 'static design', 'pure backend code'],
    richiede: null
  },
  'agent360-browser': {
    nome: 'Agent360 Browser',
    cosaFa: { ita: 'Automazione browser avanzata/stealth.', eng: 'Advanced/stealth browser automation.' },
    taskTipici: ['browser stealth', 'automazione web complessa', 'stealth browser', 'complex web automation'],
    nonServePer: ['design', 'codice backend', 'design', 'backend code'],
    richiede: null
  },
  exa: {
    nome: 'Exa',
    cosaFa: { ita: 'Ricerca web semantica e deep research.', eng: 'Semantic web search and deep research.' },
    taskTipici: ['ricerca web', 'notizie', 'deep research', 'fonti recenti', 'web search', 'news', 'recent sources'],
    nonServePer: ['design UI', 'esecuzione codice locale', 'UI design', 'local code execution'],
    richiede: { tipo: 'chiave API', variabileEnv: 'EXA_API_KEY' }
  },
  firecrawl: {
    nome: 'Firecrawl',
    cosaFa: { ita: 'Scrape e crawling di pagine web con estrazione contenuto.', eng: 'Web scraping and crawling with content extraction.' },
    taskTipici: ['scrape pagina', 'crawling sito', 'estrazione contenuto web', 'page scrape', 'site crawling', 'web content extraction'],
    nonServePer: ['design UI', 'API REST generica autenticata complessa', 'UI design', 'complex authenticated REST API'],
    richiede: null
  },
  context7: {
    nome: 'Context7',
    cosaFa: { ita: 'Documentazione aggiornata di librerie e pacchetti.', eng: 'Up-to-date library and package documentation.' },
    taskTipici: ['documentazione libreria', 'API reference', 'versione pacchetto', 'library docs', 'API reference', 'package version'],
    nonServePer: ['esecuzione codice', 'design UI', 'code execution', 'UI design'],
    richiede: null
  },
  sequentialthinking: {
    nome: 'Sequential Thinking',
    cosaFa: { ita: 'Ragionamento a catena per task complessi e multi-step.', eng: 'Chain-of-thought reasoning for complex multi-step tasks.' },
    taskTipici: ['piano complesso', 'ragionamento multi-passo', 'debug logico', 'complex plan', 'multi-step reasoning', 'logical debugging'],
    nonServePer: ['accesso file diretto', 'design UI', 'direct file access', 'UI design'],
    richiede: null
  },
  'obsidian-memory': {
    nome: 'Obsidian Memory',
    cosaFa: { ita: 'Memoria a lungo termine nel vault Obsidian.', eng: 'Long-term memory in the Obsidian vault.' },
    taskTipici: ['note', 'vault', 'grafico conoscenza', 'notes', 'vault', 'knowledge graph'],
    nonServePer: ['esecuzione codice', 'code execution'],
    richiede: null
  },
  'memory-graph': {
    nome: 'Memory Graph',
    cosaFa: { ita: 'Knowledge graph con entità e relazioni.', eng: 'Knowledge graph with entities and relations.' },
    taskTipici: ['grafo', 'entità', 'relazioni', 'graph', 'entities', 'relations'],
    nonServePer: ['esecuzione codice', 'code execution'],
    richiede: null
  },
  'agent-memory': {
    nome: 'Agent Memory',
    cosaFa: { ita: 'Memoria sessione e conversazione a lungo termine.', eng: 'Session and long-term conversation memory.' },
    taskTipici: ['sessione', 'ricorda', 'conversazione', 'session', 'remember', 'conversation'],
    nonServePer: ['esecuzione codice', 'code execution'],
    richiede: null
  },
  joho: {
    nome: 'JoHo',
    cosaFa: { ita: 'Ricerca prodotti e prezzi e-commerce.', eng: 'Product search and e-commerce prices.' },
    taskTipici: ['prezzi', 'prodotti', 'shopping', 'ecommerce', 'prices', 'products', 'shopping'],
    nonServePer: ['codice generico', 'design UI', 'generic code', 'UI design'],
    richiede: null
  },
  'n8n-mcp': {
    nome: 'n8n MCP',
    cosaFa: { ita: 'Workflow e automazione n8n.', eng: 'n8n workflows and automation.' },
    taskTipici: ['workflow', 'automazione', 'pipeline n8n', 'workflow', 'automation', 'n8n pipeline'],
    nonServePer: ['design UI', 'codice frontend', 'UI design', 'frontend code'],
    richiede: null
  },
  'scrcpy-mcp': {
    nome: 'scrcpy-mcp',
    cosaFa: { ita: 'Controllo dispositivo Android via scrcpy.', eng: 'Android device control via scrcpy.' },
    taskTipici: ['telefono Android', 'schermo mobile', 'tap/swipe Android', 'Android phone', 'mobile screen'],
    nonServePer: ['desktop web', 'backend', 'desktop web', 'backend'],
    richiede: null
  },
  slack: {
    nome: 'Slack',
    cosaFa: { ita: 'Messaggi e canali Slack.', eng: 'Slack messages and channels.' },
    taskTipici: ['messaggio slack', 'canale', 'notifica', 'slack message', 'channel', 'notification'],
    nonServePer: ['codice', 'design UI', 'code', 'UI design'],
    richiede: null
  },
  reddit: {
    nome: 'Reddit',
    cosaFa: { ita: 'Post e community Reddit.', eng: 'Reddit posts and communities.' },
    taskTipici: ['reddit', 'subreddit', 'post', 'commenti', 'reddit', 'subreddit', 'posts', 'comments'],
    nonServePer: ['codice', 'design UI', 'code', 'UI design'],
    richiede: null
  },
  'code-exec': {
    nome: 'Code Exec',
    cosaFa: { ita: 'Esecuzione script codice in sandbox.', eng: 'Code script execution in sandbox.' },
    taskTipici: ['esegui script', 'python', 'javascript', 'run script'],
    nonServePer: ['design UI', 'navigazione browser', 'UI design', 'browser navigation'],
    richiede: null
  }
};

function normalizeServerName(name) {
  return String(name || '').toLowerCase().trim().replace(/[^a-z0-9]+/g, '_').replace(/^_+|_+$/g, '');
}

function profiloPerServer(serverName) {
  const key = normalizeServerName(serverName);
  if (PROFILI_BASE[key]) return { ...PROFILI_BASE[key], id: key };
  // prova match diretto su chiavi con trattino/underscore
  const direct = Object.keys(PROFILI_BASE).find(k => normalizeServerName(k) === key);
  if (direct) return { ...PROFILI_BASE[direct], id: key };
  return {
    id: key,
    nome: serverName,
    cosaFa: { ita: 'Server MCP generico.', eng: 'Generic MCP server.' },
    taskTipici: [],
    nonServePer: [],
    richiede: null
  };
}

function loadDiskCache() {
  try {
    if (fs.existsSync(CACHE_FILE)) {
      const data = JSON.parse(fs.readFileSync(CACHE_FILE, 'utf8'));
      if (data && data._ts && (Date.now() - data._ts < CACHE_TTL_MS)) return data.profili || null;
    }
  } catch {}
  return null;
}

function saveDiskCache(profili) {
  try {
    const dir = path.dirname(CACHE_FILE);
    if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
    fs.writeFileSync(CACHE_FILE, JSON.stringify({ _ts: Date.now(), profili }, null, 2), 'utf8');
  } catch {}
}

function getProfili(cacheOnly = false) {
  const cached = loadDiskCache();
  if (cached) return cached;
  const profili = {};
  for (const n of Object.keys(PROFILI_BASE)) {
    const norm = normalizeServerName(n);
    profili[norm] = profiloPerServer(n);
  }
  if (!cacheOnly) saveDiskCache(profili);
  return profili;
}

function profiloConCache(serverName, cacheOnly = false) {
  const profili = getProfili(cacheOnly);
  const key = normalizeServerName(serverName);
  return profili[key] || profiloPerServer(serverName);
}

function profiloRetrievalText(serverName) {
  const p = profiloPerServer(serverName);
  const parts = [
    p.nome,
    p.cosaFa?.ita || '',
    p.cosaFa?.eng || '',
    ...(p.taskTipici || []),
    ...((p.nonServePer || []).map(x => 'non serve per ' + x))
  ];
  return parts.join(' ').toLowerCase();
}

module.exports = {
  PROFILI_BASE,
  normalizeServerName,
  profiloPerServer,
  getProfili,
  profiloConCache,
  profiloRetrievalText,
  saveDiskCache,
  CACHE_FILE
};
