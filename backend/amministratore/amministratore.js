const fs = require('fs');
const path = require('path');
const os = require('os');
const { spawn } = require('child_process');
const sqlite3 = require('sqlite3').verbose();
const DB_PATH = '/Volumes/OMEGA_rw/LIA_NOTTE_2026-11-18/VAULT/amministratore.sqlite3';
const PERSONALITA_DIR = path.join(__dirname, 'personalita');
const AIDER_CONFIG_PATH = path.join(os.homedir(), '.aider.conf.yml');
const ZEN_MODEL = 'opencode/nemotron-3.5-super-vl-free';
const NVIDIA_BASE = 'https://integrate.api.nvidia.com/v1';
const fs2 = require('fs');
const os2 = require('os');
const NVIDIA_KEY = (() => {
  try { return fs2.readFileSync(os2.homedir() + '/.config/opencode/.nvidia_api_key', 'utf8').trim(); }
  catch { return process.env.NVIDIA_API_KEY || ''; }
})();
const NEMOTRON_MODEL = 'nvidia/nemotron-3.5-super-vl-120b-a12b';
const NEMOTRON_ULTRA_MODEL = 'nvidia/nemotron-3-ultra-550b-a55b'; // 550B: membro anziano del Council, lento, usato con parsimonia
const ZEN_TIMEOUT_MS = 120000;
const SKILL_DIR = path.join(__dirname, 'skill');
const SKILL_PER_AGENTE = {
  1: 'architetto-pianificazione-karpathy.md',
  2: 'critico-scomposizione-adhd.md',
  3: 'implementatore-think-before-answering.md',
  4: 'revisore-sicurezza-checklist-rischi.md',
  5: 'verificatore-prove-e-test.md',
};
// --- MCP/Code Mode anche per l'amministrazione (stessa regola dei worker) ---
const TASK_CODICE_RICERCA_RE = /codice|implement|svilupp|bug|fix|refactor|frontend|backend|repo|github|ricerca|research|api|test|script|funzion|file|database|chroma|graphify/i;
const TASK_BANALE_RE = /^(che giorno|che ore|ciao|grazie|come stai|meteo di oggi)\b/i;

function taskRichiedeGithub(task) {
    const t = String(task || '');
    if (TASK_BANALE_RE.test(t.trim())) return false;
    return TASK_CODICE_RICERCA_RE.test(t);
}

async function preparaContestoMcpAmministrazione(task) {
    const richiedeGithub = taskRichiedeGithub(task);
    try {
        const { evaluateMcpForTask } = require('../langgraph/mcp_select');
        const esito = await evaluateMcpForTask(String(task || ''));
        const scelti = Array.isArray(esito.scelti) ? esito.scelti : [];
        if (richiedeGithub && !scelti.includes('github')) scelti.unshift('github');
        return { scelti, richiede_github: richiedeGithub, valutati: esito.valutati, totale_server: esito.totale_server, errore: null };
    } catch (e) {
        return { scelti: richiedeGithub ? ['github'] : [], richiede_github: richiedeGithub, valutati: 0, totale_server: 0, errore: String(e && e.message || e).slice(0, 200) };
    }
}

function bloccoMcpAmministrazione(contestoMcp) {
    if (!contestoMcp) return 'MCP AMMINISTRAZIONE: contesto non disponibile; dichiara comunque mcp_dichiarati e, se non usi GitHub, github_motivo_non_uso.';
    const lista = contestoMcp.scelti.length ? contestoMcp.scelti.join(', ') : 'nessuno selezionato';
    return `MCP AMMINISTRAZIONE (stessa regola dei worker, via LangGraph mcp_select):
- Server MCP consigliati per questo task: ${lista} (valutati ${contestoMcp.valutati}/${contestoMcp.totale_server}).
- Code Mode: per comporre piu chiamate MCP usa Code Mode (tools.<server>.<metodo>), che espone tutti i server del registry senza limite pratico di tool.
- GitHub: ${contestoMcp.richiede_github ? 'QUASI-OBBLIGATORIO per questo task (codice/ricerca): dichiara github_usato=true se lo hai consultato, oppure un github_motivo_non_uso concreto e verificabile. Ignorarlo senza motivo = violazione registrata nella sintesi.' : 'non obbligatorio per questo task; dichiara comunque l eventuale uso o il motivo del non uso.'}
- Nel JSON devi dichiarare: "mcp_dichiarati": [server che useresti/hai usato], "github_usato": true/false, "github_motivo_non_uso": "testo o null", "code_mode": true/false (se componi le chiamate in Code Mode).
- Non accettare dichiarazioni sulla parola: la sintesi verifica presenza e coerenza di questi campi per ogni agente.`;
}

function validaDichiarazioniMcp(opinioni, contestoMcp) {
    const violazioni = [];
    const richiedeGithub = !!(contestoMcp && contestoMcp.richiede_github);
    for (const o of (opinioni || [])) {
        const chi = o.agente || o.agente_id || 'agente sconosciuto';
        if (!Array.isArray(o.mcp_dichiarati)) violazioni.push(`${chi}: campo mcp_dichiarati mancante`);
        if (typeof o.github_usato !== 'boolean') violazioni.push(`${chi}: campo github_usato mancante`);
        if (richiedeGithub && o.github_usato !== true && !(typeof o.github_motivo_non_uso === 'string' && o.github_motivo_non_uso.trim().length >= 10)) {
            violazioni.push(`${chi}: GitHub quasi-obbligatorio ignorato senza motivo verificabile (>=10 caratteri)`);
        }
    }
    return violazioni;
}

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

function leggiSkill(agenteId) {
    try {
        const file = SKILL_PER_AGENTE[agenteId];
        if (!file) return null;
        const filePath = path.join(SKILL_DIR, file);
        const content = fs.readFileSync(filePath, 'utf8');
        return { nome: file.replace(/\.md$/, ''), file, testo: content };
    } catch {
        return null;
    }
}

function leggiSkillFile(file) {
    try {
        if (!file || !Object.values(SKILL_PER_AGENTE).includes(file)) return null;
        const content = fs.readFileSync(path.join(SKILL_DIR, file), 'utf8');
        return { nome: file.replace(/\.md$/, ''), file, testo: content };
    } catch { return null; }
}

function zenDisponibile() {
    return new Promise((resolve) => {
        try {
            const db = new sqlite3.Database(DB_PATH, sqlite3.OPEN_READONLY, (err) => {
                if (err) return resolve(false);
            });
            db.get(
                `SELECT 1 FROM modelli_zen WHERE attivo = 1 AND rate_limited = 0 AND (nome = ? OR nome LIKE ?) LIMIT 1`,
                [ZEN_MODEL, '%zen%'],
                (err, row) => {
                    db.close();
                    resolve(!err && !!row);
                }
            );
        } catch {
            resolve(false);
        }
    });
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

async function initSupervisioniTable() {
    return new Promise((resolve, reject) => {
        const db = new sqlite3.Database(DB_PATH, (err) => {
            if (err) return reject(err);
        });
        
        const query = `
            CREATE TABLE IF NOT EXISTS supervisioni (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                task TEXT NOT NULL,
                esito TEXT NOT NULL,
                azione TEXT NOT NULL,
                motivo TEXT,
                harness_precedente TEXT,
                modello_precedente TEXT,
                harness_nuovo TEXT,
                modello_nuovo TEXT,
                retry_count INTEGER DEFAULT 0,
                timestamp TEXT NOT NULL
            )
        `;
        
        db.run(query, [], function(err) {
            db.close();
            if (err) return reject(err);
            resolve({ changes: this.changes });
        });
    });
}

async function registraSupervisione({ task, esito, azione, motivo, harnessPrecedente, modelloPrecedente, harnessNuovo, modelloNuovo, retryCount }) {
    await initSupervisioniTable();
    return new Promise((resolve, reject) => {
        const db = new sqlite3.Database(DB_PATH, (err) => {
            if (err) return reject(err);
        });
        
        const now = new Date().toISOString();
        const query = `
            INSERT INTO supervisioni (task, esito, azione, motivo, harness_precedente, modello_precedente, harness_nuovo, modello_nuovo, retry_count, timestamp)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        `;
        
        db.run(query, [task, esito, azione, motivo, harnessPrecedente, modelloPrecedente, harnessNuovo, modelloNuovo, retryCount, now], function(err) {
            db.close();
            if (err) return reject(err);
            resolve({ id: this.lastID });
        });
    });
}

function appendDecisionLog(entry, logPath = '/Volumes/OMEGA_rw/LIA_LOGS/decisions.jsonl') {
    try {
        const dir = path.dirname(logPath);
        if (!fs.existsSync(dir)) {
            fs.mkdirSync(dir, { recursive: true });
        }
        fs.appendFileSync(logPath, JSON.stringify(entry) + '\n', 'utf8');
    } catch (e) {
        console.error('[amministratore] write decisions log failed:', String((e && e.message) || e).slice(0, 200));
    }
}

async function supervisioneAttiva({ task, esitoWorker, harnessUsato, modelloUsato, retryCount = 0, diff = null, testResults = null }) {
    const esito = esitoWorker === 0 ? 'successo' : 
                  esitoWorker === null ? 'timeout' : 
                  'fallimento';
    
    let azione = 'conferma';
    let motivo = '';
    let harnessNuovo = harnessUsato;
    let modelloNuovo = modelloUsato;
    
    if (esito === 'successo') {
        azione = 'conferma';
        motivo = 'Worker completato con successo';
    } else if (retryCount >= 2) {
        azione = 'stop';
        motivo = 'Massimo 2 retry raggiunti';
    } else {
        if (retryCount === 0) {
            azione = 'retry';
            motivo = 'Primo fallimento: retry con stesso harness/modello';
        } else if (retryCount === 1) {
            const harnessRegistry = getHarnessRegistry();
            const harnesses = Object.keys(harnessRegistry.harnesses || {});
            const currentIndex = harnesses.indexOf(harnessUsato);
            const nextIndex = (currentIndex + 1) % harnesses.length;
            harnessNuovo = harnesses[nextIndex];
            azione = 'cambio_harness';
            motivo = `Secondo fallimento: cambio harness da ${harnessUsato} a ${harnessNuovo}`;
        }
    }
    
    const logEntry = {
        timestamp: new Date().toISOString(),
        task: task.slice(0, 500),
        esito,
        azione,
        motivo,
        harness_precedente: harnessUsato,
        modello_precedente: modelloUsato,
        harness_nuovo: harnessNuovo,
        modello_nuovo: modelloNuovo,
        retry_count: retryCount,
        node: 'supervisione'
    };
    
    appendDecisionLog(logEntry);
    await registraSupervisione({
        task, esito, azione, motivo,
        harnessPrecedente: harnessUsato,
        modelloPrecedente: modelloUsato,
        harnessNuovo,
        modelloNuovo,
        retryCount
    });
    
    return { azione, motivo, harnessNuovo, modelloNuovo, retryCount: retryCount + (azione === 'retry' || azione === 'cambio_harness' ? 1 : 0) };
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
    
    const karpathyPrinciples = `PRINCIPI KARPATHY (applicare a ogni task):
- Cambiamento minimo che risolve il problema (no over-engineering)
- Soluzioni semplici > eleganti
- Testa dopo ogni modifica, non dichiarare fatto senza prova
- Usa librerie esistenti prima di scrivere da zero
- Itera rapidamente: prova, verifica, aggiusta
- Se fallisce 2 volte, cambia strategia`;

    return `Sei l'Amministratore LIA. Scegli il miglior worker Zen per il task.

TASK: ${task}
STAGE0: ${stage0Summary}

${karpathyPrinciples}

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
- CAPACITA' (vincolanti): aider modifica solo codice in repo git: NIENTE shell, NIENTE web, NIENTE comandi. Mai aider per ricerche, domande, chat o task che richiedono terminale/internet.
- Se il task chiede ricerca web/internet/online o informazioni aggiornate: harness con strumenti web (opencode, hermes o deepseek, che hanno MCP exa/firecrawl) e personalita che impone di cercare sul web e citare le fonti. Vietato rispondere che non c'e' accesso a internet.
- Domande, spiegazioni e chat senza azioni su file: hermes, mai aider.
- Comandi terminale, gh/git, file di sistema, debug, telefono/adb: opencode.
- Se l'utente nomina esplicitamente un harness (es. "usando hermes"), scegli QUEL harness.
- skills solo nomi nudi (senza harness/parentesi), 0-3
- personalita: includi punti forza/debolezza del modello + istruzioni per QUESTO task
- Lingua: rispondere sempre in italiano standard, salvo codice/identificatori/path/citazioni letterali.
- motivo: breve, cita parole del task, non inventare nulla`;
}

async function callAdministratorModel(prompt) {
    return new Promise((resolve) => {
        if (!NVIDIA_KEY) {
            console.error('[amministratore] NVIDIA_KEY mancante');
            return resolve(null);
        }

        const body = JSON.stringify({
            model: modello || NEMOTRON_MODEL,
            messages: [{ role: 'user', content: prompt }],
            max_tokens: 500,
            temperature: 0,
            stream: false,
            reasoning_effort: 'none'
        });

        const controller = new AbortController();
        const timeout = setTimeout(() => controller.abort(), 60000);

        fetch(NVIDIA_BASE + '/chat/completions', {
            method: 'POST',
            headers: {
                'Authorization': `Bearer ${NVIDIA_KEY}`,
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
            const msg = data?.choices?.[0]?.message || {};
            const content = (msg.content || msg.reasoning_content || '').trim();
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
        .catch((e) => {
            clearTimeout(timeout);
            console.error('[amministratore] NVIDIA API errore:', String(e).slice(0, 200));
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
            
            if (code !== 0) {
                resolve(null);
                return;
            }
            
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

const NVIDIA_AGENTI = [
  { id: 1, nome: 'agente-architetto', personalita: 'architetto', angolazione: 'design di sistema, struttura, modularita, dipendenze' },
  { id: 2, nome: 'agente-critico', personalita: 'critico severo', angolazione: 'critica, punti deboli, rischi, obiezioni' },
  { id: 3, nome: 'agente-implementatore', personalita: 'implementatore', angolazione: 'codice, fattibilita, realizzazione pratica, tempistiche' },
  { id: 4, nome: 'agente-revisore-sicurezza', personalita: 'revisore sicurezza', angolazione: 'sicurezza, vulnerabilita, protezione dati, compliance' },
  { id: 5, nome: 'agente-verificatore', personalita: 'verificatore', angolazione: 'test, validazione, qualita, copertura, verifica' },
];

function callNVIDIAAgent(prompt, modello) {
    return new Promise((resolve) => {
        if (!NVIDIA_KEY) {
            console.error('[amministratore] NVIDIA_KEY mancante per agente NVIDIA');
            return resolve(null);
        }

        const body = JSON.stringify({
            model: modello || NEMOTRON_MODEL,
            messages: [{ role: 'user', content: prompt }],
            max_tokens: 500,
            temperature: 0,
            stream: false,
            reasoning_effort: 'none'
        });

        const controller = new AbortController();
        const timeout = setTimeout(() => controller.abort(), 60000);

        fetch(NVIDIA_BASE + '/chat/completions', {
            method: 'POST',
            headers: {
                'Authorization': `Bearer ${NVIDIA_KEY}`,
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
            const msg = data?.choices?.[0]?.message || {};
            const content = (msg.content || msg.reasoning_content || '').trim();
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
        .catch((e) => {
            clearTimeout(timeout);
            console.error('[amministratore] NVIDIA agente errore:', String(e).slice(0, 200));
            resolve(null);
        });
    });
}


// --- Council: switcher pre-Council, harness distinti, Zen pesato ---
const { execFile } = require('child_process');

function binarioPresente(nome) {
    try { require('child_process').execFileSync('which', [nome], { stdio: 'pipe' }); return true; }
    catch { return false; }
}

const CANALI_NEMOTRON = [
    { harness: 'nvidia-api', descrizione: 'chiamata API NVIDIA diretta' },
    { harness: 'opencode-nvidia', descrizione: 'OpenCode con modello Nemotron NVIDIA' },
    { harness: 'hermes-cli', descrizione: 'Hermes Agent CLI con provider NVIDIA' },
    { harness: 'aider-nvidia', descrizione: 'Aider con modello Nemotron (solo task codice/git)' }
];
const BINARI_CANALI = { 'opencode-nvidia': 'opencode', 'hermes-cli': 'hermes', 'aider-nvidia': 'aider' };

function canaliDisponibili(task) {
    const codice = /codice|implement|bug|fix|refactor|file|\.js|\.py|git|frontend|backend/i.test(String(task || ''));
    return CANALI_NEMOTRON.filter(c => {
        if (c.harness === 'aider-nvidia' && !codice) return false;
        const bin = BINARI_CANALI[c.harness];
        return !bin || binarioPresente(bin);
    });
}

function callHermesNemotron(prompt) {
    return new Promise((resolve) => {
        execFile('hermes', ['-z', prompt, '--provider', 'nvidia', '-m', NEMOTRON_MODEL, '--cli'],
            { timeout: 120000, env: { ...process.env, NVIDIA_API_KEY: NVIDIA_KEY } },
            (err, stdout) => {
                if (err) return resolve(null);
                const testo = String(stdout || '').trim();
                try { resolve(JSON.parse(testo)); }
                catch {
                    const m = testo.match(/\{[\s\S]*\}/);
                    if (m) { try { return resolve(JSON.parse(m[0])); } catch {} }
                    resolve(testo ? { opinione: testo } : null);
                }
            });
    });
}

function callOpenCodeNemotron(prompt) {
    return new Promise((resolve) => {
        execFile('opencode', ['run', prompt, '--model', 'nvidia/' + NEMOTRON_MODEL, '--format', 'json', '--auto', '--pure'],
            { timeout: 120000, env: { ...process.env, NO_COLOR: '1' } },
            (err, stdout) => {
                if (err) return resolve(null);
                const testo = String(stdout || '');
                const m = testo.match(/\{[\s\S]*\}/);
                if (m) { try { return resolve(JSON.parse(m[0])); } catch {} }
                resolve(null);
            });
    });
}

const ADATTATORI_CANALI = {
    'nvidia-api': null, // default: callNVIDIAAgent
    'hermes-cli': callHermesNemotron,
    'opencode-nvidia': callOpenCodeNemotron,
    'aider-nvidia': null // aider non produce JSON affidabile in headless: degrada a nvidia-api
};

function pianoStaticoCouncil(task) {
    const canali = canaliDisponibili(task);
    return NVIDIA_AGENTI.slice(1).map((a, i) => ({
        agente_id: a.id,
        harness: (canali[i % canali.length] || CANALI_NEMOTRON[0]).harness,
        skill_file: SKILL_PER_AGENTE[a.id],
        personalita_testo: '',
        origine: 'default-statica'
    }));
}

async function switcherPreCouncil(task, contestoMcp, callFn) {
    const call = callFn || callNVIDIAAgent;
    const canali = canaliDisponibili(task);
    const skillDisponibili = Object.values(SKILL_PER_AGENTE).join(', ');
    const prompt = `Sei lo switcher pre-Council di LIA (Nemotron). Prima del Council assegni a ciascuno dei 4 agenti Nemotron (id 2,3,4,5) un canale/harness DIVERSO, una skill e una personalita ad hoc per QUESTA task.
TASK: ${String(task || '').slice(0, 800)}
Canali consentiti (scegli 4 distinti, solo da qui): ${canali.map(c => c.harness).join(', ')}
Skill disponibili (file): ${skillDisponibili}
Rispondi SOLO JSON: {"assegnazioni":[{"agente_id":2,"harness":"...","skill_file":"...","personalita_testo":"almeno 30 parole su misura per la task","angolazione":"lente specifica"}]}
Le assegnazioni devono essere esattamente 4, agente_id 2..5, harness tutti diversi.`;
    const esito = await call(prompt).catch(() => null);
    const lista = esito && Array.isArray(esito.assegnazioni) ? esito.assegnazioni : null;
    if (!lista || lista.length !== 4) return pianoStaticoCouncil(task);
    const harnessUsati = new Set();
    const ammessi = new Set(canali.map(c => c.harness));
    const piano = [];
    for (const a of lista) {
        if (![2, 3, 4, 5].includes(a.agente_id) || harnessUsati.has(a.harness) || !ammessi.has(a.harness)) return pianoStaticoCouncil(task);
        if (!Object.values(SKILL_PER_AGENTE).includes(a.skill_file)) return pianoStaticoCouncil(task);
        if (typeof a.personalita_testo !== 'string' || a.personalita_testo.trim().split(/\s+/).length < 10) return pianoStaticoCouncil(task);
        harnessUsati.add(a.harness);
        piano.push({ agente_id: a.agente_id, harness: a.harness, skill_file: a.skill_file, personalita_testo: a.personalita_testo, angolazione: a.angolazione || '', origine: 'switcher-nemotron' });
    }
    return piano.length === 4 ? piano : pianoStaticoCouncil(task);
}

function votoPesatoCouncil(opinioni, zenPresente) {
    // Zen peso 3, Nemotron peso 1. Zen da solo non ribalta 4 Nemotron unanimi;
    // a parita pesata vince Zen (voto decisivo dichiarato).
    const voti = new Map();
    for (const o of opinioni || []) {
        const rec = o.raccomandazione || o.opinione || '';
        if (!rec) continue;
        const chiave = String(rec).slice(0, 120);
        const peso = (o.agente_id === 1 && zenPresente) ? 3 : 1;
        voti.set(chiave, (voti.get(chiave) || 0) + peso);
    }
    let vincitore = null, max = -1, parita = false;
    for (const [k, v] of voti) { if (v > max) { max = v; vincitore = k; parita = false; } else if (v === max) parita = true; }
    const zen = (opinioni || []).find(o => o.agente_id === 1);
    const voto_decisivo_zen = !!(zenPresente && parita && zen && voti.get(String(zen.raccomandazione || zen.opinione || '').slice(0, 120)) === max);
    return { vincitore, punteggi: Object.fromEntries(voti), voto_decisivo_zen };
}

async function eseguiCicloCinqueAgentiNVIDIA(task, contestoPrecedente = [], usaZenPrimo = false, contestoMcp = null, opzioniCiclo = {}) {
    const piano = opzioniCiclo.piano || await switcherPreCouncil(task, contestoMcp, opzioniCiclo.switcherCallFn);
    const assegnazionePer = (id) => piano.find(x => x.agente_id === id) || null;
    const opinioni = [];
    for (const agente of NVIDIA_AGENTI) {
        const contestoTesto = contestoPrecedente.length > 0
            ? contestoPrecedente.map((o, i) => `Agente ${i + 1} (${o.agente}): ${JSON.stringify(o.opinione || o).slice(0, 400)}`).join('\n')
            : 'nessun contesto precedente';
        const assegnazione = agente.id === 1 ? null : assegnazionePer(agente.id);
        const skill = (assegnazione && leggiSkillFile(assegnazione.skill_file)) || leggiSkill(agente.id);
        const modello = (agente.id === 1 && usaZenPrimo) ? ZEN_MODEL : NEMOTRON_MODEL;
        const canale = agente.id === 1 ? (usaZenPrimo ? 'zen-cli' : 'nvidia-api') : (assegnazione ? assegnazione.harness : 'nvidia-api');
        const adattatore = opzioniCiclo.abilitaCanaliEsterni ? ADATTATORI_CANALI[canale] : null;
        const callFn = modello === ZEN_MODEL ? callZenNemotron : (adattatore || callNVIDIAAgent);
        const callAgente = (agente.agente_id === 5 && !adattatore && modello !== ZEN_MODEL) ? (pr) => callNVIDIAAgent(pr, NEMOTRON_ULTRA_MODEL) : callFn;
        const karpathyBlock = `PRINCIPI KARPATHY:
- Cambiamento minimo che risolve il problema (no over-engineering)
- Soluzioni semplici > eleganti
- Testa dopo ogni modifica
- Usa librerie esistenti prima di scrivere da zero
- Itera rapidamente: prova, verifica, aggiusta`;
        const skillBlock = skill
            ? `SKILL APPLICATA (${skill.nome}):\n${skill.testo.slice(0, 1500)}\n---`
            : 'nessuna skill caricata';
        const prompt = `Sei l'agente ${agente.id} di 5 del Council LIA.
Modello: ${modello}
Personalita: ${(assegnazione && assegnazione.personalita_testo) || agente.personalita}
Angolazione/git: ${agente.angolazione}
SKILL: ${skill ? skill.nome : 'nessuna'} (dichiarata: applico la skill ${skill ? skill.nome : 'nessuna'})

${skillBlock}

${karpathyBlock}

${bloccoMcpAmministrazione(contestoMcp)}

TASK: ${task}

CONTEXTO AGENTI PRECEDENTI (sequenziale, uno alla volta):
${contestoTesto}

Lingua: rispondere sempre in italiano standard, salvo codice/identificatori/path/citazioni letterali.

Fornisci la tua opinione come JSON valido (nessun testo extra):
{
  "agente": "${agente.nome}",
  "agente_id": ${agente.id},
  "modello": "${modello}",
  "skill": "${skill ? skill.nome : 'nessuna'}",
  "personalita": "${agente.personalita}",
  "angolazione": "${agente.angolazione}",
  "piano": "piano d'azione",
  "dipendenze": ["dep1", "dep2"],
  "verifica": "cosa verificare",
  "opinione": "la tua valutazione sul task",
  "raccomandazione": "la tua raccomandazione finale in una frase (entra nel voto pesato del Council)",
  "mcp_dichiarati": ["server MCP che useresti o hai usato"],
  "github_usato": false,
  "github_motivo_non_uso": "motivo concreto se github_usato=false, altrimenti null",
  "code_mode": false
}`;

        let opinione = await callAgente(prompt).catch(() => null);
        if (!opinione && modello !== ZEN_MODEL && callFn !== callNVIDIAAgent) {
            opinione = await callNVIDIAAgent(prompt).catch(() => null);
            if (opinione) { opinione.harness_effettivo = 'nvidia-api'; opinione.fallback_usato = canale; }
        }
        if (opinione) {
            opinione.agente = agente.nome;
            opinione.agente_id = agente.id;
            opinione.modello = opinione.modello || modello;
            opinione.skill = opinione.skill || (skill ? skill.nome : 'nessuna');
            opinione.personalita = (assegnazione && assegnazione.personalita_testo) || agente.personalita;
            opinione.angolazione = (assegnazione && assegnazione.angolazione) || agente.angolazione;
            opinione.harness = canale;
            opinione.canale = canale;
            opinione.peso = (agente.id === 1 && usaZenPrimo) ? 3 : 1;
            if (assegnazione) opinione.origine_piano = assegnazione.origine;
            opinione.timestamp = new Date().toISOString();
            opinioni.push(opinione);
            contestoPrecedente.push({ agente: agente.nome, opinione });
        }
    }
    return opinioni;
}

function sintesiUnicaCinqueAgenti(task, opinioni, models, harnessRegistry, usaZenPrimo = false, contestoMcp = null) {
    const agentiPartecipanti = opinioni.map(o => `${o.agente || o.agente_id || 'sconosciuto'}(${o.modello || 'N/A'})`).join(', ');
    const sintesiOpinioni = opinioni.map((o, i) => `Agente ${i + 1} (${o.agente || o.agente_id}, ${o.modello || 'N/A'}, skill ${o.skill || 'nessuna'}): ${(o.opinione || o.piano || JSON.stringify(o)).slice(0, 300)}`).join(' | ');
    const canale = usaZenPrimo && opinioni.some(o => o.modello === ZEN_MODEL)
        ? 'nvidia-cinque-agenti-misto (1 Zen peso 3 + 4 Nemotron su harness distinti)'
        : 'nvidia-cinque-agenti (5 Nemotron)';
    const voto = votoPesatoCouncil(opinioni, usaZenPrimo);
    const zenOpinione = opinioni.find(o => o.agente_id === 1);
    const direttivaZen = (usaZenPrimo && zenOpinione) ? String(zenOpinione.raccomandazione || zenOpinione.piano || zenOpinione.opinione || '') : '';

    const violazioniMcp = validaDichiarazioniMcp(opinioni, contestoMcp);
    const mcpDichiarati = [...new Set(opinioni.flatMap(o => Array.isArray(o.mcp_dichiarati) ? o.mcp_dichiarati : []))];
    return {
        piano_council: opinioni.map(o => ({ agente_id: o.agente_id, harness: o.harness || null, canale: o.canale || null, skill: o.skill || null, peso: o.peso || 1, origine_piano: o.origine_piano || 'default-statica', fallback_usato: o.fallback_usato || null })),
        pesi: { zen: usaZenPrimo ? 3 : 1, nemotron: 1 },
        zen: { presente: !!usaZenPrimo, peso: usaZenPrimo ? 3 : 1, voto_decisivo: voto.voto_decisivo_zen, direttiva: direttivaZen || null },
        voto_pesato: voto,
        // Protezione delle minoranze (audit Council): le raccomandazioni diverse
        // dalla vincente non si perdono, restano allegate per escalation future.
        note_minoranza: opinioni.filter(o => (o.raccomandazione || '') && String(o.raccomandazione).slice(0, 120) !== voto.vincitore)
            .map(o => ({ agente_id: o.agente_id, agente: o.agente || null, raccomandazione: String(o.raccomandazione).slice(0, 300), peso: o.peso || 1 })),        mcp_amministrazione: {
            scelti_da_langgraph: contestoMcp ? contestoMcp.scelti : [],
            richiede_github: !!(contestoMcp && contestoMcp.richiede_github),
            dichiarati_dagli_agenti: mcpDichiarati,
            github_usato_da: opinioni.filter(o => o.github_usato === true).map(o => o.agente || o.agente_id),
            code_mode_dichiarato_da: opinioni.filter(o => o.code_mode === true).map(o => o.agente || o.agente_id),
            violazioni: violazioniMcp,
            regola_rispettata: violazioniMcp.length === 0
        },
        modello_zen: null,
        harness: 'nvidia-cinque-agenti',
        skills: opinioni.map(o => o.skill).filter(Boolean),
        repos: [],
        personalita: `${direttivaZen ? 'DIRETTIVA ZEN (vincolante, salvo prova contraria dei test): ' + direttivaZen + '. ' : ''}Council 5 agenti sequenziali (for..of await, zero parallelismo): ${agentiPartecipanti}. Task: ${task}. Ogni agente carica e dichiara la propria skill. ${canale}. MCP amministrazione scelti da LangGraph: ${(contestoMcp && contestoMcp.scelti || []).join(', ') || 'nessuno'}; GitHub quasi-obbligatorio=${!!(contestoMcp && contestoMcp.richiede_github)}; violazioni MCP amministrazione: ${violazioniMcp.length}. Anche il worker deve dichiarare gli MCP usati (GitHub quasi-obbligatorio per codice/ricerca) o il motivo del non uso, e usare Code Mode per comporre le chiamate.`,
        motivo: `Council misto 5 agenti sequenziali - sintesi unica di ${opinioni.length} pareri [canale: ${canale}]`,
        fallback_totale: false,
        agenti_nvidia: opinioni,
        ciclo_5_agenti: true,
        sintesi_opinioni: sintesiOpinioni,
        timestamp: new Date().toISOString()
    };
}

function validateDecision(decision, models, harnessRegistry) {
    if (!decision || typeof decision !== 'object') return false;
    
    // Canale nvidia-cinque-agenti: decisione sintetica del ciclo sequenziale
    // di 5 agenti NVIDIA Nemotron 120B (modello_zen: null, harness nvidia-cinque-agenti).
    // Coerente con l'output di sintesiUnicaCinqueAgenti: si accetta esplicitamente
    // senza imporre modelli/harness Zen, senza alterare gli altri canali.
    if (decision.ciclo_5_agenti === true && Array.isArray(decision.agenti_nvidia)) {
        return typeof decision.harness === 'string'
            && typeof decision.personalita === 'string'
            && typeof decision.motivo === 'string';
    }
    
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
        
        const karpathyBlock = `
---
PRINCIPI KARPATHY (applicare a questo task):
- Cambiamento minimo che risolve il problema (no over-engineering)
- Soluzioni semplici > eleganti
- Testa dopo ogni modifica, non dichiarare fatto senza prova
- Usa librerie esistenti prima di scrivere da zero
- Itera rapidamente: prova, verifica, aggiusta
- Se fallisce 2 volte, cambia strategia
- Code Mode per tutte le chiamate MCP (risparmia token)
- POLITICA GITHUB MCP: ricerca GitHub via MCP/Code Mode default per task di codice/implementazione/ricerca; non obbligatoria per task banali o conversazionali (es. "che giorno e' oggi").
- Lingua: rispondere sempre in italiano standard, salvo codice/identificatori/path/citazioni letterali.
- Chroma DB e Graphify sono le colonne portanti: interroga sempre`;

        const content = `# Personalità Worker: ${modello}

${personalita}
${karpathyBlock}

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
        const harnessRegistry = getHarnessRegistry();

        // Il Council e' SEMPRE 5 agenti sequenziali (for..of await, mai Promise.all).
        // Agente 1 = Zen se disponibile, altrimenti Nemotron; agenti 2-5 = Nemotron.
        const usaZen = await zenDisponibile();

        const contestoMcp = await preparaContestoMcpAmministrazione(task);
        const opinioni = await eseguiCicloCinqueAgentiNVIDIA(task, [], usaZen, contestoMcp, { abilitaCanaliEsterni: true });

        if (opinioni.length === 0) {
            throw new Error('Council 5 agenti: nessun agente ha restituito opinione');
        }

        const decision = sintesiUnicaCinqueAgenti(task, opinioni, [], harnessRegistry, usaZen, contestoMcp);

        const personalitaPath = writePersonalitaFile('council-sintesi', decision.personalita, task);

        return {
            ...decision,
            personalita_file: personalitaPath,
            fallback_totale: false
        };
    } catch (e) {
        const models = await getActiveModels().catch(() => []);

        return {
            harness: 'opencode',
            modello_zen: models[0]?.modello || null,
            fallback_totale: false,
            skills: [],
            repos: [],
            personalita: `Task: ${task}\nErrore amministratore: ${String(e).slice(0, 200)}`,
            motivo: `Errore amministratore: ${String(e).slice(0, 100)} - fallback deterministico [canale: fallback-db]`,
            personalita_file: null
        };
    }
}

module.exports = { decidiAmministratore, getActiveModels, getBestActiveModel, aggiornaEsitoModello, supervisioneAttiva, validateDecision, getHarnessRegistry, initSupervisioniTable, registraSupervisione, readAiderConfig, callNVIDIAAgent, eseguiCicloCinqueAgentiNVIDIA, sintesiUnicaCinqueAgenti, NVIDIA_AGENTI, taskRichiedeGithub, validaDichiarazioniMcp, bloccoMcpAmministrazione, preparaContestoMcpAmministrazione, switcherPreCouncil, pianoStaticoCouncil, canaliDisponibili, votoPesatoCouncil };