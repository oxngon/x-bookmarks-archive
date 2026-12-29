# X Bookmarks Archive

Your X bookmarks, offline — in one click.

A tiny browser extension that takes a snapshot of your bookmarks and turns it into
three files that live on your disk:

- `bookmarks.html` — one self-contained page (no server, no dependencies): search,
  category sidebar, tags, "actionable only" and "has media" filters, expandable long posts.
- `bookmarks.json` — the flat records (text, author, timestamps, media URLs, likes).
- `bookmarks.csv` — the same, for spreadsheets.

Everything runs in your browser. No account, no server, no telemetry, no API key.

X's own data export does not include bookmarks, and the official API stops at 800 of
them. This reads the same timeline your browser already loads.

## Install

Needs Chrome, Brave or Edge **111+** (the capture script uses `world: "MAIN"`).

```bash
git clone https://github.com/oxngon/x-bookmarks-archive
```

1. `brave://extensions` (or `chrome://extensions`) → enable **Developer mode**
2. **Load unpacked** → select the `extension/` folder
3. Open `x.com/i/history` and click the **Bookmarks** tab (or the old `x.com/i/bookmarks`)
4. Click the extension icon → **Start capture** → leave the tab open

The page scrolls itself. When it reaches the end, the popup says *done*. Then
**Build archive HTML**, **Export JSON** or **Export CSV**.

Re-running merges: bookmarks already captured are not duplicated, new ones are added.
The archive is a snapshot, not a sync — re-run whenever you want a fresh one.

## How it works

```
x.com tab ── page.js (MAIN world) ──┐  hooks window.fetch / XHR, reads the JSON
                                    │  X itself gets for the bookmarks timeline,
                                    │  and scrolls the timeline until it stops growing
                                    ▼
                    content.js (isolated) ── extract.js ── chrome.storage.local
                                    │
                          popup.html ── classify.js ── archive.js ── download
```

- **No cookies are read, no requests are forged, no `x-client-transaction-id` is
  faked.** The page makes every request; the extension only reads the responses.
  That is why it survives X rotating query ids — it never needs to know them.
- Records are keyed by tweet id, so capture is idempotent and resumable: run it
  again, scroll, and the union is kept.
- Unavailable or deleted posts (X returns an empty `tweet_results.result`) are
  skipped instead of producing blank rows.

## Limits — read these

- **Scroll capture, not cursor pagination.** It needs the tab open and takes about
  two seconds per page of 20–60 bookmarks. 700 bookmarks ≈ 2–3 minutes.
- **Text and metadata only.** Media URLs are recorded; the files are not downloaded.
  X's CDN links expire eventually — export early if you care about the media.
- **A snapshot, not a sync.** No incremental diff against X, no deletion tracking.
- **Not tested on Firefox.** Chromium only (Brave is what it was built on).
- **This replays X's private web API**, which their terms do not allow for
  automation. That is a real ToS statement, not a disclaimer. One manual run on your
  own account at human pacing is the intended use — not a scheduled crawler, not a
  loop, not a fleet of accounts.

Account safety, honestly: the factors that correlate with locks are datacenter IPs,
bulk sustained request volume, search endpoints, and relogin loops. One low-volume
read of your own bookmarks from your home IP, at ~2s per page, no retries, does not
match that pattern. The realistic worst case is a verification challenge. Waiting
always costs nothing — you decide.

## The offline classifier

No LLM, no API key, no network: `classify.js` is an ordered keyword lexicon over the
tweet text plus a hashtag fallback. It assigns a category, up to three tags, and an
`actionable` flag (looks like a how-to / list / tool / prompt).

It is deliberately conservative — a post that matches nothing lands in
**Unclassified** rather than a wrong category.

Measured against a 707-bookmark library that was labelled by an LLM for comparison:

| metric | value |
| --- | --- |
| category exact match | 49.8% |
| actionable accuracy | 71.1% |
| tag recall | 32.2% |

So: good enough to browse and search, not a substitute for a model. Tune `LEX` in
`extension/lib/classify.js` if a category matters to you — it is a plain array of
`[tag, /regex/]`.

## Development

```bash
# unit + real-fixture tests (extraction must reproduce a known-good export exactly)
node test/run.mjs --fixtures /path/to/archive-dir   # bookmarks-raw.json + bookmarks.jsonl

# how well the classifier agrees with a labelled set
node test/eval.mjs --fixtures /path/to/archive-dir

# end-to-end: real Chromium, the real extension, a mock X timeline
#   (needs puppeteer-core; the mock server replays real payloads, 707 of them)
NODE_PATH=/path/to/node_modules node test/e2e.cjs

# rebuild an archive from an exported bookmarks.json
node tools/build-archive.mjs bookmarks.json -o bookmarks.html
```

`test/e2e.cjs` loads the extension into Chromium with `--load-extension`, points it
at a local mock of the bookmarks timeline, clicks **Start capture**, and asserts:
707 records captured, HTML renders 707 cards, search filters, JSON/CSV exports, and
that a second capture adds nothing.

## Layout

```
extension/
  manifest.json      MV3, permissions: storage, unlimitedStorage, activeTab
  page.js            MAIN world: fetch/XHR hook + scroll driver
  content.js         isolated bridge → extract → chrome.storage.local
  popup.html/js      UI, exports, archive build
  lib/extract.js     raw GraphQL payloads → flat records (snake_case + camelCase)
  lib/classify.js    keyword lexicon → category, tags, actionable
  lib/archive.js     records → single-file HTML / CSV
  lib/viewer.html    the archive template (placeholders __DATA__ etc.)
test/                unit, eval, mock server, e2e
tools/               CLI archive builder
```

## License

MIT
