'use strict';
// Contesto Instagram automatico per i task LIA.
//
// Quando l'utente incolla un link Instagram (o un code bare) in un task, LIA
// recupera dai metadati locali (SQLite FTS) autore, data, tipo, didascalia e
// lo inietta nel prompt del modello. Cosi' il modello sa esattamente di cosa
// si parla senza dover chiamare tool manualmente.
//
// Le copertine e i video NON vengono scaricati qui: solo metadati gia' presenti
// nell'indice locale. Per il media vero e proprio esiste ig_index.py (CLI/MCP).
const fs = require('fs');
const path = require('path');

const DB_PATH = process.env.LIA_IG_DB || path.join(
  process.env.HOME || '/Users/apple',
  'Library/Application Support/LIA/ig_saved.sqlite'
);

const SHORTCODE_RE = /instagram\.com\/(?:p|reel|reels|tv)\/([A-Za-z0-9_-]{5,})/gi;
const BARE_CODE_RE = /^[A-Za-z0-9_-]{11}$/;

function extractShortcodes(text) {
  const out = [];
  const seen = new Set();
  let m;
  SHORTCODE_RE.lastIndex = 0;
  while ((m = SHORTCODE_RE.exec(String(text || ''))) !== null) {
    if (!seen.has(m[1])) { seen.add(m[1]); out.push(m[1]); }
  }
  // Codici bare espliciti con prefisso "ig:CODE" (evita falsi positivi su parole).
  for (const m2 of String(text || '').matchAll(/ig:([A-Za-z0-9_-]{5,})/gi)) {
    if (!seen.has(m2[1])) { seen.add(m2[1]); out.push(m2[1]); }
  }
  return out;
}

function openDb() {
  if (!fs.existsSync(DB_PATH)) return null;
  let sqlite3;
  try { sqlite3 = require('sqlite3'); } catch { return null; }
  return new sqlite3.Database(DB_PATH, sqlite3.OPEN_READONLY);
}

function lookupCodes(codes) {
  return new Promise((resolve) => {
    const db = openDb();
    if (!db || !codes || !codes.length) { if (db) db.close(); return resolve([]); }
    const placeholders = codes.map(() => '?').join(',');
    db.all(
      `SELECT code, pk, media_type, product_type, taken_at, owner, caption, like_count, play_count, thumb_url, video_url FROM posts WHERE code IN (${placeholders})`,
      codes,
      (err, rows) => {
        db.close();
        if (err) return resolve([]);
        resolve(rows || []);
      }
    );
  });
}

const MEDIA_TYPE_LABEL = { 1: 'immagine', 2: 'video', 8: 'carosello' };

function fmtDate(ts) {
  if (!ts) return 'data non disponibile';
  try { return new Date(ts * 1000).toISOString().slice(0, 10); } catch { return 'data non disponibile'; }
}

function buildCard(row) {
  const code = row.code;
  const tipo = MEDIA_TYPE_LABEL[row.media_type] || 'sconosciuto';
  const autore = row.owner ? '@' + row.owner : 'autore non disponibile';
  const caption = String(row.caption || '').trim();
  const short = caption.length > 700 ? caption.slice(0, 700).trimEnd() + ' [...]' : caption;
  const lines = [
    `Post Instagram ${code} — https://www.instagram.com/p/${code}/`,
    `Autore: ${autore} | Tipo: ${tipo}${row.product_type ? ' (' + row.product_type + ')' : ''} | Data: ${fmtDate(row.taken_at)}`
      + (row.like_count != null ? ` | Like: ${row.like_count}` : '')
      + (row.play_count != null ? ` | Visualizzazioni: ${row.play_count}` : ''),
    `Didascalia: ${short || '(nessuna didascalia)'}`,
  ];
  if (row.video_url) lines.push('Media: video disponibile per il download su richiesta (ig_index.py media)');
  return lines.join('\n');
}

async function buildIgContext(text) {
  const codes = extractShortcodes(text);
  if (!codes.length) return '';
  const rows = await lookupCodes(codes);
  if (!rows.length) return '';
  const found = new Set(rows.map(r => r.code));
  const parti = ['CONTESTO INSTAGRAM (post salvati, dati locali verificati):'];
  rows.forEach((r, i) => { parti.push(`\n[${i + 1}] ` + buildCard(r)); });
  const missing = codes.filter(c => !found.has(c));
  if (missing.length) {
    parti.push('\nCodici non presenti nell\'indice locale: ' + missing.join(', '));
  }
  return parti.join('\n');
}

module.exports = { extractShortcodes, buildIgContext, DB_PATH };
