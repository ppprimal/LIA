const fs = require('fs');
const path = require('path');
const os = require('os');
const { spawn } = require('child_process');
const sqlite3 = require('sqlite3').verbose();

const DB_PATH = '/Volumes/OMEGA_rw/LIA_NOTTE_2026-11-18/VAULT/amministratore.sqlite3';
const PERSONALITA_DIR = path.join(__dirname, 'personalita');
const AIDER_CONFIG_PATH = path.join(os.homedir(), '.aider.conf.yml');
const ZEN_MODEL = 'opencode/nemotron-3.5-lightning-free';
const ZEN_TIMEOUT_MS = 120000;
const DECISION_TIMEOUT_MS = 150000;

function readAiderConfig() {
    try {
        const content = fs.readFileSync(AIDER_CONFIG_PATH, 'utf8');
        const lines = content.split('\n');
        const config = {};
        for (const line of lines) {
            const trimmed = line.trim();
            if (trimmed && !trimmed.startsWith('#') && trimmed.includes(':')) {
                const [key, ...valueParts] = trimmed.split(':');
                config[key.trim()] = valueParts.join(':').trim();
            }
        }
        return {
            base: config['openai-api-base'],
            key: config['openai-api-key'],
            model: config['model']
        };
    } catch (e) {
        return { base: null, key: null, model: null };
    }
}

function aggiornaEsitoModello(nome, esito, errore) {
    return new Promise((resolve, reject) => {
        const db = new sqlite3.Database(DB_PATH, (err) => {
            if (err) return reject(err);
        });
        const now = new Date().toISOString();
        if (esito === 'rate_limit') {
            const query = `UPDATE modelli_zen SET rate_limited = 1, ultimo_errore = ?, ultimo_probe = ? WHERE nome = ?`;
            db.run(query, [errore || 'rate limit', now, nome], function(err) {
                db.close();
                if (err) return reject(err);
                resolve({ changes: this.changes });
            });
        } else if (esito === 'successo') {
            const query = `UPDATE modelli_zen SET successi = successi + 1, latenza_ms_ultima = ?, latenza_ms_media = (successi * latenza_ms_media + ?) / (successi + 1), rate_limited = 0, ultimo_errore = NULL, ultimo_probe = ? WHERE nome = ?`;
            const latency = errore || 0;
            db.run(query, [latency, latency, now, nome], function(err) {
                db.close();
                if (err) return reject(err);
                resolve({ changes: this.changes });
            });
        } else if (esito === 'fallimento') {
            const query = `UPDATE modelli_zen SET fallimenti = fallimenti + 1, ultimo_errore = ?, ultimo_probe = ? WHERE nome = ?`;
            db.run(query, [errore || 'fallimento generico', now, nome], function(err) {
                db.close();
                if (err) return reject(err);
                resolve({ changes: this.changes });
            });
        } else {
            db.close();
            reject(new Error('esito non valido: ' + esito));
        }
    });
}

function getActiveModels() {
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
            ORDER BY m.successi DESC, m.latenza_ms_media ASC
            LIMIT 4
        `;
        
        db.all(query, [], (err, rows) => {
            db.close();
            if (err) return reject(err);
            resolve(rows.map(r => ({
                modello: r.nome,
                provider: r.provider,
                latenza_ms_media: r.latenza_ms_media,
                successi: r.successi,
                fallimenti: r.fallimenti,
                personalita: {
                    punti_forza: r.punti_forza,
                    punti_deboli: r.punti_deboli,
                    task_ideali: r.task_ideali,
                    note: r.note
                }
            })));
        });
    });
}

function getBestActiveModel() {
    return new Promise((resolve, reject) => {
        const db = new sqlite3.Database(DB_PATH, sqlite3.OPEN_READONLY, (err) => {
            if (err) return reject(err);
        });
        
        const query = `
            SELECT m.nome FROM modelli_zen m
            WHERE m.attivo = 1 AND m.rate_limited = 0
            ORDER BY m.successi DESC, m.latenza_ms_media ASC
            LIMIT 1
        `;
        
        db.get(query, [], (err, row) => {
            db.close();
            if (err) return reject(err);
            resolve(row ? row.nome : null);
        });
    });
}

function getHarnessRegistry() {
    try {
        const registryPath = path.join(__dirname, '..', 'harness', 'registry.json');
        const content = fs.readFileSync(registryPath, 'utf8');
        return JSON.parse(content);
    } catch {
        return { harnesses: {}, skills: [] };
    }
}

function getVaultSkills(prompt) {
    return new Promise((resolve) => {
        const PY_BRIDGE = '/Users/apple/Desktop/LIA/.venv/bin/python';
        const QUERY_SCRIPT = '/Users/apple/Desktop/LIA/backend/vault_skill/query_skill_repo.py';
        
        const child = spawn(PY_BRIDGE, [QUERY_SCRIPT], {
            stdio: ['pipe', 'pipe', 'pipe'],
            env: { ...process.env, PYTHONUNBUFFERED: '1' }
        });
        
        let out = '', err = '';
        const timeout = setTimeout(() => {
            child.kill('SIGKILL');
            resolve([]);
        }, 8000);
        
        child.stdout.on('data', d => { out += d; });
        child.stderr.on('data', d => { err += d; });
        child.on('close', () => {
            clearTimeout(timeout);
            try {
                const result = JSON.parse(out.trim());
                if (result && Array.isArray(result.risultati)) {
                    resolve(result.risultati.slice(0, 5));
                } else {
                    resolve([]);
                }
            } catch {
                resolve([]);
            }
        });
        child.on('error', () => resolve([]));
        
        child.stdin.write(JSON.stringify({ prompt, k: 5 }));
        child.stdin.end();
    });
}

function buildPrompt({ task, stage0, models, harnessRegistry, vaultSkills }) {
    const stage0Summary = stage0 ? `Path: ${stage0.path || 'unknown'}, Approval: ${stage0.requiresApproval ? 'yes' : 'no'}, Motivi: ${(stage0.motivi || []).join('; ')}` : 'none';
    
    const modelsText = models.map((m, i) => 
        `${i+1}. ${m.modello} (avg ${m.latenza_ms_media}ms, successi ${m.successi})\n   Forza: ${m.personalita?.punti_forza || 'N/A'}\n   Debolezza: ${m.personalita?.punti_deboli || 'N/A'}\n   Task ideali: ${m.personalita?.task_ideali || 'N/A'}`
    ).join('\n\n');
    
    const harnessText = Object.entries(harnessRegistry.harnesses || {})
        .map(([id, cfg]) => `${id}: ${cfg.description || cfg.name}`)
        .join('\n');
    
    const skillsText = vaultSkills.length > 0
        ? vaultSkills.map(s => `${s.nome} (${s.tipo}): ${s.testo?.slice(0, 120)}`).join('\n')
        : 'nessuna';
    
    return `Sei l'Amministratore LIA. Scegli il miglior worker Zen per il task.

TASK: ${task}
STAGE0: ${stage0Summary}

MODELLI ZEN ATTIVI (top 4 per successo/latenza, con personalità):
${modelsText}

HARNESSES DISPONIBILI:
${harnessText}

SKILL/REPO PERTINENTI (da vault_skill_repo):
${skillsText}

Rispondi SOLO con JSON valido (nessun testo extra, nessuna fence):
{
  "modello_zen": "nome modello esatto da sopra",
  "harness": "nome harness esatto da sopra",
  "skills": ["nome skill nudo", "..."],
  "repos": ["percorso repo", "..."],
  "personalita": "testo personalità per il worker (da usare come system prompt)",
  "motivo": "max 30 parole, cita solo elementi del task"
}

REGOLE:
- modello_zen deve essere tra i 4 sopra
- harness deve essere tra quelli sopra
- skills solo nomi nudi (senza harness/parentesi), 0-3
- personalita: includi punti forza/debolezza del modello + istruzioni per QUESTO task
- motivo: breve, cita parole del task, non inventare nulla`;
}

async function callAdministratorModel(prompt, aiderConfig) {
    return new Promise((resolve) => {
        const { base, key, model } = aiderConfig;
        if (!base || !key || !model) {
            return resolve(null);
        }
        
        const body = JSON.stringify({
            model: model.replace('openai/', ''),
            messages: [{ role: 'user', content: prompt }],
            max_tokens: 500,
            temperature: 0,
            stream: false
        });
        
        const url = new URL(base);
        url.pathname = '/chat/completions';
        
        const controller = new AbortController();
        const timeout = setTimeout(() => controller.abort(), 60000);
        
        fetch(url.toString(), {
            method: 'POST',
            headers: {
                'Authorization': `Bearer ${key}`,
                'Content-Type': 'application/json'
            },
            body,
            signal: controller.signal
        })
        .then(res => {
            clearTimeout(timeout);
            if (!res.ok) throw new Error(`HTTP ${res.status}`);
            return res.json();
        })
        .then(data => {
            const content = data?.choices?.[0]?.message?.content?.trim() || '';
            try {
                const parsed = JSON.parse(content);
                resolve(parsed);
            } catch {
                const match = content.match(/\{[\s\S]*\}/);
                if (match) {
                    try { resolve(JSON.parse(match[0])); } catch { resolve(null); }
                } else {
                    resolve(null);
                }
            }
        })
        .catch(() => {
            clearTimeout(timeout);
            resolve(null);
        });
    });
}

async function callZenNemotron(prompt) {
    return new Promise((resolve) => {
        const args = ['run', prompt, '--model', ZEN_MODEL, '--format', 'json', '--auto', '--pure'];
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
        }, ZEN_TIMEOUT_MS);
        
        child.stdout.on('data', (d) => {
            stdoutBuf += d.toString();
        });
        
        child.stderr.on('data', (d) => {
            stderrBuf += d.toString();
        });
        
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
                        if (parsed.modello_zen) {
                            resolve(parsed);
                            return;
                        }
                        if (parsed.type === 'text' && parsed.part && parsed.part.text) {
                            let innerText = parsed.part.text.trim();
                            if (innerText.startsWith('```json')) {
                                innerText = innerText.replace(/^```json\s*/, '').replace(/\s*```$/, '');
                            } else if (innerText.startsWith('```')) {
                                innerText = innerText.replace(/^```\s*/, '').replace(/\s*```$/, '');
                            }
                            try {
                                const innerParsed = JSON.parse(innerText);
                                if (innerParsed && typeof innerParsed === 'object' && innerParsed.modello_zen) {
                                    resolve(innerParsed);
                                    return;
                                }
                            } catch {}
                        }
                    }
                } catch {}
            }
            
            const match = output.match(/\{[\s\S]*\}/);
            if (match) {
                try {
                    const parsed = JSON.parse(match[0]);
                    if (parsed && typeof parsed === 'object' && parsed.modello_zen) {
                        resolve(parsed);
                        return;
                    }
                } catch {}
            }
            
            resolve(null);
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

function validateDecision(decision, models, harnessRegistry) {
    if (!decision || typeof decision !== 'object') return false;
    
    const validModels = models.map(m => m.modello);
    const validHarnesses = Object.keys(harnessRegistry.harnesses || {});
    
    if (!validModels.includes(decision.modello_zen)) return false;
    if (!validHarnesses.includes(decision.harness)) return false;
    if (!Array.isArray(decision.skills)) return false;
    if (!Array.isArray(decision.repos)) return false;
    if (typeof decision.personalita !== 'string') return false;
    if (typeof decision.motivo !== 'string') return false;
    
    return true;
}

function writePersonalitaFile(modello, personalita, task) {
    try {
        if (!fs.existsSync(PERSONALITA_DIR)) {
            fs.mkdirSync(PERSONALITA_DIR, { recursive: true });
        }
        
        const safeName = modello.replace(/[^a-zA-Z0-9_-]/g, '_');
        const filePath = path.join(PERSONALITA_DIR, `${safeName}.md`);
        
        const content = `# Personalità Worker: ${modello}

${personalita}

---
Task corrente: ${task}
Generato: ${new Date().toISOString()}
`;
        
        fs.writeFileSync(filePath, content, 'utf8');
        return filePath;
    } catch (e) {
        return null;
    }
}

async function decidiAmministratore({ task, stage0 }) {
    try {
        const models = await getActiveModels();
        
        if (models.length === 0) {
            return {
                harness: 'aider',
                modello_zen: null,
                fallback_totale: true,
                skills: [],
                repos: [],
                personalita: '',
                motivo: 'Nessun modello Zen attivo - fallback ad Aider'
            };
        }
        
        const harnessRegistry = getHarnessRegistry();
        const vaultSkills = await getVaultSkills(task);
        
        const prompt = buildPrompt({ task, stage0, models, harnessRegistry, vaultSkills });
        const aiderConfig = readAiderConfig();
        
        let decision = null;
        let canale = 'fallback-db';
        
        const decisionPromise = (async () => {
            decision = await callAdministratorModel(prompt, aiderConfig);
            if (validateDecision(decision, models, harnessRegistry)) {
                canale = 'endpoint';
                return decision;
            }
            
            const zenPrompt = `Sei l'Amministratore LIA. Rispondi SOLO con JSON valido (nessun testo extra):
{
  "modello_zen": "nome modello esatto tra: ${models.map(m => m.modello).join(', ')}",
  "harness": "opencode",
  "skills": [],
  "repos": [],
  "personalita": "Usa il modello selezionato per: ${task}",
  "motivo": "max 30 parole, cita solo elementi del task"
}`;
            
            decision = await callZenNemotron(zenPrompt);
            if (validateDecision(decision, models, harnessRegistry)) {
                canale = 'zen-nemotron';
                return decision;
            }
            
            const bestModel = await getBestActiveModel();
            decision = {
                modello_zen: bestModel || models[0].modello,
                harness: 'opencode',
                skills: [],
                repos: [],
                personalita: `Modello: ${bestModel || models[0].modello}\nTask: ${task}\nEsegui con opencode usando il modello Zen selezionato.`,
                motivo: 'Fallback deterministico: modello amministratore non disponibile o risposta invalida'
            };
            canale = 'fallback-db';
            return decision;
        })();
        
        const timeoutPromise = new Promise((resolve) => {
            setTimeout(() => resolve(null), DECISION_TIMEOUT_MS);
        });
        
        const finalDecision = await Promise.race([decisionPromise, timeoutPromise]);
        
        if (!finalDecision) {
            const bestModel = await getBestActiveModel();
            decision = {
                modello_zen: bestModel || models[0].modello,
                harness: 'opencode',
                skills: [],
                repos: [],
                personalita: `Modello: ${bestModel || models[0].modello}\nTask: ${task}\nEsegui con opencode usando il modello Zen selezionato.`,
                motivo: 'Timeout decisione - fallback deterministico'
            };
            canale = 'fallback-db';
        }
        
        if (decision && decision.motivo && !decision.motivo.includes(canale)) {
            decision.motivo = `${decision.motivo} [canale: ${canale}]`;
        } else if (decision) {
            decision.motivo = (decision.motivo || '') + ` [canale: ${canale}]`;
        }
        
        const personalitaPath = writePersonalitaFile(decision.modello_zen, decision.personalita, task);
        
        return {
            ...decision,
            personalita_file: personalitaPath,
            fallback_totale: false
        };
    } catch (e) {
        const bestModel = await getBestActiveModel().catch(() => null);
        const models = await getActiveModels().catch(() => []);
        
        return {
            harness: 'opencode',
            modello_zen: bestModel || (models[0]?.modello || null),
            fallback_totale: false,
            skills: [],
            repos: [],
            personalita: `Modello: ${bestModel || models[0]?.modello || 'N/A'}\nTask: ${task}\nEsegui con opencode. Errore amministratore: ${String(e).slice(0, 200)}`,
            motivo: `Errore amministratore: ${String(e).slice(0, 100)} - fallback deterministico [canale: fallback-db]`,
            personalita_file: null
        };
    }
}

module.exports = { decidiAmministratore, getActiveModels, getBestActiveModel, aggiornaEsitoModello };