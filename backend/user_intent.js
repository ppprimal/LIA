'use strict';
// ---------------------------------------------------------------------------
// backend/user_intent.js
// Espansione strutturata delle intenzioni utente da Chroma (sola lettura).
//
// Dato un prompt breve, interroga Chroma tramite l'helper esistente
// backend/stage0/query_vault_v2.py (read-only) e restituisce una proposta
// di espansione: azioni implicite probabili, fonti citate e confidenza.
// NON esegue nulla automaticamente: solo proposta da mostrare/loggare.
//
// Esposti:
//   espandiIntento(prompt, options)  -> { prompt, espansione[], confidenzaComplessiva, ... }
//   creaModuloIntent({ runBridge, ... }) -> modulo con bridge iniettabile (test)
// ---------------------------------------------------------------------------

const { spawn } = require('child_process');
const path = require('path');

const PY_BRIDGE = '/Users/apple/Desktop/LIA/.venv/bin/python';
const QUERY_VAULT = '/Users/apple/Desktop/LIA/backend/stage0/query_vault_v2.py';
const BRIDGE_TIMEOUT_MS = 60000;
const PROMPT_MAX_LEN = 4000;

// Tipi di azione implicita riconoscibili (parole chiave -> tipo).
const AZIONI = [
  { tipo: 'ricerca_github', re: /github|repo|repository|ricerca|search|scraper|clon|fork|issues|pull/i },
  { tipo: 'report', re: /report|rapporto|documenta|md|markdown|handoff|sintesi|riepilogo|stampa/i },
  { tipo: 'verifica', re: /verif|test|controll|prova|valid|gate|esito|status|check/i },
  { tipo: 'implementazione', re: /implement|codice|scriv|modul|file|funzion|svilupp|build|sistem|fix|risolv|crea/i },
  { tipo: 'frontend_ui', re: /frontend|ui|index\.html|pagina|interfaccia|stile|css|tema|palette|shortcut|tasto/i },
];

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function clamp(v, min, max) {
  return Math.max(min, Math.min(max, v));
}

function oraIso() {
  return new Date().toISOString();
}

// Esegue l'helper Python di query Chroma (sola lettura). Restituisce l'oggetto JSON
// parsato dallo stdout del bridge, oppure { errore }.
function runBridgeDefault(inputJson, options = {}) {
  return new Promise((resolve) => {
    const { pyBridge = PY_BRIDGE, queryVault = QUERY_VAULT, timeoutMs = BRIDGE_TIMEOUT_MS } = options;
    let child;
    try {
      child = spawn(pyBridge, [queryVault], {
        stdio: ['pipe', 'pipe', 'pipe'],
        env: { ...process.env, PYTHONUNBUFFERED: '1' },
      });
    } catch (e) {
      return resolve({ errore: 'spawn fallito: ' + String(e) });
    }
    let out = '';
    let err = '';
    let settled = false;
    const done = (v) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      resolve(v);
    };
    const timer = setTimeout(() => {
      try { child.kill('SIGKILL'); } catch {}
      done({ errore: 'bridge timeout' });
    }, timeoutMs);
    child.stdout.on('data', (d) => {
      out += d;
      if (out.length > 1024 * 1024) {
        try { child.kill('SIGKILL'); } catch {}
      }
    });
    child.stderr.on('data', (d) => { err += d; });
    child.on('error', () => done({ errore: 'bridge process error' }));
    child.on('close', () => {
      if (!out.trim()) return done({ errore: 'bridge stdout vuoto' });
      try { done(JSON.parse(out.trim())); } catch { done({ errore: 'bridge output non JSON: ' + out.slice(0, 200) }); }
    });
    if (child.stdin) {
      child.stdin.on('error', () => {});
      try { child.stdin.write(JSON.stringify(inputJson)); child.stdin.end(); } catch {}
    }
  });
}

function esitoSessione(s) {
  return (s.esito || '').toLowerCase();
}

function èSuccesso(s) {
  return esitoSessione(s) === 'successo';
}

function probabilitaSuccesso(sessioni) {
  let successi = 0, falliti = 0;
  for (const s of sessioni) {
    if (èSuccesso(s)) successi++;
    else if (esitoSessione(s) === 'fallito') falliti++;
  }
  const n = successi + falliti;
  if (n === 0) return { p: null, n, successi, falliti };
  return { p: successi / n, n, successi, falliti };
}

// Estrae i tipi di azione implicita evocati dal prompt e dal contesto simile.
function tipiEvocati(prompt, sessioniSuccessi) {
  const testo = [prompt, ...sessioniSuccessi.map((s) => s.testo || '')].join(' ').toLowerCase();
  const trovati = [];
  for (const a of AZIONI) {
    if (a.re.test(testo)) trovati.push(a.tipo);
  }
  return trovati;
}

// Distanza media pesata delle fonti citate (piu' bassa = piu' simile).
function distanzaMedia(fonti) {
  if (!fonti.length) return 1.0;
  const somma = fonti.reduce((acc, f) => acc + Number(f.distanza || 1), 0);
  return somma / fonti.length;
}

function creaModuloIntent({
  runBridge = runBridgeDefault,
  k = 8,
  maxEspansioni = 5,
  sogliaDistanza = 0.55,
} = {}) {
  if (typeof runBridge !== 'function') {
    throw new Error('creaModuloIntent: runBridge deve essere una funzione');
  }

  // Costruisce le fonti citate per un tipo di azione, attingendo prima alle
  // sessioni riuscite, poi agli eventi, infine a grafo/skill_repo/obsidian.
  function fontiPerTipo(tipo, bridgeResult, nMax = 3) {
    const fonti = [];
    const sessioniOk = (bridgeResult.sessioni_simili || []).filter(èSuccesso);
    for (const s of sessioniOk.slice(0, nMax)) {
      fonti.push({
        tipo: 'sessione',
        testo: (s.testo || '').slice(0, 300),
        distanza: Number(s.distanza || 1),
        esito: s.esito,
        harness: s.harness,
      });
    }
    for (const e of (bridgeResult.eventi || []).slice(0, nMax)) {
      if (fonti.length >= nMax) break;
      fonti.push({
        tipo: 'evento',
        testo: (e.testo || '').slice(0, 300),
        distanza: Number(e.distanza || 1),
        campo: e.campo,
        fonte: e.fonte,
      });
    }
    for (const g of (bridgeResult.grafo || []).slice(0, nMax)) {
      if (fonti.length >= nMax) break;
      fonti.push({ tipo: 'grafo', testo: (g.testo || '').slice(0, 300), distanza: Number(g.distanza || 1), nome: g.nome });
    }
    for (const sk of (bridgeResult.skill_repo || []).slice(0, nMax)) {
      if (fonti.length >= nMax) break;
      fonti.push({ tipo: 'skill_repo', testo: (sk.testo || '').slice(0, 300), distanza: Number(sk.distanza || 1), nome: sk.nome });
    }
    for (const o of (bridgeResult.obsidian || []).slice(0, nMax)) {
      if (fonti.length >= nMax) break;
      fonti.push({ tipo: 'obsidian', testo: (o.testo || '').slice(0, 300), distanza: Number(o.distanza || 1), nome: o.nome });
    }
    return fonti.slice(0, nMax);
  }

  function confidenzaTipo(tipo, bridgeResult, nSessioniOk) {
    const prob = probabilitaSuccesso(bridgeResult.sessioni_simili || []);
    let base = 0.3; // prior debole senza evidenze
    if (prob.p !== null) base = prob.p;
    // Più sessioni riuscite simili => confidenza maggiore.
    const campione = Math.min(nSessioniOk, 10) / 10;
    const dist = distanzaMedia(fontiPerTipo(tipo, bridgeResult, 3));
    const distFactor = 1 - clamp(dist, 0, 1);
    const c = clamp(0.5 * base + 0.3 * campione + 0.2 * distFactor, 0, 1);
    return Number(c.toFixed(3));
  }

  async function espandiIntento(prompt, options = {}) {
    if (!prompt || typeof prompt !== 'string' || !prompt.trim()) {
      return {
        prompt: '',
        espansione: [],
        confidenzaComplessiva: 0,
        nSessioniSimili: 0,
        nSuccessi: 0,
        hitRate: null,
        esegueAutomaticamente: false,
        errore: 'prompt richiesto e non vuoto',
        meta: { bridgeErr: null, fontiTotali: 0, timestamp: oraIso() },
      };
    }
    const p = String(prompt).slice(0, PROMPT_MAX_LEN);
    const { k: kEff = k, maxEspansioni: maxEspEff = maxEspansioni, sogliaDistanza: sogliaEff = sogliaDistanza } = options;

    let bridgeResult = null;
    let bridgeErr = null;
    try {
      bridgeResult = await runBridge({ prompt: p, k: kEff });
    } catch (e) {
      bridgeErr = 'bridge exception: ' + String(e);
    }
    if (bridgeResult && bridgeResult.errore) {
      bridgeErr = bridgeResult.errore;
      bridgeResult = null;
    }

    const sessioni = (bridgeResult && bridgeResult.sessioni_simili) || [];
    const sessioniOk = sessioni.filter(èSuccesso);
    const prob = probabilitaSuccesso(sessioni);
    const nSuccessi = sessioniOk.length;

    // Senza evidenze Chroma (bridge in errore) non si propone nulla: niente azioni
    // inventate senza fonti. Solo proposta, mai esecuzione automatica.
    const evocati = bridgeErr ? [] : tipiEvocati(p, sessioniOk);
    // Se non emerge nessun tipo esplicito, propone genericamente verifica + implementazione.
    const tipiDaEspandere = evocati.length ? evocati : (bridgeErr ? [] : ['verifica', 'implementazione']);

    const espansione = [];
    for (const tipo of tipiDaEspandere.slice(0, maxEspEff)) {
      const fonti = fontiPerTipo(tipo, bridgeResult || {}, 3);
      const c = confidenzaTipo(tipo, bridgeResult || {}, nSuccessi);
      espansione.push({
        azione: descrizioneAzione(tipo, p, nSuccessi, prob.p),
        tipo,
        confidenza: c,
        fonti,
        motivo: `Chroma: ${nSuccessi} sessione/i simili riuscita/i${prob.p !== null ? `, hit-rate ${prob.p.toFixed(2)}` : ', campione insufficiente per hit-rate'}.`,
      });
    }

    espansione.sort((a, b) => b.confidenza - a.confidenza);

    const fontiTotali = espansione.reduce((acc, e) => acc + e.fonti.length, 0);
    const confidenzaComplessiva = espansione.length
      ? Number((espansione.reduce((acc, e) => acc + e.confidenza, 0) / espansione.length).toFixed(3))
      : 0;

    return {
      prompt: p,
      espansione,
      confidenzaComplessiva,
      nSessioniSimili: sessioni.length,
      nSuccessi,
      hitRate: prob.p,
      campione: prob.n,
      esegueAutomaticamente: false,
      errore: bridgeErr || null,
      meta: {
        bridgeErr: bridgeErr || null,
        sogliaDistanza: sogliaEff,
        fontiTotali,
        timestamp: oraIso(),
        confronti: (bridgeResult && bridgeResult.confronti) || {},
      },
    };
  }

  function descrizioneAzione(tipo, prompt, nSuccessi, hitRate) {
    const map = {
      ricerca_github: 'Ricerca su GitHub (repo/issues/PR) legata al prompt: ' + prompt.slice(0, 120),
      report: 'Redige un report / documento markdown con sintesi del lavoro da eseguire.',
      verifica: 'Esegue verifiche/test sui file prodotti e sulla coerenza con le richieste.',
      implementazione: 'Implementa il codice o le modifiche richieste nel backend/frontend.',
      frontend_ui: 'Interviene sul frontend (index.html / UI): palette, shortcut, accessibilita.',
    };
    return map[tipo] || 'Azione implicita da valutare.';
  }

  return {
    espandiIntento,
    probabilitaSuccesso,
    tipiEvocati,
    fontiPerTipo,
    confidenzaTipo,
    k,
    maxEspansioni,
    sogliaDistanza,
  };
}

// Modulo predefinito: produzione (bridge reale verso query_vault_v2.py, sola lettura).
const moduloPredefinito = creaModuloIntent();
module.exports = moduloPredefinito;
module.exports.creaModuloIntent = creaModuloIntent;
module.exports.runBridgeDefault = runBridgeDefault;
module.exports.AZIONI = AZIONI;
module.exports.PY_BRIDGE = PY_BRIDGE;
module.exports.QUERY_VAULT = QUERY_VAULT;
