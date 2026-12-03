'use strict';
const { test } = require('node:test');
const assert = require('node:assert');
const rm = require('../backend/ricerca_massiva');

test('schemaRicercaMassiva: non attivo in produzione, contiene fasi e parametri', () => {
  const s = rm.schemaRicercaMassiva();
  assert.strictEqual(s.attivo, false);
  assert.ok(Array.isArray(s.fasi));
  assert.ok(s.fasi.includes(rm.FASE_AVVOCATO));
  assert.ok(s.fasi.includes(rm.FASE_COUNCIL));
  assert.ok(s.fasi.includes(rm.FASE_WORKER));
  assert.ok(s.fasi.includes(rm.FASE_FILTRO));
  assert.strictEqual(s.parametri.batchSize, 30);
  assert.strictEqual(s.parametri.rateLimitSleepMs, 60 * 1000);
  assert.strictEqual(s.parametri.maxReposTotali, 200);
  assert.ok(typeof s.descrizione === 'string' && s.descrizione.length > 0);
});

test('promptAvvocatoDelDiavolo: restituisce JSON-ready, contiene la task', () => {
  const p = rm.promptAvvocatoDelDiavolo('ricerca repository agenti orchestrazione');
  assert.ok(typeof p === 'string' && p.length > 0);
  assert.ok(p.includes('AVVOCATO DEL DIAVOLO'));
  assert.ok(p.includes('ricerca repository agenti orchestrazione'));
  assert.ok(p.includes('criticita'));
});

test('promptWorkerRicerca: sequenziale, mai parallelo, menziona Code Mode e rate limit', () => {
  const p = rm.promptWorkerRicerca('criticita repo scadenti', 1, 3, {
    batchSize: 30,
    rateLimitSleepMs: 60 * 1000,
    maxReposTotali: 200,
  });
  assert.ok(typeof p === 'string' && p.length > 0);
  assert.ok(p.includes('MAI in parallelo'));
  assert.ok(p.includes('Code Mode'));
  assert.ok(p.includes('/api/mcp/code-mode'));
  assert.ok(p.includes('60'));
  assert.ok(p.includes('criticita repo scadenti'));
});

test('costruttorePromptCodeMode: payload valido, rifiuta query vuota o troppo lunga', () => {
  const payload = rm.costruttorePromptCodeMode('agent orchestration language:js stars:>100', 'repositories');
  assert.strictEqual(payload.endpoint, 'repositories');
  assert.strictEqual(payload.method, 'POST');
  assert.strictEqual(payload.path, '/api/mcp/code-mode');
  assert.strictEqual(payload.corpo.query, 'agent orchestration language:js stars:>100');
  assert.ok(Number.isFinite(payload.corpo.perPage));
  assert.ok(payload.corpo.perPage <= 100);

  assert.throws(() => rm.costruttorePromptCodeMode(''), /query di ricerca richiesta/);
  assert.throws(() => rm.costruttorePromptCodeMode('x'.repeat(300)), /troppo lunga/);
});

test('costruttorePromptCodeMode: code search endpoint supportato', () => {
  const payload = rm.costruttorePromptCodeMode('TODO language:js repo:facebook/react', 'code');
  assert.strictEqual(payload.endpoint, 'code');
  assert.strictEqual(payload.corpo.tool, 'github_search_code');
});

test('punteggioQualitaRepo: repo di qualità punteggio alto, repo scadente punteggio basso', () => {
  const buono = {
    stelle: 120, fork: 30, mesi_da_ultimo_commit: 2, open_issues: 5,
    licenza: 'MIT', readme: true, ci: true, archiviato: false, fork_repo: false, mirror: false,
  };
  const scadente = {
    stelle: 2, fork: 0, mesi_da_ultimo_commit: 24, open_issues: 200,
    licenza: '', readme: false, ci: false, archiviato: true, fork_repo: false, mirror: false,
  };
  assert.ok(rm.punteggioQualitaRepo(buono) >= 4);
  assert.ok(rm.punteggioQualitaRepo(scadente) <= 2);
});

test('filtraRepoQualita: tiene sopra soglia, ordina per punteggio decrescente', () => {
  const lista = [
    { nome: 'a', stelle: 5, mesi_da_ultimo_commit: 12, licenza: 'MIT', readme: true, ci: false, archiviato: false, fork_repo: false, mirror: false },
    { nome: 'b', stelle: 200, mesi_da_ultimo_commit: 1, licenza: 'Apache-2.0', readme: true, ci: true, archiviato: false, fork_repo: false, mirror: false },
    { nome: 'c', stelle: 0, mesi_da_ultimo_commit: 36, licenza: '', readme: false, ci: false, archiviato: true, fork_repo: false, mirror: false },
  ];
  const filtrati = rm.filtraRepoQualita(lista, 3);
  assert.ok(filtrati.length >= 1);
  assert.ok(filtrati[0].nome === 'b');
  for (let i = 1; i < filtrati.length; i++) {
    assert.ok(filtrati[i - 1].punteggio_qualita >= filtrati[i].punteggio_qualita);
  }
  for (const r of filtrati) {
    assert.ok(r.punteggio_qualita >= 3);
  }
});

test('ricercaGitHubGiustificata: true oltre 3-4 tool utili, false sotto soglia', () => {
  assert.strictEqual(rm.ricercaGitHubGiustificata({ toolUtili: [1, 2, 3, 4, 5] }), true);
  assert.strictEqual(rm.ricercaGitHubGiustificata({ toolUtili: [1, 2, 3] }), false);
  assert.strictEqual(rm.ricercaGitHubGiustificata({ toolUtili: 0 }), false);
  assert.strictEqual(rm.ricercaGitHubGiustificata({ toolUtili: [], forzaRicercaGitHub: true }), true);
});
