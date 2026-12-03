const { test, describe, before, after, mock } = require('node:test');
const assert = require('node:assert');
const { createDecisionGraph } = require('../backend/langgraph/decision_graph');
const fs = require('fs');
const path = require('path');
const os = require('os');

function makeMockRouteStage0(overrides = {}) {
    return async (prompt) => ({
        harness_suggeriti: ['opencode'],
        probabilita: overrides.probabilita !== undefined ? overrides.probabilita : 0.8,
        n: overrides.n ?? 10,
        intervallo: [0.5, 0.9],
        lessico: [],
        grafo: { archi_per_relazione: {}, esiti_vicini: {} },
        eventi_top: [],
        requiresApproval: overrides.requiresApproval ?? false,
        path: overrides.path ?? 'unico',
        motivi: overrides.motivi || ['hit-rate 0.80 con N=10']
    });
}

function makeMockAmministratore(overrides = {}) {
    return async ({ task, stage0 }) => ({
        modello_zen: 'opencode/nemotron-3.5-lightning-free',
        harness: 'opencode',
        skills: ['langgraph-basics'],
        repos: [],
        personalita: `Test personality for: ${task}`,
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

describe('LangGraph Decision Graph', () => {
    let graph;
    let tempLogPath;

    before(() => {
        tempLogPath = createTempLogPath();
        graph = createDecisionGraph({
            routeStage0: makeMockRouteStage0(),
            amministratore: makeMockAmministratore(),
            evaluateMcp: async () => ({ utile: false, punteggio: 0, motivo: 'mock test' }),
            decisionsLogPath: tempLogPath
        });
    });

    after(() => {
        try {
            fs.unlinkSync(tempLogPath);
            fs.rmdirSync(path.dirname(tempLogPath));
        } catch {}
    });

    test('pipeline unica: alta probabilita -> ready senza interrupt', async () => {
        const result = await graph.invoke(
            { prompt: 'test task with high confidence', threadId: 'test_1' },
            { configurable: { thread_id: 'test_1' } }
        );

        assert.strictEqual(result.status, 'ready');
        assert.strictEqual(result.execution, 'POST /api/task');
        assert.ok(result.decision);
        assert.strictEqual(result.decision.path, 'unico');
        assert.ok(!result.__interrupt__);
    });

    test('pipeline unica: bassa probabilita -> ready senza gate di approvazione', async () => {
        const lowProbGraph = createDecisionGraph({
            routeStage0: makeMockRouteStage0({ probabilita: 0.3, path: 'unico', requiresApproval: false, n: 10, motivi: ['hit-rate 0.30 con N=10'] }),
            amministratore: makeMockAmministratore(),
            evaluateMcp: async () => ({ utile: false, punteggio: 0, motivo: 'mock test' }),
            decisionsLogPath: tempLogPath
        });

        const result = await lowProbGraph.invoke(
            { prompt: 'test task with low confidence', threadId: 'test_2' },
            { configurable: { thread_id: 'test_2' } }
        );

        assert.strictEqual(result.status, 'ready');
        assert.ok(!result.__interrupt__);
        assert.ok(result.decision);
    });

    test('pipeline unica: probabilita null (N < 8) -> ready senza gate', async () => {
        const nullProbGraph = createDecisionGraph({
            routeStage0: makeMockRouteStage0({ probabilita: null, path: 'unico', requiresApproval: false, n: 3, motivi: ['probabilita non stimabile (campione insufficiente)'] }),
            amministratore: makeMockAmministratore(),
            evaluateMcp: async () => ({ utile: false, punteggio: 0, motivo: 'mock test' }),
            decisionsLogPath: tempLogPath
        });

        const result = await nullProbGraph.invoke(
            { prompt: 'test task with insufficient samples', threadId: 'test_5' },
            { configurable: { thread_id: 'test_5' } }
        );

        assert.strictEqual(result.status, 'ready');
        assert.ok(!result.__interrupt__);
        assert.strictEqual(result.decision.probabilita, null);
    });

});
