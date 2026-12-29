/* popup.js — UI, exports, optional AI classification. Records live in chrome.storage.local. */
const XB = globalThis.XB;
const STORE = 'xb_records';
const META = 'xb_meta';
const AI = 'xb_ai';
// bump when viewer.html changes shape — it invalidates every cached archive
const ARCHIVE_VERSION = '1';
const $ = (s) => document.querySelector(s);

let records = [];
let meta = {};
let tabId = null;
let tabUrl = '';
let running = false;
let mode = 'openx';
let stoppedAt = 0;   // ignore progress that was already in flight when the user pressed Stop

/* ---------- helpers ---------- */

function download(name, text, mime) {
  const url = URL.createObjectURL(new Blob([text], { type: mime }));
  const a = document.createElement('a');
  a.href = url; a.download = name;
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 4000);
}

const fmtDate = (iso) => {
  if (!iso) return '';
  const d = new Date(iso);
  return d.toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' }) + ' · ' +
    d.toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit' });
};

function setStatus(t) { $('#status').textContent = t || ''; }

async function refresh() {
  const got = await chrome.storage.local.get([STORE, META]);
  records = Object.values(got[STORE] || {});
  meta = got[META] || {};
  $('#count').textContent = records.length;
  $('#last').textContent = meta.updated_at
    ? 'last snapshot ' + fmtDate(meta.updated_at)
    : 'no snapshot yet';
  // mode is owned by poll(): it asks the page itself, and a URL heuristic only as fallback
  $('#html').disabled = !records.length;
  for (const id of ['#json', '#csv', '#rebuild']) $(id).classList.toggle('off', !records.length);
}

// What the primary button should do, based on where the tab is right now.
function setMode(m) {
  mode = m;
  const hint = {
    openx: 'No bookmarks tab open — this will open one.',
    goto: 'You are on X, but not on your bookmarks page.',
    ready: 'Ready — keep this tab in front while it scrolls.',
  }[m];
  $('#hint').textContent = running ? 'Capturing — keep this tab in front.' : hint;
  if (!running) {
    $('#primary').textContent = m === 'openx' ? 'Open x.com bookmarks' : m === 'goto' ? 'Go to bookmarks' : 'Start capture';
    $('#primary').classList.remove('stop');
  }
}

function setRunning(on) {
  running = on;
  const b = $('#primary');
  if (on) { b.textContent = 'Stop capture'; b.classList.add('stop'); }
  else { b.classList.remove('stop'); setMode(mode); }
  $('#bar').classList.toggle('run', on);
  if (!on) $('#bar').querySelector('i').style.width = '';
}

/* ---------- capture ---------- */

async function send(cmd) {
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  if (tab) { tabId = tab.id; tabUrl = tab.url || ''; }
  if (tabId == null) return;
  chrome.tabs.sendMessage(tabId, { cmd }, () => {
    if (chrome.runtime.lastError) setStatus('Reload the x.com tab, then try again.');
  });
}

async function poll() {
  // follow whichever tab is in front
  const [cur] = await chrome.tabs.query({ active: true, currentWindow: true });
  if (cur) { tabId = cur.id; if (cur.url && cur.url !== tabUrl) { tabUrl = cur.url; refresh(); } }
  if (tabId == null) return;
  try {
    const st = await chrome.tabs.sendMessage(tabId, { cmd: 'status' });
    if (!st || !st.last) return;
    // the page itself says whether it is a bookmarks route — better than guessing from the URL
    if (!running) {
      const urlSaysYes = /\/(i\/history|i\/bookmarks)/.test(tabUrl || '');
      const route = urlSaysYes || st.route === true;
      setMode(route ? 'ready' : 'goto');
    }
    const l = st.last;
    if (l.phase === 'starting' || l.phase === 'start' || l.phase === 'scroll' || l.phase === 'capture') {
      if (Date.now() - stoppedAt < 3000) return;
      setRunning(true);
      $('#count').textContent = st.count;
      setStatus(`Capturing… ${st.count} posts`);
    } else if (l.phase === 'waiting') {
      setStatus('Rate limited by X — waiting 30s…');
    } else if (l.phase === 'done') {
      setRunning(false);
      const tail = l.errored ? ' (X showed an error — try again later)' : l.ended ? ' (end of list)' : '';
      setStatus(`Done — ${st.count} posts${tail}`);
      refresh().then(autoBuild);
    }
  } catch (_) {
    // no content script here (yet): decide from the URL, and don't flicker while a
    // bookmarks page is still loading
    if (running) return;
    const u = tabUrl || '';
    if (/\/(i\/history|i\/bookmarks)/.test(u)) return;
    setMode(/^https:\/\/(x|twitter)\.com\//.test(u) ? 'goto' : 'openx');
  }
}

/* ---------- archive (cached) ---------- */

function hash(s) {
  let h = 5381;
  for (let i = 0; i < s.length; i++) h = ((h << 5) + h + s.charCodeAt(i)) | 0;
  return (h >>> 0).toString(36);
}

// A stamp of everything the archive depends on: the records, their labels, and the template.
// Same stamp → the cached HTML is still valid, no need to classify or rebuild.
function archiveStamp() {
  const parts = records.map((r) => r.tweet_id + '\u0001' + (r.cat || '') + '\u0001' + (r.cat_source || ''));
  parts.sort();
  return ARCHIVE_VERSION + ':' + records.length + ':' + hash(parts.join('\n'));
}

async function ensureArchive(force) {
  if (!records.length) return null;
  const stamp = archiveStamp();
  const got = await chrome.storage.local.get(['xb_html', 'xb_html_ver']);
  if (!force && got.xb_html && got.xb_html_ver === stamp) return { html: got.xb_html, cached: true };
  setStatus('Building archive…');
  const tpl = await (await fetch(chrome.runtime.getURL('lib/viewer.html'))).text();
  const html = XB.buildArchive(XB.classifyAll(records), tpl, {
    title: 'X bookmarks',
    meta: { count: records.length, captured_at: meta.updated_at || null, prev_at: meta.prev_at || null },
  });
  await chrome.storage.local.set({ xb_html: html, xb_html_ver: stamp });
  return { html, cached: false };
}

async function openArchive() {
  if (!records.length) { setStatus('Nothing captured yet.'); return; }
  try {
    const r = await ensureArchive(false);
    chrome.tabs.create({ url: chrome.runtime.getURL('host.html') });
    setStatus(r.cached ? 'Opened the cached archive.' : 'Archive built and opened.');
  } catch (e) {
    setStatus('Build failed: ' + e.message);
  }
}

async function rebuildArchive(e) {
  if (e) e.preventDefault();
  if (!records.length) { setStatus('Nothing captured yet.'); return; }
  try {
    const r = await ensureArchive(true);
    download('bookmarks.html', r.html, 'text/html');
    chrome.tabs.create({ url: chrome.runtime.getURL('host.html') });
    setStatus('Rebuilt — opened and saved to Downloads.');
  } catch (e) {
    setStatus('Build failed: ' + e.message);
  }
}

// after a capture ends, build once in the background so the next Open is instant
function autoBuild() {
  ensureArchive(false).catch(() => {});
}

/* ---------- optional AI classification ---------- */

const aiCfg = () => ({
  base: ($('#base').value || 'https://api.openai.com/v1').trim(),
  model: ($('#model').value || 'gpt-4o-mini').trim(),
  key: ($('#key').value || '').trim(),
  on: $('#aiOn').checked,
  tax: ($('#tax').value || '').split('\n').map((s) => s.trim()).filter(Boolean),
});

const slug = (s) => s.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');

async function llm(cfg, messages) {
  const url = cfg.base.replace(/\/+$/, '') + '/chat/completions';
  const body = { model: cfg.model, messages, temperature: 0 };
  let res = await fetch(url, {
    method: 'POST',
    headers: { 'content-type': 'application/json', authorization: 'Bearer ' + cfg.key },
    body: JSON.stringify(Object.assign({ response_format: { type: 'json_object' } }, body)),
  });
  if (!res.ok && res.status === 400) {
    // some endpoints reject response_format — retry plain
    res = await fetch(url, {
      method: 'POST',
      headers: { 'content-type': 'application/json', authorization: 'Bearer ' + cfg.key },
      body: JSON.stringify(body),
    });
  }
  if (!res.ok) throw new Error('HTTP ' + res.status + ': ' + (await res.text()).slice(0, 160));
  const j = await res.json();
  const txt = j.choices && j.choices[0] && j.choices[0].message && j.choices[0].message.content;
  return JSON.parse(txt.replace(/^```(?:json)?/i, '').replace(/```$/, '').trim());
}

async function ensureOrigin(cfg) {
  let origin;
  try { origin = new URL(cfg.base).origin + '/*'; } catch (_) { throw new Error('Bad API base URL'); }
  const has = await chrome.permissions.contains({ origins: [origin] });
  if (!has) {
    const ok = await chrome.permissions.request({ origins: [origin] });
    if (!ok) throw new Error('Permission for ' + origin + ' was not granted');
  }
}

async function proposeTaxonomy(cfg) {
  const sample = records.slice(0, 220).map((r) => r.text.replace(/\s+/g, ' ').slice(0, 220)).join('\n---\n');
  const out = await llm(cfg, [
    { role: 'system', content: 'You design concise bookmark taxonomies. Reply with JSON only: {"categories":["Label", ...]}. 8 to 14 labels, Title Case, mutually exclusive, short (1-4 words), specific to the library you are shown. No generic labels like "Misc" or "Other".' },
    { role: 'user', content: 'Here is a sample of the library:\n\n' + sample },
  ]);
  const cats = (out.categories || []).map(String).filter(Boolean);
  if (cats.length < 3) throw new Error('Model returned too few categories');
  return cats;
}

async function classifyWithAI() {
  const cfg = aiCfg();
  if (!cfg.key) { $('#aiStatus').textContent = 'Add an API key first.'; return; }
  if (!records.length) { $('#aiStatus').textContent = 'Capture some bookmarks first.'; return; }
  const btn = $('#aiGo');
  btn.disabled = true;
  try {
    await ensureOrigin(cfg);
    if (!cfg.tax.length) {
      $('#aiStatus').textContent = 'Proposing categories…';
      cfg.tax = await proposeTaxonomy(cfg);
      $('#tax').value = cfg.tax.join('\n');
      await saveAi(cfg);
      $('#aiStatus').textContent = 'Proposed ' + cfg.tax.length + ' categories — edit the list above if you like, then press Classify again.';
      btn.disabled = false;
      return;
    }
    const cats = cfg.tax.map((label) => ({ slug: slug(label), label }));
    const todo = records.filter((r) => !(r.cat_source === 'llm' && r.cat && cats.some((c) => c.slug === r.cat)));
    let done = 0;
    for (let i = 0; i < todo.length; i += 40) {
      const batch = todo.slice(i, i + 40);
      const items = batch.map((r) => ({ id: r.tweet_id, text: r.text.replace(/\s+/g, ' ').slice(0, 600) }));
      $('#aiStatus').textContent = `Classifying ${done}/${todo.length}…`;
      const out = await llm(cfg, [
        { role: 'system', content: 'You label saved posts. Reply with JSON only: {"items":[{"id":"…","category":"…","tags":["…"],"actionable":true|false}]}. "category" must be exactly one of: ' + cats.map((c) => c.label).join(', ') + '. Use 1-3 lowercase tags. actionable = the post gives something to do, try, read or build (how-to, list, tool, prompt, repo). Return one item per input id, same ids.' },
        { role: 'user', content: JSON.stringify(items) },
      ]);
      const byId = new Map((out.items || []).map((x) => [String(x.id), x]));
      const patch = {};
      for (const r of batch) {
        const hit = byId.get(String(r.tweet_id));
        if (!hit) continue;
        const c = cats.find((x) => x.label === hit.category || x.slug === slug(String(hit.category || ''))) || null;
        r.cat = c ? c.slug : 'misc';
        r.cat_label = c ? c.label : 'Unclassified';
        r.tags = (hit.tags || []).slice(0, 4).map((t) => String(t).toLowerCase());
        r.actionable = !!hit.actionable;
        r.cat_source = 'llm';
        patch[r.tweet_id] = r;
      }
      done += batch.length;
      await chrome.storage.local.set({ [STORE]: Object.fromEntries(records.map((r) => [r.tweet_id, r])) });
      $('#aiStatus').textContent = `Classifying ${done}/${todo.length}…`;
    }
    await refresh();
    $('#aiStatus').textContent = todo.length
      ? `Classified ${todo.length} posts with ${cfg.model}.`
      : 'Already classified with this taxonomy.';
  } catch (e) {
    $('#aiStatus').textContent = 'AI failed: ' + e.message;
  }
  btn.disabled = false;
}

async function saveAi(cfg) {
  await chrome.storage.local.set({ [AI]: cfg });
}

async function loadAi() {
  const got = await chrome.storage.local.get([AI]);
  const c = got[AI] || {};
  $('#aiOn').checked = !!c.on;
  $('#base').value = c.base || '';
  $('#model').value = c.model || '';
  $('#key').value = c.key || '';
  $('#tax').value = (c.tax || []).join('\n');
}

/* ---------- main ---------- */

async function main() {
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  if (tab) { tabId = tab.id; tabUrl = tab.url || ''; }
  await refresh();
  await loadAi();

  $('#primary').onclick = async () => {
    if (running) {
      stoppedAt = Date.now();
      await send('stop');
      setRunning(false);
      setStatus('Stopped — captured posts are kept.');
      return;
    }
    if (mode === 'openx') {
      const t = await chrome.tabs.create({ url: 'https://x.com/i/history' });
      tabId = t.id; tabUrl = t.url || 'https://x.com/i/history';
      setStatus('Opened — pick the Bookmarks tab, then press Start capture.');
      setTimeout(refresh, 1200);
      return;
    }
    if (mode === 'goto') {
      await chrome.tabs.update(tabId, { url: 'https://x.com/i/history' });
      setStatus('Opening your bookmarks…');
      setTimeout(refresh, 1500);
      return;
    }
    setStatus('Starting…'); await send('start');
  };

  $('#html').onclick = openArchive;
  $('#rebuild').onclick = rebuildArchive;
  $('#json').onclick = (e) => {
    e.preventDefault();
    if (!records.length) { setStatus('Nothing captured yet.'); return; }
    download('bookmarks.json', JSON.stringify(XB.sortRecords(records), null, 1), 'application/json');
  };
  $('#csv').onclick = (e) => {
    e.preventDefault();
    if (!records.length) { setStatus('Nothing captured yet.'); return; }
    download('bookmarks.csv', XB.toCsv(records), 'text/csv');
  };

  $('#gear').onclick = () => {
    const s = $('#settings');
    const on = s.classList.toggle('on');
    $('#main').style.display = on ? 'none' : '';
    $('#gear').textContent = on ? 'Done' : 'Settings';
  };

  $('#aiGo').onclick = classifyWithAI;
  $('#aiReset').onclick = async () => {
    for (const r of records) { delete r.cat_source; delete r.cat_label; }
    await chrome.storage.local.set({ [STORE]: Object.fromEntries(records.map((r) => [r.tweet_id, r])) });
    await refresh();
    $('#aiStatus').textContent = 'AI labels cleared — back to the offline classifier.';
  };

  $('#openx').onclick = (e) => { e.preventDefault(); chrome.tabs.create({ url: 'https://x.com/i/history' }); };
  $('#clear').onclick = async (e) => {
    e.preventDefault();
    await chrome.storage.local.remove([STORE, META, 'xb_html', 'xb_html_ver']);
    await refresh();
    $('#aiStatus').textContent = 'Cleared.';
  };
  $('#import').onclick = (e) => { e.preventDefault(); $('#file').click(); };
  $('#file').onchange = async (e) => {
    const f = e.target.files[0];
    if (!f) return;
    try {
      const arr = JSON.parse(await f.text());
      const list = Array.isArray(arr) ? arr : Object.values(arr);
      const map = new Map(records.map((r) => [r.tweet_id, r]));
      let added = 0;
      for (const r of list) { if (r && r.tweet_id && !map.has(r.tweet_id)) { map.set(r.tweet_id, r); added++; } }
      records = [...map.values()];
      meta = Object.assign({}, meta, { count: records.length, updated_at: meta.updated_at || new Date().toISOString() });
      await chrome.storage.local.set({ [STORE]: Object.fromEntries(records.map((r) => [r.tweet_id, r])), [META]: meta });
      await refresh();
      $('#aiStatus').textContent = `Imported ${added} posts (${records.length} total).`;
    } catch (err) { $('#aiStatus').textContent = 'Import failed: ' + err.message; }
    e.target.value = '';
  };

  chrome.runtime.onMessage.addListener((msg) => {
    if (!msg || msg.type !== 'xb-progress') return;
    if (msg.phase === 'done') { setRunning(false); refresh().then(autoBuild); return; }
    // only a fresh run can put the popup back into "capturing" — late payloads after
    // Stop must not resurrect it
    if (msg.phase === 'start' || msg.phase === 'starting') {
      if (Date.now() - stoppedAt < 1500) return;
      setRunning(true);
      if (typeof msg.count === 'number') $('#count').textContent = msg.count;
      setStatus(`Capturing… ${msg.count} posts`);
      return;
    }
    if (!running) return;
    if (msg.phase === 'waiting') { setStatus('Rate limited by X — waiting 30s…'); return; }
    if (msg.phase === 'capture' || msg.phase === 'scroll') {
      if (typeof msg.count === 'number') $('#count').textContent = msg.count;
      setStatus(`Capturing… ${msg.count} posts`);
    }
  });

  poll();
  setInterval(poll, 900);
}
main();
