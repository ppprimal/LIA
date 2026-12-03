'use strict';

// Componenti LangChain usati DENTRO i nodi e nel prompt worker: LangChain non
// orchestra nulla (quello e LangGraph), fornisce mattoni tipizzati — qui un
// PromptTemplate con variabili validate — per dare ai modelli Nemotron
// direttive corte, ripetibili e senza testo libero inventato dal modello.

const { PromptTemplate } = require('@langchain/core/prompts');
const { validaTaskPacket } = require('./task_packet');

const DIRECTIVE_TEMPLATE = PromptTemplate.fromTemplate(`DIRETTIVE OPERATIVE (LangChain PromptTemplate, variabili validate):
- Task: {task}
- Artefatti attesi: {artefatti}
- MCP da usare in Code Mode: {mcp}
- Fonti gia recuperate (Chroma semantico + Graphify + indice deterministico): {fonti}
- Regola GitHub: quasi-obbligatorio per codice/ricerca; dichiara uso o motivo concreto del non uso.
- Chiusura: proponi soltanto; decide il nodo finale deterministico sugli artefatti, poi giudica l amministrazione.`);

async function buildDirectivePrompt(packet) {
  const p = validaTaskPacket(packet);
  return DIRECTIVE_TEMPLATE.format({
    task: p.task,
    artefatti: p.criteri.outputs.length ? p.criteri.outputs.map(o => o.path).join(', ') : 'nessuno dichiarato; porta evidenza verificabile',
    mcp: p.mcp.scelti.length ? p.mcp.scelti.join(', ') : 'nessuno selezionato',
    fonti: p.fonti.length ? p.fonti.map(f => '[' + f.tipo + '] ' + f.testo.slice(0, 200)).join(' | ') : 'nessuna fonte precaricata'
  });
}

// Fusione ibrida deterministica: semantico (embedding) + deterministico
// (parole chiave / FTS) sono COMPLEMENTARI. La semantica trova parafrasi ma
// manca nomi esatti, path e codici; la ricerca per parole chiave e esatta ma
// cieca ai sinonimi. Fusione con Reciprocal Rank Fusion: stessa formula,
// stesso esito a parita di input — nessun modello coinvolto.
function mergeFontiIbride(fontiSemantiche = [], fontiDeterministiche = [], { k = 60, limite = 10 } = {}) {
  const punteggi = new Map();
  const aggiungi = (lista, tipo) => {
    (lista || []).forEach((f, i) => {
      const chiave = String((f && (f.riferimento || f.testo || f.contenuto)) || '').slice(0, 300);
      if (!chiave) return;
      const prev = punteggi.get(chiave) || { fonte: null, punteggio: 0, tipi: new Set() };
      prev.punteggio += 1 / (k + i + 1);
      prev.tipi.add(tipo);
      if (!prev.fonte) {
        prev.fonte = { tipo, testo: String(f.testo != null ? f.testo : f.contenuto || ''), riferimento: f.riferimento || null };
      }
      punteggi.set(chiave, prev);
    });
  };
  aggiungi(fontiSemantiche, 'chroma');
  aggiungi(fontiDeterministiche, 'deterministico');
  return [...punteggi.values()]
    .sort((a, b) => b.punteggio - a.punteggio)
    .slice(0, limite)
    .map(v => ({ tipo: v.fonte.tipo, testo: v.fonte.testo, riferimento: v.fonte.riferimento, punteggio: Number(v.punteggio.toFixed(6)), canali: [...v.tipi] }));
}

// Punteggio deterministico per parole chiave su un testo: conta i termini
// distinti del task presenti (nome esatto, path, identificatori), senza embedding.
function punteggioParoleChiave(task, testo) {
  const termini = [...new Set(String(task || '').toLowerCase().match(/[a-zàèéìòù0-9_./-]{3,}/gi) || [])];
  const t = String(testo || '').toLowerCase();
  if (!termini.length || !t) return 0;
  const colpiti = termini.filter(w => t.includes(w)).length;
  return Number((colpiti / termini.length).toFixed(4));
}

module.exports = { buildDirectivePrompt, mergeFontiIbride, punteggioParoleChiave };
