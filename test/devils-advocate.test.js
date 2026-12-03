'use strict';
const { test } = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const da = require('../backend/devils_advocate');

test('parseCriticita estrae e limita a 5', () => {
  const testo = 'pre ' + JSON.stringify({ criticita: Array.from({ length: 7 }, (_, i) => ({ titolo: 'f' + i, prova: 'artefatto mancante numero ' + i, gravita: 'alta' })) }) + ' post';
  const c = da.parseCriticita(testo);
  assert.strictEqual(c.length, 5);
  assert.strictEqual(c[0].gravita, 'alta');
});

test('giudicaCriticita: senza Council vale la prova concreta (backward compat, nessuna confutazione)', () => {
  const g = da.giudicaCriticita([
    { titolo: 'a', prova: 'file X assente su disco, ls vuoto', gravita: 'alta' },
    { titolo: 'b', prova: 'nessuna prova citata', gravita: 'bassa' }
  ]);
  assert.strictEqual(g[0].sensata, true);
  assert.strictEqual(g[1].sensata, false);
});

test('giudicaCriticita: confutazione smontata rende la critica non sensata anche se provabile', () => {
  const g = da.giudicaCriticita([
    { titolo: 'a', prova: 'file X assente su disco', gravita: 'alta', confutazione: { esito: 'smontata', motivazione: 'il file esiste', evidenza: 'ls mostra il file' } },
    { titolo: 'b', prova: 'file Y assente su disco', gravita: 'bassa', confutazione: { esito: 'confermata', motivazione: 'assenza verificata', evidenza: 'ls non mostra il file' } }
  ]);
  assert.strictEqual(g[0].sensata, false); // provabile ma smontata
  assert.strictEqual(g[1].sensata, true); // provabile e confermata
});

test('parseConfutazione: esito confermata/smontata, default smontata su input invalido', () => {
  assert.strictEqual(da.parseConfutazione('{"esito":"confermata","motivazione":"m","evidenza":"e"}').esito, 'confermata');
  assert.strictEqual(da.parseConfutazione('{"esito":"smontata","motivazione":"m","evidenza":"e"}').esito, 'smontata');
  assert.strictEqual(da.parseConfutazione(null).esito, 'smontata');
  assert.strictEqual(da.parseConfutazione('non e json').esito, 'smontata');
  assert.strictEqual(da.parseConfutazione('{"esito":"boh"}').esito, 'smontata');
});

test('confutaCriticita con callFn mock: confuta ogni critica con modello diverso', async () => {
  const chiamate = [];
  const confuta = await da.confutaCriticita([
    { titolo: 't1', prova: 'file assente', gravita: 'alta' },
    { titolo: 't2', prova: 'file presente', gravita: 'bassa' }
  ], {
    task: 'crea report',
    callFn: async (prompt) => {
      chiamate.push(prompt.slice(0, 60));
      if (prompt.includes('t1')) return JSON.stringify({ esito: 'confermata', motivazione: 'assenza reale', evidenza: 'file mancante' });
      return JSON.stringify({ esito: 'smontata', motivazione: 'file esiste', evidenza: 'ls ok' });
    }
  });
  assert.strictEqual(confuta.length, 2);
  assert.strictEqual(confuta[0].confutazione.esito, 'confermata');
  assert.strictEqual(confuta[1].confutazione.esito, 'smontata');
  assert.ok(chiamate.length === 2, 'il confutatore e stato chiamato per ogni critica');
});

test('stipendio: 10 punti per criticita sensata, ledger cumulativo', () => {
  const f = path.join(os.tmpdir(), 'avvocato-test-' + Date.now() + '.jsonl');
  const g = [{ sensata: true }, { sensata: true }, { sensata: false }];
  const r1 = da.registraStipendio(g, 't1', f);
  assert.strictEqual(r1.punti, 20); // 2 sensate senza gravita dichiarata: default media (10+10)
  const r2 = da.registraStipendio(g, 't2', f);
  assert.strictEqual(r2.stipendio_totale, 40);
  assert.ok(Array.isArray(r1.criticita) && r1.criticita.length === 3);
  fs.unlinkSync(f);
});

test('criticaConAvvocato con callFn mock: criticita confermata paga, smontata non paga', async () => {
  const f = path.join(os.tmpdir(), 'avvocato-test3-' + Date.now() + '.jsonl');

  // Caso 1: confutazione confermata -> sensata, paga
  const c1 = await da.criticaConAvvocato({
    task: 'crea report', motiviRespinta: 'report assente', sommarioWorker: 'fatto tutto',
    callFn: async () => JSON.stringify({ criticita: [{ titolo: 'report mai scritto', prova: 'file assente nel percorso dichiarato', gravita: 'alta' }] }),
    confutaFn: async () => JSON.stringify({ esito: 'confermata', motivazione: 'assenza verificata', evidenza: 'nessun file nel percorso' }),
    taskId: 'tx1',
    ledgerPath: f
  });
  assert.strictEqual(c1.sensate.length, 1);
  assert.strictEqual(c1.punti, 20); // gravita alta = 20 punti
  assert.strictEqual(c1.criticita[0].confutazione.esito, 'confermata');

  // Caso 2: confutazione smontata -> non sensata, non paga
  const c2 = await da.criticaConAvvocato({
    task: 'crea report', motiviRespinta: 'report assente', sommarioWorker: 'fatto tutto',
    callFn: async () => JSON.stringify({ criticita: [{ titolo: 'report mai scritto', prova: 'file assente nel percorso dichiarato', gravita: 'alta' }] }),
    confutaFn: async () => JSON.stringify({ esito: 'smontata', motivazione: 'file esiste gia', evidenza: 'ls mostra il file' }),
    taskId: 'tx2',
    ledgerPath: f
  });
  assert.strictEqual(c2.sensate.length, 0);
  assert.strictEqual(c2.punti, 0);
  assert.strictEqual(c2.criticita[0].confutazione.esito, 'smontata');

  fs.unlinkSync(f);
});
