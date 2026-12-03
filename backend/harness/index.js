const express = require('express');
const { spawn } = require('child_process');
const path = require('path');
const fs = require('fs');
const { loadRegistry, runHarness, sanitizeOutput } = require('./runner');

const router = express.Router();

const PY_BRIDGE = '/Users/apple/Desktop/LIA/.venv/bin/python';
const INGEST_SCRIPT = '/Users/apple/Desktop/LIA/database_vault/ingest_skill_repo.py';
const INGEST_LOG = '/Volumes/OMEGA_rw/LIA_LOGS/ingest_skill_repo.log';

function isGitHubResearch(prompt) {
    if (typeof prompt !== 'string') return false;
    return /github|repository|repo\b|skill/i.test(prompt);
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

router.post('/run', async (req, res) => {
  const { harness, prompt, timeout_ms } = req.body || {};
  if (typeof harness !== 'string' || !harness.trim()) {
    return res.status(400).json({ error: 'harness is required (string)' });
  }
  if (typeof prompt !== 'string' || !prompt.trim()) {
    return res.status(400).json({ error: 'prompt is required (string)' });
  }
  try {
    const result = await runHarness(harness.trim(), prompt.trim(), { timeoutMs: timeout_ms });
    const sanitized = sanitizeOutput(result.output);
    
    let auto_ingest = 'non_necessario';
    if (isGitHubResearch(prompt) && result.status === 'ok') {
        auto_ingest = 'avviato';
        spawnIngestDetached().catch(() => {});
    }
    
    res.json({
      status: result.status,
      output: sanitized.text,
      redacted: sanitized.redacted,
      redaction_count: sanitized.count,
      duration_ms: result.duration_ms,
      exit_code: result.exit_code,
      auto_ingest
    });
  } catch (e) {
    res.status(500).json({ error: String((e && e.message) || e) });
  }
});

router.get('/registry', (req, res) => {
  try {
    const registry = loadRegistry();
    const safeRegistry = {
      harnesses: {},
      skills: registry.skills || []
    };
    for (const [name, config] of Object.entries(registry.harnesses || {})) {
      safeRegistry.harnesses[name] = {
        cmd: config.cmd,
        args: config.args,
        timeout_ms: config.timeout_ms
      };
    }
    res.json(safeRegistry);
  } catch (e) {
    res.status(500).json({ error: String((e && e.message) || e) });
  }
});

module.exports = { router, isGitHubResearch };
