#!/usr/bin/env node
// tools/build-archive.mjs — rebuild the HTML archive from an exported bookmarks.json
// Usage: node tools/build-archive.mjs bookmarks.json [-o bookmarks.html] [--title "My bookmarks"]
import fs from 'node:fs';
import vm from 'node:vm';
import path from 'node:path';

const argv = process.argv.slice(2);
const inFile = argv.find((a) => !a.startsWith('-'));
if (!inFile) {
  console.error('usage: node tools/build-archive.mjs bookmarks.json [-o out.html] [--title T]');
  process.exit(1);
}
const oi = argv.indexOf('-o');
const out = oi >= 0 ? argv[oi + 1] : inFile.replace(/\.json$/, '') + '.html';
const ti = argv.indexOf('--title');
const title = ti >= 0 ? argv[ti + 1] : 'X bookmarks';

const root = path.join(import.meta.dirname, '..', 'extension');
const ctx = vm.createContext({});
for (const f of ['lib/extract.js', 'lib/categories.js', 'lib/classify.js', 'lib/archive.js']) {
  vm.runInContext(fs.readFileSync(path.join(root, f), 'utf8'), ctx, { filename: f });
}
const XB = ctx.XB;

let records = JSON.parse(fs.readFileSync(inFile, 'utf8'));
if (!Array.isArray(records)) records = records.records || Object.values(records);
const classified = XB.classifyAll(records);
const tpl = fs.readFileSync(path.join(root, 'lib/viewer.html'), 'utf8');
const html = XB.buildArchive(classified, tpl, { title, meta: { count: classified.length, captured_at: new Date().toISOString() } });
fs.writeFileSync(out, html);

const byCat = {};
for (const r of classified) byCat[r.cat] = (byCat[r.cat] || 0) + 1;
console.log(`${classified.length} bookmarks → ${out} (${(html.length / 1024).toFixed(0)} KB)`);
console.log(Object.entries(byCat).sort((a, b) => b[1] - a[1])
  .map(([c, n]) => `  ${XB.CAT_LABELS[c]}: ${n}`).join('\n'));
