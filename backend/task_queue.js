'use strict';

// Coda globale delle task LIA con priorita.
// Regole: al massimo `max` task attive insieme (default 2, le API NVIDIA
// esplodono oltre). Tra le task in attesa: priorita piu alta prima;
// a parita di priorita, ordine cronologico di arrivo (FIFO stabile).

const PRIORITA = { bassa: 0, normale: 1, alta: 2 };

function normalizzaPriorita(p) {
  if (typeof p === 'number' && isFinite(p)) return Math.max(0, Math.min(2, Math.round(p)));
  if (typeof p === 'string' && p.toLowerCase() in PRIORITA) return PRIORITA[p.toLowerCase()];
  return PRIORITA.normale;
}

function createTaskQueue(max = 2) {
  let attive = 0;
  const attesa = []; // { grant, priorita, arrivo, taskId }

  function acquire(taskId, priorita = PRIORITA.normale) {
    return new Promise((resolve) => {
      const grant = () => {
        attive++;
        let rilasciato = false;
        resolve(() => {
          if (rilasciato) return;
          rilasciato = true;
          attive--;
          prossima();
        });
      };
      if (attive < max && attesa.length === 0) { grant(); return; }
      // Inserimento ordinato: priorita decrescente, FIFO a parita (arrivo crescente)
      const voce = { grant, priorita: normalizzaPriorita(priorita), arrivo: Date.now(), taskId };
      let i = attesa.length;
      while (i > 0 && attesa[i - 1].priorita < voce.priorita) i--;
      attesa.splice(i, 0, voce);
    });
  }

  function prossima() {
    if (attive >= max) return;
    const next = attesa.shift(); // testa = priorita max, piu vecchia a parita
    if (next) next.grant();
  }

  function status() {
    return {
      maxConcurrent: max,
      active: attive,
      waiting: attesa.length,
      attesa: attesa.map(w => ({ taskId: w.taskId, priorita: w.priorita, arrivo: w.arrivo }))
    };
  }

  return { acquire, status };
}

module.exports = { createTaskQueue, normalizzaPriorita, PRIORITA };
