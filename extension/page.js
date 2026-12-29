/* page.js — runs in the page's MAIN world on x.com.
 *
 * Two jobs:
 *   1. Observe the GraphQL responses X itself fetches. No cookies are read, no
 *      requests are forged, no transaction id is faked — X makes every request and
 *      we just read the JSON it gets back.
 *   2. Drive the scroll so the timeline keeps loading until it stops growing.
 */
(() => {
  if (window.__xbHooked) return;
  window.__xbHooked = true;

  const POST = (msg) => window.postMessage(Object.assign({ __xb: 1 }, msg), '*');
  const GQL_RE = /\/graphql\/[^/]+\/([A-Za-z0-9_]+)/i;
  const END_RE = /you.?re all caught up|you have reached the end|end of your bookmarks|no more bookmarks/i;
  const ERROR_RE = /something went wrong\.? try reloading/i;
  // Read every GraphQL response's JSON on the history/bookmarks route; elsewhere
  // only count operation names so normal browsing costs nothing.
  const deep = () => /^\/i\/(history|bookmarks)/.test(location.pathname);

  let stats = { rounds: 0, stalls: 0, payloads: 0, height: 0 };
  const ops = {};
  let pausedUntil = 0;

  function opOf(url) {
    const m = GQL_RE.exec(url || '');
    return m ? m[1] : null;
  }

  function seen(op) {
    ops[op] = (ops[op] || 0) + 1;
    stats.payloads = Object.values(ops).reduce((a, b) => a + b, 0);
  }

  function emit(op, url, json) {
    seen(op);
    POST({ kind: 'payload', op, json });
  }

  function handle(url, getJson) {
    const op = opOf(url);
    if (!op) return;
    if (!deep()) { seen(op); return; }
    getJson().then((j) => emit(op, url, j), (e) => console.debug('[xb] parse failed', op, e && e.message));
  }

  function rateLimited() {
    if (pausedUntil > Date.now()) return;
    pausedUntil = Date.now() + 30000;
    console.debug('[xb] 429 — pausing 30s');
    POST({ kind: 'ratelimit' });
  }

  const origFetch = window.fetch;
  if (typeof origFetch === 'function') {
    window.fetch = function (...args) {
      const p = origFetch.apply(this, args);
      try {
        const a0 = args[0];
        const url = typeof a0 === 'string' ? a0 : (a0 && a0.url) || '';
        if (opOf(url)) {
          p.then((res) => { if (res && res.status === 429) rateLimited(); }, () => {});
          handle(url, () => p.then((res) => res.clone().json()));
        }
      } catch (_) { /* never break the page */ }
      return p;
    };
  }

  const XHR = window.XMLHttpRequest;
  if (XHR && XHR.prototype) {
    const open = XHR.prototype.open;
    const send = XHR.prototype.send;
    XHR.prototype.open = function (method, url, ...rest) {
      this.__xbUrl = String(url || '');
      return open.call(this, method, url, ...rest);
    };
    XHR.prototype.send = function (...args) {
      if (opOf(this.__xbUrl)) {
        this.addEventListener('load', () => {
          try {
            if (this.status === 429) rateLimited();
            if (this.responseType === '' || this.responseType === 'text') {
              handle(this.__xbUrl, () => Promise.resolve(JSON.parse(this.responseText)));
            }
          } catch (_) {}
        });
      }
      return send.apply(this, args);
    };
  }

  // ---------- scroll driver ----------
  let running = false;
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

  // pacing: ~3s between scrolls, ±0.8s of jitter so the cadence is not a metronome
  const PAGE_DELAY = 3000, JITTER = 800;
  const nextDelay = () => PAGE_DELAY + Math.round((Math.random() * 2 - 1) * JITTER);

  function tweetCount() {
    return document.querySelectorAll('[data-testid="tweet"]').length;
  }

  // X's history page scrolls an inner pane, not the window, so find the real one.
  function biggestScroller() {
    let best = null, bestScore = 0;
    const cands = document.querySelectorAll('main *, [role="main"] *');
    for (const el of cands) {
      if (el.scrollHeight > el.clientHeight + 150) {
        const oy = getComputedStyle(el).overflowY;
        if (oy === 'auto' || oy === 'scroll') {
          const score = el.scrollHeight - el.clientHeight;
          if (score > bestScore) { bestScore = score; best = el; }
        }
      }
    }
    return best;
  }

  function scrollStep() {
    const tweets = document.querySelectorAll('[data-testid="tweet"]');
    const last = tweets[tweets.length - 1];
    if (last && last.scrollIntoView) last.scrollIntoView({ block: 'end' });
    const sc = biggestScroller();
    if (sc) sc.scrollTop = sc.scrollHeight;
    window.scrollTo(0, document.documentElement.scrollHeight);
  }

  async function run() {
    running = true;
    stats = { rounds: 0, stalls: 0, payloads: 0, height: 0 };
    POST({ kind: 'progress', phase: 'start', ...stats });
    // begin at the top: a tab left scrolled from a previous run would start from a mid-list
    // cursor and never fetch the newest bookmarks
    const sc0 = biggestScroller();
    if (sc0) sc0.scrollTop = 0;
    window.scrollTo(0, 0);
    await sleep(1200);
    if (!running) return;
    while (running) {
      if (pausedUntil > Date.now()) {
        await sleep(Math.min(2000, pausedUntil - Date.now()));
        continue;
      }
      const before = tweetCount();
      const payloadsBefore = stats.payloads;
      scrollStep();
      await sleep(nextDelay());
      if (!running) break;   // stopped while we were waiting — don't report progress again
      const after = tweetCount();
      stats.rounds++;
      stats.tweets = after;
      const grew = after > before || stats.payloads > payloadsBefore;
      if (grew) stats.stalls = 0; else stats.stalls++;
      stats.height = document.documentElement.scrollHeight;
      POST({ kind: 'progress', phase: 'scroll', ...stats });

      const tail = document.body ? document.body.innerText.slice(-2000) : '';
      const ended = END_RE.test(tail);
      const errored = ERROR_RE.test(tail);
      if (ended || errored || stats.stalls >= 5) {
        running = false;
        POST({ kind: 'done', ended, errored, ...stats });
        break;
      }
    }
  }

  window.addEventListener('message', (e) => {
    const d = e.data;
    if (!d || d.__xb !== 1) return;
    if (d.cmd === 'start') { if (!running) run(); }
    else if (d.cmd === 'stop') {
      running = false;
      POST({ kind: 'done', ended: false, ...stats });
    }
  });

  POST({ kind: 'ready' });
})();
