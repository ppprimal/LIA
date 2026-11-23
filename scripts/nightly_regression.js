#!/usr/bin/env node
/**
 * Nightly Regression Script for LIA Stage 0 Router
 * 
 * Reads historical prompts, runs them through routeStage0, and computes calibration metrics.
 * Usage: node scripts/nightly_regression.js [--input file.jsonl] [--limit N] [--dry-run]
 */

import { fileURLToPath } from 'url';
import { dirname, join } from 'path';
import { readFileSync, writeFileSync, existsSync, mkdirSync } from 'fs';
import { spawnSync } from 'child_process';
import { routeStage0, computeEmpiricalProbability } from '../backend/stage0/router.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);
const ROOT = join(__dirname, '..');

function parseArgs() {
    const args = process.argv.slice(2);
    const result = { input: null, limit: 50, dryRun: false };
    for (let i = 0; i < args.length; i++) {
        if (args[i] === '--input' && i + 1 < args.length) result.input = args[++i];
        else if (args[i] === '--limit' && i + 1 < args.length) result.limit = parseInt(args[++i], 10);
        else if (args[i] === '--dry-run') result.dryRun = true;
    }
    return result;
}

function loadJsonl(filepath) {
    const content = readFileSync(filepath, 'utf8');
    const lines = content.trim().split('\n').filter(l => l.trim());
    return lines.map((line, idx) => {
        try {
            return JSON.parse(line);
        } catch (e) {
            console.warn(`[nightly] Skipping invalid JSONL line ${idx + 1}: ${e.message}`);
            return null;
        }
    }).filter(Boolean);
}

function extractSamplePrompts(limit) {
    const script = `
import chromadb
import json
import sys

client = chromadb.PersistentClient(path="/Users/apple/Desktop/LIA/database_sessions/chroma")
try:
    col = client.get_collection("lia_sessions")
except Exception as e:
    print(json.dumps({"error": str(e)}))
    sys.exit(0)

count = col.count()
if count == 0:
    print(json.dumps([]))
    sys.exit(0)

# Use get with limit instead of query to avoid embedding requirement
res = col.get(
    limit=min(${limit}, count),
    include=["metadatas", "documents"]
)

samples = []
metas = res.get("metadatas") or []
docs = res.get("documents") or []
for m, d in zip(metas, docs):
    task = m.get("task") or (d[:200] if d else "")
    esito = m.get("esito", "sconosciuto")
    if task:
        samples.append({"task": task, "esito": esito})

print(json.dumps(samples, ensure_ascii=False))
`;
    const result = spawnSync('/Users/apple/Desktop/LIA/.venv/bin/python', ['-c', script], {
        encoding: 'utf8',
        timeout: 30000,
        maxBuffer: 1024 * 1024
    });
    
    if (result.error) {
        console.error('[nightly] Python extraction failed:', result.error.message);
        return [];
    }
    if (result.stderr) {
        console.warn('[nightly] Python stderr:', result.stderr.slice(0, 500));
    }
    try {
        const parsed = JSON.parse(result.stdout.trim());
        if (Array.isArray(parsed)) return parsed;
        if (parsed.error) console.error('[nightly] Chroma error:', parsed.error);
        return [];
    } catch {
        console.error('[nightly] Failed to parse Python output');
        return [];
    }
}

function mapEsitoToOutcome(esito) {
    const e = String(esito || '').toLowerCase().trim();
    if (e === 'successo') return 1;
    if (e === 'fallito') return 0;
    return null; // parziale, sconosciuto, etc. -> excluded from calibration
}

function computeBrierScore(predictions, outcomes) {
    let sum = 0, count = 0;
    for (let i = 0; i < predictions.length; i++) {
        const p = predictions[i];
        const o = outcomes[i];
        if (p !== null && o !== null && Number.isFinite(p)) {
            sum += (p - o) ** 2;
            count++;
        }
    }
    return count > 0 ? sum / count : null;
}

async function main() {
    const { input, limit, dryRun } = parseArgs();
    const startTime = Date.now();
    
    console.log('[nightly] Starting regression test...');
    console.log(`[nightly] Limit: ${limit}, Dry-run: ${dryRun}, Input: ${input || 'auto (ChromaDB)'}`);
    
    let samples;
    if (input) {
        samples = loadJsonl(input);
        console.log(`[nightly] Loaded ${samples.length} samples from ${input}`);
    } else {
        console.log('[nightly] Extracting samples from ChromaDB lia_sessions...');
        samples = extractSamplePrompts(limit);
        console.log(`[nightly] Extracted ${samples.length} samples from ChromaDB`);
    }
    
    if (samples.length === 0) {
        console.log('[nightly] No samples to process. Exiting.');
        return;
    }
    
    const samplesToProcess = samples.slice(0, limit);
    const results = [];
    let errors = 0;
    let processed = 0;
    
    for (const sample of samplesToProcess) {
        const task = sample.task;
        const actualEsito = sample.esito;
        const actualOutcome = mapEsitoToOutcome(actualEsito);
        
        if (!task || typeof task !== 'string' || !task.trim()) {
            console.warn('[nightly] Skipping sample with empty task');
            errors++;
            continue;
        }
        
        try {
            const routeResult = await routeStage0(task.trim());
            const predictedProb = routeResult.probabilita;
            const path = routeResult.path;
            const requiresApproval = routeResult.requiresApproval;
            const n = routeResult.n;
            
            results.push({
                task: task.slice(0, 200),
                actual_esito: actualEsito,
                actual_outcome: actualOutcome,
                predicted_probability: predictedProb,
                path,
                requiresApproval,
                n,
                success: predictedProb !== null && actualOutcome !== null
            });
            processed++;
        } catch (e) {
            console.warn(`[nightly] Error processing prompt: ${e.message}`);
            results.push({
                task: task.slice(0, 200),
                actual_esito: actualEsito,
                actual_outcome: actualOutcome,
                predicted_probability: null,
                path: 'error',
                requiresApproval: true,
                n: 0,
                success: false,
                error: e.message
            });
            errors++;
        }
    }
    
    // Compute metrics
    const predictions = results.map(r => r.predicted_probability);
    const outcomes = results.map(r => r.actual_outcome);
    const brierScore = computeBrierScore(predictions, outcomes);
    
    const validForCalibration = results.filter(r => r.predicted_probability !== null && r.actual_outcome !== null);
    const calibrationN = validForCalibration.length;
    
    const pathCounts = { fast: 0, deep: 0, error: 0 };
    const outcomeCounts = { successo: 0, fallito: 0, parziale: 0, sconosciuto: 0, error: 0 };
    
    for (const r of results) {
        pathCounts[r.path] = (pathCounts[r.path] || 0) + 1;
        const esito = r.actual_esito || 'sconosciuto';
        outcomeCounts[esito] = (outcomeCounts[esito] || 0) + 1;
    }
    
    const fastRate = (pathCounts.fast / processed * 100).toFixed(1);
    const deepRate = (pathCounts.deep / processed * 100).toFixed(1);
    
    const report = {
        timestamp: new Date().toISOString(),
        config: { limit, dryRun, input: input || 'chromadb' },
        summary: {
            total_samples: samples.length,
            processed,
            errors,
            calibration_n: calibrationN,
            brier_score: brierScore,
            fast_rate_pct: parseFloat(fastRate),
            deep_rate_pct: parseFloat(deepRate),
            path_distribution: pathCounts,
            outcome_distribution: outcomeCounts,
            duration_ms: Date.now() - startTime
        },
        details: results
    };
    
    // Print summary
    console.log('\n=== NIGHTLY REGRESSION SUMMARY ===');
    console.log(`Processed: ${processed}/${samples.length} (errors: ${errors})`);
    console.log(`Calibration N (valid prob + outcome): ${calibrationN}`);
    console.log(`Brier Score: ${brierScore !== null ? brierScore.toFixed(4) : 'N/A'}`);
    console.log(`Fast path: ${fastRate}% (${pathCounts.fast})`);
    console.log(`Deep path: ${deepRate}% (${pathCounts.deep})`);
    console.log(`Errors: ${pathCounts.error}`);
    console.log(`Outcomes: successo=${outcomeCounts.successo}, fallito=${outcomeCounts.fallito}, parziale=${outcomeCounts.parziale}, sconosciuto=${outcomeCounts.sconosciuto}`);
    console.log(`Duration: ${report.summary.duration_ms}ms`);
    console.log('==================================\n');
    
    if (!dryRun) {
        const reportDir = '/Volumes/OMEGA_rw/LIA_LOGS/reports';
        if (!existsSync(reportDir)) {
            mkdirSync(reportDir, { recursive: true });
        }
        const timestamp = new Date().toISOString().replace(/[-:]/g, '').replace('T', '_').slice(0, 15);
        const reportPath = join(reportDir, `nightly_${timestamp}.json`);
        writeFileSync(reportPath, JSON.stringify(report, null, 2), 'utf8');
        console.log(`[nightly] Report written to ${reportPath}`);
    } else {
        console.log('[nightly] Dry-run mode: report not written to disk');
    }
}

main().catch(e => {
    console.error('[nightly] Fatal error:', e);
    process.exit(1);
});