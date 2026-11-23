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
        path: overrides.path ?? 'fast',
        motivi: overrides.motivi || ['hit-rate >= 0.7 con N >= 8']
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
            decisionsLogPath: tempLogPath
        });
    });

    after(() => {
        try {
            fs.unlinkSync(tempLogPath);
            fs.rmdirSync(path.dirname(tempLogPath));
        } catch {}
    });

    test('high probability -> ready_fast without interrupt', async () => {
        const result = await graph.invoke(
            { prompt: 'test task with high confidence', threadId: 'test_1' },
            { configurable: { thread_id: 'test_1' } }
        );

        assert.strictEqual(result.status, 'ready_fast');
        assert.strictEqual(result.execution, 'POST /api/task');
        assert.ok(result.decision);
        assert.strictEqual(result.decision.path, 'fast');
        assert.ok(!result.__interrupt__);
    });

    test('low probability -> awaiting_approval with interrupt', async () => {
        const lowProbGraph = createDecisionGraph({
            routeStage0: makeMockRouteStage0({ probabilita: 0.3, path: 'deep', requiresApproval: true, n: 10, motivi: ['hit-rate 0.30 < 0.7'] }),
            amministratore: makeMockAmministratore(),
            decisionsLogPath: tempLogPath
        });

        const result = await lowProbGraph.invoke(
            { prompt: 'test task with low confidence', threadId: 'test_2' },
            { configurable: { thread_id: 'test_2' } }
        );

        assert.ok(result.__interrupt__ && result.__interrupt__.length > 0);
        const interruptData = result.__interrupt__[0].value;
        assert.strictEqual(interruptData.decision.path, 'deep');
        assert.strictEqual(interruptData.decision.requiresApproval, true);
    });

    test('resume with approved=true -> ready_deep', async () => {
        const lowProbGraph = createDecisionGraph({
            routeStage0: makeMockRouteStage0({ probabilita: 0.3, path: 'deep', requiresApproval: true, n: 10, motivi: ['hit-rate 0.30 < 0.7'] }),
            amministratore: makeMockAmministratore(),
            decisionsLogPath: tempLogPath
        });

        const threadId = 'test_3';
        const config = { configurable: { thread_id: threadId } };

        await lowProbGraph.invoke({ prompt: 'test task for approval', threadId }, config);
        const { Command } = require('@langchain/langgraph');
        const result = await lowProbGraph.invoke(new Command({ resume: true }), config);

        assert.strictEqual(result.status, 'ready_deep');
        assert.strictEqual(result.approved, true);
        assert.strictEqual(result.execution, 'POST /api/task');
        assert.ok(result.decision);
    });

    test('resume with approved=false -> rejected', async () => {
        const lowProbGraph = createDecisionGraph({
            routeStage0: makeMockRouteStage0({ probabilita: 0.3, path: 'deep', requiresApproval: true, n: 10, motivi: ['hit-rate 0.30 < 0.7'] }),
            amministratore: makeMockAmministratore(),
            decisionsLogPath: tempLogPath
        });

        const threadId = 'test_4';
        const config = { configurable: { thread_id: threadId } };

        await lowProbGraph.invoke({ prompt: 'test task for rejection', threadId }, config);
        const { Command } = require('@langchain/langgraph');
        const result = await lowProbGraph.invoke(new Command({ resume: false }), config);

        assert.strictEqual(result.status, 'rejected');
        assert.strictEqual(result.approved, false);
        assert.ok(result.decision);
    });

    test('null probability (N < 8) -> awaiting_approval', async () => {
        const nullProbGraph = createDecisionGraph({
            routeStage0: makeMockRouteStage0({ probabilita: null, path: 'deep', requiresApproval: true, n: 3, motivi: ['N < 8, probabilita incerta', 'campione N=3 < 8'] }),
            amministratore: makeMockAmministratore(),
            decisionsLogPath: tempLogPath
        });

        const result = await nullProbGraph.invoke(
            { prompt: 'test task with insufficient samples', threadId: 'test_5' },
            { configurable: { thread_id: 'test_5' } }
        );

        assert.ok(result.__interrupt__ && result.__interrupt__.length > 0);
        const interruptData = result.__interrupt__[0].value;
        assert.strictEqual(interruptData.decision.probabilita, null);
        assert.strictEqual(interruptData.decision.requiresApproval, true);
    });

    test('decision log written on approval', async () => {
        const logPath = createTempLogPath();
        const beforeLines = 0;

        const lowProbGraph = createDecisionGraph({
            routeStage0: makeMockRouteStage0({ probabilita: 0.3, path: 'deep', requiresApproval: true, n: 10, motivi: ['hit-rate 0.30 < 0.7'] }),
            amministratore: makeMockAmministratore(),
            decisionsLogPath: logPath
        });

        const threadId = 'test_log_1';
        const config = { configurable: { thread_id: threadId } };
        await lowProbGraph.invoke({ prompt: 'test logging', threadId }, config);
        const { Command } = require('@langchain/langgraph');
        await lowProbGraph.invoke(new Command({ resume: true }), config);

        const afterLines = fs.existsSync(logPath) ? fs.readFileSync(logPath, 'utf8').trim().split('\n').filter(Boolean).length : 0;
        assert.ok(afterLines > beforeLines, 'Decision log should have new entry');

        const lastLine = fs.readFileSync(logPath, 'utf8').trim().split('\n').pop();
        const entry = JSON.parse(lastLine);
        assert.strictEqual(entry.threadId, threadId);
        assert.strictEqual(entry.status, 'ready_deep');
        assert.strictEqual(entry.approved, true);

        try { fs.unlinkSync(logPath); fs.rmdirSync(path.dirname(logPath)); } catch {}
    });

    test('decision log written on rejection', async () => {
        const logPath = createTempLogPath();
        const beforeLines = 0;

        const lowProbGraph = createDecisionGraph({
            routeStage0: makeMockRouteStage0({ probabilita: 0.3, path: 'deep', requiresApproval: true, n: 10, motivi: ['hit-rate 0.30 < 0.7'] }),
            amministratore: makeMockAmministratore(),
            decisionsLogPath: logPath
        });

        const threadId = 'test_log_2';
        const config = { configurable: { thread_id: threadId } };
        await lowProbGraph.invoke({ prompt: 'test logging rejection', threadId }, config);
        const { Command } = require('@langchain/langgraph');
        await lowProbGraph.invoke(new Command({ resume: false }), config);

        const afterLines = fs.existsSync(logPath) ? fs.readFileSync(logPath, 'utf8').trim().split('\n').filter(Boolean).length : 0;
        assert.ok(afterLines > beforeLines, 'Decision log should have new entry');

        const lastLine = fs.readFileSync(logPath, 'utf8').trim().split('\n').pop();
        const entry = JSON.parse(lastLine);
        assert.strictEqual(entry.threadId, threadId);
        assert.strictEqual(entry.status, 'rejected');
        assert.strictEqual(entry.approved, false);

        try { fs.unlinkSync(logPath); fs.rmdirSync(path.dirname(logPath)); } catch {}
    });
});