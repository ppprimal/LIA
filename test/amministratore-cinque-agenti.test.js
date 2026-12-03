const { describe, it, before, after, beforeEach, afterEach, mock } = require('node:test');
const assert = require('node:assert');
const path = require('path');

const ADMIN_PATH = path.join(__dirname, '..', 'backend', 'amministratore', 'amministratore.js');

let adminModule;
let originalFetch;
let callOrder = [];

function makeFetchMock() {
    return async (url, opts) => {
        const body = JSON.parse(opts.body || '{}');
        const prompt = body.messages ? body.messages[body.messages.length - 1].content : '';
        const agentNum = Number(prompt.match(/agente (\d) di 5/)?.[1]) || 0;
        callOrder.push({ agent: agentNum, ts: Date.now(), url });
        return new Response(JSON.stringify({
            choices: [{ message: { content: JSON.stringify({
                agente: 'agente-' + agentNum,
                piano: 'piano ' + agentNum,
                dipendenze: [],
                verifica: 'verifica ' + agentNum,
                opinione: 'opinione agente ' + agentNum
            }) } }]
        }), { status: 200, headers: { 'content-type': 'application/json' } });
    };
}

function installFetchMock() {
    originalFetch = global.fetch;
    callOrder = [];
    global.fetch = makeFetchMock();
}

function uninstallFetchMock() {
    global.fetch = originalFetch;
}

function loadAdmin() {
    delete require.cache[ADMIN_PATH];
    return require(ADMIN_PATH);
}

function unloadAdmin() {
    delete require.cache[ADMIN_PATH];
}

describe('Amministratore - Ciclo 5 Agenti NVIDIA (sequenziale)', { timeout: 10000 }, () => {
    afterEach(() => {
        uninstallFetchMock();
        unloadAdmin();
    });

    it('esegue esattamente 5 agenti in sequenza con timestamp ordinati 1..5, mai parallelo', async () => {
        installFetchMock();
        adminModule = loadAdmin();

        const opinioni = await adminModule.eseguiCicloCinqueAgentiNVIDIA('task di prova sequenziale', []);

        assert.strictEqual(opinioni.length, 5, `expected 5 opinioni, got ${opinioni.length}`);

        const agentIds = opinioni.map(o => o.agente_id);
        assert.deepStrictEqual(agentIds, [1, 2, 3, 4, 5], `agent ids not in order: ${JSON.stringify(agentIds)}`);

        const timestamps = opinioni.map(o => o.timestamp);
        for (let i = 1; i < timestamps.length; i++) {
            assert.ok(timestamps[i] >= timestamps[i - 1], `timestamp not monotonic at index ${i}: ${timestamps[i-1]} vs ${timestamps[i]}`);
        }

        const personalita = opinioni.map(o => o.personalita);
        assert.ok(personalita.includes('architetto'));
        assert.ok(personalita.includes('critico severo'));
        assert.ok(personalita.includes('implementatore'));
        assert.ok(personalita.includes('revisore sicurezza'));
        assert.ok(personalita.includes('verificatore'));

        // 6 chiamate: 1 switcher pre-Council (agente 0 nel mock) + 5 agenti in sequenza stretta
        assert.strictEqual(callOrder.length, 6, `expected 6 fetch calls (switcher + 5 agenti), got ${callOrder.length}`);
        const fetchAgentOrder = callOrder.map(c => c.agent);
        assert.deepStrictEqual(fetchAgentOrder, [0, 1, 2, 3, 4, 5], `fetch calls not sequential: ${JSON.stringify(fetchAgentOrder)}`);
    });

    it('sintesi unica combina i 5 pareri in una decisione nel formato atteso', async () => {
        installFetchMock();
        adminModule = loadAdmin();

        const opinioni = await adminModule.eseguiCicloCinqueAgentiNVIDIA('task sintesi', []);
        const decision = adminModule.sintesiUnicaCinqueAgenti('task sintesi', opinioni, [], { harnesses: {} });

        assert.strictEqual(decision.harness, 'nvidia-cinque-agenti');
        assert.strictEqual(decision.ciclo_5_agenti, true);
        assert.strictEqual(decision.modello_zen, null);
        assert.strictEqual(decision.agenti_nvidia.length, 5);
        assert.ok(decision.motivo.includes('nvidia-cinque-agenti'));
        assert.ok(decision.personalita.includes('architetto'));
        assert.ok(decision.personalita.includes('verificatore'));
        assert.ok(decision.sintesi_opinioni.length > 0);
    });

    it('NVIDIA_AGENTI ha esattamente 5 agenti con personalita diverse', () => {
        adminModule = loadAdmin();
        assert.strictEqual(adminModule.NVIDIA_AGENTI.length, 5);
        const personalita = adminModule.NVIDIA_AGENTI.map(a => a.personalita);
        assert.strictEqual(new Set(personalita).size, 5, 'personalita devono essere diverse');
        const angoli = adminModule.NVIDIA_AGENTI.map(a => a.angolazione);
        assert.strictEqual(new Set(angoli).size, 5, 'angolazioni devono essere diverse');
    });
});
