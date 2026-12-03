'use strict';

// Pacchetto task tipizzato: un solo formato, validato in modo deterministico
// PRIMA che qualsiasi modello lo veda. Riunisce criteri di accettazione,
// server MCP scelti da LangGraph e fonti Chroma/Graphify normalizzate.
// Il grafo NON viene riscritto per task: i criteri sono dati nello stato,
// la topologia (nodi/archi) resta fissa e compilata una sola volta.

const { buildAcceptanceCriteria, verifyRequestedOutputs } = require('./task_verification');
const { CAPABILITIES } = require('./langgraph/mcp_select');

const TIPI_FONTE = new Set(['chroma', 'graphify', 'archivio', 'mcp', 'altro']);

// Parole chiave codice/ricerca tratte dalla mappa CAPABILITIES del server github.
// Un task che le contiene attiva l'inserimento obbligatorio di github nel pacchetto.
const PAROLE_CODICE_RICERCA = Array.isArray(CAPABILITIES.github) ? CAPABILITIES.github : [];

function taskContieneCodiceRicerca(task) {
  const t = String(task || '').toLowerCase();
  return PAROLE_CODICE_RICERCA.some(c => t.includes(c));
}

function normalizzaFonte(f, i) {
  if (!f || typeof f !== 'object') throw new Error('fonti[' + i + ']: oggetto richiesto');
  const tipo = String(f.tipo || 'altro').toLowerCase();
  if (!TIPI_FONTE.has(tipo)) throw new Error('fonti[' + i + ']: tipo non valido: ' + tipo);
  const testo = String(f.testo != null ? f.testo : (f.contenuto != null ? f.contenuto : '')).slice(0, 2000);
  if (!testo) throw new Error('fonti[' + i + ']: testo mancante');
  const punteggio = (typeof f.punteggio === 'number' && isFinite(f.punteggio)) ? f.punteggio : null;
  return { tipo, testo, punteggio, riferimento: f.riferimento ? String(f.riferimento).slice(0, 300) : null };
}

function buildTaskPacket({ task, criteri = null, mcpScelti = [], mcpValutazioni = [], fonti = [], mcpAmministrazione = null, mcpWorker = null, complessita = null } = {}) {
  if (typeof task !== 'string' || !task.trim()) throw new Error('task: stringa non vuota richiesta');
  const crit = criteri || buildAcceptanceCriteria(task);
  if (!crit || !Array.isArray(crit.outputs)) throw new Error('criteri.outputs: array richiesto');
  for (const [i, o] of crit.outputs.entries()) {
    if (!o || typeof o.path !== 'string' || !o.path) throw new Error('criteri.outputs[' + i + '].path mancante');
  }
  if (!Array.isArray(mcpScelti) || mcpScelti.some(s => typeof s !== 'string' || !s)) {
    throw new Error('mcpScelti: array di nomi server richiesto');
  }
  if (!Array.isArray(fonti)) throw new Error('fonti: array richiesto');
  const ramoWorker = mcpWorker || mcpScelti;
  if (!Array.isArray(ramoWorker) || ramoWorker.some(x => typeof x !== 'string' || !x)) {
    throw new Error('mcpWorker: array di nomi server richiesto');
  }
  const ramoAdmin = mcpAmministrazione || [];
  if (!Array.isArray(ramoAdmin) || ramoAdmin.some(x => typeof x !== 'string' || !x)) {
    throw new Error('mcpAmministrazione: array di nomi server richiesto');
  }
  let sceltiWorker = [...new Set(ramoWorker)];
  const mcpObbligatori = [];
  if (complessita === 'completa' && taskContieneCodiceRicerca(task)) {
    if (!sceltiWorker.includes('github')) sceltiWorker.push('github');
    mcpObbligatori.push('github');
  }
  return {
    versione: 2,
    task: task.trim(),
    criteri: {
      outputs: crit.outputs.map(o => ({ type: 'artefatto', path: o.path, atteso: o.atteso || 'esiste, non vuoto, contenuto plausibile' })),
      richiedeArtefatti: !!crit.richiedeArtefatti,
      azione: !!crit.azione
    },
    mcp: {
      // Selezione DOPPIA ma con ruoli delimitati, come da disegno approvato:
      // amministrazione sceglie per ragionamento/ricerca, worker per esecuzione.
      amministrazione: { scelti: [...new Set(ramoAdmin)], scopo: 'ragionamento_ricerca' },
      worker: { scelti: sceltiWorker, scopo: 'esecuzione' },
      obbligatori: mcpObbligatori,
      scelti: sceltiWorker, // alias retrocompatibile (ramo worker, include gli obbligatori)
      valutazioni: Array.isArray(mcpValutazioni) ? mcpValutazioni.slice(0, 10) : []
    },
    fonti: fonti.map(normalizzaFonte)
  };
}

function validaTaskPacket(packet) {
  // Rivalida un pacchetto gia costruito (es. arrivato dall'amministrazione):
  // nessuna fiducia nelle dichiarazioni, solo forma e tipi.
  const mcp = (packet && packet.mcp) || {};
  return buildTaskPacket({
    task: packet && packet.task,
    criteri: packet && packet.criteri,
    mcpScelti: mcp.scelti,
    mcpValutazioni: mcp.valutazioni,
    mcpAmministrazione: mcp.amministrazione && mcp.amministrazione.scelti,
    mcpWorker: mcp.worker && mcp.worker.scelti,
    fonti: (packet && packet.fonti) || []
  });
}

function formatTaskPacketForPrompt(packet) {
  const p = validaTaskPacket(packet);
  const righe = ['PACCHETTO TASK (formato unico, validato deterministicamente):'];
  righe.push('- Task: ' + p.task);
  if (p.criteri.outputs.length) {
    righe.push('- Artefatti attesi (cancello finale li verifica sui fatti): ' + p.criteri.outputs.map(o => o.path).join(', '));
  } else {
    righe.push('- Artefatti attesi: nessuno dichiarato; la chiusura richiede comunque evidenza verificabile.');
  }
  righe.push('- MCP worker (esecuzione, scelti da LangGraph): ' + (p.mcp.worker.scelti.length ? p.mcp.worker.scelti.join(', ') : 'nessuno') + '. Usa Code Mode per comporre le chiamate; dichiara uso o motivo del non uso (GitHub quasi-obbligatorio per codice/ricerca).');
  righe.push('- MCP amministrazione (ragionamento/ricerca, gia usati a monte): ' + (p.mcp.amministrazione.scelti.length ? p.mcp.amministrazione.scelti.join(', ') : 'nessuno') + '.');
  for (const f of p.fonti) {
    righe.push('- Fonte [' + f.tipo + (f.punteggio != null ? ', punteggio ' + f.punteggio : '') + ']' + (f.riferimento ? ' ' + f.riferimento : '') + ': ' + f.testo.slice(0, 400));
  }
  righe.push('- Chiusura: il worker propone, il nodo finale deterministico decide sugli artefatti, poi l amministrazione giudica la qualita.');
  return righe.join('\n');
}

// Decisione deterministica di fine catena. Non giudica la qualita semantica:
// restituisce gate_superato | respinta | nessun_criterio. Lo stato completed
// resta vietato al worker e al modello: lo assegna il sistema solo dopo
// gate_superato + giudizio amministrazione.
function verificaEsitoPacket(packet, fsLike, baseDir) {
  const p = validaTaskPacket(packet);
  if (!p.criteri.outputs.length) {
    return { stato: 'nessun_criterio', ok: false, missing: [], details: [], criteri: p.criteri };
  }
  const v = verifyRequestedOutputs(p.task, fsLike, baseDir);
  return { stato: v.ok ? 'gate_superato' : 'respinta', ok: v.ok, missing: v.missing, details: v.details, criteri: p.criteri };
}

module.exports = { buildTaskPacket, validaTaskPacket, formatTaskPacketForPrompt, verificaEsitoPacket };
