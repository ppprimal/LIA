import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const here = dirname(fileURLToPath(import.meta.url));
const appJs = readFileSync(join(here, '..', 'frontend', 'src', 'app.js'), 'utf8');
const electronMain = readFileSync(join(here, '..', 'electron', 'main.js'), 'utf8');

// Regressione 2026-12-01: il frontend cancellava i messaggi e si resettava
// da solo (sessioni Helicon «DIO PORCO» e OpenCode «P»).
describe('sessione frontend persistente (anti-reset)', () => {
  it('persiste la sessione attiva in localStorage', () => {
    assert.match(appJs, /const\s+SESSION_KEY\s*=\s*'lia-session-id'/);
    assert.match(appJs, /localStorage\.setItem\(SESSION_KEY,\s*sid\)/);
    assert.match(appJs, /localStorage\.getItem\(SESSION_KEY\)/);
  });

  it('openStream non svuota i messaggi se la sessione è già aperta', () => {
    const open = appJs.slice(appJs.indexOf('function openStream'));
    const head = open.slice(0, open.indexOf('pollTimer = setInterval'));
    assert.match(head, /sid === openSid && pollTimer/);
    assert.match(head, /return/);
  });

  it("l'avvio non cambia sessione dopo un invio dell'utente", () => {
    assert.match(appJs, /let\s+sessionLocked\s*=\s*false/);
    assert.match(appJs, /sessionLocked = true/);
    assert.match(appJs, /if \(sessionLocked && sessionId\) return/);
  });

  it('il primo poll riproduce la storia invece di scartarla', () => {
    const poll = appJs.slice(appJs.indexOf('async function pollEvents'));
    const head = poll.slice(0, 1600);
    assert.doesNotMatch(head, /lastEventSeq = data\.lastSeq \|\| 0;\s*return;/);
    assert.match(poll, /ev\.seq <= lastEventSeq/);
    assert.match(poll, /lastEventSeq = ev\.seq/);
  });
});

describe('Electron: niente ricariche automatiche che cancellano la chat', () => {
  it('il reload al focus è disattivato', () => {
    const fn = electronMain.slice(electronMain.indexOf('function triggerFocusReload'));
    const head = fn.slice(0, 500);
    assert.doesNotMatch(head, /reloadIgnoringCache\(\)/);
  });

  it("l'auto-reload su modifica file richiede LIA_AUTORELOAD=1", () => {
    assert.match(electronMain, /process\.env\.LIA_AUTORELOAD !== '1'/);
  });
});

describe('fallback Nemotron diretto per le chat', () => {
  const serverJs = readFileSync(join(here, '..', 'backend', 'server.js'), 'utf8');
  const stage0Py = readFileSync(join(here, '..', 'backend', 'stage0', 'query_vault.py'), 'utf8');

  it('esiste runNemotronDirect e i fallback chat non passano da Aider', () => {
    assert.match(serverJs, /async function runNemotronDirect/);
    assert.match(serverJs, /!isActionTask\(task\)[\s\S]{0,120}runNemotronDirect/);
  });

  it('Stage 0 interroga i metodi Instagram quando il prompt ne parla', () => {
    assert.match(stage0Py, /INSTAGRAM_GATE/);
    assert.match(stage0Py, /"instagram_methods"/);
    assert.match(stage0Py, /"vault_instagram"/);
  });
});
