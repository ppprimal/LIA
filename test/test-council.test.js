const { describe, it, before, after, mock } = require('node:test');
const assert = require('node:assert');
const path = require('path');

const COUNCIL_PATH = path.join(__dirname, '..', 'backend', 'amministratore', 'council.js');

let council;

describe('Council Zen - Test Ermetici (Mock) - Solo Funzioni Esportate', () => {
    before(async () => {
        council = await import(COUNCIL_PATH);
    });

    describe('deveCoinvolgereGiudice() - 4 casi gate (ESPORTATA)', () => {
        it('Caso 1: consenso alto (>=0.6) + stakes bassa + fuori campione 10% → NO giudice', () => {
            const result = council.deveCoinvolgereGiudice({ 
                consenso: 0.8, 
                stakes: 'bassa', 
                id: 'task-12345'
            });
            assert.strictEqual(result, false, 'Non deve coinvolgere giudice');
        });

        it('Caso 2: consenso < 0.6 → SÌ giudice', () => {
            const result = council.deveCoinvolgereGiudice({ 
                consenso: 0.4, 
                stakes: 'bassa', 
                id: 'task-any'
            });
            assert.strictEqual(result, true, 'Deve coinvolgere giudice per consenso basso');
        });

        it('Caso 3: stakes alta → SÌ giudice (anche con consenso alto)', () => {
            const result = council.deveCoinvolgereGiudice({ 
                consenso: 0.9, 
                stakes: 'alta', 
                id: 'task-any'
            });
            assert.strictEqual(result, true, 'Deve coinvolgere giudice per stakes alta');
        });

        it('Caso 4: campione 10% deterministico (hash id % 10 == 0) → SÌ giudice', () => {
            let found = false;
            for (let i = 0; i < 1000; i++) {
                const id = `task-${i}`;
                const result = council.deveCoinvolgereGiudice({ 
                    consenso: 0.9, 
                    stakes: 'bassa', 
                    id 
                });
                if (result === true) {
                    found = true;
                    break;
                }
            }
            assert.strictEqual(found, true, 'Deve trovare almeno un caso campione 10%');
        });

        it('consenso null/undefined → SÌ giudice (Tier 0 non decisivo)', () => {
            assert.strictEqual(council.deveCoinvolgereGiudice({ consenso: null, stakes: 'bassa' }), true);
            assert.strictEqual(council.deveCoinvolgereGiudice({ consenso: undefined, stakes: 'bassa' }), true);
        });
    });

    describe('LENTI_PER_TIPO - struttura lenti per tipo (ESPORTATA)', () => {
        it('contiene tre tipi: architettura, debugging, tradeoff', () => {
            assert.ok('architettura' in council.LENTI_PER_TIPO);
            assert.ok('debugging' in council.LENTI_PER_TIPO);
            assert.ok('tradeoff' in council.LENTI_PER_TIPO);
        });

        it('ogni tipo ha 4 lenti con nome e desc', () => {
            for (const [tipo, lenti] of Object.entries(council.LENTI_PER_TIPO)) {
                assert.strictEqual(lenti.length, 4, `${tipo} deve avere 4 lenti`);
                for (const lente of lenti) {
                    assert.ok(lente.nome, `Lente in ${tipo} deve avere nome`);
                    assert.ok(lente.desc, `Lente in ${tipo} deve avere desc`);
                    assert.ok(typeof lente.nome === 'string');
                    assert.ok(typeof lente.desc === 'string');
                }
            }
        });

        it('architettura include attacco-premessa (regola premessa)', () => {
            const nomi = council.LENTI_PER_TIPO.architettura.map(l => l.nome);
            assert.ok(nomi.includes('attacco-premessa'), 'Deve includere attacco-premessa');
        });

        it('debugging include ipotesi-causa-radice e bisect-minimo', () => {
            const nomi = council.LENTI_PER_TIPO.debugging.map(l => l.nome);
            assert.ok(nomi.includes('ipotesi-causa-radice'));
            assert.ok(nomi.includes('bisect-minimo'));
        });

        it('tradeoff include latency-vs-throughput e consistenza-vs-disponibilita', () => {
            const nomi = council.LENTI_PER_TIPO.tradeoff.map(l => l.nome);
            assert.ok(nomi.includes('latency-vs-throughput'));
            assert.ok(nomi.includes('consistenza-vs-disponibilita'));
        });
    });

    describe('MAX_DOSSIER_TOKENS costante (ESPORTATA)', () => {
        it('è 6000 (cap dossier)', () => {
            assert.strictEqual(council.MAX_DOSSIER_TOKENS, 6000);
        });
    });

    describe('Funzioni principali esportate esistono', () => {
        it('consiglioZen è una funzione', () => {
            assert.ok(typeof council.consiglioZen === 'function');
        });

        it('giudiceMuse è una funzione', () => {
            assert.ok(typeof council.giudiceMuse === 'function');
        });

        it('registraDecisioneCouncil è una funzione', () => {
            assert.ok(typeof council.registraDecisioneCouncil === 'function');
        });

        it('registraDecisioneGiudice è una funzione', () => {
            assert.ok(typeof council.registraDecisioneGiudice === 'function');
        });

        it('initSupervisioniTableExtended è una funzione', () => {
            assert.ok(typeof council.initSupervisioniTableExtended === 'function');
        });
    });
});

describe('Verifica Regole Anonimato e Indipendenza (via codice sorgente)', () => {
    it('council.js contiene anonimizzazione (Response A/B/C)', () => {
        const source = require('fs').readFileSync(COUNCIL_PATH, 'utf8');
        assert.ok(source.includes('anonymizeResponses'), 'Deve avere funzione anonimizzazione');
        assert.ok(source.includes('String.fromCharCode(65'), 'Deve usare A,B,C per label');
        assert.ok(source.includes('Response A') || source.includes('RESPONSE A'), 'Prompt stage2 deve usare Response A/B/C');
    });

    it('council.js NON include nomi modello in prompt stage2', () => {
        const source = require('fs').readFileSync(COUNCIL_PATH, 'utf8');
        const stage2Section = source.slice(source.indexOf('buildStage2Prompt'), source.indexOf('buildStage2Prompt') + 3000);
        assert.ok(!stage2Section.includes('modello'), 'Prompt stage2 non deve contenere "modello"');
        assert.ok(!stage2Section.includes('qwen'), 'Prompt stage2 non deve contenere "qwen"');
        assert.ok(!stage2Section.includes('deepseek'), 'Prompt stage2 non deve contenere "deepseek"');
    });

    it('council.js Stage 1 usa stessa domanda verbatim', () => {
        const source = require('fs').readFileSync(COUNCIL_PATH, 'utf8');
        assert.ok(source.includes('DOMANDA (verbatim, identica per tutti i seggi)'), 'Deve specificare domanda verbatim identica');
    });

    it('council.js troncamento dossier a 6000 token', () => {
        const source = require('fs').readFileSync(COUNCIL_PATH, 'utf8');
        assert.ok(source.includes('MAX_DOSSIER_TOKENS'), 'Deve usare costante MAX_DOSSIER_TOKENS');
        assert.ok(source.includes('truncateToTokenLimit'), 'Deve avere funzione troncamento');
        assert.ok(source.includes('6000'), 'Deve riferirsi a 6000 token');
        assert.ok(source.includes('3.5'), 'Deve usare ~3.5 char/token');
    });

    it('council.js include attacco-premessa in lenti architettura', () => {
        const source = require('fs').readFileSync(COUNCIL_PATH, 'utf8');
        assert.ok(source.includes('attacco-premessa'), 'Deve includere lente attacco-premessa');
        assert.ok(source.includes('Metti in discussione la premessa'), 'Descrizione deve menzionare premessa');
    });

    it('council.js gate giudice: consenso < 0.6, stakes alta, campione 10%', () => {
        const source = require('fs').readFileSync(COUNCIL_PATH, 'utf8');
        const gateSection = source.slice(source.indexOf('deveCoinvolgereGiudice'), source.indexOf('deveCoinvolgereGiudice') + 2000);
        assert.ok(gateSection.includes('consenso < 0.6'), 'Deve controllare consenso < 0.6');
        assert.ok(gateSection.includes('stakes === \'alta\''), 'Deve controllare stakes alta');
        assert.ok(gateSection.includes('% 10'), 'Deve implementare campione 10%');
        assert.ok(gateSection.includes('md5'), 'Deve usare hash MD5 per determinismo');
    });
});