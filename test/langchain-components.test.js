const { describe, it } = require('node:test');
const assert = require('node:assert');

const { buildDirectivePrompt, mergeFontiIbride, punteggioParoleChiave } = require('../backend/langchain_components');
const { buildTaskPacket } = require('../backend/task_packet');

describe('LangChain dentro i nodi e fusione ibrida fonti', () => {
    it('la direttiva LangChain e costruita dal pacchetto validato e cita MCP e chiusura', async () => {
        const txt = await buildDirectivePrompt(buildTaskPacket({ task: 'crea /tmp/a/b.md', mcpScelti: ['github'] }));
        assert.ok(txt.includes('DIRETTIVE OPERATIVE'));
        assert.ok(txt.includes('github'));
        assert.ok(txt.includes('nodo finale deterministico'));
    });

    it('fusione ibrida: una fonte presente in entrambi i canali sale in testa', () => {
        const fuse = mergeFontiIbride(
            [{ testo: 'alpha', riferimento: 'a' }, { testo: 'beta', riferimento: 'b' }],
            [{ testo: 'beta', riferimento: 'b' }, { testo: 'gamma', riferimento: 'c' }]
        );
        assert.strictEqual(fuse[0].riferimento, 'b');
        assert.deepStrictEqual(fuse[0].canali.sort(), ['chroma', 'deterministico']);
    });

    it('fusione deterministica: stesso input, stesso ordine', () => {
        const s = [{ testo: 'uno', riferimento: '1' }, { testo: 'due', riferimento: '2' }];
        const d = [{ testo: 'due', riferimento: '2' }];
        assert.deepStrictEqual(mergeFontiIbride(s, d), mergeFontiIbride(s, d));
    });

    it('punteggio parole chiave premia nomi esatti e path, ignora testo estraneo', () => {
        assert.ok(punteggioParoleChiave('apri backend/server.js', 'il file backend/server.js contiene il nodo') > 0);
        assert.strictEqual(punteggioParoleChiave('apri backend/server.js', 'ricetta della torta di mele'), 0);
    });
});
