const fs = require('fs');
const path = require('path');

function sanitizeProposalText(text) {
  if (typeof text !== 'string' || !text) {
    return { text, redacted: false, count: 0 };
  }
  let count = 0;
  const patterns = [
    { regex: /ntn_[A-Za-z0-9]+/g, name: 'ntn_' },
    { regex: /sk-[A-Za-z0-9\-_]+/g, name: 'sk-' },
    { regex: /\bBearer\s+[A-Za-z0-9._\-~+/]+=*/gi, name: 'Bearer' },
    { regex: /gh[pousr]_[A-Za-z0-9]{8,}/g, name: 'gh*_' },
    { regex: /github_pat_[A-Za-z0-9_]{8,}/g, name: 'github_pat_' },
    { regex: /AKIA[0-9A-Z]{12,}/g, name: 'AKIA' },
    { regex: /-----BEGIN [A-Z ]*PRIVATE KEY-----[\s\S]*?-----END [A-Z ]*PRIVATE KEY-----/g, name: 'PRIVATE KEY' },
    { regex: /\b(api[_-]?key|apikey|access[_-]?token|token|password|passwd|secret)\b(\s*[:=]\s*)(["']?)([^\s"',;)}\]]+)\3/gi, name: 'key=value' }
  ];
  let result = text;
  for (const { regex, name } of patterns) {
    const matches = text.match(regex);
    if (matches) {
      count += matches.length;
      result = result.replace(regex, (match) => {
        if (name === 'Bearer') {
          return 'Bearer [REDACTED]';
        }
        if (name === 'key=value') {
          return match.replace(/([^:=\s]+)(\s*[:=]\s*)(["']?)([^\s"',;)}\]]+)(\3)/, '$1$2$3[REDACTED]$5');
        }
        return '[REDACTED]';
      });
    }
  }
  return { text: result, redacted: count > 0, count };
}

function extractWords(text) {
  if (!text || typeof text !== 'string') return [];
  return text.toLowerCase()
    .replace(/[^\p{L}\p{N}\s]/gu, ' ')
    .split(/\s+/)
    .filter(w => w.length >= 3);
}

function getTopWords(prompts, topN = 10) {
  const freq = {};
  for (const prompt of prompts) {
    const words = extractWords(prompt);
    for (const w of words) {
      freq[w] = (freq[w] || 0) + 1;
    }
  }
  return Object.entries(freq)
    .sort((a, b) => b[1] - a[1])
    .slice(0, topN)
    .map(([word, count]) => ({ word, count }));
}

function analyzeFailures(decisions = [], sessions = []) {
  const proposals = [];
  const now = new Date().toISOString();

  const failedDecisions = decisions.filter(d => d.approved === false || d.status === 'rejected');

  const nullProbDecisions = failedDecisions.filter(d =>
    d.decision && (d.decision.probabilita === null || d.decision.probabilita === undefined)
  );
  const lowSampleDecisions = failedDecisions.filter(d =>
    d.decision && typeof d.decision.n === 'number' && d.decision.n < 8
  );
  const combinedNullOrLow = [...new Set([...nullProbDecisions, ...lowSampleDecisions].map(d => d.threadId))]
    .map(id => failedDecisions.find(d => d.threadId === id))
    .filter(Boolean);

  if (combinedNullOrLow.length >= 2) {
    const examples = combinedNullOrLow.slice(0, 3).map(d => {
      const sanitized = sanitizeProposalText(d.prompt || '');
      return sanitized.text.substring(0, 120);
    });
    proposals.push({
      id: `prop-${Date.now()}-calibration`,
      tipo: 'calibrazione_campione',
      titolo: 'Ampliare campione/calibrazione per decisioni a probabilità nulla',
      evidenza: {
        conteggi: { decisioni_affette: combinedNullOrLow.length },
        esempi_prompt: examples
      },
      azione_suggerita: 'Raccogliere più campioni (n≥8) per i pattern ricorrenti con probabilità null o campione basso prima di inviare in deep.',
      richiede_approvazione: true
    });
  }

  const deepDecisions = failedDecisions.filter(d => d.decision?.path === 'deep');
  if (deepDecisions.length >= 2) {
    const deepPrompts = deepDecisions.map(d => d.prompt).filter(Boolean);
    const topWords = getTopWords(deepPrompts, 5);
    const themeWords = topWords.filter(w => w.count >= 2).map(w => w.word);
    if (themeWords.length > 0) {
      const theme = themeWords[0];
      const examples = deepDecisions
        .filter(d => d.prompt?.toLowerCase().includes(theme))
        .slice(0, 3)
        .map(d => {
          const sanitized = sanitizeProposalText(d.prompt || '');
          return sanitized.text.substring(0, 120);
        });
      proposals.push({
        id: `prop-${Date.now()}-skill-${theme}`,
        tipo: 'skill_dedicata',
        titolo: `Skill dedicata per tema "${theme}"`,
        evidenza: {
          conteggi: { deep_ripetuti: deepDecisions.length, occorrenze_tema: topWords.find(w => w.word === theme)?.count || 0 },
          esempi_prompt: examples
        },
        azione_suggerita: `Creare skill specializzata per "${theme}" per intercettare prima dello Stadio 1 e ridurre i deep path.`,
        richiede_approvazione: true
      });
    }
  }

  const negativeLogOddsWords = [];
  for (const d of failedDecisions) {
    if (d.decision?.lessico && Array.isArray(d.decision.lessico)) {
      for (const entry of d.decision.lessico) {
        if (entry.log_odds !== undefined && entry.log_odds < -1.5) {
          negativeLogOddsWords.push({ word: entry.parola, log_odds: entry.log_odds, prompt: d.prompt });
        }
      }
    }
  }
  if (negativeLogOddsWords.length >= 2) {
    const wordFreq = {};
    for (const entry of negativeLogOddsWords) {
      wordFreq[entry.word] = (wordFreq[entry.word] || 0) + 1;
    }
    const topNegative = Object.entries(wordFreq)
      .sort((a, b) => b[1] - a[1])
      .slice(0, 3);
    for (const [word, count] of topNegative) {
      const examples = negativeLogOddsWords
        .filter(e => e.word === word)
        .slice(0, 3)
        .map(e => {
          const sanitized = sanitizeProposalText(e.prompt || '');
          return sanitized.text.substring(0, 120);
        });
      proposals.push({
        id: `prop-${Date.now()}-warning-${word}`,
        tipo: 'avvertenza_stadio0',
        titolo: `Avvertenza Stadio 0 per parola "${word}"`,
        evidenza: {
          conteggi: { occorrenze_negative: count, log_odds_medio: negativeLogOddsWords.filter(e => e.word === word).reduce((s, e) => s + e.log_odds, 0) / count },
          esempi_prompt: examples
        },
        azione_suggerita: `Aggiungere "${word}" alla lista di avvertenze Stadio 0 (blocco/route diretto) per evitare routing in deep su pattern notoriamente fallimentari.`,
        richiede_approvazione: true
      });
    }
  }

  return proposals.slice(0, 3);
}

function loadDecisionsJsonl(filepath) {
  if (!fs.existsSync(filepath)) return [];
  const content = fs.readFileSync(filepath, 'utf8');
  return content.trim().split('\n').filter(Boolean).map(line => {
    try { return JSON.parse(line); } catch { return null; }
  }).filter(Boolean);
}

function loadLatestNightlyReport(reportsDir) {
  if (!fs.existsSync(reportsDir)) return null;
  const files = fs.readdirSync(reportsDir)
    .filter(f => f.startsWith('nightly_') && f.endsWith('.json'))
    .sort()
    .reverse();
  if (files.length === 0) return null;
  const latest = path.join(reportsDir, files[0]);
  try {
    return JSON.parse(fs.readFileSync(latest, 'utf8'));
  } catch {
    return null;
  }
}

function generateProposals(decisionsPath, reportsDir) {
  const decisions = loadDecisionsJsonl(decisionsPath);
  const report = loadLatestNightlyReport(reportsDir);
  const sessions = report?.sessions || [];
  return analyzeFailures(decisions, sessions);
}

function writeProposals(proposals, outputDir) {
  if (!fs.existsSync(outputDir)) {
    fs.mkdirSync(outputDir, { recursive: true });
  }
  const dateStr = new Date().toISOString().split('T')[0].replace(/-/g, '');
  const filename = `proposals_${dateStr}.json`;
  const filepath = path.join(outputDir, filename);
  const output = {
    generated_at: new Date().toISOString(),
    proposals
  };
  fs.writeFileSync(filepath, JSON.stringify(output, null, 2));
  return filepath;
}

module.exports = {
  sanitizeProposalText,
  analyzeFailures,
  loadDecisionsJsonl,
  loadLatestNightlyReport,
  generateProposals,
  writeProposals
};