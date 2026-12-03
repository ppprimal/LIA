import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  computeEmpiricalProbability,
  recallLexicon,
  recallGraph,
  choosePath,
  routeStage0
} from '../backend/stage0/router.js';

describe('computeEmpiricalProbability', () => {
  it('returns null probability when N < 8', () => {
    const sessions = [
      { esito: 'successo' }, { esito: 'successo' }, { esito: 'fallito' }
    ];
    const result = computeEmpiricalProbability(sessions);
    assert.strictEqual(result.probabilita, null);
    assert.strictEqual(result.n, 3);
    assert.strictEqual(result.successi, 2);
    assert.strictEqual(result.falliti, 1);
    assert.strictEqual(result.parziali, 0);
    assert.deepStrictEqual(result.intervallo, [null, null]);
  });

  it('returns correct hit-rate when N >= 8', () => {
    const sessions = [
      { esito: 'successo' }, { esito: 'successo' }, { esito: 'successo' },
      { esito: 'successo' }, { esito: 'successo' }, { esito: 'successo' },
      { esito: 'successo' }, { esito: 'fallito' }, { esito: 'fallito' }
    ];
    const result = computeEmpiricalProbability(sessions);
    assert.strictEqual(result.probabilita, 7/9);
    assert.strictEqual(result.n, 9);
    assert.strictEqual(result.successi, 7);
    assert.strictEqual(result.falliti, 2);
    assert.ok(result.intervallo[0] >= 0 && result.intervallo[0] <= 1);
    assert.ok(result.intervallo[1] >= 0 && result.intervallo[1] <= 1);
    assert.ok(result.intervallo[0] <= result.intervallo[1]);
  });

  it('counts parziali separately from denominator', () => {
    const sessions = [
      { esito: 'successo' }, { esito: 'successo' }, { esito: 'successo' },
      { esito: 'successo' }, { esito: 'successo' }, { esito: 'successo' },
      { esito: 'successo' }, { esito: 'successo' },
      { esito: 'parziale' }, { esito: 'parziale' }
    ];
    const result = computeEmpiricalProbability(sessions);
    assert.strictEqual(result.n, 8);
    assert.strictEqual(result.successi, 8);
    assert.strictEqual(result.falliti, 0);
    assert.strictEqual(result.parziali, 2);
    assert.strictEqual(result.probabilita, 1.0);
  });

  it('handles empty array', () => {
    const result = computeEmpiricalProbability([]);
    assert.strictEqual(result.probabilita, null);
    assert.strictEqual(result.n, 0);
    assert.strictEqual(result.successi, 0);
    assert.strictEqual(result.falliti, 0);
    assert.strictEqual(result.parziali, 0);
  });

  it('Wilson interval bounds in [0,1]', () => {
    const sessions = Array(8).fill({ esito: 'successo' });
    const result = computeEmpiricalProbability(sessions);
    assert.ok(result.intervallo[0] >= 0 && result.intervallo[0] <= 1);
    assert.ok(result.intervallo[1] >= 0 && result.intervallo[1] <= 1);
  });
});

describe('choosePath', () => {
  it('pipeline unica: path unico e nessun gate con alta probabilita', () => {
    const result = choosePath({ probabilita: 0.8, n: 10 });
    assert.strictEqual(result.path, 'unico');
    assert.strictEqual(result.requiresApproval, false);
    assert.ok(result.motivi.some(m => m.includes('hit-rate')));
  });

  it('pipeline unica: path unico e nessun gate con bassa probabilita', () => {
    const result = choosePath({ probabilita: 0.5, n: 10 });
    assert.strictEqual(result.path, 'unico');
    assert.strictEqual(result.requiresApproval, false);
    assert.ok(result.motivi.some(m => m.includes('hit-rate')));
  });

  it('pipeline unica: path unico quando probabilita null', () => {
    const result = choosePath({ probabilita: null, n: 5 });
    assert.strictEqual(result.path, 'unico');
    assert.strictEqual(result.requiresApproval, false);
    assert.ok(result.motivi.some(m => m.includes('probabilita')));
  });

  it('pipeline unica: path unico quando n < 8', () => {
    const result = choosePath({ probabilita: 0.9, n: 5 });
    assert.strictEqual(result.path, 'unico');
    assert.strictEqual(result.requiresApproval, false);
  });

  it('includes rischi in motivi', () => {
    const result = choosePath({ probabilita: 0.5, n: 10, rischi: ['bridge failed'] });
    assert.ok(result.motivi.some(m => m.includes('bridge failed')));
  });
});

describe('recallLexicon', () => {
  const fixtureParoleChiave = {
    'loop': { log_odds: 1.5, freq: 100 },
    'chroma': { log_odds: -0.8, freq: 50 },
    'test': { log_odds: 0.1, freq: 20 }
  };

  it('returns matches with log_odds and verso', () => {
    const prompt = 'problema con loop e chroma';
    const result = recallLexicon(prompt, fixtureParoleChiave);
    assert.strictEqual(result.length, 2);
    const loop = result.find(r => r.parola === 'loop');
    assert.ok(loop);
    assert.strictEqual(loop.log_odds, 1.5);
    assert.strictEqual(loop.verso, 'successo');
    const chroma = result.find(r => r.parola === 'chroma');
    assert.ok(chroma);
    assert.strictEqual(chroma.verso, 'fallito');
  });

  it('returns neutra for log_odds near zero', () => {
    const prompt = 'test semplice';
    const result = recallLexicon(prompt, fixtureParoleChiave);
    const test = result.find(r => r.parola === 'test');
    assert.ok(test);
    assert.strictEqual(test.verso, 'neutra');
  });

  it('returns empty array for empty prompt or no matches', () => {
    assert.deepStrictEqual(recallLexicon('', fixtureParoleChiave), []);
    assert.deepStrictEqual(recallLexicon('parolanonesistente', fixtureParoleChiave), []);
    assert.deepStrictEqual(recallLexicon('test', null), []);
  });
});

describe('recallGraph', () => {
  const fixtureGrafo = {
    nodes: [
      { id: 'parola:loop', label: 'loop', type: 'parola' },
      { id: 'parola:chroma', label: 'chroma', type: 'parola' },
      { id: 'sessione:ses_1', label: 'Session 1', type: 'sessione' },
      { id: 'esito:successo', label: 'successo', type: 'esito' },
      { id: 'esito:fallito', label: 'fallito', type: 'esito' }
    ],
    edges: [
      { source: 'parola:loop', target: 'sessione:ses_1', relation: 'cita_visione' },
      { source: 'sessione:ses_1', target: 'esito:successo', relation: 'esito' },
      { source: 'parola:chroma', target: 'esito:fallito', relation: 'associata' }
    ]
  };

  it('returns archi_per_relazione and esiti_vicini', () => {
    const result = recallGraph('loop', fixtureGrafo);
    assert.ok(result.archi_per_relazione['cita_visione'] >= 1);
    assert.ok(result.archi_per_relazione['esito'] >= 1);
    assert.ok(result.esiti_vicini.successo >= 1);
  });

  it('returns empty for unknown word', () => {
    const result = recallGraph('parolanonesistente', fixtureGrafo);
    assert.deepStrictEqual(result.archi_per_relazione, {});
    assert.deepStrictEqual(result.esiti_vicini, {});
  });

  it('handles malformed grafo', () => {
    assert.deepStrictEqual(recallGraph('loop', null), { archi_per_relazione: {}, esiti_vicini: {} });
    assert.deepStrictEqual(recallGraph('loop', { nodes: [], edges: [] }), { archi_per_relazione: {}, esiti_vicini: {} });
  });
});

describe('routeStage0 (integration, mocked bridge)', () => {
  it('returns structured response with all fields', async () => {
    const result = await routeStage0('test prompt');
    assert.ok('harness_suggeriti' in result);
    assert.ok('probabilita' in result);
    assert.ok('n' in result);
    assert.ok('intervallo' in result);
    assert.ok('lessico' in result);
    assert.ok('grafo' in result);
    assert.ok('eventi_top' in result);
    assert.ok('requiresApproval' in result);
    assert.ok('path' in result);
    assert.ok('motivi' in result);
    assert.ok(Array.isArray(result.harness_suggeriti));
    assert.strictEqual(result.path, 'unico');
    assert.ok(typeof result.requiresApproval === 'boolean');
  });

  it('handles empty prompt', async () => {
    const result = await routeStage0('');
    assert.strictEqual(result.requiresApproval, false);
    assert.strictEqual(result.path, 'unico');
    assert.ok(result.motivi.includes('prompt vuoto'));
  });

  it('truncates prompt > 4000 chars', async () => {
    const longPrompt = 'a'.repeat(5000);
    const result = await routeStage0(longPrompt);
    assert.ok(result);
  });
});
