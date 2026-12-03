'use strict';

// Grafo di verifica di fine catena: TOPOLOGIA FISSA compilata una sola volta.
// Senza workerFn: START -> verifica_esito -> END (comportamento storico).
// Con workerFn: se la verifica respinge e i tentativi sono sotto il tetto,
// arco di rientro verifica_esito -> worker -> verifica_esito. I criteri
// cambiano per task solo come DATI nello stato (pacchetto), mai come nodi.

const { StateGraph, Annotation, START, END } = require('@langchain/langgraph');
const { verificaEsitoPacket } = require('../task_packet');
const { appendTraceEvent } = require('./trace');

const MAX_VERIFY_TENTATIVI = 2;

const VerificationState = Annotation.Root({
  packet: Annotation({ default: () => null, reducer: (_, v) => v }),
  baseDir: Annotation({ default: () => null, reducer: (_, v) => v }),
  verifica: Annotation({ default: () => null, reducer: (_, v) => v }),
  stato_task: Annotation({ default: () => null, reducer: (_, v) => v }),
  tentativi: Annotation({ default: () => 0, reducer: (_, v) => v }),
  threadId: Annotation({ default: () => null, reducer: (_, v) => v }),
  taskId: Annotation({ default: () => null, reducer: (_, v) => v })
});

async function verificaEsitoNode(state) {
  if (!state.packet) throw new Error('packet mancante nello stato di verifica');
  const inizio = Date.now();
  const verifica = verificaEsitoPacket(state.packet, null, state.baseDir || undefined);
  const stato_task = verifica.stato === 'gate_superato' ? 'gate_superato'
    : verifica.stato === 'respinta' ? 'respinta'
    : 'unverified';
  appendTraceEvent({ threadId: state.threadId, taskId: state.taskId, nodo: 'verifica_esito', fase: 'fine', durata_ms: Date.now() - inizio, esito: stato_task, tentativi: state.tentativi });
  return { verifica, stato_task };
}

function createVerificationGraph({ workerFn = null, maxTentativi = MAX_VERIFY_TENTATIVI } = {}) {
  const workflow = new StateGraph(VerificationState);
  workflow.addNode('verifica_esito', verificaEsitoNode);
  workflow.addEdge(START, 'verifica_esito');
  if (!workerFn) {
    workflow.addEdge('verifica_esito', END);
  } else {
    workflow.addNode('worker', async (state) => {
      await workerFn({ packet: state.packet, verifica: state.verifica, tentativi: state.tentativi });
      appendTraceEvent({ threadId: state.threadId, taskId: state.taskId, nodo: 'worker', fase: 'arco', esito: 'rientro dopo respinta', tentativi: state.tentativi + 1 });
      return { tentativi: state.tentativi + 1 };
    });
    workflow.addConditionalEdges('verifica_esito',
      (state) => (state.verifica && state.verifica.stato === 'respinta' && state.tentativi < maxTentativi) ? 'worker' : END,
      { worker: 'worker', [END]: END });
    workflow.addEdge('worker', 'verifica_esito');
  }
  return workflow.compile();
}

module.exports = { createVerificationGraph, verificaEsitoNode, MAX_VERIFY_TENTATIVI };
