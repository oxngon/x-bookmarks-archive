# Privacy

X Bookmarks Archive does not collect, store, sell or transmit your data. There is no account,
no analytics, no telemetry, no server operated by the developer.

## What the extension does with data

- **Bookmarks.** When you press *Start capture*, the extension reads the bookmark timeline
  responses the x.com page itself loads and stores the resulting records in your browser's
  local extension storage (`chrome.storage.local`). They never leave your machine unless you
  export them yourself.
- **Exports.** `bookmarks.html`, `bookmarks.json` and `bookmarks.csv` are generated locally and
  saved to your Downloads folder (and the HTML is shown in a local tab). Nothing is uploaded.
- **Settings.** If you use the optional AI classification, the API base URL, model name and key
  you enter are stored in `chrome.storage.local` on your machine. They are sent only to the
  endpoint you configured, as the `Authorization` header of the request you triggered.

## Network requests

- The extension makes **no network requests** during capture. It only reads responses the page
  already requested from x.com.
- The only outbound requests it can make are to the OpenAI-compatible endpoint **you** configure
  and **you** explicitly trigger (Settings → Optional — use your own AI). Those requests contain
  the text of the posts being classified and their ids — no handle, no URL, no media, no
  cookies. If you never open that panel and press Classify, the extension never contacts
  anything but x.com through your own browser session.
- The endpoint you choose is a third party (for example OpenAI, OpenRouter, or a local Ollama
  instance). Its handling of the data you send is governed by its own privacy policy.

## Permissions

| Permission | Why |
| --- | --- |
| `storage` | Keep captured bookmarks and settings locally. |
| `unlimitedStorage` | A library of thousands of posts exceeds the default local quota. |
| `activeTab` | Know which tab is in front and send it the capture command. |
| `optional_host_permissions` (`https://*/*`) | Requested **only** when you enable your own AI endpoint; used to call that endpoint. |

The extension does not read cookies, does not inject requests into x.com, and does not run in
the background.

## Contact

Open an issue at https://github.com/oxngon/x-bookmarks-archive/issues
