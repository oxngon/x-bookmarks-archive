# X Bookmarks Archive

Your X bookmarks, offline, in one click.

A browser extension that takes a snapshot of your bookmarks and writes three files to disk:

- **`bookmarks.html`** — one self-contained page: search, category index, tags, sort, filters.
- **`bookmarks.json`** — flat records (text, author, dates, media URLs, likes, category).
- **`bookmarks.csv`** — the same, for spreadsheets.

No account, no server, no telemetry, no data collection, no API key. Free, open source (MIT),
everything runs in your browser — the only network call it can ever make is the AI endpoint you
configure yourself, and only if you turn that on.

X's own data export does not include bookmarks, and the official API stops at 800 of them.
This reads the same timeline your browser already loads.

## Install

Needs Chrome, Brave or Edge **111+** (the capture script uses `world: "MAIN"`).

```bash
git clone https://github.com/oxngon/x-bookmarks-archive
```

1. `brave://extensions` (or `chrome://extensions`) → enable **Developer mode**
2. **Load unpacked** → select the `extension/` folder (the one with `manifest.json`)
3. Open `x.com/i/history` and click the **Bookmarks** tab (or the old `x.com/i/bookmarks`)
4. Click the extension icon → **Start capture** → keep that tab in front

The button follows you: on any other page it says **Open x.com bookmarks** (opens a tab), on
X but not on your bookmarks it says **Go to bookmarks**, and on the bookmarks page it becomes
**Start capture**.

The page scrolls itself, starting from the top of the timeline so the newest bookmarks are
never skipped. When it reaches the end the popup says *Done* and the archive is built once, in
the background.

**Open archive** then just opens that build in a new tab — no re-classifying, no rebuild, no
duplicate downloads (a cache stamp of records + labels + template decides when a rebuild is
actually needed). **Rebuild** forces a fresh build and saves `bookmarks.html` to Downloads;
JSON / CSV sit next to it.

Re-running merges: posts already captured are not duplicated, new ones are added. It is a
snapshot, not a sync — run it again whenever you want a fresh one.

## The archive

- **Index, not cards.** A single reading column, hairline rules, post text set in a serif;
  metadata and controls in sans. Light by default, follows `prefers-color-scheme`.
- **Search** across text, author and tags; `/` focuses it, `Esc` clears.
- **Sort**: newest bookmarked, newest posted, most liked.
- **Filters**: category (sidebar index or header dropdown), actionable only, has media.
- **Built once, opened many times**: the HTML is cached in extension storage and only
  regenerated when the records, their labels or the template change.
- **Compact** density toggle for scanning; `j` / `k` move between posts, `Enter` expands.
- **Expand** only appears on posts that are actually clipped, and the whole post is clickable.
- Renders 120 posts at a time, so a 5,000-post library doesn't freeze the tab.

## Categories

**Offline by default.** 22 general-interest categories in `extension/lib/categories.js` —
plain data: each entry has a slug, a label and a list of words. A post's category is the
entry with the most distinct keyword hits; tags are the words that matched. No hits → it
stays **Unclassified** rather than guessing. Edit that file to add, remove or re-weight
categories.

**Optional: your own AI.** Settings → *Use my AI to categorise*. Point it at any
OpenAI-compatible endpoint (OpenAI, OpenRouter, Groq, Ollama, LM Studio) with a model and
key. Leave the category box empty and the model proposes 8–14 categories from a sample of
your library; edit the list if you want, press Classify again, and every post is labelled in
batches of 40. Results are cached per post, so a re-run only pays for new ones.

- Only the post text and its id are sent — no handle, no URL, no media.
- The key is stored in `chrome.storage.local` and sent only to the endpoint you configure.
- The extension asks for permission for that one origin at the moment you press Classify.
- The offline classifier stays the default and always works with no key.

Measured on a 707-bookmark sample labelled by an LLM for comparison: the offline
classifier matches 47.5% of categories exactly (it was tuned on one library, so expect
different numbers on yours — better on general-interest content, worse on niche topics).
The AI mode exists precisely because 47.5% is not good enough for a stranger's library.

## How it works

```
x.com tab ── page.js (MAIN world) ──┐  hooks window.fetch / XHR, reads the JSON X itself
                                    │  gets for the timeline, scrolls until it stops growing
                                    ▼
                    content.js (isolated) ── extract.js ── chrome.storage.local
                                    │
                          popup.html ── classify.js ── archive.js ── download
```

- **No cookies are read, no requests are forged, no `x-client-transaction-id` is faked.**
  The page makes every request; the extension only reads the responses. That is why it
  survives X rotating query ids — it never needs to know them.
- Records are keyed by tweet id: capture is idempotent and resumable. Run it again, scroll,
  the union is kept.
- Unavailable or deleted posts (empty `tweet_results.result`) are skipped, not blanked.
- Quoted and retweeted posts are never counted as bookmarks of their own.
- If X answers 429 the driver pauses 30 seconds and retries once, instead of hammering.
- `bookmarks.json` can be imported back into the extension (Settings → Import), so the
  archive is the source of truth, not browser storage.

## Limits — read these

- **Scroll capture, not cursor pagination.** Needs the tab open and in front; ~3s per page
  (±0.8s jitter, deliberately human-ish). 762 bookmarks ≈ 2–3 minutes (measured: 2m20s). A backgrounded tab gets throttled and the scroll stalls.
- **Text and metadata only.** Media URLs are recorded; files are not downloaded. X's CDN
  links expire eventually.
- **A snapshot, not a sync.** No deletion tracking, no incremental diff.
- **Bookmark folders** are not walked yet (v1.1). A post filed in a folder still appears in
  All Bookmarks, so nothing is lost by capturing the main timeline.
- **Not tested on Firefox.** Chromium only.
- **This replays X's private web API**, which their terms do not allow for automation. One
  manual run on your own account at human pacing is the intended use — not a scheduled
  crawler, not a loop, not a fleet of accounts. The realistic worst case is a verification
  challenge. Waiting always costs nothing.

## Development

```bash
# extraction must reproduce a known-good export exactly
node test/run.mjs --fixtures /path/to/archive-dir    # bookmarks-raw.json + bookmarks.jsonl

# offline classifier agreement with a labelled set
node test/eval.mjs --fixtures /path/to/archive-dir

# end-to-end: real Chromium + real extension + mock X timeline (needs puppeteer-core)
# CHROME=<chromium binary> FIX=<bookmarks-raw.json> NODE_PATH=/path/to/node_modules node test/e2e.cjs
# same for test/e2e-ai.cjs (mock OpenAI-compatible endpoint)

# rebuild an archive from an exported bookmarks.json
node tools/build-archive.mjs bookmarks.json -o bookmarks.html
```

`test/e2e.cjs` loads the extension with `--load-extension`, points it at a local mock of the
bookmarks timeline, clicks Start capture, and asserts 707 records, the archive's rendering,
windowed paging, search, expand, JSON/CSV exports and idempotent re-capture.
`test/e2e-ai.cjs` does the same for the optional AI path against a mock endpoint.

## Layout

```
extension/
  manifest.json      MV3 — storage, unlimitedStorage, activeTab, optional host permission
  page.js            MAIN world: fetch/XHR hook, scroll driver, 429 pause
  content.js         isolated bridge → extract → chrome.storage.local
  popup.html/js      UI, exports, AI settings, import
  host.html/js       opens the built archive in a tab (sandboxed frame — see open.html)
  open.html          sandbox page: renders the archive HTML (inline script allowed there)
  lib/extract.js     raw GraphQL payloads → flat records (snake_case + camelCase)
  lib/categories.js  the default taxonomy (edit this)
  lib/classify.js    keyword classifier + AI-label passthrough
  lib/archive.js     records → single-file HTML / CSV
  lib/viewer.html    the archive template
test/                unit, eval, mock servers, two e2e suites
tools/               CLI archive builder
store/               Chrome Web Store listing copy + 1280x800 screenshots
PRIVACY.md           what data the extension touches (short version: none)
```

## License

MIT
