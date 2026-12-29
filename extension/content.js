/* content.js — isolated-world bridge: receives captured payloads from page.js,
 * extracts records with XB.extractEntries, keeps them in chrome.storage.local.
 * Loaded after lib/extract.js, so both share this isolated global scope.
 */
(() => {
  const XB = globalThis.XB;
  const STORE = 'xb_records';
  const META = 'xb_meta';

  let records = new Map();   // tweet_id -> record
  let dirty = 0;
  let last = { phase: 'idle', rounds: 0, payloads: 0, ended: false };

  const load = async () => {
    const got = await chrome.storage.local.get([STORE, META]);
    records = new Map(Object.entries(got[STORE] || {}));
    const m = got[META];
    // a stored phase is history, not live state — a fresh page is never mid-capture
    if (m) last = Object.assign({}, last, m, { phase: 'idle' });
  };
  const loadP = load();

  const flush = async () => {
    if (!dirty) return;
    dirty = 0;
    await chrome.storage.local.set({
      [STORE]: Object.fromEntries(records),
      [META]: Object.assign({}, last, { count: records.size, updated_at: new Date().toISOString() }),
    });
  };

  const notify = (msg) => { try { chrome.runtime.sendMessage(msg).catch(() => {}); } catch (_) {} };

  window.addEventListener('message', async (e) => {
    if (e.source !== window) return;
    const d = e.data;
    if (!d || d.__xb !== 1) return;

    if (d.kind === 'payload') {
      await loadP;
      let recs = [];
      try { recs = XB.extractEntries(d.json); } catch (_) { recs = []; }
      const now = new Date().toISOString();
      let added = 0;
      for (const r of recs) {
        if (!r.tweet_id) continue;
        const prev = records.get(r.tweet_id);
        if (!prev) { records.set(r.tweet_id, Object.assign({ first_seen_at: now }, r)); added++; }
        else if ((r.text || '').length > (prev.text || '').length || (!prev.bookmarked_at && r.bookmarked_at)) {
          records.set(r.tweet_id, Object.assign({}, prev, r));
        }
      }
      dirty += added ? 1 : 0;
      if (dirty >= 3) await flush();
      notify({ type: 'xb-progress', phase: 'capture', added, count: records.size });
    } else if (d.kind === 'progress') {
      last = Object.assign({}, last, {
        phase: d.phase, rounds: d.rounds, payloads: d.payloads, ended: false,
      });
      notify({ type: 'xb-progress', phase: d.phase, payloads: d.payloads, count: records.size });
    } else if (d.kind === 'done') {
      last = Object.assign({}, last, { phase: 'done', rounds: d.rounds, payloads: d.payloads, ended: !!d.ended });
      await flush();
      notify({ type: 'xb-progress', phase: 'done', ended: !!d.ended, count: records.size });
    } else if (d.kind === 'ratelimit') {
      last.phase = 'waiting';
      notify({ type: 'xb-progress', phase: 'waiting', count: records.size });
    } else if (d.kind === 'ready') {
      notify({ type: 'xb-progress', phase: 'ready', count: records.size });
    }
  });

  chrome.runtime.onMessage.addListener((msg, _sender, sendResponse) => {
    if (!msg || !msg.cmd) return;
    if (msg.cmd === 'start') {
      // remember when the previous snapshot was taken, so "new since" works later
      last = Object.assign({}, last, { phase: 'starting', prev_at: last.updated_at || null });
      window.postMessage({ __xb: 1, cmd: 'start' }, '*');
      sendResponse({ ok: true, count: records.size });
    } else if (msg.cmd === 'stop') {
      window.postMessage({ __xb: 1, cmd: 'stop' }, '*');
      sendResponse({ ok: true });
    } else if (msg.cmd === 'status') {
      const route = /^\/i\/(history|bookmarks)/.test(location.pathname);
      sendResponse({ ok: true, count: records.size, last, route });
    } else if (msg.cmd === 'clear') {
      records = new Map();
      last = { phase: 'idle', rounds: 0, payloads: 0, ended: false };
      chrome.storage.local.remove([STORE, META]).then(() => sendResponse({ ok: true }));
      return true;
    }
    return false;
  });
})();
