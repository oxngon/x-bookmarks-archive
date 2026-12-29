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
  let last = { phase: 'idle', rounds: 0, stalls: 0, payloads: 0, ended: false, ops: {}, recOps: {} };

  const load = async () => {
    const got = await chrome.storage.local.get([STORE, META]);
    records = new Map(Object.entries(got[STORE] || {}));
  };
  const loadP = load();

  const flush = async () => {
    if (!dirty) return;
    dirty = 0;
    const obj = Object.fromEntries(records);
    await chrome.storage.local.set({
      [STORE]: obj,
      [META]: Object.assign({}, last, { count: records.size, updated_at: new Date().toISOString() }),
    });
  };

  const notify = (msg) => { try { chrome.runtime.sendMessage(msg).catch(() => {}); } catch (_) {} };

  // Structural skeleton of one payload — keys and types only, no tweet text.
  // Only kept when the run captured nothing, so we can see shape drift.
  function skel(o, depth) {
    if (depth <= 0) return typeof o;
    if (Array.isArray(o)) return o.length ? [skel(o[0], depth - 1)] : [];
    if (o && typeof o === 'object') {
      const out = {};
      for (const k of Object.keys(o).slice(0, 40)) out[k] = skel(o[k], depth - 1);
      return out;
    }
    return typeof o === 'string' ? 'str:' + o.slice(0, 32) : typeof o;
  }

  window.addEventListener('message', async (e) => {
    if (e.source !== window) return;
    const d = e.data;
    if (!d || d.__xb !== 1) return;

    if (d.kind === 'payload') {
      await loadP;
      let recs = [];
      try { recs = XB.extractEntries(d.json); } catch (err) { recs = []; }
      const op = d.op || '?';
      if (!last.sample) last.sample = { op, keys: skel(d.json, 3) };
      last.ops = d.ops || last.ops;
      last.other = d.other || last.other;
      last.recOps = last.recOps || {};
      if (recs.length) last.recOps[op] = (last.recOps[op] || 0) + recs.length;
      let added = 0;
      for (const r of recs) {
        if (!r.tweet_id) continue;
        const prev = records.get(r.tweet_id);
        if (!prev) { records.set(r.tweet_id, Object.assign({ _op: op }, r)); added++; }
        else if ((r.text || '').length > (prev.text || '').length || (!prev.bookmarked_at && r.bookmarked_at)) {
          records.set(r.tweet_id, Object.assign({}, prev, r));
        }
      }
      dirty += added ? 1 : 0;
      if (dirty >= 3) await flush();
      notify({ type: 'xb-progress', phase: 'capture', added, count: records.size, op });
    } else if (d.kind === 'progress') {
      last = Object.assign({}, last, {
        phase: d.phase, rounds: d.rounds, stalls: d.stalls, payloads: d.payloads,
        ended: false, ops: d.ops || last.ops, other: d.other || last.other, parseFails: d.parseFails || 0,
      });
      notify({ type: 'xb-progress', phase: d.phase, rounds: d.rounds, payloads: d.payloads, count: records.size });
    } else if (d.kind === 'done') {
      last = Object.assign({}, last, {
        phase: 'done', rounds: d.rounds, stalls: d.stalls, payloads: d.payloads,
        ended: !!d.ended, ops: d.ops || last.ops, other: d.other || last.other, parseFails: d.parseFails || 0,
      });
      await flush();
      notify({ type: 'xb-progress', phase: 'done', ended: !!d.ended, count: records.size });
    } else if (d.kind === 'debug') {
      last.ops = d.ops || last.ops;
      last.other = d.other || last.other;
      last.parseFails = d.parseFails || 0;
      notify({ type: 'xb-progress', phase: 'debug', count: records.size });
    } else if (d.kind === 'ready') {
      last.ops = d.ops || last.ops;
      last.other = d.other || last.other;
      notify({ type: 'xb-progress', phase: 'ready', count: records.size });
    }
  });

  chrome.runtime.onMessage.addListener((msg, _sender, sendResponse) => {
    if (!msg || !msg.cmd) return;
    if (msg.cmd === 'start') {
      window.postMessage({ __xb: 1, cmd: 'start' }, '*');
      sendResponse({ ok: true, count: records.size });
    } else if (msg.cmd === 'stop') {
      window.postMessage({ __xb: 1, cmd: 'stop' }, '*');
      sendResponse({ ok: true });
    } else if (msg.cmd === 'status') {
      sendResponse({ ok: true, count: records.size, last });
    } else if (msg.cmd === 'clear') {
      records = new Map();
      chrome.storage.local.remove([STORE, META]).then(() => sendResponse({ ok: true }));
      return true;
    }
    return false;
  });
})();
