'use strict';

const { test } = require('node:test');
const assert = require('node:assert');
const {
  extractAllRequestedOutputs,
  buildAcceptanceCriteria,
  verifyRequestedOutputs,
} = require('../backend/task_verification');

const PNG_OK = Buffer.concat([
  Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
  Buffer.alloc(9000, 1),
]);

function fakeFs(files) {
  return {
    existsSync: (p) => Object.prototype.hasOwnProperty.call(files, p),
    statSync: (p) => {
      const f = files[p];
      if (!f) throw new Error('ENOENT');
      return {
        size: f.content ? f.content.length : 0,
        isFile: () => !f.dir,
        isDirectory: () => Boolean(f.dir),
      };
    },
    readFileSync: (p) => files[p].content,
    readdirSync: () => [],
  };
}

test('estrae output relativi .handoffs oltre agli assoluti', () => {
  const outs = extractAllRequestedOutputs(
    'Scrivi il report in .handoffs/PROVA-report.md e salva lo screenshot .handoffs/prova.png; crea anche /tmp/esito.txt'
  );
  assert.ok(outs.includes('.handoffs/PROVA-report.md'));
  assert.ok(outs.includes('.handoffs/prova.png'));
});

test('task completata senza artefatti: verifica fallisce con motivo', () => {
  const fs = fakeFs({});
  const v = verifyRequestedOutputs('Report in .handoffs/MANCA-report.md', fs, '/repo');
  assert.equal(v.ok, false);
  assert.match(v.missing.join(' '), /MANCA-report\.md/);
});

test('report troppo corto e screenshot finto vengono respinti', () => {
  const fs = fakeFs({
    '/repo/.handoffs/R.md': { content: Buffer.from('ok') },
    '/repo/.handoffs/s.png': { content: Buffer.from('non un png') },
  });
  const v = verifyRequestedOutputs('Report .handoffs/R.md e screenshot .handoffs/s.png', fs, '/repo');
  assert.equal(v.ok, false);
  assert.match((v.details || []).join(' '), /troppo corto/);
  assert.match((v.details || []).join(' '), /screenshot troppo piccolo|firma PNG/);
});

test('artefatti reali e plausibili passano il cancello', () => {
  const fs = fakeFs({
    '/repo/.handoffs/R.md': { content: Buffer.from('x'.repeat(500)) },
    '/repo/.handoffs/s.png': { content: PNG_OK },
  });
  const v = verifyRequestedOutputs('Report .handoffs/R.md e screenshot .handoffs/s.png', fs, '/repo');
  assert.equal(v.ok, true, JSON.stringify(v));
});

test('buildAcceptanceCriteria dichiara gli artefatti prima dell esecuzione', () => {
  const c = buildAcceptanceCriteria('Crea .handoffs/A-report.md');
  assert.equal(c.richiedeArtefatti, true);
  assert.equal(c.outputs[0].path, '.handoffs/A-report.md');
});
