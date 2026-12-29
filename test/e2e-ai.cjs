// test/e2e-ai.cjs — verifies the optional "use my AI" path against a mock
// OpenAI-compatible endpoint. Needs puppeteer-core (see test/e2e.cjs).
const path = require('node:path');
const fs = require('node:fs');
const http = require('node:http');
const crypto = require('node:crypto');
const puppeteer = require('puppeteer-core');

const EXT = path.resolve(__dirname, '..', 'extension');
const CHROME = process.env.CHROME || '/root/.hermes/tools/chromium-1254/chrome-linux64/chrome';
const WORK = process.env.WORK || '/root/.hermes/cache/scratch/xb-ai';
const PORT_X = 8899;
const PORT_LLM = 8901;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

function extId(p) {
  const h = crypto.createHash('sha256').update(p).digest('hex').slice(0, 32);
  return [...h].map((c) => String.fromCharCode(97 + parseInt(c, 16))).join('');
}

let pass = 0, fail = 0;
const ok = (c, m) => { c ? (pass++, console.log('  ok   ' + m)) : (fail++, console.log('  FAIL ' + m)); };

const CATS = ['Bitcoin', 'Design', 'AI', 'Food'];

function startLlm() {
  let calls = [];
  const srv = http.createServer((req, res) => {
    let body = '';
    req.on('data', (c) => (body += c));
    req.on('end', () => {
      const j = JSON.parse(body || '{}');
      const sys = (j.messages && j.messages[0] && j.messages[0].content) || '';
      const user = (j.messages && j.messages[1] && j.messages[1].content) || '';
      calls.push({ sys, user, model: j.model, auth: req.headers.authorization });
      let out;
      if (/taxonomy/i.test(sys)) {
        out = { categories: CATS };
      } else if (/^Here is a sample/.test(user)) {
        out = { categories: CATS };
      } else {
        const items = JSON.parse(user);  // classification batch
        out = { items: items.map((it, i) => ({ id: it.id, category: CATS[i % CATS.length], tags: ['t' + i], actionable: i === 0 })) };
      }
      res.writeHead(200, { 'content-type': 'application/json', 'access-control-allow-origin': '*' });
      res.end(JSON.stringify({ choices: [{ message: { content: JSON.stringify(out) } }] }));
    });
  });
  srv.listen(PORT_LLM);
  return { srv, calls };
}

(async () => {
  fs.rmSync(WORK, { recursive: true, force: true });
  fs.mkdirSync(WORK, { recursive: true });
  const TESTEXT = path.join(WORK, 'ext');
  fs.cpSync(EXT, TESTEXT, { recursive: true });
  const mfPath = path.join(TESTEXT, 'manifest.json');
  const mf = JSON.parse(fs.readFileSync(mfPath, 'utf8'));
  for (const cs of mf.content_scripts) cs.matches.push(`http://localhost:${PORT_X}/*`);
  mf.host_permissions = [`http://localhost:${PORT_LLM}/*`];
  fs.writeFileSync(mfPath, JSON.stringify(mf, null, 2));

  const { srv, calls } = startLlm();
  const id = extId(TESTEXT);
  const browser = await puppeteer.launch({
    executablePath: CHROME, headless: 'new',
    args: ['--no-sandbox', '--disable-dev-shm-usage',
      '--disable-extensions-except=' + TESTEXT, '--load-extension=' + TESTEXT],
  });
  try {
    const popup = await browser.newPage();
    const errs = [];
    popup.on('pageerror', (e) => errs.push(e.message));
    await popup.goto(`chrome-extension://${id}/popup.html`, { waitUntil: 'load' });

    // seed three records straight into storage (the capture path is covered by e2e.cjs)
    await popup.evaluate(async () => {
      const mk = (id, text) => ({ tweet_id: id, url: 'https://x.com/a/status/' + id, author: 'A', handle: 'a',
        text, bookmarked_at: '2026-12-02T00:00:00Z', posted_at: '2026-12-01T00:00:00Z', likes: 1,
        has_media: false, media_urls: [], video_urls: [], lang: 'en' });
      await chrome.storage.local.set({
        xb_records: {
          '1': mk('1', 'bitcoin halving explained'),
          '2': mk('2', 'typography rules for landing pages'),
          '3': mk('3', 'llm agents and tool use'),
        },
        xb_meta: { count: 3, updated_at: '2026-12-29T00:00:00Z' },
      });
    });
    await popup.reload({ waitUntil: 'load' });
    await sleep(300);

    // settings panel
    await popup.evaluate(() => document.querySelector('#gear').click());
    await popup.evaluate((port) => {
      document.querySelector('#base').value = `http://localhost:${port}/v1`;
      document.querySelector('#model').value = 'test-model';
      document.querySelector('#key').value = 'sk-test';
      document.querySelector('#aiOn').checked = true;
    }, PORT_LLM);

    // first click: proposes a taxonomy
    await popup.evaluate(() => document.querySelector('#aiGo').click());
    for (let i = 0; i < 30; i++) { await sleep(300); const t = await popup.evaluate(() => document.querySelector('#tax').value); if (t) break; }
    const tax = await popup.evaluate(() => document.querySelector('#tax').value);
    ok(tax.split('\n').filter(Boolean).join('|') === CATS.join('|'), 'model proposed taxonomy filled in (' + tax.replace(/\n/g, ', ') + ')');
    ok(calls.length === 1 && /Bearer sk-test/.test(calls[0].auth || ''), 'first call used the configured key + model');

    // second click: classifies
    await popup.evaluate(() => document.querySelector('#aiGo').click());
    let status = '';
    for (let i = 0; i < 40; i++) { await sleep(300); status = await popup.evaluate(() => document.querySelector('#aiStatus').textContent); if (/Classified|failed/.test(status)) break; }
    ok(/Classified 3/.test(status), 'classification reported: ' + status);

    const recs = await popup.evaluate(async () => (await chrome.storage.local.get('xb_records')).xb_records);
    const vals = Object.values(recs);
    ok(vals.every((r) => r.cat_source === 'llm' && r.cat && r.cat_label), 'records carry AI category + cat_source');
    ok(vals.map((r) => r.cat).sort().join(',') === 'ai,bitcoin,design', 'AI categories stored (' + vals.map((r) => r.cat).join(',') + ')');

    // the archive respects the AI labels
    const html = await popup.evaluate(async () => {
      const tpl = await (await fetch(chrome.runtime.getURL('lib/viewer.html'))).text();
      const recs = Object.values((await chrome.storage.local.get('xb_records')).xb_records);
      return XB.buildArchive(XB.classifyAll(recs), tpl, { title: 't' });
    });
    ok(/Bitcoin/.test(html) && /"cat":"bitcoin"/.test(html), 'archive carries the AI categories');
    ok(errs.length === 0, 'no popup errors: ' + errs.join(' | '));
  } finally {
    await browser.close();
    srv.close();
  }
  console.log(`\n${pass} passed, ${fail} failed`);
  process.exit(fail ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(2); });
