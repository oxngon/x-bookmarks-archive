/* open.js — renders the last built archive in this tab. The HTML is handed over
 * through chrome.storage so the popup can close without killing the page. */
chrome.storage.local.get('xb_html').then(({ xb_html: html }) => {
  if (!html) {
    document.body.textContent = 'No archive built yet — open the extension and press Build archive.';
    return;
  }
  document.open();
  document.write(html);
  document.close();
});
