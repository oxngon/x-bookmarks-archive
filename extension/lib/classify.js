/* classify.js — dependency-free, deterministic tagging.
 * No API keys, no model, no network: a keyword lexicon over the tweet text.
 * Deliberately conservative — an unmatched post lands in `misc` instead of a
 * wrong category, because a wrong category is worse than no category.
 */
(function (root) {
  const CAT_LABELS = {
    ai: 'AI & LLMs', crypto: 'Crypto & Web3', trading: 'Trading & Markets',
    design: 'Design & UI/UX', dev: 'Dev Tools & Code', growth: 'SEO & Growth',
    startup: 'Startups & Business', ideas: 'Ideas & Thinking',
    politics: 'Geopolitics & News', culture: 'Society & Culture',
    fun: 'Humor & Wholesome', misc: 'Unclassified',
  };
  const CAT_ORDER = ['ai', 'crypto', 'trading', 'design', 'dev', 'growth', 'startup',
    'ideas', 'politics', 'culture', 'fun', 'misc'];

  const TAG_CAT = {
    llm: 'ai', agents: 'ai', prompting: 'ai', 'video-gen': 'ai', 'image-gen': 'ai',
    'fine-tuning': 'ai', rag: 'ai', research: 'ai',
    bitcoin: 'crypto', ethereum: 'crypto', solana: 'crypto', monero: 'crypto',
    kaspa: 'crypto', defi: 'crypto', perps: 'crypto', stablecoin: 'crypto',
    wallet: 'crypto', airdrop: 'crypto', 'on-chain': 'crypto', memecoin: 'crypto',
    nft: 'crypto', exchange: 'crypto', crypto: 'crypto', regulation: 'crypto',
    trading: 'trading', 'market-structure': 'trading', 'technical-analysis': 'trading',
    'prediction-market': 'trading', risk: 'trading', macro: 'trading', hft: 'trading',
    'web-design': 'design', 'ui-ux': 'design', typography: 'design', color: 'design',
    icon: 'design', motion: 'design', branding: 'design', '3d': 'design', inspiration: 'design',
    code: 'dev', 'open-source': 'dev', cli: 'dev', api: 'dev', infrastructure: 'dev',
    tutorial: 'dev', 'self-hosting': 'dev',
    seo: 'growth', marketing: 'growth', analytics: 'growth', audience: 'growth',
    fundraising: 'startup', hiring: 'startup', product: 'startup', pricing: 'startup',
    philosophy: 'ideas', psychology: 'ideas', mindset: 'ideas', history: 'ideas',
    geopolitics: 'politics', 'us-politics': 'politics', israel: 'politics',
    ukraine: 'politics', china: 'politics',
    art: 'culture', music: 'culture', film: 'culture', health: 'culture',
    language: 'culture', culture: 'culture',
    meme: 'fun', wholesome: 'fun', banter: 'fun',
    'link-only': 'misc', resource: 'misc', tool: 'misc',
  };

  // Ordered: first hit wins per tag. Concrete terms only.
  const LEX = [
    ['bitcoin', /\b(bitcoin|btc|sats?|ordinals|taproot|lightning|mempool|btcpay)\b/i],
    ['ethereum', /\b(ethereum|eth|evm|solidity|eigenlayer|rollup|rollups|l2|optimism|arbitrum|zksync)\b/i],
    ['solana', /\b(solana|sol\b|svm|jupiter|phantom|anchor)\b/i],
    ['monero', /\b(monero|xmr)\b/i],
    ['kaspa', /\b(kaspa|kas\b|cat20)\b/i],
    ['defi', /\b(defi|uniswap|aave|lending|yield|vault|rwa|tvl|amm|liquidity pool)\b/i],
    ['perps', /\b(perps?|perpetuals?|funding rate|hyperliquid|lighter|dydx|gmx|derivatives|open interest)\b/i],
    ['stablecoin', /\b(stablecoins?|usdc|usdt|tether|depeg|depeg|onramp|offramp|neobank|crypto card)\b/i],
    ['wallet', /\b(wallets?|self-custody|hardware wallet|ledger|trezor|rabby|metamask|privy|seed phrase)\b/i],
    ['airdrop', /\b(airdrops?|airdrop farming|points program|tge|testnet|whitelist|claim|farming)\b/i],
    ['on-chain', /\b(on-?chain|whales?|arkham|zachxbt|chainalysis|exploit|block explorer|etherscan|mempool)\b/i],
    ['memecoin', /\b(memecoins?|shitcoin|pump\.?fun|low ?caps?|doge|pepe)\b/i],
    ['nft', /\b(nfts?|minting|opensea|zora)\b/i],
    ['exchange', /\b(binance|coinbase|kraken|okx|bybit|bitfinex|cex|dex|listing)\b/i],
    ['regulation', /\b(sec\b|kyc|aml|mica|regulation|regulatory|lawsuit|congressional bill|tax)\b/i],

    ['llm', /\b(llms?|gpt|chatgpt|claude|gemini|grok|deepseek|qwen|llama|mistral|openrouter|inference|tokens?|context window|model weights)\b/i],
    ['agents', /\b(ai agents?|agentic|subagents?|coding agent|claude code|codex|mcp\b|browser use|orchestration|autonomous)\b/i],
    ['prompting', /\b(prompts?|prompting|system prompt|jailbreak|abliteration)\b/i],
    ['video-gen', /\b(sora|veo|kling|runway|seedance|higgsfield|text-to-video|video model|ai video)\b/i],
    ['image-gen', /\b(midjourney|flux|comfyui|stable diffusion|image gen|image editing|nano banana|img2img)\b/i],
    ['fine-tuning', /\b(fine-?tun(e|ing)|lora\b|rlhf|training run|dataset|reinforcement learning)\b/i],
    ['rag', /\b(rag\b|embeddings?|vector (db|database|search)|retrieval)\b/i],
    ['research', /\b(arxiv|paper|preprint|benchmark|ablation|sota|study finds)\b/i],

    ['trading', /\b(trading|trader|trade setup|backtest|pnl|position|entry|stop loss|take profit)\b/i],
    ['market-structure', /\b(order ?book|orderflow|market structure|liquidations?|funding|slippage|execution|latency|mev)\b/i],
    ['technical-analysis', /\b(rsi|macd|support|resistance|fibonacci|chart pattern|price action|elliott)\b/i],
    ['prediction-market', /\b(polymarket|prediction market|kalshi|odds|betting)\b/i],
    ['risk', /\b(risk management|drawdown|leverage|position sizing|blew up|liquidation|mistakes?|lessons?)\b/i],
    ['macro', /\b(fed\b|fomc|cpi\b|inflation|rate cut|tariffs?|treasur(y|ies)|yields?|recession|dollar index|dxy)\b/i],
    ['hft', /\b(hft|high[- ]frequency|arbitrage|market maker)\b/i],
    ['crypto', /\b(crypto|web3|tokenomics|defi?|altcoins?|altseason|bull ?run|market cycle|airdrop)\b/i],

    ['web-design', /\b(css|tailwind|landing page|web ?design|webgl|webgpu|shaders?|three\.?js|react|html|hero section|vibecod)\b/i],
    ['ui-ux', /\b(ui\b|ux\b|figma|design system|components?|framer|mockup|onboarding flow|interface)\b/i],
    ['typography', /\b(typography|typeface|fonts?\b|letter-?spacing|kerning|variable font)\b/i],
    ['color', /\b(color palette|gradients?|palettes?|hex codes?|colou?r scheme)\b/i],
    ['icon', /\b(icons?\b|svg|logo|favicon)\b/i],
    ['motion', /\b(animation|animated|motion design|transition|easing|keyframes?|micro-?interaction)\b/i],
    ['branding', /\b(branding|brand identity|wordmark|rebrand|logo design)\b/i],
    ['3d', /\b(3d\b|blender|spline|three\.?js|shader|render(ing)?)\b/i],
    ['inspiration', /\b(inspiration|showcase|portfolio|awesome list|collection of)\b/i],

    ['code', /\b(github|repo|repository|npm|library|framework|python|typescript|rust|golang|javascript|sdk|api client|open source)\b/i],
    ['open-source', /\b(open[- ]source|mit license|apache|self-?hosted|free tool)\b/i],
    ['cli', /\b(cli|command[- ]line|terminal|tui|shell|dotfiles|homebrew)\b/i],
    ['api', /\b(api\b|endpoint|webhook|sdk|rate limit)\b/i],
    ['infrastructure', /\b(docker|kubernetes|vps|nginx|cloudflare|aws\b|gcp|terraform|self-?host|devops|server)\b/i],
    ['tutorial', /\b(how to|step[- ]by[- ]step|tutorial|guide|walkthrough|checklist|crash course|cheat ?sheet)\b/i],
    ['self-hosting', /\b(vpn|tailscale|onion|nostr|adblock|pihole|homelab)\b/i],

    ['seo', /\b(seo\b|serp|google search|backlinks?|keywords?|indexing|search console|aeo\b|llms\.txt|rank(ing)?s?)\b/i],
    ['marketing', /\b(marketing|growth hack|ads?\b|meta ads|funnel|copywriting|viral|conversion|launch strategy)\b/i],
    ['analytics', /\b(analytics|dashboard|metrics|tracking|data ?viz|chart|plot)\b/i],
    ['audience', /\b(audience|followers|newsletter|creator|personal brand|twitter growth|content strategy|engagement)\b/i],

    ['fundraising', /\b(fundrais|raising|seed round|series [abc]|venture|vc\b|term sheet|pitch deck|valuation|accelerator|yc\b|y combinator)\b/i],
    ['hiring', /\b(hiring|job|jobs|career|interview|résumé|resume|recruit|apply|internship|remote work)\b/i],
    ['product', /\b(product[- ]market fit|pmf|roadmap|mvp|shipping|product launch|feature|users)\b/i],
    ['pricing', /\b(pricing|subscription|revenue|monetiz|mrr|arr\b|discount|per seat)\b/i],

    ['philosophy', /\b(philosoph|stoic|epistem|ethics|meaning of|first principles|mental model)\b/i],
    ['psychology', /\b(adhd|dopamine|habit|procrastinat|psychology|cognitive|therapy|burnout|sleep)\b/i],
    ['mindset', /\b(mindset|discipline|focus|productivity|routine|motivation|life lesson|advice)\b/i],
    ['history', /\b(history|historical|century|empire|ancient|documentary|wikipedia)\b/i],

    ['geopolitics', /\b(geopolit|nato|sanctions?|diplomacy|military|missile|war\b|border|osint|cia\b|fsb\b|propaganda)\b/i],
    ['us-politics', /\b(trump|congress|senate|white house|election|democrat|republican|epstein|maga|executive order)\b/i],
    ['israel', /\b(israel|gaza|idf\b|netanyahu|palestin|hamas)\b/i],
    ['ukraine', /\b(ukraine|russian|putin|zelensk)\b/i],
    ['china', /\b(china|chinese|ccp\b|taiwan|hong kong|beijing|xi jinping)\b/i],

    ['art', /\b(illustration|painting|artist|artwork|concept art|photography)\b/i],
    ['music', /\b(song|album|spotify|music|producer|beat)\b/i],
    ['film', /\b(film|movie|cinema|director|tv show|series|trailer)\b/i],
    ['health', /\b(health|fitness|nutrition|protein|workout|longevity|diet|supplements?|blood ?test|sleep|bjj)\b/i],
    ['culture', /\b(society|culture|dating|relationships|family|religion|gaming|travel|food|language)\b/i],

    ['meme', /\b(meme|memes|shitpost|joke|lmao|funny|satire|parody|rage bait)\b/i],
    ['wholesome', /\b(wholesome|heartwarming|cute|dog\b|cat\b|rescue|kindness)\b/i],
  ].map(([tag, re]) => ({ tag, re }));

  const ACTIONABLE = /\b(how to|here'?s how|step[- ]by[- ]step|guide|tutorial|checklist|prompts?|template|repo|tools?|free|open[- ]source|list of|thread|i built|we built|try this|use this|copy this|save this)\b/i;

  function normalise(s) {
    return String(s || '').replace(/\s+/g, ' ').trim();
  }

  function hashtags(text) {
    const out = [];
    const re = /#([A-Za-z0-9_]{2,30})/g;
    let m;
    while ((m = re.exec(text))) out.push(m[1].toLowerCase());
    return out;
  }

  /** Returns { cat, tags, actionable } for one record. */
  function classify(rec) {
    const text = normalise(rec.text);
    const hay = text + ' ' + hashtags(text).join(' ') + ' ' + (rec.url || '');
    const tags = [];
    for (const { tag, re } of LEX) {
      if (tags.length >= 3) break;
      if (tags.includes(tag)) continue;
      if (re.test(hay)) tags.push(tag);
    }
    // hashtag-as-tag: a bare #bitcoin still counts even if the lexicon missed it
    if (!tags.length) {
      for (const h of hashtags(text)) {
        const t = LEX.find(x => x.tag === h || x.tag === h.replace(/s$/, ''));
        if (t) { tags.push(t.tag); break; }
      }
    }
    // The lexicon is ordered specific → generic, so the first matched tag is the
    // strongest signal. Vote by count, break ties toward that first tag's category.
    const votes = {};
    for (const t of tags) {
      const c = TAG_CAT[t];
      if (c) votes[c] = (votes[c] || 0) + 1;
    }
    let cat = 'misc';
    let best = 0;
    for (const t of tags) {
      const c = TAG_CAT[t];
      if ((votes[c] || 0) > best) { best = votes[c]; cat = c; }
    }
    if (!tags.length) cat = 'misc';
    const actionable = ACTIONABLE.test(text) || /github\.com|huggingface\.co/.test(text);
    return { cat, cat_label: CAT_LABELS[cat], tags, actionable };
  }

  /** Classify a whole list in place, adding cat/tags/actionable. */
  function classifyAll(records) {
    return records.map((r, i) => {
      const c = classify(r);
      return Object.assign({ i }, r, c);
    });
  }

  root.XB = root.XB || {};
  Object.assign(root.XB, { classify, classifyAll, CAT_LABELS, CAT_ORDER, TAG_CAT, LEX, ACTIONABLE });
})(typeof globalThis !== 'undefined' ? globalThis : this);
