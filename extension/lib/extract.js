/* extract.js — turn X's raw bookmark-timeline GraphQL payloads into flat records.
 * Classic script (no imports) so it works in a content script, a popup and Node.
 * Handles both snake_case and camelCase field names, because X's web client has
 * shipped both and the two appear mixed in exports.
 */
(function (root) {
  const pick = (o, ...names) => {
    if (!o || typeof o !== 'object') return undefined;
    for (const n of names) if (o[n] !== undefined && o[n] !== null) return o[n];
    return undefined;
  };

  const isoFromMs = (ms) => {
    const n = Number(ms);
    if (!n || !isFinite(n)) return null;
    return new Date(n).toISOString().replace('.000Z', 'Z');
  };

  // sort_index packs the bookmark time (ms) in the high bits.
  const bookmarkedFromSortIndex = (si) => {
    const v = Number(si);
    if (!v || !isFinite(v) || v <= 0) return null;
    return isoFromMs(Math.floor(v / 1048576)); // >> 20
  };

  // Walk anything (array/object) depth-first, yielding every object.
  function* walk(node, seen) {
    if (!node || typeof node !== 'object') return;
    if (seen.has(node)) return;
    seen.add(node);
    if (Array.isArray(node)) {
      for (const x of node) yield* walk(x, seen);
      return;
    }
    yield node;
    for (const k of Object.keys(node)) yield* walk(node[k], seen);
  }

  function tweetResult(entry) {
    const c0 = pick(entry, 'content');
    if (!c0) return null;
    // TimelineTimelineItem wraps the item in content.content
    const c = pick(c0, 'content') || c0;
    let tr = pick(c, 'tweet_results', 'tweetResults');
    if (!tr) return null;
    let res = pick(tr, 'result');
    // A tweet_results object with an empty result is an unavailable/deleted post
    // (X keeps the rest_id at the outer level). Skip it rather than emit a blank row.
    if (!res || typeof res !== 'object' || !Object.keys(res).length) return null;
    if (pick(res, '__typename') === 'TweetWithVisibilityResults') {
      res = pick(res, 'tweet') || res;
    }
    return pick(res, 'rest_id', 'restId') ? res : null;
  }

  function isEntry(o) {
    return typeof pick(o, 'entry_id', 'entryId') === 'string' &&
      (pick(o, 'sort_index', 'sortIndex') !== undefined || pick(o, 'content'));
  }

  function media(res) {
    const out = { urls: [], videos: [] };
    const list = pick(res, 'media_entities2', 'mediaEntities2') || [];
    for (const m of Array.isArray(list) ? list : []) {
      const u = pick(m, 'media_url_https', 'mediaUrlHttps');
      if (u) out.urls.push(u);
      const vi = pick(m, 'video_info', 'videoInfo');
      const variants = (vi && pick(vi, 'variants')) || [];
      let best = null, bestRate = -1;
      for (const v of variants) {
        const ct = pick(v, 'content_type', 'contentType') || '';
        const rate = Number(pick(v, 'bitrate') || 0);
        if (ct === 'video/mp4' && rate > bestRate) { best = pick(v, 'url'); bestRate = rate; }
      }
      if (best) out.videos.push(best);
    }
    return out;
  }

  function fromResult(res, entry) {
    const core = pick(res, 'core') || {};
    const userRes = pick(pick(core, 'user_results', 'userResults') || {}, 'result') || {};
    const ucore = pick(userRes, 'core') || {};
    const details = pick(res, 'details') || {};
    const legacy = pick(res, 'legacy') || {};
    const note = pick(res, 'note_tweet', 'noteTweet');
    const noteRes = note && (pick(note, 'note_tweet_results', 'noteTweetResults') || {});
    const noteText = noteRes && pick(pick(noteRes, 'result') || {}, 'text');

    const text = noteText || pick(details, 'full_text', 'fullText') ||
      pick(legacy, 'full_text', 'fullText') || '';
    const counts = pick(res, 'counts') || {};
    const m = media(res);
    const restId = String(pick(res, 'rest_id', 'restId'));
    const handle = pick(ucore, 'screen_name', 'screenName') || '';
    const author = pick(ucore, 'name') || handle;

    return {
      tweet_id: restId,
      url: `https://x.com/${handle || 'i'}/status/${restId}`,
      bookmarked_at: bookmarkedFromSortIndex(entry ? pick(entry, 'sort_index', 'sortIndex') : null),
      posted_at: isoFromMs(pick(details, 'created_at_ms', 'createdAtMs')),
      author,
      handle,
      text: String(text),
      has_media: m.urls.length > 0 || m.videos.length > 0,
      media_urls: m.urls,
      video_urls: m.videos,
      likes: Number(pick(counts, 'favorite_count', 'favoriteCount') || 0),
      lang: pick(legacy, 'lang') || null,
    };
  }

  const NESTED_KEYS = new Set(['quoted_tweet_results', 'quotedTweetResults',
    'quoted_status_result', 'quotedStatusResult', 'retweeted_status_result', 'retweetedStatusResult']);

  // Depth-first walk that remembers whether we are inside a quoted/retweeted tweet,
  // so a quoted post is never mistaken for a bookmark of its own.
  function collect(node, nested, out, seen) {
    if (!node || typeof node !== 'object') return;
    if (seen.has(node)) return;
    seen.add(node);
    if (Array.isArray(node)) {
      for (const x of node) collect(x, nested, out, seen);
      return;
    }
    out.push([node, nested]);
    for (const k of Object.keys(node)) {
      collect(node[k], nested || NESTED_KEYS.has(k), out, seen);
    }
  }

  // A bare tweet result, whatever wrapper X put around it this week.
  function looksLikeTweet(o) {
    return !!(pick(o, 'rest_id', 'restId') &&
      (o.details || o.legacy || o.core) && (o.counts || o.details || o.legacy));
  }

  /** Extract every bookmark tweet found in one GraphQL response (any nesting). */
  function extractEntries(json) {
    const out = [];
    const seenIds = new Set();
    const nodes = [];
    collect(json, false, nodes, new Set());

    // pass 1: timeline entries — the only place that carries the bookmark timestamp
    for (const [o, nested] of nodes) {
      if (nested || !isEntry(o)) continue;
      const res = tweetResult(o);
      if (!res) continue;
      const rec = fromResult(res, o);
      if (!rec.tweet_id || seenIds.has(rec.tweet_id)) continue;
      seenIds.add(rec.tweet_id);
      out.push(rec);
    }
    // pass 2: bare tweet results, in case the response shape has no entries at all
    for (const [o, nested] of nodes) {
      if (nested || !looksLikeTweet(o)) continue;
      const rec = fromResult(o, null);
      if (!rec.tweet_id || seenIds.has(rec.tweet_id)) continue;
      seenIds.add(rec.tweet_id);
      out.push(rec);
    }
    return out;
  }

  /** Extract from an array of raw entries (the shape stored by old exporters). */
  function extractFromEntries(entries) {
    const out = [];
    for (const e of entries || []) {
      const res = tweetResult(e);
      if (!res) continue;
      out.push(fromResult(res, e));
    }
    return out;
  }

  /** Merge records by tweet_id, keeping the newest bookmarked_at. */
  function mergeRecords(base, incoming) {
    const map = new Map();
    for (const r of base || []) map.set(r.tweet_id, r);
    let added = 0;
    for (const r of incoming || []) {
      const prev = map.get(r.tweet_id);
      if (!prev) { map.set(r.tweet_id, r); added++; continue; }
      // keep whichever copy has more text / a bookmark time
      const better = (r.text || '').length > (prev.text || '').length ||
        (!prev.bookmarked_at && r.bookmarked_at);
      if (better) map.set(r.tweet_id, Object.assign({}, prev, r));
    }
    return { records: [...map.values()], added };
  }

  function sortRecords(records) {
    return [...records].sort((a, b) =>
      String(b.bookmarked_at || b.posted_at || '').localeCompare(String(a.bookmarked_at || a.posted_at || '')));
  }

  root.XB = root.XB || {};
  Object.assign(root.XB, { extractEntries, extractFromEntries, mergeRecords, sortRecords, fromResult, walk });
})(typeof globalThis !== 'undefined' ? globalThis : this);
