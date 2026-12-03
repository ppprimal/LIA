const { describe, it, afterEach } = require('node:test');
const assert = require('node:assert');
const path = require('path');

const ADMIN_PATH = path.join(__dirname, '..', 'backend', 'amministratore', 'amministratore.js');

function loadAdmin() {
    delete require.cache[ADMIN_PATH];
    return require(ADMIN_PATH);
}

describe('Amministratore - MCP/Code Mode e regola GitHub', () => {
    afterEach(() => { delete require.cache[ADMIN_PATH]; });

    it('GitHub quasi-obbligatorio per codice/ricerca, non per domande banali', () => {
        const a = loadAdmin();
        assert.strictEqual(a.taskRichiedeGithub('correggi il bug nel frontend e fai ricerca su GitHub'), true);
        assert.strictEqual(a.taskRichiedeGithub('che giorno e oggi?'), false);
        assert.strictEqual(a.taskRichiedeGithub('dimmi una curiosita'), false);
    });

    it('violazione se un agente ignora GitHub senza motivo verificabile', () => {
        const a = loadAdmin();
        const ctx = { scelti: ['github'], richiede_github: true, valutati: 5, totale_server: 27 };
        const opinioni = [{ agente: 'a1', mcp_dichiarati: [], github_usato: false, github_motivo_non_uso: null }];
        const v = a.validaDichiarazioniMcp(opinioni, ctx);
        assert.ok(v.some(x => x.includes('GitHub')), v.join(' | '));
    });

    it('nessuna violazione con GitHub usato o motivo concreto dichiarato', () => {
        const a = loadAdmin();
        const ctx = { scelti: ['github'], richiede_github: true, valutati: 5, totale_server: 27 };
        const opinioni = [
            { agente: 'a1', mcp_dichiarati: ['github'], github_usato: true, github_motivo_non_uso: null },
            { agente: 'a2', mcp_dichiarati: ['filesystem'], github_usato: false, github_motivo_non_uso: 'task solo su file locali, nessuna fonte esterna necessaria' }
        ];
        assert.deepStrictEqual(a.validaDichiarazioniMcp(opinioni, ctx), []);
    });

    it('violazione se i campi di dichiarazione mancano del tutto', () => {
        const a = loadAdmin();
        const v = a.validaDichiarazioniMcp([{ agente: 'a1' }], { richiede_github: false });
        assert.ok(v.length >= 2, v.join(' | '));
    });

    it('la sintesi espone mcp_amministrazione con violazioni e regola_rispettata', () => {
        const a = loadAdmin();
        const ctx = { scelti: ['github', 'filesystem'], richiede_github: true, valutati: 6, totale_server: 27 };
        const opinioni = [{ agente: 'a1', agente_id: 1, modello: 'm', skill: 's', mcp_dichiarati: ['github'], github_usato: true, code_mode: true, opinione: 'ok' }];
        const d = a.sintesiUnicaCinqueAgenti('fix codice', opinioni, [], { harnesses: {} }, false, ctx);
        assert.deepStrictEqual(d.mcp_amministrazione.scelti_da_langgraph, ['github', 'filesystem']);
        assert.strictEqual(d.mcp_amministrazione.regola_rispettata, true);
        assert.deepStrictEqual(d.mcp_amministrazione.github_usato_da, ['a1']);
        assert.deepStrictEqual(d.mcp_amministrazione.code_mode_dichiarato_da, ['a1']);
        assert.ok(d.personalita.includes('Code Mode'));
    });

    it('il blocco prompt cita Code Mode, LangGraph e la dichiarazione obbligatoria', () => {
        const a = loadAdmin();
        const b = a.bloccoMcpAmministrazione({ scelti: ['github'], richiede_github: true, valutati: 3, totale_server: 27 });
        assert.ok(b.includes('Code Mode'));
        assert.ok(b.includes('mcp_select'));
        assert.ok(b.includes('github_motivo_non_uso'));
    });
});
