// test/eval.mjs — how well does the offline classifier match a human/LLM labelling?
// Usage: node test/eval.mjs --fixtures DIR  (expects bookmarks.jsonl + bookmarks-organised.csv)
import fs from 'node:fs';
import vm from 'node:vm';
import path from 'node:path';

const args = process.argv.slice(2);
const FX = args[args.indexOf('--fixtures') + 1];

const ctx = vm.createContext({});
for (const f of ['lib/extract.js', 'lib/categories.js', 'lib/classify.js']) {
  vm.runInContext(fs.readFileSync(path.join(import.meta.dirname, '..', 'extension', f), 'utf8'), ctx);
}
const XB = ctx.XB;

// minimal CSV parser (handles quoted fields with newlines)
function csv(text) {
  const rows = []; let row = [], cur = '', q = false;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (q) {
      if (ch === '"') { if (text[i + 1] === '"') { cur += '"'; i++; } else q = false; }
      else cur += ch;
    } else if (ch === '"') q = true;
    else if (ch === ',') { row.push(cur); cur = ''; }
    else if (ch === '\n') { row.push(cur); rows.push(row); row = []; cur = ''; }
    else if (ch !== '\r') cur += ch;
  }
  if (cur.length || row.length) { row.push(cur); rows.push(row); }
  const head = rows.shift().map(h => h.replace(/^\uFEFF/, ''));
  return rows.filter(r => r.length === head.length).map(r => Object.fromEntries(head.map((h, i) => [h, r[i]])));
}

const rows = csv(fs.readFileSync(path.join(FX, 'bookmarks-organised.csv'), 'utf8'));
// labels used by the older 12-category labelling → slugs in the current taxonomy
const OLD = {
  'AI & LLMs': 'ai', 'Crypto & Web3': 'crypto', 'Trading & Markets': 'trading',
  'Design & UI/UX': 'design', 'Dev Tools & Code': 'dev', 'SEO & Growth': 'business',
  'Startups & Business': 'business', 'Ideas & Thinking': 'self',
  'Geopolitics & News': 'politics', 'Society & Culture': 'culture',
  'Humor & Wholesome': 'humor', 'Unclassified': 'misc',
};
const LABEL_TO_SLUG = OLD;

let catHit = 0, actHit = 0, actPos = 0, actPred = 0, tagHit = 0, tagTotal = 0, n = 0;
const miss = new Map();
for (const r of rows) {
  const pred = XB.classify({ text: r.text, url: r.url });
  const truth = LABEL_TO_SLUG[r.category] || 'misc';
  n++;
  if (pred.cat === truth) catHit++;
  else { const k = truth + ' → ' + pred.cat; miss.set(k, (miss.get(k) || 0) + 1); }
  const ta = r.actionable === 'yes', pa = pred.actionable;
  if (ta === pa) actHit++;
  if (pa) actPred++;
  if (ta && pa) actPos++;
  const tt = new Set((r.tags || '').split(' ').filter(Boolean));
  const pt = new Set(pred.tags);
  tagTotal += tt.size;
  for (const t of tt) if (pt.has(t)) tagHit++;
}
const pct = (a, b) => (100 * a / b).toFixed(1) + '%';
console.log(`n=${n}`);
console.log(`category exact match : ${catHit}/${n}  ${pct(catHit, n)}`);
console.log(`actionable accuracy  : ${actHit}/${n}  ${pct(actHit, n)}  (precision ${pct(actPos, actPred)}, recall ${pct(actPos, rows.filter(r => r.actionable === 'yes').length)})`);
console.log(`tag recall           : ${tagHit}/${tagTotal} ${pct(tagHit, tagTotal)}`);
console.log('top misses:');
for (const [k, v] of [...miss].sort((a, b) => b[1] - a[1]).slice(0, 12)) console.log('  ' + k.padEnd(28) + v);
