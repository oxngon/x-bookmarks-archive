/* page.js — runs in the page's MAIN world on x.com.
 *
 * Two jobs:
 *   1. Observe the bookmarks timeline responses X itself fetches (no cookies are
 *      read, no requests are forged, no transaction id is faked — X makes every
 *      request and we just read the JSON it gets back).
 *   2. Drive the scroll so the timeline keeps loading until it stops growing.
 */
(() => {
  if (window.__xbHooked) return;
  window.__xbHooked = true;

  const POST = (msg) => window.postMessage(Object.assign({ __xb: 1 }, msg), '*');
  // Any GraphQL operation whose name mentions Bookmark: Bookmarks, BookmarkSearchTimeline,
  // BookmarksTimeline, BookmarkFolderTimeline, … The query id in front of it rotates, so
  // matching the operation name is the part that stays stable.
  const BOOKMARK_RE = /\/graphql\/[^/]+\/[A-Za-z]*Bookmark[A-Za-z]*/i;
  const END_RE = /you.?re all caught up|you have reached the end|end of your bookmarks|no more bookmarks/i;

  // ---------- capture ----------
  function looksBookmarked(url) {
    return typeof url === 'string' && BOOKMARK_RE.test(url);
  }

  let stats = { rounds: 0, stalls: 0, payloads: 0, height: 0 };

  function emit(url, json) {
    if (!json || !json.data) return;
    stats.payloads++;
    POST({ kind: 'payload', url, json });
  }

  const origFetch = window.fetch;
  if (typeof origFetch === 'function') {
    window.fetch = function (...args) {
      const p = origFetch.apply(this, args);
      try {
        const a0 = args[0];
        const url = typeof a0 === 'string' ? a0 : (a0 && a0.url) || '';
        if (looksBookmarked(url)) {
          p.then((res) => res.clone().json().then((j) => emit(url, j)).catch(() => {}), () => {});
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
      if (looksBookmarked(this.__xbUrl)) {
        this.addEventListener('load', () => {
          try { if (this.responseType === '' || this.responseType === 'text') emit(this.__xbUrl, JSON.parse(this.responseText)); } catch (_) {}
        });
      }
      return send.apply(this, args);
    };
  }

  // ---------- scroll driver ----------
  let running = false;

  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

  async function run() {
    running = true;
    stats = { rounds: 0, stalls: 0, payloads: 0, height: 0 };
    POST({ kind: 'progress', phase: 'start', ...stats });
    while (running) {
      const before = document.documentElement.scrollHeight;
      window.scrollTo(0, before);
      // some layouts scroll an inner container instead of the window
      const main = document.querySelector('[data-testid="primaryColumn"]') || document.scrollingElement;
      if (main && main.scrollTop !== undefined) {
        main.scrollTop = main.scrollHeight;
      }
      await sleep(2200);
      const after = document.documentElement.scrollHeight;
      stats.rounds++;
      if (after > before) stats.stalls = 0; else stats.stalls++;
      stats.height = after;
      POST({ kind: 'progress', phase: 'scroll', ...stats });

      const ended = END_RE.test(document.body ? document.body.innerText.slice(-2000) : '');
      if (ended || stats.stalls >= 4) {
        running = false;
        POST({ kind: 'done', ended, ...stats });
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
