const { describe, it } = require('node:test');
const assert = require('node:assert');
const { createTaskQueue, normalizzaPriorita } = require('../backend/task_queue');

describe('Coda LIA con priorita', () => {
    it('normalizza priorita testuali e numeriche', () => {
        assert.strictEqual(normalizzaPriorita('alta'), 2);
        assert.strictEqual(normalizzaPriorita('bassa'), 0);
        assert.strictEqual(normalizzaPriorita(undefined), 1);
    });

    it('al massimo 2 attive; la terza aspetta', async () => {
        const q = createTaskQueue(2);
        const r1 = await q.acquire('a'); const r2 = await q.acquire('b');
        let terzaPartita = false;
        const p3 = q.acquire('c').then(r => { terzaPartita = true; return r; });
        await new Promise(r => setImmediate(r));
        assert.strictEqual(terzaPartita, false);
        assert.strictEqual(q.status().waiting, 1);
        r1(); const r3 = await p3; assert.strictEqual(terzaPartita, true); r2(); r3();
    });

    it('priorita alta salta avanti alla bassa; a parita vale l ordine di arrivo', async () => {
        const q = createTaskQueue(1);
        const r1 = await q.acquire('prima');
        const ordine = [];
        const pBassa = q.acquire('bassa', 'bassa').then(r => { ordine.push('bassa'); return r; });
        const pAlta = q.acquire('alta', 'alta').then(r => { ordine.push('alta'); return r; });
        const pNormale = q.acquire('normale', 'normale').then(r => { ordine.push('normale'); return r; });
        assert.deepStrictEqual(q.status().attesa.map(w => w.taskId), ['alta', 'normale', 'bassa']);
        r1();
        (await pAlta)(); (await pNormale)(); (await pBassa)();
        assert.deepStrictEqual(ordine, ['alta', 'normale', 'bassa']);
    });
});
