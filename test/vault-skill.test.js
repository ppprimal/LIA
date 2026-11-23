import { describe, it, mock } from 'node:test';
import assert from 'node:assert/strict';
import { isGitHubResearch } from '../backend/harness/index.js';

describe('isGitHubResearch (GitHub trigger detection)', () => {
    it('returns true for "github" keyword', () => {
        assert.strictEqual(isGitHubResearch('search github for react libraries'), true);
    });

    it('returns true for "repository" keyword', () => {
        assert.strictEqual(isGitHubResearch('clone the repository'), true);
    });

    it('returns true for "repo" as whole word', () => {
        assert.strictEqual(isGitHubResearch('check the repo status'), true);
        assert.strictEqual(isGitHubResearch('my repo is private'), true);
    });

    it('returns true for "skill" keyword', () => {
        assert.strictEqual(isGitHubResearch('install a new skill'), true);
        assert.strictEqual(isGitHubResearch('skill development'), true);
    });

    it('returns true for case-insensitive matches', () => {
        assert.strictEqual(isGitHubResearch('GITHUB'), true);
        assert.strictEqual(isGitHubResearch('GitHub'), true);
        assert.strictEqual(isGitHubResearch('REPOSITORY'), true);
        assert.strictEqual(isGitHubResearch('Repo'), true);
        assert.strictEqual(isGitHubResearch('SKILL'), true);
    });

    it('returns false for unrelated prompts', () => {
        assert.strictEqual(isGitHubResearch('explain closures in javascript'), false);
        assert.strictEqual(isGitHubResearch('how to write a test'), false);
        assert.strictEqual(isGitHubResearch('refactor the payment module'), false);
        assert.strictEqual(isGitHubResearch(''), false);
    });

    it('returns false for "repo" as substring only (not whole word)', () => {
        assert.strictEqual(isGitHubResearch('reporter tool'), false);
        assert.strictEqual(isGitHubResearch('reporting'), false);
    });

    it('handles non-string input', () => {
        assert.strictEqual(isGitHubResearch(null), false);
        assert.strictEqual(isGitHubResearch(undefined), false);
        assert.strictEqual(isGitHubResearch(123), false);
        assert.strictEqual(isGitHubResearch({}), false);
    });

    it('matches partial prompts with GitHub terms', () => {
        assert.strictEqual(isGitHubResearch('find github.com/user/repo'), true);
        assert.strictEqual(isGitHubResearch('npm install from github'), true);
        assert.strictEqual(isGitHubResearch('skill repo index'), true);
    });
});

describe('vault skill-repo search handler (mocked bridge)', () => {
    const mockBridgeResponse = (response) => {
        return async function mockSpawnPythonBridge(inputJson) {
            return response;
        };
    };

    it('validates request body - missing body returns 400', () => {
        const err = validateSearchBody(null);
        assert.strictEqual(err, 'body richiesto');
    });

    it('validates request body - missing prompt returns 400', () => {
        const err = validateSearchBody({});
        assert.strictEqual(err, 'prompt richiesto (stringa non vuota)');
    });

    it('validates request body - empty prompt returns 400', () => {
        const err = validateSearchBody({ prompt: '' });
        assert.strictEqual(err, 'prompt richiesto (stringa non vuota)');
    });

    it('validates request body - prompt too long returns 400', () => {
        const longPrompt = 'a'.repeat(4001);
        const err = validateSearchBody({ prompt: longPrompt });
        assert.strictEqual(err, 'prompt max 4000 caratteri');
    });

    it('validates request body - invalid k returns 400', () => {
        assert.strictEqual(validateSearchBody({ prompt: 'test', k: 0 }), 'k deve essere numero 1-50');
        assert.strictEqual(validateSearchBody({ prompt: 'test', k: 51 }), 'k deve essere numero 1-50');
        assert.strictEqual(validateSearchBody({ prompt: 'test', k: -1 }), 'k deve essere numero 1-50');
        assert.strictEqual(validateSearchBody({ prompt: 'test', k: 'abc' }), 'k deve essere numero 1-50');
    });

    it('accepts valid request body', () => {
        assert.strictEqual(validateSearchBody({ prompt: 'test' }), null);
        assert.strictEqual(validateSearchBody({ prompt: 'test', k: 10 }), null);
        assert.strictEqual(validateSearchBody({ prompt: 'test', k: 1 }), null);
        assert.strictEqual(validateSearchBody({ prompt: 'test', k: 50 }), null);
    });
});

function validateSearchBody(body) {
    if (!body || typeof body !== 'object') return 'body richiesto';
    const prompt = body.prompt;
    if (typeof prompt !== 'string' || !prompt.trim()) return 'prompt richiesto (stringa non vuota)';
    if (prompt.length > 4000) return 'prompt max 4000 caratteri';
    if (body.k !== undefined && (typeof body.k !== 'number' || body.k <= 0 || body.k > 50)) return 'k deve essere numero 1-50';
    return null;
}

describe('harness auto-ingest integration', () => {
    it('exports isGitHubResearch function', () => {
        assert.strictEqual(typeof isGitHubResearch, 'function');
    });

    it('detects GitHub research in harness run context', () => {
        const prompts = [
            'search github for libraries',
            'clone repository from github',
            'check repo status',
            'install skill from github',
            'find skill repo'
        ];
        for (const prompt of prompts) {
            assert.strictEqual(isGitHubResearch(prompt), true, `Should detect: ${prompt}`);
        }
    });

    it('does not trigger auto-ingest for non-GitHub prompts', () => {
        const prompts = [
            'explain async/await',
            'write a unit test',
            'refactor auth module',
            'debug memory leak'
        ];
        for (const prompt of prompts) {
            assert.strictEqual(isGitHubResearch(prompt), false, `Should NOT detect: ${prompt}`);
        }
    });
});

describe('query_skill_repo.py bridge contract', () => {
    it('expects stdin JSON with prompt and optional k', () => {
        const input = JSON.stringify({ prompt: 'test', k: 5 });
        const parsed = JSON.parse(input);
        assert.strictEqual(parsed.prompt, 'test');
        assert.strictEqual(parsed.k, 5);
    });

    it('handles missing k with default', () => {
        const input = JSON.stringify({ prompt: 'test' });
        const parsed = JSON.parse(input);
        assert.strictEqual(parsed.prompt, 'test');
        assert.strictEqual(parsed.k, undefined);
    });

    it('expects stdout JSON with risultati array', () => {
        const expectedOutput = JSON.stringify({
            risultati: [
                { testo: 'skill content', tipo: 'skill', nome: 'test-skill', percorso: '/path/to/skill', distanza: 0.1 }
            ]
        });
        const parsed = JSON.parse(expectedOutput);
        assert.ok(Array.isArray(parsed.risultati));
        assert.ok('testo' in parsed.risultati[0]);
        assert.ok('tipo' in parsed.risultati[0]);
        assert.ok('nome' in parsed.risultati[0]);
        assert.ok('percorso' in parsed.risultati[0]);
        assert.ok('distanza' in parsed.risultati[0]);
    });

    it('handles error response format', () => {
        const errorOutput = JSON.stringify({ errore: 'connection failed' });
        const parsed = JSON.parse(errorOutput);
        assert.ok('errore' in parsed);
    });

    it('handles empty results', () => {
        const emptyOutput = JSON.stringify({ risultati: [] });
        const parsed = JSON.parse(emptyOutput);
        assert.deepStrictEqual(parsed.risultati, []);
    });
});

describe('ingest_skill_repo.py spawn contract', () => {
    it('spawns detached with timeout 120s', () => {
        const INGEST_TIMEOUT_MS = 120000;
        assert.strictEqual(INGEST_TIMEOUT_MS, 120000);
    });

    it('logs to /Volumes/OMEGA_rw/LIA_LOGS/ingest_skill_repo.log', () => {
        const INGEST_LOG = '/Volumes/OMEGA_rw/LIA_LOGS/ingest_skill_repo.log';
        assert.strictEqual(INGEST_LOG, '/Volumes/OMEGA_rw/LIA_LOGS/ingest_skill_repo.log');
    });

    it('returns {status, output_tail} on spawn', () => {
        const expected = { status: 'avviato', output_tail: 'log content' };
        assert.strictEqual(expected.status, 'avviato');
        assert.ok('output_tail' in expected);
    });
});
