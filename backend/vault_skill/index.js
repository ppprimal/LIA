const express = require('express');
const { spawn } = require('child_process');
const path = require('path');
const fs = require('fs');

const router = express.Router();

const PY_BRIDGE = '/Users/apple/Desktop/LIA/.venv/bin/python';
const QUERY_SCRIPT = '/Users/apple/Desktop/LIA/backend/vault_skill/query_skill_repo.py';
const INGEST_SCRIPT = '/Users/apple/Desktop/LIA/database_vault/ingest_skill_repo.py';
const INGEST_LOG = '/Volumes/OMEGA_rw/LIA_LOGS/ingest_skill_repo.log';
const BRIDGE_TIMEOUT_MS = 30000;
const INGEST_TIMEOUT_MS = 120000;

function spawnPythonBridge(inputJson) {
    return new Promise((resolve) => {
        let child;
        try {
            child = spawn(PY_BRIDGE, [QUERY_SCRIPT], {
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

function spawnIngestDetached() {
    return new Promise((resolve) => {
        try {
            fs.mkdirSync(path.dirname(INGEST_LOG), { recursive: true });
        } catch {}
        const child = spawn(PY_BRIDGE, [INGEST_SCRIPT], {
            stdio: ['ignore', 'pipe', 'pipe'],
            detached: true,
            env: { ...process.env, PYTHONUNBUFFERED: '1' }
        });
        child.unref();
        let outputTail = '';
        child.stdout.on('data', d => { outputTail += d.toString(); if (outputTail.length > 5000) outputTail = outputTail.slice(-5000); });
        child.stderr.on('data', d => { outputTail += d.toString(); if (outputTail.length > 5000) outputTail = outputTail.slice(-5000); });
        child.on('error', () => {});
        child.on('close', () => {});
        setTimeout(() => {
            try {
                const logContent = fs.existsSync(INGEST_LOG) ? fs.readFileSync(INGEST_LOG, 'utf8').slice(-5000) : '';
                resolve({ status: 'avviato', output_tail: logContent || outputTail });
            } catch {
                resolve({ status: 'avviato', output_tail: outputTail });
            }
        }, 2000);
    });
}

function validateSearchBody(body) {
    if (!body || typeof body !== 'object') return 'body richiesto';
    const prompt = body.prompt;
    if (typeof prompt !== 'string' || !prompt.trim()) return 'prompt richiesto (stringa non vuota)';
    if (prompt.length > 4000) return 'prompt max 4000 caratteri';
    if (body.k !== undefined && (typeof body.k !== 'number' || body.k <= 0 || body.k > 50)) return 'k deve essere numero 1-50';
    return null;
}

router.post('/skill-repo/search', async (req, res) => {
    const err = validateSearchBody(req.body);
    if (err) return res.status(400).json({ error: err });

    const { prompt, k = 5 } = req.body;
    try {
        const result = await spawnPythonBridge({ prompt, k });
        if (result && result.errore) {
            return res.status(500).json({ error: result.errore });
        }
        res.json(result);
    } catch (e) {
        res.status(500).json({ error: String((e && e.message) || e) });
    }
});

router.post('/skill-repo/ingest', async (req, res) => {
    try {
        const result = await spawnIngestDetached();
        res.json(result);
    } catch (e) {
        res.status(500).json({ error: String((e && e.message) || e) });
    }
});

module.exports = router;
