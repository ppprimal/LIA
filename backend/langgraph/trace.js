'use strict';

// Tracce locali per nodo dei grafi LangGraph: un evento JSON per riga,
// solo filesystem locale, nessun invio esterno (alternativa in casa a
// LangSmith per le autopsie: nodo, fase, durata, esito, arco scelto).

const fs = require('fs');
const path = require('path');

const DEFAULT_TRACE_PATH = process.env.LIA_TRACE_PATH
  || path.join(__dirname, '..', '..', 'database_vault', 'langgraph_trace.jsonl');

function appendTraceEvent(evento, tracePath) {
  const p = tracePath || DEFAULT_TRACE_PATH;
  const riga = {
    ts: new Date().toISOString(),
    threadId: evento.threadId || null,
    taskId: evento.taskId || null,
    nodo: evento.nodo || 'sconosciuto',
    fase: evento.fase || 'fine',
    durata_ms: (typeof evento.durata_ms === 'number') ? evento.durata_ms : null,
    esito: evento.esito != null ? String(evento.esito).slice(0, 200) : null,
    tentativi: (typeof evento.tentativi === 'number') ? evento.tentativi : null
  };
  try {
    fs.mkdirSync(path.dirname(p), { recursive: true });
    fs.appendFileSync(p, JSON.stringify(riga) + '\n', 'utf8');
  } catch {}
  return riga;
}

function withTrace(nomeNodo, fn, tracePath) {
  return async (state) => {
    const inizio = Date.now();
    appendTraceEvent({ threadId: state && state.threadId, taskId: state && state.taskId, nodo: nomeNodo, fase: 'inizio' }, tracePath);
    try {
      const out = await fn(state);
      appendTraceEvent({ threadId: state && state.threadId, taskId: state && state.taskId, nodo: nomeNodo, fase: 'fine', durata_ms: Date.now() - inizio, esito: 'ok', tentativi: state && state.tentativi }, tracePath);
      return out;
    } catch (e) {
      appendTraceEvent({ threadId: state && state.threadId, taskId: state && state.taskId, nodo: nomeNodo, fase: 'errore', durata_ms: Date.now() - inizio, esito: String((e && e.message) || e) }, tracePath);
      throw e;
    }
  };
}

module.exports = { appendTraceEvent, withTrace, DEFAULT_TRACE_PATH };
