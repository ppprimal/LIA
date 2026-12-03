const { StateGraph, Annotation, END, START } = require('@langchain/langgraph');
const {
  BaseCheckpointSaver,
  JsonPlusSerializer,
  emptyCheckpoint,
  copyCheckpoint,
  getCheckpointId,
  WRITES_IDX_MAP,
  writesSortKey,
  compareWritesSortKeys
} = require('@langchain/langgraph-checkpoint');
const fs = require('fs');
const path = require('path');
const sqlite3 = require('sqlite3');
const { evaluateMcpForTask } = require('./mcp_select');
const { decidiAmministratore } = require('../amministratore/amministratore');
const { withTrace, appendTraceEvent } = require('./trace');
const { isActionTask, buildAcceptanceCriteria } = require('../task_verification');

const DEFAULT_DECISIONS_LOG_PATH = '/Volumes/OMEGA_rw/LIA_LOGS/decisions.jsonl';
const DEFAULT_CHECKPOINT_DB = process.env.LIA_CHECKPOINT_DB || path.join(__dirname, '../../database_checkpoints', 'lia_checkpoints.sqlite');

function appendDecisionLog(entry, logPath = DEFAULT_DECISIONS_LOG_PATH) {
    try {
        const dir = path.dirname(logPath);
        if (!fs.existsSync(dir)) {
            fs.mkdirSync(dir, { recursive: true });
        }
        fs.appendFileSync(logPath, JSON.stringify(entry) + '\n', 'utf8');
    } catch (e) {
        console.error('[decision_graph] write decisions log failed:', String((e && e.message) || e).slice(0, 200));
    }
}

// Checkpointer persistente su SQLite (singolo file nella cartella dati LIA).
// Sostituisce MemorySaver: approvazioni e thread sopravvivono alla ricreazione del grafo.
// Implementa il contratto di BaseCheckpointSaver (getTuple/put/putWrites/getNextVersion/list).
class SqliteCheckpointer extends BaseCheckpointSaver {
    constructor({ dbPath, serde } = {}) {
        super(serde || new JsonPlusSerializer());
        this.dbPath = dbPath || DEFAULT_CHECKPOINT_DB;
        this.db = null;
        this._ready = this._open();
        this._queue = Promise.resolve();
    }

    async _open() {
        const dir = path.dirname(this.dbPath);
        if (!fs.existsSync(dir)) {
            fs.mkdirSync(dir, { recursive: true });
        }
        this.db = new sqlite3.Database(this.dbPath);
        await this._execDb(`PRAGMA journal_mode = WAL`);
        await this._execDb(`CREATE TABLE IF NOT EXISTS checkpoints (
            thread_id TEXT NOT NULL,
            checkpoint_ns TEXT NOT NULL DEFAULT '',
            checkpoint_id TEXT NOT NULL,
            checkpoint TEXT NOT NULL,
            metadata TEXT NOT NULL,
            parent_checkpoint_id TEXT,
            PRIMARY KEY (thread_id, checkpoint_ns, checkpoint_id)
        )`);
        await this._execDb(`CREATE TABLE IF NOT EXISTS checkpoint_writes (
            thread_id TEXT NOT NULL,
            checkpoint_ns TEXT NOT NULL DEFAULT '',
            checkpoint_id TEXT NOT NULL,
            task_id TEXT NOT NULL,
            channel TEXT NOT NULL,
            value TEXT NOT NULL,
            task_path TEXT NOT NULL DEFAULT '',
            idx INTEGER NOT NULL DEFAULT 0,
            PRIMARY KEY (thread_id, checkpoint_ns, checkpoint_id, task_id, idx)
        )`);
    }

    _execDb(sql, params = []) {
        return new Promise((resolve, reject) => {
            this.db.run(sql, params, function (err) {
                if (err) reject(err);
                else resolve({ lastID: this.lastID, changes: this.changes });
            });
        });
    }

    _getDb(sql, params = []) {
        return new Promise((resolve, reject) => {
            this.db.get(sql, params, (err, row) => {
                if (err) reject(err);
                else resolve(row);
            });
        });
    }

    _allDb(sql, params = []) {
        return new Promise((resolve, reject) => {
            this.db.all(sql, params, (err, rows) => {
                if (err) reject(err);
                else resolve(rows || []);
            });
        });
    }

    // Serializza le operazioni su una singola connessione SQLite.
    async _exec(fn) {
        await this._ready;
        const prev = this._queue;
        const p = prev.then(fn);
        this._queue = p.catch(() => {});
        return p;
    }

    async _pendingWrites(threadId, checkpointNs, checkpointId) {
        const rows = await this._exec(() => this._allDb(
            `SELECT task_id, channel, value, task_path, idx FROM checkpoint_writes
             WHERE thread_id=? AND checkpoint_ns=? AND checkpoint_id=?
             ORDER BY task_path, task_id, idx`,
            [threadId, checkpointNs, checkpointId]
        ));
        const out = [];
        for (const r of rows) {
            out.push([r.task_id, r.channel, await this.serde.loadsTyped("json", r.value)]);
        }
        return out;
    }

    async _buildTuple(config, threadId, checkpointNs, checkpointStr, metadataStr, parentCheckpointId, checkpointId) {
        const checkpoint = await this.serde.loadsTyped("json", checkpointStr);
        const metadata = await this.serde.loadsTyped("json", metadataStr);
        const pendingWrites = await this._pendingWrites(threadId, checkpointNs, checkpointId);
        const tuple = { config, checkpoint, metadata, pendingWrites };
        if (parentCheckpointId) {
            tuple.parentConfig = { configurable: { thread_id: threadId, checkpoint_ns: checkpointNs, checkpoint_id: parentCheckpointId } };
        }
        return tuple;
    }

    async getTuple(config) {
        const threadId = config.configurable?.thread_id;
        const checkpointNs = config.configurable?.checkpoint_ns ?? "";
        const checkpointId = getCheckpointId(config);

        if (threadId !== void 0 && typeof threadId !== "string") {
            throw new Error(`Invalid configurable value for key "thread_id": expected a string identifier.`);
        }
        if (typeof checkpointNs !== "string") throw new Error("Invalid checkpoint_ns");
        if (checkpointId && typeof checkpointId !== "string") throw new Error("Invalid checkpoint_id");

        if (checkpointId) {
            const row = await this._exec(() => this._getDb(
                `SELECT checkpoint, metadata, parent_checkpoint_id FROM checkpoints
                 WHERE thread_id=? AND checkpoint_ns=? AND checkpoint_id=?`,
                [threadId, checkpointNs, checkpointId]
            ));
            if (!row) return void 0;
            return this._buildTuple(config, threadId, checkpointNs, row.checkpoint, row.metadata, row.parent_checkpoint_id, checkpointId);
        }

        const row = await this._exec(() => this._getDb(
            `SELECT checkpoint_id, checkpoint, metadata, parent_checkpoint_id FROM checkpoints
             WHERE thread_id=? AND checkpoint_ns=?
             ORDER BY checkpoint_id DESC LIMIT 1`,
            [threadId, checkpointNs]
        ));
        if (!row) return void 0;
        const cfg = { configurable: { thread_id: threadId, checkpoint_ns: checkpointNs, checkpoint_id: row.checkpoint_id } };
        return this._buildTuple(cfg, threadId, checkpointNs, row.checkpoint, row.metadata, row.parent_checkpoint_id, row.checkpoint_id);
    }

    async put(config, checkpoint, metadata) {
        const preparedCheckpoint = copyCheckpoint(checkpoint);
        const threadId = config.configurable?.thread_id;
        if (threadId === void 0) {
            throw new Error("Failed to put checkpoint. The passed RunnableConfig is missing a required \"thread_id\" field in its \"configurable\" property.");
        }
        if (typeof threadId !== "string") throw new Error("Invalid thread_id");
        const checkpointNs = config.configurable?.checkpoint_ns ?? "";
        const checkpointId = preparedCheckpoint.id;
        const parentCheckpointId = config.configurable?.checkpoint_id;
        const [, serializedCheckpoint] = await this.serde.dumpsTyped(preparedCheckpoint);
        const [, serializedMetadata] = await this.serde.dumpsTyped(metadata);
        await this._exec(() => this._execDb(
            `INSERT OR REPLACE INTO checkpoints (thread_id, checkpoint_ns, checkpoint_id, checkpoint, metadata, parent_checkpoint_id)
             VALUES (?,?,?,?,?,?)`,
            [threadId, checkpointNs, checkpointId, serializedCheckpoint, serializedMetadata, parentCheckpointId]
        ));
        return { configurable: { thread_id: threadId, checkpoint_ns: checkpointNs, checkpoint_id: checkpointId } };
    }

    async putWrites(config, writes, taskId, taskPath) {
        const threadId = config.configurable?.thread_id;
        if (threadId === void 0) {
            throw new Error("Failed to put writes. The passed RunnableConfig is missing a required \"thread_id\" field.");
        }
        const checkpointNs = config.configurable?.checkpoint_ns ?? "";
        const checkpointId = config.configurable?.checkpoint_id;
        if (checkpointId === void 0) {
            throw new Error('Failed to put writes. The passed RunnableConfig is missing a required "checkpoint_id" field.');
        }
        if (typeof taskId !== "string") throw new Error("Invalid task_id");
        let writeIdx = 0;
        for (const [channel, value] of writes) {
            const mapIdx = WRITES_IDX_MAP[channel];
            const idx = mapIdx === void 0 ? writeIdx : mapIdx;
            writeIdx += 1;
            const [, serialized] = await this.serde.dumpsTyped(value);
            const exists = await this._exec(() => this._getDb(
                `SELECT 1 FROM checkpoint_writes WHERE thread_id=? AND checkpoint_ns=? AND checkpoint_id=? AND task_id=? AND idx=?`,
                [threadId, checkpointNs, checkpointId, taskId, idx]
            ));
            if (exists && idx >= 0) continue;
            await this._exec(() => this._execDb(
                `INSERT OR REPLACE INTO checkpoint_writes (thread_id, checkpoint_ns, checkpoint_id, task_id, channel, value, task_path, idx)
                 VALUES (?,?,?,?,?,?,?,?)`,
                [threadId, checkpointNs, checkpointId, taskId, channel, serialized, taskPath ?? "", idx]
            ));
        }
    }

    async *list(config, options) {
        const { before, limit, filter } = options ?? {};
        const threadId = config.configurable?.thread_id;
        const checkpointNs = config.configurable?.checkpoint_ns;
        const checkpointId = config.configurable?.checkpoint_id;
        let sql = `SELECT checkpoint_id, checkpoint, metadata, parent_checkpoint_id FROM checkpoints WHERE thread_id=?`;
        const params = [threadId];
        if (checkpointNs !== void 0) { sql += ` AND checkpoint_ns=?`; params.push(checkpointNs); }
        if (checkpointId) { sql += ` AND checkpoint_id=?`; params.push(checkpointId); }
        if (before && before.configurable?.checkpoint_id) { sql += ` AND checkpoint_id < ?`; params.push(before.configurable.checkpoint_id); }
        sql += ` ORDER BY checkpoint_id DESC`;
        const rows = await this._exec(() => this._allDb(sql, params));
        let remaining = limit;
        for (const row of rows) {
            if (remaining !== void 0) {
                if (remaining <= 0) break;
                remaining -= 1;
            }
            let metadata;
            try { metadata = await this.serde.loadsTyped("json", row.metadata); } catch { metadata = {}; }
            if (filter && !Object.entries(filter).every(([k, v]) => metadata[k] === v)) continue;
            const cfg = { configurable: { thread_id: threadId, checkpoint_ns: checkpointNs ?? "", checkpoint_id: row.checkpoint_id } };
            yield await this._buildTuple(cfg, threadId, checkpointNs ?? "", row.checkpoint, row.metadata, row.parent_checkpoint_id, row.checkpoint_id);
        }
    }

    async close() {
        await this._ready;
        return new Promise((resolve, reject) => {
            this.db.close((err) => (err ? reject(err) : resolve()));
        });
    }
}

const DecisionState = Annotation.Root({
    prompt: Annotation({ default: () => '', reducer: (_, v) => v }),
    decision: Annotation({ default: () => null, reducer: (_, v) => v }),
    path: Annotation({ default: () => null, reducer: (_, v) => v }),
    requiresApproval: Annotation({ default: () => null, reducer: (_, v) => v }),
    motivi: Annotation({ default: () => null, reducer: (_, v) => v }),
    status: Annotation({ default: () => null, reducer: (_, v) => v }),
    execution: Annotation({ default: () => null, reducer: (_, v) => v }),
    approved: Annotation({ default: () => null, reducer: (_, v) => v }),
    threadId: Annotation({ default: () => null, reducer: (_, v) => v }),
    mcp_scelti: Annotation({ default: () => null, reducer: (_, v) => v }),
    mcp_valutazioni: Annotation({ default: () => null, reducer: (_, v) => v }),
    mcp_valutati: Annotation({ default: () => null, reducer: (_, v) => v }),
    mcp_amministrazione: Annotation({ default: () => null, reducer: (_, v) => v }),
    mcp_worker: Annotation({ default: () => null, reducer: (_, v) => v }),
    complessita: Annotation({ default: () => null, reducer: (_, v) => v }),
    motivi_classificazione: Annotation({ default: () => null, reducer: (_, v) => v }),
    taskId: Annotation({ default: () => null, reducer: (_, v) => v }),
    amministratore: Annotation({ default: () => null, reducer: (_, v) => v })
});

// Simple inline default judge to avoid circular dependency with mcp_select
function defaultJudgeInline({ task, server, tools }) {
    const taskLower = String(task || '').toLowerCase();
    const taskWords = new Set(taskLower.match(/[a-zàèéìòù][a-zàèéìòù'_-]{2,}/gi) || []);
    const toolNames = (tools || []).map(t => String(t.name || '').toLowerCase());
    const toolDescs = (tools || []).map(t => String(t.description || '').toLowerCase());

    let score = 0;
    for (const tool of toolNames) {
        for (const word of taskWords) {
            if (tool.includes(word)) {
                score += 0.1;
                break;
            }
        }
    }
    for (const desc of toolDescs) {
        for (const word of taskWords) {
            if (desc.includes(word)) {
                score += 0.05;
                break;
            }
        }
    }
    score = Math.min(1, score);
    const utile = score >= 0.35;
    return { utile, punteggio: Number(score.toFixed(3)), motivo: utile ? 'match' : 'no match' };
}


const PAROLE_COMPLESSE = /codice|implement|bug|fix|refactor|ricerca|github|web|internet|frontend|backend|database|chroma|graphify|mcp|install|deploy|test|script|file|cartella|app|sito|telefono/i;
const SOGLIA_TOOL_UTILI = 1;

// La complessita EMERGE dall'utilita effettiva dei tool MCP per il task:
// >=1 tool utile sopra soglia => catena piena (Council/mcp), 0 tool utili,
// es. saluti => ramo semplificato. Non e' un giudizio a priori del modello.
// Quando evaluateMcpForTask non e' iniettato resta il fallback deterministico
// (euristica PAROLE_COMPLESSE) per compatibilita con chiamate sincrone esistenti.
function classificaComplessita(prompt, { evaluateMcpForTask } = {}) {
    const testo = String(prompt || '');
    const motivi = [];
    if (evaluateMcpForTask) {
        return (async () => {
            try {
                const result = await evaluateMcpForTask(testo);
                const valutazioni = Array.isArray(result.valutazioni) ? result.valutazioni : [];
                const utili = valutazioni.filter(v => v.utile === true);
                if (utili.length >= SOGLIA_TOOL_UTILI) {
                    motivi.push(utili.length + ' tool utili sopra soglia (complessita emergente dai tool)');
                    return { complessita: 'completa', motivi_classificazione: motivi };
                }
                motivi.push('nessun tool utile sopra soglia (0 tool utili)');
                return { complessita: 'semplificato', motivi_classificazione: motivi };
            } catch (e) {
                motivi.push('valutazione tool non disponibile: ' + String((e && e.message) || e).slice(0, 120));
                return { complessita: 'semplificato', motivi_classificazione: motivi };
            }
        })();
    }
    // Fallback deterministico (solo senza evaluateMcpForTask): giudizio a priori
    // su parole chiave. Usato da chiamate dirette legacy; il grafo in produzione
    // inietta evaluateMcpForTask.
    if (buildAcceptanceCriteria(testo).outputs.length) motivi.push('artefatti richiesti');
    if (isActionTask(testo)) motivi.push('task di azione');
    if (PAROLE_COMPLESSE.test(testo)) motivi.push('parole di codice/ricerca');
    if (testo.trim().length > 140) motivi.push('prompt lungo');
    const complessita = motivi.length ? 'completa' : 'banale';
    return { complessita, motivi_classificazione: motivi.length ? motivi : ['nessun segnale di azione/codice/ricerca'] };
}

async function classificaNode(state, { evaluateMcpForTask } = {}) {
    return classificaComplessita(state.prompt, { evaluateMcpForTask });
}

async function stage0Node(state, { routeStage0 }) {
    const result = await routeStage0(state.prompt);
    return {
        decision: result,
        path: result.path,
        requiresApproval: result.requiresApproval,
        motivi: result.motivi
    };
}

async function mcpEvaluationNode(state, { evaluateMcp }) {
    // Ruolo amministrazione: selezione per ragionamento/ricerca.
    const judge = evaluateMcp || defaultJudgeInline;
    const result = await evaluateMcpForTask(state.prompt, { judge, ruolo: 'amministrazione' });
    const top10 = result.valutazioni.slice(0, 10);
    return {
        mcp_amministrazione: { scelti: result.scelti, valutazioni: top10, scopo: 'ragionamento_ricerca' },
        mcp_scelti: result.scelti,
        mcp_valutazioni: top10,
        mcp_valutati: result.valutati
    };
}

async function mcpWorkerNode(state, { evaluateMcp }) {
    // Ruolo worker: selezione per esecuzione (ambito diverso, non un duplicato).
    const judge = evaluateMcp || defaultJudgeInline;
    const result = await evaluateMcpForTask(state.prompt, { judge, ruolo: 'worker' });
    return {
        mcp_worker: { scelti: result.scelti, valutazioni: result.valutazioni.slice(0, 10), scopo: 'esecuzione' },
        mcp_scelti: result.scelti
    };
}

async function amministratoreNode(state, { amministratore: amministratoreFn = decidiAmministratore }) {
    const { prompt, mcp_scelti, mcp_valutazioni } = state;
    
    const stage0 = {
        path: state.path,
        requiresApproval: state.requiresApproval,
        motivi: state.motivi
    };
    
    try {
        const decisione = await amministratoreFn({ task: prompt, stage0, mcpAmministrazione: state.mcp_amministrazione });
        
        const logEntry = {
            timestamp: new Date().toISOString(),
            threadId: state.threadId,
            prompt: prompt.slice(0, 500),
            decision: decisione,
            node: 'amministratore'
        };
        
        try {
            const dir = path.dirname(DEFAULT_DECISIONS_LOG_PATH);
            if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
            fs.appendFileSync(DEFAULT_DECISIONS_LOG_PATH, JSON.stringify(logEntry) + '\n', 'utf8');
        } catch {}
        
        return { amministratore: decisione };
    } catch (e) {
        const fallbackDecision = {
            harness: 'opencode',
            modello_zen: null,
            fallback_totale: false,
            skills: [],
            repos: [],
            personalita: `Task: ${prompt}\nErrore amministratore: ${String(e).slice(0, 200)}`,
            motivo: `Errore amministratore: ${String(e).slice(0, 100)} - fallback deterministico`,
            personalita_file: null
        };
        
        return { amministratore: fallbackDecision };
    }
}

async function routeNode(state) {
    const { decision, motivi, mcp_scelti, complessita, amministratore } = state;
    let status = 'ready';
    if (complessita === 'semplificato' || complessita === 'banale') status = 'ready_semplificato';
    else if (!amministratore || amministratore.fallback_totale) status = 'degraded';
    return { status, execution: 'POST /api/task', decision, motivi, mcp_scelti };
}

function createDecisionGraph({ routeStage0, evaluateMcp = null, evaluateMcpForTask = null, amministratore = null, decisionsLogPath = DEFAULT_DECISIONS_LOG_PATH, checkpointer = null }) {
    const workflow = new StateGraph(DecisionState);

    workflow.addNode('stage0', withTrace('stage0', (state) => stage0Node(state, { routeStage0 })));
    workflow.addNode('classifica', withTrace('classifica', (state) => classificaNode(state, { evaluateMcpForTask })));
    workflow.addNode('mcp_evaluation', withTrace('mcp_evaluation', (state) => mcpEvaluationNode(state, { evaluateMcp })));
    workflow.addNode('mcp_selezione_worker', withTrace('mcp_selezione_worker', (state) => mcpWorkerNode(state, { evaluateMcp })));
    workflow.addNode('admin', withTrace('admin', (state) => amministratoreNode(state, { amministratore: amministratore || decidiAmministratore })));
    workflow.addNode('route', withTrace('route', routeNode));

    workflow.addEdge(START, 'stage0');
    workflow.addEdge('stage0', 'classifica');
    workflow.addConditionalEdges('classifica',
        (state) => {
            const semplificato = state.complessita === 'semplificato' || state.complessita === 'banale';
            const ramo = semplificato ? 'route' : 'mcp_evaluation';
            appendTraceEvent({ threadId: state.threadId, nodo: 'classifica', fase: 'arco', esito: ramo });
            return ramo;
        },
        { route: 'route', mcp_evaluation: 'mcp_evaluation' });
    workflow.addEdge('mcp_evaluation', 'mcp_selezione_worker');
    workflow.addEdge('mcp_selezione_worker', 'admin');
    workflow.addEdge('admin', 'route');
    workflow.addEdge('route', END);

    const cp = checkpointer || new SqliteCheckpointer();
    return workflow.compile({ checkpointer: cp });
}

module.exports = {
    classificaComplessita,
    createDecisionGraph,
    appendDecisionLog,
    SqliteCheckpointer,
    DECISIONS_LOG_PATH: DEFAULT_DECISIONS_LOG_PATH,
    DEFAULT_DECISIONS_LOG_PATH,
    DEFAULT_CHECKPOINT_DB
};
