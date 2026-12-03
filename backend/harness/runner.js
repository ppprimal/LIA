const fs = require('fs');
const path = require('path');
const { spawn } = require('child_process');
const gestioneContesto = require('./gestione_contesto');

let registryCache = null;
let registryCachePath = null;

function loadRegistry(registryPath) {
  const resolvedPath = registryPath || process.env.LIA_HARNESS_REGISTRY || path.join(__dirname, 'registry.json');
  if (registryCache && registryCachePath === resolvedPath) {
    return registryCache;
  }
  try {
    const content = fs.readFileSync(resolvedPath, 'utf8');
    const parsed = JSON.parse(content);
    if (!parsed || typeof parsed !== 'object' || !parsed.harnesses || typeof parsed.harnesses !== 'object') {
      throw new Error('Invalid registry: missing "harnesses" object');
    }
    for (const [name, config] of Object.entries(parsed.harnesses)) {
      if (!config || typeof config !== 'object') {
        throw new Error(`Invalid harness config for "${name}": not an object`);
      }
      if (!config.cmd || typeof config.cmd !== 'string') {
        throw new Error(`Invalid harness config for "${name}": missing or invalid "cmd"`);
      }
      if (!Array.isArray(config.args)) {
        throw new Error(`Invalid harness config for "${name}": "args" must be an array`);
      }
      if (typeof config.timeout_ms !== 'number' || config.timeout_ms <= 0) {
        throw new Error(`Invalid harness config for "${name}": "timeout_ms" must be a positive number`);
      }
    }
    registryCache = parsed;
    registryCachePath = resolvedPath;
    return parsed;
  } catch (e) {
    if (e instanceof SyntaxError) {
      throw new Error('Invalid JSON in registry: ' + e.message);
    }
    throw e;
  }
}

function sanitizeOutput(text) {
  if (typeof text !== 'string' || !text) {
    return { text, redacted: false, count: 0 };
  }
  let count = 0;
  const patterns = [
    { regex: /ntn_[A-Za-z0-9]+/g, name: 'ntn_' },
    { regex: /sk-[A-Za-z0-9\-_]+/g, name: 'sk-' },
    { regex: /\bBearer\s+[A-Za-z0-9._\-~+/]+=*/gi, name: 'Bearer' },
    { regex: /gh[pousr]_[A-Za-z0-9]{8,}/g, name: 'gh*_' },
    { regex: /github_pat_[A-Za-z0-9_]{8,}/g, name: 'github_pat_' },
    { regex: /AKIA[0-9A-Z]{12,}/g, name: 'AKIA' },
    { regex: /-----BEGIN [A-Z ]*PRIVATE KEY-----[\s\S]*?-----END [A-Z ]*PRIVATE KEY-----/g, name: 'PRIVATE KEY' },
    { regex: /\b(api[_-]?key|apikey|access[_-]?token|token|password|passwd|secret)\b(\s*[:=]\s*)(["']?)([^\s"',;)}\]]+)\3/gi, name: 'key=value' }
  ];
  let result = text;
  for (const { regex, name } of patterns) {
    const matches = text.match(regex);
    if (matches) {
      count += matches.length;
      result = result.replace(regex, (match) => {
        if (name === 'Bearer') {
          return 'Bearer [REDACTED]';
        }
        if (name === 'key=value') {
          return match.replace(/([^:=\s]+)(\s*[:=]\s*)(["']?)([^\s"',;)}\]]+)(\3)/, '$1$2$3[REDACTED]$5');
        }
        return '[REDACTED]';
      });
    }
  }
  return { text: result, redacted: count > 0, count };
}

async function runHarness(name, prompt, options = {}) {
  const { timeoutMs, registry, spawnFn } = options;
  const reg = registry || loadRegistry();
  const harness = reg.harnesses?.[name];
  if (!harness) {
    return { status: 'not_found', output: '', duration_ms: 0, exit_code: null };
  }
  const startTime = Date.now();
  let timeout = harness.timeout_ms || 300000;
  if (typeof timeoutMs === 'number') {
    if (timeoutMs < 60000 || timeoutMs > 1800000) {
      throw new Error('timeout_ms must be between 60000 and 1800000');
    }
    timeout = timeoutMs;
  }
  const maxOutputSize = 1024 * 1024;
  const spawnFunc = spawnFn || spawn;
  const args = harness.args.map(arg => arg === '{prompt}' ? prompt : arg);
  return new Promise((resolve) => {
    let child;
    try {
      child = spawnFunc(harness.cmd, args, {
        env: { ...process.env, NO_COLOR: '1' },
        stdio: ['ignore', 'pipe', 'pipe']
      });
    } catch (e) {
      return resolve({
        status: 'error',
        output: String((e && e.message) || e),
        duration_ms: Date.now() - startTime,
        exit_code: null
      });
    }
    let stdoutBuf = '';
    let stderrBuf = '';
    let settled = false;
    const finish = (result) => {
      if (settled) return;
      settled = true;
      try { child.kill('SIGKILL'); } catch {}
      clearTimeout(timer);
      resolve(result);
    };
    const timer = setTimeout(() => {
      finish({
        status: 'timeout',
        output: '',
        duration_ms: Date.now() - startTime,
        exit_code: null
      });
    }, timeout);
    child.stdout.on('data', (d) => {
      const s = d.toString();
      stdoutBuf += s;
      if (stdoutBuf.length > maxOutputSize) {
        stdoutBuf = stdoutBuf.slice(-maxOutputSize);
      }
    });
    child.stderr.on('data', (d) => {
      const s = d.toString();
      stderrBuf += s;
      if (stderrBuf.length > maxOutputSize) {
        stderrBuf = stderrBuf.slice(-maxOutputSize);
      }
    });
    child.on('error', (e) => {
      finish({
        status: 'error',
        output: String((e && e.message) || e),
        duration_ms: Date.now() - startTime,
        exit_code: null
      });
    });
    child.on('close', (code) => {
      let output = (stdoutBuf + '\n' + stderrBuf).trim();
      if (output.length > maxOutputSize) {
        output = output.slice(-maxOutputSize);
      }
      finish({
        status: code === 0 ? 'ok' : 'error',
        output,
        duration_ms: Date.now() - startTime,
        exit_code: code
      });
    });
  });
}

function buildWorkerCommand(decision, prompt, registry) {
    const reg = registry || loadRegistry();
    const harnessName = decision.harness || 'opencode';
    const harness = reg.harnesses?.[harnessName];
    
    if (!harness) {
        throw new Error(`Harness "${harnessName}" non trovato nel registry`);
    }
    
    let args = harness.args.map(arg => arg === '{prompt}' ? prompt : arg);
    
    const adminZenAttivo = process.env.ADMIN_ZEN_ATTIVO !== '0';
    const modelloZen = decision.modello_zen;
    const fallbackTotale = decision.fallback_totale;
    
    if (adminZenAttivo && modelloZen && harnessName === 'opencode' && !fallbackTotale) {
        const modelArgIndex = args.findIndex(arg => arg === '--model');
        if (modelArgIndex >= 0) {
            args[modelArgIndex + 1] = modelloZen;
        } else {
            args.push('--model', modelloZen);
        }
    } else if (fallbackTotale || !modelloZen) {
        if (harnessName !== 'aider') {
            const aiderHarness = reg.harnesses?.aider;
            if (aiderHarness) {
                harnessName = 'aider';
                args = aiderHarness.args.map(arg => arg === '{prompt}' ? prompt : arg);
            }
        }
    }
    
    return {
        cmd: harness.cmd,
        args,
        harness: harnessName,
        model: modelloZen || null,
        fallbackTotale
    };
}

async function comandoWorker(decision, prompt, options = {}) {
    const { timeoutMs, registry, spawnFn } = options;
    const reg = registry || loadRegistry();
    
    const command = buildWorkerCommand(decision, prompt, reg);
    const harness = reg.harnesses?.[command.harness];
    
    if (!harness) {
        return { status: 'not_found', output: '', duration_ms: 0, exit_code: null, command };
    }
    
    const startTime = Date.now();
    const timeout = timeoutMs || harness.timeout_ms || 300000;
    const maxOutputSize = 1024 * 1024;
    const spawnFunc = spawnFn || spawn;
    const args = command.args;
    
    return new Promise((resolve) => {
        let child;
        try {
            child = spawnFunc(command.cmd, args, {
                env: { ...process.env, NO_COLOR: '1' },
                stdio: ['ignore', 'pipe', 'pipe']
            });
        } catch (e) {
            return resolve({
                status: 'error',
                output: String((e && e.message) || e),
                duration_ms: Date.now() - startTime,
                exit_code: null,
                command
            });
        }
        let stdoutBuf = '';
        let stderrBuf = '';
        let settled = false;
        const finish = (result) => {
            if (settled) return;
            settled = true;
            try { child.kill('SIGKILL'); } catch {}
            clearTimeout(timer);
            resolve({ ...result, command });
        };
        const timer = setTimeout(() => {
            finish({
                status: 'timeout',
                output: '',
                duration_ms: Date.now() - startTime,
                exit_code: null
            });
        }, timeout);
        child.stdout.on('data', (d) => {
            const s = d.toString();
            stdoutBuf += s;
            if (stdoutBuf.length > maxOutputSize) {
                stdoutBuf = stdoutBuf.slice(-maxOutputSize);
            }
        });
        child.stderr.on('data', (d) => {
            const s = d.toString();
            stderrBuf += s;
            if (stderrBuf.length > maxOutputSize) {
                stderrBuf = stderrBuf.slice(-maxOutputSize);
            }
        });
        child.on('error', (e) => {
            finish({
                status: 'error',
                output: String((e && e.message) || e),
                duration_ms: Date.now() - startTime,
                exit_code: null
            });
        });
        child.on('close', (code) => {
            let output = (stdoutBuf + '\n' + stderrBuf).trim();
            if (output.length > maxOutputSize) {
                output = output.slice(-maxOutputSize);
            }
            finish({
                status: code === 0 ? 'ok' : 'error',
                output,
                duration_ms: Date.now() - startTime,
                exit_code: code
            });
        });
    });
}

function estimateContextTokens(cronologia, modelName) {
    if (!Array.isArray(cronologia) || cronologia.length === 0) return 0;
    const fullText = cronologia.map(m => m.contenuto || '').join('\n');
    return gestioneContesto.stimaToken(fullText);
}

async function maybeCompactContext(cronologia, modelName, taskLabel) {
    if (!Array.isArray(cronologia) || cronologia.length === 0) return cronologia;

    const tokenStimati = estimateContextTokens(cronologia, modelName);
    const finestraModello = await gestioneContesto.getModelWindow(modelName);

    if (!gestioneContesto.deveCompattare({ tokenStimati, finestraModello })) {
        return cronologia;
    }

    const compactionResult = await gestioneContesto.compatta({ cronologia, modelloCompattatore: null });
    const newCronologia = gestioneContesto.applyCompaction(cronologia, compactionResult);

    const tokenDopo = estimateContextTokens(newCronologia, modelName);
    await gestioneContesto.registraCompattazione({
        task: taskLabel,
        tokenPrima: tokenStimati,
        tokenDopo,
        modelloCompattatore: compactionResult.riassunto?.modello_compattatore || 'auto',
        fallbackMeccanico: compactionResult.riassunto?.errori_aperti?.some(e => e.includes('fallback meccanico')) || false,
        cronologiaLength: cronologia.length
    }).catch(e => console.error('[runner] registraCompattazione failed:', e.message));

    return newCronologia;
}

async function runHarnessWithContext(name, prompt, options = {}) {
    const { timeoutMs, registry, spawnFn, cronologia, modelName, taskLabel } = options;
    const reg = registry || loadRegistry();
    const harness = reg.harnesses?.[name];
    if (!harness) {
        return { status: 'not_found', output: '', duration_ms: 0, exit_code: null };
    }

    let currentCronologia = cronologia || [];
    let currentPrompt = prompt;

    if (currentCronologia.length > 0) {
        currentCronologia = await maybeCompactContext(currentCronologia, modelName || name, taskLabel || `harness:${name}`);
    }

    const fullPrompt = currentCronologia.length > 0
        ? currentCronologia.map(m => `[${m.ruolo}] ${m.contenuto}`).join('\n\n') + '\n\n' + prompt
        : prompt;

    return runHarness(name, fullPrompt, { timeoutMs, registry: reg, spawnFn });
}

async function comandoWorkerWithContext(decision, prompt, options = {}) {
    const { timeoutMs, registry, spawnFn, cronologia, modelName, taskLabel } = options;
    const reg = registry || loadRegistry();

    let currentCronologia = cronologia || [];
    let currentPrompt = prompt;

    if (currentCronologia.length > 0) {
        const harnessName = decision.harness || 'opencode';
        currentCronologia = await maybeCompactContext(currentCronologia, modelName || harnessName, taskLabel || `worker:${decision.harness}`);
    }

    const fullPrompt = currentCronologia.length > 0
        ? currentCronologia.map(m => `[${m.ruolo}] ${m.contenuto}`).join('\n\n') + '\n\n' + prompt
        : prompt;

    return comandoWorker(decision, fullPrompt, { timeoutMs, registry: reg, spawnFn });
}

module.exports = { loadRegistry, runHarness, sanitizeOutput, buildWorkerCommand, comandoWorker, runHarnessWithContext, comandoWorkerWithContext, estimateContextTokens, maybeCompactContext };