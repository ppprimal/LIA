'use strict';

// ---------------------------------------------------------------------------
// backend/ricerca_massiva.js
//
// SCHEMA (NON attivato in produzione, NON cablato nel flusso principale) per
// la ricerca GitHub massiva di task molto complesse.
//
// Flusso di riferimento:
//   1. Avvocato del diavolo elenca le criticita della task.
//   2. Il Council valida quali criticita sono sensate.
//   3. UN worker alla volta per criticita (mai in parallelo) esegue ricerca
//      GitHub massiva via Code Mode (batch ~30 richieste; su rate limit
//      sleep 60s e riprova) usando MCP GitHub OBBLIGATORIO via
//      POST /api/mcp/code-mode (non tool nativo; il cancello controlla gli accessi).
//   4. Per task con >3-4 tool utili: piu giri GitHub sequenziali (fino a
//      120-200 repo complessivi), un modello per volta.
//   5. Filtro qualita dei repo trovati.
//
// Questo modulo espone SOLO lo schema e i builder di prompt. Non esegue
// chiamate di rete, non contatta GitHub, non si collega al flusso principale
// e non modifica il comportamento di server.js.
// ---------------------------------------------------------------------------

const DEFAULT_BATCH_SIZE = 30;              // richieste per batch Code Mode
const DEFAULT_RATE_LIMIT_SLEEP_MS = 60 * 1000; // sleep su 429 / rate limit
const MAX_REPOS_TOTAL = 200;                // tetto complessivo repo per task
const MAX_TOOLS_PARALLEL_THRESHOLD = 4;     // oltre -> piu giri GitHub sequenziali
const QUERY_MAX_CHARS = 256;                // limite GitHub search query
const MAX_QUERY_OPERATORI = 5;              // max AND/OR/NOT per query

// Stati del flusso schema.
const FASE_AVVOCATO = 'avvocato_del_diavolo';
const FASE_COUNCIL = 'council_validazione';
const FASE_WORKER = 'worker_ricerca_sequenziale';
const FASE_FILTRO = 'filtro_qualita_repo';

// ---------------------------------------------------------------------------
// Schema di ricerca massiva
// ---------------------------------------------------------------------------

/**
 * Restituisce lo schema completo di ricerca massiva GitHub per task complesse.
 * @returns {Object} oggetto schema con fasi, parametri e regole
 */
function schemaRicercaMassiva() {
  return {
    versione: '1.0.0',
    attivo: false, // NON attivato in produzione
    descrizione:
      'Ricerca GitHub massiva per task molto complesse: avvocato del diavolo -> ' +
      'Council valida criticita -> UN worker alla volta per criticita (mai parallelo) ' +
      'ricerca GitHub via Code Mode (batch ~30; rate limit sleep 60s e riprova) ' +
      'tramite MCP GitHub obbligatorio POST /api/mcp/code-mode; ' +
      'fino a 120-200 repo complessivi sequenziali per task con >3-4 tool utili.',
    parametri: {
      batchSize: DEFAULT_BATCH_SIZE,
      rateLimitSleepMs: DEFAULT_RATE_LIMIT_SLEEP_MS,
      maxReposTotali: MAX_REPOS_TOTAL,
      maxQueryChars: QUERY_MAX_CHARS,
      maxQueryOperatori: MAX_QUERY_OPERATORI,
      sogliaQualitaMinima: 3, // punteggio 0-5
    },
    regole: [
      'Mai eseguire piu worker in parallelo: un worker alla volta per criticita.',
      'Un modello per volta nei giri GitHub sequenziali.',
      'Su rate limit (HTTP 429) dormire 60s e riprovare la stessa richiesta.',
      'MCP GitHub obbligatorio via POST /api/mcp/code-mode; cancello controlla gli accessi.',
      'Non forzare ricerca GitHub/tool inutili per task che non le richiedono.',
      'Query di ricerca pulite con qualifiers GitHub; evitare query inquinate.',
    ],
    fasi: [
      FASE_AVVOCATO,
      FASE_COUNCIL,
      FASE_WORKER,
      FASE_FILTRO,
    ],
  };
}

// ---------------------------------------------------------------------------
// Prompt builder: avvocato del diavolo
// ---------------------------------------------------------------------------

/**
 * Costruisce il prompt per l'avvocato del diavolo che elenca le criticita
 * di una task complessa, convalidate poi dal Council.
 * @param {string} task - descrizione della task
 * @returns {string} prompt pronto per il modello
 */
function promptAvvocatoDelDiavolo(task) {
  const t = String(task || '').slice(0, 1500);
  return (
    'Sei l AVVOCATO DEL DIAVOLO per la task seguente. Il tuo compito e elencare TUTTE le criticita ' +
    'che rendono rischiosa o inattuabile questa task di ricerca GitHub massiva. ' +
    'Criticita vere, nascoste e scomode valgono; falle inventate senza prova non valgono. ' +
    'Il Council giudichera poi quali criticita sono sensate.\n\n' +
    'TASK: ' + t + '\n\n' +
    'Rispondi SOLO con JSON: {"criticita":[{"titolo":"...","prova":"quale artefatto/errore lo prova","gravita":"alta|media|bassa"}]}. ' +
    'Massimo 5 criticita, ordinate per gravita decrescente. Niente altro testo fuori dal JSON.'
  );
}

// ---------------------------------------------------------------------------
// Prompt builder: worker di ricerca sequenziale
// ---------------------------------------------------------------------------

/**
 * Costruisce il prompt per un worker che esegue ricerca GitHub su UNA
 * criticita alla volta, mai in parallelo, via Code Mode + MCP GitHub.
 * @param {string} criticita - criticita da affrontare
 * @param {number} indice - indice del worker (1-based)
 * @param {number} totale - numero totale di criticita/worker
 * @param {Object} [opzioni] - { batchSize, rateLimitSleepMs, maxReposTotali }
 * @returns {string} prompt pronto per il modello
 */
function promptWorkerRicerca(criticita, indice, totale, opzioni = {}) {
  const c = String(criticita || '').slice(0, 800);
  const i = Number.isFinite(indice) ? indice : 1;
  const t = Number.isFinite(totale) ? totale : 1;
  const batchSize = Number(opzioni.batchSize || DEFAULT_BATCH_SIZE);
  const sleepMs = Number(opzioni.rateLimitSleepMs || DEFAULT_RATE_LIMIT_SLEEP_MS);
  const maxRepos = Number(opzioni.maxReposTotali || MAX_REPOS_TOTAL);
  return (
    'Sei un worker di ricerca GitHub. Affronti UNA criticita alla volta, MAI in parallelo.\n' +
    'Criticita assegnata (' + i + '/' + t + '): ' + c + '\n\n' +
    'Esegui ricerca GitHub massiva via Code Mode (batch circa ' + batchSize + ' richieste). ' +
    'Usa MCP GitHub obbligatorio via POST /api/mcp/code-mode (il cancello controlla gli accessi). ' +
    'Su rate limit (HTTP 429) dormi ' + (sleepMs / 1000) + 's e riprova la stessa richiesta. ' +
    'Tetto complessivo: ' + maxRepos + ' repo per task. Un modello per volta, esecuzione sequenziale. ' +
    'Costruisci query GitHub pulite con qualifiers (language:, stars:>, topic:, in:readme); evita query inquinate. ' +
    'Rispondi SOLO con JSON: {"repo":[{nome, url, stelle, fork, ultimo_commit, licenza, descrizione, punteggio_qualita}], ' +
    '"query_usate":["..."], "note":"..."}. Niente altro testo fuori dal JSON.'
  );
}

// ---------------------------------------------------------------------------
// Prompt builder: chiamata Code Mode / MCP GitHub
// ---------------------------------------------------------------------------

/**
 * Costruisce il prompt/payload che il worker invia a Code Mode per una
 * singola chiamata MCP GitHub (search repositories o search code).
 * @param {string} query - query di ricerca GitHub
 * @param {string} endpoint - 'repositories' | 'code'
 * @param {Object} [opzioni] - { perPage, sort, order }
 * @returns {Object} payload pronto per POST /api/mcp/code-mode
 */
function costruttorePromptCodeMode(query, endpoint = 'repositories', opzioni = {}) {
  const q = String(query || '').trim();
  if (!q) throw new Error('query di ricerca richiesta per Code Mode');
  if (q.length > QUERY_MAX_CHARS) {
    throw new Error('query troppo lunga (' + q.length + ' char, max ' + QUERY_MAX_CHARS + ')');
  }
  const operatori = (q.match(/\b(AND|OR|NOT)\b/gi) || []).length;
  if (operatori > MAX_QUERY_OPERATORI) {
    throw new Error('troppi operatori logici nella query (' + operatori + ', max ' + MAX_QUERY_OPERATORI + ')');
  }
  return {
    endpoint: endpoint,
    method: 'POST',
    path: '/api/mcp/code-mode',
    corpo: {
      tool: 'github_search_' + endpoint,
      query: q,
      perPage: Math.min(Math.max(Number(opzioni.perPage) || 30, 1), 100),
      sort: opzioni.sort || 'best match',
      order: opzioni.order || 'desc',
    },
    rateLimitSleepMs: DEFAULT_RATE_LIMIT_SLEEP_MS,
    maxReposTotali: MAX_REPOS_TOTAL,
  };
}

// ---------------------------------------------------------------------------
// Filtro qualita repository
// ---------------------------------------------------------------------------

/**
 * Restituisce un punteggio di qualita (0-5) per un repository trovato su GitHub.
 * Criteri: stelle, fork, manutenzione recente, issue gestite, licenza, README, CI, non archiviato/fork/mirror.
 * @param {Object} repo - oggetto repo con campi nome, stelle, fork, ultimo_commit, open_issues, licenza, readme, ci, archiviato, fork_repo, mirror
 * @returns {number} punteggio 0-5
 */
function punteggioQualitaRepo(repo) {
  const r = repo || {};
  let punteggio = 0;
  const stelle = Number(r.stelle || 0);
  const fork = Number(r.fork || 0);
  const mesiDaUltimoCommit = Number(r.mesi_da_ultimo_commit || 999);
  const openIssues = Number(r.open_issues || 0);
  const licenza = String(r.licenza || '').toLowerCase();
  const hasReadme = Boolean(r.readme);
  const hasCi = Boolean(r.ci);
  const archiviato = Boolean(r.archiviato);
  const forkRepo = Boolean(r.fork_repo);
  const mirror = Boolean(r.mirror);

  if (stelle >= 50) punteggio += 1;
  else if (stelle >= 10) punteggio += 0.5;
  if (fork >= 10) punteggio += 1;
  else if (fork >= 3) punteggio += 0.5;
  if (mesiDaUltimoCommit <= 6) punteggio += 1;
  else if (mesiDaUltimoCommit <= 12) punteggio += 0.5;
  if (openIssues < 50 || (openIssues > 0 && openIssues < stelle * 5)) punteggio += 1;
  if (/^(mit|apache-2\.0|isc|bsd|unlicense)$/.test(licenza)) punteggio += 1;
  if (hasReadme) punteggio += 0.5;
  if (hasCi) punteggio += 0.5;
  if (archiviato || forkRepo || mirror) punteggio -= 1;

  return Math.max(0, Math.min(5, punteggio));
}

/**
 * Filtra una lista di repo tenendo solo quelli sopra la soglia di qualita.
 * @param {Array} repoLista - array di oggetti repo
 * @param {number} [sogliaMinima] - soglia minima (default 3 su 5)
 * @returns {Array} repo filtrati e ordinati per punteggio decrescente
 */
function filtraRepoQualita(repoLista, sogliaMinima) {
  const lista = Array.isArray(repoLista) ? repoLista : [];
  const soglia = Number.isFinite(sogliaMinima) ? sogliaMinima : 3;
  return lista
    .map((r) => ({ ...r, punteggio_qualita: punteggioQualitaRepo(r) }))
    .filter((r) => r.punteggio_qualita >= soglia)
    .sort((a, b) => b.punteggio_qualita - a.punteggio_qualita);
}

/**
 * Verifica se una task richiede ricerca GitHub massiva (piu di 3-4 tool utili)
 * oppure se puo essere risolta senza ricerca GitHub.
 * @param {Object} task - oggetto task con campo toolUtili (array o numero)
 * @returns {boolean} true se ricerca GitHub massiva e' giustificata
 */
function ricercaGitHubGiustificata(task) {
  const t = task || {};
  const nTool = Array.isArray(t.toolUtili) ? t.toolUtili.length : Number(t.toolUtili || 0);
  return nTool > MAX_TOOLS_PARALLEL_THRESHOLD || Boolean(t.forzaRicercaGitHub);
}

module.exports = {
  schemaRicercaMassiva,
  promptAvvocatoDelDiavolo,
  promptWorkerRicerca,
  costruttorePromptCodeMode,
  punteggioQualitaRepo,
  filtraRepoQualita,
  ricercaGitHubGiustificata,
  FASE_AVVOCATO,
  FASE_COUNCIL,
  FASE_WORKER,
  FASE_FILTRO,
  DEFAULT_BATCH_SIZE,
  DEFAULT_RATE_LIMIT_SLEEP_MS,
  MAX_REPOS_TOTAL,
  MAX_TOOLS_PARALLEL_THRESHOLD,
  QUERY_MAX_CHARS,
  MAX_QUERY_OPERATORI,
};
