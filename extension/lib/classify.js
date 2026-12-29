/* classify.js — deterministic offline classifier.
 * Needs categories.js loaded first (it provides XB.TAXONOMY / XB.CAT_ORDER).
 * A post's category is the taxonomy entry with the most distinct keyword hits;
 * tags are the words that actually matched. No hits → `misc`, never a guess.
 */
(function (root) {
  const XB = root.XB;

  const esc = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const phrase = (w) => new RegExp('\\b' + esc(w).trim().replace(/\s+/g, '\\s+') + '\\b', 'i');

  const COMPILED = XB.TAXONOMY.map((c) => ({
    slug: c.slug,
    label: c.label,
    words: c.words.map((w) => ({ w, re: phrase(w) })),
  }));

  const ACTIONABLE = /\b(how to|here'?s how|step[- ]by[- ]step|guide|tutorial|checklist|prompts?|template|repo|tools?|free|open[- ]source|list of|thread|i built|we built|try this|use this|copy this|save this)\b/i;

  function hashtags(text) {
    const out = [];
    const re = /#([A-Za-z0-9_]{2,30})/g;
    let m;
    while ((m = re.exec(text))) out.push(m[1]);
    return out;
  }

  /** Returns { cat, cat_label, tags, actionable } for one record. */
  function classify(rec) {
    // an AI pass already labelled this record — respect it
    if (rec.cat && rec.cat_source === 'llm') {
      return {
        cat: rec.cat,
        cat_label: rec.cat_label || XB.CAT_LABELS[rec.cat] || rec.cat,
        tags: rec.tags || [],
        actionable: !!rec.actionable,
      };
    }
    const text = String(rec.text || '').replace(/\s+/g, ' ').trim();
    const hay = text + ' ' + hashtags(text).join(' ');
    let best = null;
    for (const c of COMPILED) {
      const matched = c.words.filter((x) => x.re.test(hay));
      if (matched.length && (!best || matched.length > best.n)) {
        best = { slug: c.slug, n: matched.length, words: matched.map((x) => x.w) };
      }
    }
    if (!best) {
      return { cat: 'misc', cat_label: XB.CAT_LABELS.misc, tags: [], actionable: ACTIONABLE.test(text) };
    }
    const tags = [...new Set(best.words.map((w) => w.toLowerCase().replace(/\s+/g, '-')))].slice(0, 4);
    const actionable = ACTIONABLE.test(text) || /github\.com|huggingface\.co/.test(text);
    return { cat: best.slug, cat_label: XB.CAT_LABELS[best.slug], tags, actionable };
  }

  /** Classify a whole list, adding index + cat/tags/actionable. */
  function classifyAll(records) {
    return records.map((r, i) => Object.assign({ i }, r, classify(r)));
  }

  Object.assign(XB, { classify, classifyAll, ACTIONABLE });
})(typeof globalThis !== 'undefined' ? globalThis : this);
