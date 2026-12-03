'use strict';
// test/chroma-votes.test.js — Test del modulo STELLE DI UTILITÀ per Chroma.
// Esegue: node --test test/chroma-votes.test.js
// Usa un database SQLite TEMPORANEO (non tocca chroma.sqlite3, nessuna produzione).

const path = require('node:path');
const os = require('node:os');
const { test } = require('node:test');
const assert = require('node:assert');
const { creaModuloVoti } = require('../backend/chroma_votes');

function tempDbPath() {
  return path.join(
    os.tmpdir(),
    `chroma_votes_test_${process.pid}_${Date.now()}_${Math.random().toString(36).slice(2, 8)}.sqlite3`
  );
}

async function moduloConDbTemp() {
  const m = creaModuloVoti({ dbPath: tempDbPath() });
  return m;
}

test('votaDocumento: inserisce righe in document_votes (tabella creata dal modulo)', async () => {
  const m = await moduloConDbTemp();
  try {
    const r1 = await m.votaDocumento('docA', 'vault_eventi', 1, 'task1');
    const r2 = await m.votaDocumento('docA', 'vault_eventi', -1, 'task2');
    const r3 = await m.votaDocumento('docB', 'vault_eventi', 1, 'task1');
    assert.strictEqual(r1.ok, true);
    assert.strictEqual(r1.score, 1);
    assert.strictEqual(r2.score, -1);
    assert.ok(r1.ts && r2.ts && r3.ts); // timestamp ISO8601

    const righe = await m.creditoStelle(['docA', 'docB']);
    assert.strictEqual(righe.docA.nVoti, 2);
    assert.strictEqual(righe.docA.somma, 0);
    assert.strictEqual(righe.docB.nVoti, 1);
    assert.strictEqual(righe.docB.somma, 1);
  } finally {
    await m.chiudi();
  }
});

test('creditoStelle: doc senza voti ha credito 0 (non penalizzato a priori)', async () => {
  const m = await moduloConDbTemp();
  try {
    await m.votaDocumento('docX', 'vault_eventi', 1, 'task1');
    const res = await m.creditoStelle(['docX', 'docMaiVotato']);
    assert.strictEqual(res.docX.credito > 0, true);
    assert.strictEqual(res.docMaiVotato.credito, 0);
    assert.strictEqual(res.docMaiVotato.nVoti, 0);
  } finally {
    await m.chiudi();
  }
});

test('shrinkage bayesiano: 1 voto e' +
  " tirato verso 0 rispetto a molti voti (forza default 5)", async () => {
  const m = await moduloConDbTemp();
  try {
    await m.votaDocumento('singolo', 'vault_eventi', 1, 'task1'); // 1 voto +1
    for (let i = 0; i < 20; i++) {
      await m.votaDocumento('molti', 'vault_eventi', 1, 'task1'); // 20 voti +1
    }
    const res = await m.creditoStelle(['singolo', 'molti']);
    // 1 voto: 1 / (1 + 5) = 0.166... (tirato verso 0)
    // 20 voti: 20 / (20 + 5) = 0.8 (vicino alla media reale)
    assert.strictEqual(res.singolo.nVoti, 1);
    assert.strictEqual(res.molti.nVoti, 20);
    assert.ok(res.singolo.credito < 0.5, `singolo troppo alto: ${res.singolo.credito}`);
    assert.ok(res.molti.credito > 0.5, `molti troppo basso: ${res.molti.credito}`);
    assert.ok(res.molti.credito > res.singolo.credito);
  } finally {
    await m.chiudi();
  }
});

test('riordinaPerUtilita: promuove un doc votato anche con similarita' +
  ' inferiore (default w_sem=0.8, w_star=0.2)', async () => {
  const m = await moduloConDbTemp();
  try {
    // docB ha similarita peggiore (distanza 0.2) di docA (distanza 0.1)
    const risultati = [
      { id: 'docA', collection: 'vault_eventi', distanza: 0.1 },
      { id: 'docB', collection: 'vault_eventi', distanza: 0.2 },
    ];
    for (let i = 0; i < 10; i++) {
      await m.votaDocumento('docB', 'vault_eventi', 1, 'task1'); // credito alto
    }
    const ordinati = await m.riordinaPerUtilita(risultati);
    assert.strictEqual(ordinati.length, 2);
    assert.strictEqual(ordinati[0].id, 'docB', 'docB dovrebbe salire primo grazie al credito stelle');
    assert.strictEqual(ordinati[0].posizione, 1);
    assert.strictEqual(ordinati[1].id, 'docA');
    assert.ok(ordinati[0].componenti);
    assert.ok(typeof ordinati[0].utilita === 'number');
    assert.ok(ordinati[0].posizionePrecedente === 2); // docB era in posizione 2
    assert.ok(ordinati[1].posizionePrecedente === 1);
  } finally {
    await m.chiudi();
  }
});

test('riordinaPerUtilita: pesi configurabili (w_sem=0, w_star=1 => solo credito stelle)', async () => {
  const m = await moduloConDbTemp();
  try {
    await m.votaDocumento('basso', 'vault_eventi', 1, 'task1');
    await m.votaDocumento('alto', 'vault_eventi', 1, 'task1');
    await m.votaDocumento('alto', 'vault_eventi', 1, 'task1');
    const risultati = [
      { id: 'basso', distanza: 0.05 }, // similarita alta, credito basso
      { id: 'alto', distanza: 0.9 },   // similarita bassa, credito alto
    ];
    const ordinati = await m.riordinaPerUtilita(risultati, { w_sem: 0, w_star: 1 });
    assert.strictEqual(ordinati[0].id, 'alto');
    assert.strictEqual(ordinati[0].componenti.w_sem, 0);
    assert.strictEqual(ordinati[0].componenti.w_star, 1);
  } finally {
    await m.chiudi();
  }
});

test('selezionaEsplorazione: con rng fisso basso promuove un doc in posizione 6-10', async () => {
  const m = await moduloConDbTemp();
  try {
    const risultati = [];
    for (let i = 1; i <= 12; i++) {
      risultati.push({ id: `doc${i}`, distanza: i / 100 });
    }
    // rng restituisce sempre 0.01 (< epsilon 0.15) => esplorazione attiva;
    // seconda chiamata rng sceglie indice 0 tra i candidati (posizione 6).
    const esito = await m.selezionaEsplorazione(risultati, {
      epsilon: 0.15,
      rng: () => 0.01,
    });
    assert.strictEqual(esito.esplorato, true);
    assert.strictEqual(esito.daPosizione, 6); // primo candidato in posizione 6
    assert.strictEqual(esito.aPosizione, 1);
    assert.strictEqual(esito.documentoId, 'doc6');
    assert.strictEqual(esito.risultati[0].id, 'doc6');
    assert.strictEqual(esito.risultati[0].esplorato, true);
    assert.strictEqual(esito.risultati[0].esploratoMetodo, 'epsilon-greedy');
    assert.ok(esito.risultati[0].esploratoTs);
    // gli altri non sono marcati
    assert.strictEqual(esito.risultati[1].esplorato, undefined);
  } finally {
    await m.chiudi();
  }
});

test('selezionaEsplorazione: con rng alto non esplora (ordine invariato)', async () => {
  const m = await moduloConDbTemp();
  try {
    const risultati = [];
    for (let i = 1; i <= 12; i++) {
      risultati.push({ id: `doc${i}`, distanza: i / 100 });
    }
    const esito = await m.selezionaEsplorazione(risultati, {
      epsilon: 0.15,
      rng: () => 0.9, // > epsilon => niente esplorazione
    });
    assert.strictEqual(esito.esplorato, false);
    assert.strictEqual(esito.documentoId, undefined);
    assert.deepStrictEqual(
      esito.risultati.map((r) => r.id),
      risultati.map((r) => r.id)
    );
    assert.ok(esito.risultati.every((r) => r.esplorato === undefined));
  } finally {
    await m.chiudi();
  }
});

test('selezionaEsplorazione: con meno di 10 risultati nessun candidato => non esplora', async () => {
  const m = await moduloConDbTemp();
  try {
    const risultati = [{ id: 'doc1' }, { id: 'doc2' }, { id: 'doc3' }];
    const esito = await m.selezionaEsplorazione(risultati, { epsilon: 0.15, rng: () => 0.01 });
    assert.strictEqual(esito.esplorato, false);
    assert.deepStrictEqual(esito.risultati.map((r) => r.id), ['doc1', 'doc2', 'doc3']);
  } finally {
    await m.chiudi();
  }
});

test('selezionaEsplorazione: epsilon 0 => mai esplorazione', async () => {
  const m = await moduloConDbTemp();
  try {
    const risultati = [];
    for (let i = 1; i <= 12; i++) {
      risultati.push({ id: `doc${i}` });
    }
    const esito = await m.selezionaEsplorazione(risultati, { epsilon: 0, rng: () => 0.01 });
    assert.strictEqual(esito.esplorato, false);
  } finally {
    await m.chiudi();
  }
});
