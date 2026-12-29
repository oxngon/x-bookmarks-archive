/* popup.js — UI + export. Reads records from chrome.storage.local. */
const XB = globalThis.XB;
const STORE = 'xb_records';
const META = 'xb_meta';
const $ = (s) => document.querySelector(s);

let records = [];
let tabId = null;
let tabUrl = '';

function download(name, text, mime) {
  const blob = new Blob([text], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url; a.download = name;
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 4000);
}

async function refresh() {
  const got = await chrome.storage.local.get([STORE, META]);
  records = Object.values(got[STORE] || {});
  $('#count').textContent = records.length;
  const m = got[META];
  if (m && m.ops && Object.keys(m.ops).length) $('#ops').textContent = 'graphql: ' + fmtOps(m.ops);
  $('#last').textContent = m && m.updated_at
    ? `last capture ${m.updated_at.slice(0, 16).replace('T', ' ')} UTC`
    : 'no capture yet';
  const onBm = /\/(i\/bookmarks|i\/history)/.test(tabUrl || '');
  $('#warn').style.display = onBm ? 'none' : 'block';
  $('#warn').textContent = onBm ? '' : 'Open x.com/i/history and click the Bookmarks tab first.';
}

function fmtOps(ops) {
  const e = Object.entries(ops || {}).sort((a, b) => b[1] - a[1]);
  return e.length ? e.map(([k, v]) => `${k}\u00d7${v}`).join(' \u00b7 ') : '';
}

async function poll() {
  if (tabId == null) return;
  try {
    const st = await chrome.tabs.sendMessage(tabId, { cmd: 'status' });
    if (st && st.last && st.last.phase && st.last.phase !== 'idle') {
      const l = st.last;
      $('#status').textContent = l.phase === 'done'
        ? `done — ${st.count} bookmarks${l.ended ? ' (end of list reached)' : ''}`
        : `capturing… ${l.payloads || 0} graphql responses, ${st.count} bookmarks`;
      const o = fmtOps(l.ops);
      const oo = fmtOps(l.other);
      $('#ops').textContent = (o ? 'graphql: ' + o : '') + (oo ? (o ? '\n' : '') + 'other: ' + oo : '');
    }
  } catch (_) { /* tab may have navigated */ }
}

async function send(cmd) {
  // Re-query: the popup is always opened over the tab the user is looking at,
  // and the active tab can change between popup load and the click.
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  if (tab) { tabId = tab.id; tabUrl = tab.url || ''; }
  if (tabId == null) return;
  chrome.tabs.sendMessage(tabId, { cmd }, () => {
    if (chrome.runtime.lastError) $('#status').textContent = 'Reload the x.com tab, then try again.';
  });
}

async function main() {
  const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
  if (tab) { tabId = tab.id; tabUrl = tab.url || ''; }
  await refresh();

  $('#start').onclick = () => { $('#status').textContent = 'starting…'; send('start'); };
  $('#stop').onclick = () => send('stop');
  $('#open').onclick = () => chrome.tabs.create({ url: 'https://x.com/i/history' });
  $('#dbg').onclick = async () => {
    const st = await chrome.storage.local.get([META]);
    const m = st[META] || {};
    const out = { count: records.length, ops: m.ops || {}, recOps: m.recOps || {}, other: m.other || {},
                  parseFails: m.parseFails || 0, rounds: m.rounds || 0, ended: !!m.ended,
                  sample: records.length ? undefined : m.sample };
    const txt = JSON.stringify(out, null, 1);
    try { await navigator.clipboard.writeText(txt); $('#status').textContent = 'debug json copied to clipboard'; }
    catch (_) { download('xb-debug.json', txt, 'application/json'); $('#status').textContent = 'debug json saved'; }
  };
  $('#clear').onclick = () => {
    chrome.storage.local.remove([STORE, META]).then(() => { $('#status').textContent = 'cleared'; refresh(); });
  };

  $('#json').onclick = () => {
    if (!records.length) { $('#status').textContent = 'nothing captured yet — run Start capture first'; return; }
    download('bookmarks.json', JSON.stringify(XB.sortRecords(records), null, 1), 'application/json');
  };
  $('#csv').onclick = () => {
    if (!records.length) { $('#status').textContent = 'nothing captured yet — run Start capture first'; return; }
    download('bookmarks.csv', XB.toCsv(records), 'text/csv');
  };
  $('#html').onclick = async () => {
    if (!records.length) { $('#status').textContent = 'nothing captured yet — run Start capture first'; return; }
    $('#status').textContent = 'building archive…';
    try {
      const tpl = await (await fetch(chrome.runtime.getURL('lib/viewer.html'))).text();
      const classified = XB.classifyAll(records);
      const html = XB.buildArchive(classified, tpl, { title: 'X bookmarks' });
      download('bookmarks.html', html, 'text/html');
      $('#status').textContent = `built ${records.length} bookmarks → bookmarks.html`;
    } catch (e) {
      $('#status').textContent = 'build failed: ' + e.message;
    }
  };

  chrome.runtime.onMessage.addListener((msg) => {
    if (msg && msg.type === 'xb-progress') {
      $('#status').textContent = msg.phase === 'done'
        ? `done — ${msg.count} bookmarks${msg.ended ? ' (end of list reached)' : ''}`
        : `capturing… ${msg.payloads || 0} graphql responses, ${msg.count} bookmarks`;
      refresh();
    }
  });

  poll();
  setInterval(poll, 900);
}
main();
