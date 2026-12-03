import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { spawn, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const PY = '/Users/apple/Desktop/LIA/.venv/bin/python';
const QUERY_VAULT = '/Users/apple/Desktop/LIA/backend/stage0/query_vault.py';

function holdLock(lockFile, ms) {
  const child = spawn(PY, ['-c',
    'import fcntl,sys,time\n' +
    'f=open(sys.argv[1],"a+")\n' +
    'fcntl.flock(f, fcntl.LOCK_EX)\n' +
    'print("locked", flush=True)\n' +
    `time.sleep(${ms / 1000})`, lockFile], { stdio: ['ignore', 'pipe', 'pipe'] });
  return new Promise((resolve, reject) => {
    child.stdout.once('data', () => resolve(child));
    child.once('error', reject);
    setTimeout(() => reject(new Error('lock holder timeout')), 10000);
  });
}

describe('query_vault lock Chroma condiviso', () => {
  it('degrada senza aprire Chroma quando il lock e occupato da uno scrittore', async () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'lia-chroma-lock-'));
    const lockFile = path.join(dir, 'vault.lock');
    const holder = await holdLock(lockFile, 8000);
    try {
      const res = spawnSync(PY, [QUERY_VAULT], {
        input: JSON.stringify({ prompt: 'test lock chroma python', k: 2 }),
        encoding: 'utf8',
        timeout: 30000,
        env: {
          ...process.env,
          LIA_CHROMA_LOCK_FILE: lockFile,
          LIA_CHROMA_LOCK_TIMEOUT_SECONDS: '1',
        },
      });
      assert.equal(res.signal, null, 'query_vault non deve morire con un segnale (segfault)');
      assert.equal(res.status, 0, `exit atteso 0, stderr: ${(res.stderr || '').slice(0, 300)}`);
      const out = JSON.parse((res.stdout || '').trim());
      assert.equal(out.meta && out.meta.chroma_lock_busy, true);
      assert.deepEqual(out.eventi, []);
      assert.deepEqual(out.sessioni_simili, []);
    } finally {
      holder.kill('SIGKILL');
      fs.rmSync(dir, { recursive: true, force: true });
    }
  });
});
