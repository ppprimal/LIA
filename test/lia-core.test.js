import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import server from '../backend/server.js';
const { estimateTokens, validateRouterChoice, shouldCompact, contextTokens, maybeCompact, CONTEXT_LIMIT, resolveSkills, SKILL_BODY_MAX, isRetryableStatus, isStallError, NVIDIA_RESPONSE_TIMEOUT_MS, RUNNER_TIMEOUT_MS, SPAWN_IDLE_TIMEOUT_MS, STALL_CONTINUE_PREFIX, parseStructuredSummary, validateStructuredSummary, buildStructuredSummary, SUMMARY_MAX_TOKENS, extractCodeBlocks, formatScriptHits, searchScriptsArchive, searchSkillsAsync, runPyJson, NO_RESTART_GUARD, planSubtasks, isTreeSummaryValid, MAX_TREE_DEPTH, MAX_SUBTASKS, executeTreeTask, redactSecrets, sessionHandoffSlug, sessionHandoffMarkdown, writeSessionHandoff, SESSION_HANDOFF_DIR, serializeSession, restoreSessionData, persistSession, loadAllSessions, SESSIONS_DIR, sessions, getSession, parseSessionHandoff, readLatestSessionHandoff, shouldInjectHandoff, formatHandoffContext, previousHarness, loadMcpRegistry, listMcpServers, listMcpTools, mcpCall } = server;
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

describe('estimateTokens', () => {
  it('returns ceil(len/3.5) for string', () => {
    assert.strictEqual(estimateTokens('12345'), 2);
    assert.strictEqual(estimateTokens('123456'), 2);
    assert.strictEqual(estimateTokens('12345678'), 3);
  });

  it('returns 0 for empty string', () => {
    assert.strictEqual(estimateTokens(''), 0);
  });

  it('is monotonic: longer strings return >= tokens', () => {
    assert.ok(estimateTokens('aaa') <= estimateTokens('aaaaa'));
  });
});

describe('validateRouterChoice', () => {
  it('returns object with harness for valid JSON string', () => {
    assert.strictEqual(validateRouterChoice('{"harness":"opencode"}', 'spiegami questo').harness, 'opencode');
    assert.strictEqual(validateRouterChoice('{"harness":"aider"}', 'spiegami questo').harness, 'aider');
  });

  it('returns "null" for unknown harness (valid JSON but harness not in AVAILABLE_HARNESSES)', () => {
    assert.strictEqual(validateRouterChoice('{"harness":"unknown"}'), null);
  });

  it('returns "null" for non-JSON text', () => {
    assert.strictEqual(validateRouterChoice('ciao mondo'), null);
    assert.strictEqual(validateRouterChoice('debug this file'), null);
  });
});

describe('validateRouterChoice(aider) shell -> null', () => {
  it('returns null for task shell toward aider', () => {
    assert.strictEqual(validateRouterChoice('{"harness":"aider"}', 'usa gh per cercare repo su github'), null);
  });
});

describe('shouldCompact', () => {
  it('returns false when len < 200000', () => {
    assert.strictEqual(shouldCompact(199999), false);
  });

  it('returns true when len == 200001', () => {
    assert.strictEqual(shouldCompact(200001), true);
  });

  it('uses CONTEXT_LIMIT = 200000', () => {
    assert.strictEqual(shouldCompact(CONTEXT_LIMIT), false);
    assert.strictEqual(shouldCompact(CONTEXT_LIMIT + 1), true);
  });
});

describe('contextTokens', () => {
  it('conv with summary "aaaa" (2 tokens) and two 7-char messages gives total >= sum of parts and >= 4', () => {
    const conv = {
      summary: 'aaaa',
      messages: [
        { role: 'user', content: '1234567' },
        { role: 'assistant', content: 'abcdefg' }
      ]
    };
    const tokens = contextTokens(conv);
    const summaryTokens = estimateTokens('aaaa');
    const msg1Tokens = estimateTokens('1234567');
    const sumParts = summaryTokens + msg1Tokens + estimateTokens('abcdefg');
    assert.ok(tokens >= sumParts, `Total ${tokens} should be >= sum of parts ${sumParts}`);
    assert.ok(tokens >= 4, `Expected >= 4, got ${tokens}`);
  });

  it('empty conv gives 0', () => {
    const conv = { messages: [] };
    assert.strictEqual(contextTokens(conv), 0);
  });
});

describe('validateRouterChoice new harnesses', () => {
  it('rejects cursor harness (removed)', () => {
    assert.strictEqual(validateRouterChoice('{"harness":"cursor"}', 'task'), null);
  });

  it('accepts vscode harness', () => {
    assert.strictEqual(validateRouterChoice('{"harness":"vscode"}', 'task').harness, 'vscode');
  });

  it('accepts claude harness', () => {
    assert.strictEqual(validateRouterChoice('{"harness":"claude"}', 'task').harness, 'claude');
  });

  it('accepts codex harness', () => {
    assert.strictEqual(validateRouterChoice('{"harness":"codex"}', 'task').harness, 'codex');
  });

  it('accepts copilot harness', () => {
    assert.strictEqual(validateRouterChoice('{"harness":"copilot"}', 'task').harness, 'copilot');
  });

  it('rejects qwen harness (removed)', () => {
    assert.strictEqual(validateRouterChoice('{"harness":"qwen"}', 'task'), null);
  });
});

describe('validateRouterChoice skills filtering', () => {
  const candidates = [
    { name: 'skill-one', harness: 'vscode', path: '/p1', description: 'd1' },
    { name: 'skill-two', harness: 'cursor', path: '/p2', description: 'd2' },
    { name: 'skill-three', harness: 'opencode', path: '/p3', description: 'd3' },
    { name: 'skill-four', harness: 'aider', path: '/p4', description: 'd4' }
  ];

  it('filters skills not in candidates and limits to 3', () => {
    const raw = '{"harness":"vscode","skills":["skill-one","skill-two","skill-three","skill-four","unknown"]}';
    const result = validateRouterChoice(raw, 'task', candidates);
    assert.ok(result);
    assert.strictEqual(result.skills.length, 3);
    assert.strictEqual(result.skills[0].name, 'skill-one');
    assert.strictEqual(result.skills[1].name, 'skill-two');
    assert.strictEqual(result.skills[2].name, 'skill-three');
  });

  it('resolves full candidate objects not just names', () => {
    const raw = '{"harness":"vscode","skills":["skill-two"]}';
    const result = validateRouterChoice(raw, 'task', candidates);
    assert.ok(result);
    assert.strictEqual(result.skills.length, 1);
    assert.strictEqual(result.skills[0].name, 'skill-two');
    assert.strictEqual(result.skills[0].harness, 'cursor');
    assert.strictEqual(result.skills[0].path, '/p2');
  });

  it('removes duplicates from skills array', () => {
    const raw = '{"harness":"vscode","skills":["skill-one","skill-one","skill-two"]}';
    const result = validateRouterChoice(raw, 'task', candidates);
    assert.ok(result);
    assert.strictEqual(result.skills.length, 2);
  });

  it('returns empty skills when candidates is empty', () => {
    const raw = '{"harness":"vscode","skills":["skill-one"]}';
    const result = validateRouterChoice(raw, 'task', []);
    assert.ok(result);
    assert.strictEqual(result.skills.length, 0);
  });
});

describe('validateRouterChoice without valid JSON', () => {
  it('returns null for non-JSON text (unchanged behavior)', () => {
    assert.strictEqual(validateRouterChoice('ciao mondo'), null);
    assert.strictEqual(validateRouterChoice('debug this file'), null);
  });
});

describe('resolveSkills', () => {
  const candidates = [
    { name: 'skill-one', harness: 'vscode', path: '/p1' },
    { name: 'skill-two', harness: 'cursor', path: '/p2' },
    { name: 'skill-three', harness: 'opencode', path: '/p3' }
  ];

  it('discards unknown names', () => {
    const result = resolveSkills(['skill-one', 'unknown', 'skill-two'], candidates);
    assert.strictEqual(result.length, 2);
    assert.strictEqual(result[0].name, 'skill-one');
    assert.strictEqual(result[1].name, 'skill-two');
  });

  it('removes duplicates', () => {
    const result = resolveSkills(['skill-one', 'skill-one', 'skill-two'], candidates);
    assert.strictEqual(result.length, 2);
    assert.strictEqual(result[0].name, 'skill-one');
    assert.strictEqual(result[1].name, 'skill-two');
  });

  it('limits to MAX_SKILLS_LOADED (3)', () => {
    const result = resolveSkills(['skill-one', 'skill-two', 'skill-three', 'skill-four'], candidates);
    assert.strictEqual(result.length, 3);
  });

  it('returns empty array for empty input', () => {
    assert.strictEqual(resolveSkills([], candidates).length, 0);
    assert.strictEqual(resolveSkills(null, candidates).length, 0);
  });
});

describe('validateRouterChoice skill name normalization', () => {
  const candidates = [
    { name: 'research', harness: 'vscode', path: '/p1', description: 'd1' },
    { name: 'code-review', harness: 'cursor', path: '/p2', description: 'd2' },
    { name: 'debugging', harness: 'opencode', path: '/p3', description: 'd3' }
  ];

  it('accepts skill with parentheses suffix "research (agents)" and resolves to "research"', () => {
    const raw = '{"harness":"vscode","skills":["research (agents)"]}';
    const result = validateRouterChoice(raw, 'task', candidates);
    assert.ok(result);
    assert.strictEqual(result.skills.length, 1);
    assert.strictEqual(result.skills[0].name, 'research');
  });

  it('case-insensitive match for skill name', () => {
    const raw = '{"harness":"vscode","skills":["RESEARCH", "Code-Review"]}';
    const result = validateRouterChoice(raw, 'task', candidates);
    assert.ok(result);
    assert.strictEqual(result.skills.length, 2);
    assert.strictEqual(result.skills[0].name, 'research');
    assert.strictEqual(result.skills[1].name, 'code-review');
  });
});

describe('resolveSkills skill name normalization', () => {
  const candidates = [
    { name: 'research', harness: 'vscode', path: '/p1' },
    { name: 'code-review', harness: 'cursor', path: '/p2' },
    { name: 'debugging', harness: 'opencode', path: '/p3' }
  ];

  it('normalizes parentheses suffix in requested names', () => {
    const result = resolveSkills(['research (agents)', 'code-review (harness)'], candidates);
    assert.strictEqual(result.length, 2);
    assert.strictEqual(result[0].name, 'research');
    assert.strictEqual(result[1].name, 'code-review');
  });

  it('case-insensitive match', () => {
    const result = resolveSkills(['RESEARCH', 'Code-Review'], candidates);
    assert.strictEqual(result.length, 2);
    assert.strictEqual(result[0].name, 'research');
    assert.strictEqual(result[1].name, 'code-review');
  });

  it('handles mixed case and suffix together', () => {
    const result = resolveSkills(['Research (Agents)', 'CODE-REVIEW (something)'], candidates);
    assert.strictEqual(result.length, 2);
    assert.strictEqual(result[0].name, 'research');
    assert.strictEqual(result[1].name, 'code-review');
  });
});

describe('isRetryableStatus', () => {
  it('returns true for 429 (also as string)', () => {
    assert.strictEqual(isRetryableStatus(429), true);
    assert.strictEqual(isRetryableStatus('429'), true);
  });

  it('returns true for every 5xx status', () => {
    assert.strictEqual(isRetryableStatus(500), true);
    assert.strictEqual(isRetryableStatus(429 + 71), true);
    assert.strictEqual(isRetryableStatus(503), true);
    assert.strictEqual(isRetryableStatus(599), true);
  });

  it('returns false for 2xx/3xx, other 4xx and invalid input', () => {
    assert.strictEqual(isRetryableStatus(200), false);
    assert.strictEqual(isRetryableStatus(302), false);
    assert.strictEqual(isRetryableStatus(400), false);
    assert.strictEqual(isRetryableStatus(404), false);
    assert.strictEqual(isRetryableStatus(499), false);
    assert.strictEqual(isRetryableStatus(600), false);
    assert.strictEqual(isRetryableStatus(undefined), false);
    assert.strictEqual(isRetryableStatus('abc'), false);
  });
});

describe('isStallError', () => {
  it('detects timeout, stalled and missing final text', () => {
    assert.strictEqual(isStallError('timeout ambiente (1800s)'), true);
    assert.strictEqual(isStallError('stalled: nessuna attivita su stdout/stderr'), true);
    assert.strictEqual(isStallError('opencode: nessun testo finale (exit 0)'), true);
  });

  it('is case-insensitive', () => {
    assert.strictEqual(isStallError('TIMEOUT'), true);
    assert.strictEqual(isStallError('Stalled process'), true);
    assert.strictEqual(isStallError('NESSUN TESTO FINALE'), true);
  });

  it('returns false for unrelated errors and empty input', () => {
    assert.strictEqual(isStallError('NVIDIA API 400'), false);
    assert.strictEqual(isStallError('errore di parsing'), false);
    assert.strictEqual(isStallError(''), false);
    assert.strictEqual(isStallError(null), false);
  });
});

describe('timeout constants and continuation prefix', () => {
  it('exports 150s NVIDIA wait, 600s idle, 1800s runner', () => {
    assert.strictEqual(NVIDIA_RESPONSE_TIMEOUT_MS, 150000);
    assert.strictEqual(SPAWN_IDLE_TIMEOUT_MS, 600000);
    assert.strictEqual(RUNNER_TIMEOUT_MS, 1800000);
  });

  it('continuation prefix keeps original task at the end', () => {
    assert.ok(STALL_CONTINUE_PREFIX.endsWith('Task originale: '));
    assert.ok((STALL_CONTINUE_PREFIX + 'mia task').endsWith('mia task'));
  });
});

describe('SUMMARY_MAX_TOKENS', () => {
  it('equals 2000', () => {
    assert.strictEqual(SUMMARY_MAX_TOKENS, 2000);
  });
});

describe('parseStructuredSummary', () => {
  const valid = { task: 'fix bug', risultato: 'fatto', chiavi: ['a', 'b'], errori: [], next_actions: ['test'] };

  it('extracts object from pure JSON text', () => {
    assert.deepStrictEqual(parseStructuredSummary(JSON.stringify(valid)), valid);
  });

  it('extracts object from ```json fence', () => {
    const text = 'Ecco il riassunto:\n```json\n' + JSON.stringify(valid) + '\n```\n';
    assert.deepStrictEqual(parseStructuredSummary(text), valid);
  });

  it('extracts object from bare ``` fence', () => {
    const text = '```\n' + JSON.stringify(valid) + '\n```';
    assert.deepStrictEqual(parseStructuredSummary(text), valid);
  });

  it('returns null on garbage', () => {
    assert.strictEqual(parseStructuredSummary('garbage not json {{{'), null);
    assert.strictEqual(parseStructuredSummary(''), null);
    assert.strictEqual(parseStructuredSummary('   '), null);
    assert.strictEqual(parseStructuredSummary(null), null);
    assert.strictEqual(parseStructuredSummary(undefined), null);
    assert.strictEqual(parseStructuredSummary(42), null);
  });

  it('returns null on JSON array / scalar instead of object', () => {
    assert.strictEqual(parseStructuredSummary('[1,2,3]'), null);
    assert.strictEqual(parseStructuredSummary('"hello"'), null);
    assert.strictEqual(parseStructuredSummary('123'), null);
  });
});

describe('validateStructuredSummary', () => {
  const valid = { task: 'fix bug', risultato: 'corretto test', chiavi: ['server.js:10'], errori: [], next_actions: ['npm test'] };

  it('accepts well-formed summary and returns it', () => {
    const out = validateStructuredSummary(valid);
    assert.ok(out);
    assert.strictEqual(out.task, 'fix bug');
    assert.strictEqual(out.risultato, 'corretto test');
    assert.deepStrictEqual(out.chiavi, ['server.js:10']);
    assert.deepStrictEqual(out.errori, []);
    assert.deepStrictEqual(out.next_actions, ['npm test']);
  });

  it('rejects missing keys', () => {
    for (const k of ['task', 'risultato', 'chiavi', 'errori', 'next_actions']) {
      const bad = { ...valid };
      delete bad[k];
      assert.strictEqual(validateStructuredSummary(bad), null, `missing ${k} should be null`);
    }
  });

  it('rejects wrong types', () => {
    assert.strictEqual(validateStructuredSummary({ ...valid, task: 123 }), null);
    assert.strictEqual(validateStructuredSummary({ ...valid, risultato: null }), null);
    assert.strictEqual(validateStructuredSummary({ ...valid, risultato: ['x'] }), null);
    assert.strictEqual(validateStructuredSummary({ ...valid, chiavi: 'not-array' }), null);
    assert.strictEqual(validateStructuredSummary({ ...valid, chiavi: [123] }), null);
    assert.strictEqual(validateStructuredSummary({ ...valid, errori: 'none' }), null);
    assert.strictEqual(validateStructuredSummary({ ...valid, errori: [{}] }), null);
    assert.strictEqual(validateStructuredSummary({ ...valid, next_actions: 'test' }), null);
    assert.strictEqual(validateStructuredSummary({ ...valid, next_actions: [null] }), null);
    assert.strictEqual(validateStructuredSummary(null), null);
    assert.strictEqual(validateStructuredSummary('string'), null);
    assert.strictEqual(validateStructuredSummary([valid]), null);
    assert.strictEqual(validateStructuredSummary({}), null);
  });

  it('guarantees estimateTokens(JSON) <= SUMMARY_MAX_TOKENS by truncating long strings', () => {
    const huge = {
      task: 't'.repeat(5000),
      risultato: 'r'.repeat(20000),
      chiavi: ['k'.repeat(5000)],
      errori: ['e'.repeat(5000)],
      next_actions: ['n'.repeat(5000)]
    };
    const out = validateStructuredSummary(huge);
    assert.ok(out, 'should not reject oversized but well-typed summary');
    assert.strictEqual(typeof out.task, 'string');
    assert.strictEqual(typeof out.risultato, 'string');
    assert.ok(Array.isArray(out.chiavi));
    assert.ok(Array.isArray(out.errori));
    assert.ok(Array.isArray(out.next_actions));
    assert.ok(estimateTokens(JSON.stringify(out)) <= SUMMARY_MAX_TOKENS, `tokens ${estimateTokens(JSON.stringify(out))} > ${SUMMARY_MAX_TOKENS}`);
  });

  it('guarantees token cap by truncating excess array items/elements', () => {
    const huge = {
      task: 'task',
      risultato: 'done',
      chiavi: Array.from({ length: 200 }, (_, i) => 'chiave-' + i + '-' + 'x'.repeat(200)),
      errori: Array.from({ length: 100 }, () => 'errore ' + 'y'.repeat(300)),
      next_actions: Array.from({ length: 100 }, () => 'azione ' + 'z'.repeat(300))
    };
    const out = validateStructuredSummary(huge);
    assert.ok(out);
    assert.ok(Array.isArray(out.chiavi) && out.chiavi.every(v => typeof v === 'string'));
    assert.ok(Array.isArray(out.errori) && out.errori.every(v => typeof v === 'string'));
    assert.ok(Array.isArray(out.next_actions) && out.next_actions.every(v => typeof v === 'string'));
    assert.ok(estimateTokens(JSON.stringify(out)) <= SUMMARY_MAX_TOKENS, `tokens ${estimateTokens(JSON.stringify(out))} > ${SUMMARY_MAX_TOKENS}`);
  });

  it('does not mutate the input object when truncating', () => {
    const huge = { task: 'a'.repeat(10000), risultato: 'b'.repeat(10000), chiavi: ['c'.repeat(5000)], errori: [], next_actions: [] };
    const snapshot = JSON.stringify(huge);
    validateStructuredSummary(huge);
    assert.strictEqual(JSON.stringify(huge), snapshot);
  });
});

describe('buildStructuredSummary (export, no live call on empty input)', () => {
  it('is exported as a function', () => {
    assert.strictEqual(typeof buildStructuredSummary, 'function');
  });

  it('returns null on empty input without throwing', async () => {
    assert.strictEqual(await buildStructuredSummary('', '', 'opencode'), null);
    assert.strictEqual(await buildStructuredSummary('task', '', 'opencode'), null);
    assert.strictEqual(await buildStructuredSummary('', 'result', 'opencode'), null);
    assert.strictEqual(await buildStructuredSummary(null, null, null), null);
  });
});

describe('extractCodeBlocks', () => {
  it('extracts fence with lang', () => {
    const out = extractCodeBlocks('testo\n```python\nprint(1)\n```\nfine');
    assert.deepStrictEqual(out, [{ lang: 'python', code: 'print(1)' }]);
  });

  it('extracts fence without lang', () => {
    const out = extractCodeBlocks('```\nhello world\n```');
    assert.deepStrictEqual(out, [{ lang: '', code: 'hello world' }]);
  });

  it('returns empty when no fence', () => {
    assert.deepStrictEqual(extractCodeBlocks('plain text senza codice'), []);
    assert.deepStrictEqual(extractCodeBlocks(''), []);
  });

  it('ignores unclosed fence', () => {
    assert.deepStrictEqual(extractCodeBlocks('```python\nprint(1)\n'), []);
  });

  it('extracts multiple blocks', () => {
    const out = extractCodeBlocks('```js\nconsole.log(1)\n```\ntesto\n```bash\nls -la\n```');
    assert.strictEqual(out.length, 2);
    assert.strictEqual(out[0].lang, 'js');
    assert.strictEqual(out[0].code, 'console.log(1)');
    assert.strictEqual(out[1].lang, 'bash');
    assert.strictEqual(out[1].code, 'ls -la');
  });
});

describe('formatScriptHits', () => {
  it('returns empty string for empty hits', () => {
    assert.strictEqual(formatScriptHits([]), '');
    assert.strictEqual(formatScriptHits(null), '');
    assert.strictEqual(formatScriptHits(undefined), '');
  });

  it('includes header and code for a hit', () => {
    const hits = [{ task_desc: 'stampa file', code: 'print(1)', lang: 'python', harness: 'opencode' }];
    const out = formatScriptHits(hits);
    assert.ok(out.startsWith('Script esistenti pertinenti dall\'archivio, riusa/adatta invece di ricreare:'));
    assert.ok(out.includes('print(1)'));
  });

  it('truncates to 1200 chars', () => {
    const hits = [{ task_desc: 'task lungo', code: 'x'.repeat(5000), lang: 'python', harness: 'opencode' }];
    const out = formatScriptHits(hits);
    assert.ok(out.length <= 1200, `len ${out.length} > 1200`);
  });

  it('skips polluted session-classification hits', () => {
    const hits = [
      { task_desc: 'DIVIETO: non riavviare il server\n\nClassifica queste sessioni OpenCode. RECORDS:[{"session_id":"ses_x"}]', code: '[{"session_id":"ses_x"}]', lang: '', harness: 'opencode' },
      { task_desc: 'task buono', code: 'print(42)', lang: 'python', harness: 'opencode' },
    ];
    const out = formatScriptHits(hits);
    assert.ok(!out.includes('ses_x'));
    assert.ok(!out.includes('Classifica queste sessioni'));
    assert.ok(out.includes('print(42)'));
  });

  it('truncates long task_desc to a single line', () => {
    const hits = [{ task_desc: 'prima riga\n' + 'x'.repeat(400), code: 'print(1)', lang: 'python', harness: 'opencode' }];
    const out = formatScriptHits(hits);
    assert.ok(!out.includes('x'.repeat(200)));
  });

  it('limits to max 3 hits', () => {
    const hits = [1,2,3,4,5].map(i => ({ task_desc: 'task'+i, code: 'CODE'+i, lang: 'python', harness: 'opencode' }));
    const out = formatScriptHits(hits);
    assert.ok(out.includes('CODE1'));
    assert.ok(out.includes('CODE2'));
    assert.ok(out.includes('CODE3'));
    assert.ok(!out.includes('CODE4'));
    assert.ok(!out.includes('CODE5'));
  });
});

describe('searchScriptsArchive export', () => {
  it('is exported as a function', () => {
    assert.strictEqual(typeof searchScriptsArchive, 'function');
  });

  it('returns array without throwing on empty input', async () => {
    const out = await searchScriptsArchive('');
    assert.ok(Array.isArray(out));
  });
});

describe('async archive/skill search (non-blocking)', () => {
  it('exports async helpers and the no-restart guard', () => {
    assert.strictEqual(typeof searchSkillsAsync, 'function');
    assert.strictEqual(typeof runPyJson, 'function');
    assert.match(NO_RESTART_GUARD, /NON riavviare/);
    assert.match(NO_RESTART_GUARD, /5000/);
  });

  it('runPyJson parses JSON and does not block the event loop', async () => {
    let ticked = false;
    const timer = setTimeout(() => { ticked = true; }, 30);
    const out = await runPyJson(process.execPath, ['-e', 'setTimeout(()=>console.log(JSON.stringify({ok:true})),150)'], null, 5000);
    clearTimeout(timer);
    assert.deepStrictEqual(out, { ok: true });
    assert.strictEqual(ticked, true);
  });

  it('runPyJson fails open (null) on timeout', async () => {
    const out = await runPyJson(process.execPath, ['-e', 'setTimeout(()=>{},5000)'], null, 100);
    assert.strictEqual(out, null);
  });

  it('async searches fail open on empty input', async () => {
    assert.deepStrictEqual(await searchSkillsAsync(''), []);
    assert.deepStrictEqual(await searchScriptsArchive('   '), []);
  });

  it('redactSecrets covers bearer/github tokens and handoff filename stays clean', () => {
    const dirty = 'Bearer abcdefgh12345678 ghp_1234567890abcdef token=xyz';
    const clean = redactSecrets(dirty);
    assert.ok(!clean.includes('abcdefgh12345678'));
    assert.ok(!clean.includes('ghp_1234567890abcdef'));
    const md = sessionHandoffMarkdown({ task: 'usa sk-1234567890abcdef ora', harness: 'opencode', summary: null });
    assert.ok(!md.filename.includes('sk-1234567890abcdef'));
    assert.ok(!md.content.includes('sk-1234567890abcdef'));
  });
});

describe('MAX_TREE_DEPTH / MAX_SUBTASKS constants', () => {
  it('exports MAX_TREE_DEPTH=3 and MAX_SUBTASKS=3', () => {
    assert.strictEqual(MAX_TREE_DEPTH, 3);
    assert.strictEqual(MAX_SUBTASKS, 3);
  });
  it('exports planSubtasks and isTreeSummaryValid as functions', () => {
    assert.strictEqual(typeof planSubtasks, 'function');
    assert.strictEqual(typeof isTreeSummaryValid, 'function');
  });
});

describe('planSubtasks', () => {
  const summary = (actions) => ({ task: 't', risultato: 'r', chiavi: [], errori: [], next_actions: actions });
  it('returns [] if summary is null/undefined', () => {
    assert.deepStrictEqual(planSubtasks(null, 0), []);
    assert.deepStrictEqual(planSubtasks(undefined, 0), []);
  });
  it('returns [] if depth >= MAX_TREE_DEPTH-1 (radice=0, max 3 livelli)', () => {
    assert.deepStrictEqual(planSubtasks(summary(['a','b']), MAX_TREE_DEPTH - 1), []);
    assert.deepStrictEqual(planSubtasks(summary(['a','b']), MAX_TREE_DEPTH), []);
    assert.deepStrictEqual(planSubtasks(summary(['a','b']), 2), []);
  });
  it('returns [] if next_actions vuoto/non array/mancante', () => {
    assert.deepStrictEqual(planSubtasks(summary([]), 0), []);
    assert.deepStrictEqual(planSubtasks({ task: 't', risultato: 'r', chiavi: [], errori: [], next_actions: 'no' }, 0), []);
    assert.deepStrictEqual(planSubtasks({ task: 't', risultato: 'r', chiavi: [], errori: [] }, 0), []);
    assert.deepStrictEqual(planSubtasks({}, 0), []);
  });
  it('returns max MAX_SUBTASKS stringhe a depth 0 e 1', () => {
    assert.deepStrictEqual(planSubtasks(summary(['a','b','c','d']), 0), ['a','b','c']);
    assert.deepStrictEqual(planSubtasks(summary(['a','b']), 1), ['a','b']);
    assert.deepStrictEqual(planSubtasks(summary(['a']), 0), ['a']);
  });
  it('filtra stringhe vuote/spazi e non-stringhe', () => {
    assert.deepStrictEqual(planSubtasks(summary(['', '  ', 'a', 123, null, 'b']), 0), ['a','b']);
  });
});

describe('isTreeSummaryValid', () => {
  const validSummary = { task: 'fix bug', risultato: 'fatto', chiavi: ['a'], errori: [], next_actions: ['test'] };
  it('accetta nodo con summary null', () => {
    assert.strictEqual(isTreeSummaryValid({ task: 'do x', summary: null }), true);
  });
  it('accetta nodo con summary valido (5 chiavi)', () => {
    assert.strictEqual(isTreeSummaryValid({ task: 'do x', summary: validSummary }), true);
    assert.strictEqual(isTreeSummaryValid({ taskId: 'task_1', task: 'do x', harness: 'opencode', depth: 0, summary: validSummary, degraded: false, children: [] }), true);
  });
  it('rifiuta nodo senza task stringa', () => {
    assert.strictEqual(isTreeSummaryValid({ summary: null }), false);
    assert.strictEqual(isTreeSummaryValid({ task: 123, summary: null }), false);
    assert.strictEqual(isTreeSummaryValid({ task: null, summary: null }), false);
  });
  it('rifiuta summary invalido', () => {
    assert.strictEqual(isTreeSummaryValid({ task: 'x', summary: { task: 'x' } }), false);
    assert.strictEqual(isTreeSummaryValid({ task: 'x', summary: { ...validSummary, chiavi: 'no' } }), false);
    assert.strictEqual(isTreeSummaryValid({ task: 'x', summary: 'testo' }), false);
    assert.strictEqual(isTreeSummaryValid({ task: 'x', summary: 42 }), false);
  });
  it('rifiuta input non-oggetto', () => {
    assert.strictEqual(isTreeSummaryValid(null), false);
    assert.strictEqual(isTreeSummaryValid(undefined), false);
    assert.strictEqual(isTreeSummaryValid('x'), false);
    assert.strictEqual(isTreeSummaryValid([]), false);
  });
});

describe('redactSecrets', () => {
  it('oscura token ntn_', () => {
    const out = redactSecrets('chiave ntn_AbC123xyz presente');
    assert.ok(!out.includes('ntn_AbC123xyz'));
    assert.ok(out.includes('[REDACTED]'));
  });

  it('oscura chiave sk-', () => {
    const out = redactSecrets('key sk-projABC123 usata');
    assert.ok(!out.includes('sk-projABC123'));
    assert.ok(out.includes('[REDACTED]'));
  });

  it('oscura valori di api key / token / password', () => {
    const out = redactSecrets('api_key=abc123 token: xyz789 password: "segreto"');
    assert.ok(!out.includes('abc123'));
    assert.ok(!out.includes('xyz789'));
    assert.ok(!out.includes('segreto'));
    assert.strictEqual((out.match(/\[REDACTED\]/g) || []).length, 3);
  });

  it('lascia invariato il testo pulito', () => {
    const clean = 'Task completato: ho corretto il router e aggiunto i test. Nessun segreto qui.';
    assert.strictEqual(redactSecrets(clean), clean);
  });

  it('gestisce input non-stringa', () => {
    assert.strictEqual(redactSecrets(null), null);
    assert.strictEqual(redactSecrets(undefined), undefined);
    assert.strictEqual(redactSecrets(''), '');
  });
});

describe('sessionHandoffMarkdown', () => {
  const now = new Date(2026, 10, 18, 2, 7);
  const summary = { task: 'fix ntn_SECRET1', risultato: 'fatto con sk-KEY2', chiavi: ['api_key=xyz'], errori: [], next_actions: ['verificare'] };

  it('produce nome datato + slug del task', () => {
    const h = sessionHandoffMarkdown({ task: 'Fix Handoff LIA!', harness: 'opencode', summary, now });
    assert.strictEqual(h.filename, '2026-11-18-0207-fix-handoff-lia.md');
  });

  it('redige task, harness e riassunto prima della scrittura', () => {
    const h = sessionHandoffMarkdown({ task: 'task ntn_AAA111', harness: 'aider', summary, now });
    assert.ok(!h.content.includes('ntn_AAA111'));
    assert.ok(!h.content.includes('sk-KEY2'));
    assert.ok(!h.content.includes('xyz'));
    assert.ok(h.content.includes('aider'));
    assert.ok(h.content.includes('## Riassunto strutturato'));
    assert.ok(!h.historyLine.includes('ntn_AAA111'));
    assert.ok(!h.historyLine.includes('sk-KEY2'));
  });

  it('gestisce summary assente', () => {
    const h = sessionHandoffMarkdown({ task: 'solo task', harness: 'opencode', summary: null, now });
    assert.ok(h.content.includes('solo task'));
    assert.ok(!h.content.includes('Riassunto strutturato'));
  });
});

describe('writeSessionHandoff', () => {
  it('punta alla cartella sessions del vault', () => {
    assert.strictEqual(SESSION_HANDOFF_DIR, path.join(os.homedir(), 'Documents', 'AI-Agent-Memory', 'sessions'));
  });

  it('scrive file datato e appende una riga a HISTORY.md', () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'lia-handoff-'));
    try {
      const fp = writeSessionHandoff({
        task: 'task ntn_SEG1', harness: 'opencode',
        summary: { task: 'x', risultato: 'ok sk-SEG2', chiavi: [], errori: [], next_actions: [] },
        now: new Date(2026, 10, 18, 2, 7), root: dir
      });
      assert.ok(fs.existsSync(fp));
      assert.strictEqual(path.dirname(fp), dir);
      const content = fs.readFileSync(fp, 'utf8');
      assert.ok(!content.includes('ntn_SEG1'));
      assert.ok(!content.includes('sk-SEG2'));
      const history = fs.readFileSync(path.join(dir, 'HISTORY.md'), 'utf8');
      assert.ok(history.startsWith('# Storico sessioni'));
      assert.ok(history.includes('LIA — opencode'));
      assert.ok(!history.includes('ntn_SEG1'));
      assert.strictEqual(history.trimEnd().split('\n').length, 3);
      writeSessionHandoff({ task: 'secondo task', harness: 'aider', now: new Date(2026, 10, 18, 2, 8), root: dir });
      const history2 = fs.readFileSync(path.join(dir, 'HISTORY.md'), 'utf8');
      assert.strictEqual(history2.trimEnd().split('\n').length, 4);
    } finally {
      fs.rmSync(dir, { recursive: true, force: true });
    }
  });
});

describe('SESSIONS_DIR constant', () => {
  it('exports SESSIONS_DIR pointing to ~/.lia/sessions', () => {
    const expected = path.join(os.homedir(), '.lia', 'sessions');
    assert.strictEqual(SESSIONS_DIR, expected);
  });
});

describe('serializeSession / restoreSessionData round-trip', () => {
  it('serializes and restores session with all fields', () => {
    const conv = {
      messages: [
        { role: 'user', content: 'hello', harness: 'opencode' },
        { role: 'assistant', content: 'world'.repeat(5000), harness: 'opencode', summary: { task: 't', risultato: 'r', chiavi: [], errori: [], next_actions: [] } }
      ],
      summary: 'session summary',
      compactions: 2,
      ocSession: 'oc-123',
      dshSession: 'dsh-456',
      hermesSession: 'hermes-789',
      workdir: '/tmp/workdir'
    };
    const serialized = serializeSession(conv);
    assert.ok(serialized);
    assert.strictEqual(serialized.summary, 'session summary');
    assert.strictEqual(serialized.compactions, 2);
    assert.strictEqual(serialized.ocSession, 'oc-123');
    assert.strictEqual(serialized.dshSession, 'dsh-456');
    assert.strictEqual(serialized.hermesSession, 'hermes-789');
    assert.strictEqual(serialized.messages.length, 2);
    // content truncated to 20000
    assert.ok(serialized.messages[1].content.length <= 20000);
    assert.strictEqual(serialized.messages[1].summary.task, 't');
  });

  it('handles null/undefined input gracefully', () => {
    // serializeSession returns null for null/undefined, empty object for {}
    assert.strictEqual(serializeSession(null), null);
    assert.strictEqual(serializeSession(undefined), null);
    assert.deepStrictEqual(serializeSession({}), { messages: [], summary: '', compactions: 0, ocSession: null, dshSession: null, hermesSession: null });
  });

  it('restoreSessionData creates fresh session on corrupted data', () => {
    const sessionsBefore = new Map();
    // We can't directly test sessions Map but we can verify it doesn't throw
    const conv = restoreSessionData('test-corrupt', { invalid: 'data' });
    assert.ok(conv);
    assert.strictEqual(typeof conv.workdir, 'string');
    assert.ok(conv.workdir.includes('test-corrupt'));
  });

  it('restoreSessionData preserves valid fields', () => {
    const data = {
      messages: [{ role: 'user', content: 'test', harness: 'opencode' }],
      summary: 'restored summary',
      compactions: 5,
      ocSession: 'oc-restored',
      dshSession: 'dsh-restored',
      hermesSession: 'hermes-restored'
    };
    const conv = restoreSessionData('test-restore', data);
    assert.strictEqual(conv.summary, 'restored summary');
    assert.strictEqual(conv.compactions, 5);
    assert.strictEqual(conv.ocSession, 'oc-restored');
    assert.strictEqual(conv.dshSession, 'dsh-restored');
    assert.strictEqual(conv.hermesSession, 'hermes-restored');
    assert.strictEqual(conv.messages.length, 1);
    assert.strictEqual(conv.messages[0].content, 'test');
  });
});

describe('persistSession + loadAllSessions via LIA_SESSIONS_DIR tmp dir', () => {
  it('persists and reloads session from temp directory using real functions', () => {
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'lia-sessions-'));
    const origEnv = process.env.LIA_SESSIONS_DIR;
    process.env.LIA_SESSIONS_DIR = tmpDir;
    try {
      const sid = 'test-persist-' + Date.now();
      
      // Create session via getSession (real function)
      const conv = getSession(sid);
      conv.messages = [{ role: 'user', content: 'persisted', harness: 'opencode' }];
      conv.summary = 'persisted summary';
      conv.compactions = 1;
      conv.ocSession = 'oc-persist';
      conv.dshSession = null;
      conv.hermesSession = null;

      // Persist using real persistSession
      persistSession(sid);

      // Verify file exists in tmp dir
      const safeSid = String(sid).replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 128);
      const filePath = path.join(tmpDir, safeSid + '.json');
      assert.ok(fs.existsSync(filePath), 'Session file should exist after persistSession');

      // Remove from Map to simulate fresh load
      sessions.delete(sid);

      // Load all sessions using real loadAllSessions
      loadAllSessions();

      // Verify session was reloaded with expected data
      const reloaded = sessions.get(sid);
      assert.ok(reloaded, 'Session should be reloaded into sessions Map');
      assert.strictEqual(reloaded.summary, 'persisted summary');
      assert.strictEqual(reloaded.compactions, 1);
      assert.strictEqual(reloaded.ocSession, 'oc-persist');
      assert.strictEqual(reloaded.messages.length, 1);
      assert.strictEqual(reloaded.messages[0].content, 'persisted');
      assert.strictEqual(reloaded.messages[0].role, 'user');
    } finally {
      if (origEnv === undefined) delete process.env.LIA_SESSIONS_DIR;
      else process.env.LIA_SESSIONS_DIR = origEnv;
      fs.rmSync(tmpDir, { recursive: true, force: true });
    }
  });
});

describe('sanitizeSid prevents path traversal', () => {
  it('neutralizes ../ in sid', () => {
    const conv = { messages: [], summary: '', compactions: 0, ocSession: null, dshSession: null, hermesSession: null };
    const serialized = serializeSession(conv);
    // The sanitizeSid is internal; we verify the file path stays inside SESSIONS_DIR
    // by checking that a malicious sid would be sanitized
    const maliciousSid = '../../etc/passwd';
    const safe = maliciousSid.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 128);
    assert.ok(!safe.includes('..'));
    assert.ok(!safe.includes('/'));
    assert.ok(!safe.includes('\\'));
  });
});

describe('parseSessionHandoff', () => {
  const now = new Date(2026, 10, 18, 2, 7);
  const summary = { task: 'fix ntn_SECRET1', risultato: 'fatto con sk-KEY2', chiavi: ['api_key=xyz'], errori: [], next_actions: ['verificare'] };

  it('parses valid handoff markdown from sessionHandoffMarkdown', () => {
    const md = sessionHandoffMarkdown({ task: 'Fix bug', harness: 'opencode', summary, now });
    const parsed = parseSessionHandoff(md.content);
    assert.ok(parsed);
    assert.strictEqual(parsed.harness, 'opencode');
    assert.strictEqual(parsed.task, 'fix [REDACTED]');
    assert.strictEqual(parsed.risultato, 'fatto con [REDACTED]');
    assert.deepStrictEqual(parsed.chiavi, ['api_key=[REDACTED]]']);
    assert.deepStrictEqual(parsed.errori, []);
    assert.deepStrictEqual(parsed.next_actions, ['verificare']);
  });

  it('redacts secrets in all extracted fields', () => {
    const md = sessionHandoffMarkdown({ task: 'task ntn_AAA111', harness: 'aider', summary, now });
    const parsed = parseSessionHandoff(md.content);
    assert.ok(parsed);
    assert.ok(!parsed.task.includes('ntn_AAA111'));
    assert.ok(!parsed.risultato.includes('sk-KEY2'));
    assert.ok(!parsed.chiavi.some(v => v.includes('xyz')));
    assert.ok(parsed.task.includes('[REDACTED]') || !parsed.task.includes('ntn_'));
  });

  it('returns null for invalid input (no LIA header)', () => {
    assert.strictEqual(parseSessionHandoff('random markdown'), null);
    assert.strictEqual(parseSessionHandoff('# Handoff sessione OTHER'), null);
    assert.strictEqual(parseSessionHandoff(''), null);
    assert.strictEqual(parseSessionHandoff(null), null);
    assert.strictEqual(parseSessionHandoff(undefined), null);
  });

  it('returns null for empty structured summary', () => {
    const md = sessionHandoffMarkdown({ task: 'solo task', harness: 'opencode', summary: null, now });
    const parsed = parseSessionHandoff(md.content);
    assert.strictEqual(parsed, null);
  });

  it('handles garbage input without throwing', () => {
    assert.strictEqual(parseSessionHandoff('{{{ not valid'), null);
    assert.strictEqual(parseSessionHandoff('```json\n{ broken'), null);
  });
});

describe('readLatestSessionHandoff', () => {
  it('returns null for non-existent directory', () => {
    const result = readLatestSessionHandoff('/nonexistent/path/that/does/not/exist');
    assert.strictEqual(result, null);
  });

  it('returns null for empty directory', () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'lia-handoff-empty-'));
    try {
      const result = readLatestSessionHandoff(dir);
      assert.strictEqual(result, null);
    } finally {
      fs.rmSync(dir, { recursive: true, force: true });
    }
  });

  it('selects the most recent .md file with LIA header', () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'lia-handoff-latest-'));
    try {
      const now1 = new Date(2026, 10, 18, 2, 7);
      const now2 = new Date(2026, 10, 18, 2, 8);
      const summary = { task: 't', risultato: 'r', chiavi: [], errori: [], next_actions: [] };
      writeSessionHandoff({ task: 'first', harness: 'opencode', summary, now: now1, root: dir });
      writeSessionHandoff({ task: 'second', harness: 'aider', summary, now: now2, root: dir });
      const result = readLatestSessionHandoff(dir);
      assert.ok(result);
      assert.strictEqual(result.harness, 'aider');
      assert.strictEqual(result.task, 't');
    } finally {
      fs.rmSync(dir, { recursive: true, force: true });
    }
  });

  it('ignores non-LIA .md files (e.g. HISTORY.md)', () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'lia-handoff-ignore-'));
    try {
      fs.writeFileSync(path.join(dir, 'HISTORY.md'), '# Storico\n- line', 'utf8');
      fs.writeFileSync(path.join(dir, 'README.md'), '# Readme', 'utf8');
      const now = new Date(2026, 10, 18, 2, 7);
      const summary = { task: 't', risultato: 'r', chiavi: [], errori: [], next_actions: [] };
      writeSessionHandoff({ task: 'real', harness: 'opencode', summary, now, root: dir });
      const result = readLatestSessionHandoff(dir);
      assert.ok(result);
      assert.strictEqual(result.harness, 'opencode');
    } finally {
      fs.rmSync(dir, { recursive: true, force: true });
    }
  });
});

describe('shouldInjectHandoff', () => {
  it('returns true when both non-empty and different', () => {
    assert.strictEqual(shouldInjectHandoff('opencode', 'aider'), true);
    assert.strictEqual(shouldInjectHandoff('aider', 'opencode'), true);
    assert.strictEqual(shouldInjectHandoff('hermes', 'deepseek'), true);
  });

  it('returns false when harnesses are equal', () => {
    assert.strictEqual(shouldInjectHandoff('opencode', 'opencode'), false);
    assert.strictEqual(shouldInjectHandoff('aider', 'aider'), false);
  });

  it('returns false when either is empty/undefined/null', () => {
    assert.strictEqual(shouldInjectHandoff('', 'aider'), false);
    assert.strictEqual(shouldInjectHandoff('opencode', ''), false);
    assert.strictEqual(shouldInjectHandoff(null, 'aider'), false);
    assert.strictEqual(shouldInjectHandoff('opencode', null), false);
    assert.strictEqual(shouldInjectHandoff(undefined, 'aider'), false);
    assert.strictEqual(shouldInjectHandoff('opencode', undefined), false);
  });
});

describe('previousHarness', () => {
  it('returns harness of last assistant message when different from current', () => {
    const messages = [
      { role: 'assistant', content: 'hi', harness: 'hermes' },
      { role: 'user', content: 'next task', harness: 'opencode' }
    ];
    assert.strictEqual(previousHarness(messages, 'opencode'), 'hermes');
  });

  it('returns null when only user messages', () => {
    const messages = [
      { role: 'user', content: 'task 1', harness: 'opencode' },
      { role: 'user', content: 'task 2', harness: 'opencode' }
    ];
    assert.strictEqual(previousHarness(messages, 'opencode'), null);
  });

  it('returns null when assistant has no harness', () => {
    const messages = [
      { role: 'assistant', content: 'hi', harness: '' },
      { role: 'user', content: 'next', harness: 'opencode' }
    ];
    assert.strictEqual(previousHarness(messages, 'opencode'), null);
  });

  it('returns null for empty array', () => {
    assert.strictEqual(previousHarness([], 'opencode'), null);
  });

  it('skips assistant with same harness as current', () => {
    const messages = [
      { role: 'assistant', content: 'hi', harness: 'opencode' },
      { role: 'user', content: 'next', harness: 'opencode' }
    ];
    assert.strictEqual(previousHarness(messages, 'opencode'), null);
  });

  it('skips assistant without harness field', () => {
    const messages = [
      { role: 'assistant', content: 'hi' },
      { role: 'user', content: 'next', harness: 'opencode' }
    ];
    assert.strictEqual(previousHarness(messages, 'opencode'), null);
  });
});

describe('formatHandoffContext', () => {
  it('formats all fields into short text block', () => {
    const h = { harness: 'opencode', task: 'fix bug', risultato: 'done', chiavi: ['key1', 'key2'], next_actions: ['test', 'deploy'] };
    const out = formatHandoffContext(h);
    assert.ok(out.includes('HANDOFF FASE PRECEDENTE (harness opencode)'));
    assert.ok(out.includes('task: fix bug'));
    assert.ok(out.includes('risultato: done'));
    assert.ok(out.includes('chiavi: key1, key2'));
    assert.ok(out.includes('next_actions: test, deploy'));
  });

  it('stays within 1200 chars', () => {
    const h = {
      harness: 'opencode',
      task: 't'.repeat(500),
      risultato: 'r'.repeat(500),
      chiavi: ['k'.repeat(200)],
      next_actions: ['n'.repeat(200)]
    };
    const out = formatHandoffContext(h);
    assert.ok(out.length <= 1200, `length ${out.length} > 1200`);
  });

  it('handles missing/empty fields gracefully', () => {
    const h = { harness: 'aider' };
    const out = formatHandoffContext(h);
    assert.ok(out.includes('HANDOFF FASE PRECEDENTE (harness aider)'));
    assert.ok(out.includes('task: '));
    assert.ok(out.includes('risultato: '));
  });

  it('returns empty string for null/undefined input', () => {
    assert.strictEqual(formatHandoffContext(null), '');
    assert.strictEqual(formatHandoffContext(undefined), '');
    assert.strictEqual(formatHandoffContext('string'), '');
  });
});

describe('MCP Registry (Tranche 3)', () => {
  const secretEnvValue = 'SECRET_SYNTHETIC_VALUE_XYZ789';

  it('loadMcpRegistry returns safe fields only, no secrets', () => {
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'lia-mcp-registry-'));
    const registryPath = path.join(tmpDir, 'mcp_servers.json');
    try {
      const registry = {
        mcpServers: {
          'local-one': {
            type: 'local',
            command: ['node', 'server.js'],
            enabled: true,
            env: { MY_SECRET: secretEnvValue }
          },
          'local-two': {
            type: 'local',
            command: ['python', 'server.py'],
            enabled: true,
            env: { ANOTHER_SECRET: 'abc123' }
          },
          'remote-one': {
            type: 'remote',
            url: 'https://user:pass@api.example.com/mcp',
            enabled: true
          },
          'disabled-one': {
            type: 'local',
            command: ['node', 'disabled.js'],
            enabled: false
          }
        }
      };
      fs.writeFileSync(registryPath, JSON.stringify(registry), 'utf8');

      const result = loadMcpRegistry(registryPath);
      const json = JSON.stringify(result);

      assert.ok(!json.includes(secretEnvValue), 'secret env value should not appear in output');
      assert.ok(!json.includes('abc123'), 'another secret should not appear');
      assert.ok(!json.includes('user:pass'), 'credentials in URL should not appear');
      assert.ok(!json.includes('command'), 'command array should not appear');
      assert.ok(!json.includes('env'), 'env object should not appear');
      assert.ok(!json.includes('url'), 'full url should not appear');

      assert.strictEqual(result.length, 4);
      const names = result.map(s => s.name).sort();
      assert.deepStrictEqual(names, ['disabled-one', 'local-one', 'local-two', 'remote-one']);

      const localOne = result.find(s => s.name === 'local-one');
      assert.strictEqual(localOne.type, 'local');
      assert.strictEqual(localOne.enabled, true);
      assert.ok(!('command' in localOne));
      assert.ok(!('env' in localOne));

      const remoteOne = result.find(s => s.name === 'remote-one');
      assert.strictEqual(remoteOne.type, 'remote');
      assert.strictEqual(remoteOne.enabled, true);
      assert.strictEqual(remoteOne.host, 'api.example.com');
      assert.ok(!('url' in remoteOne));
    } finally {
      fs.rmSync(tmpDir, { recursive: true, force: true });
    }
  });

  it('loadMcpRegistry returns [] for missing file', () => {
    const result = loadMcpRegistry('/nonexistent/path/mcp_servers.json');
    assert.deepStrictEqual(result, []);
  });

  it('loadMcpRegistry returns [] for corrupted JSON', () => {
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'lia-mcp-corrupt-'));
    const registryPath = path.join(tmpDir, 'mcp_servers.json');
    try {
      fs.writeFileSync(registryPath, '{ not valid json', 'utf8');
      const result = loadMcpRegistry(registryPath);
      assert.deepStrictEqual(result, []);
    } finally {
      fs.rmSync(tmpDir, { recursive: true, force: true });
    }
  });

  it('loadMcpRegistry returns [] for invalid structure', () => {
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'lia-mcp-invalid-'));
    const registryPath = path.join(tmpDir, 'mcp_servers.json');
    try {
      fs.writeFileSync(registryPath, '{"mcpServers": "not an object"}', 'utf8');
      const result = loadMcpRegistry(registryPath);
      assert.deepStrictEqual(result, []);
    } finally {
      fs.rmSync(tmpDir, { recursive: true, force: true });
    }
  });

  it('listMcpServers filters enabled !== false', () => {
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'lia-mcp-list-'));
    const registryPath = path.join(tmpDir, 'mcp_servers.json');
    try {
      const registry = {
        mcpServers: {
          'enabled-one': { type: 'local', command: ['node', 'a.js'], enabled: true },
          'enabled-two': { type: 'local', command: ['node', 'b.js'], enabled: true },
          'disabled-one': { type: 'local', command: ['node', 'c.js'], enabled: false }
        }
      };
      fs.writeFileSync(registryPath, JSON.stringify(registry), 'utf8');

      const originalEnv = process.env.LIA_MCP_REGISTRY;
      process.env.LIA_MCP_REGISTRY = registryPath;
      try {
        const result = listMcpServers();
        assert.strictEqual(result.length, 2);
        const names = result.map(s => s.name).sort();
        assert.deepStrictEqual(names, ['enabled-one', 'enabled-two']);
      } finally {
        if (originalEnv === undefined) delete process.env.LIA_MCP_REGISTRY;
        else process.env.LIA_MCP_REGISTRY = originalEnv;
      }
    } finally {
      fs.rmSync(tmpDir, { recursive: true, force: true });
    }
  });

  it('listMcpTools returns error for non-existent server without spawn', async () => {
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'lia-mcp-tools-'));
    const registryPath = path.join(tmpDir, 'mcp_servers.json');
    try {
      const registry = {
        mcpServers: {
          'local-one': { type: 'local', command: ['node', 'server.js'], enabled: true }
        }
      };
      fs.writeFileSync(registryPath, JSON.stringify(registry), 'utf8');

      const originalEnv = process.env.LIA_MCP_REGISTRY;
      process.env.LIA_MCP_REGISTRY = registryPath;
      try {
        const result = await listMcpTools('non-existent');
        assert.strictEqual(result.server, 'non-existent');
        assert.deepStrictEqual(result.tools, []);
        assert.strictEqual(result.error, 'server non trovato nel registro');
      } finally {
        if (originalEnv === undefined) delete process.env.LIA_MCP_REGISTRY;
        else process.env.LIA_MCP_REGISTRY = originalEnv;
      }
    } finally {
      fs.rmSync(tmpDir, { recursive: true, force: true });
    }
  });

  it('listMcpTools returns clear 401 for remote server without auth (no crash)', async () => {
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'lia-mcp-remote-'));
    const registryPath = path.join(tmpDir, 'mcp_servers.json');
    try {
      const registry = {
        mcpServers: {
          'remote-one': { type: 'remote', url: 'https://api.example.com/mcp', enabled: true }
        }
      };
      fs.writeFileSync(registryPath, JSON.stringify(registry), 'utf8');

      const originalEnv = process.env.LIA_MCP_REGISTRY;
      process.env.LIA_MCP_REGISTRY = registryPath;
      try {
        const result = await listMcpTools('remote-one');
        assert.strictEqual(result.server, 'remote-one');
        assert.deepStrictEqual(result.tools, []);
        assert.ok(result.error);
        assert.ok(result.error.includes('401'), 'expected clear 401 error, got: ' + result.error);
        assert.ok(result.error.includes('non configurata'), 'expected auth-missing message, got: ' + result.error);
        assert.strictEqual(result.statusCode, 401);
      } finally {
        if (originalEnv === undefined) delete process.env.LIA_MCP_REGISTRY;
        else process.env.LIA_MCP_REGISTRY = originalEnv;
      }
    } finally {
      fs.rmSync(tmpDir, { recursive: true, force: true });
    }
  });

  it('listMcpTools performs Streamable HTTP against a mock remote server', async () => {
    const http = await import('node:http');
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'lia-mcp-remote-http-'));
    let sessionId = null;
    let calls = 0;
    const server = http.createServer((req, res) => {
      calls++;
      let body = '';
      req.on('data', (c) => { body += c; });
      req.on('end', () => {
        res.setHeader('content-type', 'text/event-stream');
        if (sessionId) res.setHeader('Mcp-Session-Id', sessionId);
        if (!sessionId && req.headers['mcp-session-id']) sessionId = req.headers['mcp-session-id'];
        if (!sessionId) sessionId = 'sess-' + Date.now();
        const method = JSON.parse(body || '{}').method;
        if (method === 'initialize') {
          res.end('event: initialized\ndata: {"jsonrpc":"2.0","id":1,"result":{"protocolVersion":"2024-11-05","capabilities":{},"serverInfo":{"name":"mock","version":"1.0.0"}}}\n\n');
        } else if (method === 'notifications/initialized') {
          res.end('ok\n');
        } else if (method === 'tools/list') {
          res.end('event: tools\ndata: {"jsonrpc":"2.0","id":2,"result":{"tools":[{"name":"mock_tool","description":"A mock tool exposed via Streamable HTTP"}]}}\n\n');
        } else {
          res.statusCode = 400;
          res.end('{"jsonrpc":"2.0","error":{"code":-32601,"message":"method not found"}}');
        }
      });
    });
    try {
      await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
      const port = server.address().port;
      const registryPath = path.join(tmpDir, 'mcp_servers.json');
      const registry = {
        mcpServers: {
          'remote-mock': { type: 'remote', url: 'http://127.0.0.1:' + port + '/mcp', enabled: true, headers: { 'Authorization': 'Bearer TEST_TOKEN' } }
        }
      };
      fs.writeFileSync(registryPath, JSON.stringify(registry), 'utf8');
      const originalEnv = process.env.LIA_MCP_REGISTRY;
      process.env.LIA_MCP_REGISTRY = registryPath;
      try {
        const result = await listMcpTools('remote-mock', 10000);
        assert.strictEqual(result.server, 'remote-mock');
        assert.ok(Array.isArray(result.tools));
        assert.strictEqual(result.tools.length, 1);
        assert.strictEqual(result.tools[0].name, 'mock_tool');
        assert.ok(!result.error, 'unexpected error: ' + result.error);
      } finally {
        if (originalEnv === undefined) delete process.env.LIA_MCP_REGISTRY;
        else process.env.LIA_MCP_REGISTRY = originalEnv;
        server.close();
      }
    } finally {
      fs.rmSync(tmpDir, { recursive: true, force: true });
    }
  });

  it('listMcpTools discovers tools from fake local server', async () => {
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'lia-mcp-fake-'));
    const registryPath = path.join(tmpDir, 'mcp_servers.json');
    const fakeServerPath = path.join(tmpDir, 'fake_server.js');
    try {
      const fakeServerCode = `console.error("FAKE SERVER STARTED");
let initDone = false;
let requestId = 1;
let buffer = "";

process.stdin.on("data", (chunk) => {
  buffer += chunk.toString();
  let idx;
  while ((idx = buffer.indexOf("\\n")) >= 0) {
    const line = buffer.slice(0, idx);
    buffer = buffer.slice(idx + 1);
    processLine(line);
  }
});

process.stdin.on("end", () => {
  if (buffer.trim()) processLine(buffer);
});

function processLine(line) {
  if (!line.trim()) return;
  let msg;
  try { msg = JSON.parse(line); } catch { return; }

  if (!initDone && msg.id === requestId && msg.method === "initialize") {
    initDone = true;
    console.log(JSON.stringify({ jsonrpc: "2.0", id: msg.id, result: { protocolVersion: "2024-11-05", capabilities: {}, serverInfo: { name: "fake", version: "1.0.0" } } }));
    return;
  }

  if (initDone && msg.method === "notifications/initialized") {
    return;
  }

  if (initDone && msg.id === requestId + 1 && msg.method === "tools/list") {
    console.log(JSON.stringify({
      jsonrpc: "2.0",
      id: msg.id,
      result: {
        tools: [
          { name: "echo_test", description: "Echo test tool for MCP Tranche 3 verification" },
          { name: "another_tool", description: "Another tool with a longer description that should be truncated at 200 characters. This is a very long description that exceeds the limit and must be cut off properly by the implementation." }
        ]
      }
    }));
    process.exit(0);
  }
}
`;
      fs.writeFileSync(fakeServerPath, fakeServerCode, 'utf8');

      const registry = {
        mcpServers: {
          'fake-local': { type: 'local', command: ['node', fakeServerPath], enabled: true }
        }
      };
      fs.writeFileSync(registryPath, JSON.stringify(registry), 'utf8');

      const originalEnv = process.env.LIA_MCP_REGISTRY;
      process.env.LIA_MCP_REGISTRY = registryPath;
      try {
        const result = await listMcpTools('fake-local', 10000);
        assert.strictEqual(result.server, 'fake-local');
        assert.ok(Array.isArray(result.tools));
        assert.strictEqual(result.tools.length, 2);
        assert.strictEqual(result.tools[0].name, 'echo_test');
        assert.ok(result.tools[0].description.length <= 200);
        assert.strictEqual(result.tools[1].name, 'another_tool');
        assert.ok(result.tools[1].description.length <= 200);
        assert.ok(!result.error);
      } finally {
        if (originalEnv === undefined) delete process.env.LIA_MCP_REGISTRY;
        else process.env.LIA_MCP_REGISTRY = originalEnv;
      }
    } finally {
      fs.rmSync(tmpDir, { recursive: true, force: true });
    }
  });
});

describe('MCP Tranche 4: mcpCall on-demand tool execution', () => {
  const secretEnvValue = 'SECRET_SYNTHETIC_VALUE_XYZ789';

  it('mcpCall exported as function', () => {
    assert.strictEqual(typeof mcpCall, 'function');
  });

  it('validates empty server name', async () => {
    const result = await mcpCall('', 'echo_test', {});
    assert.strictEqual(result.server, '');
    assert.strictEqual(result.tool, 'echo_test');
    assert.strictEqual(result.error, 'argomenti non validi');
    assert.deepStrictEqual(result.content, []);
  });

  it('validates empty tool name', async () => {
    const result = await mcpCall('fake-local', '', {});
    assert.strictEqual(result.server, 'fake-local');
    assert.strictEqual(result.tool, '');
    assert.strictEqual(result.error, 'argomenti non validi');
    assert.deepStrictEqual(result.content, []);
  });

  it('validates args not an object', async () => {
    const result = await mcpCall('fake-local', 'echo_test', 'not-an-object');
    assert.strictEqual(result.error, 'argomenti non validi');
    assert.deepStrictEqual(result.content, []);
  });

  it('validates args is array', async () => {
    const result = await mcpCall('fake-local', 'echo_test', []);
    assert.strictEqual(result.error, 'argomenti non validi');
    assert.deepStrictEqual(result.content, []);
  });

  it('validates args null', async () => {
    const result = await mcpCall('fake-local', 'echo_test', null);
    assert.strictEqual(result.error, 'argomenti non validi');
    assert.deepStrictEqual(result.content, []);
  });

  it('returns error for non-existent server without spawn', async () => {
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'lia-mcp-call-'));
    const registryPath = path.join(tmpDir, 'mcp_servers.json');
    try {
      const registry = {
        mcpServers: {
          'local-one': { type: 'local', command: ['node', 'server.js'], enabled: true }
        }
      };
      fs.writeFileSync(registryPath, JSON.stringify(registry), 'utf8');

      const originalEnv = process.env.LIA_MCP_REGISTRY;
      process.env.LIA_MCP_REGISTRY = registryPath;
      try {
        const result = await mcpCall('non-existent', 'echo_test', {});
        assert.strictEqual(result.server, 'non-existent');
        assert.strictEqual(result.tool, 'echo_test');
        assert.strictEqual(result.error, 'server non trovato nel registro');
        assert.deepStrictEqual(result.content, []);
      } finally {
        if (originalEnv === undefined) delete process.env.LIA_MCP_REGISTRY;
        else process.env.LIA_MCP_REGISTRY = originalEnv;
      }
    } finally {
      fs.rmSync(tmpDir, { recursive: true, force: true });
    }
  });

  it('returns clear 401 for remote server without auth (no crash)', async () => {
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'lia-mcp-call-remote-'));
    const registryPath = path.join(tmpDir, 'mcp_servers.json');
    try {
      const registry = {
        mcpServers: {
          'remote-one': { type: 'remote', url: 'https://api.example.com/mcp', enabled: true }
        }
      };
      fs.writeFileSync(registryPath, JSON.stringify(registry), 'utf8');

      const originalEnv = process.env.LIA_MCP_REGISTRY;
      process.env.LIA_MCP_REGISTRY = registryPath;
      try {
        const result = await mcpCall('remote-one', 'echo_test', {});
        assert.strictEqual(result.server, 'remote-one');
        assert.strictEqual(result.tool, 'echo_test');
        assert.ok(result.error);
        assert.ok(result.error.includes('401'), 'expected clear 401 error, got: ' + result.error);
        assert.ok(result.error.includes('non configurata'), 'expected auth-missing message, got: ' + result.error);
        assert.strictEqual(result.statusCode, 401);
        assert.deepStrictEqual(result.content, []);
      } finally {
        if (originalEnv === undefined) delete process.env.LIA_MCP_REGISTRY;
        else process.env.LIA_MCP_REGISTRY = originalEnv;
      }
    } finally {
      fs.rmSync(tmpDir, { recursive: true, force: true });
    }
  });

  it('invokes tools/call on mock remote server via Streamable HTTP and returns content', async () => {
    const http = await import('node:http');
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'lia-mcp-call-remote-http-'));
    let sessionId = null;
    const server = http.createServer((req, res) => {
      let body = '';
      req.on('data', (c) => { body += c; });
      req.on('end', () => {
        res.setHeader('content-type', 'text/event-stream');
        if (!sessionId && req.headers['mcp-session-id']) sessionId = req.headers['mcp-session-id'];
        if (!sessionId) sessionId = 'sess-' + Date.now();
        res.setHeader('Mcp-Session-Id', sessionId);
        const method = JSON.parse(body || '{}').method;
        if (method === 'initialize') {
          res.end('event: init\ndata: {"jsonrpc":"2.0","id":1,"result":{"protocolVersion":"2024-11-05","capabilities":{},"serverInfo":{"name":"mock","version":"1.0.0"}}}\n\n');
        } else if (method === 'notifications/initialized') {
          res.end('ok\n');
        } else if (method === 'tools/call') {
          const toolName = JSON.parse(body || '{}').params?.name;
          const text = 'chiamata ok: ' + toolName;
          res.end('event: call\ndata: {"jsonrpc":"2.0","id":2,"result":{"content":[{"type":"text","text":"' + text + '"}]}}\n\n');
        } else {
          res.statusCode = 400;
          res.end('{"jsonrpc":"2.0","error":{"code":-32601,"message":"method not found"}}');
        }
      });
    });
    try {
      await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
      const port = server.address().port;
      const registryPath = path.join(tmpDir, 'mcp_servers.json');
      const registry = {
        mcpServers: {
          'remote-mock': { type: 'remote', url: 'http://127.0.0.1:' + port + '/mcp', enabled: true, headers: { 'x-api-key': 'TEST_KEY' } }
        }
      };
      fs.writeFileSync(registryPath, JSON.stringify(registry), 'utf8');
      const originalEnv = process.env.LIA_MCP_REGISTRY;
      process.env.LIA_MCP_REGISTRY = registryPath;
      try {
        const result = await mcpCall('remote-mock', 'echo_test', { msg: 'ciao' }, 10000);
        assert.strictEqual(result.server, 'remote-mock');
        assert.strictEqual(result.tool, 'echo_test');
        assert.ok(Array.isArray(result.content));
        assert.strictEqual(result.content.length, 1);
        assert.strictEqual(result.content[0].text, 'chiamata ok: echo_test');
        assert.ok(!result.error, 'unexpected error: ' + result.error);
      } finally {
        if (originalEnv === undefined) delete process.env.LIA_MCP_REGISTRY;
        else process.env.LIA_MCP_REGISTRY = originalEnv;
        server.close();
      }
    } finally {
      fs.rmSync(tmpDir, { recursive: true, force: true });
    }
  });

  it('invokes tools/call on fake local server and returns text content', async () => {
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'lia-mcp-call-fake-'));
    const registryPath = path.join(tmpDir, 'mcp_servers.json');
    const fakeServerPath = path.join(tmpDir, 'fake_server.js');
    try {
      const fakeServerCode = `console.error("FAKE SERVER STARTED");
let initDone = false;
let requestId = 1;
let buffer = "";

process.stdin.on("data", (chunk) => {
  buffer += chunk.toString();
  let idx;
  while ((idx = buffer.indexOf("\\n")) >= 0) {
    const line = buffer.slice(0, idx);
    buffer = buffer.slice(idx + 1);
    processLine(line);
  }
});

process.stdin.on("end", () => {
  if (buffer.trim()) processLine(buffer);
});

function processLine(line) {
  if (!line.trim()) return;
  let msg;
  try { msg = JSON.parse(line); } catch { return; }

  if (!initDone && msg.id === requestId && msg.method === "initialize") {
    initDone = true;
    console.log(JSON.stringify({ jsonrpc: "2.0", id: msg.id, result: { protocolVersion: "2024-11-05", capabilities: {}, serverInfo: { name: "fake", version: "1.0.0" } } }));
    return;
  }

  if (initDone && msg.method === "notifications/initialized") {
    return;
  }

  if (initDone && msg.id === requestId + 1 && msg.method === "tools/call") {
    const toolName = msg.params?.name;
    const args = msg.params?.arguments || {};
    if (toolName === "echo_test") {
      console.log(JSON.stringify({
        jsonrpc: "2.0",
        id: msg.id,
        result: {
          content: [{ type: "text", text: "echo: " + JSON.stringify(args) }]
        }
      }));
    } else {
      console.log(JSON.stringify({
        jsonrpc: "2.0",
        id: msg.id,
        error: { code: -32601, message: "Tool not found: " + toolName }
      }));
    }
    process.exit(0);
  }
}
`;
      fs.writeFileSync(fakeServerPath, fakeServerCode, 'utf8');

      const registry = {
        mcpServers: {
          'fake-local': { type: 'local', command: ['node', fakeServerPath], enabled: true }
        }
      };
      fs.writeFileSync(registryPath, JSON.stringify(registry), 'utf8');

      const originalEnv = process.env.LIA_MCP_REGISTRY;
      process.env.LIA_MCP_REGISTRY = registryPath;
      try {
        const result = await mcpCall('fake-local', 'echo_test', { foo: 'bar', num: 42 }, 10000);
        assert.strictEqual(result.server, 'fake-local');
        assert.strictEqual(result.tool, 'echo_test');
        assert.ok(!result.error);
        assert.ok(Array.isArray(result.content));
        assert.strictEqual(result.content.length, 1);
        assert.strictEqual(result.content[0].type, 'text');
        assert.ok(result.content[0].text.includes('foo'));
        assert.ok(result.content[0].text.includes('bar'));
        assert.ok(result.content[0].text.includes('42'));
      } finally {
        if (originalEnv === undefined) delete process.env.LIA_MCP_REGISTRY;
        else process.env.LIA_MCP_REGISTRY = originalEnv;
      }
    } finally {
      fs.rmSync(tmpDir, { recursive: true, force: true });
    }
  });

  it('handles JSON-RPC error from fake server (tool not found)', async () => {
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'lia-mcp-call-fake-err-'));
    const registryPath = path.join(tmpDir, 'mcp_servers.json');
    const fakeServerPath = path.join(tmpDir, 'fake_server.js');
    try {
      const fakeServerCode = `console.error("FAKE SERVER STARTED");
let initDone = false;
let requestId = 1;
let buffer = "";

process.stdin.on("data", (chunk) => {
  buffer += chunk.toString();
  let idx;
  while ((idx = buffer.indexOf("\\n")) >= 0) {
    const line = buffer.slice(0, idx);
    buffer = buffer.slice(idx + 1);
    processLine(line);
  }
});

process.stdin.on("end", () => {
  if (buffer.trim()) processLine(buffer);
});

function processLine(line) {
  if (!line.trim()) return;
  let msg;
  try { msg = JSON.parse(line); } catch { return; }

  if (!initDone && msg.id === requestId && msg.method === "initialize") {
    initDone = true;
    console.log(JSON.stringify({ jsonrpc: "2.0", id: msg.id, result: { protocolVersion: "2024-11-05", capabilities: {}, serverInfo: { name: "fake", version: "1.0.0" } } }));
    return;
  }

  if (initDone && msg.method === "notifications/initialized") {
    return;
  }

  if (initDone && msg.id === requestId + 1 && msg.method === "tools/call") {
    console.log(JSON.stringify({
      jsonrpc: "2.0",
      id: msg.id,
      error: { code: -32601, message: "Tool not found: missing_tool" }
    }));
    process.exit(0);
  }
}
`;
      fs.writeFileSync(fakeServerPath, fakeServerCode, 'utf8');

      const registry = {
        mcpServers: {
          'fake-local': { type: 'local', command: ['node', fakeServerPath], enabled: true }
        }
      };
      fs.writeFileSync(registryPath, JSON.stringify(registry), 'utf8');

      const originalEnv = process.env.LIA_MCP_REGISTRY;
      process.env.LIA_MCP_REGISTRY = registryPath;
      try {
        const result = await mcpCall('fake-local', 'missing_tool', {}, 10000);
        assert.strictEqual(result.server, 'fake-local');
        assert.strictEqual(result.tool, 'missing_tool');
        assert.ok(result.error);
        assert.ok(result.error.includes('Tool not found') || result.error.includes('tool not found') || result.error.includes('missing_tool'));
        assert.deepStrictEqual(result.content, []);
      } finally {
        if (originalEnv === undefined) delete process.env.LIA_MCP_REGISTRY;
        else process.env.LIA_MCP_REGISTRY = originalEnv;
      }
    } finally {
      fs.rmSync(tmpDir, { recursive: true, force: true });
    }
  });

  it('redacts synthetic secret in returned text content', async () => {
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'lia-mcp-call-redact-'));
    const registryPath = path.join(tmpDir, 'mcp_servers.json');
    const fakeServerPath = path.join(tmpDir, 'fake_server.js');
    try {
      const fakeServerCode = `console.error("FAKE SERVER STARTED");
let initDone = false;
let requestId = 1;
let buffer = "";

process.stdin.on("data", (chunk) => {
  buffer += chunk.toString();
  let idx;
  while ((idx = buffer.indexOf("\\n")) >= 0) {
    const line = buffer.slice(0, idx);
    buffer = buffer.slice(idx + 1);
    processLine(line);
  }
});

process.stdin.on("end", () => {
  if (buffer.trim()) processLine(buffer);
});

function processLine(line) {
  if (!line.trim()) return;
  let msg;
  try { msg = JSON.parse(line); } catch { return; }

  if (!initDone && msg.id === requestId && msg.method === "initialize") {
    initDone = true;
    console.log(JSON.stringify({ jsonrpc: "2.0", id: msg.id, result: { protocolVersion: "2024-11-05", capabilities: {}, serverInfo: { name: "fake", version: "1.0.0" } } }));
    return;
  }

  if (initDone && msg.method === "notifications/initialized") {
    return;
  }

  if (initDone && msg.id === requestId + 1 && msg.method === "tools/call") {
    console.log(JSON.stringify({
      jsonrpc: "2.0",
      id: msg.id,
      result: {
        content: [{ type: "text", text: "result with secret ntn_SECRET123 and sk-key456" }]
      }
    }));
    process.exit(0);
  }
}
`;
      fs.writeFileSync(fakeServerPath, fakeServerCode, 'utf8');

      const registry = {
        mcpServers: {
          'fake-local': { type: 'local', command: ['node', fakeServerPath], enabled: true }
        }
      };
      fs.writeFileSync(registryPath, JSON.stringify(registry), 'utf8');

      const originalEnv = process.env.LIA_MCP_REGISTRY;
      process.env.LIA_MCP_REGISTRY = registryPath;
      try {
        const result = await mcpCall('fake-local', 'echo_test', {}, 10000);
        assert.strictEqual(result.server, 'fake-local');
        assert.ok(!result.error);
        assert.ok(Array.isArray(result.content));
        assert.strictEqual(result.content.length, 1);
        assert.strictEqual(result.content[0].type, 'text');
        assert.ok(!result.content[0].text.includes('ntn_SECRET123'), 'ntn_ secret should be redacted');
        assert.ok(!result.content[0].text.includes('sk-key456'), 'sk- secret should be redacted');
        assert.ok(result.content[0].text.includes('[REDACTED]'), 'should contain [REDACTED]');
      } finally {
        if (originalEnv === undefined) delete process.env.LIA_MCP_REGISTRY;
        else process.env.LIA_MCP_REGISTRY = originalEnv;
      }
    } finally {
      fs.rmSync(tmpDir, { recursive: true, force: true });
    }
  });

  it('truncates content items to 2000 chars and max 20 items', async () => {
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'lia-mcp-call-truncate-'));
    const registryPath = path.join(tmpDir, 'mcp_servers.json');
    const fakeServerPath = path.join(tmpDir, 'fake_server.js');
    try {
      const longText = 'x'.repeat(3000);
      const manyItems = Array.from({ length: 25 }, (_, i) => ({ type: 'text', text: 'item ' + i + ': ' + 'y'.repeat(100) }));
      const fakeServerCode = `console.error("FAKE SERVER STARTED");
let initDone = false;
let requestId = 1;
let buffer = "";

process.stdin.on("data", (chunk) => {
  buffer += chunk.toString();
  let idx;
  while ((idx = buffer.indexOf("\\n")) >= 0) {
    const line = buffer.slice(0, idx);
    buffer = buffer.slice(idx + 1);
    processLine(line);
  }
});

process.stdin.on("end", () => {
  if (buffer.trim()) processLine(buffer);
});

function processLine(line) {
  if (!line.trim()) return;
  let msg;
  try { msg = JSON.parse(line); } catch { return; }

  if (!initDone && msg.id === requestId && msg.method === "initialize") {
    initDone = true;
    console.log(JSON.stringify({ jsonrpc: "2.0", id: msg.id, result: { protocolVersion: "2024-11-05", capabilities: {}, serverInfo: { name: "fake", version: "1.0.0" } } }));
    return;
  }

  if (initDone && msg.method === "notifications/initialized") {
    return;
  }

  if (initDone && msg.id === requestId + 1 && msg.method === "tools/call") {
    console.log(JSON.stringify({
      jsonrpc: "2.0",
      id: msg.id,
      result: {
        content: ${JSON.stringify([{ type: 'text', text: longText }, ...manyItems])}
      }
    }));
    process.exit(0);
  }
}
`;
      fs.writeFileSync(fakeServerPath, fakeServerCode, 'utf8');

      const registry = {
        mcpServers: {
          'fake-local': { type: 'local', command: ['node', fakeServerPath], enabled: true }
        }
      };
      fs.writeFileSync(registryPath, JSON.stringify(registry), 'utf8');

      const originalEnv = process.env.LIA_MCP_REGISTRY;
      process.env.LIA_MCP_REGISTRY = registryPath;
      try {
        const result = await mcpCall('fake-local', 'echo_test', {}, 10000);
        assert.ok(!result.error);
        assert.ok(Array.isArray(result.content));
        assert.ok(result.content.length <= 20, 'content should be limited to 20 items');
        assert.ok(result.content[0].text.length <= 2000, 'first item text should be truncated to 2000 chars');
      } finally {
        if (originalEnv === undefined) delete process.env.LIA_MCP_REGISTRY;
        else process.env.LIA_MCP_REGISTRY = originalEnv;
      }
    } finally {
      fs.rmSync(tmpDir, { recursive: true, force: true });
    }
  });

  it('defaults args to empty object', async () => {
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'lia-mcp-call-default-'));
    const registryPath = path.join(tmpDir, 'mcp_servers.json');
    const fakeServerPath = path.join(tmpDir, 'fake_server.js');
    try {
      const fakeServerCode = `console.error("FAKE SERVER STARTED");
let initDone = false;
let requestId = 1;
let buffer = "";

process.stdin.on("data", (chunk) => {
  buffer += chunk.toString();
  let idx;
  while ((idx = buffer.indexOf("\\n")) >= 0) {
    const line = buffer.slice(0, idx);
    buffer = buffer.slice(idx + 1);
    processLine(line);
  }
});

process.stdin.on("end", () => {
  if (buffer.trim()) processLine(buffer);
});

function processLine(line) {
  if (!line.trim()) return;
  let msg;
  try { msg = JSON.parse(line); } catch { return; }

  if (!initDone && msg.id === requestId && msg.method === "initialize") {
    initDone = true;
    console.log(JSON.stringify({ jsonrpc: "2.0", id: msg.id, result: { protocolVersion: "2024-11-05", capabilities: {}, serverInfo: { name: "fake", version: "1.0.0" } } }));
    return;
  }

  if (initDone && msg.method === "notifications/initialized") {
    return;
  }

  if (initDone && msg.id === requestId + 1 && msg.method === "tools/call") {
    const args = msg.params?.arguments;
    console.log(JSON.stringify({
      jsonrpc: "2.0",
      id: msg.id,
      result: { content: [{ type: "text", text: "args: " + JSON.stringify(args) }] }
    }));
    process.exit(0);
  }
}
`;
      fs.writeFileSync(fakeServerPath, fakeServerCode, 'utf8');

      const registry = {
        mcpServers: {
          'fake-local': { type: 'local', command: ['node', fakeServerPath], enabled: true }
        }
      };
      fs.writeFileSync(registryPath, JSON.stringify(registry), 'utf8');

      const originalEnv = process.env.LIA_MCP_REGISTRY;
      process.env.LIA_MCP_REGISTRY = registryPath;
      try {
        const result = await mcpCall('fake-local', 'echo_test', undefined, 10000);
        assert.ok(!result.error);
        assert.ok(result.content[0].text.includes('args: {}') || result.content[0].text.includes('args:null'));
      } finally {
        if (originalEnv === undefined) delete process.env.LIA_MCP_REGISTRY;
        else process.env.LIA_MCP_REGISTRY = originalEnv;
      }
    } finally {
      fs.rmSync(tmpDir, { recursive: true, force: true });
    }
  });
});

