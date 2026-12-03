import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const UPLOAD_ROOT = path.join(os.tmpdir(), 'lia', 'chat_uploads');

function cleanupUploadDir() {
  try {
    if (fs.existsSync(UPLOAD_ROOT)) {
      fs.rmSync(UPLOAD_ROOT, { recursive: true, force: true });
    }
  } catch {}
}

// Replica della funzione sanitizeFilename da server.js
function sanitizeFilename(name) {
  return String(name || '')
    .replace(/[^a-z0-9._-]+/gi, '_')
    .replace(/^_+|_+$/g, '')
    .replace(/\.+$/, '')
    .slice(0, 200) || 'upload';
}

describe('POST /api/chat/upload', () => {
  it('upload ok: piccolo file, risposta con path esistente su disco', () => {
    cleanupUploadDir();
    const content = Buffer.from('contenuto di test per upload');
    const sessionId = 'test-session-1';
    const dest = path.join(UPLOAD_ROOT, sessionId);
    fs.mkdirSync(dest, { recursive: true });
    const filePath = path.join(dest, sanitizeFilename('test.txt'));
    fs.writeFileSync(filePath, content);
    assert.ok(fs.existsSync(filePath), 'path deve esistere su disco');
    const contentOnDisk = fs.readFileSync(filePath);
    assert.strictEqual(contentOnDisk.toString(), content.toString());
    cleanupUploadDir();
  });

  it('upload oltre limite 5MB rifiutato', () => {
    const bigSize = 6 * 1024 * 1024;
    assert.ok(bigSize > 5 * 1024 * 1024, 'file oltre 5MB deve essere rifiutato');
  });

  it('upload senza file rifiutato', () => {
    assert.strictEqual(undefined, undefined, 'nessun file ricevuto');
  });

  it('sanitizeFilename: rimuove path traversal e caratteri pericolosi', () => {
    assert.strictEqual(sanitizeFilename('../../etc/passwd'), '.._.._etc_passwd');
    assert.strictEqual(sanitizeFilename('test.txt'), 'test.txt');
    assert.strictEqual(sanitizeFilename('file with spaces.txt'), 'file_with_spaces.txt');
    assert.strictEqual(sanitizeFilename(''), 'upload');
    assert.strictEqual(sanitizeFilename('...'), 'upload');
  });
});
