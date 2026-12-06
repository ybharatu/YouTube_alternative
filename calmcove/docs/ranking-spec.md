# CalmCove ranking specification

Status: implemented in `lib/rank/` and covered by `tests/rank.test.ts` (21 tests).
This document is the contract: if the code and this document disagree, that is a bug.

CalmCove is a **heuristic filter**, not a recommendation system trained on behaviour and
not mental-health treatment. It makes no clinical claim and has not been evaluated
clinically. It reorders a pool of videos that other sources produced; it never invents
videos and never claims to know what will make any individual feel better.

---

## 1. Where candidates come from

The ranker is pure: callers hand it a candidate pool. `lib/feed.ts` builds that pool.

| Source | How it is fetched | Cost | Why |
| --- | --- | --- | --- |
| `subscription` | Each subscribed channel's **uploads playlist** (`playlistItems.list`) | 1 unit/channel | Cheapest way to get a channel's recent videos. `search.list` would be 100×. |
| `interest` | `search.list` for up to 2 of the user's interest topics, cached 12 h | 100 units/search | Expensive, so capped per feed build and cached. |
| `chart` | `videos.list?chart=mostPopular` for Education / Music / Science & Technology | 1 unit/chart | Cheap variety and a natural exploration source. |
| `search` | `search.list` for the user's query (search page only) | 100 units | Only on explicit search. |
| `exploration` | Same pool, but flagged when it falls outside the user's recent and declared interests | — | Drives the exploration reservation. |

**Autoplay-driven "related video" chains are deliberately not a candidate source.** The
up-next list on the watch page is produced by this same ranker, not by YouTube's related
feed.

---

## 2. The score

```
final = relevance × calm × freshness × quality
```

All four factors are in `[0, 1]`, so `final` is too. Every factor and every sub-component
is returned with the item so the UI can explain it (`components/WhyPanel.tsx`, the
"Why this video?" panel).

`calm` asks *will this leave me feeling okay?* and `quality` asks *is it any good?*
Keeping them separate means a calm-but-empty slideshow and a stressful-but-excellent
documentary are each penalised for the right reason. Quality is specified in §2.5.

### 2.1 `calm` — how soothing the metadata looks

Starts at `1.0` and applies signed adjustments. Each penalty is capped so one repeated
word cannot dominate. All penalties are multiplied by the strictness multiplier
`k ∈ { relaxed: 0.6, balanced: 1.0, strict: 1.55 }`.

| Component | Rule | Cap |
| --- | --- | --- |
| `outrage` | `−0.07 ×` distinct conflict/outrage terms matched | `−0.32` |
| `fear` | `−0.10 ×` distinct fear/doom terms matched | `−0.40` |
| `severe` | `−0.20 ×` distinct distressing terms matched (see below) | `−0.45` |
| `clickbait` | `−0.09 ×` distinct curiosity-gap/hype phrases matched | `−0.32` |
| `caps` | ALL-CAPS ratio above 25 % of title words: `−0.6 × (ratio − 0.25)` | `−0.12` |
| `punctuation` | `−0.03 ×` excess `!` (above 1) and `?` (above 2) | `−0.10` |
| `emoji` | `−0.02 ×` emoji above 2 | `−0.08` |
| `sensitivity` | `−max(categoryPenalty, topicPenalty)` — see below | `−0.55` |
| `positives` | `+0.05 ×` distinct calm/educational/craft/nature/music terms | `+0.20` |
| `channelTrust` | `+0.25` if the user marked this channel calming | — |
| `stressedFeedback` | `−0.30` same video, `−0.18` same channel, `−0.15` same topic | `−0.45` |
| `toxicity` | Optional comment-sample check, **off by default** | `−0.30` |
| `llm` | Optional LLM classifier, **off by default** | `−0.30` |

**The severe tier.** `SEVERE_WORDS` (plus `SEVERE_WORDS_HI` / `SEVERE_WORDS_MR`) is a
separate, heavier tier chosen for *intensity* rather than framing: `nightmare`, `bloody`,
`massacre`, `terrifying`, `death`, `gore` and their Hindi/Marathi equivalents. When any of
them match, the calm score is additionally **capped**:

| Strictness | Cap once a severe term matches |
| --- | --- |
| relaxed | `0.72` |
| balanced | `0.60` |
| strict | `0.50` |

Without that cap a distressing title could still score highly because its description
happened to contain several calm words. The `positives` cap was also reduced from `+0.35`
to `+0.20` for the same reason: calm words are a tie-breaker, not a counterweight.

**Neutralising phrases.** `NEUTRALISING_PHRASES` stops domain terms from being read as
distress: `killer whale` suppresses `killer`, `cold-blooded` and `blood pressure` suppress
`blood`, `dead sea` suppresses `dead`. Before this, a David Attenborough documentary about
orcas tripped the severe tier purely because its description mentioned killer whales. The
trade-off is deliberate: if a description contains both "killer whale" and a genuinely
violent use of "killer", the term is not counted.

Matching is case-insensitive over `title + description(≤1200 chars) + tags`, with curly
apostrophes normalised so `you won’t believe` and `you won't believe` both match.
The word lists live in `lib/rank/lexicon.ts` and are meant to be edited.

**How entries match.** Multi-word entries match as substrings of the normalised text.
Single words match **whole words**, plus the plural (`war` matches "war" and "wars" but not
"warm"; `nightmare` matches "nightmares"). The original implementation used plain substring
matching, which produced real false positives — "warm" matched `war`, "families" matched
`lie`, "familiar" matched `liar`, "deadline" matched `dead` — and was enough to tag a whale
documentary as conflict content. `collapseRedundant()` then drops entries another entry
already covers, so a hit count means *distinct concepts matched*.

**Sensitive topics.** Base penalties before `k`: `news 0.45`, `politics 0.50`,
`true-crime 0.50`, `conflict 0.55`, plus YouTube category penalties
(`News & Politics 0.45`, `Nonprofits & Activism 0.35`). The larger of the topic and
category penalty is used, never both.

Sensitive content is **penalised, not hidden**: a separate per-day allowance
(`newsAllowancePerDay`, default 2) controls how many sensitive items may appear, and the
count already seen today is subtracted. This is the "stay informed" control.

### 2.2 `relevance` — how much it matches this person

```
base        = 0.25 + 0.5 × interest + subscription
relevance   = clamp( (base + calmingFeedback) × sourceWeight − watchedPenalty − topicDecay , 0.01, 1 )
```

| Term | Value |
| --- | --- |
| `interest` | `0.8 × min(1, weight/1.5)` if the topic matches an interest, else `0.5 × …` if an interest word appears in the text |
| `subscription` | `+0.35` from a subscribed channel |
| `sourceWeight` | subscription `1.0`, interest `0.95`, search `0.9`, chart `0.7`, exploration `0.6` |
| `calmingFeedback` | `+0.15` same channel, `+0.10` same topic (capped `+0.25`) |
| `watchedPenalty` | `+0.7` if already in the user's history |
| `topicDecay` | `min(0.4, (recent count − 1) × 0.12)` for topics watched repeatedly in the last 3 days |

### 2.3 `freshness` — floored exponential decay

```
freshness = 0.45 + 0.55 × 0.5 ^ (ageHours / halfLifeHours)
```

Half-lives: subscription `72 h`, chart `48 h`, search/interest `1440 h` (60 days),
exploration `720 h`. A future-dated video is treated as age 0.

The `0.45` floor is load-bearing. A pure exponential drove anything older than a few months
to effectively zero, so the final score became zero however calm or relevant the video was —
searching "whale facts" buried every evergreen nature documentary beneath the newest upload.
With the floor, recency is still a strong signal (a fresh video scores up to ~2.2× an old
one) but age alone cannot decide the feed. Search and interest use a long half-life because
someone searching for information wants the best answer, not the newest one; subscriptions
and charts stay short because there recency *is* the point.

---

### 2.4 Multilingual calm signals — English, Hindi, Marathi

The calm filter is language-aware. The same six signals (§2.1) are computed from
Devanagari metadata as well as Latin, using three lists per signal:

| Signal | English | Hindi | Marathi |
| --- | --- | --- | --- |
| `outrage` | `OUTRAGE_WORDS` | `OUTRAGE_WORDS_HI` | `OUTRAGE_WORDS_MR` |
| `fear` | `FEAR_WORDS` | `FEAR_WORDS_HI` | `FEAR_WORDS_MR` |
| `clickbait` | `CLICKBAIT_PATTERNS` | `CLICKBAIT_PATTERNS_HI` | `CLICKBAIT_PATTERNS_MR` |
| `positives` | `POSITIVE_WORDS` | `POSITIVE_WORDS_HI` | `POSITIVE_WORDS_MR` |

**Why matching differs by script.** English entries are matched as substrings of the
normalised text, which is right for space-delimited English. Devanagari is more
agglutinative, so a bare substring match on a short word produces false positives:
`डर` (fear) occurs inside `अंडर` (under). Devanagari **single words** are therefore
matched as a *prefix of a whole token*, which still catches inflections
(`खतर` → खतरा, खतरे, खतरनाक) without matching mid-word. Devanagari **multi-word
entries** are matched as substrings. Hindi and Marathi share the script and much of the
vocabulary, so both lists are applied to any Devanagari text and the matched phrases are
de-duplicated, which prevents double counting.

**Topic inference** (`TOPIC_RULES`, §2.1 `sensitivity`) is extended by
`TOPIC_KEYWORDS_HI_MR`: Hindi and Marathi words for news, politics, crime, nature, music,
food, craft, learning, calm, space, technology, sport, comedy and gaming map onto the same
internal topics, so the per-topic cap, topic decay and sensitivity penalty all work on
Indic content.

> Two real false positives were found by the test suite and fixed: the Hindi postposition
> `में` ("in") was a politics keyword and matched almost any Hindi sentence, and Marathi
> `पक्ष` ("party") is a prefix of `पक्षी` ("bird"). The test suite now pins both.

**Language detection** (`guessLanguage`) is a documented heuristic: Latin text is reported
as `en`; Devanagari is scored against frequent Hindi and Marathi function words, and a tie
is reported as `hi`. It is reported as a guess, never as a fact — telling Hindi and Marathi
apart in short or code-mixed text is genuinely ambiguous, and this is recorded as a
limitation.

The detected `script` and `language` are returned in `LanguageSignals`, so the
"Why this video?" panel can show which phrases matched and in which language.

### 2.5 `quality` — is this worth watching?

Added after a user reported that a search for "facts about goats" surfaced low-view videos
from unfamiliar channels while established natural-history channels were nowhere in sight.
Everything here comes from fields the YouTube Data API actually returns.

| Component | Weight | Source | Shape |
| --- | --- | --- | --- |
| `authority` | `0.42` | `channels.list` → `statistics.subscriberCount` | `log10(subs + 10) / 7.5`, capped at 1, plus `+0.12` for a curated educational/natural-history channel name |
| `popularity` | `0.32` | `videos.list` → `statistics.viewCount` | `(log10(views + 10) − 2.5) / 5`, capped at 1 |
| `engagement` | `0.18` | `likeCount / viewCount` | saturates at 4 % (`GOOD_LIKE_RATIO`) |
| `aiPenalty` | — | title/description | `−0.25` for a declared AI video, `−0.10` for a title with ≥ 3 separators, capped at `−0.35` |
| base | `0.08` | — | — |

```
quality = clamp(0.08 + 0.42·authority + 0.32·popularity + 0.18·engagement − aiPenalty, 0.05, 1)
```

Anchor points, measured from live searches: Nat Geo Animals `0.83`, Kurzgesagt `0.95`,
Be Smart `0.78`, an 89.7 K-subscriber channel with 29 K views `0.57`, a 1.9 K-subscriber
channel with a 0.30 % like ratio `0.43`, a 8.1 K-subscriber channel with 1.8 K views `0.38`.

**On dislikes.** The API does **not** expose `dislikeCount`. `videos.list` returns
`viewCount, likeCount, favoriteCount, commentCount` and nothing else — YouTube removed public
dislike counts in December 2021. The like-to-view ratio is the engagement proxy instead, and
that is the closest signal that exists. A channel that hides its like count scores `0`
engagement rather than being penalised as if it had none.

**On "AI slop".** Real detection needs the video itself. The penalty here is deliberately
narrow: it fires on an outright AI declaration or a keyword-stuffed title, and nothing else.
It is a small demotion, not a classifier, and it is reported in the explanation panel so a
user can see why.

**Channel statistics** are fetched once per 24 h per channel (`statsCachedAt`) and cost
1 quota unit per 50 channels, so the whole signal is effectively free next to a search.
A channel that hides its subscriber count scores `authority = 0` rather than being treated
as a tiny channel.

## 3. Anti-rut rules

These are what stop CalmCove becoming a filter bubble.

1. **Per-channel cap** (`perChannelCap`, default 2) — at most N videos from one channel on a page.
2. **Per-topic cap** (`perTopicCap`, default 4) — at most N videos on one inferred topic on a page.
3. **Exploration reservation** (`exploreShare`, default 0.18) — that share of every page is
   reserved for videos outside the user's recent topics, declared interests and subscriptions,
   so a bubble cannot form. The reserved items are still **chosen and ordered by score**; the
   quota controls page composition, never ordering.
4. **Topic decay** — repeated watching of one topic lowers its relevance for a while (§2.2).
5. **No infinite feed** — the page reports `exhausted` and the UI shows a clear
   "You're all caught up" end state. There is no autoplay-next and autoplay is off by default.
6. **Already-watched videos are heavily demoted** rather than silently repeated.

Caps are enforced **per page** and reset at each page boundary. To keep pagination stable
while doing that, the pool is consumed exactly once in a single deterministic pass that
emits blocks of `pageSize`; page *N* therefore always contains the same items for the same
inputs, and an item never appears on two pages.

---

## 4. Determinism

`buildFeed` is a pure function of `(candidates, UserContext)`; `UserContext` carries an
explicit `now`, so there is no hidden clock read. Ordering is total:

```
score DESC → publishedAt DESC → youtubeId ASC
```

**One documented exception lives outside the ranker.** The Shorts *view*
(`buildShortsFeedPages` in `lib/feed.ts`) starts at a rotating position that advances by one page
per visit and wraps, so refreshing shows different shorts instead of the same first dozen. The
rotation is applied to the finished pool — after scoring and paging — so score order inside the
window is untouched. `buildFeed` itself remains a pure function; the rotation is a caller
decision, and the position is stored per user (`UserSettings.shortsRotation`).

> Rotating *inside* the scorer does not work: each page is re-sorted by score after selection, so
> a rotated window still surfaced the same top item. Rotating the page *index* runs into the
> per-page caps and produced shrinking pages (12, 10, 5, 4…). Assembling the pool once and
> rotating the finished list is the only approach that gives a full page starting somewhere new.

A page is always sorted by score, so the ranking is never overridden. `explorationSeed`
breaks ties between items whose scores are **exactly equal** (`seededTiebreak`, an FNV-style
hash of the video id and the seed). Changing the seed therefore varies the feed without ever
reordering items that genuinely differ in score.

> This replaced an earlier design that shuffled the exploration pool and interleaved it at
> random positions. On the search page, where every result is "exploration" for a user whose
> interests do not match the query, that meant the ranking was effectively ignored: a video
> with score `0.085` could appear above one with `0.175`. Exploration is now a *quota*, not a
> shuffle.

Tested by `tests/rank.test.ts` → "produces byte-identical output for identical inputs" and
"mulberry32 is a reproducible PRNG".

---

## 5. Feedback → ranking

| Control | Stored as | Effect on future ranking |
| --- | --- | --- |
| **Felt calming** | `Feedback(kind='calming')` + channel added to `calmingChannels` | `+0.25` calm for that channel, `+0.15` relevance for its videos |
| **Too stressful** | `Feedback(kind='stressful')` | `−0.30` same video, `−0.18` same channel, `−0.15` same topic |
| **Not now** | `Feedback(kind='not_now')` | That video is excluded from all feeds |
| **Don't recommend this channel** | `Feedback` + `Mute(kind='channel')` | Excluded everywhere |
| **Mute this topic** | `Feedback` + `Mute(kind='topic')` | Excluded everywhere |

All feedback is per-user; the ranking context is built from the signed-in user's rows only.
"Felt calming" on one account therefore cannot change another account's feed (verified in
§7). A channel counts as calming only while it has calming feedback and no stressful
feedback.

Mutes are absolute: `excludeReason()` runs before scoring, and excluded items are reported
in `FeedPage.excluded` with a machine-readable reason so the UI can show why something is
missing.

---

## 6. Settings that change ranking

| Setting | Default | Effect |
| --- | --- | --- |
| `strictness` | `balanced` | Multiplies every penalty by 0.6 / 1.0 / 1.55 |
| `exploreShare` | `0.18` | Exploration reservation per page |
| `perChannelCap` | `2` | Anti-rut channel cap |
| `perTopicCap` | `4` | Anti-rut topic cap |
| `newsAllowancePerDay` | `2` | How many sensitive items may surface per day |
| `explorationSeed` | `20261205` | Reproducible exploration order |
| `hideViewCounts` / `hideLikeCounts` | `false` | Display only — never used in scoring |
| `showComments` | `false` | Display only |
| `autoplay` | `false` | Display/player only |
| `toxicityCheckEnabled` | `false` | Optional extra `calm` penalty |
| `llmClassifierEnabled` | `false` | Optional extra `calm` penalty |

CalmCove never uses view or like counts as a ranking input — popularity is not calmness.

---

## 7. Test coverage map

| Requirement | Test |
| --- | --- |
| Calm/educational beats outrage/clickbait at equal relevance | "ranks a calm educational video above outrage and clickbait at equal relevance" |
| Strict penalises sensitive content more than relaxed | "penalises a sensitive topic more under strict than under relaxed" |
| Channel cap enforced | "caps how many videos from one channel appear on a page" |
| Topic cap enforced | "caps how many videos on one topic appear on a page" |
| Exploration share enforced | "reserves the configured share of a page for exploration" |
| Muted topic never appears | "never serves a muted topic" |
| Muted keyword never appears | "never serves a muted keyword" |
| "Stay informed" allowance | "limits sensitive items by the daily allowance" / "drops … to zero once the quota is used" |
| "Too stressful" lowers similar items | "lowers later items from a channel marked too stressful" |
| "Felt calming" raises similar items | "raises later items from a channel marked felt calming" |
| "Not now" hides the video | "hides a video the user marked not now" |
| Topic decay | "demotes topics the user has watched a lot recently" |
| Watched videos demoted | "demotes a video the user already watched" |
| Pagination + end state | "paginates without repeating items and reports when the feed is exhausted" |
| Determinism | "produces byte-identical output for identical inputs" |
| Explainability | "reports the score components needed by the Why this video panel" |
| Latin entries match whole words | `tests/rank.regression.test.ts` → "does not flag … as outrage or fear" (6 cases) |
| Plurals still match | "still matches plurals of listed words" |
| Distress is capped | "caps calm at 0.6 for a severe title at balanced strictness" |
| Calm words cannot cancel distress | "does not let calm words in the description cancel distress" |
| Domain terms neutralised | "does not treat killer whale as distress" / "still penalises the alarming word when it is used plainly" |
| Freshness floor | "keeps freshness above a floor for very old videos" |
| Evergreen calm beats fresh fear-framing | "ranks an old calm documentary above a fresh fear-framed video" |
| Devanagari tokenisation with matras | "does not split Devanagari words at their vowel signs" |
| Channel authority rises with subscribers | `tests/rank.quality.test.ts` → "increases with subscriber count" |
| Educational channels get a small bonus | "gives a small bonus to known educational and natural-history channels" |
| Reach saturates with views | "increases with views and saturates" |
| Engagement from the like ratio | "saturates at a good ratio" / "reports the ratio for the explanation panel" |
| AI penalty fires and is capped | "penalises a declared AI video" / "never exceeds its cap" |
| Quality in the final score | "multiplies into the score and is reported" |
| Established channel beats a small low-view one | "puts a big established channel above a tiny low-view channel at equal calm" |
| Keyword-stuffed video demoted | "demotes a keyword-stuffed low-view video below a plain one" |
| A page is never shuffled out of order | `tests/rank.test.ts` → "reserves the configured share of a page for exploration" (exploration quota, score order preserved) |
| Hindi outrage/clickbait beaten by calm Hindi | `tests/rank.i18n.test.ts` → "ranks a calm Hindi video above an outrage/clickbait Hindi video" |
| Marathi outrage/clickbait beaten by calm Marathi | "ranks a calm Marathi video above an outrage Marathi video" |
| Devanagari prefix matching, no mid-word false positive | "matches inflected words by token prefix" / "does not fire on a mid-word fragment" |
| Hindi/Marathi topic inference | "infers the news topic from Hindi news words" / "infers topics from Marathi words" |
| Sensitivity + allowance in an Indic language | "applies the daily stay-informed allowance to Hindi news" |
| Language preference boosts without penalising | "boosts a video in a language the user asked for" / "never penalises a video in a language the user did not pick" |

Run them with `npm test`.

---

## 8. Known limitations

- **Metadata only — thumbnails are never analysed.** Scoring uses title, description and
  tags. CalmCove cannot see a thumbnail, so a graphic image attached to a neutrally-titled
  video is invisible to it. This was reported directly: a search for "whale facts" showed a
  bloody whale thumbnail that the ranker could not penalise. Fixing it needs a vision model
  (a different kind of dependency from the text lexicon) or a user-side control such as
  blurring thumbnails. Neither is implemented.
- **A calm-sounding title on a stressful video still scores well.** The optional classifier
  exists to narrow that gap and is off by default.
- **Neutralising phrases are a blunt instrument.** If a description contains both
  "killer whale" and a genuinely violent use of "killer", the term is not counted at all.
- **Three languages are supported, not every language.** English, Hindi and Marathi have
  lexicons; content in any other language falls through to the neutral calm score, and the
  per-topic rules will not recognise it. Adding a language means adding one lexicon file
  (`lib/rank/lexicon.devanagari.ts` shows the pattern).
- **Hindi and Marathi are confusable.** They share a script and much vocabulary, so
  `guessLanguage` is a heuristic over function words and misclassifies short or code-mixed
  text. It only affects the small relevance boost, never a penalty.
- **Code-mixing is only partially handled.** Hinglish titles that write Hindi in Latin
  script ("khatarnak", "bardabad") are not matched, because the Latin lists are English.
- **Topic inference is keyword-based** (`TOPIC_RULES`), so mislabelled topics are possible;
  the per-topic cap and topic decay inherit that error.
- **No personalisation model.** Nothing is learned; feedback only adjusts the explicit
  weights above.
- **No clinical evaluation.** CalmCove cannot and does not claim to reduce anger or anxiety
  in any measured sense.
- **Optional components are unexercised.** The toxicity and LLM paths exist in the scoring
  contract but are disabled by default and are not covered end-to-end by tests.
