'use strict';

// Avvocato del diavolo: dopo una respinta del cancello deterministico, un
// Nemotron cinico elenca TUTTE le falle che trova (anche esagerate: ben venga).
// Il Council giudica quali criticita sono sensate; ogni criticita convalidata
// vale punti-stipendio virtuali, registrati nel ledger. I rientri del worker
// attaccano UNA criticita alla volta, non l'intera task di nuovo.

const fs = require('fs');
const path = require('path');

const LEDGER = path.join(__dirname, '..', 'database_vault', 'avvocato_ledger.jsonl');
const PUNTI_PER_GRAVITA = { alta: 20, media: 10, bassa: 5 };

const admin = require('./amministratore/amministratore');
// Voce di confutazione: modello diverso da quello accusatore (Nemotron 120B).
// Default Ultra 550B se disponibile, altrimenti Nemotron 120B.
const NEMOTRON_ULTRA_MODEL = 'nvidia/nemotron-3-ultra-550b-a55b';
function defaultConfutatoreCall(prompt) {
  return admin.callNVIDIAAgent(prompt, NEMOTRON_ULTRA_MODEL);
}

function promptAvvocato(task, motiviRespinta, sommarioWorker) {
  return 'Sei l AVVOCATO DEL DIAVOLO. Il tuo avversario e il worker che ha eseguito questa task e ha fallito la verifica.\n'
    + 'Il tuo stipendio dipende da quante falle trovi: 20 punti per criticita grave sensata, 10 media, 5 bassa, accreditate solo se la prova cita un artefatto o un errore verificabile. Falle inventate senza prova non valgono nulla, ma falle vere, nascoste, scomode valgono doppio in reputazione: cercale tutte, senza pieta.\n\n'
    + 'TASK: ' + String(task || '').slice(0, 1500) + '\n'
    + 'MOTIVI DELLA RESPINTA (cancello deterministico): ' + String(motiviRespinta || 'nessuno').slice(0, 1000) + '\n'
    + 'DICHIARAZIONE DEL WORKER (parola dell avversario, da smontare): ' + String(sommarioWorker || 'assente').slice(0, 1500) + '\n\n'
    + 'Rispondi SOLO con JSON: {"criticita":[{"titolo":"...","prova":"quale artefatto, errore o assenza lo prova","gravita":"alta|media|bassa"}]}. Massimo 5 criticita, ordinate per gravita.';
}

function parseCriticita(testo) {
  if (!testo) return [];
  const m = String(testo).match(/\{[\s\S]*\}/);
  if (!m) return [];
  try {
    const d = JSON.parse(m[0]);
    const lista = Array.isArray(d.criticita) ? d.criticita : [];
    return lista.slice(0, 5).map((c) => ({
      titolo: String((c && c.titolo) || 'criticita senza titolo').slice(0, 200),
      prova: String((c && c.prova) || 'nessuna prova citata').slice(0, 300),
      gravita: ['alta', 'media', 'bassa'].includes(c && c.gravita) ? c.gravita : 'media'
    }));
  } catch { return []; }
}

// Prompt della seconda voce (confutatore): esamina ogni critica e decide se
// confermarla o smontarla citando evidenza concreta. Modello diverso dall'accusatore.
function promptConfutatore(criticita, task) {
  return 'Sei il CONFUTATORE, voce indipendente e diversa dall Avvocato del Diavolo che ha appena mosso delle critiche.\n'
    + 'Il tuo compito e esaminare OGNI critica e decidere se va CONFERMATA o SMONTATA, citando evidenza concreta.\n'
    + 'Una critica e CONFERMATA solo se cita una prova verificabile (artefatto reale, errore, file mancante/presente, codice esistente) E non e smontabile da un evidenza contraria.\n'
    + 'Una critica e SMONTATA se la prova e generica, inventata, non verificabile, o esiste un evidenza che la smentisce (file gia esistente, errore non riproducibile, critica esagerata).\n\n'
    + 'TASK: ' + String(task || '').slice(0, 1200) + '\n\n'
    + 'CRITICA DA CONFUTARE:\n'
    + '- Titolo: ' + String((criticita && criticita.titolo) || '').slice(0, 200) + '\n'
    + '- Prova citata: ' + String((criticita && criticita.prova) || '').slice(0, 300) + '\n'
    + '- Gravita: ' + String((criticita && criticita.gravita) || 'media') + '\n\n'
    + 'Rispondi SOLO con JSON: {"esito":"confermata"|"smontata","motivazione":"breve motivazione con l evidenza citata","evidenza":"quale fatto o artefatto supporta il giudizio"}. Niente altro testo fuori dal JSON.';
}

function parseConfutazione(testo) {
  if (!testo) return { esito: 'smontata', motivazione: 'nessuna risposta dal confutatore', evidenza: '' };
  const m = String(testo).match(/\{[\s\S]*\}/);
  if (!m) return { esito: 'smontata', motivazione: 'risposta non parsabile', evidenza: '' };
  try {
    const d = JSON.parse(m[0]);
    return {
      esito: ['confermata', 'smontata'].includes(d.esito) ? d.esito : 'smontata',
      motivazione: String(d.motivazione || '').slice(0, 300),
      evidenza: String(d.evidenza || '').slice(0, 300)
    };
  } catch { return { esito: 'smontata', motivazione: 'json non valido', evidenza: '' }; }
}

// Seconda voce: confuta ogni critica con un modello diverso dall accusatore.
// Una critica e sensata solo se: prova verificabile E non smontata dalla confutazione.
async function confutaCriticita(criticita, { task, callFn } = {}) {
  const call = callFn || defaultConfutatoreCall;
  const risultati = [];
  for (const c of (criticita || [])) {
    let confutazione = { esito: 'smontata', motivazione: 'confutazione saltata', evidenza: '' };
    try {
      const testo = await call(promptConfutatore(c, task));
      confutazione = parseConfutazione(testo);
    } catch (e) {
      confutazione = { esito: 'smontata', motivazione: 'errore confutazione: ' + String((e && e.message) || e).slice(0, 120), evidenza: '' };
    }
    risultati.push({ ...c, confutazione });
  }
  return risultati;
}

// Il Council (o in sua assenza una euristica sulle prove) convalida le falle:
// sensata = prova non vuota e non generica E non smontata dalla confutazione.
const SEGNALI_CONCRETI = /assente|mancante|non esiste|vuoto|404|http \d{3}|errore|exception|undefined|null|fallit|timeout|respint/i;
function provaVerificabile(prova) {
  const testo = String(prova || '');
  if (testo.length < 12 || /nessuna prova/i.test(testo)) return false;
  const pathMatch = testo.match(/[\w.\/-]+\.[a-z]{2,5}\b/i);
  if (pathMatch) {
    try { if (fs.existsSync(pathMatch[0])) return true; } catch {}
  }
  return SEGNALI_CONCRETI.test(testo);
}
function giudicaCriticita(criticita, giudizioCouncil) {
  const giudizi = Array.isArray(giudizioCouncil) ? giudizioCouncil : null;
  const viste = new Set();
  return (criticita || []).filter((c) => {
    const chiave = (c.titolo + '|' + c.prova).toLowerCase();
    if (viste.has(chiave)) return false; // dedup: stessa falla due volte non paga
    viste.add(chiave);
    return true;
  }).map((c, i) => {
    const haConfutazione = c.confutazione && typeof c.confutazione.esito === 'string';
    // Senza confutazione (backward compat) non si considera smontata.
    const nonSmontata = !haConfutazione ? true : c.confutazione.esito !== 'smontata';
    const sensata = giudizi ? Boolean(giudizi[i]) : (provaVerificabile(c.prova) && nonSmontata);
    return { ...c, sensata };
  });
}

function registraStipendio(giudicate, taskId, ledgerPath = LEDGER) {
  const valide = (giudicate || []).filter((c) => c.sensata);
  const punti = valide.reduce((tot, c) => tot + (PUNTI_PER_GRAVITA[c.gravita] || 10), 0);
  const riga = {
    ts: new Date().toISOString(),
    taskId: taskId || null,
    criticita_proposte: (giudicate || []).length,
    criticita_sensate: valide.length,
    punti,
    criticita: (giudicate || []).map((c) => ({
      titolo: c.titolo,
      gravita: c.gravita,
      sensata: c.sensata,
      confutazione: c.confutazione ? c.confutazione.esito : null
    }))
  };
  try { fs.appendFileSync(ledgerPath, JSON.stringify(riga) + '\n'); } catch {}
  return { ...riga, stipendio_totale: leggiStipendio(ledgerPath) };
}

function leggiStipendio(ledgerPath = LEDGER) {
  try {
    return fs.readFileSync(ledgerPath, 'utf8').split('\n').filter(Boolean)
      .reduce((tot, l) => { try { return tot + (JSON.parse(l).punti || 0); } catch { return tot; } }, 0);
  } catch { return 0; }
}

async function criticaConAvvocato({ task, motiviRespinta, sommarioWorker, callFn, confutaFn, giudizioCouncil, taskId, ledgerPath } = {}) {
  const call = callFn || require('./amministratore/amministratore').callNVIDIAAgent;
  const testo = await call(promptAvvocato(task, motiviRespinta, sommarioWorker));
  const criticita = parseCriticita(testo);
  // Secondo passaggio: confutazione con voce diversa (modello Ultra di default).
  const confutate = await confutaCriticita(criticita, { task, callFn: confutaFn });
  const giudicate = giudicaCriticita(confutate, giudizioCouncil);
  const stipendio = registraStipendio(giudicate, taskId, ledgerPath);
  const sensate = giudicate.filter((c) => c.sensata);
  return { criticita: giudicate, sensate, punti: stipendio.punti, stipendio_totale: stipendio.stipendio_totale, avvocato_ha_parlato: Boolean(testo) };
}

module.exports = { criticaConAvvocato, promptAvvocato, parseCriticita, giudicaCriticita, registraStipendio, leggiStipendio, provaVerificabile, PUNTI_PER_GRAVITA, confutaCriticita, promptConfutatore, parseConfutazione, defaultConfutatoreCall, NEMOTRON_ULTRA_MODEL };
