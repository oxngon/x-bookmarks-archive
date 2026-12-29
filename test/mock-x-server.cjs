// mock X bookmarks timeline server for the extension e2e test
const http = require('node:http');
const fs = require('node:fs');

const PORT = Number(process.env.PORT || 8899);
const path = require('node:path');
// your own X payload dump: [{content:{content:{tweet_results:{...}}}}] — not shipped, it is your data
const FIX = process.env.FIX || path.join(__dirname, 'fixtures', 'bookmarks-raw.json');
const raw = JSON.parse(fs.readFileSync(FIX, 'utf8'));
const entries = (Array.isArray(raw) ? raw : raw.bookmarks).filter(e =>
  e.content && e.content.content && e.content.content.tweet_results);
const PAGE = 60;

const page = `<!DOCTYPE html><html><head><meta charset="utf-8"><title>mock x</title>
<style>body{margin:0;background:#111;color:#ddd;font:14px sans-serif}
.it{border-bottom:1px solid #333;padding:14px;height:110px;box-sizing:border-box}
#top{height:120px;display:flex;align-items:center;justify-content:center}</style></head>
<body><div id="top">Bookmarks</div><div id="feed"></div>
<script>
let cursor = 0, loading = false, finished = false, pages = 0;
const feed = document.getElementById('feed');
async function load() {
  if (loading || finished) return;
  loading = true;
  const r = await fetch('/graphql/abc123/Bookmarks?cursor=' + cursor + '&count=60');
  const j = await r.json();
  const items = (j.data && j.data.bookmark_timeline_v2.timeline.instructions[0].entries) || [];
  if (!items.length) { finished = true; }
  for (const e of items) {
    const d = document.createElement('div'); d.className = 'it'; d.setAttribute('data-testid', 'tweet');
    d.textContent = e.entry_id; feed.appendChild(d);
  }
  cursor += items.length; pages++;
  if (pages * 60 >= 707) { finished = true;
    const end = document.createElement('div'); end.id = 'end';
    end.textContent = "You're all caught up"; document.body.appendChild(end); }
  loading = false;
}
window.addEventListener('scroll', () => {
  if (window.innerHeight + window.scrollY >= document.documentElement.scrollHeight - 400) load();
});
load();
</script></body></html>`;

http.createServer((req, res) => {
  const u = new URL(req.url, 'http://localhost');
  if (u.pathname === '/i/history' || u.pathname === '/i/bookmarks') {
    // x.com sends this; it is what breaks popups from a sandboxed (opaque-origin) frame
    res.writeHead(200, { 'content-type': 'text/html', 'cross-origin-resource-policy': 'same-origin', 'x-frame-options': 'SAMEORIGIN' });
    return res.end(page);
  }
  if (/\/graphql\/[^/]+\/Bookmarks$/.test(u.pathname)) {
    const c = Number(u.searchParams.get('cursor') || 0);
    const slice = entries.slice(c, c + PAGE);
    const body = {
      data: {
        bookmark_timeline_v2: {
          timeline: { instructions: [{ type: 'TimelineAddEntries', entries: slice }] },
        },
      },
    };
    res.writeHead(200, { 'content-type': 'application/json' });
    return res.end(JSON.stringify(body));
  }
  res.writeHead(404); res.end('nope');
}).listen(PORT, () => console.log('mock listening on ' + PORT + ' with ' + entries.length + ' entries'));
