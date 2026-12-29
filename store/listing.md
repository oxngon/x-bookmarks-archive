# Chrome Web Store listing (paste-in copy)

## Name (45 chars max)
X Bookmarks Archive

## Summary (132 chars max)
Snapshot your X bookmarks into a searchable offline HTML archive, JSON or CSV. No account, no telemetry.

## Category
Productivity

## Language
English

## Detailed description
Save every post you've bookmarked on X into one offline file you own.

X's data export doesn't include bookmarks, and the official API stops at 800 of them. This
extension takes a snapshot of the timeline your browser already loads and writes:

• bookmarks.html — a single searchable page: category index, tags, sort, filters, compact view
• bookmarks.json — every record, plain and portable (and re-importable)
• bookmarks.csv — for spreadsheets

HOW IT WORKS
1. Open x.com/i/history and click the Bookmarks tab
2. Click the icon, press Start capture, keep the tab in front while it scrolls
3. Build archive — it opens in a new tab and saves to Downloads

Re-run any time: it merges, never duplicates.

CATEGORIES WITHOUT A KEY
22 built-in categories label posts offline with a keyword taxonomy you can edit (plain data
file). No account, no network, no key. Posts it isn't sure about stay Unclassified instead of
guessing.

OPTIONAL: YOUR OWN AI
Want categories tailored to your own library? Open Settings and point the extension at any
OpenAI-compatible endpoint (OpenAI, OpenRouter, Groq, Ollama, LM Studio). It can propose 8–14
categories from a sample of your bookmarks, then label everything in batches. Only post text is
sent, only to the endpoint you configured. The extension works fully without this.

PRIVACY
No account. No analytics. No telemetry. No data collection. No background activity. The only
network request the extension can make is the one you configure yourself.

HONEST LIMITS
• Scroll capture, not pagination: the tab must stay open and in front (~2.2s per page;
  700 bookmarks ≈ 2–3 minutes)
• Text and metadata only — media URLs are recorded, files are not downloaded
• A snapshot, not a sync: no deletion tracking
• Chromium (Chrome, Brave, Edge) 111+
• Reads the bookmark timeline responses X itself loads. No cookies, no forged requests.
  One manual run on your own account — not a crawler, not a scheduler.

Free and open source (MIT) — https://github.com/oxngon/x-bookmarks-archive

## Privacy practices — single purpose statement
Capture the user's own X bookmarks into a local, searchable offline archive (HTML, JSON, CSV).

## Permission justifications
- **storage** — Keep captured bookmarks and the optional AI settings (endpoint, model, key) in
  local extension storage. Nothing is uploaded.
- **unlimitedStorage** — A library of thousands of posts exceeds the default 10 MB local quota.
- **activeTab** — Read the current tab's URL and send the capture command to the x.com page the
  user is looking at.
- **optional_host_permissions (https://*/*)** — Requested only when the user enables the optional
  "use your own AI" classification, to call the OpenAI-compatible endpoint they typed in.
  Never requested otherwise; the extension is fully functional with no host permission.
- **Remote code** — No. All logic is packaged in the extension.

## Data usage
- Does the extension collect user data? **No** (nothing is transmitted to the developer).
- Website content is processed locally and stored in the browser. If the user turns on the
  optional AI classification, post text is sent to the endpoint the user configured — disclosed
  in the listing and the privacy policy.
- Privacy policy URL: https://github.com/oxngon/x-bookmarks-archive/blob/main/PRIVACY.md
- Screenshots: store/screenshot-1.png, store/screenshot-2.png, store/screenshot-3.png (1280×800)
- Icon: extension/icons/icon128.png

## Trademark note (not for the dashboard)
The listing uses the platform name "X" descriptively ("X bookmarks"). If a trademark complaint
is filed, the fix is renaming to something like "Bookmarks Archive for X" or "Bookmark
Snapshot". Not a blocker, just the fallback.
