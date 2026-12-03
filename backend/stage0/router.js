/** Stage 0 Router - Pure functions + Express handler */
const { spawn } = require('child_process');
const path = require('path');
const fs = require('fs');

const PY_BRIDGE = '/Users/apple/Desktop/LIA/.venv/bin/python';
const QUERY_VAULT = '/Users/apple/Desktop/LIA/backend/stage0/query_vault.py';
const GRAFO_PATH = '/Volumes/OMEGA_rw/LIA_NOTTE_2026-11-18/VAULT/grafo.json';
const LESSICO_PATH = '/Volumes/OMEGA_rw/LIA_NOTTE_2026-11-18/VAULT/lessico.json';
const PAROLE_CHIAVE_PATH = '/Volumes/OMEGA_rw/LIA_NOTTE_2026-11-18/VAULT/parole_chiave.jsonl';
const BRIDGE_TIMEOUT_MS = 90000;
const BRIDGE_MAX_RETRIES = 3;
const BRIDGE_BASE_DELAY_MS = 1000;
const BRIDGE_MAX_DELAY_MS = 8000;

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const backoffDelay = (attempt) => {
    const raw = Math.min(BRIDGE_BASE_DELAY_MS * Math.pow(2, attempt), BRIDGE_MAX_DELAY_MS);
    return raw + Math.floor(Math.random() * raw * 0.5); // jitter fino al 50%
};

function computeEmpiricalProbability(sessioniSimili) {
    let successi = 0, falliti = 0, parziali = 0;
    for (const s of sessioniSimili) {
        const esito = (s.esito || '').toLowerCase();
        if (esito === 'successo') successi++;
        else if (esito === 'fallito') falliti++;
        else if (esito === 'parziale') parziali++;
    }
    const n = successi + falliti;
    if (n < 8) {
        return { probabilita: null, n, successi, falliti, parziali, intervallo: [null, null] };
    }
    const p = successi / n;
    const z = 1.96;
    const denom = 1 + z * z / n;
    const centre = (p + z * z / (2 * n)) / denom;
    const half = (z * Math.sqrt(p * (1 - p) / n + z * z / (4 * n * n))) / denom;
    const lo = Math.max(0, centre - half);
    const hi = Math.min(1, centre + half);
    return { probabilita: p, n, successi, falliti, parziali, intervallo: [lo, hi] };
}

function recallLexicon(prompt, paroleChiave) {
    if (!paroleChiave || typeof paroleChiave !== 'object') return [];
    const words = new Set(prompt.toLowerCase().match(/[a-zàèéìòù][a-zàèéìòù'_-]{2,}/gi) || []);
    const results = [];
    for (const w of words) {
        const entry = paroleChiave[w];
        if (!entry) continue;
        const logOdds = entry.log_odds;
        if (!logOdds && (entry.freq || 0) < 500) continue;
        let verso = 'neutra';
        if (logOdds > 0.2) verso = 'successo';
        else if (logOdds < -0.2) verso = 'fallito';
        results.push({ parola: w, log_odds: logOdds, verso, freq: entry.freq });
    }
    return results;
}

function recallGraph(prompt, grafo) {
    if (!grafo || !Array.isArray(grafo.nodes) || !Array.isArray(grafo.edges)) {
        return { archi_per_relazione: {}, esiti_vicini: {} };
    }
    const words = new Set(prompt.toLowerCase().match(/[a-zàèéìòù][a-zàèéìòù'_-]{2,}/gi) || []);
    const seedNodes = new Set();
    for (const node of grafo.nodes) {
        if (node.type === 'parola' && words.has(node.label.toLowerCase())) {
            seedNodes.add(node.id);
        }
    }
    const hop1 = new Set(seedNodes);
    for (const edge of grafo.edges) {
        if (seedNodes.has(edge.source)) hop1.add(edge.target);
        if (seedNodes.has(edge.target)) hop1.add(edge.source);
    }
    const hop2 = new Set(hop1);
    for (const edge of grafo.edges) {
        if (hop1.has(edge.source)) hop2.add(edge.target);
        if (hop1.has(edge.target)) hop2.add(edge.source);
    }
    const archiPerRelazione = {};
    const esitiVicini = {};
    for (const edge of grafo.edges) {
        if (hop2.has(edge.source) || hop2.has(edge.target)) {
            archiPerRelazione[edge.relation] = (archiPerRelazione[edge.relation] || 0) + 1;
        }
        if (edge.relation === 'esito' && hop2.has(edge.source)) {
            const esito = edge.target.replace('esito:', '');
            esitiVicini[esito] = (esitiVicini[esito] || 0) + 1;
        }
    }
    return { archi_per_relazione: archiPerRelazione, esiti_vicini: esitiVicini };
}

function choosePath({ probabilita, n, rischi = [] }) {
    // Pipeline unica per ogni task: nessuna divisione fast/deep, nessun gate.
    // Probabilita e campione restano solo informazione diagnostica nei motivi.
    const motivi = [];
    if (probabilita === null) motivi.push('probabilita non stimabile (campione insufficiente)');
    else motivi.push(`hit-rate ${probabilita.toFixed(2)} con N=${n}`);
    if (rischi.length) motivi.push('rischi: ' + rischi.join(', '));
    return { path: 'unico', requiresApproval: false, motivi };
}

function loadJsonSafe(filepath) {
    try {
        if (!fs.existsSync(filepath)) return null;
        return JSON.parse(fs.readFileSync(filepath, 'utf8'));
    } catch {
        return null;
    }
}

function loadParoleChiave(filepath) {
    // Frequenze da parole_chiave.jsonl; log-odds SOLO da lessico.json
    // (parole_associate_*, N>=8): il JSONL non contiene log_odds, vanno uniti.
    const map = {};
    const lessico = loadJsonSafe(LESSICO_PATH);
    if (lessico) {
        for (const c of [...(lessico.parole_associate_successo || []), ...(lessico.parole_associate_fallimento || [])]) {
            if (c && c.parola) map[c.parola] = { log_odds: c.log_odds, freq: 0 };
        }
    }
    try {
        if (!fs.existsSync(filepath)) return map;
        const lines = fs.readFileSync(filepath, 'utf8').trim().split('\n');
        for (const line of lines) {
            if (!line.trim()) continue;
            const obj = JSON.parse(line);
            if (obj.parola) {
                const prev = map[obj.parola] || { log_odds: 0 };
                map[obj.parola] = { log_odds: prev.log_odds, freq: obj.freq || 0 };
            }
        }
    } catch {}
    return map;
}

function runSingleBridge(inputJson) {
    return new Promise((resolve) => {
        let child;
        try {
            child = spawn(PY_BRIDGE, [QUERY_VAULT], {
                stdio: ['pipe', 'pipe', 'pipe'],
                env: { ...process.env, PYTHONUNBUFFERED: '1' }
            });
        } catch (e) {
            return resolve({ errore: 'spawn fallito: ' + String(e) });
        }
        let out = '', err = '';
        let settled = false;
        const done = (v) => { if (settled) return; settled = true; clearTimeout(timer); resolve(v); };
        const timer = setTimeout(() => { try { child.kill('SIGKILL'); } catch {} done({ errore: 'bridge timeout' }); }, BRIDGE_TIMEOUT_MS);
        child.stdout.on('data', d => { out += d; if (out.length > 1024 * 1024) { try { child.kill('SIGKILL'); } catch {} } });
        child.stderr.on('data', d => { err += d; });
        child.on('error', () => done({ errore: 'bridge process error' }));
        child.on('close', () => {
            if (!out.trim()) return done({ errore: 'bridge stdout vuoto' });
            try { done(JSON.parse(out.trim())); } catch { done({ errore: 'bridge output non JSON: ' + out.slice(0, 200) }); }
        });
        if (child.stdin) {
            child.stdin.on('error', () => {});
            try { child.stdin.write(JSON.stringify(inputJson)); child.stdin.end(); } catch {}
        }
    });
}

async function spawnPythonBridge(inputJson) {
    let lastErr = null;
    for (let attempt = 0; attempt <= BRIDGE_MAX_RETRIES; attempt++) {
        const result = await runSingleBridge(inputJson);
        if (!result.errore) return result;
        lastErr = result.errore;
        if (attempt < BRIDGE_MAX_RETRIES) {
            const delay = backoffDelay(attempt);
            console.warn(`[stage0] bridge tentativo ${attempt + 1}/${BRIDGE_MAX_RETRIES + 1} fallito (${lastErr}), retry tra ${delay}ms`);
            await sleep(delay);
        }
    }
    return { errore: 'bridge fallito dopo ' + (BRIDGE_MAX_RETRIES + 1) + ' tentativi: ' + String(lastErr) };
}

function recommendStack(prompt) {
  const p = String(prompt || '').toLowerCase();
  const isBuild = /\b(sito|site|app|frontend|web|pagina|landing|dashboard|ecommerce|e-commerce|costruisci|crea)\b/.test(p);
  if (!isBuild) return null;
  return {
    tecnologia: 'React (scaffold reale con package.json)',
    motivo: 'task di costruzione multi-pagina con componenti riutilizzabili; default Stage0/LangGraph'
  };
}

async function routeStage0(prompt) {
    if (!prompt || typeof prompt !== 'string' || !prompt.trim()) {
        return { harness_suggeriti: [], probabilita: null, n: 0, intervallo: [null, null], lessico: [], grafo: { archi_per_relazione: {}, esiti_vicini: {} }, eventi_top: [], requiresApproval: false, path: 'unico', motivi: ['prompt vuoto'] };
    }
    if (prompt.length > 4000) prompt = prompt.slice(0, 4000);

    const bridgePromise = spawnPythonBridge({ prompt, k: 8 });
    const [bridgeResult, grafo, lessicoData, paroleChiave] = await Promise.all([
        bridgePromise,
        Promise.resolve(loadJsonSafe(GRAFO_PATH)),
        Promise.resolve(loadJsonSafe(LESSICO_PATH)),
        Promise.resolve(loadParoleChiave(PAROLE_CHIAVE_PATH))
    ]);

    let eventi = [], sessioniSimili = [], grafoSem = [], skillRepo = [], obsidian = [], instagramMetodi = [];
    let extChromoDatasets = [], extEslIslp = [], confronti = {}, gateEsterni = {};
    let bridgeErr = null;
    if (bridgeResult && bridgeResult.errore) {
        bridgeErr = bridgeResult.errore;
    } else if (bridgeResult) {
        eventi = bridgeResult.eventi || [];
        sessioniSimili = bridgeResult.sessioni_simili || [];
        grafoSem = bridgeResult.grafo || [];
        skillRepo = bridgeResult.skill_repo || [];
        instagramMetodi = bridgeResult.instagram || [];
        confronti = bridgeResult.confronti || {};
        obsidian = bridgeResult.obsidian || [];
        extChromoDatasets = bridgeResult.ext_chroma_datasets || [];
        extEslIslp = bridgeResult.ext_esl_islp || [];
        const bm = bridgeResult.meta || {};
        gateEsterni = {
            coding: !!bm.gate_coding,
            design: !!bm.gate_design,
            stats: !!bm.gate_stats,
            vault_ext_chroma_datasets: !!bm.gate_ext_chroma_datasets,
            vault_ext_esl_islp: !!bm.gate_ext_esl_islp
        };
    }

    const prob = computeEmpiricalProbability(sessioniSimili);
    const lessicoHits = recallLexicon(prompt, paroleChiave);
    const grafoRecall = recallGraph(prompt, grafo);

    const harnessCounts = {};
    for (const s of sessioniSimili) {
        const h = s.harness || (grafoRecall.esiti_vicini && Object.keys(grafoRecall.esiti_vicini).length ? 'opencode' : '');
        if (h) harnessCounts[h] = (harnessCounts[h] || 0) + 1;
    }
    let harnessSuggeriti = Object.entries(harnessCounts).sort((a, b) => b[1] - a[1]).map(([h]) => h);
    if (harnessSuggeriti.length === 0) harnessSuggeriti = ['opencode'];

    const rischi = [];
    if (bridgeErr) rischi.push('bridge: ' + bridgeErr);
    if (prob.n < 8) rischi.push('campione piccolo');

    const pathChoice = choosePath({ probabilita: prob.probabilita, n: prob.n, rischi });

    return {
        harness_suggeriti: harnessSuggeriti,
        probabilita: prob.probabilita,
        n: prob.n,
        intervallo: prob.intervallo,
        lessico: lessicoHits,
        grafo: grafoRecall,
        eventi_top: [...new Map(eventi.map(e => [e.testo, e])).values()].slice(0, 5),
        sessioni_simili: (sessioniSimili || []).slice(0, 5),
        grafo_semantico: grafoSem.slice(0, 5),
        skill_repo: skillRepo.slice(0, 5),
        obsidian: (obsidian || []).slice(0, 5),
        instagram: (instagramMetodi || []).slice(0, 3),
        ext_chroma_datasets: extChromoDatasets.slice(0, 5),
        ext_esl_islp: extEslIslp.slice(0, 5),
        gate_esterni: gateEsterni,
        confronti,
        stack_consigliato: recommendStack(prompt),
        tecnologia_consigliata: recommendStack(prompt),
        tech_stack: recommendStack(prompt),
        requiresApproval: pathChoice.requiresApproval,
        path: pathChoice.path,
        motivi: [...pathChoice.motivi, ...(bridgeErr ? ['bridge_failed'] : [])]
    };
}

function stage0Handler(req, res) {
    const prompt = req.body?.prompt;
    if (!prompt || typeof prompt !== 'string' || !prompt.trim()) {
        return res.status(400).json({ error: 'prompt richiesto, stringa non vuota, max 4000 char' });
    }
    routeStage0(prompt).then(result => res.json(result)).catch(err => {
        console.error('[stage0] route error:', err);
        res.status(500).json({ error: 'errore interno', requiresApproval: false, path: 'unico', motivi: ['route_exception'] });
    });
}

module.exports = {
    computeEmpiricalProbability,
    recallLexicon,
    recallGraph,
    choosePath,
    routeStage0,
    stage0Handler
};
