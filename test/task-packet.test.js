const { describe, it } = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const os = require('os');
const path = require('path');

const { buildTaskPacket, validaTaskPacket, formatTaskPacketForPrompt, verificaEsitoPacket } = require('../backend/task_packet');
const { createVerificationGraph } = require('../backend/langgraph/verification_graph');

describe('Pacchetto task tipizzato e nodo finale deterministico', () => {
    it('costruisce un pacchetto valido con criteri, MCP e fonti normalizzate', () => {
        const p = buildTaskPacket({
            task: 'crea /tmp/esempio/report.md finale',
            mcpScelti: ['github', 'github', 'filesystem'],
            fonti: [{ tipo: 'chroma', testo: 'caso simile risolto', punteggio: 0.9 }]
        });
        assert.strictEqual(p.versione, 2); // v2: rami MCP amministrazione/worker separati
        assert.deepStrictEqual(p.mcp.scelti, ['github', 'filesystem']);
        assert.strictEqual(p.fonti[0].tipo, 'chroma');
        assert.ok(p.criteri.outputs.some(o => o.path.includes('report.md')));
    });

    it('rifiuta input non validi invece di passarli al modello', () => {
        assert.throws(() => buildTaskPacket({ task: '' }), /task/);
        assert.throws(() => buildTaskPacket({ task: 'x', fonti: [{ tipo: 'ignoto', testo: 'y' }] }), /tipo/);
        assert.throws(() => validaTaskPacket({ task: 'x', criteri: { outputs: [{}] }, mcp: { scelti: [] } }), /path/);
    });

    it('il formato prompt dichiara artefatti, MCP e regola di chiusura', () => {
        const txt = formatTaskPacketForPrompt(buildTaskPacket({ task: 'crea /tmp/a/b.md', mcpScelti: ['github'] }));
        assert.ok(txt.includes('PACCHETTO TASK'));
        assert.ok(txt.includes('Code Mode'));
        assert.ok(txt.includes('nodo finale deterministico'));
    });

    it('verifica deterministica: artefatto presente = gate_superato, assente = respinta, mai completed', () => {
        const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'packet-'));
        const target = path.join(dir, 'report.md');
        const p = buildTaskPacket({ task: 'crea ' + target + ' adesso' });
        assert.strictEqual(verificaEsitoPacket(p, null, dir).stato, 'respinta');
        fs.writeFileSync(target, 'x'.repeat(150));
        const ok = verificaEsitoPacket(p, null, dir);
        assert.strictEqual(ok.stato, 'gate_superato');
        assert.notStrictEqual(ok.stato, 'completed');
    });

    it('il grafo di verifica ha topologia fissa e decide dai dati nello stato', async () => {
        const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'vgraph-'));
        const target = path.join(dir, 'out.json');
        const packet = buildTaskPacket({ task: 'crea ' + target + ' adesso' });
        const graph = createVerificationGraph();
        const respinta = await graph.invoke({ packet, baseDir: dir });
        assert.strictEqual(respinta.stato_task, 'respinta');
        fs.writeFileSync(target, '{"ok":true}');
        const superata = await graph.invoke({ packet, baseDir: dir });
        assert.strictEqual(superata.stato_task, 'gate_superato');
        assert.strictEqual(superata.verifica.ok, true);
    });
});
