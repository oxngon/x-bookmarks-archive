/* categories.js — the default taxonomy. Plain data: edit the list to change it.
 *
 * Each entry: slug (stable id used in the archive), label (shown), words (matched
 * case-insensitively as whole words or phrases against the post text and hashtags).
 * A post's category = the entry with the most distinct word hits; ties go to the
 * earlier entry. No hits → `misc`. Tags are the words that actually matched.
 */
(function (root) {
  const TAXONOMY = [
    { slug: 'ai', label: 'AI & ML', words: [
      'ai', 'llm', 'llms', 'gpt', 'chatgpt', 'claude', 'gemini', 'grok', 'deepseek', 'openai',
      'anthropic', 'agent', 'agents', 'agentic', 'prompt', 'prompts', 'prompting', 'inference',
      'fine-tuning', 'finetuning', 'rag', 'embeddings', 'transformer', 'transformers',
      'context window', 'open weights', 'huggingface', 'evals', 'sora', 'midjourney', 'comfyui',
      'diffusion', 'text-to-video', 'image generation', 'machine learning', 'neural network',
      'vllm', 'llama', 'qwen', 'mistral', 'copilot', 'agentic workflow',
    ] },
    { slug: 'crypto', label: 'Crypto & Web3', words: [
      'crypto', 'web3', 'bitcoin', 'btc', 'ethereum', 'eth', 'solana', 'defi', 'stablecoin',
      'stablecoins', 'airdrop', 'airdrops', 'tokenomics', 'onchain', 'on-chain', 'wallet',
      'wallets', 'nft', 'nfts', 'memecoin', 'memecoins', 'dex', 'cex', 'staking', 'yield farm',
      'altcoin', 'altcoins', 'monero', 'usdc', 'usdt', 'tether', 'binance', 'coinbase',
      'uniswap', 'hyperliquid', 'halving', 'sats', 'ordinals', 'taproot', 'lightning network',
      'self-custody', 'seed phrase',
    ] },
    { slug: 'trading', label: 'Markets & Trading', words: [
      'trading', 'trader', 'traders', 'perps', 'perp', 'leverage', 'long position', 'short position',
      'stop loss', 'take profit', 'pnl', 'drawdown', 'backtest', 'backtesting', 'technical analysis',
      'orderbook', 'order book', 'liquidation', 'liquidations', 'funding rate', 'market structure',
      'risk management', 'position sizing', 'macro', 'cpi', 'fomc', 'inflation', 'rate cut',
      'tariffs', 'yields', 'treasury', 'recession', 'dxy', 'options', 'futures', 'arbitrage',
      'mev', 'hft', 'polymarket', 'prediction market', 'altseason', 'bull market', 'bear market',
    ] },
    { slug: 'business', label: 'Business & Startups', words: [
      'startup', 'startups', 'founder', 'founders', 'fundraising', 'seed round', 'series a',
      'venture', 'pitch deck', 'valuation', 'revenue', 'mrr', 'arr', 'pricing', 'product market fit',
      'pmf', 'roadmap', 'mvp', 'hiring', 'jobs', 'interview', 'resume', 'recruiting', 'sales',
      'marketing', 'growth', 'ads', 'funnel', 'copywriting', 'conversion', 'churn', 'b2b', 'saas',
      'business', 'company', 'companies', 'acquisition', 'ipo', 'layoffs', 'remote work',
      'solopreneur', 'bootstrapped',
    ] },
    { slug: 'money', label: 'Money & Finance', words: [
      'personal finance', 'budget', 'budgeting', 'savings', 'index fund', 'index funds', '401k',
      'ira', 'pension', 'mortgage', 'credit card', 'credit score', 'debt', 'tax', 'taxes',
      'insurance', 'rent', 'landlord', 'real estate', 'financial independence', 'compound interest',
      'emergency fund', 'net worth', 'salary', 'paycheck', 'frugal', 'dividends', 'etf', 'etfs',
      'stocks', 'investing',
    ] },
    { slug: 'dev', label: 'Software & Dev Tools', words: [
      'code', 'coding', 'developer', 'developers', 'github', 'repo', 'repository', 'open source',
      'open-source', 'npm', 'framework', 'python', 'typescript', 'javascript', 'rust', 'golang',
      'sdk', 'api', 'cli', 'terminal', 'docker', 'kubernetes', 'vps', 'nginx', 'cloudflare', 'aws',
      'terraform', 'devops', 'self-hosted', 'selfhosted', 'linux', 'git', 'pull request', 'bug',
      'debugging', 'refactor', 'unit test', 'deploy', 'deployment', 'database', 'postgres', 'sql',
      'sqlite', 'regex', 'neovim', 'vim', 'vscode', 'homebrew', 'webhook', 'cron',
    ] },
    { slug: 'gadgets', label: 'Tech & Gadgets', words: [
      'iphone', 'android', 'pixel', 'samsung', 'laptop', 'macbook', 'ipad', 'airpods', 'smartwatch',
      'headphones', 'keyboard', 'monitor', 'gpu', 'cpu', 'nvidia', 'amd', 'intel', 'apple silicon',
      'ssd', 'router', 'unboxing', 'teardown', 'battery', 'charger', 'usb-c', 'firmware',
      'hardware', 'gadget', 'gadgets', 'kindle', 'e-reader', 'drone', 'vr headset', 'smart home',
    ] },
    { slug: 'design', label: 'Design & Craft', words: [
      'design', 'designer', 'ui', 'ux', 'figma', 'typography', 'typeface', 'font', 'fonts',
      'lettering', 'kerning', 'layout', 'css', 'tailwind', 'landing page', 'hero section', 'gradient',
      'palette', 'icon', 'icons', 'logo', 'branding', 'brand identity', 'wordmark', 'illustration',
      'photoshop', 'motion design', 'animation', 'animated', 'keyframes', 'easing', '3d', 'blender',
      'spline', 'shader', 'shaders', 'webgl', 'wireframe', 'prototype', 'accessibility', 'a11y',
      'design system', 'component library', 'vibecoded',
    ] },
    { slug: 'science', label: 'Science & Research', words: [
      'paper', 'papers', 'arxiv', 'preprint', 'research', 'study', 'study finds', 'journal', 'nature',
      'physics', 'quantum', 'astronomy', 'telescope', 'spacex', 'nasa', 'mars', 'exoplanet',
      'black hole', 'biology', 'gene', 'genes', 'crispr', 'dna', 'neuroscience', 'evolution',
      'climate', 'geology', 'chemistry', 'math', 'mathematics', 'theorem', 'statistics', 'experiment',
    ] },
    { slug: 'health', label: 'Health & Fitness', words: [
      'health', 'fitness', 'workout', 'workouts', 'gym', 'lifting', 'strength training', 'cardio',
      'running', 'marathon', 'protein', 'calories', 'nutrition', 'diet', 'keto', 'fasting', 'sleep',
      'longevity', 'supplements', 'vitamin', 'creatine', 'blood test', 'biomarkers', 'doctor',
      'medical', 'disease', 'cancer', 'mental health', 'therapy', 'adhd', 'anxiety', 'depression',
      'meditation', 'mindfulness', 'posture', 'injury', 'rehab', 'mobility', 'bjj', 'yoga',
    ] },
    { slug: 'food', label: 'Food & Cooking', words: [
      'recipe', 'recipes', 'cooking', 'cook', 'bake', 'baking', 'sourdough', 'bread', 'pasta',
      'pizza', 'steak', 'coffee', 'espresso', 'latte', 'cocktail', 'restaurant', 'restaurants',
      'food', 'dinner', 'lunch', 'breakfast', 'kitchen', 'chef', 'seasoning', 'sauce', 'grill',
      'barbecue', 'bbq', 'dessert', 'chocolate', 'vegan', 'vegetarian', 'fermentation', 'ramen',
    ] },
    { slug: 'travel', label: 'Travel & Places', words: [
      'travel', 'trip', 'flight', 'flights', 'airline', 'airport', 'hotel', 'hostel', 'airbnb',
      'visa', 'passport', 'itinerary', 'vacation', 'holiday', 'backpacking', 'digital nomad',
      'nomad', 'tourism', 'museum', 'hike', 'hiking', 'beach', 'road trip', 'tokyo', 'lisbon',
      'bali', 'bangkok', 'hanoi', 'saigon', 'ho chi minh', 'prague', 'warsaw', 'berlin', 'paris',
      'london', 'new york', 'dubai', 'istanbul',
    ] },
    { slug: 'sports', label: 'Sports', words: [
      'football', 'soccer', 'nba', 'nfl', 'mlb', 'premier league', 'champions league', 'formula 1',
      'f1', 'tennis', 'boxing', 'ufc', 'mma', 'cricket', 'rugby', 'golf', 'olympics', 'world cup',
      'playoffs', 'championship', 'athlete', 'coach', 'penalty', 'transfer window', 'grand slam',
    ] },
    { slug: 'music', label: 'Music', words: [
      'music', 'song', 'songs', 'album', 'albums', 'spotify', 'playlist', 'producer', 'rapper',
      'hip hop', 'hip-hop', 'techno', 'synth', 'guitar', 'piano', 'drummer', 'band', 'concert',
      'tour', 'lyrics', 'remix', 'soundcloud', 'vinyl', 'mixtape', 'beatmaker',
    ] },
    { slug: 'film', label: 'Film & TV', words: [
      'film', 'movie', 'movies', 'cinema', 'director', 'screenwriter', 'screenplay', 'actor',
      'actress', 'tv show', 'episode', 'trailer', 'netflix', 'hbo', 'a24', 'documentary',
      'box office', 'oscar', 'oscars', 'sequel', 'cinematography', 'sitcom', 'anime', 'manga',
    ] },
    { slug: 'games', label: 'Games', words: [
      'game', 'games', 'gaming', 'gamer', 'video game', 'video games', 'steam', 'playstation',
      'xbox', 'nintendo', 'ps5', 'indie game', 'rpg', 'fps', 'mmo', 'esports', 'speedrun',
      'game dev', 'unity', 'unreal engine', 'godot', 'level design', 'multiplayer', 'dlc',
      'game pass', 'roguelike',
    ] },
    { slug: 'books', label: 'Books & Writing', words: [
      'book', 'books', 'reading', 'novel', 'novels', 'author', 'writer', 'writing', 'essay',
      'essays', 'newsletter', 'blog', 'blog post', 'substack', 'memoir', 'fiction', 'nonfiction',
      'non-fiction', 'poetry', 'manuscript', 'publishing', 'editor', 'library', 'bookstore',
      'bookmark this', 'kindle',
    ] },
    { slug: 'art', label: 'Art & Photography', words: [
      'art', 'artist', 'artwork', 'painting', 'painter', 'drawing', 'photography', 'photographer',
      'film photography', '35mm', 'gallery', 'exhibition', 'sculpture', 'print', 'poster', 'mural',
      'graffiti', 'street art', 'concept art', 'digital art', 'pixel art', 'generative art',
      'oil painting', 'watercolor',
    ] },
    { slug: 'politics', label: 'Politics & World News', words: [
      'politics', 'political', 'election', 'elections', 'voters', 'congress', 'senate', 'parliament',
      'president', 'prime minister', 'policy', 'supreme court', 'constitution', 'government',
      'minister', 'campaign', 'protest', 'sanctions', 'war', 'military', 'missile', 'nato',
      'geopolitics', 'diplomacy', 'treaty', 'refugee', 'immigration', 'border', 'israel', 'gaza',
      'ukraine', 'russia', 'china', 'taiwan', 'iran', 'trump', 'biden', 'putin', 'zelensky',
      'netanyahu', 'brexit', 'osint', 'coup', 'ceasefire',
    ] },
    { slug: 'culture', label: 'Society & Culture', words: [
      'society', 'culture', 'cultural', 'religion', 'church', 'family', 'parenting', 'kids',
      'children', 'marriage', 'dating', 'relationships', 'friendship', 'community', 'generation',
      'gen z', 'millennials', 'boomers', 'work culture', 'city life', 'language', 'accent',
      'education', 'school', 'university', 'college', 'student', 'teacher', 'professor', 'media',
      'journalism', 'news', 'social media', 'reddit', 'tiktok', 'youtube', 'influencer', 'celebrity',
      'loneliness', 'friends',
    ] },
    { slug: 'humor', label: 'Humor & Memes', words: [
      'meme', 'memes', 'shitpost', 'joke', 'jokes', 'funny', 'lmao', 'lol', 'satire', 'parody',
      'sarcasm', 'wholesome', 'cute', 'dog', 'dogs', 'cat', 'cats', 'pet', 'pets', 'comedy',
      'stand-up', 'roast', 'cursed', 'unhinged', 'copypasta', 'hehe',
    ] },
    { slug: 'self', label: 'Self & Productivity', words: [
      'habit', 'habits', 'routine', 'routines', 'productivity', 'focus', 'procrastination',
      'discipline', 'motivation', 'mindset', 'journaling', 'goals', 'note-taking', 'notion',
      'obsidian', 'pkm', 'second brain', 'learning', 'learn', 'skill', 'skills', 'deliberate practice',
      'career', 'promotion', 'manager', 'leadership', 'burnout', 'work-life balance',
      'time management', 'deep work', 'attention', 'dopamine', 'self-improvement', 'personal growth',
    ] },
  ];

  root.XB = root.XB || {};
  root.XB.TAXONOMY = TAXONOMY;
  root.XB.CAT_LABELS = Object.assign(
    Object.fromEntries(TAXONOMY.map((c) => [c.slug, c.label])),
    { misc: 'Unclassified' },
  );
  root.XB.CAT_ORDER = TAXONOMY.map((c) => c.slug).concat('misc');
})(typeof globalThis !== 'undefined' ? globalThis : this);
