/* page.js — runs in the page's MAIN world on x.com.
 *
 * Two jobs:
 *   1. Observe the GraphQL responses X itself fetches. No cookies are read, no
 *      requests are forged, no transaction id is faked — X makes every request and
 *      we just read the JSON it gets back. Every response is reported with its
 *      operation name, so the popup can show exactly what was seen.
 *   2. Drive the scroll so the timeline keeps loading until it stops growing.
 */
(() => {
  if (window.__xbHooked) return;
  window.__xbHooked = true;

  const POST = (msg) => window.postMessage(Object.assign({ __xb: 1 }, msg), '*');
  // /graphql/<rotating query id>/<operation name>?variables=…
  const GQL_RE = /\/graphql\/[^/]+\/([A-Za-z0-9_]+)/i;
  const END_RE = /you.?re all caught up|you have reached the end|end of your bookmarks|no more bookmarks/i;
  // On the history/bookmarks route we read every GraphQL response's JSON; elsewhere
  // we only count operation names so normal browsing costs nothing.
  const deep = () => /^\/i\/(history|bookmarks)/.test(location.pathname);

  let stats = { rounds: 0, stalls: 0, payloads: 0, height: 0 };
  const ops = {};        // graphql operation name -> responses seen
  const other = {};      // non-graphql API path -> requests seen (diagnostics)
  let parseFails = 0;
  const assetRe = /\.(js|mjs|css|png|jpe?g|gif|webp|svg|woff2?|ico|mp4|json)$/i;

  function notePath(url) {
    try {
      const p = new URL(url, location.href).pathname;
      if (assetRe.test(p)) return;
      other[p] = (other[p] || 0) + 1;
    } catch (_) {}
  }

  function opOf(url) {
    const m = GQL_RE.exec(url || '');
    return m ? m[1] : null;
  }

  function seen(op) {
    ops[op] = (ops[op] || 0) + 1;
  }

  function emit(op, url, json) {
    seen(op);
    stats.payloads = Object.values(ops).reduce((a, b) => a + b, 0);
    POST({ kind: 'payload', op, url, json, ops, parseFails, other });
  }

  function fail(op, url, err) {
    parseFails++;
    seen(op);
    POST({ kind: 'debug', op, url, err: String((err && err.message) || err), ops, parseFails });
  }

  function handle(url, getJson) {
    const op = opOf(url);
    if (!op) return;
    if (!deep()) { seen(op); return; }
    getJson().then((j) => emit(op, url, j), (e) => fail(op, url, e));
  }

  const origFetch = window.fetch;
  if (typeof origFetch === 'function') {
    window.fetch = function (...args) {
      const p = origFetch.apply(this, args);
      try {
        const a0 = args[0];
        const url = typeof a0 === 'string' ? a0 : (a0 && a0.url) || '';
        if (opOf(url)) handle(url, () => p.then((res) => res.clone().json()));
        else if (url) notePath(url);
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
    // scrollIntoView works whatever the scroll container is
    if (last && last.scrollIntoView) last.scrollIntoView({ block: 'end' });
    const sc = biggestScroller();
    if (sc) sc.scrollTop = sc.scrollHeight;
    window.scrollTo(0, document.documentElement.scrollHeight);
  }

  async function run() {
    running = true;
    stats = { rounds: 0, stalls: 0, payloads: 0, height: 0 };
    POST({ kind: 'progress', phase: 'start', ...stats, ops, parseFails, other });
    while (running) {
      const before = tweetCount();
      const payloadsBefore = stats.payloads;
      scrollStep();
      await sleep(2200);
      const after = tweetCount();
      stats.rounds++;
      stats.tweets = after;
      // progress = more tweet cards, or more responses, or a taller document
      const grew = after > before || stats.payloads > payloadsBefore;
      if (grew) stats.stalls = 0; else stats.stalls++;
      stats.height = document.documentElement.scrollHeight;
      stats.payloads = Object.values(ops).reduce((a, b) => a + b, 0);
      POST({ kind: 'progress', phase: 'scroll', ...stats, ops, parseFails, other });

      const ended = END_RE.test(document.body ? document.body.innerText.slice(-2000) : '');
      if (ended || stats.stalls >= 5) {
        running = false;
        POST({ kind: 'done', ended, ...stats, ops, parseFails, other });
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
      POST({ kind: 'done', ended: false, ...stats, ops, parseFails, other });
    }
  });

  POST({ kind: 'ready', ops, parseFails, other });
})();