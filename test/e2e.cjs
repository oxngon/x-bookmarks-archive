// test/e2e.cjs — real Chromium, real extension, mock X timeline.
// Run from the scratch dir that has puppeteer-core installed:
//   CHROME=/path/to/chromium FIX=/path/to/bookmarks-raw.json NODE_PATH=... node test/e2e.cjs
const path = require('node:path');
const fs = require('node:fs');
const crypto = require('node:crypto');
const puppeteer = require('puppeteer-core');

const EXT = path.resolve(__dirname, '..', 'extension');
const os = require('node:os');
const CHROME = process.env.CHROME || '/usr/bin/chromium';
const DL = process.env.DL || path.join(os.tmpdir(), 'xb-dl');
const PORT = 8899;

function extId(p) {
  const h = crypto.createHash('sha256').update(p).digest('hex').slice(0, 32);
  return [...h].map((c) => String.fromCharCode(97 + parseInt(c, 16))).join('');
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let pass = 0, fail = 0;
const ok = (c, m) => { c ? (pass++, console.log('  ok   ' + m)) : (fail++, console.log('  FAIL ' + m)); };

(async () => {
  fs.rmSync(DL, { recursive: true, force: true });
  fs.mkdirSync(DL, { recursive: true });
  require('./mock-x-server.cjs');
  await sleep(300);

  // The shipped manifest only matches x.com / twitter.com. For the test we load a
  // copy whose content-script matches also include the local mock server.
  const TESTEXT = path.join(path.dirname(DL), 'xb-ext-test');
  fs.rmSync(TESTEXT, { recursive: true, force: true });
  fs.cpSync(EXT, TESTEXT, { recursive: true });
  const mfPath = path.join(TESTEXT, 'manifest.json');
  const mf = JSON.parse(fs.readFileSync(mfPath, 'utf8'));
  for (const cs of mf.content_scripts) cs.matches.push(`http://localhost:${PORT}/*`);
  fs.writeFileSync(mfPath, JSON.stringify(mf, null, 2));
  const id = extId(TESTEXT);
  console.log('extension id', id);
  const browser = await puppeteer.launch({
    executablePath: CHROME,
    headless: 'new',
    args: [
      '--no-sandbox', '--disable-dev-shm-usage',
      '--disable-extensions-except=' + TESTEXT,
      '--load-extension=' + TESTEXT,
    ],
  });
  try {
    const mock = await browser.newPage();
    await mock.goto(`http://localhost:${PORT}/i/history`, { waitUntil: 'domcontentloaded' });
    await sleep(1500);
    const feedCount = await mock.evaluate(() => document.querySelectorAll('.it').length);
    ok(feedCount >= 60, 'mock page loaded initial page (' + feedCount + ' items)');

    const popup = await browser.newPage();
    const perr = [];
    popup.on('pageerror', (e) => perr.push(e.message));
    await popup.goto(`chrome-extension://${id}/popup.html`, { waitUntil: 'load' });
    ok((await popup.title()) === 'X bookmarks archive', 'popup loads as an extension page');

    const client = await popup.createCDPSession();
    await client.send('Browser.setDownloadBehavior', { behavior: 'allow', downloadPath: DL, eventsEnabled: true });

    await mock.bringToFront();
    await sleep(1200);   // let the popup notice it is on a bookmarks route
    await popup.evaluate(() => document.querySelector('#primary').click());

    // wait for the capture to finish (driver stops after 5 stalls of ~3s)
    let status = '', count = 0;
    for (let i = 0; i < 150; i++) {
      await sleep(1000);
      status = await popup.evaluate(() => document.querySelector('#status').textContent);
      count = Number(await popup.evaluate(() => document.querySelector('#count').textContent));
      if (/^done/i.test(status)) break;
    }
    console.log('  status:', status);
    ok(/^done/i.test(status), 'capture reported done');
    ok(count === 707, 'captured 707 bookmarks (got ' + count + ')');
    ok(perr.length === 0, 'no popup errors: ' + perr.join(' | '));

    // the archive is built once when the capture ends, then opened from cache
    await sleep(2500);
    await popup.evaluate(() => document.querySelector('#html').click());
    await sleep(1200);
    ok(!fs.existsSync(path.join(DL, 'bookmarks.html')), 'Open archive does not re-download');
    const cachedStatus = await popup.evaluate(() => document.querySelector('#status').textContent);
    ok(/cached/i.test(cachedStatus), 'Open archive used the cached build (' + cachedStatus + ')');
    // Rebuild forces a fresh build + a download
    await popup.evaluate(() => document.querySelector('#rebuild').click());
    for (let i = 0; i < 30 && !fs.existsSync(path.join(DL, 'bookmarks.html')); i++) await sleep(500);
    const htmlPath = path.join(DL, 'bookmarks.html');
    ok(fs.existsSync(htmlPath), 'bookmarks.html downloaded on Rebuild');
    if (fs.existsSync(htmlPath)) {
      const html = fs.readFileSync(htmlPath, 'utf8');
      ok((html.match(/"tweet_id":/g) || []).length === 707, 'html embeds 707 records');
      const v = await browser.newPage();
      await v.goto('file://' + htmlPath, { waitUntil: 'load' });
      const shown = await v.evaluate(() => document.querySelector('#shown').textContent);
      const items = await v.evaluate(() => document.querySelectorAll('.item').length);
      ok(shown === '707' && items === 120, 'archive knows 707, renders first 120 (' + shown + '/' + items + ')');
      await v.evaluate(() => document.querySelector('#more').click());
      const items2 = await v.evaluate(() => document.querySelectorAll('.item').length);
      ok(items2 === 240, 'show more appends a page (' + items2 + ')');
      const nav = await v.evaluate(() => document.querySelectorAll('#nav .cat').length);
      ok(nav > 3, 'category nav rendered (' + nav + ' entries)');
      await v.evaluate(() => { const i = document.querySelector('#q'); i.value = 'bitcoin'; i.dispatchEvent(new Event('input')); });
      const filtered = await v.evaluate(() => Number(document.querySelector('#shown').textContent));
      ok(filtered > 0 && filtered < 707, 'search filters (' + filtered + ' hits for "bitcoin")');
      await v.evaluate(() => { const i = document.querySelector('#q'); i.value = ''; i.dispatchEvent(new Event('input')); });
      const expanded = await v.evaluate(() => {
        const el = [...document.querySelectorAll('.item')].find((x) => !x.querySelector('.more').hidden);
        if (!el) return null;
        const before = el.querySelector('.text').getBoundingClientRect().height;
        el.querySelector('.text').click();
        return { open: el.classList.contains('open'), before, after: el.querySelector('.text').getBoundingClientRect().height };
      });
      ok(expanded && expanded.open && expanded.after > expanded.before, 'click expands a clipped post (' + JSON.stringify(expanded) + ')');
      await v.close();
      // the in-extension open (sandboxed frame) must render too
      await sleep(800);
      const host = (await browser.pages()).find((p) => p.url().includes('host.html'));
      ok(!!host, 'Open archive opened the archive tab');
      if (host) {
        await sleep(800);
        const fr = await (await host.$('#f')).contentFrame();
        await fr.waitForSelector('.item', { timeout: 8000 }).catch(() => {});
        const n = await fr.evaluate(() => document.querySelectorAll('.item').length);
        const total = await fr.evaluate(() => document.querySelector('#shown').textContent);
        ok(n === 120 && total === '707', 'sandboxed archive renders posts (' + n + '/' + total + ')');

        // outbound links must escape the sandbox: X answers with CORP same-origin, which
        // blocks a popup opened from an opaque origin (ERR_BLOCKED_BY_RESPONSE)
        await fr.evaluate(() => { const el = document.querySelector('a[href*="/status/"]'); el.id = 'xlink'; el.href = 'http://localhost:8899/'; });
        const tp = new Promise((res) => browser.once('targetcreated', res));
        await fr.evaluate(() => document.getElementById('xlink').click());
        await tp; await sleep(1500);
        const opened = (await browser.pages()).pop();
        ok(opened && opened.url().startsWith('http://localhost:8899/'), 'archive link opens in a new tab (' + (opened && opened.url()) + ')');
        await opened.close();
        await host.close();
      }
    }

    await popup.evaluate(() => document.querySelector('#json').click());
    for (let i = 0; i < 20 && !fs.existsSync(path.join(DL, 'bookmarks.json')); i++) await sleep(500);
    const jp = path.join(DL, 'bookmarks.json');
    ok(fs.existsSync(jp), 'bookmarks.json downloaded');
    if (fs.existsSync(jp)) {
      const arr = JSON.parse(fs.readFileSync(jp, 'utf8'));
      ok(Array.isArray(arr) && arr.length === 707, 'json has 707 records (' + (arr.length) + ')');
      ok(arr.every((r) => r.tweet_id && r.url && r.bookmarked_at), 'json records have id/url/bookmarked_at');
    }

    await popup.evaluate(() => document.querySelector('#csv').click());
    for (let i = 0; i < 20 && !fs.existsSync(path.join(DL, 'bookmarks.csv')); i++) await sleep(500);
    const cp = path.join(DL, 'bookmarks.csv');
    ok(fs.existsSync(cp), 'bookmarks.csv downloaded');
    if (fs.existsSync(cp)) {
      const csv = fs.readFileSync(cp, 'utf8');
      const rows = (csv.match(/https:\/\/x\.com\/[^/]+\/status\/\d+/g) || []).length;
      ok(rows === 707, 'csv has 707 tweet urls (' + rows + ')');
    }

    // stop mid-run must stick: button back to Start, progress bar off, no flip back
    await mock.bringToFront();
    await popup.evaluate(() => poll());   // background tabs throttle timers; force a sync
    await sleep(300);
    await popup.evaluate(() => document.querySelector('#primary').click());
    await sleep(3500);
    await popup.evaluate(() => document.querySelector('#primary').click());   // Stop
    await sleep(3500);
    const stopped = await popup.evaluate(() => ({
      btn: document.querySelector('#primary').textContent,
      bar: document.querySelector('#bar').classList.contains('run'),
      status: document.querySelector('#status').textContent,
    }));
    ok(stopped.btn === 'Start capture' && !stopped.bar && !/^Capturing/.test(stopped.status), 'stop sticks (' + JSON.stringify(stopped) + ')');

    // second run must be idempotent: nothing added
    const before = await popup.evaluate(() => Number(document.querySelector('#count').textContent));
    await mock.bringToFront();
    await popup.evaluate(() => poll());   // background tabs throttle timers; force a sync
    await sleep(300);
    await popup.evaluate(() => document.querySelector('#primary').click());
    for (let i = 0; i < 150; i++) { await sleep(1000); const s = await popup.evaluate(() => document.querySelector('#status').textContent); if (/^done/i.test(s)) break; }
    const after = await popup.evaluate(() => Number(document.querySelector('#count').textContent));
    ok(before === after && after === 707, 're-capture is idempotent (' + before + ' → ' + after + ')');
  } finally {
    await browser.close();
  }
  console.log(`\n${pass} passed, ${fail} failed`);
  process.exit(fail ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(2); });
