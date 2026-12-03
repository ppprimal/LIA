const fs = require('fs');
const path = require('path');
const sqlite3 = require('sqlite3').verbose();

const DB_PATH = '/Volumes/OMEGA_rw/LIA_NOTTE_2026-11-18/VAULT/amministratore.sqlite3';
const DECISION_LOG = '/Volumes/OMEGA_rw/LIA_LOGS/decisions.jsonl';
const DEFAULT_WINDOW = 32768;
const COMPACT_THRESHOLD = 0.7;
const DEFAULT_KEEP_LAST = 6;

const MODEL_WINDOWS_CACHE = new Map();

let _callCompactorModel = null;
let _getCheapestActiveModel = null;

function setCallCompactorModel(fn) { _callCompactorModel = fn; }
function setGetCheapestActiveModel(fn) { _getCheapestActiveModel = fn; }

function callCompactorModelInternal(modelName, prompt) {
    if (_callCompactorModel) return _callCompactorModel(modelName, prompt);
    const { spawn } = require('child_process');
    return new Promise((resolve) => {
        const args = ['run', prompt, '--model', modelName, '--format', 'json', '--auto', '--pure'];
        const child = spawn('opencode', args, {
            env: { ...process.env, NO_COLOR: '1' },
            stdio: ['ignore', 'pipe', 'pipe']
        });

        let stdoutBuf = '';
        let stderrBuf = '';
        let settled = false;
        const timeout = setTimeout(() => {
            if (!settled) {
                settled = true;
                try { child.kill('SIGKILL'); } catch {}
                resolve(null);
            }
        }, 60000);

        child.stdout.on('data', (d) => { stdoutBuf += d.toString(); });
        child.stderr.on('data', (d) => { stderrBuf += d.toString(); });

        child.on('close', (code) => {
            if (settled) return;
            settled = true;
            clearTimeout(timeout);

            const output = (stdoutBuf + '\n' + stderrBuf).trim();
            if (!output) {
                resolve(null);
                return;
            }

            const lines = output.split('\n');
            for (const line of lines) {
                const trimmed = line.trim();
                if (!trimmed) continue;
                try {
                    const parsed = JSON.parse(trimmed);
                    if (parsed && typeof parsed === 'object') {
                        if (parsed.type === 'text' && parsed.part && parsed.part.text) {
                            resolve(parsed.part.text.trim());
                            return;
                        }
                    }
                } catch {}
            }

            const match = output.match(/\{[\s\S]*\}/);
            if (match) {
                try {
                    const parsed = JSON.parse(match[0]);
                    if (parsed && parsed.type === 'text' && parsed.part && parsed.part.text) {
                        resolve(parsed.part.text.trim());
                        return;
                    }
                } catch {}
            }

            resolve(output);
        });

        child.on('error', () => {
            if (!settled) {
                settled = true;
                clearTimeout(timeout);
                resolve(null);
            }
        });
    });
}

async function getCheapestActiveModelInternal() {
    if (_getCheapestActiveModel) return _getCheapestActiveModel();
    return new Promise((resolve, reject) => {
        const db = new sqlite3.Database(DB_PATH, sqlite3.OPEN_READONLY, (err) => {
            if (err) return reject(err);
        });

        const query = `
            SELECT m.nome, m.provider, m.latenza_ms_media, m.successi, m.fallimenti,
                   p.punti_forza, p.punti_deboli, p.task_ideali, p.note
            FROM modelli_zen m
            LEFT JOIN personalita p ON m.nome = p.modello
            WHERE m.attivo = 1 AND m.rate_limited = 0
            ORDER BY m.latenza_ms_media ASC, m.successi DESC
            LIMIT 1
        `;

        db.get(query, [], (err, row) => {
            db.close();
            if (err) return reject(err);
            if (row) {
                resolve({
                    modello: row.nome,
                    provider: row.provider,
                    latenza_ms_media: row.latenza_ms_media,
                    successi: row.successi,
                    fallimenti: row.fallimenti,
                    personalita: {
                        punti_forza: row.punti_forza,
                        punti_deboli: row.punti_deboli,
                        task_ideali: row.task_ideali,
                        note: row.note
                    }
                });
            } else {
                resolve(null);
            }
        });
    });
}

function stimaToken(testo) {
    if (!testo || typeof testo !== 'string') return 0;
    return Math.ceil(testo.length / 4);
}

async function getModelWindowFromDB(modelName) {
    return new Promise((resolve, reject) => {
        const db = new sqlite3.Database(DB_PATH, sqlite3.OPEN_READONLY, (err) => {
            if (err) return reject(err);
        });

        const query = `SELECT finestra_contesto FROM modelli_zen WHERE nome = ? AND attivo = 1`;
        db.get(query, [modelName], (err, row) => {
            db.close();
            if (err) return reject(err);
            if (row && row.finestra_contesto && typeof row.finestra_contesto === 'number' && row.finestra_contesto > 0) {
                resolve(row.finestra_contesto);
            } else {
                resolve(null);
            }
        });
    });
}

async function getModelWindow(modelName) {
    if (!modelName) return DEFAULT_WINDOW;

    if (MODEL_WINDOWS_CACHE.has(modelName)) {
        return MODEL_WINDOWS_CACHE.get(modelName);
    }

    try {
        const window = await getModelWindowFromDB(modelName);
        const result = window || DEFAULT_WINDOW;
        MODEL_WINDOWS_CACHE.set(modelName, result);
        return result;
    } catch {
        MODEL_WINDOWS_CACHE.set(modelName, DEFAULT_WINDOW);
        return DEFAULT_WINDOW;
    }
}

function deveCompattare({ tokenStimati, finestraModello, soglia = COMPACT_THRESHOLD }) {
    if (typeof tokenStimati !== 'number' || tokenStimati < 0) return false;
    if (typeof finestraModello !== 'number' || finestraModello <= 0) return false;
    if (typeof soglia !== 'number' || soglia <= 0 || soglia > 1) return false;

    return tokenStimati >= finestraModello * soglia;
}

async function getCheapestActiveModel() {
    return new Promise((resolve, reject) => {
        const db = new sqlite3.Database(DB_PATH, sqlite3.OPEN_READONLY, (err) => {
            if (err) return reject(err);
        });

        const query = `
            SELECT m.nome, m.provider, m.latenza_ms_media, m.successi, m.fallimenti,
                   p.punti_forza, p.punti_deboli, p.task_ideali, p.note
            FROM modelli_zen m
            LEFT JOIN personalita p ON m.nome = p.modello
            WHERE m.attivo = 1 AND m.rate_limited = 0
            ORDER BY m.latenza_ms_media ASC, m.successi DESC
            LIMIT 1
        `;

        db.get(query, [], (err, row) => {
            db.close();
            if (err) return reject(err);
            if (row) {
                resolve({
                    modello: row.nome,
                    provider: row.provider,
                    latenza_ms_media: row.latenza_ms_media,
                    successi: row.successi,
                    fallimenti: row.fallimenti,
                    personalita: {
                        punti_forza: row.punti_forza,
                        punti_deboli: row.punti_deboli,
                        task_ideali: row.task_ideali,
                        note: row.note
                    }
                });
            } else {
                resolve(null);
            }
        });
    });
}

async function callCompactorModel(modelName, prompt) {
    const { spawn } = require('child_process');
    return new Promise((resolve) => {
        const args = ['run', prompt, '--model', modelName, '--format', 'json', '--auto', '--pure'];
        const child = spawn('opencode', args, {
            env: { ...process.env, NO_COLOR: '1' },
            stdio: ['ignore', 'pipe', 'pipe']
        });

        let stdoutBuf = '';
        let stderrBuf = '';
        let settled = false;
        const timeout = setTimeout(() => {
            if (!settled) {
                settled = true;
                try { child.kill('SIGKILL'); } catch {}
                resolve(null);
            }
        }, 60000);

        child.stdout.on('data', (d) => { stdoutBuf += d.toString(); });
        child.stderr.on('data', (d) => { stderrBuf += d.toString(); });

        child.on('close', (code) => {
            if (settled) return;
            settled = true;
            clearTimeout(timeout);

            const output = (stdoutBuf + '\n' + stderrBuf).trim();
            if (!output) {
                resolve(null);
                return;
            }

            const lines = output.split('\n');
            for (const line of lines) {
                const trimmed = line.trim();
                if (!trimmed) continue;
                try {
                    const parsed = JSON.parse(trimmed);
                    if (parsed && typeof parsed === 'object') {
                        if (parsed.type === 'text' && parsed.part && parsed.part.text) {
                            resolve(parsed.part.text.trim());
                            return;
                        }
                    }
                } catch {}
            }

            const match = output.match(/\{[\s\S]*\}/);
            if (match) {
                try {
                    const parsed = JSON.parse(match[0]);
                    if (parsed && parsed.type === 'text' && parsed.part && parsed.part.text) {
                        resolve(parsed.part.text.trim());
                        return;
                    }
                } catch {}
            }

            resolve(output);
        });

        child.on('error', () => {
            if (!settled) {
                settled = true;
                clearTimeout(timeout);
                resolve(null);
            }
        });
    });
}

function buildCompactionPrompt(cronologia, mantieniUltimi) {
    const recenti = cronologia.slice(-mantieniUltimi);
    const daCompattare = cronologia.slice(0, -mantieniUltimi);

    return `Riassumi la seguente cronologia in un "riassunto di compattazione" STRUTTURATO per preservare il contesto essenziale.

CRONOLOGIA DA COMPATTARE (${daCompattare.length} messaggi):
${daCompattare.map((m, i) => `${i + 1}. [${m.ruolo || 'user'}] ${m.contenuto?.slice(0, 500) || ''}`).join('\n')}

MESSAGGI RECENTI DA PRESERVARE INTEGRALMENTE (${recenti.length} messaggi - NON compattare):
${recenti.map((m, i) => `${i + 1}. [${m.ruolo || 'user'}] ${m.contenuto?.slice(0, 500) || ''}`).join('\n')}

Produci SOLO un oggetto JSON valido con questa struttura esatta:
{
  "riassunto": {
    "obiettivo": "string - obiettivo principale del task",
    "decisioni_prese": ["string - decisioni chiave"],
    "file_toccati": ["string - percorsi file modificati/letti"],
    "errori_aperti": ["string - errori non risolti"],
    "prossimo_passo": "string - cosa fare dopo"
  },
  "messaggi_preservati": [
    {"ruolo": "string", "contenuto": "string"}
  ]
}

REGOLE:
- riassunto: estrai solo info essenziali dalla cronologia da compattare
- messaggi_preservati: copia ESATTAMENTE gli ultimi ${mantieniUltimi} messaggi (ruolo + contenuto)
- NON includere testo extra, NON usare markdown fence
- Se cronologia vuota o <= ${mantieniUltimi}, restituisci riassunto vuoto e tutti i messaggi in messaggi_preservati`;
}

function mechanicalFallback(cronologia, mantieniUltimi = DEFAULT_KEEP_LAST) {
    const keep = Math.min(mantieniUltimi, cronologia.length);
    const preserved = cronologia.slice(-keep);
    const discarded = cronologia.slice(0, -keep);

    return {
        riassunto: {
            obiettivo: '[TRONCATO MECCANICAMENTE] Compattazione fallita - fallback meccanico',
            decisioni_prese: [`Persi ${discarded.length} messaggi per fallback meccanico`],
            file_toccati: [],
            errori_aperti: ['Compattatore non disponibile - troncamento meccanico applicato'],
            prossimo_passo: 'Continuare con contesto ridotto'
        },
        messaggi_preservati: preserved.map(m => ({ ruolo: m.ruolo || 'user', contenuto: m.contenuto || '' }))
    };
}

async function compatta({ cronologia, mantieniUltimi = DEFAULT_KEEP_LAST, modelloCompattatore = null }) {
    if (!Array.isArray(cronologia) || cronologia.length === 0) {
        return { riassunto: { obiettivo: '', decisioni_prese: [], file_toccati: [], errori_aperti: [], prossimo_passo: '' }, messaggi_preservati: [] };
    }

    if (cronologia.length <= mantieniUltimi) {
        return {
            riassunto: { obiettivo: '', decisioni_prese: [], file_toccati: [], errori_aperti: [], prossimo_passo: '' },
            messaggi_preservati: cronologia.map(m => ({ ruolo: m.ruolo || 'user', contenuto: m.contenuto || '' }))
        };
    }

    let compattatoreModel = modelloCompattatore;
    let compactionResult = null;
    let usedFallback = false;

    if (!compattatoreModel) {
        const cheapest = await getCheapestActiveModelInternal().catch(() => null);
        compattatoreModel = cheapest?.modello || null;
    }

    if (compattatoreModel) {
        const prompt = buildCompactionPrompt(cronologia, mantieniUltimi);
        compactionResult = await callCompactorModelInternal(compattatoreModel, prompt).catch(() => null);
    }

    if (!compactionResult) {
        usedFallback = true;
        return mechanicalFallback(cronologia, mantieniUltimi);
    }

    try {
        const parsed = JSON.parse(compactionResult);
        if (!parsed || typeof parsed !== 'object') throw new Error('Invalid JSON');

        if (!parsed.riassunto || !Array.isArray(parsed.messaggi_preservati)) {
            throw new Error('Missing required fields');
        }

        const preservedCount = parsed.messaggi_preservati.length;
        if (preservedCount !== mantieniUltimi && preservedCount !== cronologia.length) {
            console.warn(`[gestione_contesto] Compattatore ha restituito ${preservedCount} messaggi preservati, attesi ${mantieniUltimi}`);
        }

        return {
            riassunto: {
                obiettivo: parsed.riassunto?.obiettivo || '',
                decisioni_prese: Array.isArray(parsed.riassunto?.decisioni_prese) ? parsed.riassunto.decisioni_prese : [],
                file_toccati: Array.isArray(parsed.riassunto?.file_toccati) ? parsed.riassunto.file_toccati : [],
                errori_aperti: Array.isArray(parsed.riassunto?.errori_aperti) ? parsed.riassunto.errori_aperti : [],
                prossimo_passo: parsed.riassunto?.prossimo_passo || ''
            },
            messaggi_preservati: parsed.messaggi_preservati.map(m => ({
                ruolo: m.ruolo || 'user',
                contenuto: m.contenuto || ''
            }))
        };
    } catch (e) {
        console.error('[gestione_contesto] Errore parsing compattazione:', e.message);
        return mechanicalFallback(cronologia, mantieniUltimi);
    }
}

function appendDecisionLog(entry) {
    try {
        const dir = path.dirname(DECISION_LOG);
        if (!fs.existsSync(dir)) {
            fs.mkdirSync(dir, { recursive: true });
        }
        fs.appendFileSync(DECISION_LOG, JSON.stringify(entry) + '\n', 'utf8');
    } catch (e) {
        console.error('[gestione_contesto] write decisions log failed:', String((e && e.message) || e).slice(0, 200));
    }
}

async function registraCompattazione({ task, tokenPrima, tokenDopo, modelloCompattatore, fallbackMeccanico, cronologiaLength }) {
    const logEntry = {
        timestamp: new Date().toISOString(),
        task: task?.slice(0, 500) || 'unknown',
        type: 'contesto_compattazione',
        tier: 'contesto',
        token_stimati_prima: tokenPrima,
        token_stimati_dopo: tokenDopo,
        risparmio_token: tokenPrima - tokenDopo,
        modello_compattatore: modelloCompattatore || 'fallback-meccanico',
        fallback_meccanico: fallbackMeccanico || false,
        cronologia_messaggi: cronologiaLength,
        node: 'gestione_contesto'
    };

    appendDecisionLog(logEntry);

    return new Promise((resolve, reject) => {
        const db = new sqlite3.Database(DB_PATH, (err) => {
            if (err) return reject(err);
        });

        const now = new Date().toISOString();
        const query = `
            INSERT INTO supervisioni (task, esito, azione, motivo, harness_precedente, modello_precedente, harness_nuovo, modello_nuovo, retry_count, timestamp, tier, token_stimati, esito_finale)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        `;

        db.run(query, [
            `contesto:compattazione:${(task || 'unknown').slice(0, 100)}`,
            'completato',
            'compattazione_contesto',
            `token ${tokenPrima}->${tokenDopo} (${tokenPrima - tokenDopo} risparmiati)${fallbackMeccanico ? ' [fallback meccanico]' : ''}`,
            'N/A', 'N/A', 'N/A', modelloCompattatore || 'fallback-meccanico',
            0, now, 'contesto', tokenPrima, 'compattazione'
        ], function(err) {
            db.close();
            if (err) return reject(err);
            resolve({ id: this.lastID });
        });
    });
}

function applyCompaction(cronologia, compactionResult) {
    if (!compactionResult || !compactionResult.messaggi_preservati) {
        return cronologia;
    }

    const summaryMessage = {
        ruolo: 'system',
        contenuto: `[RIASSUNTO COMPATTAZIONE]\nObiettivo: ${compactionResult.riassunto?.obiettivo || 'N/A'}\nDecisioni: ${(compactionResult.riassunto?.decisioni_prese || []).join('; ')}\nFile: ${(compactionResult.riassunto?.file_toccati || []).join(', ')}\nErrori aperti: ${(compactionResult.riassunto?.errori_aperti || []).join('; ')}\nProssimo passo: ${compactionResult.riassunto?.prossimo_passo || 'N/A'}`
    };

    return [summaryMessage, ...compactionResult.messaggi_preservati];
}

module.exports = {
    stimaToken,
    getModelWindow,
    deveCompattare,
    compatta,
    applyCompaction,
    registraCompattazione,
    DEFAULT_WINDOW,
    COMPACT_THRESHOLD,
    DEFAULT_KEEP_LAST,
    mechanicalFallback,
    buildCompactionPrompt,
    getCheapestActiveModel: getCheapestActiveModelInternal,
    callCompactorModel: callCompactorModelInternal,
    setCallCompactorModel,
    setGetCheapestActiveModel
};