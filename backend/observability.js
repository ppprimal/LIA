/**
 * Observability Module for LIA Backend
 * In-memory counters + /api/metrics endpoint
 */

const os = require('os');

const counters = {
    stage0_run: 0,
    langgraph_run: 0,
    langgraph_approval: 0,
    harness_run: 0
};

const startTime = Date.now();

function inc(name) {
    if (counters.hasOwnProperty(name)) {
        counters[name]++;
    }
}

function getCounters() {
    return { ...counters };
}

function getDecisionsLineCount() {
    const decisionsPath = '/Volumes/OMEGA_rw/LIA_LOGS/decisions.jsonl';
    try {
        if (!require('fs').existsSync(decisionsPath)) return 0;
        const content = require('fs').readFileSync(decisionsPath, 'utf8');
        return content.trim() ? content.trim().split('\n').length : 0;
    } catch {
        return 0;
    }
}

function getUptimeSeconds() {
    return Math.floor((Date.now() - startTime) / 1000);
}

function metricsHandler(req, res) {
    res.json({
        counters: getCounters(),
        decisions_jsonl_lines: getDecisionsLineCount(),
        uptime_seconds: getUptimeSeconds(),
        memory_mb: Math.round(process.memoryUsage().heapUsed / 1024 / 1024),
        pid: process.pid,
        platform: os.platform(),
        node_version: process.version
    });
}

function mountMetrics(app) {
    app.get('/api/metrics', metricsHandler);
}

function computeCalibration(predictions, outcomes) {
    const len = Math.min(predictions.length, outcomes.length);
    let sum = 0;
    let count = 0;
    for (let i = 0; i < len; i++) {
        const p = predictions[i];
        const o = outcomes[i];
        if (p !== null && o !== null && Number.isFinite(p)) {
            sum += (p - o) ** 2;
            count++;
        }
    }
    return {
        brierScore: count > 0 ? sum / count : null,
        n: count
    };
}

module.exports = {
    inc,
    getCounters,
    getDecisionsLineCount,
    getUptimeSeconds,
    metricsHandler,
    mountMetrics,
    counters,
    computeCalibration
};