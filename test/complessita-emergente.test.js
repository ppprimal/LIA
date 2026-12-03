const { describe, it } = require('node:test');
const assert = require('node:assert');

const { classificaComplessita, createDecisionGraph } = require('../backend/langgraph/decision_graph');
const { buildTaskPacket } = require('../backend/task_packet');

function makeMockRouteStage0(overrides = {}) {
  return async (prompt) => ({
    harness_suggeriti: ['opencode'],
    probabilita: overrides.probabilita !== undefined ? overrides.probabilita : 0.9,
    n: overrides.n ?? 10,
    intervallo: [0.5, 0.9],
    lessico: [],
    grafo: { archi_per_relazione: {}, esiti_vicini: {} },
    eventi_top: [],
    requiresApproval: overrides.requiresApproval ?? false,
    path: overrides.path ?? 'unico',
    motivi: overrides.motivi || ['hit-rate 0.90 con N=10']
  });
}

function makeMockAmministratore(overrides = {}) {
  return async ({ task, stage0 }) => ({
    modello_zen: 'opencode/nemotron-3.5-lightning-free',
    harness: 'opencode',
    skills: [],
    repos: [],
    personalita: `Test personality for: ${task}`,
    motivo: 'Mock amministratore complessita-emergente',
    personalita_file: null,
    fallback_totale: false,
    ...overrides
  });
}

describe('Complessita emergente dai tool (TASK IMPL-COMPLESSITA-EMERGENTE)', () => {
    it('saluto: zero tool utili -> ramo semplificato', async () => {
        const esito = await classificaComplessita('ciao, come stai?', {
            evaluateMcpForTask: async () => ({ scelti: [], valutazioni: [] })
        });
        assert.strictEqual(esito.complessita, 'semplificato');
        assert.ok(esito.motivi_classificazione.some(m => /nessun tool utile/.test(m)));
    });

    it('task di codice: almeno un tool utile sopra soglia -> catena piena (completa)', async () => {
        const esito = await classificaComplessita('implementa la funzione di login su github', {
            evaluateMcpForTask: async () => ({
                scelti: ['github'],
                valutazioni: [{ server: 'github', utile: true, punteggio: 0.8, motivo: 'match capability codice', n_tool: 5 }]
            })
        });
        assert.strictEqual(esito.complessita, 'completa');
        assert.ok(esito.motivi_classificazione.some(m => /tool utili sopra soglia/.test(m)));
    });

    it('errore nella valutazione tool -> semplificato (mai bloccato)', async () => {
        const esito = await classificaComplessita('qualsiasi cosa', {
            evaluateMcpForTask: async () => { throw new Error('mcp down'); }
        });
        assert.strictEqual(esito.complessita, 'semplificato');
    });

    it('grafo: saluto con 0 tool utili esce per ramo semplificato (ready_semplificato, senza mcp_evaluation)', async () => {
        const graph = createDecisionGraph({
            routeStage0: makeMockRouteStage0(),
            evaluateMcp: async () => ({ utile: false, punteggio: 0, motivo: 'mock giudice' }),
            evaluateMcpForTask: async () => ({ scelti: [], valutazioni: [] }),
            amministratore: makeMockAmministratore()
        });
        const result = await graph.invoke(
            { prompt: 'ciao, come stai?', threadId: 't-compl-saluto' },
            { configurable: { thread_id: 't-compl-saluto' } }
        );
        assert.strictEqual(result.status, 'ready_semplificato');
        assert.strictEqual(result.execution, 'POST /api/task');
    });

    it('grafo: task di codice con tool utile esce per catena piena (ready)', async () => {
        const graph = createDecisionGraph({
            routeStage0: makeMockRouteStage0(),
            evaluateMcp: async () => ({ utile: false, punteggio: 0, motivo: 'mock giudice' }),
            evaluateMcpForTask: async () => ({
                scelti: ['github'],
                valutazioni: [{ server: 'github', utile: true, punteggio: 0.8, motivo: 'mock', n_tool: 3 }]
            }),
            amministratore: makeMockAmministratore()
        });
        const result = await graph.invoke(
            { prompt: 'implementa il codice della funzione', threadId: 't-compl-codice' },
            { configurable: { thread_id: 't-compl-codice' } }
        );
        assert.strictEqual(result.status, 'ready');
    });

    it('task_packet: task complessa di codice -> github negli MCP obbligatori e worker', () => {
        const p = buildTaskPacket({
            task: 'correggi il bug nel codice e pubblica su github',
            complessita: 'completa',
            mcpWorker: ['filesystem']
        });
        assert.ok(p.mcp.obbligatori.includes('github'), 'obbligatori: ' + JSON.stringify(p.mcp.obbligatori));
        assert.ok(p.mcp.worker.scelti.includes('github'), 'worker.scelti: ' + JSON.stringify(p.mcp.worker.scelti));
        assert.ok(p.mcp.scelti.includes('github'), 'scelti alias: ' + JSON.stringify(p.mcp.scelti));
        assert.strictEqual(p.mcp.worker.scopo, 'esecuzione');
    });

    it('task_packet: saluto semplice -> github non e obbligatorio', () => {
        const p = buildTaskPacket({
            task: 'ciao, come stai?',
            complessita: 'semplificato',
            mcpWorker: ['filesystem']
        });
        assert.ok(!p.mcp.obbligatori.includes('github'));
        assert.ok(!p.mcp.worker.scelti.includes('github'));
    });

    it('task_packet: task complessa senza keyword codice/ricerca -> github non aggiunto', () => {
        const p = buildTaskPacket({
            task: 'scrivi una poesia sull autunno e stamala',
            complessita: 'completa',
            mcpWorker: ['obsidian-memory']
        });
        assert.ok(!p.mcp.obbligatori.includes('github'));
        assert.ok(!p.mcp.worker.scelti.includes('github'));
    });

    it('task_packet: keyword codice su task semplice non attiva obbligo github', () => {
        const p = buildTaskPacket({
            task: 'leggi il file README.md',
            complessita: 'banale',
            mcpWorker: ['filesystem']
        });
        assert.ok(!p.mcp.obbligatori.includes('github'));
    });
});
