const { describe, it, before, after, beforeEach, afterEach, mock } = require('node:test');
const assert = require('node:assert');
const path = require('path');
const fs = require('fs');
const cp = require('child_process');

const ADMIN_PATH = path.join(__dirname, '..', 'backend', 'amministratore', 'amministratore.js');

let adminModule;
let originalEnv;
let originalSpawn;
let originalReadFileSync;
let originalExistsSync;
let originalMkdirSync;
let originalWriteFileSync;
let originalAppendFileSync;
let originalSqlite3;
let mockDb = null;

function createMockChild(exitCode = 0, stdout = '', stderr = '') {
    const child = {
        stdout: { on: (ev, cb) => { if (ev === 'data') process.nextTick(() => cb(Buffer.from(stdout))); } },
        stderr: { on: (ev, cb) => { if (ev === 'data') process.nextTick(() => cb(Buffer.from(stderr))); } },
        stdin: { write: () => {}, end: () => {} },
        on: (ev, cb) => { if (ev === 'close') process.nextTick(() => cb(exitCode)); if (ev === 'error') process.nextTick(() => cb(null)); },
        kill: () => {}
    };
    return child;
}

function createMockDb() {
    return {
        run: function(sql, params, callback) {
            process.nextTick(() => callback.call({ changes: 1, lastID: 1 }, null));
        },
        get: function(sql, params, callback) {
            process.nextTick(() => callback(null, { nome: 'test-model' }));
        },
        all: function(sql, params, callback) {
            process.nextTick(() => callback(null, [{
                nome: 'test-model',
                provider: 'test',
                latenza_ms_media: 100,
                successi: 5,
                fallimenti: 0,
                punti_forza: 'fast',
                punti_deboli: 'none',
                task_ideali: 'test',
                note: ''
            }]));
        },
        close: function(callback) {
            process.nextTick(() => callback && callback(null));
        }
    };
}

function installMocks(spawnImpl) {
    originalEnv = { ...process.env };
    process.env.PATH = '/nonexistent:/fake/path';
    originalSpawn = cp.spawn;
    cp.spawn = spawnImpl || (() => createMockChild());
    
    originalReadFileSync = fs.readFileSync;
    fs.readFileSync = (p, enc) => {
        const sp = String(p);
        if (sp.includes('registry.json')) return JSON.stringify({ harnesses: { opencode: {}, aider: {}, zen: {} }, skills: [] });
        if (sp.includes('.aider.conf.yml')) return '';
        return originalReadFileSync(p, enc);
    };
    originalExistsSync = fs.existsSync;
    fs.existsSync = (p) => !String(p).includes('personalita') && originalExistsSync(p);
    originalMkdirSync = fs.mkdirSync; fs.mkdirSync = () => undefined;
    originalWriteFileSync = fs.writeFileSync; fs.writeFileSync = (p, c, e) => undefined;
    originalAppendFileSync = fs.appendFileSync; fs.appendFileSync = () => undefined;
    
    const sqlite3 = require('sqlite3');
    originalSqlite3 = sqlite3.Database;
    mockDb = createMockDb();
    sqlite3.Database = function() { return mockDb; };
    sqlite3.verbose = () => sqlite3;
    sqlite3.OPEN_READONLY = 1;
}

function uninstallMocks() {
    process.env = originalEnv;
    cp.spawn = originalSpawn;
    fs.readFileSync = originalReadFileSync;
    fs.existsSync = originalExistsSync;
    fs.mkdirSync = originalMkdirSync;
    fs.writeFileSync = originalWriteFileSync;
    fs.appendFileSync = originalAppendFileSync;
    
    const sqlite3 = require('sqlite3');
    sqlite3.Database = originalSqlite3;
    mockDb = null;
}

function loadAdmin(spawnImpl) {
    installMocks(spawnImpl);
    delete require.cache[ADMIN_PATH];
    return require(ADMIN_PATH);
}

function unloadAdmin() {
    uninstallMocks();
    delete require.cache[ADMIN_PATH];
}

function mockProbeMuse(musePath, version = 'muse v1.2.3') {
    return (cmd, args) => {
        if (cmd === '/bin/sh' && Array.isArray(args) && args[0] === '-c' && args[1] === 'command -v muse') {
            if (musePath) {
                return createMockChild(0, musePath + '\n', '');
            }
            return createMockChild(1, '', 'not found');
        }
        if (musePath && cmd === musePath && Array.isArray(args) && args[0] === '--version') {
            return createMockChild(0, version + '\n', '');
        }
        if (cmd === 'muse' && Array.isArray(args) && args[0] === 'chat') {
            return createMockChild(0, JSON.stringify({ modello_zen: 'test-model', harness: 'opencode', skills: [], repos: [], personalita: 'p', motivo: 'x [canale: muse-code]' }), '');
        }
        if (cmd === 'opencode') {
            return createMockChild(0, JSON.stringify({ modello_zen: 'test-model', harness: 'opencode', skills: [], repos: [], personalita: 'p', motivo: 'x [canale: zen-nemotron]' }), '');
        }
        // getVaultSkills spawns python
        if (cmd && String(cmd).includes('python') && Array.isArray(args) && args.some(a => String(a).includes('query_skill_repo'))) {
            return createMockChild(0, JSON.stringify({ risultati: [] }), '');
        }
        return createMockChild();
    };
}

describe('Amministratore - Supervisione Attiva', { timeout: 5000 }, () => {
    afterEach(() => { unloadAdmin(); });

    describe('probeMuse()', () => {
        it('presente=false quando muse non in PATH', async () => {
            adminModule = loadAdmin(mockProbeMuse(null));
            const r = await adminModule.probeMuse();
            assert.strictEqual(r.presente, false);
            assert.ok(r.errore && r.errore.includes('non trovato'), `errore: ${r.errore}`);
        });

        it('presente=true con versione quando muse disponibile', async () => {
            adminModule = loadAdmin(mockProbeMuse('/usr/bin/muse', 'muse v1.2.3'));
            const r = await adminModule.probeMuse();
            assert.strictEqual(r.presente, true);
            assert.strictEqual(r.versione, 'muse v1.2.3');
            assert.strictEqual(r.path, '/usr/bin/muse');
        });
    });

    describe('supervisioneAttiva()', () => {
        beforeEach(() => { adminModule = loadAdmin(); });
        
        it('conferma exit code 0', async () => { 
            const r = await adminModule.supervisioneAttiva({ task: 't', esitoWorker: 0, harnessUsato: 'opencode', modelloUsato: 'm', retryCount: 0 }); 
            assert.strictEqual(r.azione, 'conferma'); 
            assert.strictEqual(r.retryCount, 0); 
        });
        
        it('retry primo fallimento retryCount=0', async () => { 
            const r = await adminModule.supervisioneAttiva({ task: 't', esitoWorker: 1, harnessUsato: 'opencode', modelloUsato: 'm', retryCount: 0 }); 
            assert.strictEqual(r.azione, 'retry'); 
            assert.strictEqual(r.retryCount, 1); 
        });
        
        it('cambio harness retryCount=1', async () => { 
            const r = await adminModule.supervisioneAttiva({ task: 't', esitoWorker: 1, harnessUsato: 'opencode', modelloUsato: 'm', retryCount: 1 }); 
            assert.strictEqual(r.azione, 'cambio_harness'); 
            assert.ok(['aider', 'zen'].includes(r.harnessNuovo)); 
            assert.strictEqual(r.retryCount, 2); 
        });
        
        it('stop retryCount>=2', async () => { 
            const r = await adminModule.supervisioneAttiva({ task: 't', esitoWorker: 1, harnessUsato: 'opencode', modelloUsato: 'm', retryCount: 2 }); 
            assert.strictEqual(r.azione, 'stop'); 
            assert.strictEqual(r.retryCount, 2); 
        });
        
        it('timeout esitoWorker=null', async () => { 
            const r = await adminModule.supervisioneAttiva({ task: 't', esitoWorker: null, harnessUsato: 'opencode', modelloUsato: 'm', retryCount: 0 }); 
            assert.strictEqual(r.azione, 'retry'); 
        });
    });

    describe('decidiAmministratore - canale muse-code', () => {
        it('usa muse-code quando probeMuse=true', async () => {
            adminModule = loadAdmin(mockProbeMuse('/bin/muse', 'muse v1.2.3'));
            const r = await adminModule.decidiAmministratore({ task: 'test muse' });
            assert.ok(r.motivo?.includes('muse-code'), `got: ${r.motivo}`);
        });

        it('fail-closed: non muse-code quando probeMuse=false', async () => {
            adminModule = loadAdmin(mockProbeMuse(null));
            const r = await adminModule.decidiAmministratore({ task: 'test no muse' });
            assert.ok(!r.motivo?.includes('muse-code'));
            assert.ok(r.motivo?.includes('zen-nemotron') || r.motivo?.includes('fallback-db'));
        });
    });

    describe('registraSupervisione / initSupervisioniTable', () => {
        beforeEach(() => { adminModule = loadAdmin(); });
        it('crea tabella e registra', async () => { 
            await adminModule.initSupervisioniTable(); 
            const r = await adminModule.registraSupervisione({ task: 'x', esito: 'fallimento', azione: 'retry', motivo: 'm', harnessPrecedente: 'a', modelloPrecedente: 'b', harnessNuovo: 'c', modelloNuovo: 'd', retryCount: 1 }); 
            assert.ok(r.id); 
        });
    });

    describe('validateDecision', () => {
        beforeEach(() => { adminModule = loadAdmin(); });
        it('valida corretta', () => { 
            assert.strictEqual(adminModule.validateDecision({ modello_zen: 'a', harness: 'opencode', skills: [], repos: [], personalita: 'p', motivo: 'm' }, [{ modello: 'a' }], { harnesses: { opencode: {} } }), true); 
        });
        it('rifiuta modello', () => { 
            assert.strictEqual(adminModule.validateDecision({ modello_zen: 'x', harness: 'opencode', skills: [], repos: [], personalita: 'p', motivo: 'm' }, [{ modello: 'a' }], { harnesses: { opencode: {} } }), false); 
        });
        it('rifiuta harness', () => { 
            assert.strictEqual(adminModule.validateDecision({ modello_zen: 'a', harness: 'x', skills: [], repos: [], personalita: 'p', motivo: 'm' }, [{ modello: 'a' }], { harnesses: { opencode: {} } }), false); 
        });
    });

    describe('getHarnessRegistry', () => {
        beforeEach(() => { adminModule = loadAdmin(); });
        it('vuoto se file non esiste', () => { 
            const orig = fs.readFileSync; 
            fs.readFileSync = (p) => String(p).includes('registry.json') ? (() => { throw new Error('ENOENT'); })() : orig(p); 
            assert.deepStrictEqual(adminModule.getHarnessRegistry(), { harnesses: {}, skills: [] }); 
            fs.readFileSync = orig;
        });
    });
});

describe('Integrazione completa', { timeout: 5000 }, () => {
    afterEach(() => { unloadAdmin(); });
    it('probeMuse -> decidi -> supervisione success', async () => {
        adminModule = loadAdmin(mockProbeMuse('/bin/muse', 'muse v1.2.3'));
        const d = await adminModule.decidiAmministratore({ task: 'flow' });
        assert.ok(d.motivo?.includes('muse-code'));
        const s = await adminModule.supervisioneAttiva({ task: 'flow', esitoWorker: 0, harnessUsato: d.harness, modelloUsato: d.modello_zen, retryCount: 0 });
        assert.strictEqual(s.azione, 'conferma');
    });
});