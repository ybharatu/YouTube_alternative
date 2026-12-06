/**
 * CalmCove language lexicon.
 *
 * These lists are heuristics over *metadata only* (title, description, tags).
 * They are deliberately small, readable and auditable. They are NOT a
 * classifier, NOT clinical, and make no claim about content quality or the
 * viewer's mental health. See docs/ranking-spec.md.
 *
 * Edit these lists to tune CalmCove's sensitivity. Every entry is matched
 * case-insensitively; entries with a space are matched as phrases.
 */

/** Conflict, outrage, drama and aggression framing. */
export const OUTRAGE_WORDS: readonly string[] = [
  'destroyed', 'destroys', 'destroying', 'owns', 'owned', 'slams', 'slammed',
  'blasts', 'blasted', 'shreds', 'shredded', 'humiliated', 'brutal', 'brutally',
  'epic fail', 'fail compilation', 'rant', 'rants', 'furious', 'outraged',
  'outrage', 'fury', 'scam', 'scammer', 'fraud', 'exposed', 'exposing',
  'caught', 'busted', 'feud', 'drama', 'beef', 'takedown', 'taken down',
  'callout', 'calls out', 'claps back', 'clapback', 'savage', 'roasted',
  'roast', 'wrecked', 'rekt', 'triggered', 'meltdown', 'freakout',
  'freak out', 'blowup', 'blow up', 'shame', 'shamed', 'pathetic', 'disgusting',
  'hate', 'haters', 'worst', 'terrible', 'stupid', 'idiot', 'moron', 'liar',
  'lie', 'lies', 'betrayal', 'betrayed', 'fight', 'fights', 'fighting',
  'war', 'attack', 'attacks', 'attacked', 'enemy', 'enemies', 'versus',
  'confronts', 'confrontation', 'argument', 'argues', 'slams back',
];

/** Fear, doom, catastrophe and threat framing. */
export const FEAR_WORDS: readonly string[] = [
  'doom', 'doomed', 'doomsday', 'collapse', 'collapsing', 'catastrophe',
  'catastrophic', 'disaster', 'apocalypse', 'apocalyptic', 'nightmare',
  'terrifying', 'terrified', 'horrifying', 'horrific', 'deadly', 'fatal',
  'fatalities', 'panic', 'panicking', 'threat', 'threatened', 'emergency',
  'crisis', 'danger', 'dangerous', 'warning', 'warns', 'shocking', 'shocked',
  'disturbing', 'creepy', 'haunted', 'cursed', 'dead', 'death', 'deaths',
  'killed', 'killing', 'murder', 'murdered', 'massacre', 'tragedy', 'tragic',
  'toxic', 'poison', 'poisoned', 'extinction', 'end of', 'final days',
  'last chance', 'you could die', 'be careful', 'never do this',
];

/**
 * Curiosity-gap and hype patterns. Matched as whole phrases against a
 * normalised copy of the text so that "you won't believe" also matches
 * "you won’t believe" (curly apostrophe) and "you wont believe".
 */
export const CLICKBAIT_PATTERNS: readonly string[] = [
  "you won't believe", 'you wont believe', "won't believe", 'wont believe',
  'nobody talks about', "nobody's talking about", "they don't want you to know",
  'they dont want you to know', 'the truth about', 'what they hide',
  'this is why', 'here is why', "here's why", 'watch before', 'must see',
  'must watch', 'gone wrong', 'gone sexual', 'shocking truth', 'insane',
  'unbelievable', 'mind blowing', 'mindblowing', 'jaw dropping',
  'you need to see', 'i was wrong', 'the real reason', 'secret they',
  'what happens next', 'number 7 will', 'top 10', 'top 5', 'tier list',
  'exposed', 'revealed', 'the untold', 'untold truth', 'finally revealed',
  'breaking', 'you wont expect', "you won't expect", 'literally',
  'changed my life', 'this one trick', 'one simple trick', 'doctors hate',
  'no one is talking about',
];

/**
 * The most distressing terms, scored as a separate, heavier tier.
 *
 * These are a subset of the outrage/fear lists chosen for intensity rather than
 * framing: a title containing "nightmare", "bloody" or "massacre" should not be
 * able to reach a high calm score just because the description also contains
 * words like "ocean" or "documentary". See `severeFloor` in calm.ts.
 */
export const SEVERE_WORDS: readonly string[] = [
  'nightmare', 'nightmares', 'blood', 'bloody', 'bloodshed', 'gore', 'gory',
  'corpse', 'corpses', 'carcass', 'death', 'deaths', 'dead', 'deadly',
  'kill', 'kills', 'killed', 'killing', 'killer', 'killers', 'murder',
  'murdered', 'murderer', 'massacre', 'slaughter', 'torture', 'tortured',
  'terrifying', 'terrified', 'horrifying', 'horrific', 'horror',
  'apocalypse', 'apocalyptic', 'doomsday', 'catastrophe', 'catastrophic',
  'disaster', 'mutilated', 'decapitated', 'brutal', 'brutally', 'suffering',
  'starving', 'dying', 'fatal', 'fatalities', 'wounded', 'guts', 'graphic',
];

/**
 * Phrases that make an otherwise alarming word benign.
 *
 * "Killer whale" is a species name, not violence, and "cold-blooded" is a
 * biological term. Without this list a calm David Attenborough documentary about
 * orcas trips the severe tier purely because its description contains "killer".
 * When the phrase is present anywhere in the metadata, the listed terms are
 * dropped from that video's signals.
 *
 * The trade-off is deliberate and documented: if a description contains both
 * "killer whale" and a genuinely violent use of "killer", the term is not
 * counted. Precision on calm nature content matters more here than catching
 * that rare overlap.
 */
export const NEUTRALISING_PHRASES: ReadonlyArray<{ phrase: string; neutralises: readonly string[] }> = [
  { phrase: 'killer whale', neutralises: ['killer'] },
  { phrase: 'killer whales', neutralises: ['killer'] },
  { phrase: 'cold-blooded', neutralises: ['blood'] },
  { phrase: 'cold blooded', neutralises: ['blood'] },
  { phrase: 'blood pressure', neutralises: ['blood'] },
  { phrase: 'blood sugar', neutralises: ['blood'] },
  { phrase: 'blood type', neutralises: ['blood'] },
  { phrase: 'blood test', neutralises: ['blood'] },
  { phrase: 'blood donation', neutralises: ['blood'] },
  { phrase: 'dead sea', neutralises: ['dead'] },
  { phrase: 'deadlift', neutralises: ['dead'] },
  { phrase: 'deadpan', neutralises: ['dead'] },
  { phrase: 'kills bacteria', neutralises: ['kill'] },
  { phrase: 'kills germs', neutralises: ['kill'] },
  { phrase: 'kill switch', neutralises: ['kill'] },
];

/** Calm, constructive and skill-oriented signals. */
export const POSITIVE_WORDS: readonly string[] = [
  'how to', 'tutorial', 'walkthrough', 'guide', 'beginners', 'beginner',
  'lesson', 'lessons', 'learn', 'learning', 'explained', 'explainer',
  'introduction to', 'basics', 'documentary', 'nature', 'forest', 'woodland',
  'ocean', 'sea', 'river', 'lake', 'mountain', 'meadow', 'wildlife', 'birds',
  'birdwatching', 'garden', 'gardening', 'plants', 'flowers', 'botany',
  'rain', 'rainfall', 'snowfall', 'sunrise', 'sunset', 'stargazing',
  'astronomy', 'night sky', 'cooking', 'recipe', 'baking', 'bread', 'pastry',
  'knitting', 'sewing', 'quilting', 'embroidery', 'crochet', 'woodworking',
  'pottery', 'ceramics', 'calligraphy', 'watercolor', 'watercolour',
  'sketching', 'origami', 'bookbinding', 'restoration', 'repair', 'maintenance',
  'piano', 'guitar', 'violin', 'cello', 'symphony', 'orchestra', 'chamber music',
  'classical music', 'ambient', 'lofi', 'lo-fi', 'meditation', 'breathing',
  'mindfulness', 'yoga', 'stretching', 'sleep', 'walk', 'walking', 'hike',
  'hiking', 'museum', 'archive', 'lecture', 'seminar', 'science', 'physics',
  'chemistry', 'mathematics', 'geometry', 'history of', 'biography',
  'literature', 'poetry', 'philosophy', 'language learning', 'craft',
  'cooking show', 'slow living', 'tea', 'coffee brewing', 'aquarium',
  'model making', 'train', 'trains', 'astrophotography', 'photography basics',
];

/**
 * Topic keywords mapped onto CalmCove's internal topic taxonomy. The first
 * list whose keyword matches wins, so ordering encodes priority.
 */
export const TOPIC_RULES: ReadonlyArray<{ topic: string; keywords: readonly string[] }> = [
  { topic: 'news', keywords: ['news', 'headline', 'breaking news', 'report', 'press conference', 'election', 'senate', 'parliament', 'geopolitics'] },
  { topic: 'politics', keywords: ['politics', 'political', 'government', 'policy', 'debate', 'campaign', 'protest', 'immigration'] },
  { topic: 'true-crime', keywords: ['true crime', 'murder', 'homicide', 'cold case', 'serial killer', 'forensic', 'crime documentary', 'court', 'trial'] },
  { topic: 'conflict', keywords: ['war', 'military', 'combat', 'weapons', 'invasion', 'airstrike', 'missile'] },
  { topic: 'finance', keywords: ['stock', 'market', 'crypto', 'bitcoin', 'investing', 'economy', 'inflation', 'recession', 'money'] },
  { topic: 'nature', keywords: ['nature', 'wildlife', 'forest', 'ocean', 'bird', 'animal', 'plant', 'garden', 'ecosystem', 'national park'] },
  { topic: 'music', keywords: ['music', 'piano', 'guitar', 'orchestra', 'symphony', 'song', 'album', 'concert', 'jazz', 'ambient'] },
  { topic: 'food', keywords: ['recipe', 'cooking', 'baking', 'kitchen', 'cuisine', 'bread', 'coffee', 'tea'] },
  { topic: 'craft', keywords: ['craft', 'woodworking', 'pottery', 'knitting', 'sewing', 'calligraphy', 'origami', 'restoration', 'diy'] },
  { topic: 'learning', keywords: ['tutorial', 'lesson', 'course', 'lecture', 'explained', 'science', 'math', 'physics', 'history', 'documentary', 'how to'] },
  { topic: 'calm', keywords: ['meditation', 'mindfulness', 'breathing', 'yoga', 'sleep', 'relax', 'calm', 'ambience', 'asmr', 'slow'] },
  { topic: 'technology', keywords: ['programming', 'software', 'code', 'engineering', 'robotics', 'hardware', 'linux', 'javascript'] },
  { topic: 'space', keywords: ['space', 'astronomy', 'nasa', 'telescope', 'galaxy', 'planet', 'rocket'] },
  { topic: 'sport', keywords: ['sport', 'football', 'basketball', 'soccer', 'running', 'cycling', 'climbing'] },
  { topic: 'comedy', keywords: ['comedy', 'stand up', 'standup', 'sketch', 'funny', 'parody'] },
  { topic: 'gaming', keywords: ['gameplay', 'gaming', 'walkthrough part', 'speedrun', 'lets play', "let's play"] },
];

/**
 * YouTube category id -> CalmCove topic.
 *
 * Used as a fallback when the text yields no topic. This matters most for music:
 * a track titled just "Despacito" has none of the music keywords, so it inferred
 * as `general` — which meant a "music" mute silently let it through, and the
 * per-topic cap never applied to music either.
 */
export const CATEGORY_TOPICS: Readonly<Record<string, string>> = {
  '1': 'film',            // Film & Animation
  '2': 'vehicle',         // Autos & Vehicles
  '10': 'music',          // Music
  '15': 'animal',         // Pets & Animals
  '17': 'sport',          // Sports
  '19': 'travel',         // Travel & Events
  '20': 'gaming',         // Gaming
  '22': 'people',         // People & Blogs
  '23': 'comedy',         // Comedy
  '24': 'entertainment',  // Entertainment
  '25': 'news',           // News & Politics
  '26': 'lifestyle',      // Howto & Style
  '27': 'learning',       // Education
  '28': 'technology',     // Science & Technology
  '29': 'activism',       // Nonprofits & Activism
};

/** YouTube category ids that CalmCove treats as sensitive by default. */
export const SENSITIVE_CATEGORIES: Readonly<Record<string, number>> = {
  // YouTube videoCategoryId -> base penalty (0..1) before strictness scaling.
  '25': 0.45, // News & Politics
  '29': 0.35, // Nonprofits & Activism (often campaigning/fundraising urgency)
};

/** Topic-level base penalties before strictness scaling. */
export const SENSITIVE_TOPICS: Readonly<Record<string, number>> = {
  news: 0.45,
  politics: 0.5,
  'true-crime': 0.5,
  conflict: 0.55,
};

/** Strictness multipliers applied to every penalty. */
export const STRICTNESS_MULTIPLIER: Readonly<Record<string, number>> = {
  relaxed: 0.6,
  balanced: 1,
  strict: 1.55,
};
