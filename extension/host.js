/* host.js — reads the last built archive and hands it to the sandboxed frame.
 * The archive's inline viewer script cannot run on a normal extension page
 * (MV3 CSP blocks inline script), so it runs in a sandbox page instead. */
const frame = document.getElementById('f');

frame.addEventListener('load', async () => {
  const { xb_html: html } = await chrome.storage.local.get('xb_html');
  if (!html) {
    document.body.innerHTML = '<p style="font:15px/1.5 ui-sans-serif,sans-serif;padding:40px;color:#555">' +
      'No archive built yet — open the extension and press Build archive.</p>';
    return;
  }
  frame.contentWindow.postMessage({ type: 'xb-html', html }, '*');
});
