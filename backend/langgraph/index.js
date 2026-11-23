const express = require('express');
const { createDecisionGraph } = require('./decision_graph');
const { Command } = require('@langchain/langgraph');
const { routeStage0 } = require('../stage0/router');
const { evaluateMcpForTask, defaultJudge } = require('./mcp_select');

const router = express.Router();
const decisionGraph = createDecisionGraph({ routeStage0, evaluateMcp: defaultJudge });

function validatePrompt(prompt) {
    if (!prompt || typeof prompt !== 'string' || !prompt.trim()) {
        return { error: 'prompt richiesto, stringa non vuota, max 4000 char' };
    }
    if (prompt.length > 4000) {
        return { error: 'prompt troppo lungo (max 4000 char)' };
    }
    return null;
}

function generateThreadId() {
    return 'thread_' + Date.now() + '_' + Math.random().toString(36).slice(2, 10);
}

router.post('/run', async (req, res) => {
    const { prompt, threadId } = req.body || {};
    const validation = validatePrompt(prompt);
    if (validation) {
        return res.status(400).json(validation);
    }

    const tid = threadId || generateThreadId();
    const config = { configurable: { thread_id: tid } };

    try {
        const result = await decisionGraph.invoke({ prompt: prompt.trim(), threadId: tid }, config);

        if (result.__interrupt__ && result.__interrupt__.length > 0) {
            const interruptData = result.__interrupt__[0].value;
            return res.json({
                status: 'awaiting_approval',
                threadId: tid,
                decision: interruptData.decision,
                motivi: interruptData.motivi,
                prompt: interruptData.prompt,
                mcp_scelti: interruptData.mcp_scelti,
                amministratore: interruptData.amministratore
            });
        }

        return res.json({
            status: result.status,
            threadId: tid,
            decision: result.decision,
            motivi: result.motivi,
            approved: result.approved,
            execution: result.execution,
            mcp_scelti: result.mcp_scelti,
            amministratore: result.amministratore
        });
    } catch (err) {
        console.error('[langgraph] /run error:', String((err && err.message) || err).slice(0, 200));
        return res.status(500).json({ error: 'errore interno', status: 'error' });
    }
});

router.post('/resume', async (req, res) => {
    const { threadId, approved } = req.body || {};
    if (!threadId || typeof threadId !== 'string') {
        return res.status(400).json({ error: 'threadId richiesto' });
    }
    if (typeof approved !== 'boolean') {
        return res.status(400).json({ error: 'approved deve essere boolean' });
    }

    const config = { configurable: { thread_id: threadId } };

    try {
        const result = await decisionGraph.invoke(new Command({ resume: approved }), config);

        if (result.__interrupt__ && result.__interrupt__.length > 0) {
            const interruptData = result.__interrupt__[0].value;
            return res.json({
                status: 'awaiting_approval',
                threadId,
                decision: interruptData.decision,
                motivi: interruptData.motivi,
                prompt: interruptData.prompt,
                mcp_scelti: interruptData.mcp_scelti,
                amministratore: interruptData.amministratore
            });
        }

        return res.json({
            status: result.status,
            threadId,
            decision: result.decision,
            motivi: result.motivi,
            approved: result.approved,
            execution: result.execution,
            mcp_scelti: result.mcp_scelti,
            amministratore: result.amministratore
        });
    } catch (err) {
        console.error('[langgraph] /resume error:', String((err && err.message) || err).slice(0, 200));
        return res.status(500).json({ error: 'errore interno', status: 'error' });
    }
});

router.post('/mcp-evaluate', async (req, res) => {
    const { prompt } = req.body || {};
    const validation = validatePrompt(prompt);
    if (validation) {
        return res.status(400).json(validation);
    }

    try {
        const result = await evaluateMcpForTask(prompt.trim(), { judge: defaultJudge });
        return res.json({
            valutati: result.valutati,
            scelti: result.scelti,
            valutazioni: result.valutazioni
        });
    } catch (err) {
        console.error('[langgraph] /mcp-evaluate error:', String((err && err.message) || err).slice(0, 200));
        return res.status(500).json({ error: 'errore interno' });
    }
});

module.exports = router;
