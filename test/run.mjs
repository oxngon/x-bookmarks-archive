// test/run.mjs — verifies the JS pipeline against a real 707-bookmark snapshot.
// Usage: node test/run.mjs [--fixtures DIR]
import fs from 'node:fs';
import vm from 'node:vm';
import path from 'node:path';

const args = process.argv.slice(2);
const fxIdx = args.indexOf('--fixtures');
const FX = fxIdx >= 0 ? args[fxIdx + 1] : process.env.XB_FIXTURES || null;

function loadLib(rel, ctx) {
  const p = path.join(import.meta.dirname, '..', 'extension', rel);
  vm.runInContext(fs.readFileSync(p, 'utf8'), ctx, { filename: p });
}

const ctx = vm.createContext({});
loadLib('lib/extract.js', ctx);
const XB = ctx.XB;

let pass = 0, fail = 0;
const ok = (cond, msg) => { cond ? pass++ : (fail++, console.log('  FAIL ' + msg)); };

// ---------- unit: camelCase + visibility wrapper ----------
{
  const camel = {
    data: {
      bookmark_timeline_v2: {
        timeline: {
          instructions: [{
            entries: [
              {
                entryId: 'tweet-1', sortIndex: String(1796205471000 * 1048576),
                content: { content: { tweet_results: { result: {
                  __typename: 'TweetWithVisibilityResults',
                  tweet: {
                    restId: '1',
                    core: { user_results: { result: { core: { name: 'A', screenName: 'a' } } } },
                    details: { fullText: 'hello', createdAtMs: 1796200000000 },
                    counts: { favoriteCount: 7 },
                    legacy: { lang: 'en' },
                    mediaEntities2: [],
                  },
                } } } },
              },
              { entryId: 'cursor-bottom-1', content: { content: { cursorType: 'Bottom', value: 'x' } } },
            ],
          }],
        },
      },
    },
  };
  const got = XB.extractEntries(camel);
  ok(got.length === 1, 'camelCase: one record');
  ok(got[0]?.tweet_id === '1' && got[0]?.text === 'hello' && got[0]?.likes === 7 && got[0]?.handle === 'a',
    'camelCase: fields');
  ok(got[0]?.bookmarked_at === '2026-12-02T09:57:51Z', 'camelCase: bookmarked_at from sortIndex, got ' + got[0]?.bookmarked_at);
  ok(XB.extractEntries({ data: { foo: [{ entryId: 'cursor-top-1', content: {} }] } }).length === 0, 'cursors ignored');
}

// ---------- unit: shape drift (no timeline entries) + quoted tweets ----------
{
  const tw = (id, extra = {}) => ({
    rest_id: id, core: { user_results: { result: { core: { name: 'N' + id, screen_name: 'h' + id } } } },
    details: { full_text: 'text ' + id, created_at_ms: 1796200000000 },
    counts: { favorite_count: 1 }, legacy: { lang: 'en' }, ...extra,
  });
  const bare = { data: { bookmarkTimeline: { items: [
    { tweet_results: { result: tw('2', { quoted_tweet_results: { result: tw('3') } }) } },
    { tweet_results: { result: tw('2') } },
  ] } } };
  const got = XB.extractEntries(bare);
  ok(got.length === 1 && got[0].tweet_id === '2', 'bare tweet results: 1 record, quoted skipped, deduped (got ' + got.map(r => r.tweet_id) + ')');
  ok(got[0].bookmarked_at === null, 'bare results carry no bookmarked_at');
}

// ---------- real fixture ----------
if (FX && fs.existsSync(path.join(FX, 'bookmarks-raw.json'))) {
  const raw = JSON.parse(fs.readFileSync(path.join(FX, 'bookmarks-raw.json'), 'utf8'));
  const entries = Array.isArray(raw) ? raw : raw.bookmarks;
  const recs = XB.extractFromEntries(entries);
  const expected = fs.readFileSync(path.join(FX, 'bookmarks.jsonl'), 'utf8').trim().split('\n').map(l => JSON.parse(l));

  ok(recs.length === expected.length, `fixture: ${recs.length} records vs ${expected.length} expected`);
  const byId = new Map(expected.map(r => [r.tweet_id, r]));
  let textMismatch = 0, handleMismatch = 0, dateMismatch = 0, mediaMismatch = 0, likesMismatch = 0;
  for (const r of recs) {
    const e = byId.get(r.tweet_id);
    if (!e) { fail++; console.log('  FAIL unexpected id ' + r.tweet_id); continue; }
    if ((e.text || '') !== (r.text || '')) textMismatch++;
    if ((e.handle || '') !== (r.handle || '')) handleMismatch++;
    if ((e.posted_at || '').slice(0, 19) !== (r.posted_at || '').slice(0, 19)) dateMismatch++;
    if (JSON.stringify(e.media_urls || []) !== JSON.stringify(r.media_urls || [])) mediaMismatch++;
    if (Number(e.likes || 0) !== Number(r.likes || 0)) likesMismatch++;
  }
  ok(textMismatch === 0, `fixture: text mismatches ${textMismatch}`);
  ok(handleMismatch === 0, `fixture: handle mismatches ${handleMismatch}`);
  ok(dateMismatch === 0, `fixture: posted_at mismatches ${dateMismatch}`);
  ok(mediaMismatch === 0, `fixture: media mismatches ${mediaMismatch}`);
  ok(likesMismatch === 0, `fixture: likes mismatches ${likesMismatch}`);
  const noBm = recs.filter(r => !r.bookmarked_at).length;
  ok(noBm === 0, `fixture: records missing bookmarked_at ${noBm}`);

  // dedupe: merging the same set twice adds nothing
  const m = XB.mergeRecords(recs, recs);
  ok(m.added === 0 && m.records.length === recs.length, 'merge: idempotent');
  const m2 = XB.mergeRecords(recs.slice(0, 10), recs);
  ok(m2.records.length === recs.length, 'merge: union size');

  // wrapping every record in the live nested shape must yield the same records
  const nested = { data: { bookmark_timeline_v2: { timeline: { instructions: [{ type: 'TimelineAddEntries', entries }] } } } };
  const viaNested = XB.extractEntries(nested);
  ok(viaNested.length === recs.length, `nested walk: ${viaNested.length} vs ${recs.length}`);
}

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
