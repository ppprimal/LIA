import { describe, it, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { metricsHandler, inc, getCounters, computeCalibration, counters } from '../backend/observability.js';

// Mock req/res for testing
function createMockReqRes() {
    const req = {};
    const res = {
        jsonData: null,
        statusCode: 200,
        json(data) { this.jsonData = data; return this; },
        status(code) { this.statusCode = code; return this; }
    };
    return { req, res };
}

function resetCounters() {
    for (const key of Object.keys(counters)) {
        counters[key] = 0;
    }
}

describe('Observability Module', () => {
    beforeEach(() => {
        resetCounters();
    });

    it('metricsHandler returns JSON with counters, decisions lines, uptime', () => {
        inc('stage0_run');
        inc('stage0_run');
        inc('langgraph_run');
        inc('harness_run');

        const { req, res } = createMockReqRes();
        metricsHandler(req, res);

        assert.strictEqual(res.statusCode, 200);
        assert.ok(res.jsonData);
        assert.ok(res.jsonData.counters);
        assert.strictEqual(res.jsonData.counters.stage0_run, 2);
        assert.strictEqual(res.jsonData.counters.langgraph_run, 1);
        assert.strictEqual(res.jsonData.counters.harness_run, 1);
        assert.strictEqual(res.jsonData.counters.langgraph_approval, 0);
        assert.ok(typeof res.jsonData.uptime_seconds === 'number');
        assert.ok(res.jsonData.uptime_seconds >= 0);
        assert.ok(typeof res.jsonData.decisions_jsonl_lines === 'number');
        assert.ok(typeof res.jsonData.memory_mb === 'number');
    });

    it('inc increments only known counters', () => {
        inc('stage0_run');
        inc('unknown_counter');
        inc('langgraph_approval');
        
        const c = getCounters();
        assert.strictEqual(c.stage0_run, 1);
        assert.strictEqual(c.langgraph_approval, 1);
        assert.strictEqual(c.langgraph_run, 0);
        assert.strictEqual(c.harness_run, 0);
    });

    it('getCounters returns copy, not reference', () => {
        inc('stage0_run');
        const c1 = getCounters();
        c1.stage0_run = 999;
        const c2 = getCounters();
        assert.strictEqual(c2.stage0_run, 1);
    });
});

describe('computeCalibration (pure function for regression)', () => {
    it('computes Brier score correctly for perfect predictions', () => {
        const predictions = [1.0, 0.0, 1.0, 0.0];
        const outcomes = [1, 0, 1, 0];
        const result = computeCalibration(predictions, outcomes);
        assert.strictEqual(result.brierScore, 0.0);
        assert.strictEqual(result.n, 4);
    });

    it('computes Brier score correctly for known fixture', () => {
        // Fixture: predictions [0.8, 0.3, 0.6, 0.9, 0.1] vs outcomes [1, 0, 1, 1, 0]
        // Brier = ((0.8-1)^2 + (0.3-0)^2 + (0.6-1)^2 + (0.9-1)^2 + (0.1-0)^2) / 5
        // = (0.04 + 0.09 + 0.16 + 0.01 + 0.01) / 5 = 0.31 / 5 = 0.062
        const predictions = [0.8, 0.3, 0.6, 0.9, 0.1];
        const outcomes = [1, 0, 1, 1, 0];
        const result = computeCalibration(predictions, outcomes);
        assert.ok(Math.abs(result.brierScore - 0.062) < 0.001);
        assert.strictEqual(result.n, 5);
    });

    it('excludes null probabilities from calibration', () => {
        const predictions = [0.8, null, 0.6, 0.9];
        const outcomes = [1, 0, 1, 1];
        const result = computeCalibration(predictions, outcomes);
        // Only 3 valid pairs: (0.8,1), (0.6,1), (0.9,1)
        // Brier = (0.04 + 0.16 + 0.01) / 3 = 0.21 / 3 = 0.07
        assert.strictEqual(result.n, 3);
        assert.ok(Math.abs(result.brierScore - 0.07) < 0.001);
    });

    it('excludes null outcomes (parziale) from calibration', () => {
        const predictions = [0.8, 0.3, 0.6, 0.9];
        const outcomes = [1, null, 1, 0]; // null = parziale excluded
        const result = computeCalibration(predictions, outcomes);
        // Only 3 valid pairs
        assert.strictEqual(result.n, 3);
        // Brier = ((0.8-1)^2 + (0.6-1)^2 + (0.9-0)^2) / 3 = (0.04 + 0.16 + 0.81) / 3 = 1.01/3 ≈ 0.3367
        assert.ok(Math.abs(result.brierScore - 0.3367) < 0.001);
    });

    it('excludes both null probability and null outcome', () => {
        const predictions = [0.8, null, 0.6, null];
        const outcomes = [1, 0, null, 1];
        const result = computeCalibration(predictions, outcomes);
        // Only 1 valid pair: (0.8, 1)
        assert.strictEqual(result.n, 1);
        assert.ok(Math.abs(result.brierScore - 0.04) < 0.001);
    });

    it('returns null brierScore when no valid pairs', () => {
        const predictions = [null, null];
        const outcomes = [null, 1];
        const result = computeCalibration(predictions, outcomes);
        assert.strictEqual(result.n, 0);
        assert.strictEqual(result.brierScore, null);
    });

    it('handles empty arrays', () => {
        const result = computeCalibration([], []);
        assert.strictEqual(result.n, 0);
        assert.strictEqual(result.brierScore, null);
    });

    it('handles mismatched array lengths (uses min length)', () => {
        const predictions = [0.8, 0.3, 0.6];
        const outcomes = [1, 0];
        const result = computeCalibration(predictions, outcomes);
        assert.strictEqual(result.n, 2);
        // Brier = ((0.8-1)^2 + (0.3-0)^2) / 2 = (0.04 + 0.09) / 2 = 0.065
        assert.ok(Math.abs(result.brierScore - 0.065) < 0.001);
    });
});