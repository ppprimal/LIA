const { describe, it } = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const os = require('os');
const path = require('path');

const { evaluateMcpForTask } = require('../backend/langgraph/mcp_select');
const { classificaComplessita } = require('../backend/langgraph/decision_graph');
const { createVerificationGraph, MAX_VERIFY_TENTATIVI } = require('../backend/langgraph/verification_graph');
const { buildTaskPacket } = require('../backend/task_packet');
const admin = require('../backend/amministratore/amministratore');

describe('Sistema tutto: ruoli MCP, classificatore, rientro, Council', () => {
    it('ruolo amministrazione esclude i server di pura esecuzione dagli scelti', async () => {
        const servers = [{ name: 'github' }, { name: 'filesystem' }, { name: 'exa' }, { name: 'code-exec' }];
        const esito = await evaluateMcpForTask('cerca su github e leggi i file del repo', {
            ruolo: 'amministrazione',
            listServers: () => servers,
            listTools: async () => ({ tools: [{ name: 'search', description: 'github repo file cerca' }] })
        });
        assert.ok(!esito.scelti.includes('filesystem'), esito.scelti.join(','));
        assert.ok(!esito.scelti.includes('code-exec'), esito.scelti.join(','));
    });

    it('classificatore: domanda banale separata da task di codice', () => {
        assert.strictEqual(classificaComplessita('che giorno e oggi?').complessita, 'banale');
        assert.strictEqual(classificaComplessita('correggi il bug nel frontend e crea /tmp/x/report.md').complessita, 'completa');
    });

    it('pacchetto v2: rami MCP separati e alias retrocompatibile', () => {
        const p = buildTaskPacket({ task: 'crea /tmp/a/b.md', mcpAmministrazione: ['github', 'exa'], mcpWorker: ['filesystem'] });
        assert.strictEqual(p.versione, 2);
        assert.deepStrictEqual(p.mcp.amministrazione.scelti, ['github', 'exa']);
        assert.deepStrictEqual(p.mcp.worker.scelti, ['filesystem']);
        assert.deepStrictEqual(p.mcp.scelti, ['filesystem']);
    });

    it('rientro con tetto: worker che fallisce sempre viene richiamato al massimo MAX volte', async () => {
        const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'rientro-'));
        const target = path.join(dir, 'out.md');
        const packet = buildTaskPacket({ task: 'crea ' + target + ' adesso' });
        let chiamate = 0;
        const graph = createVerificationGraph({ workerFn: async () => { chiamate++; }, maxTentativi: MAX_VERIFY_TENTATIVI });
        const esito = await graph.invoke({ packet, baseDir: dir });
        assert.strictEqual(chiamate, MAX_VERIFY_TENTATIVI);
        assert.strictEqual(esito.stato_task, 'respinta');
    });

    it('rientro: worker che produce l artefatto al secondo giro supera il cancello', async () => {
        const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'rientro2-'));
        const target = path.join(dir, 'out.md');
        const packet = buildTaskPacket({ task: 'crea ' + target + ' adesso' });
        let giro = 0;
        const graph = createVerificationGraph({ workerFn: async () => { giro++; if (giro >= 1) fs.writeFileSync(target, 'x'.repeat(150)); } });
        const esito = await graph.invoke({ packet, baseDir: dir });
        assert.strictEqual(esito.stato_task, 'gate_superato');
    });

    it('voto pesato: Zen (3) + 1 Nemotron batte 3 Nemotron; 4 Nemotron unanimi battono Zen', () => {
        const base = [
            { agente_id: 1, raccomandazione: 'piano A' },
            { agente_id: 2, raccomandazione: 'piano A' },
            { agente_id: 3, raccomandazione: 'piano B' },
            { agente_id: 4, raccomandazione: 'piano B' },
            { agente_id: 5, raccomandazione: 'piano B' }
        ];
        assert.strictEqual(admin.votoPesatoCouncil(base, true).vincitore, 'piano A');
        const unanimi = base.map(o => o.agente_id === 1 ? o : { ...o, raccomandazione: 'piano B' });
        assert.strictEqual(admin.votoPesatoCouncil(unanimi, true).vincitore, 'piano B');
    });

    it('switcher invalido ricade sul piano statico con harness distinti quando possibile', async () => {
        const piano = await admin.switcherPreCouncil('correggi il bug nel codice', null, async () => ({ assegnazioni: [] }));
        assert.strictEqual(piano.length, 4);
        assert.ok(piano.every(x => x.origine === 'default-statica'));
    });

    it('switcher valido assegna 4 harness distinti con personalita ad hoc', async () => {
        const canali = admin.canaliDisponibili('correggi il bug nel codice del frontend');
        assert.ok(canali.length >= 2, canali.map(c => c.harness).join(','));
        const assegnazioni = canali.slice(0, 4).map((c, i) => ({
            agente_id: i + 2, harness: c.harness,
            skill_file: Object.values(adminInternoSkill())[i % 4],
            personalita_testo: 'personalita su misura per questa task di codice numero ' + (i + 2) + ' con lente specifica e verifiche concrete da eseguire sempre',
            angolazione: 'lente ' + (i + 2)
        }));
        function adminInternoSkill() {
            return { 2: 'critico-scomposizione-adhd.md', 3: 'implementatore-think-before-answering.md', 4: 'revisore-sicurezza-checklist-rischi.md', 5: 'verificatore-prove-e-test.md', 1: 'architetto-pianificazione-karpathy.md' };
        }
        const piano = await admin.switcherPreCouncil('correggi il bug nel codice del frontend', null, async () => ({ assegnazioni }));
        assert.strictEqual(new Set(piano.map(x => x.harness)).size, piano.length);
        assert.ok(piano.every(x => x.origine === 'switcher-nemotron'));
    });
});
