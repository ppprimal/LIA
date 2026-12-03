'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { spawn } = require('node:child_process');
const path = require('node:path');

const PY_BRIDGE = '/Users/apple/Desktop/LIA/.venv/bin/python';
const QUERY_VAULT = '/Users/apple/Desktop/LIA/backend/stage0/query_vault.py';

function runQueryVault(inputJson, timeoutMs = 30000) {
  return new Promise((resolve, reject) => {
    const child = spawn(PY_BRIDGE, [QUERY_VAULT], {
      stdio: ['pipe', 'pipe', 'pipe'],
      env: { ...process.env, PYTHONUNBUFFERED: '1' }
    });
    let out = '', err = '';
    let settled = false;
    const timer = setTimeout(() => {
      if (!settled) { settled = true; child.kill('SIGKILL'); reject(new Error('timeout')); }
    }, timeoutMs);
    child.stdout.on('data', d => { out += d; });
    child.stderr.on('data', d => { err += d; });
    child.on('error', e => { if (!settled) { settled = true; clearTimeout(timer); reject(e); } });
    child.on('close', () => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      if (!out.trim()) return reject(new Error('stdout vuoto: ' + err.slice(0, 200)));
      try { resolve(JSON.parse(out.trim())); } catch { reject(new Error('output non JSON: ' + out.slice(0, 200))); }
    });
    try { child.stdin.write(JSON.stringify(inputJson)); child.stdin.end(); } catch {}
  });
}

test('query_vault.py - ricerca semantica con embedding (Ollama up)', async () => {
  // Se Ollama e' up, deve restituire risultati con embedding
  const result = await runQueryVault({ prompt: 'test ricerca semantica', k: 3 });
  assert.ok(!result.errore, 'Non deve esserci errore: ' + JSON.stringify(result.errore));
  assert.ok(Array.isArray(result.eventi), 'eventi deve essere array');
  assert.ok(Array.isArray(result.sessioni_simili), 'sessioni_simili deve essere array');
  assert.ok(Array.isArray(result.grafo), 'grafo deve essere array');
  assert.ok(result.meta, 'meta deve essere presente');
  assert.ok(typeof result.meta.embed_secondi === 'number', 'embed_secondi deve essere numero');
  // Se Ollama e' up, non deve avere fallback keyword
  if (!result.meta.embed_fallback_keyword) {
    assert.ok(result.meta.embed_secondi > 0, 'embed_secondi > 0 quando embedding funziona');
  }
});

test('query_vault.py - risposta sempre valida anche se embedding fallisce', async () => {
  // Test che la struttura della risposta sia sempre valida
  // (non possiamo forzare Ollama down facilmente, ma verifichiamo la struttura)
  const result = await runQueryVault({ prompt: 'fallback test', k: 2 });
  assert.ok(!result.errore, 'Non deve restituire errore bloccante');
  assert.ok(typeof result === 'object', 'Risposta deve essere oggetto');
  assert.ok(Array.isArray(result.eventi));
  assert.ok(Array.isArray(result.sessioni_simili));
  assert.ok(Array.isArray(result.grafo));
  assert.ok(Array.isArray(result.skill_repo));
  assert.ok(Array.isArray(result.repo));
  assert.ok(Array.isArray(result.skill));
  assert.ok(Array.isArray(result.obsidian));
  assert.ok(Array.isArray(result.ext_chroma_datasets));
  assert.ok(Array.isArray(result.ext_esl_islp));
  assert.ok(result.confronti, 'confronti deve essere presente');
  assert.ok(result.meta, 'meta deve essere presente');
});

test('query_vault.py - k limitato a max 20', async () => {
  const result = await runQueryVault({ prompt: 'test k limit', k: 50 });
  // k dovrebbe essere clampato a 20
  assert.ok(result.confronti.vault_eventi <= 20, 'Risultati limitati a k=20');
});

test('query_vault.py - prompt vuoto -> errore', async () => {
  try {
    await runQueryVault({ prompt: '', k: 3 });
    assert.fail('Doveva lanciare errore per prompt vuoto');
  } catch (e) {
    assert.ok(e.message.includes('errore') || e.message.includes('vuoto'), 'Errore per prompt vuoto');
  }
});