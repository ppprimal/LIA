const { StateGraph, Annotation, interrupt, Command, MemorySaver, END, START } = require('@langchain/langgraph');
const fs = require('fs');
const path = require('path');
const { evaluateMcpForTask } = require('./mcp_select');
const { decidiAmministratore } = require('../amministratore/amministratore');

const DEFAULT_DECISIONS_LOG_PATH = '/Volumes/OMEGA_rw/LIA_LOGS/decisions.jsonl';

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
    const judge = evaluateMcp || defaultJudgeInline;
    const result = await evaluateMcpForTask(state.prompt, { judge });
    const top10 = result.valutazioni.slice(0, 10);
    return {
        mcp_scelti: result.scelti,
        mcp_valutazioni: top10,
        mcp_valutati: result.valutati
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
        const decisione = await amministratoreFn({ task: prompt, stage0 });
        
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
    const { path, requiresApproval, decision, motivi, mcp_scelti } = state;
    if (path === 'fast' && !requiresApproval) {
        return { status: 'ready_fast', execution: 'POST /api/task', decision, motivi, mcp_scelti };
    }
    return { status: 'awaiting_approval', decision, motivi, mcp_scelti };
}

async function approvalNode(state) {
    const approval = interrupt({
        prompt: state.prompt,
        decision: state.decision,
        motivi: state.motivi,
        threadId: state.threadId,
        mcp_scelti: state.mcp_scelti,
        amministratore: state.amministratore
    });
    return { approved: approval };
}

async function afterApprovalNode(state, { decisionsLogPath = DEFAULT_DECISIONS_LOG_PATH }) {
    const { approved, decision, motivi, mcp_scelti } = state;
    const timestamp = new Date().toISOString();
    const logEntry = {
        timestamp,
        threadId: state.threadId,
        prompt: state.prompt,
        decision,
        approved,
        motivi,
        status: approved ? 'ready_deep' : 'rejected'
    };
    appendDecisionLog(logEntry, decisionsLogPath);

    if (approved) {
        return { status: 'ready_deep', execution: 'POST /api/task', decision, motivi, approved: true, mcp_scelti };
    }
    return { status: 'rejected', decision, motivi, approved: false, mcp_scelti };
}

function createDecisionGraph({ routeStage0, evaluateMcp = null, amministratore = null, decisionsLogPath = DEFAULT_DECISIONS_LOG_PATH }) {
    const workflow = new StateGraph(DecisionState);

    workflow.addNode('stage0', (state) => stage0Node(state, { routeStage0 }));
    workflow.addNode('mcp_evaluation', (state) => mcpEvaluationNode(state, { evaluateMcp }));
    workflow.addNode('admin', (state) => amministratoreNode(state, { amministratore: amministratore || decidiAmministratore }));
    workflow.addNode('route', routeNode);
    workflow.addNode('approval', approvalNode);
    workflow.addNode('after_approval', (state) => afterApprovalNode(state, { decisionsLogPath }));

    workflow.addEdge(START, 'stage0');
    workflow.addEdge('stage0', 'mcp_evaluation');
    workflow.addEdge('mcp_evaluation', 'admin');
    workflow.addEdge('admin', 'route');
    workflow.addConditionalEdges('route', (state) => {
        return state.status === 'awaiting_approval' ? 'approval' : END;
    });
    workflow.addEdge('approval', 'after_approval');
    workflow.addEdge('after_approval', END);

    const checkpointer = new MemorySaver();
    return workflow.compile({ checkpointer });
}

module.exports = {
    createDecisionGraph,
    appendDecisionLog,
    DECISIONS_LOG_PATH: DEFAULT_DECISIONS_LOG_PATH,
    DEFAULT_DECISIONS_LOG_PATH
};
