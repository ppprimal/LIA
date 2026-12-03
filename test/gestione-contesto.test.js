const test = require('node:test');
const assert = require('node:assert');
const path = require('path');
const fs = require('fs');

const gestioneContesto = require('../backend/harness/gestione_contesto');
const {
  stimaToken,
  getModelWindow,
  deveCompattare,
  compatta,
  applyCompaction,
  registraCompattazione,
  DEFAULT_WINDOW,
  COMPACT_THRESHOLD,
  DEFAULT_KEEP_LAST,
  mechanicalFallback,
  buildCompactionPrompt,
  getCheapestActiveModel
} = gestioneContesto;

const runner = require('../backend/harness/runner');
const { estimateContextTokens, maybeCompactContext } = runner;

test('stimaToken: basic estimation (chars/4)', () => {
  assert.strictEqual(stimaToken(''), 0);
  assert.strictEqual(stimaToken('test'), 1);
  assert.strictEqual(stimaToken('1234'), 1);
  assert.strictEqual(stimaToken('12345678'), 2);
  assert.strictEqual(stimaToken('a'.repeat(100)), 25);
  assert.strictEqual(stimaToken(null), 0);
  assert.strictEqual(stimaToken(undefined), 0);
  assert.strictEqual(stimaToken(123), 0);
});

test('stimaToken: non-string inputs return 0', () => {
  assert.strictEqual(stimaToken(123), 0);
  assert.strictEqual(stimaToken({}), 0);
  assert.strictEqual(stimaToken([]), 0);
});

test('deveCompattare: returns false below threshold', () => {
  assert.strictEqual(deveCompattare({ tokenStimati: 1000, finestraModello: 10000, soglia: 0.7 }), false);
  assert.strictEqual(deveCompattare({ tokenStimati: 6999, finestraModello: 10000, soglia: 0.7 }), false);
});

test('deveCompattare: returns true at or above threshold', () => {
  assert.strictEqual(deveCompattare({ tokenStimati: 7000, finestraModello: 10000, soglia: 0.7 }), true);
  assert.strictEqual(deveCompattare({ tokenStimati: 10000, finestraModello: 10000, soglia: 0.7 }), true);
  assert.strictEqual(deveCompattare({ tokenStimati: 32768, finestraModello: 32768, soglia: 0.7 }), true);
});

test('deveCompattare: validates inputs', () => {
  assert.strictEqual(deveCompattare({ tokenStimati: -1, finestraModello: 10000 }), false);
  assert.strictEqual(deveCompattare({ tokenStimati: 1000, finestraModello: 0 }), false);
  assert.strictEqual(deveCompattare({ tokenStimati: 1000, finestraModello: 10000, soglia: 0 }), false);
  assert.strictEqual(deveCompattare({ tokenStimati: 1000, finestraModello: 10000, soglia: 1.5 }), false);
  assert.strictEqual(deveCompattare({ tokenStimati: 'abc', finestraModello: 10000 }), false);
});

test('getModelWindow: returns default for unknown model', async () => {
  const window = await getModelWindow('unknown-model-xyz');
  assert.strictEqual(window, DEFAULT_WINDOW);
});

test('getModelWindow: caches results', async () => {
  const window1 = await getModelWindow('test-model-cache');
  const window2 = await getModelWindow('test-model-cache');
  assert.strictEqual(window1, window2);
});

test('mechanicalFallback: preserves last N messages', () => {
  const cronologia = [
    { ruolo: 'user', contenuto: 'msg1' },
    { ruolo: 'assistant', contenuto: 'msg2' },
    { ruolo: 'user', contenuto: 'msg3' },
    { ruolo: 'assistant', contenuto: 'msg4' },
    { ruolo: 'user', contenuto: 'msg5' },
    { ruolo: 'assistant', contenuto: 'msg6' },
    { ruolo: 'user', contenuto: 'msg7' },
    { ruolo: 'assistant', contenuto: 'msg8' }
  ];

  const result = mechanicalFallback(cronologia, 6);

  assert.strictEqual(result.messaggi_preservati.length, 6);
  assert.strictEqual(result.messaggi_preservati[0].contenuto, 'msg3');
  assert.strictEqual(result.messaggi_preservati[5].contenuto, 'msg8');
  assert.ok(result.riassunto.obiettivo.includes('TRONCATO MECCANICAMENTE'));
  assert.ok(result.riassunto.errori_aperti.some(e => e.includes('troncamento meccanico')));
});

test('mechanicalFallback: handles cronologia shorter than keep', () => {
  const cronologia = [
    { ruolo: 'user', contenuto: 'msg1' },
    { ruolo: 'assistant', contenuto: 'msg2' }
  ];

  const result = mechanicalFallback(cronologia, 6);

  assert.strictEqual(result.messaggi_preservati.length, 2);
  assert.strictEqual(result.messaggi_preservati[0].contenuto, 'msg1');
  assert.strictEqual(result.messaggi_preservati[1].contenuto, 'msg2');
});

test('mechanicalFallback: handles empty cronologia', () => {
  const result = mechanicalFallback([], 6);
  assert.strictEqual(result.messaggi_preservati.length, 0);
  assert.strictEqual(result.riassunto.obiettivo, '[TRONCATO MECCANICAMENTE] Compattazione fallita - fallback meccanico');
});

test('buildCompactionPrompt: includes correct structure', () => {
  const cronologia = [
    { ruolo: 'user', contenuto: 'First message' },
    { ruolo: 'assistant', contenuto: 'Second message' },
    { ruolo: 'user', contenuto: 'Third message' },
    { ruolo: 'assistant', contenuto: 'Fourth message' }
  ];

  const prompt = buildCompactionPrompt(cronologia, 2);

  assert.ok(prompt.includes('CRONOLOGIA DA COMPATTARE (2 messaggi)'));
  assert.ok(prompt.includes('MESSAGGI RECENTI DA PRESERVARE INTEGRALMENTE'));
  assert.ok(prompt.includes('First message'));
  assert.ok(prompt.includes('Fourth message'));
  assert.ok(prompt.includes('"riassunto":'));
  assert.ok(prompt.includes('"messaggi_preservati":'));
});

test('buildCompactionPrompt: handles empty cronologia', () => {
  const prompt = buildCompactionPrompt([], 2);
  assert.ok(prompt.includes('CRONOLOGIA DA COMPATTARE (0 messaggi)'));
});

test('compatta: returns preserved messages when cronologia <= mantieniUltimi', async () => {
  const cronologia = [
    { ruolo: 'user', contenuto: 'msg1' },
    { ruolo: 'assistant', contenuto: 'msg2' }
  ];

  const result = await compatta({ cronologia, mantieniUltimi: 6 });

  assert.strictEqual(result.messaggi_preservati.length, 2);
  assert.strictEqual(result.messaggi_preservati[0].contenuto, 'msg1');
  assert.strictEqual(result.messaggi_preservati[1].contenuto, 'msg2');
  assert.strictEqual(result.riassunto.obiettivo, '');
});

test('compatta: returns empty for empty cronologia', async () => {
  const result = await compatta({ cronologia: [] });
  assert.strictEqual(result.messaggi_preservati.length, 0);
  assert.strictEqual(result.riassunto.obiettivo, '');
});

test('compatta: fallback meccanico when compactor returns null', async () => {
  const cronologia = Array.from({ length: 10 }, (_, i) => ({
    ruolo: i % 2 === 0 ? 'user' : 'assistant',
    contenuto: `Message ${i + 1}`
  }));

  gestioneContesto.setCallCompactorModel(async () => null);
  gestioneContesto.setGetCheapestActiveModel(async () => null);

  const result = await compatta({ cronologia, mantieniUltimi: 6, modelloCompattatore: 'mock-model' });

  assert.strictEqual(result.messaggi_preservati.length, 6);
  assert.ok(result.riassunto.obiettivo.includes('TRONCATO MECCANICAMENTE'));
  assert.ok(result.riassunto.errori_aperti.some(e => e.includes('troncamento meccanico')));

  gestioneContesto.setCallCompactorModel(null);
  gestioneContesto.setGetCheapestActiveModel(null);
});

test('compatta: fallback meccanico when compactor throws', async () => {
  const cronologia = Array.from({ length: 10 }, (_, i) => ({
    ruolo: i % 2 === 0 ? 'user' : 'assistant',
    contenuto: `Message ${i + 1}`
  }));

  gestioneContesto.setCallCompactorModel(async () => { throw new Error('Compactor error'); });
  gestioneContesto.setGetCheapestActiveModel(async () => null);

  const result = await compatta({ cronologia, mantieniUltimi: 6, modelloCompattatore: 'mock-model' });

  assert.strictEqual(result.messaggi_preservati.length, 6);
  assert.ok(result.riassunto.obiettivo.includes('TRONCATO MECCANICAMENTE'));

  gestioneContesto.setCallCompactorModel(null);
  gestioneContesto.setGetCheapestActiveModel(null);
});

test('compatta: preserves structure when compactor returns valid JSON', async () => {
  const cronologia = Array.from({ length: 10 }, (_, i) => ({
    ruolo: i % 2 === 0 ? 'user' : 'assistant',
    contenuto: `Message ${i + 1}`
  }));

  const mockResult = {
    riassunto: {
      obiettivo: 'Test objective',
      decisioni_prese: ['Decision 1', 'Decision 2'],
      file_toccati: ['file1.js', 'file2.js'],
      errori_aperti: ['Error 1'],
      prossimo_passo: 'Continue testing'
    },
    messaggi_preservati: [
      { ruolo: 'user', contenuto: 'Message 5' },
      { ruolo: 'assistant', contenuto: 'Message 6' },
      { ruolo: 'user', contenuto: 'Message 7' },
      { ruolo: 'assistant', contenuto: 'Message 8' },
      { ruolo: 'user', contenuto: 'Message 9' },
      { ruolo: 'assistant', contenuto: 'Message 10' }
    ]
  };

  gestioneContesto.setCallCompactorModel(async () => JSON.stringify(mockResult));
  gestioneContesto.setGetCheapestActiveModel(async () => null);

  const result = await compatta({ cronologia, mantieniUltimi: 6, modelloCompattatore: 'mock-model' });

  assert.strictEqual(result.riassunto.obiettivo, 'Test objective');
  assert.deepStrictEqual(result.riassunto.decisioni_prese, ['Decision 1', 'Decision 2']);
  assert.deepStrictEqual(result.riassunto.file_toccati, ['file1.js', 'file2.js']);
  assert.strictEqual(result.messaggi_preservati.length, 6);

  gestioneContesto.setCallCompactorModel(null);
  gestioneContesto.setGetCheapestActiveModel(null);
});

test('applyCompaction: creates summary message + preserved messages', () => {
  const cronologia = [
    { ruolo: 'user', contenuto: 'old1' },
    { ruolo: 'assistant', contenuto: 'old2' },
    { ruolo: 'user', contenuto: 'new1' },
    { ruolo: 'assistant', contenuto: 'new2' }
  ];

  const compactionResult = {
    riassunto: {
      obiettivo: 'Test goal',
      decisioni_prese: ['Dec 1'],
      file_toccati: ['file.js'],
      errori_aperti: [],
      prossimo_passo: 'Next step'
    },
    messaggi_preservati: [
      { ruolo: 'user', contenuto: 'new1' },
      { ruolo: 'assistant', contenuto: 'new2' }
    ]
  };

  const result = applyCompaction(cronologia, compactionResult);

  assert.strictEqual(result.length, 3);
  assert.strictEqual(result[0].ruolo, 'system');
  assert.ok(result[0].contenuto.includes('Test goal'));
  assert.ok(result[0].contenuto.includes('Dec 1'));
  assert.ok(result[0].contenuto.includes('file.js'));
  assert.ok(result[0].contenuto.includes('Next step'));
  assert.strictEqual(result[1].contenuto, 'new1');
  assert.strictEqual(result[2].contenuto, 'new2');
});

test('applyCompaction: handles empty compactionResult', () => {
  const cronologia = [{ ruolo: 'user', contenuto: 'msg' }];
  const result = applyCompaction(cronologia, null);
  assert.deepStrictEqual(result, cronologia);
});

test('registraCompattazione: writes to decisions.jsonl (integration)', async () => {
  const DECISION_LOG = '/Volumes/OMEGA_rw/LIA_LOGS/decisions.jsonl';
  const beforeExists = fs.existsSync(DECISION_LOG);
  const beforeSize = beforeExists ? fs.statSync(DECISION_LOG).size : 0;

  await registraCompattazione({
    task: 'test-task-integration',
    tokenPrima: 10000,
    tokenDopo: 3000,
    modelloCompattatore: 'test-model',
    fallbackMeccanico: false,
    cronologiaLength: 20
  });

  assert.ok(fs.existsSync(DECISION_LOG));
  const afterSize = fs.statSync(DECISION_LOG).size;
  assert.ok(afterSize > beforeSize, 'File should have grown');

  const content = fs.readFileSync(DECISION_LOG, 'utf8').trim();
  const lines = content.split('\n');
  const lastEntry = JSON.parse(lines[lines.length - 1]);

  assert.strictEqual(lastEntry.type, 'contesto_compattazione');
  assert.strictEqual(lastEntry.tier, 'contesto');
  assert.strictEqual(lastEntry.token_stimati_prima, 10000);
  assert.strictEqual(lastEntry.token_stimati_dopo, 3000);
  assert.strictEqual(lastEntry.risparmio_token, 7000);
  assert.strictEqual(lastEntry.modello_compattatore, 'test-model');
  assert.strictEqual(lastEntry.fallback_meccanico, false);
  assert.strictEqual(lastEntry.cronologia_messaggi, 20);
});

test('registraCompattazione: logs fallback flag', async () => {
  const DECISION_LOG = '/Volumes/OMEGA_rw/LIA_LOGS/decisions.jsonl';
  const beforeSize = fs.statSync(DECISION_LOG).size;

  await registraCompattazione({
    task: 'test-task-fallback',
    tokenPrima: 10000,
    tokenDopo: 3000,
    modelloCompattatore: 'fallback-meccanico',
    fallbackMeccanico: true,
    cronologiaLength: 20
  });

  const content = fs.readFileSync(DECISION_LOG, 'utf8').trim();
  const lines = content.split('\n');
  const lastEntry = JSON.parse(lines[lines.length - 1]);

  assert.strictEqual(lastEntry.fallback_meccanico, true);
  assert.strictEqual(lastEntry.modello_compattatore, 'fallback-meccanico');
});

test('DEFAULT_WINDOW, COMPACT_THRESHOLD, DEFAULT_KEEP_LAST constants', () => {
  assert.strictEqual(DEFAULT_WINDOW, 32768);
  assert.strictEqual(COMPACT_THRESHOLD, 0.7);
  assert.strictEqual(DEFAULT_KEEP_LAST, 6);
});

test('getCheapestActiveModel: returns model object or null', async () => {
  const result = await getCheapestActiveModel();
  assert.ok(result === null || (typeof result === 'object' && result.modello));
});

test('compatta: mock compactor with invalid JSON falls back to mechanical', async () => {
  const cronologia = Array.from({ length: 10 }, (_, i) => ({
    ruolo: i % 2 === 0 ? 'user' : 'assistant',
    contenuto: `Message ${i + 1}`
  }));

  gestioneContesto.setCallCompactorModel(async () => 'not valid json {{{');
  gestioneContesto.setGetCheapestActiveModel(async () => null);

  const result = await compatta({ cronologia, mantieniUltimi: 6, modelloCompattatore: 'mock-model' });

  assert.ok(result.riassunto.obiettivo.includes('TRONCATO MECCANICAMENTE'));

  gestioneContesto.setCallCompactorModel(null);
  gestioneContesto.setGetCheapestActiveModel(null);
});

test('compatta: mock compactor with missing fields falls back', async () => {
  const cronologia = Array.from({ length: 10 }, (_, i) => ({
    ruolo: i % 2 === 0 ? 'user' : 'assistant',
    contenuto: `Message ${i + 1}`
  }));

  gestioneContesto.setCallCompactorModel(async () => JSON.stringify({ invalid: 'structure' }));
  gestioneContesto.setGetCheapestActiveModel(async () => null);

  const result = await compatta({ cronologia, mantieniUltimi: 6, modelloCompattatore: 'mock-model' });

  assert.ok(result.riassunto.obiettivo.includes('TRONCATO MECCANICAMENTE'));

  gestioneContesto.setCallCompactorModel(null);
  gestioneContesto.setGetCheapestActiveModel(null);
});

test('compatta: preserves exactly mantieniUltimi when compactor returns correct count', async () => {
  const cronologia = Array.from({ length: 15 }, (_, i) => ({
    ruolo: i % 2 === 0 ? 'user' : 'assistant',
    contenuto: `Message ${i + 1}`
  }));

  const mockResult = {
    riassunto: {
      obiettivo: 'Test',
      decisioni_prese: [],
      file_toccati: [],
      errori_aperti: [],
      prossimo_passo: 'Continue'
    },
    messaggi_preservati: cronologia.slice(-6).map(m => ({ ruolo: m.ruolo, contenuto: m.contenuto }))
  };

  gestioneContesto.setCallCompactorModel(async () => JSON.stringify(mockResult));
  gestioneContesto.setGetCheapestActiveModel(async () => null);

  const result = await compatta({ cronologia, mantieniUltimi: 6, modelloCompattatore: 'mock-model' });

  assert.strictEqual(result.messaggi_preservati.length, 6);
  assert.strictEqual(result.messaggi_preservati[0].contenuto, 'Message 10');
  assert.strictEqual(result.messaggi_preservati[5].contenuto, 'Message 15');

  gestioneContesto.setCallCompactorModel(null);
  gestioneContesto.setGetCheapestActiveModel(null);
});

test('estimateContextTokens: computes tokens from full history', () => {
  const cronologia = [
    { ruolo: 'user', contenuto: 'Hello world' },
    { ruolo: 'assistant', contenuto: 'Hi there' }
  ];

  const tokens = estimateContextTokens(cronologia, 'test-model');
  assert.ok(tokens > 0);
  assert.strictEqual(tokens, Math.ceil(('Hello world\nHi there').length / 4));
});

test('maybeCompactContext: no compaction when under threshold', async () => {
  const cronologia = [
    { ruolo: 'user', contenuto: 'Short message' }
  ];

  const result = await maybeCompactContext(cronologia, 'test-model', 'test-task');

  assert.strictEqual(result.length, 1);
  assert.strictEqual(result[0].contenuto, 'Short message');
});

test('maybeCompactContext: compacts when over threshold', async () => {
  // Use a very small model window to force compaction
  const originalGetModelWindow = gestioneContesto.getModelWindow;
  gestioneContesto.getModelWindow = async () => 1000; // Very small window

  const cronologia = Array.from({ length: 50 }, (_, i) => ({
    ruolo: i % 2 === 0 ? 'user' : 'assistant',
    contenuto: `Message ${i + 1} with some content to increase token count`.repeat(10)
  }));

  const mockCompatta = async ({ cronologia, mantieniUltimi }) => ({
    riassunto: { obiettivo: 'Mock', decisioni_prese: [], file_toccati: [], errori_aperti: [], prossimo_passo: 'Continue' },
    messaggi_preservati: cronologia.slice(-6).map(m => ({ ruolo: m.ruolo, contenuto: m.contenuto }))
  });

  // Mock both the gestioneContesto and runner references
  gestioneContesto.compatta = mockCompatta;
  runner.compatta = mockCompatta;

  const result = await maybeCompactContext(cronologia, 'test-model', 'test-task');

  assert.ok(result.length <= 7, `Expected compacted result length <= 7, got ${result.length}`);

  // Restore
  gestioneContesto.getModelWindow = originalGetModelWindow;
  delete require.cache[require.resolve('../backend/harness/gestione_contesto')];
  delete require.cache[require.resolve('../backend/harness/runner')];
  const freshGestione = require('../backend/harness/gestione_contesto');
  const freshRunner = require('../backend/harness/runner');
  Object.assign(gestioneContesto, freshGestione);
  Object.assign(runner, freshRunner);
});