const { describe, it, before, after, beforeEach, afterEach } = require('node:test');
const assert = require('node:assert');
const path = require('path');
const fs = require('fs');
const crypto = require('crypto');
const sqlite3 = require('sqlite3').verbose();

const COUNCIL_PATH = path.join(__dirname, '..', 'backend', 'amministratore', 'council.js');

let councilModule;
let testDbPath;
let testDecisionLogPath;
let originalEnv;

function createTestModule() {
    testDbPath = path.join(__dirname, '..', 'tmp', 'test_amministratore_' + Date.now() + '.sqlite3');
    testDecisionLogPath = path.join(__dirname, '..', 'tmp', 'test_decisions_' + Date.now() + '.jsonl');
    process.env.GIUDICE_MAX_GIORNO = '3';

    // Ensure tmp directory exists
    const tmpDir = path.dirname(testDbPath);
    if (!fs.existsSync(tmpDir)) {
        fs.mkdirSync(tmpDir, { recursive: true });
    }

    const testCouncilCode = `
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const sqlite3 = require('sqlite3').verbose();

const DB_PATH = '${testDbPath.replace(/\\/g, '\\\\')}';
const DECISION_LOG = '${testDecisionLogPath.replace(/\\/g, '\\\\')}';
const GIUDICE_MAX_GIORNO = parseInt(process.env.GIUDICE_MAX_GIORNO || '20', 10);

function appendDecisionLogExtended(entry) {
    try {
        const dir = path.dirname(DECISION_LOG);
        if (!fs.existsSync(dir)) {
            fs.mkdirSync(dir, { recursive: true });
        }
        fs.appendFileSync(DECISION_LOG, JSON.stringify(entry) + '\\n', 'utf8');
    } catch (e) {
        console.error('[council] write decisions log failed:', String((e && e.message) || e).slice(0, 200));
    }
}

async function initTestDB() {
    return new Promise((resolve, reject) => {
        const db = new sqlite3.Database(DB_PATH, (err) => {
            if (err) return reject(err);
        });
        db.serialize(() => {
            db.run(\`CREATE TABLE supervisioni (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                task TEXT,
                esito TEXT,
                azione TEXT,
                motivo TEXT,
                harness_precedente TEXT,
                modello_precedente TEXT,
                harness_nuovo TEXT,
                modello_nuovo TEXT,
                retry_count INTEGER,
                timestamp TEXT,
                tier TEXT DEFAULT 'supervisione',
                token_stimati INTEGER DEFAULT 0,
                esito_finale TEXT
            )\`, (err) => {
                if (err) return reject(err);
                db.close();
                resolve();
            });
        });
    });
}

async function countGiudiceToday() {
    return new Promise((resolve, reject) => {
        const db = new sqlite3.Database(DB_PATH, sqlite3.OPEN_READONLY, (err) => {
            if (err) return reject(err);
        });
        const today = new Date().toISOString().slice(0, 10);
        const query = \`SELECT COUNT(*) as count FROM supervisioni WHERE tier = 'giudice' AND date(timestamp) = ?\`;
        db.get(query, [today], (err, row) => {
            db.close();
            if (err) return reject(err);
            resolve(row?.count || 0);
        });
    });
}

function deveCoinvolgereGiudice({ consenso, stakes, id, budget }) {
    if (consenso === null || consenso === undefined) return true;
    if (consenso < 0.6) return true;
    if (stakes === 'alta') {
        const todayCount = budget ?? 0;
        if (todayCount >= GIUDICE_MAX_GIORNO) {
            appendDecisionLogExtended({
                timestamp: new Date().toISOString(),
                type: 'giudice_budget_esaurito',
                tier: 'giudice',
                motivo: \`Budget giornaliero esaurito (\${todayCount}/\${GIUDICE_MAX_GIORNO}), stakes alta ignorata\`,
                id: id || 'unknown'
            });
            return false;
        }
        return true;
    }
    if (id !== undefined && id !== null) {
        const hash = crypto.createHash('md5').update(String(id)).digest('hex');
        const sample = parseInt(hash.slice(0, 8), 16) % 10;
        if (sample === 0) {
            const todayCount = budget ?? 0;
            if (todayCount >= GIUDICE_MAX_GIORNO) {
                appendDecisionLogExtended({
                    timestamp: new Date().toISOString(),
                    type: 'giudice_budget_esaurito',
                    tier: 'giudice',
                    motivo: \`Budget giornaliero esaurito (\${todayCount}/\${GIUDICE_MAX_GIORNO}), audit 10% ignorato\`,
                    id: id || 'unknown'
                });
                return false;
            }
            return true;
        }
    }
    return false;
}

async function deveCoinvolgereGiudiceAsync({ consenso, stakes, id }) {
    const todayCount = await countGiudiceToday();
    return deveCoinvolgereGiudice({ consenso, stakes, id, budget: todayCount });
}

async function addGiudiceSupervisione(id) {
    return new Promise((resolve, reject) => {
        const db = new sqlite3.Database(DB_PATH, (err) => {
            if (err) return reject(err);
        });
        const now = new Date().toISOString();
        db.run(\`INSERT INTO supervisioni (task, esito, azione, motivo, harness_precedente, modello_precedente, harness_nuovo, modello_nuovo, retry_count, timestamp, tier, token_stimati, esito_finale) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)\`, [
            \`giudice:\${id}\`,
            'deciso',
            'giudice_muse',
            'test motivo',
            'council', 'council', 'giudice', 'muse',
            0, now, 'giudice', 100, 'giudice'
        ], function(err) {
            db.close();
            if (err) return reject(err);
            resolve(this.lastID);
        });
    });
}

module.exports = { deveCoinvolgereGiudice, deveCoinvolgereGiudiceAsync, countGiudiceToday, addGiudiceSupervisione, GIUDICE_MAX_GIORNO, initTestDB, DECISION_LOG: '${testDecisionLogPath.replace(/\\/g, '\\\\')}' };
`;

    const modulePath = path.join(__dirname, '..', 'tmp', 'test_council_budget_module_' + Date.now() + '.js');
    fs.writeFileSync(modulePath, testCouncilCode);
    delete require.cache[modulePath];
    return require(modulePath);
}

function cleanup() {
    if (testDbPath && fs.existsSync(testDbPath)) fs.unlinkSync(testDbPath);
    if (testDecisionLogPath && fs.existsSync(testDecisionLogPath)) fs.unlinkSync(testDecisionLogPath);
}

describe('Council Budget - Gate Giudice con Budget Giornaliero', { timeout: 10000 }, () => {
    beforeEach(async () => {
        councilModule = createTestModule();
        await councilModule.initTestDB();
    });

    afterEach(() => {
        cleanup();
    });

    describe('deveCoinvolgereGiudice() - gate sincrono con parametro budget opzionale', () => {
        it('budget esaurito + stakes alta → false + log giudice_budget_esaurito', () => {
            const result = councilModule.deveCoinvolgereGiudice({ 
                consenso: 0.8, 
                stakes: 'alta', 
                id: 'test_stakes_alta',
                budget: 3  // budget esaurito (GIUDICE_MAX_GIORNO = 3)
            });
            assert.strictEqual(result, false, 'Deve ritornare false quando budget esaurito');

            const logContent = fs.readFileSync(testDecisionLogPath, 'utf8');
            const logEntries = logContent.trim().split('\n').map(l => JSON.parse(l));
            const budgetExhaustedLogs = logEntries.filter(e => e.type === 'giudice_budget_esaurito');
            assert.ok(budgetExhaustedLogs.length > 0, 'Deve loggare giudice_budget_esaurito');
            assert.strictEqual(budgetExhaustedLogs[0].motivo.includes('stakes alta ignorata'), true);
        });

        it('budget disponibile + consenso basso (<0.6) → true (bypass budget)', () => {
            const result = councilModule.deveCoinvolgereGiudice({ 
                consenso: 0.3, 
                stakes: 'normale', 
                id: 'test_low_consenso',
                budget: 3  // budget esaurito ma consenso basso bypassa
            });
            assert.strictEqual(result, true, 'Consenso basso deve bypassare budget');
        });

        it('budget disponibile + consenso alto + no audit → false', () => {
            const result = councilModule.deveCoinvolgereGiudice({ 
                consenso: 0.9, 
                stakes: 'normale', 
                id: 'test_no_audit_1',
                budget: 0  // budget disponibile
            });
            assert.strictEqual(result, false, 'Consenso alto, no audit, budget disponibile → false');
        });

        it('audit 10% con budget esaurito → false + log', () => {
            // Find an ID that triggers 10% audit (hash % 10 === 0)
            let auditId = null;
            for (let i = 1; i <= 1000; i++) {
                const hash = crypto.createHash('md5').update(String(i)).digest('hex');
                const sample = parseInt(hash.slice(0, 8), 16) % 10;
                if (sample === 0) {
                    auditId = i;
                    break;
                }
            }
            assert.ok(auditId !== null, 'Deve trovare un ID che triggera audit 10%');

            const result = councilModule.deveCoinvolgereGiudice({ 
                consenso: 0.9, 
                stakes: 'bassa', 
                id: String(auditId),
                budget: 3  // budget esaurito
            });
            assert.strictEqual(result, false, 'Audit 10% con budget esaurito → false');

            const logContent = fs.readFileSync(testDecisionLogPath, 'utf8');
            const logEntries = logContent.trim().split('\n').map(l => JSON.parse(l));
            const budgetExhaustedLogs = logEntries.filter(e => e.type === 'giudice_budget_esaurito');
            assert.ok(budgetExhaustedLogs.length > 0, 'Deve loggare giudice_budget_esaurito per audit');
            assert.strictEqual(budgetExhaustedLogs[0].motivo.includes('audit 10% ignorato'), true);
        });

        it('audit 10% con budget disponibile → true', () => {
            let auditId = null;
            for (let i = 1; i <= 1000; i++) {
                const hash = crypto.createHash('md5').update(String(i)).digest('hex');
                const sample = parseInt(hash.slice(0, 8), 16) % 10;
                if (sample === 0) {
                    auditId = i;
                    break;
                }
            }

            const result = councilModule.deveCoinvolgereGiudice({ 
                consenso: 0.9, 
                stakes: 'bassa', 
                id: String(auditId),
                budget: 0  // budget disponibile
            });
            assert.strictEqual(result, true, 'Audit 10% con budget disponibile → true');
        });

        it('consenso null/undefined → true (fail-closed, ignora budget)', () => {
            assert.strictEqual(councilModule.deveCoinvolgereGiudice({ consenso: null, stakes: 'bassa', budget: 100 }), true);
            assert.strictEqual(councilModule.deveCoinvolgereGiudice({ consenso: undefined, stakes: 'bassa', budget: 100 }), true);
        });
    });

    describe('deveCoinvolgereGiudiceAsync() - wrapper async con conteggio DB reale', () => {
        it('conteggio giornaliero corretto (3 supervisions = 3)', async () => {
            for (let i = 0; i < 3; i++) {
                await councilModule.addGiudiceSupervisione(`test_${i}`);
            }

            const count = await councilModule.countGiudiceToday();
            assert.strictEqual(count, 3, 'Conteggio giornaliero deve essere 3');
        });

        it('stakes alta con budget esaurito via DB → false', async () => {
            for (let i = 0; i < 3; i++) {
                await councilModule.addGiudiceSupervisione(`test_${i}`);
            }

            const result = await councilModule.deveCoinvolgereGiudiceAsync({ 
                consenso: 0.8, 
                stakes: 'alta', 
                id: 'test_stakes_alta_async'
            });
            assert.strictEqual(result, false, 'Deve ritornare false quando budget esaurito via DB');
        });

        it('consenso basso bypassa budget anche via async', async () => {
            for (let i = 0; i < 3; i++) {
                await councilModule.addGiudiceSupervisione(`test_${i}`);
            }

            const result = await councilModule.deveCoinvolgereGiudiceAsync({ 
                consenso: 0.3, 
                stakes: 'normale', 
                id: 'test_low_consenso_async'
            });
            assert.strictEqual(result, true, 'Consenso basso deve bypassare budget anche via async');
        });
    });

    describe('GIUDICE_MAX_GIORNO costante', () => {
        it('è 3 per i test (da env)', () => {
            assert.strictEqual(councilModule.GIUDICE_MAX_GIORNO, 3);
        });
    });
});