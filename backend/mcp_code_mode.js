'use strict';

/**
 * MCP Code Mode - modulo backend che permette di comporre chiamate MCP
 * tramite il modulo vm di Node. Espone un'API unificata tools.<categoria>.<metodo>()
 * orchestrando chiamate MCP tramite mcpCall / listMcpTools / listMcpServers.
 *
 * NOTA: vm NON e' un confine di sicurezza. Questo e' un esecutore comodo,
 * non una sandbox. L'isolamento di sicurezza va affidato al chiamante:
 * di default Code Mode abilita tutti i server MCP abilitati nel registry;
 * passare options.servers restringe l'esecuzione ai soli server indicati.
 *
 * Uso nello script utente:
 *   const files = await tools.filesystem.list({ path: '/tmp' });
 *   for (const f of files) { ... }
 *   return { ok: true };
 */
const { runInContext, createContext } = require('vm');

const CODE_MODE_TIMEOUT_MS = 30000;

const SAFE_GLOBALS = {
  console,
  setTimeout,
  clearTimeout,
  setInterval,
  clearInterval,
  JSON,
  Array,
  Object,
  Promise,
  Error,
  Map,
  Set,
  Date,
  RegExp,
  Math,
  parseInt,
  parseFloat,
  isNaN,
  isFinite,
  encodeURI,
  decodeURI,
  encodeURIComponent,
  decodeURIComponent,
};

function sanitizeName(name) {
  return String(name).replace(/[^a-zA-Z0-9_]/g, '_');
}

async function buildToolsApi(servers) {
  const tools = {};
  // Caricamento pigro delle funzioni MCP per evitare reference circolari
  // con server.js (questo modulo viene require-do da server.js).
  const { mcpCall, listMcpTools } = require('./server');
  for (const server of servers) {
    const serverName = server.name;
    const category = sanitizeName(serverName) || 'mcp';
    if (!tools[category]) tools[category] = {};
    try {
      const toolsResult = await listMcpTools(serverName);
      for (const tool of (toolsResult.tools || [])) {
        const methodName = sanitizeName(tool.name) || 'call';
        // Evita collisioni di nome nella stessa categoria
        let finalName = methodName;
        let i = 1;
        while (tools[category][finalName]) {
          finalName = methodName + '_' + i++;
        }
        tools[category][finalName] = async (args = {}) => {
          return await mcpCall(serverName, tool.name, args || {});
        };
      }
    } catch (e) {
      tools[category]._error = String(e);
    }
  }
  return tools;
}

/**
 * Esegue uno script JS tramite il modulo vm di Node con API tools MCP unificata.
 * NOTA: vm non e' un confine di sicurezza (esecutore comodo, non sandbox).
 * Senza options.servers si abilitano TUTTI i server MCP abilitati nel registry
 * (non hardcoded), cosi Code Mode puo chiamare ogni tool senza limite pratico
 * di numero; la lista esplicita resta un override per chi vuole limitarli.
 * @param {string} script - Codice JS da eseguire (supporta top-level await).
 * @param {Object} options - { servers?: Array<{name: string}>, timeout?: number }
 * @returns {Promise<*>} Risultato dello script (valore di return).
 */
async function executeCodeMode(script, options = {}) {
  if (typeof script !== 'string' || !script.trim()) {
    throw new Error('script richiesto, stringa non vuota');
  }

  const { servers: serversOpt = null, timeout = CODE_MODE_TIMEOUT_MS } = options;

  const listMcpServers = (require('./server')).listMcpServers;
  const available = new Map();
  for (const srv of listMcpServers()) available.set(sanitizeName(srv.name), srv);

  // Code Mode: senza lista esplicita dal chiamante si abilitano TUTTI i server MCP
  // abilitati nel registry (non hardcoded), cosi tools.github e gli altri non vengono
  // rifiutati e non c'e un limite pratico di numero (qui non si applica BATCH_SIZE,
  // riservato al percorso di valutazione/fallback non-Code-Mode in mcp_select.js).
  // La lista esplicita rimane un override per restringire i server per task.
  const chosenServers = [];
  if (serversOpt) {
    if (!Array.isArray(serversOpt)) {
      throw new Error('opzione servers deve essere un array di oggetti { name }');
    }
    for (const entry of serversOpt) {
      const name = sanitizeName((entry && entry.name) || '');
      if (!name || !available.has(name)) {
        throw new Error('server MCP non consentito o inesistente: ' + String((entry && entry.name) || entry));
      }
      chosenServers.push(available.get(name));
    }
  } else {
    for (const srv of available.values()) chosenServers.push(srv);
  }

  const tools = await buildToolsApi(chosenServers);

  // Rifiuta esplicitamente l'uso di categorie tools non autorizzate nello script
  // prima di eseguirlo (nessun silent fallback su server non scelti).
  const authorized = new Set(Object.keys(tools));
  for (const m of script.matchAll(/tools\.([A-Za-z0-9_]+)/g)) {
    const cat = m[1];
    if (!authorized.has(cat)) {
      const lista = authorized.size ? [...authorized].join(', ') : 'nessuno';
      throw new Error('server MCP non autorizzato per questo task: tools.' + cat + ' (server consentiti: ' + lista + ')');
    }
  }

  const globals = { ...SAFE_GLOBALS, tools };
  const context = createContext(globals);

  // Avvolge lo script in una funzione async per supportare await di top level
  const wrapped = `(async () => { ${script} })`;

  let asyncFn;
  try {
    asyncFn = runInContext(wrapped, context, { filename: 'mcp_code_mode.js' });
  } catch (e) {
    throw new Error('errore di compilazione: ' + String(e.message || e));
  }

  return await new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      reject(new Error('code mode execution timeout'));
    }, timeout);

    try {
      const r = asyncFn();
      Promise.resolve(r).then(resolve).catch(reject);
    } catch (e) {
      reject(e);
    }
  });
}

module.exports = { executeCodeMode };
