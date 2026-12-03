const { describe, it, before, after, beforeEach, afterEach } = require('node:test');
const assert = require('node:assert');
const path = require('path');
const fs = require('fs');
const cp = require('child_process');
const crypto = require('crypto');

const COUNCIL_PATH = path.join(__dirname, '..', 'backend', 'amministratore', 'council.js');
const ADMIN_PATH = path.join(__dirname, '..', 'backend', 'amministratore', 'amministratore.js');

let councilModule;
let adminModule;
let originalEnv;
let originalSpawn;
let originalReadFileSync;
let originalExistsSync;
let originalMkdirSync;
let originalWriteFileSync;
let originalAppendFileSync;
let originalFetch;

function createMockChild(exitCode = 0, stdout = '', stderr = '') {
    return {
        stdout: { on: (ev, cb) => { if (ev === 'data') process.nextTick(() => cb(Buffer.from(stdout))); } },
        stderr: { on: (ev, cb) => { if (ev === 'data') process.nextTick(() => cb(Buffer.from(stderr))); } },
        on: (ev, cb) => { if (ev === 'close') process.nextTick(() => cb(exitCode)); if (ev === 'error') process.nextTick(() => cb(null)); },
        kill: () => {}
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
        if (sp.includes('.aider.conf.yml')) return 'openai-api-base: https://api.nvidia.com/v1\nopenai-api-key: test-key\nmodel: openai/nemotron-3-ultra';
        if (sp.endsWith('.md') && sp.includes('personalita')) {
            return `# Personalità Worker: opencode/test-model\n\nForza: test\nDebolezza: test\nTask ideali: test\nNote: test\n---\nTask corrente: test\nGenerato: 2026-01-01T00:00:00.000Z`;
        }
        return originalReadFileSync(p, enc);
    };
    originalExistsSync = fs.existsSync;
    fs.existsSync = (p) => !String(p).includes('personalita') && originalExistsSync(p);
    originalMkdirSync = fs.mkdirSync; fs.mkdirSync = originalMkdirSync;
    originalWriteFileSync = fs.writeFileSync; fs.writeFileSync = (p, c, e) => undefined;
    originalAppendFileSync = fs.appendFileSync; fs.appendFileSync = originalAppendFileSync;
    
    originalFetch = global.fetch;
    global.fetch = async () => ({ 
        ok: true, 
        json: async () => ({ 
            choices: [{ 
                message: { 
                    content: JSON.stringify({ 
                        modello_zen: 'opencode/test-model', 
                        harness: 'opencode', 
                        skills: [], 
                        repos: [], 
                        personalita: 'test', 
                        motivo: 'test [canale: endpoint]' 
                    }) 
                } 
            }] 
        }) 
    });
}

function uninstallMocks() {
    process.env = originalEnv;
    cp.spawn = originalSpawn;
    fs.readFileSync = originalReadFileSync;
    fs.existsSync = originalExistsSync;
    fs.mkdirSync = originalMkdirSync;
    fs.writeFileSync = originalWriteFileSync;
    fs.appendFileSync = originalAppendFileSync;
    global.fetch = originalFetch;
}

function loadModules(spawnImpl) {
    installMocks(spawnImpl);
    delete require.cache[COUNCIL_PATH];
    delete require.cache[ADMIN_PATH];
    councilModule = require(COUNCIL_PATH);
    adminModule = require(ADMIN_PATH);
    return { councilModule, adminModule };
}

function unloadModules() {
    uninstallMocks();
    delete require.cache[COUNCIL_PATH];
    delete require.cache[ADMIN_PATH];
}

describe('Council Zen - consiglioZen()', { timeout: 15000 }, () => {
    afterEach(() => { unloadModules(); });

    describe('Stage 1: chiamate parallele con anonimizzazione', () => {
        it('chiama 3-4 modelli in parallelo: domanda verbatim identica, lenti diverse per seggio', async () => {
            let callCount = 0;
            const calls = [];
            
            const { councilModule } = loadModules((cmd, args) => {
                if (cmd === 'opencode' && args[0] === 'run') {
                    callCount++;
                    const prompt = args[1];
                    calls.push(prompt);
                    return createMockChild(0, JSON.stringify({ type: 'text', part: { text: `Risposta da seggio ${callCount}` } }), '');
                }
                if (cmd === 'command' && args[1] === 'muse') {
                    return createMockChild(1, '', 'not found');
                }
                return createMockChild();
            });

            const result = await councilModule.consiglioZen({ 
                domanda: 'Test domanda architettura', 
                contesto: 'Contesto test',
                tipoDomanda: 'architettura'
            });

            assert.ok(callCount >= 3, `Expected >=3 parallel calls, got ${callCount}`);
            assert.ok(callCount <= 5, `Expected <=5 parallel calls (stage1 + ranking), got ${callCount}`);
            
            const questionMarker = 'DOMANDA (verbatim, identica per tutti i seggi):';
            const stage1Calls = calls.filter(c => c.includes(questionMarker));
            assert.ok(stage1Calls.length >= 3, `Expected >=3 stage1 calls with question marker, got ${stage1Calls.length}`);
            
            for (let i = 0; i < stage1Calls.length; i++) {
                const questionPart = stage1Calls[i].split(questionMarker)[1].trim().split('\n')[0];
                assert.strictEqual(questionPart, 'Test domanda architettura', `Stage1 call ${i} question differs`);
            }
            
            const lenti = new Set();
            for (const call of stage1Calls) {
                const match = call.match(/La tua lente: \*\*([^*]+)\*\*/);
                if (match) lenti.add(match[1]);
            }
            assert.ok(lenti.size >= 2, `Expected at least 2 different lenses, got: ${Array.from(lenti).join(', ')}`);
            
            assert.ok(result.posizioni.length >= 3);
            assert.ok(result.ranking.length >= 3);
            assert.ok(typeof result.consenso === 'number');
            assert.ok(result.dossier.includes('DOSSIER COUNCIL ZEN'));
        });

        it('anonimizza risposte: nel dossier e stage 2 NON compaiono nomi modello', async () => {
            let stage2Prompt = '';
            let callCount = 0;
            
            const { councilModule } = loadModules((cmd, args) => {
                if (cmd === 'opencode' && args[0] === 'run') {
                    callCount++;
                    if (callCount <= 3) {
                        return createMockChild(0, JSON.stringify({ type: 'text', part: { text: `Risposta ${callCount}` } }), '');
                    } else {
                        stage2Prompt = args[1];
                        return createMockChild(0, JSON.stringify({ type: 'text', part: { text: JSON.stringify({ ranking: ['A', 'B', 'C'], giustificazioni: { A: 'best', B: 'mid', C: 'worst' } }) } }), '');
                    }
                }
                if (cmd === 'command' && args[1] === 'muse') {
                    return createMockChild(1, '', 'not found');
                }
                return createMockChild();
            });

            await councilModule.consiglioZen({ 
                domanda: 'Test anonimizzazione', 
                tipoDomanda: 'architettura'
            });

            assert.ok(stage2Prompt, 'Stage 2 prompt should be captured');
            assert.ok(!stage2Prompt.includes('opencode/'), 'Stage 2 prompt contains model names');
            assert.ok(!stage2Prompt.includes('nemotron'), 'Stage 2 prompt contains model names');
            assert.ok(stage2Prompt.includes('RESPONSE A:'), 'Stage 2 should use RESPONSE A: label');
            assert.ok(stage2Prompt.includes('RESPONSE B:'), 'Stage 2 should use RESPONSE B: label');
            assert.ok(stage2Prompt.includes('RESPONSE C:'), 'Stage 2 should use RESPONSE C: label');
        });

        it('calcola consenso dal ranking (0-1)', async () => {
            let callCount = 0;
            
            const { councilModule } = loadModules((cmd, args) => {
                if (cmd === 'opencode' && args[0] === 'run') {
                    callCount++;
                    if (callCount <= 4) {
                        return createMockChild(0, JSON.stringify({ type: 'text', part: { text: `Risposta ${callCount}` } }), '');
                    } else {
                        return createMockChild(0, JSON.stringify({ type: 'text', part: { text: JSON.stringify({ ranking: ['A', 'B', 'C'], giustificazioni: { A: 'best', B: 'mid', C: 'worst' } }) } }), '');
                    }
                }
                if (cmd === 'command' && args[1] === 'muse') {
                    return createMockChild(1, '', 'not found');
                }
                return createMockChild();
            });

            const result = await councilModule.consiglioZen({ 
                domanda: 'Test consenso', 
                tipoDomanda: 'architettura'
            });

            assert.ok(result.consenso >= 0 && result.consenso <= 1, `Consenso ${result.consenso} not in [0,1]`);
        });
    });

    describe('Fallback NVIDIA e fail-closed', () => {
        it('usa fallback NVIDIA quando tutti Zen in rate limit', async () => {
            let nvidiaCalled = false;
            const originalFetch = global.fetch;
            
            const { councilModule } = loadModules((cmd, args) => {
                if (cmd === 'opencode' && args[0] === 'run') {
                    return createMockChild(1, '', 'rate limit exceeded');
                }
                if (cmd === 'command' && args[1] === 'muse') {
                    return createMockChild(1, '', 'not found');
                }
                return createMockChild();
            });

            global.fetch = async (url, opts) => {
                nvidiaCalled = true;
                return { 
                    ok: true, 
                    json: async () => ({ 
                        choices: [{ 
                            message: { content: 'Fallback NVIDIA response' } 
                        }] 
                    }) 
                };
            };

            const result = await councilModule.consiglioZen({ 
                domanda: 'Test fallback', 
                tipoDomanda: 'architettura'
            });

            assert.ok(nvidiaCalled, 'NVIDIA fallback not called');
            assert.ok(result.dossier.includes('FALLBACK NVIDIA'));
            assert.ok(result.errore?.includes('fallback NVIDIA'), `Error should mention fallback NVIDIA, got: ${result.errore}`);
            
            global.fetch = originalFetch;
        });

        it('fail-closed quando Zen e NVIDIA entrambi giù', async () => {
            const originalFetch = global.fetch;
            
            const { councilModule } = loadModules((cmd, args) => {
                if (cmd === 'opencode' && args[0] === 'run') {
                    return createMockChild(1, '', 'rate limit exceeded');
                }
                if (cmd === 'command' && args[1] === 'muse') {
                    return createMockChild(1, '', 'not found');
                }
                return createMockChild();
            });

            global.fetch = async () => { throw new Error('NVIDIA down'); };

            const result = await councilModule.consiglioZen({ 
                domanda: 'Test fail-closed', 
                tipoDomanda: 'architettura'
            });

            assert.strictEqual(result.consenso, null);
            assert.ok(result.errore?.includes('fallback NVIDIA non disponibile') || result.errore?.includes('Nessun modello Zen'));
            
            global.fetch = originalFetch;
        });
    });

    describe('Dossier limite token ~6000', () => {
        it('tronca dossier se supera limite', async () => {
            const { councilModule } = loadModules((cmd, args) => {
                if (cmd === 'opencode' && args[0] === 'run') {
                    return createMockChild(0, JSON.stringify({ type: 'text', part: { text: 'x'.repeat(20000) } }), '');
                }
                if (cmd === 'command' && args[1] === 'muse') {
                    return createMockChild(1, '', 'not found');
                }
                return createMockChild();
            });

            const result = await councilModule.consiglioZen({ 
                domanda: 'Test truncate', 
                tipoDomanda: 'architettura'
            });

            const approxTokens = result.dossier.length / 3.5;
            assert.ok(approxTokens <= 6500, `Dossier ~${Math.round(approxTokens)} tokens exceeds ~6000 limit`);
            assert.ok(result.dossier.includes('[TRONCATO'), 'Dossier should be truncated');
        });
    });
});

describe('Giudice Muse - giudiceMuse()', { timeout: 15000 }, () => {
    afterEach(() => { unloadModules(); });

    it('chiama muse CLI headless con dossier anonimo', async () => {
        let musePrompt = '';
        let probeStage = 0;
        
        const { councilModule } = loadModules((cmd, args) => {
            if (cmd === '/bin/sh' && args[0] === '-c' && args[1] === 'command -v muse') {
                probeStage = 1;
                return createMockChild(0, '/fake/muse\n', '');
            }
            if (cmd === '/fake/muse' && args[0] === '--version') {
                probeStage = 2;
                return createMockChild(0, 'muse v1.0\n', '');
            }
            if (cmd === '/fake/muse' && args[0] === 'chat') {
                musePrompt = args[1];
                return createMockChild(0, JSON.stringify({ type: 'text', part: { text: JSON.stringify({ decisione: 'Approva', motivo: 'Consenso alto', ribalta_council: false }) } }), '');
            }
            return createMockChild();
        });

        const dossier = 'DOSSIER COUNCIL ZEN\nDOMANDA: Test\nCONSENSO: 80%';
        const result = await councilModule.giudiceMuse({ dossier });

        assert.ok(probeStage >= 2, 'probeMuse should complete version check');
        assert.ok(musePrompt.includes('DOSSIER'), 'Muse should receive the dossier');
        assert.ok(!musePrompt.includes('opencode/'), 'Muse should not receive model names');
        assert.strictEqual(result.decisione, 'Approva');
        assert.strictEqual(result.ribalta_council, false);
    });

    it('ritorna errore se muse non disponibile', async () => {
        const { councilModule } = loadModules((cmd, args) => {
            if (cmd === 'command' && args[1] === 'muse') {
                return createMockChild(1, '', 'not found');
            }
            return createMockChild();
        });

        const result = await councilModule.giudiceMuse({ dossier: 'test' });
        
        assert.strictEqual(result.decisione, null);
        assert.ok(result.errore);
    });

    it('tronca dossier se troppo lungo', async () => {
        let musePrompt = '';
        
        const { councilModule } = loadModules((cmd, args) => {
            if (cmd === 'command' && args[1] === 'muse') {
                return createMockChild(0, '/fake/muse\n', '');
            }
            if (cmd === '/fake/muse' && args[0] === '--version') {
                return createMockChild(0, 'muse v1.0\n', '');
            }
            if (cmd === '/fake/muse' && args[0] === 'chat') {
                musePrompt = args[1];
                return createMockChild(0, JSON.stringify({ type: 'text', part: { text: JSON.stringify({ decisione: 'OK', motivo: 'Test', ribalta_council: false }) } }), '');
            }
            return createMockChild();
        });

        const longDossier = 'x'.repeat(50000);
        await councilModule.giudiceMuse({ dossier: longDossier });
        
        assert.ok(musePrompt.length < longDossier.length, 'Dossier should be truncated for muse');
    });
});

describe('Gate Giudice - deveCoinvolgereGiudice()', { timeout: 5000 }, () => {
    afterEach(() => { unloadModules(); });

    it('consenso alto (>=0.6) + stakes bassa + fuori campione 10% = NO giudice', async () => {
        const { councilModule } = loadModules(() => createMockChild());
        
        let noGiudiceCount = 0;
        for (let i = 1; i <= 100; i++) {
            const hash = crypto.createHash('md5').update(String(i)).digest('hex');
            const sample = parseInt(hash.slice(0, 8), 16) % 10;
            if (sample !== 0) {
                const result = councilModule.deveCoinvolgereGiudice({ consenso: 0.8, stakes: 'bassa', id: i });
                if (!result) noGiudiceCount++;
            }
        }
        assert.ok(noGiudiceCount >= 80, `Expected ~90 NO giudice, got ${noGiudiceCount}`);
    });

    it('consenso < 0.6 = SÌ giudice', async () => {
        const { councilModule } = loadModules(() => createMockChild());
        
        const result = councilModule.deveCoinvolgereGiudice({ consenso: 0.4, stakes: 'bassa', id: 1 });
        assert.strictEqual(result, true, 'Should call giudice when consensus < 0.6');
    });

    it('stakes = alta = SÌ giudice', async () => {
        const { councilModule } = loadModules(() => createMockChild());
        
        const result = councilModule.deveCoinvolgereGiudice({ consenso: 0.9, stakes: 'alta', id: 1 });
        assert.strictEqual(result, true, 'Should call giudice when stakes = alta');
    });

    it('campione 10% deterministico (hash id % 10 == 0) = SÌ giudice', async () => {
        const { councilModule } = loadModules(() => createMockChild());
        
        let sampleCount = 0;
        const sampleIds = [];
        for (let i = 1; i <= 100; i++) {
            if (councilModule.deveCoinvolgereGiudice({ consenso: 0.9, stakes: 'bassa', id: i })) {
                sampleCount++;
                sampleIds.push(i);
            }
        }
        assert.ok(sampleCount >= 8 && sampleCount <= 12, `Deterministic 10% sample: got ${sampleCount}%, expected ~10%`);
        
        for (const id of sampleIds) {
            const hash = crypto.createHash('md5').update(String(id)).digest('hex');
            const sample = parseInt(hash.slice(0, 8), 16) % 10;
            assert.strictEqual(sample, 0, `ID ${id} should have hash%10==0`);
        }
    });

    it('consenso null/undefined = SÌ giudice (fail-closed)', async () => {
        const { councilModule } = loadModules(() => createMockChild());
        
        assert.strictEqual(councilModule.deveCoinvolgereGiudice({ consenso: null, stakes: 'bassa', id: 1 }), true);
        assert.strictEqual(councilModule.deveCoinvolgereGiudice({ consenso: undefined, stakes: 'bassa', id: 1 }), true);
    });
});

describe('Estensione supervisioni + logging', { timeout: 10000 }, () => {
    afterEach(() => { unloadModules(); });

    it('registraDecisioneCouncil scrive su DB e decisions.jsonl', async () => {
        const { councilModule } = loadModules(() => createMockChild());
        
        await councilModule.registraDecisioneCouncil({
            domanda: 'Test council logging',
            tipoDomanda: 'architettura',
            posizioni: [{ seggio: 'A' }, { seggio: 'B' }],
            ranking: ['A', 'B'],
            consenso: 0.75,
            dossier: 'DOSSIER TEST',
            tier0Facts: 'facts',
            id: 'test-123'
        });
        
        const logContent = fs.readFileSync('/Volumes/OMEGA_rw/LIA_LOGS/decisions.jsonl', 'utf8');
        const lines = logContent.trim().split('\n');
        const entry = lines.map(l => JSON.parse(l)).find(e => e.id === 'test-123');
        
        assert.ok(entry, 'Entry with id test-123 should exist');
        assert.strictEqual(entry.type, 'council');
        assert.strictEqual(entry.tier, 'council');
        assert.strictEqual(entry.consenso, 0.75);
        assert.ok(typeof entry.token_stimati === 'number');
        assert.strictEqual(entry.esito_finale, 'council');
    });

    it('registraDecisioneGiudice scrive su DB e decisions.jsonl', async () => {
        const { councilModule } = loadModules(() => createMockChild());
        
        await councilModule.registraDecisioneGiudice({
            dossier: 'DOSSIER TEST',
            decisione: 'Approva con riserve',
            motivo: 'Consenso borderline',
            ribaltaCouncil: false,
            id: 'test-456'
        });
        
        const logContent = fs.readFileSync('/Volumes/OMEGA_rw/LIA_LOGS/decisions.jsonl', 'utf8');
        const lines = logContent.trim().split('\n');
        const entry = lines.map(l => JSON.parse(l)).find(e => e.id === 'test-456');
        
        assert.ok(entry, 'Entry with id test-456 should exist');
        assert.strictEqual(entry.type, 'giudice');
        assert.strictEqual(entry.tier, 'giudice');
        assert.strictEqual(entry.ribalta_council, false);
        assert.ok(typeof entry.token_stimati === 'number');
        assert.strictEqual(entry.esito_finale, 'giudice');
    });
});

describe('Lenti per tipo domanda', { timeout: 5000 }, () => {
    afterEach(() => { unloadModules(); });

    it('architettura ha 4 lenti corrette', async () => {
        const { councilModule } = loadModules(() => createMockChild());
        const lenti = councilModule.LENTI_PER_TIPO.architettura;
        assert.strictEqual(lenti.length, 4);
        assert.ok(lenti.some(l => l.nome === 'first-principles'));
        assert.ok(lenti.some(l => l.nome === 'rischio-operativo'));
        assert.ok(lenti.some(l => l.nome === 'semplicita'));
        assert.ok(lenti.some(l => l.nome === 'attacco-premessa'));
    });

    it('debugging ha 4 lenti corrette', async () => {
        const { councilModule } = loadModules(() => createMockChild());
        const lenti = councilModule.LENTI_PER_TIPO.debugging;
        assert.strictEqual(lenti.length, 4);
        assert.ok(lenti.some(l => l.nome === 'ipotesi-causa-radice'));
        assert.ok(lenti.some(l => l.nome === 'bisect-minimo'));
        assert.ok(lenti.some(l => l.nome === 'strumentazione'));
        assert.ok(lenti.some(l => l.nome === 'regressione-silenziosa'));
    });

    it('tradeoff ha 4 lenti corrette', async () => {
        const { councilModule } = loadModules(() => createMockChild());
        const lenti = councilModule.LENTI_PER_TIPO.tradeoff;
        assert.strictEqual(lenti.length, 4);
        assert.ok(lenti.some(l => l.nome === 'latency-vs-throughput'));
        assert.ok(lenti.some(l => l.nome === 'consistenza-vs-disponibilita'));
        assert.ok(lenti.some(l => l.nome === 'costo-vs-prestazioni'));
        assert.ok(lenti.some(l => l.nome === 'manutenibilita-vs-velocita'));
    });
});