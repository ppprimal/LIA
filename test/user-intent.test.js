import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import userIntentDefault, {
  creaModuloIntent,
  runBridgeDefault,
} from '../backend/user_intent.js';

// Fixture Chroma: sessioni simili (mix successo/fallito/parziale) + eventi/grafo/skill_repo/obsidian.
const bridgeOk = {
  sessioni_simili: [
    { testo: 'cerca repo github e implementa scraper instagram', esito: 'successo', distanza: 0.12, harness: 'opencode' },
    { testo: 'redigi report markdown con sintesi task', esito: 'successo', distanza: 0.2, harness: 'opencode' },
    { testo: 'verifica file prodotti e test', esito: 'fallito', distanza: 0.25 },
    { testo: 'implementa tutto nel backend', esito: 'successo', distanza: 0.33 },
  ],
  eventi: [{ testo: 'evento generazione codice scraping', distanza: 0.15, campo: 'codegen', fonte: 'workerC-codegen-fix.md' }],
  grafo: [{ testo: 'nodo grafo sessione ricerca github', distanza: 0.4, nome: 'ses_git', tipo: 'sessione' }],
  skill_repo: [{ testo: 'skill cora joho protocollo', distanza: 0.35, nome: 'joho', tipo: 'skill' }],
  obsidian: [{ testo: 'voce canonica skill ricerca web', distanza: 0.45, nome: 'SKILL-13', tipo: 'voce' }],
  confronti: { sessioni: 4 },
  meta: {},
};

const bridgeEmpty = {
  sessioni_simili: [],
  eventi: [],
  grafo: [],
  skill_repo: [],
  obsidian: [],
  confronti: {},
  meta: {},
};

function moduloConBridge(bridgeResult) {
  return creaModuloIntent({
    runBridge: async () => bridgeResult,
  });
}

describe('user_intent.creaModuloIntent', () => {
  it('espande intent con azioni, fonti citate e confidenza in [0,1]', async () => {
    const m = moduloConBridge(bridgeOk);
    const res = await m.espandiIntento('implementa tutto e cerca su github');
    assert.ok(res);
    assert.strictEqual(res.esegueAutomaticamente, false);
    assert.ok(Array.isArray(res.espansione));
    assert.ok(res.espansione.length > 0);
    assert.strictEqual(typeof res.confidenzaComplessiva, 'number');
    assert.ok(res.confidenzaComplessiva >= 0 && res.confidenzaComplessiva <= 1);
    assert.strictEqual(res.nSuccessi, 3);
    assert.strictEqual(res.nSessioniSimili, 4);
    assert.strictEqual(res.prompt, 'implementa tutto e cerca su github');

    const ricerca = res.espansione.find((e) => e.tipo === 'ricerca_github');
    assert.ok(ricerca, 'si aspetta azione ricerca_github');
    assert.ok(ricerca.confidenza >= 0 && ricerca.confidenza <= 1);
    assert.ok(Array.isArray(ricerca.fonti) && ricerca.fonti.length > 0);
    // Ogni fonte citata ha tipo e distanza.
    for (const f of ricerca.fonti) {
      assert.ok(f.tipo);
      assert.ok(typeof f.distanza === 'number');
    }
    assert.ok(typeof res.hitRate === 'number' || res.hitRate === null);
    assert.strictEqual(res.errore, null);
  });

  it('cita solo sessioni riuscite come evidenza principale', async () => {
    const m = moduloConBridge(bridgeOk);
    const res = await m.espandiIntento('verifica e implementa');
    const verifica = res.espansione.find((e) => e.tipo === 'verifica');
    assert.ok(verifica);
    const tipiFonti = verifica.fonti.map((f) => f.tipo);
    assert.ok(tipiFonti.includes('sessione'), 'le fonti devono includere sessione');
    // Nessuna fonte con esito fallito citata come sessione di successo.
    const sessioniFonti = verifica.fonti.filter((f) => f.tipo === 'sessione');
    for (const s of sessioniFonti) {
      assert.strictEqual(s.esito, 'successo');
    }
  });

  it('prompt vuoto restituisce espansione vuota senza lanciare', async () => {
    const m = moduloConBridge(bridgeOk);
    const res = await m.espandiIntento('');
    assert.strictEqual(res.espansione.length, 0);
    assert.strictEqual(res.confidenzaComplessiva, 0);
    assert.strictEqual(res.esegueAutomaticamente, false);
    assert.ok(res.errore);
  });

  it('senza sessioni riuscite confidenza bassa e hitRate null', async () => {
    const m = moduloConBridge(bridgeEmpty);
    const res = await m.espandiIntento('sistemala');
    assert.strictEqual(res.hitRate, null);
    assert.strictEqual(res.nSuccessi, 0);
    assert.ok(res.confidenzaComplessiva >= 0 && res.confidenzaComplessiva <= 1);
    assert.strictEqual(res.errore, null);
  });

  it('errore bridge gestito con graziosita: espansione vuota + errore in meta, nessun throw', async () => {
    const m = creaModuloIntent({ runBridge: async () => ({ errore: 'bridge timeout' }) });
    await assert.doesNotReject(async () => {
      const res = await m.espandiIntento('qualunque prompt');
      assert.strictEqual(res.espansione.length, 0);
      assert.ok(res.errore);
      assert.strictEqual(res.meta.bridgeErr, 'bridge timeout');
      assert.strictEqual(res.esegueAutomaticamente, false);
    });
  });

  it('tipi evocati riconosce ricerca_github da keyword github', () => {
    const m = moduloConBridge(bridgeOk);
    const tipi = m.tipiEvocati('cerca su github un repo', []);
    assert.ok(tipi.includes('ricerca_github'));
    const tipiVuoti = m.tipiEvocati('parola senza significato', []);
    assert.strictEqual(tipiVuoti.length, 0);
  });

  it('runBridgeDefault e' + " esportata ed e' una funzione", () => {
    assert.strictEqual(typeof runBridgeDefault, 'function');
  });

  it('creaModuloIntent lancia se runBridge non e una funzione', () => {
    assert.throws(() => creaModuloIntent({ runBridge: null }), /runBridge/);
    assert.throws(() => creaModuloIntent({ runBridge: 'nope' }), /runBridge/);
  });
});

describe('user_intent.default module exports', () => {
  it('espone modulo predefinito con espandiIntento', () => {
    const m = userIntentDefault;
    assert.strictEqual(typeof m.espandiIntento, 'function');
    assert.strictEqual(typeof m.creaModuloIntent, 'function');
    assert.strictEqual(m.esegueAutomaticamente, undefined);
    assert.ok(Array.isArray(m.AZIONI) && m.AZIONI.length > 0);
    assert.strictEqual(m.PY_BRIDGE, '/Users/apple/Desktop/LIA/.venv/bin/python');
    assert.strictEqual(m.QUERY_VAULT, '/Users/apple/Desktop/LIA/backend/stage0/query_vault_v2.py');
  });
});
