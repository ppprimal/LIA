import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const here = dirname(fileURLToPath(import.meta.url));
// Fase 4: JS/CSS estratti in frontend/src/ — i test leggono le stesse sorgenti unite.
const html = readFileSync(join(here, '..', 'frontend', 'index.html'), 'utf8')
  + readFileSync(join(here, '..', 'frontend', 'src', 'head.js'), 'utf8')
  + readFileSync(join(here, '..', 'frontend', 'src', 'app.js'), 'utf8');

function branch(name, next) {
  const start = html.indexOf(`eventName === '${name}'`);
  assert.notEqual(start, -1, `handler ${name} presente`);
  const end = html.indexOf(`eventName === '${next}'`, start);
  return html.slice(start, end === -1 ? html.length : end);
}

describe('registro bolle per taskId', () => {
  it('usa una Map e nessuno stream globale', () => {
    assert.match(html, /const\s+bubbles\s*=\s*new\s+Map\(\)/);
    assert.match(html, /bubbles\.set\(taskId,\s*bubble\)/);
    assert.match(html, /bubbles\.clear\(\)/);
    assert.doesNotMatch(html, /\blet\s+stream\s*=\s*null/);
  });

  it('ensureBubble riusa la bolla esistente per taskId', () => {
    assert.match(html, /const\s+existing\s*=\s*bubbles\.get\(taskId\)/);
    assert.match(html, /if\s*\(existing\)\s*return\s+existing/);
  });

  it('openStream svuota la mappa', () => {
    const open = html.slice(html.indexOf('function openStream'));
    assert.match(open.slice(0, open.indexOf('pollTimer = setInterval')), /bubbles\.clear\(\)/);
  });
});

describe('chiusura bolle tramite taskId', () => {
  it('done chiama finishBubble sul taskId', () => {
    assert.match(branch('done', 'error'), /finishBubble\(d\.taskId/);
    assert.match(
      html,
      /function\s+finishBubble\(taskId,[^)]*\)\s*\{\s*const\s+s\s*=\s*bubbles\.get\(taskId\)/
    );
  });

  it('error marca solo la bolla di d.taskId', () => {
    const error = branch('error', 'context');
    assert.match(error, /const\s+s\s*=\s*bubbles\.get\(d\.taskId\)/);
    assert.match(error, /s\.liveTag\.textContent\s*=\s*'errore'/);
    assert.doesNotMatch(error, /\bstream\b/);
  });

  it('error fa metroReset solo per il task pendente', () => {
    const error = branch('error', 'context');
    assert.match(error, /d\.taskId\s*===\s*pendingTaskId\s*\)\s*\{\s*metroReset\(\)/);
    assert.doesNotMatch(error, /^\s*metroReset\(\);/m);
  });
});

describe('metro e mappa harness aggiornati', () => {
  it('metro: presenti claude/codex/copilot, assente cursor', () => {
    assert.match(html, /data-harness="claude"/);
    assert.match(html, /data-harness="codex"/);
    assert.match(html, /data-harness="copilot"/);
    assert.doesNotMatch(html, /data-harness="cursor"/);
  });

  it('HARNESSES: presenti claude/codex/copilot, assente cursor', () => {
    assert.match(html, /\bclaude:\s*\{/);
    assert.match(html, /\bcodex:\s*\{/);
    assert.match(html, /\bcopilot:\s*\{/);
    assert.doesNotMatch(html, /\bcursor:\s*\{/);
  });
});

describe("handler 'summary'", () => {
  it('usa la bolla di d.taskId e rende i campi del riassunto', () => {
    const summary = branch('summary', 'done');
    assert.match(summary, /bubbles\.get\(d\.taskId\)/);
    assert.doesNotMatch(summary, /ensureBubble\(/);
    assert.doesNotMatch(summary, /\bstream\b/);
    assert.match(summary, /risultato/);
    assert.match(summary, /chiavi/);
    assert.match(summary, /errori/);
    assert.match(summary, /next_actions/);
  });

  it('non duplica il box e done rende il summary se manca', () => {
    const summary = branch('summary', 'done');
    assert.match(summary, /summary-box/);
    assert.match(summary, /querySelector\(['"]\.summary-box['"]\)|summaryRendered/);
    const done = branch('done', 'error');
    assert.match(done, /d\.summary/);
  });
});

describe('handler meta e token senza fallback globale', () => {
  for (const [name, next] of [['meta', 'token'], ['token', 'done']]) {
    it(`${name} usa la bolla di d.taskId senza crearne una con stream`, () => {
      const block = branch(name, next);
      assert.match(block, /bubbles\.get\(d\.taskId\)/);
      assert.doesNotMatch(block, /\bstream\b/);
      assert.doesNotMatch(block, /ensureBubble\(/);
    });
  }
});
