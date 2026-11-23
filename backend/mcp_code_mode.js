'use strict';

/**
 * MCP Code Mode - modulo backend che permette di comporre chiamate MCP
 * in una sandbox JS (vm module). Espone un'API unificata tools.<categoria>.<metodo>()
 * orchestrando chiamate MCP tramite mcpCall / listMcpTools / listMcpServers.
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
 * Esegue uno script JS in sandbox con API tools MCP unificata.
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
  const registryServers = serversOpt || listMcpServers();

  const tools = await buildToolsApi(registryServers);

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
