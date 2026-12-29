/* archive.js — turn classified records into one self-contained HTML file.
 * The template lives in viewer.html and is fetched at runtime by the popup
 * (or read from disk by the CLI / tests).
 */
(function (root) {
  const escJson = (v) => JSON.stringify(v).replace(/</g, '\\u003c').replace(/\u2028/g, '\\u2028').replace(/\u2029/g, '\\u2029');

  function payloadOf(records) {
    const sorted = root.XB.sortRecords(records);
    return sorted.map((r, i) => ({
      i,
      tweet_id: r.tweet_id,
      url: r.url,
      handle: r.handle,
      author: r.author,
      bookmarked_at: r.bookmarked_at,
      posted_at: r.posted_at,
      first_seen_at: r.first_seen_at || null,
      text: r.text,
      cat: r.cat || 'misc',
      tags: r.tags || [],
      actionable: !!r.actionable,
      has_media: !!r.has_media,
      media_urls: r.media_urls || [],
      video_urls: r.video_urls || [],
      likes: r.likes || 0,
    }));
  }

  // Sidebar list: taxonomy order first, then any categories an AI pass introduced
  // (they are not in the default taxonomy), each with the label the record carries.
  function catsFor(records) {
    const seen = new Map();
    for (const r of records) {
      if (!r.cat) continue;
      if (!seen.has(r.cat)) seen.set(r.cat, r.cat_label || root.XB.CAT_LABELS[r.cat] || r.cat);
    }
    const order = root.XB.CAT_ORDER.filter((c) => seen.has(c)).map((c) => [c, seen.get(c)]);
    const extra = [...seen.keys()].filter((c) => !root.XB.CAT_ORDER.includes(c)).map((c) => [c, seen.get(c)]);
    return order.concat(extra);
  }

  /** records must already be classified (XB.classifyAll). */
  function buildArchive(records, template, opts) {
    opts = opts || {};
    const payload = payloadOf(records);
    const CATS = catsFor(records);
    const meta = Object.assign({
      count: payload.length,
      captured_at: null,
      prev_at: null,
    }, opts.meta || {});
    return template
      .replace(/__TITLE__/g, opts.title || 'X bookmarks')
      .replace('__COUNT__', String(payload.length))
      .replace('__META__', escJson(meta))
      .replace('__CATS__', escJson(CATS))
      .replace('__DATA__', escJson(payload));
  }

  function toCsv(records) {
    const cols = ['tweet_id', 'url', 'category', 'tags', 'actionable', 'bookmarked_at', 'posted_at',
      'author', 'handle', 'text', 'has_media', 'media_urls', 'video_urls', 'likes', 'lang'];
    const q = (v) => '"' + String(v == null ? '' : v).replace(/"/g, '""') + '"';
    const lines = [cols.join(',')];
    for (const r of root.XB.sortRecords(records)) {
      lines.push([
        r.tweet_id, r.url, root.XB.CAT_LABELS[r.cat] || r.cat || '', (r.tags || []).join(' '),
        r.actionable ? 'yes' : '', (r.bookmarked_at || '').slice(0, 10), (r.posted_at || '').slice(0, 10),
        r.author, r.handle, r.text, r.has_media ? 'yes' : '',
        (r.media_urls || []).join(' | '), (r.video_urls || []).join(' | '), r.likes || 0, r.lang || '',
      ].map(q).join(','));
    }
    return '\uFEFF' + lines.join('\n') + '\n';
  }

  root.XB = root.XB || {};
  Object.assign(root.XB, { buildArchive, toCsv, payloadOf });
})(typeof globalThis !== 'undefined' ? globalThis : this);
