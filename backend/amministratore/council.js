const fs = require('fs');
const path = require('path');
const os = require('os');
const { spawn } = require('child_process');
const sqlite3 = require('sqlite3').verbose();
const crypto = require('crypto');
const { stimaToken, getModelWindow, deveCompattare, compatta, applyCompaction, registraCompattazione } = require('../harness/gestione_contesto');

const DB_PATH = '/Volumes/OMEGA_rw/LIA_NOTTE_2026-11-18/VAULT/amministratore.sqlite3';
const PERSONALITA_DIR = path.join(__dirname, 'personalita');
const DECISION_LOG = '/Volumes/OMEGA_rw/LIA_LOGS/decisions.jsonl';
const MAX_DOSSIER_TOKENS = 6000;
const MAX_CONCURRENT_SEGGI = 4;
const ZEN_TIMEOUT_MS = 120000;
const GIUDICE_MAX_GIORNO = parseInt(process.env.GIUDICE_MAX_GIORNO || '20', 10);

// --- Fallback NVIDIA Nemotron Super VL 3.5 120B (5 agenti sequenziali) ---
const NVIDIA_BASE = 'https://integrate.api.nvidia.com/v1';
const NEMOTRON_MODEL = 'nvidia/nemotron-3.5-super-vl-120b-a12b';
const NVIDIA_KEY_PATH = require('os').homedir() + '/.config/opencode/.nvidia_api_key';
const NEMOTRON_TIMEOUT_MS = 90000;
const NEMOTRON_AGENTI = 5;
const NEMOTRON_LOG = '/Volumes/OMEGA_rw/LIA_LOGS/nemotron_sequential.log';

const AGENTI_NEMOTRON = [
  {
    indice: 1,
    nome: 'Architetto (first-principles)',
    skill: 'system-design',
    lente: 'Scompone il problema in verità fondamentali, evita assunzioni, definisce confini e componenti',
    git: 'architetto-system',
    personalita: 'Pragmatico, privilegia la semplicità strutturale e la separazione delle responsabilità. Chiede: qual è il cambiamento minimo che risolve il problema?'
  },
  {
    indice: 2,
    nome: 'Sicurezza/Operatività (rischio-operativo)',
    skill: 'security-ops',
    lente: 'Valuta impatto produzione, rollback, osservabilità, on-call, surface di attacco',
    git: 'sicurezza-operativita',
    personalita: 'Cauto, guarda al post-deploy. Chiede: come si rollback? Cosa si monitora? Dove è la superficie di attacco? Cosa va in on-call?'
  },
  {
    indice: 3,
    nome: 'Semplicità/YAGNI (semplicita)',
    skill: 'minimalism',
    lente: 'Cerca la soluzione più semplice che funziona, evita over-engineering e astrazioni premature',
    git: 'semplicita-yagni',
    personalita: 'Essenziale, diffida della complessità aggiunta. Chiede: serve davvero? Si può togliere qualcosa? Quanto costa dopo 6 mesi?'
  },
  {
    indice: 4,
    nome: 'Attacco-premessa (attacco-premessa)',
    skill: 'critical-thinking',
    lente: 'Mette in discussione la premessa del task: serve davvero? Esiste alternativa radicale o architettura diversa?',
    git: 'attacco-premessa',
    personalita: 'Critico costruttivo, ribalta le assunzioni. Chiede: stiamo risolvendo il problema giusto? Esiste una strada più semplice o diversa da quella data per scontata?'
  },
  {
    indice: 5,
    nome: 'Tradeoff/Performance (tradeoff)',
    skill: 'performance-engineering',
    lente: 'Latency vs throughput, consistenza vs disponibilità, costo vs prestazioni, manutenibilità vs velocità',
    git: 'tradeoff-performance',
    personalita: 'Quantitativo, misura i costi. Chiede: $/request, $/GB, scaling lineare? Cosa si sacrifica (CAP)? Qual è il technical debt esplicito?'
  }
];

const LENTI_PER_TIPO = {
    architettura: [
        { nome: 'first-principles', desc: 'Scomponi il problema in verità fondamentali, evita assunzioni' },
        { nome: 'rischio-operativo', desc: 'Valuta impatto produzione, rollback, osservabilità, on-call' },
        { nome: 'semplicita', desc: 'Cerca la soluzione più semplice che funziona (YAGNI), evita over-engineering' },
        { nome: 'attacco-premessa', desc: 'Metti in discussione la premessa del task: serve davvero? Esiste alternativa radicale?' }
    ],
    debugging: [
        { nome: 'ipotesi-causa-radice', desc: 'Formula ipotesi falsificabili, cerca evidence contro non a favore' },
        { nome: 'bisect-minimo', desc: 'Isola il cambiamento minimo che riproduce il bug' },
        { nome: 'strumentazione', desc: 'Cosa manca nei log/metriche per diagnosticare senza indovinare?' },
        { nome: 'regressione-silenziosa', desc: 'Controlla se il bug era latente e cosa ha cambiato il trigger' }
    ],
    tradeoff: [
        { nome: 'latency-vs-throughput', desc: 'Ottimizzi per latenza coda o throughput picco? Quantifica entrambi' },
        { nome: 'consistenza-vs-disponibilita', desc: 'CAP theorem: cosa sacrifichi? Strong/eventual consistency, read/write availability' },
        { nome: 'costo-vs-prestazioni', desc: '$/request, $/GB, scaling lineare? Mostra numeri' },
        { nome: 'manutenibilita-vs-velocita', desc: 'Technical debt esplicito: quanto costa dopo 6 mesi?' }
    ]
};

function getActiveModelsWithRotation() {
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
            LIMIT 8
        `;

        db.all(query, [], (err, rows) => {
            db.close();
            if (err) return reject(err);
            const models = rows.map(r => ({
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
            }));
            resolve(models);
        });
    });
}

function selectSeggi(models, tipoDomanda, count = 4) {
    const lenti = LENTI_PER_TIPO[tipoDomanda] || LENTI_PER_TIPO.architettura;
    const seggi = [];
    const used = new Set();
    const maxSeggi = Math.min(count, models.length, lenti.length);
    
    for (let i = 0; i < maxSeggi; i++) {
        let idx = i % models.length;
        while (used.has(models[idx].modello) && used.size < models.length) {
            idx = (idx + 1) % models.length;
        }
        if (used.has(models[idx].modello)) break;
        used.add(models[idx].modello);
        seggi.push({
            modello: models[idx].modello,
            lente: lenti[i % lenti.length],
            personalita: models[idx].personalita
        });
    }
    return seggi;
}

function buildStage1Prompt({ domanda, contesto, seggio, index, total }) {
    const lente = seggio.lente;
    const personalita = seggio.personalita || {};
    
    return `Sei il Seggio ${index + 1} di ${total} del Council Zen. La tua lente: **${lente.nome}** — ${lente.desc}

PUNTI FORZA: ${personalita.punti_forza || 'N/A'}
PUNTI DEBOLI: ${personalita.punti_deboli || 'N/A'}
TASK IDEALI: ${personalita.task_ideali || 'N/A'}
NOTE: ${personalita.note || 'N/A'}

DOMANDA (verbatim, identica per tutti i seggi):
${domanda}

CONTESTO:
${contesto || 'Nessuno'}

Rispondi con la tua analisi completa. NON sai degli altri seggi. NON firmare con il nome del modello.
Massimo 1500 token.`;
}

async function callZenModel(modelName, prompt) {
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
                resolve({ success: false, error: 'timeout', response: '' });
            }
        }, ZEN_TIMEOUT_MS);

        child.stdout.on('data', (d) => { stdoutBuf += d.toString(); });
        child.stderr.on('data', (d) => { stderrBuf += d.toString(); });

        child.on('close', (code) => {
            if (settled) return;
            settled = true;
            clearTimeout(timeout);

            if (code !== 0) {
                const errorMsg = stderrBuf.trim() || stdoutBuf.trim() || `exit code ${code}`;
                resolve({ success: false, error: errorMsg, response: '' });
                return;
            }

            const output = (stdoutBuf + '\n' + stderrBuf).trim();
            if (!output) {
                resolve({ success: false, error: 'empty output', response: '' });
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
                            resolve({ success: true, response: parsed.part.text.trim() });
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
                        resolve({ success: true, response: parsed.part.text.trim() });
                        return;
                    }
                } catch {}
            }

            resolve({ success: true, response: output });
        });

        child.on('error', () => {
            if (!settled) {
                settled = true;
                clearTimeout(timeout);
                resolve({ success: false, error: 'spawn error', response: '' });
            }
        });
    });
}

function anonymizeResponses(responses) {
    return responses.map((r, i) => ({
        label: String.fromCharCode(65 + i),
        content: r.response,
        success: r.success,
        error: r.error
    }));
}

function buildStage2Prompt({ domanda, anonymizedResponses }) {
    const responsesText = anonymizedResponses.map(r => 
        `RESPONSE ${r.label}:\n${r.content}\n`
    ).join('\n---\n\n');

    return `Sei un valutatore neutro del Council Zen. Hai ricevuto ${anonymizedResponses.length} risposte ANONIME alla stessa domanda.
NON conosci i modelli, NON conosci i seggi, vedi solo Response A, B, C...

DOMANDA ORIGINALE:
${domanda}

RISPOSTE ANONIMIZZATE:
${responsesText}

Ranking: ordina le risposte dalla migliore (1) alla peggiore (${anonymizedResponses.length}).
Criteri: correttezza, completezza, aderienza alla lente assegnata, actionability.
Ignora errori di timeout/fallimento tecnico (segnalati come error), valuta solo il contenuto.

Rispondi SOLO con JSON valido:
{
  "ranking": ["A", "B", "C"],
  "giustificazioni": { "A": "breve", "B": "breve", "C": "breve" }
}`;
}

async function callRankingModel(modelName, prompt) {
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
        }, ZEN_TIMEOUT_MS);

        child.stdout.on('data', (d) => { stdoutBuf += d.toString(); });
        child.stderr.on('data', (d) => { stderrBuf += d.toString(); });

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
                        if (parsed.type === 'text' && parsed.part && parsed.part.text) {
                            let innerText = parsed.part.text.trim();
                            if (innerText.startsWith('```json')) {
                                innerText = innerText.replace(/^```json\s*/, '').replace(/\s*```$/, '');
                            } else if (innerText.startsWith('```')) {
                                innerText = innerText.replace(/^```\s*/, '').replace(/\s*```$/, '');
                            }
                            try {
                                const innerParsed = JSON.parse(innerText);
                                if (innerParsed && innerParsed.ranking) {
                                    resolve(innerParsed);
                                    return;
                                }
                            } catch {}
                        }
                        if (parsed.ranking) {
                            resolve(parsed);
                            return;
                        }
                    }
                } catch {}
            }

            const match = output.match(/\{[\s\S]*\}/);
            if (match) {
                try {
                    const parsed = JSON.parse(match[0]);
                    if (parsed && parsed.ranking) {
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

function calculateConsensus(rankings, numSeggi) {
    if (!rankings || rankings.length === 0) return 0;
    if (numSeggi <= 1) return 1;
    
    const positionScores = {};
    for (const ranking of rankings) {
        if (!ranking || !ranking.ranking) continue;
        ranking.ranking.forEach((label, pos) => {
            if (!positionScores[label]) positionScores[label] = [];
            positionScores[label].push(pos);
        });
    }

    let agreements = 0;
    let totalPairs = 0;
    const labels = Object.keys(positionScores);
    
    for (let i = 0; i < labels.length; i++) {
        for (let j = i + 1; j < labels.length; j++) {
            const pos1 = positionScores[labels[i]];
            const pos2 = positionScores[labels[j]];
            const minLen = Math.min(pos1.length, pos2.length);
            for (let k = 0; k < minLen; k++) {
                totalPairs++;
                if (pos1[k] === pos2[k]) agreements++;
            }
        }
    }
    
    return totalPairs > 0 ? agreements / totalPairs : 0;
}

function truncateToTokenLimit(text, maxTokens) {
    const approxCharsPerToken = 3.5;
    const maxChars = maxTokens * approxCharsPerToken;
    if (text.length <= maxChars) return text;
    return text.slice(0, maxChars) + '\n\n[TRONCATO per limite token]';
}

async function compactContextForCouncil(contesto, modelName, taskLabel) {
    if (!contesto || typeof contesto !== 'string') return contesto;

    const cronologia = [{ ruolo: 'user', contenuto: contesto }];
    const tokenStimati = stimaToken(contesto);
    const finestraModello = await getModelWindow(modelName);

    if (!deveCompattare({ tokenStimati, finestraModello })) {
        return contesto;
    }

    const compactionResult = await compatta({ cronologia, mantieniUltimi: 1, modelloCompattatore: null });
    const newCronologia = applyCompaction(cronologia, compactionResult);

    const tokenDopo = stimaToken(newCronologia.map(m => m.contenuto).join('\n'));
    await registraCompattazione({
        task: taskLabel,
        tokenPrima: tokenStimati,
        tokenDopo,
        modelloCompattatore: 'council-auto',
        fallbackMeccanico: compactionResult.riassunto?.errori_aperti?.some(e => e.includes('fallback meccanico')) || false,
        cronologiaLength: 1
    }).catch(e => console.error('[council] registraCompattazione failed:', e.message));

    return newCronologia.map(m => m.contenuto).join('\n');
}

function buildDossier({ domanda, contesto, tipoDomanda, responses, rankings, consenso, tier0Facts }) {
    const anonymized = anonymizeResponses(responses);
    const posizioni = anonymized.map(r => ({
        seggio: r.label,
        lente: r.lente || 'N/A',
        successo: r.success,
        errore: r.error,
        anteprima: r.content.slice(0, 200) + (r.content.length > 200 ? '...' : '')
    }));

    const rankingFinal = rankings[0]?.ranking || anonymized.map(r => r.label);

    let dossier = `DOSSIER COUNCIL ZEN\n`;
    dossier += `====================\n\n`;
    dossier += `DOMANDA: ${domanda}\n\n`;
    dossier += `TIPO: ${tipoDomanda}\n`;
    dossier += `CONTESTO: ${contesto || 'Nessuno'}\n\n`;
    
    if (tier0Facts) {
        dossier += `FATTI TIER 0 (gate deterministici):\n${tier0Facts}\n\n`;
    }

    dossier += `POSIZIONI SEGGI:\n`;
    for (const p of posizioni) {
        dossier += `- Seggio ${p.seggio} (${p.lente}): ${p.successo ? 'OK' : 'ERRORE: ' + p.errore}\n  ${p.anteprima}\n\n`;
    }

    dossier += `RANKING CONSENSO (${(consenso * 100).toFixed(1)}%):\n`;
    rankingFinal.forEach((label, i) => {
        dossier += `${i + 1}. Response ${label}\n`;
    });
    dossier += `\n`;

    if (rankings[0]?.giustificazioni) {
        dossier += `GIUSTIFICAZIONI:\n`;
        for (const [label, g] of Object.entries(rankings[0].giustificazioni)) {
            dossier += `- ${label}: ${g}\n`;
        }
    }

    const fullResponsesText = responses.map((r, i) => 
        `--- FULL RESPONSE ${String.fromCharCode(65 + i)} ---\n${r.response || ''}\n`
    ).join('\n');
    dossier += `\n--- FULL RESPONSES (for token counting) ---\n${fullResponsesText}`;

    return truncateToTokenLimit(dossier, MAX_DOSSIER_TOKENS);
}

async function callNvidiaFallback(prompt) {
    try {
        const aiderConfig = require('./amministratore.js').readAiderConfig ? 
            require('./amministratore.js').readAiderConfig() : { base: null, key: null, model: null };
        
        const { base, key, model } = aiderConfig;
        if (!base || !key || !model) return null;

        const body = JSON.stringify({
            model: model.replace('openai/', ''),
            messages: [{ role: 'user', content: prompt }],
            max_tokens: 2000,
            temperature: 0,
            stream: false
        });

        const url = new URL(base);
        url.pathname = '/chat/completions';

        const controller = new AbortController();
        const timeout = setTimeout(() => controller.abort(), 60000);

        const res = await fetch(url.toString(), {
            method: 'POST',
            headers: { 'Authorization': `Bearer ${key}`, 'Content-Type': 'application/json' },
            body,
            signal: controller.signal
        });
        clearTimeout(timeout);

        if (!res.ok) return null;
        const data = await res.json();
        return data?.choices?.[0]?.message?.content?.trim() || null;
    } catch {
        return null;
    }
}

function readNvidiaKey() {
    try {
        return require('fs').readFileSync(NVIDIA_KEY_PATH, 'utf8').trim();
    } catch {
        return process.env.NVIDIA_API_KEY || '';
    }
}

async function callNemotronApi(prompt) {
    try {
        const key = readNvidiaKey();
        if (!key) return null;
        const body = JSON.stringify({
            model: NEMOTRON_MODEL,
            messages: [{ role: 'user', content: prompt }],
            max_tokens: 1500,
            temperature: 0.2,
            stream: false
        });
        const controller = new AbortController();
        const timeout = setTimeout(() => controller.abort(), NEMOTRON_TIMEOUT_MS);
        const res = await fetch(NVIDIA_BASE + '/chat/completions', {
            method: 'POST',
            headers: { 'Authorization': `Bearer ${key}`, 'Content-Type': 'application/json' },
            body,
            signal: controller.signal
        });
        clearTimeout(timeout);
        if (!res.ok) return null;
        const data = await res.json();
        const msg = data?.choices?.[0]?.message || {};
        const content = (msg.content || msg.reasoning_content || '').trim();
        return content || null;
    } catch {
        return null;
    }
}

function appendNemotronLog(msg) {
    try {
        const dir = require('path').dirname(NEMOTRON_LOG);
        if (!require('fs').existsSync(dir)) {
            require('fs').mkdirSync(dir, { recursive: true });
        }
        require('fs').appendFileSync(NEMOTRON_LOG, new Date().toISOString() + ' ' + msg + '\n', 'utf8');
    } catch {}
}

async function raccogliFattiGraphifyChroma() {
    const fatti = { graphify: null, chroma: [] };
    try {
        const graphPath = '/Users/apple/Desktop/LIA/graphify-out/graph.json';
        const raw = require('fs').readFileSync(graphPath, 'utf8');
        const graph = JSON.parse(raw);
        fatti.graphify = {
            nodi: Array.isArray(graph.nodes) ? graph.nodes.length : 0,
            archi: Array.isArray(graph.links) ? graph.links.length : (Array.isArray(graph.edges) ? graph.edges.length : 0)
        };
    } catch (e) {
        fatti.graphify = { errore: String((e && e.message) || e).slice(0, 200) };
    }
    const stores = [
        { store: 'vault', path: '/Users/apple/Desktop/LIA/database_vault/chroma/chroma.sqlite3' },
        { store: 'sessions', path: '/Users/apple/Desktop/LIA/database_sessions/chroma/chroma.sqlite3' },
        { store: 'skills', path: '/Users/apple/Desktop/LIA/database_skills/chroma/chroma.sqlite3' },
        { store: 'scripts', path: '/Users/apple/Desktop/LIA/database_scripts/chroma/chroma.sqlite3' }
    ];
    for (const s of stores) {
        let entry = { store: s.store, disponibile: false, collezioni: 0, documenti: 0 };
        try {
            if (require('fs').existsSync(s.path)) {
                const db = new sqlite3.Database(s.path, sqlite3.OPEN_READONLY);
                const cols = await new Promise((resolve, reject) => {
                    db.all(`SELECT c.name, COUNT(DISTINCT e.id) as cnt FROM collections c LEFT JOIN segments s ON s.collection = c.id AND s.scope = 'METADATA' LEFT JOIN embeddings e ON e.segment_id = s.id GROUP BY c.id ORDER BY c.name`, [], (err, rows) => {
                        db.close();
                        if (err) return reject(err);
                        resolve(rows);
                    });
                });
                entry.disponibile = true;
                let documenti = 0;
                for (const c of cols || []) {
                    entry.collezioni++;
                    documenti += parseInt(c.cnt || 0, 10);
                }
                entry.documenti = documenti;
            }
        } catch (e) {
            entry.errore = String((e && e.message) || e).slice(0, 200);
        }
        fatti.chroma.push(entry);
    }
    return fatti;
}

function buildNemotronPrompt({ domanda, contesto, agente, indice, totale, fatti }) {
    const gf = fatti.graphify || {};
    const gfTxt = gf.errore
        ? `Graphify: non disponibile (${gf.errore})`
        : `Graphify: grafo presente con ${gf.nodi || 0} nodi e ${gf.archi || 0} archi`;
    const chTxt = (fatti.chroma || []).map(c => `Chroma [${c.store}]: ${c.disponibile ? c.collezioni + ' collezioni, ' + c.documenti + ' documenti' : 'NON disponibile' + (c.errore ? ' (' + c.errore + ')' : '')}`).join('; ') || 'Chroma: nessun store trovato';

    return `Sei l'Agente ${indice}/${totale} del Council Nemotron (fallback NVIDIA, OpenCode Zen in rate limit).
IDENTITA': ${agente.nome}
SKILL: ${agente.skill}
GIT/PERSONALITA: ${agente.git} — ${agente.personalita}
LENTE ASSEGNATA: ${agente.lente}

METODO KARPATHY (applica in quest'ordine, una fase alla volta):
1) PIANO: definisci l'obiettivo e il cambiamento minimo che risolve il problema (no over-engineering).
2) VERIFICA Graphify/Chroma: usa i fatti sotto per confermare/smentire assunzioni sul codice e sulla memoria LIA.
3) CONFRONTO: confronta almeno due opzioni (es. soluzione proposta vs alternativa radicale) e scegli.

CONTESTO STAGE 0 (fatti reali, sola lettura, non inventare):
- ${gfTxt}
- ${chTxt}
- Contesto task: ${contesto || 'Nessuno'}

DOMANDA (verbatim, identica per tutti gli agenti):
${domanda}

VINCOLO: rispondi SOLO come questo agente, con la tua lente e personalita'. Non citare gli altri agenti. Massimo 1200 token. Output: analisi testuale libera (no JSON richiesto in questa fase).`;
}

function buildSintesiPrompt({ domanda, risposte }) {
    const righe = risposte.map(r => {
        const corpo = r.risposta || '(nessuna risposta / errore)';
        return `--- Agente ${r.indice}/5 (${r.agente}, successo=${r.successo}) ---\n${corpo}\n`;
    }).join('\n');
    return `Sei il sintetizzatore finale del Council Nemotron (fallback NVIDIA, 5 agenti ragionati SEQUENZIALMENTE, uno alla volta).

Hai ricevuto 5 analisi, ciascuna prodotta da un agente diverso con skill/git/personalita' distinta (architetto, sicurezza/operativita, semplicita/YAGNI, attacco-premessa, tradeoff/performance). Ognuna applica il metodo Karpathy (piano -> verifica Graphify/Chroma -> confronto).

DOMANDA ORIGINALE:
${domanda}

ANALISI DEI 5 AGENTI (in ordine sequenziale di produzione):
${righe}

COMPITO: produci UNA sintesi finale unica che:
1) riconverga i punti di convergenza tra i 5 agenti;
2) evidenzi le divergenze e le tensioni tra le lenti;
3) scelga una direzione di risoluzione (con cambiamento minimo, no over-engineering);
4) indichi i prossimi passi concreti e verificabili.

Non elencare semplicemente le 5 risposte: fondile in una voce sola e coerente. Output: sintesi testuale libera.`;
}

async function consiglioNemotronFallback({ domanda, contesto = '' }) {
    appendNemotronLog('[nemotron-seq] AVVIO fallback 5 agenti sequenziali per domanda: ' + domanda.slice(0, 120));
    const fatti = await raccogliFattiGraphifyChroma();
    appendNemotronLog('[nemotron-seq] fatti Graphify/Chroma raccolti: graph=' + JSON.stringify(fatti.graphify) + ' chroma=' + JSON.stringify(fatti.chroma));

    const risposte = [];
    // VINCOLO ASSOLUTO: esecuzione STRETTAMENTE SEQUENZIALE, un await alla volta, mai Promise.all.
    for (let i = 0; i < NEMOTRON_AGENTI; i++) {
        const agente = AGENTI_NEMOTRON[i];
        const start = Date.now();
        appendNemotronLog(`[nemotron-seq] Agente ${i + 1}/5 INIZIO ${agente.nome}`);
        const prompt = buildNemotronPrompt({ domanda, contesto, agente, indice: i + 1, totale: NEMOTRON_AGENTI, fatti });
        const risposta = await callNemotronApi(prompt); // UNA chiamata alla volta, attenduta prima della successiva
        const end = Date.now();
        appendNemotronLog(`[nemotron-seq] Agente ${i + 1}/5 FINE ${agente.nome} durataMs=${end - start} successo=${!!risposta}`);
        risposte.push({
            indice: i + 1,
            agente: agente.nome,
            skill: agente.skill,
            git: agente.git,
            lente: agente.lente,
            risposta,
            successo: !!risposta,
            durataMs: end - start
        });
    }

    // Sintesi finale (sesta chiamata, anch'essa sequenziale e singola)
    const startSintesi = Date.now();
    appendNemotronLog('[nemotron-seq] SINTESI INIZIO');
    const sintesi = await callNemotronApi(buildSintesiPrompt({ domanda, risposte }));
    const endSintesi = Date.now();
    appendNemotronLog(`[nemotron-seq] SINTESI FINE durataMs=${endSintesi - startSintesi} successo=${!!sintesi}`);

    const ok = risposte.every(r => r.successo) && !!sintesi;
    appendNemotronLog(`[nemotron-seq] FALLBACK COMPLETATO ok=${ok}`);

    return {
        posizioni: risposte,
        sintesi,
        consenso: ok ? 1 : null,
        errore: ok ? null : 'Alcuni agenti Nemotron o la sintesi non hanno prodotto risposta',
        fallback: 'nvidia-nemotron-5-agenti-sequenziali',
        modello: NEMOTRON_MODEL
    };
}

async function consiglioZen({ domanda, contesto = '', tipoDomanda = 'architettura', tier0Facts = null }) {
    const models = await getActiveModelsWithRotation();

    let contestoPerCouncil = contesto;
    if (contesto && models.length > 0) {
        const modelForContext = models[0].modello;
        contestoPerCouncil = await compactContextForCouncil(contesto, modelForContext, `council:${tipoDomanda}:${domanda.slice(0, 100)}`);
    }
    
    if (models.length === 0) {
        const nemotron = await consiglioNemotronFallback({ domanda, contesto: contestoPerCouncil });
        if (nemotron.sintesi) {
            return {
                posizioni: nemotron.posizioni.map(p => ({
                    seggio: 'Nemotron ' + p.indice + '/5',
                    lente: p.lente,
                    modello: NEMOTRON_MODEL,
                    successo: p.successo,
                    errore: p.successo ? null : 'agente Nemotron senza risposta',
                    anteprima: (p.risposta || '').slice(0, 200) + ((p.risposta && p.risposta.length > 200) ? '...' : '')
                })),
                ranking: [],
                consenso: nemotron.consenso,
                dossier: `FALLBACK NVIDIA NEMOTRON (5 agenti sequenziali):\n${nemotron.sintesi || ''}`,
                errore: null
            };
        }
        const nvidiaPrompt = `Sei un esperto architetto. Rispondi a: ${domanda}\nContesto: ${contestoPerCouncil}`;
        const fallback = await callNvidiaFallback(nvidiaPrompt);
        if (fallback) {
            return {
                posizioni: [],
                ranking: [],
                consenso: null,
                dossier: `FALLBACK NVIDIA: ${fallback}`,
                errore: 'Nessun modello Zen attivo, fallback Nemotron non riusato, usato NVIDIA singolo'
            };
        }
        return {
            posizioni: [],
            ranking: [],
            consenso: null,
            dossier: '',
            errore: 'Nessun modello Zen attivo, fallback Nemotron e NVIDIA non disponibili'
        };
    }

    const seggi = selectSeggi(models, tipoDomanda, Math.min(4, models.length));
    
    const stage1Promises = seggi.map((seggio, i) => {
        const prompt = buildStage1Prompt({ domanda, contesto: contestoPerCouncil, seggio, index: i, total: seggi.length });
        return callZenModel(seggio.modello, prompt).then(r => ({ ...r, seggio, lente: seggio.lente }));
    });

    const stage1Results = await Promise.all(stage1Promises);
    
    const successfulResponses = stage1Results.filter(r => r.success && r.response);
    if (successfulResponses.length === 0) {
        const nemotron = await consiglioNemotronFallback({ domanda, contesto: contestoPerCouncil });
        if (nemotron.sintesi) {
            return {
                posizioni: stage1Results.map(r => ({
                    seggio: r.seggio?.lente?.nome || 'N/A',
                    modello: r.seggio?.modello,
                    successo: false,
                    errore: r.error,
                    anteprima: ''
                })).concat(nemotron.posizioni.map(p => ({
                    seggio: 'Nemotron ' + p.indice + '/5',
                    lente: p.lente,
                    modello: NEMOTRON_MODEL,
                    successo: p.successo,
                    errore: p.successo ? null : 'agente Nemotron senza risposta',
                    anteprima: (p.risposta || '').slice(0, 200) + ((p.risposta && p.risposta.length > 200) ? '...' : '')
                }))),
                ranking: [],
                consenso: nemotron.consenso,
                dossier: `Tutti i modelli Zen falliti. FALLBACK NVIDIA NEMOTRON (5 agenti sequenziali):\n${nemotron.sintesi || ''}`,
                errore: 'Tutti i modelli Zen falliti, usato fallback Nemotron sequenziale'
            };
        }
        const nvidiaPrompt = `Sei un esperto architetto. Rispondi a: ${domanda}\nContesto: ${contestoPerCouncil}`;
        const fallback = await callNvidiaFallback(nvidiaPrompt);
        if (fallback) {
            return {
                posizioni: stage1Results.map(r => ({ seggio: r.seggio?.lente?.nome || 'N/A', successo: false, errore: r.error })),
                ranking: [],
                consenso: null,
                dossier: `FALLBACK NVIDIA (tutti Zen falliti): ${fallback}`,
                errore: 'Tutti i modelli Zen falliti, usato fallback NVIDIA'
            };
        }
        return {
            posizioni: stage1Results.map(r => ({ seggio: r.seggio?.lente?.nome || 'N/A', successo: false, errore: r.error })),
            ranking: [],
            consenso: null,
            dossier: '',
            errore: 'Tutti i modelli Zen falliti e fallback NVIDIA non disponibile'
        };
    }

    const anonymized = anonymizeResponses(successfulResponses);
    const stage2Prompt = buildStage2Prompt({ domanda, anonymizedResponses: anonymized });
    
    const rankingModel = successfulResponses[0]?.seggio?.modello || models[0]?.modello;
    const rankingResult = await callRankingModel(rankingModel, stage2Prompt);
    
    const rankings = rankingResult ? [rankingResult] : [];
    const consenso = calculateConsensus(rankings, seggi.length);
    const rankingFinal = rankingResult?.ranking || anonymized.map(r => r.label);

    const posizioni = stage1Results.map((r, i) => ({
        seggio: String.fromCharCode(65 + i),
        lente: r.lente?.nome || 'N/A',
        modello: r.seggio?.modello,
        successo: r.success,
        errore: r.error,
        anteprima: r.response?.slice(0, 200) + (r.response && r.response.length > 200 ? '...' : '')
    }));

    const dossier = buildDossier({ domanda, contesto: contestoPerCouncil, tipoDomanda, responses: stage1Results, rankings, consenso, tier0Facts });

    return {
        posizioni,
        ranking: rankingFinal,
        consenso,
        dossier,
        errore: successfulResponses.length < seggi.length ? `${seggi.length - successfulResponses.length} seggi falliti` : null
    };
}

async function countGiudiceToday() {
    return new Promise((resolve, reject) => {
        const db = new sqlite3.Database(DB_PATH, sqlite3.OPEN_READONLY, (err) => {
            if (err) return reject(err);
        });
        const today = new Date().toISOString().slice(0, 10);
        const query = `SELECT COUNT(*) as count FROM supervisioni WHERE tier = 'giudice' AND date(timestamp) = ?`;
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
                motivo: `Budget giornaliero esaurito (${todayCount}/${GIUDICE_MAX_GIORNO}), stakes alta ignorata`,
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
                    motivo: `Budget giornaliero esaurito (${todayCount}/${GIUDICE_MAX_GIORNO}), audit 10% ignorato`,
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

async function initSupervisioniTableExtended() {
    return new Promise((resolve, reject) => {
        const db = new sqlite3.Database(DB_PATH, (err) => {
            if (err) return reject(err);
        });

        const checkQuery = `PRAGMA table_info(supervisioni)`;
        db.all(checkQuery, [], (err, columns) => {
            if (err) { db.close(); return reject(err); }
            
            const hasTier = columns.some(c => c.name === 'tier');
            const hasTokens = columns.some(c => c.name === 'token_stimati');
            const hasEsitoFinale = columns.some(c => c.name === 'esito_finale');

            if (hasTier && hasTokens && hasEsitoFinale) {
                db.close();
                return resolve({ altered: false });
            }

            const alterQueries = [];
            if (!hasTier) alterQueries.push(`ALTER TABLE supervisioni ADD COLUMN tier TEXT DEFAULT 'supervisione'`);
            if (!hasTokens) alterQueries.push(`ALTER TABLE supervisioni ADD COLUMN token_stimati INTEGER DEFAULT 0`);
            if (!hasEsitoFinale) alterQueries.push(`ALTER TABLE supervisioni ADD COLUMN esito_finale TEXT`);

            let completed = 0;
            const runNext = () => {
                if (completed >= alterQueries.length) {
                    db.close();
                    return resolve({ altered: true });
                }
                db.run(alterQueries[completed], [], (err) => {
                    completed++;
                    if (err) console.error('[council] ALTER failed:', err.message);
                    runNext();
                });
            };
            runNext();
        });
    });
}

function appendDecisionLogExtended(entry) {
    try {
        const dir = path.dirname(DECISION_LOG);
        if (!fs.existsSync(dir)) {
            fs.mkdirSync(dir, { recursive: true });
        }
        fs.appendFileSync(DECISION_LOG, JSON.stringify(entry) + '\n', 'utf8');
    } catch (e) {
        console.error('[council] write decisions log failed:', String((e && e.message) || e).slice(0, 200));
    }
}

async function registraDecisioneCouncil({ domanda, tipoDomanda, posizioni, ranking, consenso, dossier, tier0Facts, id }) {
    await initSupervisioniTableExtended();
    
    const logEntry = {
        timestamp: new Date().toISOString(),
        id,
        type: 'council',
        tier: 'council',
        domanda: domanda.slice(0, 500),
        tipoDomanda,
        posizioni: posizioni.length,
        ranking,
        consenso,
        token_stimati: Math.ceil(dossier.length / 3.5),
        esito_finale: 'council'
    };
    
    appendDecisionLogExtended(logEntry);
    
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
            `council:${tipoDomanda}:${domanda.slice(0, 200)}`,
            'completato',
            'consiglio_zen',
            `consenso ${(consenso * 100).toFixed(1)}%`,
            'N/A', 'N/A', 'N/A', 'N/A',
            0, now, 'council', logEntry.token_stimati, 'council'
        ], function(err) {
            db.close();
            if (err) return reject(err);
            resolve({ id: this.lastID });
        });
    });
}

async function registraDecisioneGiudice({ dossier, decisione, motivo, ribaltaCouncil, id }) {
    await initSupervisioniTableExtended();
    
    const logEntry = {
        timestamp: new Date().toISOString(),
        id,
        type: 'giudice',
        tier: 'giudice',
        decisione: decisione?.slice(0, 500) || 'null',
        motivo: motivo?.slice(0, 200) || '',
        ribalta_council: ribaltaCouncil || false,
        token_stimati: Math.ceil((dossier?.length || 0) / 3.5),
        esito_finale: 'giudice'
    };
    
    appendDecisionLogExtended(logEntry);
    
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
            `giudice:${id}`,
            decisione ? 'deciso' : 'fallito',
            'giudice',
            motivo?.slice(0, 500) || 'nessun motivo',
            'council', 'council', 'giudice', 'nemotron',
            0, now, 'giudice', logEntry.token_stimati, 'giudice'
        ], function(err) {
            db.close();
            if (err) return reject(err);
            resolve({ id: this.lastID });
        });
    });
}

module.exports = {
    consiglioZen,
    consiglioNemotronFallback,
    callNemotronApi,
    readNvidiaKey,
    raccogliFattiGraphifyChroma,
    buildNemotronPrompt,
    buildSintesiPrompt,
    deveCoinvolgereGiudice,
    deveCoinvolgereGiudiceAsync,
    initSupervisioniTableExtended,
    registraDecisioneCouncil,
    registraDecisioneGiudice,
    countGiudiceToday,
    LENTI_PER_TIPO,
    MAX_DOSSIER_TOKENS,
    GIUDICE_MAX_GIORNO,
    AGENTI_NEMOTRON,
    NEMOTRON_MODEL
};