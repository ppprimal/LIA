'use strict';
// ---------------------------------------------------------------------------
// backend/chroma_votes.js
// Sistema STELLE DI UTILITÀ per Chroma (report .handoffs/CHROMA-DENSITA-report.md, sezioni 2-3).
//
// Tabella sidecar SEPARATA da chroma.sqlite3:
//   database_vault/chroma_votes.sqlite3  (creata da questo modulo al primo avvio)
//   document_votes(doc_id, collection, score, task_id, ts)
//
// Esposti:
//   creaModuloVoti({ dbPath, forzaShrinkage })   -> modulo con DB iniettabile (test)
//   module.exports                                -> modulo predefinito (DB lato database_vault)
//
// Tutte le funzioni sono pure rispetto ai dati in ingresso; la persistenza è
// incapsulata nel modulo restituito.
// ---------------------------------------------------------------------------

const path = require('node:path');
const fs = require('node:fs');
const sqlite3 = require('sqlite3');

const DEFAULT_DB_PATH = path.join(__dirname, '..', 'database_vault', 'chroma_votes.sqlite3');
const DEFAULT_FORZA_SHRINKAGE = 5;   // verso 0 con pochi voti (report: media verso 0)
const DEFAULT_W_SEM = 0.8;
const DEFAULT_W_STAR = 0.2;

function run(db, sql, params = []) {
  return new Promise((resolve, reject) => {
    db.run(sql, params, function (err) {
      if (err) reject(err); else resolve(this);
    });
  });
}

function all(db, sql, params = []) {
  return new Promise((resolve, reject) => {
    db.all(sql, params, (err, rows) => {
      if (err) reject(err); else resolve(rows);
    });
  });
}

function apriDb(dbPath) {
  fs.mkdirSync(path.dirname(dbPath), { recursive: true });
  return new sqlite3.Database(dbPath);
}

function initDb(db) {
  return run(db, `
    CREATE TABLE IF NOT EXISTS document_votes (
      doc_id     TEXT NOT NULL,
      collection TEXT NOT NULL,
      score      INTEGER NOT NULL,
      task_id    TEXT,
      ts         TEXT NOT NULL
    );
  `).then(() =>
    run(db, `CREATE INDEX IF NOT EXISTS idx_votes_doc ON document_votes(collection, doc_id);`)
  );
}

function oraIso() {
  return new Date().toISOString();
}

function creaModuloVoti({
  dbPath = DEFAULT_DB_PATH,
  forzaShrinkage = DEFAULT_FORZA_SHRINKAGE,
} = {}) {
  const db = apriDb(dbPath);
  let pronto = initDb(db).catch((err) => {
    db.close();
    throw err;
  });

  async function votaDocumento(docId, collection, score, taskId) {
    await pronto;
    if (typeof docId !== 'string' || docId.length === 0) {
      throw new Error('votaDocumento: docId richiesto (stringa non vuota)');
    }
    if (typeof collection !== 'string' || collection.length === 0) {
      throw new Error('votaDocumento: collection richiesta (stringa non vuota)');
    }
    const s = Number(score);
    if (!Number.isFinite(s)) {
      throw new Error('votaDocumento: score deve essere un numero');
    }
    const ts = oraIso();
    await run(db, `INSERT INTO document_votes(doc_id, collection, score, task_id, ts)
                   VALUES(?, ?, ?, ?, ?)`, [docId, collection, s, taskId || null, ts]);
    return { ok: true, docId, collection, score: s, taskId, ts };
  }

  async function creditoStelle(docIds, { forzaShrinkage: fshr } = {}) {
    await pronto;
    const forza = Number.isFinite(Number(fshr)) ? Number(fshr) : forzaShrinkage;
    const ids = Array.isArray(docIds) ? docIds : [docIds];
    const out = {};
    for (const id of ids) {
      const rows = await all(db,
        `SELECT COUNT(*) AS n, COALESCE(SUM(score), 0) AS somma
         FROM document_votes WHERE doc_id = ?;`, [id]);
      const n = Number(rows[0].n) || 0;
      const somma = Number(rows[0].somma) || 0;
      // Bayesian shrinkage verso media 0: credito = somma / (n + forza)
      const credito = n === 0 ? 0 : somma / (n + forza);
      out[id] = { docId: id, credito, nVoti: n, somma };
    }
    return out;
  }

  async function creditoStelleSingolo(docId, options) {
    const res = await creditoStelle([docId], options);
    return res[docId];
  }

  function componenteSemantico(r, options) {
    const simField = options.similaritaField || 'similarita';
    const distField = options.distanzaField || 'distanza';
    if (typeof r[simField] === 'number') {
      return Math.max(0, Math.min(1, r[simField]));
    }
    if (typeof r[distField] === 'number') {
      return Math.max(0, Math.min(1, 1 - r[distField]));
    }
    return 0.5; // neutro se manca sia similarita che distanza
  }

  async function riordinaPerUtilita(risultati, options = {}) {
    await pronto;
    const wSem = Number.isFinite(options.w_sem) ? options.w_sem : DEFAULT_W_SEM;
    const wStar = Number.isFinite(options.w_star) ? options.w_star : DEFAULT_W_STAR;
    const idField = options.idField || 'id';
    const copia = risultati.map((r, i) => ({ ...r, _origIndex: i }));
    const ids = copia.map((r) => r[idField]).filter((id) => id !== undefined);
    const crediti = await creditoStelle(ids, { forzaShrinkage: options.forzaShrinkage });

    const annotati = copia.map((r) => {
      const id = r[idField];
      const credito = crediti[id] ? crediti[id].credito : 0;
      const sem = componenteSemantico(r, options);
      const finale = wSem * sem + wStar * credito;
      return {
        ...r,
        utilita: Number(finale.toFixed(6)),
        componenti: {
          semantico: Number(sem.toFixed(6)),
          stelle: Number(credito.toFixed(6)),
          w_sem: wSem,
          w_star: wStar,
        },
        posizionePrecedente: r._origIndex + 1,
      };
    });

    annotati.sort((a, b) => b.utilita - a.utilita || a._origIndex - b._origIndex);

    return annotati.map((r, i) => {
      const { _origIndex, ...pulito } = r;
      return { ...pulito, posizione: i + 1 };
    });
  }

  async function selezionaEsplorazione(risultati, options = {}) {
    await pronto;
    const epsilon = Number.isFinite(options.epsilon) ? options.epsilon : 0.15;
    const rng = typeof options.rng === 'function' ? options.rng : Math.random;
    const idField = options.idField || 'id';
    const copia = risultati.map((r) => ({ ...r }));

    // Candidati: posizioni 6-10 (indici 5-9) tra i visibili.
    const candidati = [];
    for (let i = 5; i <= 9 && i < copia.length; i++) {
      if (copia[i].visibile !== false) candidati.push({ item: copia[i], indice: i });
    }

    let esplorato = false;
    let risultato = {};
    if (candidati.length > 0 && rng() < epsilon) {
      const scelta = candidati[Math.floor(rng() * candidati.length)];
      copia.splice(scelta.indice, 1);
      copia.unshift(scelta.item);
      scelta.item.esplorato = true;
      scelta.item.esploratoMetodo = 'epsilon-greedy';
      scelta.item.esploratoDaPosizione = scelta.indice + 1;
      scelta.item.esploratoAPosizione = 1;
      scelta.item.esploratoTs = oraIso();
      esplorato = true;
      risultato = {
        documentoId: scelta.item[idField],
        daPosizione: scelta.indice + 1,
        aPosizione: 1,
      };
    }
    return { esplorato, ...risultato, risultati: copia };
  }

  async function chiudi() {
    await pronto;
    return new Promise((resolve, reject) => {
      db.close((err) => (err ? reject(err) : resolve()));
    });
  }

  const modulo = {
    votaDocumento,
    creditoStelle,
    creditoStelleSingolo,
    riordinaPerUtilita,
    selezionaEsplorazione,
    chiudi,
    dbPath,
    forzaShrinkage,
  };
  return modulo;
}

// Modulo predefinito: produzione (DB lato database_vault, non dentro chroma.sqlite3).
const moduloPredefinito = creaModuloVoti();
module.exports = moduloPredefinito;
module.exports.creaModuloVoti = creaModuloVoti;
module.exports.DEFAULT_DB_PATH = DEFAULT_DB_PATH;
module.exports.DEFAULT_FORZA_SHRINKAGE = DEFAULT_FORZA_SHRINKAGE;
module.exports.DEFAULT_W_SEM = DEFAULT_W_SEM;
module.exports.DEFAULT_W_STAR = DEFAULT_W_STAR;
