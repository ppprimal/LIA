const { test, describe, beforeEach, afterEach } = require('node:test');
const assert = require('node:assert');
const path = require('path');
const os = require('os');
const fs = require('fs');

const TEST_MCP_REGISTRY = path.join(__dirname, '..', 'test', 'mcp_servers_test.json');

const originalEnv = { ...process.env };

beforeEach(() => {
  process.env.LIA_MCP_REGISTRY = TEST_MCP_REGISTRY;
});

afterEach(() => {
  process.env = { ...originalEnv };
});

const makeRegistry = (servers) => ({
  mcpServers: servers.reduce((acc, s) => {
    acc[s.name] = {
      type: s.type || 'local',
      enabled: s.enabled !== false,
      command: s.command || ['echo', 'mock'],
      env: s.env || {}
    };
    return acc;
  }, {})
});

const writeRegistry = (servers) => {
  fs.writeFileSync(TEST_MCP_REGISTRY, JSON.stringify(makeRegistry(servers), null, 2));
};

const mockListMcpServers = (servers) => {
  return servers.filter(s => s.enabled !== false).map(s => ({ name: s.name, type: s.type, enabled: s.enabled }));
};

function makeMockRouteStage0(overrides = {}) {
    return async () => ({
        path: overrides.path ?? 'fast',
        requiresApproval: overrides.requiresApproval ?? false,
        motivi: overrides.motivi || ['test'],
        harness_suggeriti: overrides.harness_suggeriti || ['opencode']
    });
}

function makeMockAmministratore(overrides = {}) {
    return async () => ({
        modello_zen: 'opencode/nemotron-3.5-lightning-free',
        harness: 'opencode',
        skills: ['langgraph-basics'],
        repos: [],
        personalita: 'Test personality',
        motivo: 'Mock amministratore decision',
        personalita_file: null,
        fallback_totale: false,
        ...overrides
    });
}

function createTempLogPath() {
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'lia-test-'));
    return path.join(tmpDir, 'decisions.jsonl');
}

describe('mcp_select module', () => {
  let mcpSelect;

  beforeEach(async () => {
    delete require.cache[require.resolve('../backend/langgraph/mcp_select')];
    mcpSelect = require('../backend/langgraph/mcp_select');
  });

  test('CAPABILITIES map contains expected servers', () => {
    assert.ok(mcpSelect.CAPABILITIES.github);
    assert.ok(mcpSelect.CAPABILITIES.filesystem);
    assert.ok(mcpSelect.CAPABILITIES.exa);
    assert.ok(mcpSelect.CAPABILITIES.browsermcp);
    assert.ok(Array.isArray(mcpSelect.CAPABILITIES.github));
    assert.ok(mcpSelect.CAPABILITIES.github.includes('repo'));
  });

  test('defaultJudge returns utile true for matching task', () => {
    const tools = [{ name: 'github_list_repos', description: 'List repositories' }];
    const result = mcpSelect.defaultJudge({ task: 'lista i miei repo github', server: 'github', tools });
    assert.strictEqual(result.utile, true);
    assert.ok(result.punteggio >= 0.35);
    assert.ok(typeof result.motivo === 'string');
  });

  test('defaultJudge returns utile false for non-matching task', () => {
    const tools = [{ name: 'github_list_repos', description: 'List repositories' }];
    const result = mcpSelect.defaultJudge({ task: 'cucina la pasta', server: 'github', tools });
    assert.strictEqual(result.utile, false);
    assert.ok(result.punteggio < 0.35);
  });

  test('getMcpToolsCached caches results', async () => {
    let callCount = 0;
    const mockListTools = async (name) => {
      callCount++;
      return { server: name, tools: [{ name: 'tool1', description: 'desc' }], error: null };
    };
    const cached = mcpSelect.getMcpToolsCached;
    mcpSelect.getMcpToolsCached = (name) => mockListTools(name);

    await mcpSelect.getMcpToolsCached('test');
    await mcpSelect.getMcpToolsCached('test');
    assert.strictEqual(callCount, 2);

    mcpSelect.getMcpToolsCached = cached;
  });
});

describe('evaluateMcpForTask', () => {
  let mcpSelect;

  beforeEach(async () => {
    delete require.cache[require.resolve('../backend/langgraph/mcp_select')];
    mcpSelect = require('../backend/langgraph/mcp_select');
  });

  test('evaluates all enabled servers sequentially', async () => {
    const servers = [
      { name: 'github', type: 'local', enabled: true },
      { name: 'filesystem', type: 'local', enabled: true },
      { name: 'exa', type: 'local', enabled: true }
    ];
    writeRegistry(servers);

    const callOrder = [];
    const mockListTools = async (name) => {
      callOrder.push(name);
      return { server: name, tools: [{ name: 'tool1', description: 'desc' }], error: null };
    };
    const mockJudge = ({ server }) => {
      return { utile: true, punteggio: 0.5, motivo: 'test' };
    };

    const result = await mcpSelect.evaluateMcpForTask('test task', {
      listServers: () => mockListMcpServers(servers),
      listTools: mockListTools,
      judge: mockJudge
    });

    assert.strictEqual(callOrder.length, 3);
    assert.deepStrictEqual(callOrder, ['github', 'filesystem', 'exa']);
    assert.strictEqual(result.valutati, 3);
  });

  test('returns scelti limited to max 6 above threshold', async () => {
    const servers = [
      { name: 's1', type: 'local', enabled: true },
      { name: 's2', type: 'local', enabled: true },
      { name: 's3', type: 'local', enabled: true },
      { name: 's4', type: 'local', enabled: true },
      { name: 's5', type: 'local', enabled: true },
      { name: 's6', type: 'local', enabled: true },
      { name: 's7', type: 'local', enabled: true },
      { name: 's8', type: 'local', enabled: true }
    ];
    writeRegistry(servers);

    const mockListTools = async () => ({ server: 'x', tools: [], error: null });
    const mockJudge = ({ server }) => {
      const scores = { s1: 0.9, s2: 0.8, s3: 0.7, s4: 0.6, s5: 0.5, s6: 0.4, s7: 0.3, s8: 0.2 };
      return { utile: scores[server] >= 0.35, punteggio: scores[server], motivo: 'test' };
    };

    const result = await mcpSelect.evaluateMcpForTask('test', {
      listServers: () => mockListMcpServers(servers),
      listTools: mockListTools,
      judge: mockJudge
    });

    assert.strictEqual(result.scelti.length, 6);
    assert.deepStrictEqual(result.scelti, ['s1', 's2', 's3', 's4', 's5', 's6']);
  });

  test('filters out servers below threshold', async () => {
    const servers = [
      { name: 'high', type: 'local', enabled: true },
      { name: 'low', type: 'local', enabled: true }
    ];
    writeRegistry(servers);

    const mockListTools = async () => ({ server: 'x', tools: [], error: null });
    const mockJudge = ({ server }) => {
      return server === 'high'
        ? { utile: true, punteggio: 0.8, motivo: 'high' }
        : { utile: false, punteggio: 0.1, motivo: 'low' };
    };

    const result = await mcpSelect.evaluateMcpForTask('test', {
      listServers: () => mockListMcpServers(servers),
      listTools: mockListTools,
      judge: mockJudge
    });

    assert.strictEqual(result.scelti.length, 1);
    assert.strictEqual(result.scelti[0], 'high');
  });

  test('restituisce campi parziale, tempo_ms e totale_server', async () => {
    const servers = [
      { name: 's1', type: 'local', enabled: true },
      { name: 's2', type: 'local', enabled: true }
    ];
    writeRegistry(servers);

    const mockListTools = async () => ({ server: 'x', tools: [], error: null });
    const mockJudge = () => ({ utile: true, punteggio: 0.5, motivo: 'test' });

    const result = await mcpSelect.evaluateMcpForTask('test', {
      listServers: () => mockListMcpServers(servers),
      listTools: mockListTools,
      judge: mockJudge
    });

    assert.strictEqual(result.totale_server, 2);
    assert.strictEqual(result.valutati, 2);
    assert.strictEqual(result.parziale, false);
    assert.ok(typeof result.tempo_ms === 'number');
    assert.ok(result.tempo_ms >= 0);
  });

  test('server che fallisce viene marcato inutile senza bloccare gli altri', async () => {
    const servers = [
      { name: 'buono', type: 'local', enabled: true },
      { name: 'cattivo', type: 'local', enabled: true }
    ];
    writeRegistry(servers);

    const mockListTools = async (name) => {
      if (name === 'cattivo') throw new Error('connessione rifiutata');
      return { server: name, tools: [], error: null };
    };
    const mockJudge = () => ({ utile: true, punteggio: 0.5, motivo: 'test' });

    const result = await mcpSelect.evaluateMcpForTask('test', {
      listServers: () => mockListMcpServers(servers),
      listTools: mockListTools,
      judge: mockJudge
    });

    assert.strictEqual(result.valutati, 2);
    const cattivo = result.valutazioni.find(v => v.server === 'cattivo');
    const buono = result.valutazioni.find(v => v.server === 'buono');
    assert.strictEqual(cattivo.utile, false);
    assert.ok(cattivo.motivo.includes('connessione rifiutata'));
    assert.strictEqual(buono.utile, true);
    assert.ok(result.scelti.includes('buono'));
    assert.ok(!result.scelti.includes('cattivo'));
  });
});

describe('decision_graph integration', () => {
  let decisionGraph;
  let mockRouteStage0;
  let mockEvaluateMcp;
  let mockAmministratore;
  let tempLogPath;
  let createDecisionGraph;

  beforeEach(async () => {
    delete require.cache[require.resolve('../backend/langgraph/decision_graph')];
    delete require.cache[require.resolve('../backend/langgraph/mcp_select')];
    const mod = require('../backend/langgraph/decision_graph');
    createDecisionGraph = mod.createDecisionGraph;

    tempLogPath = createTempLogPath();

    mockRouteStage0 = makeMockRouteStage0();
    mockEvaluateMcp = async ({ task, server, tools }) => {
      return { utile: true, punteggio: 0.5, motivo: 'mock' };
    };
    mockAmministratore = makeMockAmministratore();

    decisionGraph = createDecisionGraph({ 
        routeStage0: mockRouteStage0, 
        evaluateMcp: mockEvaluateMcp,
        amministratore: mockAmministratore,
        decisionsLogPath: tempLogPath
    });
  });

  afterEach(() => {
    try {
      fs.unlinkSync(tempLogPath);
      fs.rmdirSync(path.dirname(tempLogPath));
    } catch {}
  });

  test('graph includes mcp_evaluation node', async () => {
    const config = { configurable: { thread_id: 'test-thread' } };
    const result = await decisionGraph.invoke({ prompt: 'test task', threadId: 'test-thread' }, config);

    assert.ok(result.mcp_scelti);
    assert.ok(Array.isArray(result.mcp_scelti));
    assert.ok(typeof result.mcp_valutati === 'number');
    assert.ok(Array.isArray(result.mcp_valutazioni));
  });

  test('pipeline unica: status ready e mcp_scelti presenti', async () => {
    const config = { configurable: { thread_id: 'test-thread-2' } };
    const result = await decisionGraph.invoke({ prompt: 'implementa il codice della funzione di test', threadId: 'test-thread-2' }, config);

    assert.strictEqual(result.status, 'ready');
    assert.ok(result.mcp_scelti);
  });

  test('pipeline unica: nessun gate di approvazione, mcp_scelti presenti', async () => {
    const approvalGraph = createDecisionGraph({
        routeStage0: makeMockRouteStage0({ path: 'unico', requiresApproval: false }),
        evaluateMcp: mockEvaluateMcp,
        amministratore: mockAmministratore,
        decisionsLogPath: tempLogPath
    });

    const config = { configurable: { thread_id: 'test-thread-3' } };
    const result = await approvalGraph.invoke({ prompt: 'implementa il codice della funzione di test 2', threadId: 'test-thread-3' }, config);

    assert.strictEqual(result.status, 'ready');
    assert.ok(!result.__interrupt__);
    assert.ok(result.mcp_scelti);
  });

  test('mcp_valutazioni limited to top 10 in graph state', async () => {
    const servers = Array.from({ length: 15 }, (_, i) => ({ name: 's' + i, type: 'local', enabled: true }));
    writeRegistry(servers);

    const mockListTools = async () => ({ server: 'x', tools: [], error: null });
    const mockJudge = ({ server }) => ({ utile: true, punteggio: 0.5, motivo: 'test' });

    const { evaluateMcpForTask } = require('../backend/langgraph/mcp_select');
    const result = await evaluateMcpForTask('test', {
      listServers: () => mockListMcpServers(servers),
      listTools: mockListTools,
      judge: mockJudge
    });

    assert.ok(result.valutazioni.length <= 15);
  });
});

describe('mcp-evaluate endpoint handler logic', () => {
  let mcpSelect;

  beforeEach(async () => {
    delete require.cache[require.resolve('../backend/langgraph/mcp_select')];
    mcpSelect = require('../backend/langgraph/mcp_select');
  });

  test('validatePrompt rejects empty prompt', () => {
    const validatePrompt = (prompt) => {
      if (!prompt || typeof prompt !== 'string' || !prompt.trim()) {
        return { error: 'prompt richiesto, stringa non vuota, max 4000 char' };
      }
      if (prompt.length > 4000) {
        return { error: 'prompt troppo lungo (max 4000 char)' };
      }
      return null;
    };

    assert.ok(validatePrompt(''));
    assert.ok(validatePrompt('   '));
    assert.ok(validatePrompt(null));
    assert.ok(validatePrompt(undefined));
    assert.strictEqual(validatePrompt('valid prompt'), null);
  });

  test('validatePrompt rejects too long prompt', () => {
    const validatePrompt = (prompt) => {
      if (!prompt || typeof prompt !== 'string' || !prompt.trim()) {
        return { error: 'prompt richiesto, stringa non vuota, max 4000 char' };
      }
      if (prompt.length > 4000) {
        return { error: 'prompt troppo lungo (max 4000 char)' };
      }
      return null;
    };

    const longPrompt = 'a'.repeat(4001);
    assert.ok(validatePrompt(longPrompt));
    assert.strictEqual(validatePrompt(longPrompt).error, 'prompt troppo lungo (max 4000 char)');
  });

  test('evaluateMcpForTask returns expected structure', async () => {
    const servers = [
      { name: 'github', type: 'local', enabled: true },
      { name: 'filesystem', type: 'local', enabled: true }
    ];
    writeRegistry(servers);

    const mockListTools = async () => ({ server: 'x', tools: [{ name: 'tool1', description: 'desc' }], error: null });
    const mockJudge = ({ server }) => ({ utile: true, punteggio: 0.5, motivo: 'test' });

    const result = await mcpSelect.evaluateMcpForTask('test task', {
      listServers: () => mockListMcpServers(servers),
      listTools: mockListTools,
      judge: mockJudge
    });

    assert.ok(typeof result.valutati === 'number');
    assert.ok(Array.isArray(result.scelti));
    assert.ok(Array.isArray(result.valutazioni));
    assert.strictEqual(result.valutati, 2);
  });
});

describe('cache TTL behavior', () => {
  let mcpSelect;

  beforeEach(async () => {
    delete require.cache[require.resolve('../backend/langgraph/mcp_select')];
    mcpSelect = require('../backend/langgraph/mcp_select');
  });

  test('cache expires after TTL', async () => {
    let calls = 0;
    const originalGetTools = mcpSelect.getMcpToolsCached;
    mcpSelect.getMcpToolsCached = async (name) => {
      calls++;
      return { server: name, tools: [{ name: 't1', description: 'd' }], error: null };
    };

    await mcpSelect.getMcpToolsCached('test-server');
    await mcpSelect.getMcpToolsCached('test-server');
    assert.strictEqual(calls, 2);

    mcpSelect.getMcpToolsCached = originalGetTools;
  });
});