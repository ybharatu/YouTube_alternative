# CalmCove visual/UX reference specification

Derived by measuring the **real YouTube web UI** (signed out) in a private headless Chrome.
This document describes *only visible UI*: element geometry, computed colours, font metrics,
and observable gating states. It makes **no claim** about YouTube's backend, data model,
ranking or recommendation logic.

**Every factual claim is tagged exactly one of:**

| tag | meaning |
|---|---|
| **OBSERVED** | backed by a measurement dump, DOM file, screenshot, or REA evidence ID cited inline |
| **INFERRED** | my interpretation of observations; could be wrong |
| **IMPLEMENTATION CHOICE** | a decision for CalmCove, not a claim about YouTube |

---

## 1. Method, environment and constraints

| item | value | evidence |
|---|---|---|
| Browser | `Chrome/158.0.8127.108`, protocol 1.3, V8 15.8.62.84 | REA `ev_b92d56bb…`, all dumps |
| UA | `…HeadlessChrome/158.0.0.0 Safari/537.36` | `measure-home-1440.json` → `viewport.ua` |
| Profile | private temp profile `$TMPDIR/calmcove-cdp-9333` (fresh-profile check on `-9444`) | harness `tools/cdp.mjs` |
| Desktop viewport | 1440 × 900, DPR 1, `mobile:false` | `measure-*-1440.json` → `viewport` |
| Mobile viewport | 390 × 844, DPR 1, `mobile:true` (touch emulation; **UA stays desktop**) | `measure-*-390.json` → `viewport` |
| Driver | `node tools/cdp.mjs` + `.reference-capture/scripts/*` | `capture-manifest.json` |

**Constraints honoured (OBSERVED from the run logs):** never signed in; no like/subscribe/
comment/save action; no cookie reading; the user's real Chrome profile was never opened.

**INFERRED:** because the UA remains desktop `HeadlessChrome` at 390 px, the 390 px captures
show **desktop YouTube reflowed narrow**, *not* `m.youtube.com`. No `ytm-*` mobile-web shell
was observed (`flags.isMobileWebSurface: false` in every 390 dump;
`bottomNavPresent: false` in every dump). Treat all "mobile" numbers below as
*desktop-responsive at 390 px*.

**OBSERVED:** at 390 px on `/watch`, `window.innerWidth` reported **425** and
`innerHeight` **918** although 390 × 844 was requested (`measure-watch-390.json` →
`viewport`), and `#primary` was 442.66 px wide at `x = -18.33`. The desktop watch layout
does not fit 390 px and horizontally overflows/centres. See §10 and Reference gaps.

---

## 2. Evidence inventory

Measurement dumps (`.reference-capture/`, JSON, all from `getComputedStyle` /
`getBoundingClientRect`):

```
measure-home-1440.json  measure-home-390.json
measure-trending-1440.json  measure-trending-390.json
measure-channel-1440.json  measure-channel-390.json
measure-search-1440.json  measure-search-390.json
measure-watch-1440.json  measure-watch-390.json
measure-shorts-1440.json  measure-shorts-390.json
measure-subscriptions-1440.json  measure-subscriptions-390.json
measure-history-1440.json  measure-history-390.json
measure-home-1440-freshprofile.json      # separate private profile, port 9444
measure-responsive-sweep.json            # 13 widths, channel page
capture-manifest.json                    # run manifest
gaps.json                                # dark-theme + watch-control + history detail
probe-1440.json  probe2-home.json  probe2-channel.json
probe3-card.json  probe3-chip.json  probe3-chip-unselected.json
probe3-search-item.json  probe3-watch-meta.json
```

DOM dumps (`.reference-capture/dom-<page>-<width>.html`): `home-1440`, `home-390`,
`search-1440`, `search-390`, `watch-1440`, `watch-390`
(1.99 MB – 3.56 MB each; `document.documentElement.outerHTML`).

Screenshots — originals in `.reference-capture/`, copies in `docs/reference/`:
`home-1440.png`, `home-390.png`, `home-1440-freshprofile.png`, `trending-1440.png`,
`trending-390.png`, `channel-1440.png`, `channel-390.png`, `search-1440.png`,
`search-390.png`, `watch-1440.png`, `watch-390.png`, `shorts-1440.png`, `shorts-390.png`,
`subscriptions-1440.png`, `subscriptions-390.png`, `history-1440.png`, `history-390.png`,
`rea-home-1440.png`, `rea-watch-1440.png`, `rea-search-1440.png`,
`calmcove-home-1440.png` (pre-existing, captured by the lead before this session).

REA evidence IDs: see `.reference-capture/rea-evidence.md`. Key ones:
`ev_b92d56bb…` (targets), `ev_1c1bc6d6…`/`ev_308d9847…`/`ev_b2b6a950…` (home DOM+AX),
`ev_596ee84f…`/`ev_350bd69f…` (watch), `ev_ecd7cefb…`/`ev_131a785e…` (search),
screenshots `ev_666a8270…`, `ev_ba78024f…`, `ev_28d3ec1c…`.

Capture dates: 2025-12-05 19:24–20:08 America/New_York.

**OBSERVED (negative):** YouTube's `--yt-spec-*` custom properties are **not readable** on
`:root` in this build — every probe of `--yt-spec-base-background` and 36 sibling names
returned an empty string (`measure-*.json` → `colors.light.tokens: {}`, `colors.dark.tokens: {}`).
All colours below are therefore sampled from **rendered elements**, which is stronger evidence
than token names anyway.

---

## 3. Theme colours

Sampled from computed styles. Light = page default. Dark = the app's own dark theme, reached
by setting `html[dark]` and forcing reflow (`gaps.json` → `darkHome`, method string recorded in
`measure-*.json` → `colors.darkToggleMethod`).

### Light theme

| role | value | source |
|---|---|---|
| base background | `rgb(255, 255, 255)` | `html`/`ytd-app` bg — `measure-home-1440.json` |
| text primary | `rgb(15, 15, 15)` | card title, guide title — `probe3-card.json` |
| text secondary | `rgb(96, 96, 96)` | metadata, byline, subscriber count — `probe3-card.json` |
| 5 % overlay (hover / chip / tonal button) | `rgba(0, 0, 0, 0.05)` | unselected chip, guide active entry, save button — `probe3-chip-unselected.json`, `measure-watch-1440.json` |
| 10 % overlay | `rgba(0, 0, 0, 0.1)` | `gaps.json` light sample for the same slots in active states |
| search field fill | `rgb(255, 255, 255)` | `.ytSearchboxComponentInputBox` — `measure-home-1440.json` |
| search button fill | `rgb(248, 248, 248)` | `button.ytSearchboxComponentSearchButton` — same |
| chip selected | bg `rgb(15, 15, 15)`, text `rgb(241, 241, 241)` | `probe3-chip.json` |
| subscribe button | bg `rgb(15, 15, 15)`, text `rgb(241, 241, 241)` | `gaps.json` → `watchDetail.subscribeButton` |
| call-to-action / link blue | `rgb(6, 95, 212)` | "Sign in" button — `measure-home-1440.json`, `measure-subscriptions-1440.json` |
| masthead background | `rgba(0, 0, 0, 0)` (transparent; app bg shows through) | `measure-*.json` → `colors.light.mastheadBg` |
| guide background | `rgba(0, 0, 0, 0)` | same |

### Dark theme

| role | value | source |
|---|---|---|
| base background | `rgb(15, 15, 15)` | `gaps.json` → `darkHome.rootBg`, `appBg` |
| text primary | `rgb(241, 241, 241)` | card title, guide title — `darkHome.samples.cardTitle` |
| text secondary | `rgb(170, 170, 170)` | card metadata span — `darkHome.samples.cardMetaText` |
| 10 % overlay | `rgba(255, 255, 255, 0.1)` | guide active entry, unselected chip — `darkHome.samples` |
| search field fill | `rgb(33, 33, 33)` | `.ytSearchboxComponentInputBox` in dark |
| chip selected | light fill, dark text (`gaps.json` dark sample reads text `rgb(0,0,0)`) — **INFERRED** fill is `rgb(241,241,241)`, the inverse of light | `darkHome.samples.chipSelected` |
| call-to-action blue | **not sampled in dark** — see Reference gaps | — |

**OBSERVED inconsistency:** the dark sample of `button.ytSearchboxComponentSearchButton`
still read `rgb(248, 248, 248)` — the light value. Either the button keeps a light fill in
dark, or the sampled node had not re-resolved. **INFERRED:** the latter is more likely;
do not copy this value.

**OBSERVED:** the duration badge text is white (`rgb(255,255,255)`, `500 12px/18px`) in both
themes; the badge *fill* was not captured because it lives on a nested overlay element.
**INFERRED:** it is a dark translucent scrim (`rgba(0,0,0,~0.6)`–`0.8`) — verify visually
against `channel-1440.png` before copying. **IMPLEMENTATION CHOICE:** CalmCove will use an
opaque token (`--cc-overlay-scrim`) rather than copying an unmeasured value.

---

## 4. Design tokens (copy-paste)

**IMPLEMENTATION CHOICE** for CalmCove, expressed with the **OBSERVED** reference values.
Where the reference value is a raw `rgb()` it is given as hex for convenience.

```css
:root {
  /* ---------------------------------------------------------- geometry */
  --ref-masthead-h: 56px;
  --ref-masthead-pad-x: 16px;          /* container padding 0 16px  (1440) */
  --ref-masthead-pad-x-narrow: 8px;    /* container padding 0 8px   (390)  */
  --ref-guide-w: 240px;
  --ref-guide-entry-w: 204px;
  --ref-guide-entry-inset: 12px;       /* entry x=12 inside a 240 guide */
  --ref-guide-entry-h: 40px;
  --ref-guide-entry-radius: 10px;
  --ref-guide-entry-pad-x: 12px;
  --ref-guide-entry-icon: 24px;
  --ref-guide-entry-icon-gap: 24px;    /* icon margin 0 24px 0 0 */
  --ref-mini-guide-w: 72px;
  --ref-chip-bar-h: 56px;
  --ref-chip-h: 32px;
  --ref-chip-radius: 8px;
  --ref-chip-pad-x: 12px;
  --ref-chip-gap: 12px;                /* 264 -> 316.42 for a 40.42 chip */
  --ref-search-w: 640px;
  --ref-search-h: 40px;
  --ref-search-radius: 40px;           /* fully rounded pill */
  --ref-search-btn-w: 64px;
  --ref-search-pad-left: 16px;
  --ref-voice-btn: 40px;
  --ref-signin-btn-h: 40px;
  --ref-signin-btn-radius: 20px;
  --ref-thumb-radius: 12px;
  --ref-badge-radius: 4px;
  --ref-badge-pad: 1px 4px;
  --ref-badge-h: 20px;
  --ref-control-h: 40px;               /* like/share/save/subscribe pills */
  --ref-control-radius: 20px;
  --ref-avatar: 40px;

  /* grid (home / feed, 3-up) */
  --ref-grid-max-content: 1168px;      /* contents w at 1440 */
  --ref-grid-inset-x: 16px;            /* contents margin 0 16px */
  --ref-grid-inset-top: 24px;          /* contents padding-top */
  --ref-card-gap-x: 16px;              /* 8px each side of the card */
  --ref-card-gap-y-home: 36px;         /* --ytd-rich-grid-row-margin on home */
  --ref-card-gap-y-channel: 32px;      /* row margin on /@channel/videos */
  --ref-card-radius: 12px;

  /* type scale (reference) */
  --ref-font: Roboto;
  --ref-fs-card-title: 16px;
  --ref-fw-card-title: 500;
  --ref-lh-card-title: 22px;
  --ref-clamp-card-title: 2;
  --ref-fs-card-meta: 14px;
  --ref-lh-card-meta: 20px;
  --ref-fs-badge: 12px;
  --ref-fw-badge: 500;
  --ref-lh-badge: 18px;
  --ref-fs-guide: 14px;
  --ref-fw-guide: 500;
  --ref-lh-guide: 20px;
  --ref-fs-chip: 14px;
  --ref-fw-chip: 500;
  --ref-lh-chip: 20px;
  --ref-fs-search-input: 16px;
  --ref-lh-search-input: 22px;
  --ref-fs-watch-title: 20px;
  --ref-fw-watch-title: 700;
  --ref-lh-watch-title: 28px;
  --ref-fs-watch-title-narrow: 18px;
  --ref-lh-watch-title-narrow: 26px;
  --ref-fs-owner-name: 16px;
  --ref-fw-owner-name: 500;
  --ref-fs-search-result-title: 18px;
  --ref-fw-search-result-title: 400;
  --ref-lh-search-result-title: 26px;
  --ref-fs-search-meta: 12px;
  --ref-lh-search-meta: 18px;
  --ref-fs-upnext-title: 14px;
  --ref-lh-upnext-title: 20px;
  --ref-fs-button: 14px;
  --ref-fw-button: 500;
  --ref-fs-promo-title: 24px;          /* 20px at 390 */
  --ref-fw-promo-title: 700;
  --ref-lh-promo-title: 32px;          /* 28px at 390 */
  --ref-lh-button: 40px;

  /* breakpoints actually observed on the reference */
  --ref-bp-guide-persistent: 1313px;   /* INFERRED: persistent at 1366, mini at 1280 */
  --ref-bp-mini-guide-off: 792px;      /* INFERRED: mini visible at 800, absent at 700 */
  --ref-bp-search-inline-off: 650px;   /* OBSERVED bounds: visible at 700, hidden at 600 */
  --ref-bp-grid-1col: 650px;           /* OBSERVED bounds: 2 col at 700, 1 col at 600 */
  --ref-bp-watch-2col: 1100px;         /* OBSERVED: 2-col at 1440; OBSERVED degenerate at 390 */
}

/* light, sampled */
:root {
  --ref-bg: #ffffff;
  --ref-text: #0f0f0f;
  --ref-text-secondary: #606060;
  --ref-overlay-5: rgba(0, 0, 0, 0.05);
  --ref-overlay-10: rgba(0, 0, 0, 0.1);
  --ref-search-fill: #ffffff;
  --ref-search-btn-fill: #f8f8f8;
  --ref-chip-selected-bg: #0f0f0f;
  --ref-chip-selected-text: #f1f1f1;
  --ref-cta: #065fd4;
}

/* dark, sampled */
:root[data-theme="dark"] {
  --ref-bg: #0f0f0f;
  --ref-text: #f1f1f1;
  --ref-text-secondary: #aaaaaa;
  --ref-overlay-5: rgba(255, 255, 255, 0.1);
  --ref-overlay-10: rgba(255, 255, 255, 0.1);
  --ref-search-fill: #212121;
  --ref-chip-selected-bg: #f1f1f1;   /* INFERRED inverse of light */
  --ref-chip-selected-text: #0f0f0f;
}
```

**OBSERVED reference facts behind the multi-column grid tokens:**
at 1440 the home/feed grid publishes
`--ytd-rich-grid-item-min-width: 326.8px`, `--ytd-rich-grid-item-margin: 16px`,
`--ytd-rich-grid-items-per-row: 3`, `--ytd-rich-grid-gutter-margin: 16px`,
`--ytd-rich-grid-row-margin: 36px`, `--ytd-rich-grid-content-max-width: calc(3*(700px + 16px) - 16px)`
(`measure-home-1440.json` → `grid.rich.computed.vars`).
At 390 it publishes `270px / 8px / 1 / 16px / 36px / calc(1*(700px + 8px) - 8px)`
(`measure-home-390.json`).

---

## 5. Masthead

**OBSERVED (1440 × 900)** — `measure-home-1440.json` → `masthead`, `mastheadButtons`;
`querySelectorAll('ytd-masthead button')` from `probe2-home.json`:

| element | box (w×h @ x,y) | style |
|---|---|---|
| `ytd-masthead` | 1440 × **56** @ 0,0 | transparent bg |
| `#container` | 1440 × 56 | `padding: 0px 16px`, `display:flex` |
| `#start` | 169 × 56 @ 16 | — |
| `#center` | 732 × 40 @ 326 | — |
| `#end` | 225 × 40 @ 1199 | — |
| Guide button | **24 × 24** @ x=24 | `aria-label="Guide"`, transparent bg, `border-radius: 0px` |
| Logo link `a#logo` | 129 × 56 @ 56 | padding 0 |
| Logo icon `#logo-icon` | 123 × 11 | — |
| Country code | 0 × 44 (not rendered) | `color: rgb(96,96,96)` |
| Search host `yt-searchbox` | **640 × 40** @ 366 | `padding: 0px 4px` |
| `.ytSearchboxComponentInputBox` | **536 × 40** @ 402 | `border-radius: 40px 0 0 40px`, `background: rgb(255,255,255)`, `padding: 0 4px 0 16px` |
| `input.ytSearchboxComponentInput` | 515 × 24 @ 419 | `16px/22px`, `name="search_query"`, placeholder `Search`, `padding: 1px 0`, `border: 0` |
| `button.ytSearchboxComponentSearchButton` | **64 × 40** @ 938 | `border-radius: 0 40px 40px 0`, `background: rgb(248,248,248)`, `aria-label="Search"`, 24 × 24 icon |
| Voice search | 40 × 40 @ 1018 | `border-radius: 100px`, `aria-label="Search with your voice"` |
| Settings | 24 × 24 @ 1279.38 | `aria-label="Settings"` |
| **Sign in** | 104.63 × 40 @ 1319.38 | `border-radius: 20px`, transparent bg, `color: rgb(6,95,212)`, `500 14px`, `padding: 0 15px` |

**OBSERVED — signed-out masthead has no account controls.** `presence` in every 1440 dump:
no `#notification-button`, no `#avatar-btn`, no `/upload` link. `#end` holds exactly two
children: one `display:none` div and one 152.63 × 40 flex div containing the Settings button
slot (48 px) and the Sign in button. Screenshot: `home-1440.png`, `channel-1440.png`.

**OBSERVED (390 × 844)** — `measure-search-390.json` → `masthead`:

| element | value |
|---|---|
| `#container` padding | `0px 8px` |
| `#start` | 157 × 56 @ 8 |
| Guide button | 24 × 24 @ 16 |
| Logo link | 113 × 56 @ 52 |
| `#center` | **72.38 × 40 @ 165** — the search box collapses to an icon-sized control |
| `yt-searchbox` | 0 × 0 (`display` still flex; width 0) |
| Voice search | 0 × 0 |
| `#end` | 144.63 × 40 @ 237.38 |
| Sign in | 104.63 × 40 @ 277.38 |

**OBSERVED search-box transition:** the inline search field width shrinks with the viewport
before disappearing — 640 (≥1200) → 582 (1100) → 482 (1000) → 382 (900) → 298 (800) → 198 (700)
→ **0 (≤600)**; `voiceButtonVisible` stays true down to 450 and is false at 390
(`measure-responsive-sweep.json`).

**INFERRED:** the 700 → 600 window is where YouTube swaps the inline field for a search
*icon*; consistent with `#center` being 72.38 px wide at 390.

**IMPLEMENTATION CHOICE:** CalmCove keeps the masthead at 56 px, uses the 16 px desktop
padding and the 8 px narrow padding, and reproduces the 640/40/40px-pill search geometry
above the narrow breakpoint. CalmCove's existing `--cc-masthead-h: 56px` already matches.

---

## 6. Guide (sidebar) and responsive collapse

**OBSERVED (1440)** — `measure-home-1440.json` → `guide`:

| element | value |
|---|---|
| `ytd-guide-renderer` | **240 × 1127** @ 0,56 |
| `#guide-content` | 240 wide @ x=0 |
| sections / entries | 4 sections, **16 entries** |
| `ytd-guide-entry-renderer` | **204 × 40** @ x=12, `border-radius: 10px` |
| entry row pitch | 40 px (entry y = 68, 108, 148, 188, 228) |
| entry item | `tp-yt-paper-item`, `padding: 0px 12px` |
| icon `yt-icon.guide-icon` | 24 × 24 @ x=24, `margin: 0px 24px 0px 0px`, `color: rgb(15,15,15)` |
| label `yt-formatted-string.title` | 132 × 20 @ x=72, `500 14px/20px`, `rgb(15,15,15)` |
| **active entry** | `background: rgba(0,0,0,0.05)`, radius 10px; the `yt-interaction .fill` is `rgb(0,0,0)` at `opacity: 0` |
| `ytd-mini-guide-renderer` | 0 × 0, `display: none` |
| `ytd-app` attributes | `guide-persistent-and-visible`, no `guide-docked`, no `mini-guide-visible` |

**OBSERVED (390)** — `measure-search-390.json` → `responsive`, `guide`:
`guideWidth: 0`, `guideVisible: false`; `#guide-content` sits at **x = -240** (parked off-canvas);
`guideEntry` count 0; `miniGuideEntry` count 4 but `miniGuideWidth: 0`; `miniGuideTitleType`
is still readable (`10px/16px`, `line-clamp: 1`) so the mini-guide DOM exists but is not shown.

**OBSERVED collapse schedule** — `measure-responsive-sweep.json` (channel page, 13 widths):

| width | guide | mini-guide | `#page-manager` x / w | search w | grid cols | card w |
|---|---|---|---|---|---|---|
| 1440 | persistent 240 | hidden (0) | 240 / 1200 | 640 | 3 | 347.33 |
| 1366 | persistent 240 | hidden (0) | 240 / 1126 | 640 | 3 | 347.33 |
| 1280 | 240 | **72 visible** | **72** / 1208 | 640 | 3 | 347.33 |
| 1200 | 240 | 72 | 72 / 1128 | 640 | 3 | 347.33 |
| 1100 | 240 | 72 | 72 / 1028 | 582 | **2** | 420 |
| 1000 | 240 | 72 | 72 / 928 | 482 | 2 | 420 |
| 900 | 240 | 72 | 72 / 828 | 382 | 2 | 311 |
| 800 | 240 | 72 | 72 / 728 | 298 | 2 | 311 |
| 700 | 240 (off-canvas) | **hidden (0)** | **0** / 700 | 198 | 2 | 311 |
| 600 | off-canvas | hidden | 0 / 600 | **0** | **1** | 420 |
| 500 | off-canvas | hidden | 0 / 500 | 0 | 1 | 420 |
| 450 | off-canvas | hidden | 0 / 450 | 0 | 1 | 202 |
| 390 | off-canvas | hidden | 0 / 390 | 0 | 1 | 202 |

`guide-persistent-and-visible` is `true` only at 1440 and 1366; from 1280 down it is `false`
and `mini-guide-visible` is `true` until 700. Channel tabs stay **48 px** tall at every width
(`tabShapeH: 48`), and `#banner` height is 0 throughout.

**INFERRED:** the persistent→mini transition lies in (1280, 1366] — conventionally 1313 px;
the mini→hidden transition lies in (700, 800] — conventionally 792 px. The exact values are
**not observed**; they are recorded in tokens as *bounds-derived* and flagged.

**INFERRED:** the `202 px` card at 450 and 390 on the **channel** page (grid container 218 px
at x=86) is the channel shell narrowing its inner column, not a second grid rule — the
**home** feed at 390 keeps a 358 px container and 350 px cards
(`measure-home-390.json` → `grid.rich.contents.w = 358`, `x = 16`).

**IMPLEMENTATION CHOICE:** CalmCove reproduces 240 / 72 guide widths, the 40 px entry pitch,
10 px entry radius, 24 px icon and `rgba(…,0.05)` active fill, and prefers Tailwind media
queries at the observed bounds (1313 px, 792 px) rather than the exact unobserved values.

---

## 7. Category chip row

**OBSERVED (home 1440)** — `measure-home-1440.json` → `chips`; `probe3-chip.json`,
`probe3-chip-unselected.json`:

| element | value |
|---|---|
| `ytd-feed-filter-chip-bar-renderer` | 1200 × **56** @ y=56 |
| `#chips-wrapper` | 1200 × 56 |
| `#scroll-container` | 1152 × 56 |
| chip count | 17–21 across runs (**personalised / varies**) |
| first chip | 40.42 × 32 @ 264,68 |
| chip gap | 12 px (264 → 316.42 for a 40.42-wide chip) |
| **unselected chip** | `background: rgba(0,0,0,0.05)`, `border: none`, `border-radius: 8px`, `padding: 0px 12px`, `500 14px/20px`, `color: rgb(15,15,15)`, height 32 |
| **selected chip** | `div.ytChipShapeChip.ytChipShapeActive`, `background: rgb(15,15,15)`, text `rgb(241,241,241)`, same 32 px / 8 px / `0 12px` / `500 14px/20px` |
| horizontal scroll (1440) | not needed: `scrollWidth 1200 === clientWidth 1200` |

**OBSERVED (390)** — `measure-search-390.json` → `chips`: `#scroll-container` client width
**240.83** vs `scrollWidth 516` → `isScrollable: true`. Chip 1 at x=24, chip 2 at 72.42,
chip 3 at 145.8, chip 4 at 247.84. 6 chips on the search page.

**OBSERVED:** chips exist on home and `/results` but **not** on `/@NASA/videos`
(`chips: 0` in `measure-channel-1440.json`) nor on `/watch`, `/shorts`, `/feed/*`.

**OBSERVED (negative, important):** the reference chip is **not a pill** — it is a
**32 px tall, 8 px radius** rounded rectangle with **no border**, distinguished only by a flat
5 % fill. 21 chips were present but `chipsBar` was `0` on the channel page, so the bar is not a
universal feed fixture.

**IMPLEMENTATION CHOICE:** CalmCove keeps chip height 32 / radius 8 / padding `0 12px` /
`500 14px/20px`, gap 12, bar height 56, selected = inverted fill, and **removes the 1 px
border** currently applied by `.cc-chip` (see §16).

---

## 8. Rich video grid (the card system)

The card is the **`yt-lockup-view-model`** family, not the legacy `ytd-rich-grid-media`
(**OBSERVED:** `richGridMedia: 0` on home, channel and search dumps while
`lockup: 22–30`).

### 8.1 Home feed, 1440 — `measure-home-1440.json` → `grid.rich`

| property | value |
|---|---|
| renderer | 1200 × 4492.63 @ 240,56 |
| `#contents` | **1168** wide @ x=256, `margin: 0 16px`, `padding: 24px 0 0` |
| items / rows | 34 items, 10 rows; per-row `[3,5,3,3,5,3]` (5-up rows are shelves) |
| column x | **264, 653.33, 1042.66** |
| column width | **373.33** each |
| gutters | **16, 16** |
| row pitch | 326–328 px |
| card | 373.33 × 289.98–341.98 @ 264,136; `margin: 0px 8px 36px` |
| thumbnail | 373.33 × 209.98, **radius 12px**, **aspect 1.78 (16:9)** |
| gap thumbnail → title | **12 px** |
| title | `500 16px/22px`, `color: rgb(15,15,15)`, `-webkit-line-clamp: 2` |
| metadata | text spans `400 14px/20px`, `rgb(96,96,96)`; container `margin-top: 2px` |
| duration badge | 31.64–48.44 × **20**, `border-radius: 4px`, `padding: 1px 4px`, `500 12px/18px`, white text |
| channel name / avatar | **absent** on this card variant |

**OBSERVED:** the first home card is an advertisement without a title link (title text `""`,
`durationText "Sponsored"`, 80.03 × 20 badge) — real ad inventory is interleaved with organic
cards and must not be used as the card template. (`measure-home-1440.json`, first pass.)

### 8.2 Channel videos page, 1440 — `measure-channel-1440.json` → `grid.richInBrowse`

| property | value |
|---|---|
| renderer | 1090 wide @ x=295, y=492.47 |
| `#contents` | 1090 @ x=295, `margin: 0`, `padding: 24px 0 0` |
| grid vars | `item-min-width 331.6px`, `item-margin 16px`, `items-per-row 3`, `gutter-margin 0px`, `row-margin 32px` |
| items / rows | 30 items, 10 rows, **3 per row throughout** |
| column x / width | 295, 658.33, 1021.66 / **347.33** each |
| gutters | 16, 16 |
| row pitch | **306** px |
| card | 347.33 × 273.36; `margin: 0px 8px 32px 0px` |
| thumbnail | 347.33 × 195.36, radius 12 px, aspect 1.78 |
| title | 309.36 × 22 (`padding-right: 24px`), `500 16px/22px`, clamp 2 |
| metadata | `400 14px/20px`, `rgb(96,96,96)` — e.g. `396K 2d ago` |
| duration | 48.44 × 20, radius 4, `padding: 1px 4px`, `500 12px/18px`, e.g. `1:02:47` |

**OBSERVED:** the channel grid is *narrower* than the home grid (1090 vs 1168 container →
347.33 vs 373.33 cards) and has a *smaller* row margin (32 vs 36). Same 3 columns, same 16 px
gutter, same 12 px thumbnail radius, same type.

### 8.3 Home feed, 390 — `measure-home-390.json` → `grid.rich`

| property | value |
|---|---|
| renderer | 390 wide @ 0,56 |
| `#contents` | **358** @ x=16, `margin: 0 16px`, `padding: 24px 0 0` |
| grid vars | `270px / 8px / 1 per row / 16px / 36px` |
| items / rows | 29 items, **1 per row**, row pitch 343 |
| card | **350** × ~274.88; `margin: 0px 4px 36px` |
| thumbnail | 350 × 196.88, radius 12, aspect 1.78 |
| title | 306 × 44, `500 16px/22px`, clamp 2 |
| metadata | `400 14px/20px`, `rgb(96,96,96)` |

**OBSERVED:** at 390 the home feed is a single column of full-width 16:9 cards with the
**same** title type as desktop (`500 16px/22px`) — the type scale does not shrink.
Second-row items reach 171 px wide when a 2-up row appears (`firstSix` shows 171 × 332.5),
i.e. occasional 2-up rows exist inside a nominally 1-column grid.

**IMPLEMENTATION CHOICE:** CalmCove uses `repeat(auto-fill, minmax(270px, 1fr))`-style
behaviour driven by the measured `item-min-width` values rather than hard-coded column counts,
so the 3/2/1 progression falls out of the container width. Row gap follows the measured
36 px (home) — not the 40 px currently set in `globals.css` (see §16).

---

## 9. Search results page

**OBSERVED (1440)** — `measure-search-1440.json` → `search`, `chips`, `grid`;
`probe3-search-item.json`:

| property | value |
|---|---|
| result list container | 1152 wide @ x=264, y=112 |
| counts | **19** `ytd-video-renderer`, 3 lockups, 6 chips |
| item | 1152 × 280.55; `margin: 16px 0px 0px` |
| thumbnail | **500 × 280.55**, aspect 1.78, `margin-right: 16px` |
| thumbnail radius | **12 px** (`probe3-search-item.json` showed `a#thumbnail` radius 12px; one later sample read `0px` on the anchor — **OBSERVED inconsistency**, the rounding lives on the image) |
| gap thumbnail → title | **16 px** |
| title | 588 × 52, `400 18px/26px`, `rgb(15,15,15)`, clamp 2 |
| byline (channel) | `400 12px/18px`, `rgb(96,96,96)` |
| metadata line | `400 12px/18px`, `rgb(96,96,96)`, rendered `• 6.5M 1y ago` |
| result spacing | consecutive items at y = 734.5, 1330.3, 1626.84, 1923.39 … |
| chips | 6, first 40.42 × 32 @ 264,67; `#scroll-container` 515.97 × 50, not scrollable |

**OBSERVED (390)** — `measure-search-390.json` → `search`:
result list 342 wide @ x=24; item 342 × 198; thumbnail **240 × 134.66** with `margin-right: 16px`;
**title box is only 38 px wide** (`x=280`, right 318) while the title string is the full
"David Attenborough: Nature's Most Fascinating Creatures | Free Documentary Nature".
Chips scroll (`240.83` client vs `516` scroll).

**INFERRED:** at 390 the reference keeps the horizontal result layout and simply runs out of
room, crushing the text column to 38 px. This is a *defect of the desktop layout at phone
width*, not a design to copy; a real mobile surface would stack the card.

**IMPLEMENTATION CHOICE:** CalmCove searches stack (thumbnail above text) below the
1-column breakpoint, and use the 500 px / 240 px thumbnail sizes only when the text column
can carry ≥ 300 px.

---

## 10. Watch page

**OBSERVED (1440)** — `measure-watch-1440.json` → `watch`; `gaps.json` → `watchDetail`;
`probe3-watch-meta.json`:

| property | value |
|---|---|
| `ytd-watch-flexy` | 1440 wide, attribute **`is-two-columns_`** |
| `#columns` | 1440 wide |
| `#primary` | **1012** @ x=16 |
| `#secondary` | **412** @ x=1028, `padding: 12px 16px 0 0` |
| player `#movie_player` | **996 × 560.25** @ 16,68; radius 0; **aspect 1.78** |
| `<video>` | 996 × 560, aspect 1.78 |
| gap player → metadata | 12 px (player bottom 628.25 → metadata top 640.25) |
| `ytd-watch-metadata` | 996 × 194 @ 16,640.25 |
| title `h1` | 996 × 28, **`700 20px/28px`**, `rgb(15,15,15)`, clamp 2 |
| owner row | 179.22 × 42 @ y=676.25 |
| owner avatar | 40 × 40, `border-radius: 50%`, `margin-right: 12px` |
| owner name | `500 16px/22px`, `rgb(15,15,15)` |
| subscriber count | `400 12px/18px`, `rgb(96,96,96)` — "15.1M subscribers" |
| **Subscribe button** | 94.55 × 40 @ x=195.22, `border-radius: 20px`, `padding: 0 16px`, `500 14px/40px`, **bg `rgb(15,15,15)`**, text `rgb(241,241,241)` |
| action row | 690.23 × 36 @ y=679.25 |
| like (segmented) | 90.67 × 40 @ x=721.33, `border-radius: 20px 0 0 20px`, bg `rgba(0,0,0,0.05)`, label `7.9K` |
| dislike (segmented) | 56 × 40 @ x=812, `border-radius: 0 20px 20px 0` |
| share | 40 × 40 @ x=876, radius 20 |
| save to playlist | 40 × 40 @ x=924, radius 20, bg `rgba(0,0,0,0.05)` |
| more actions | 40 × 40 @ x=972, radius 20 |
| gaps between circular buttons | **8 px** (868→876, 916→924, 964→972) |
| info line `ytd-watch-info-text` | 972 × 20 @ y=742.25, `500 14px/20px` — "399K views 2d ago" |
| description `ytd-text-inline-expander` | 972 × 60 @ 28,762.25, `400 14px/20px`, **transparent bg, radius 0** |
| up-next | **20** `yt-lockup-view-model` in `#secondary` |
| up-next item | 396 × 139.22 @ x=1028 |
| up-next thumbnail | 247.5 × 139.22 (16:9), **radius 8 px** |
| up-next title | 136.5 × 60, `500 14px/20px`, clamp 2 |
| up-next meta | `400 12px/18px`, `rgb(96,96,96)` |
| comments region | `ytd-comments` 996 × 52 @ y=858.25 |

**OBSERVED — comments are unavailable on the sampled video:**
`ytd-comments.textContent === "Comments are turned off. Learn more"`
(`gaps.json` → `watchDetail.commentsAnyText`), `commentThreadCount: 0`, no
`ytd-comment-simplebox-renderer`. So **no comment composer, no comment thread, no comment
avatar and no comment typography were observable.** See Reference gaps.

**OBSERVED (390)** — `measure-watch-390.json` → `watch`:

| property | value |
|---|---|
| reported viewport | **425 × 918** (requested 390 × 844) |
| flexy | 390 wide, no `is-two-columns_` |
| `#primary` | **442.66 @ x = -18.33** (overflows both edges) |
| `#secondary` | **0 × 0** — up-next collapses entirely (`upNextCount: 0`) |
| player | 390 × 240 @ 0,56 → aspect **1.63**; `<video>` 390 × 219 → 1.78 |
| title | 426.66 × 26, **`700 18px/26px`** (down from 20/28) |
| action buttons | like 90.67 × 40 @ x=-18.33, dislike @ 72.34, share @ 136.34, save @ 184.34, more @ 232.34 |
| description | **0 × 0** (not laid out); in one sample it resolved to bg `rgba(0,0,0,0.05)`, radius 12, padding 12 |
| comments region | 426.66 × 52 |

**INFERRED:** the desktop watch layout has no usable phone-width form in this build; the
narrow-width description becoming a filled 12 px-radius panel (when it lays out at all) is
the one signal that a stacked variant exists.

**IMPLEMENTATION CHOICE:** CalmCove watch page: 996 px player, 16:9, radius 0; 1012 px
content column; **412 px** up-next column (not 402 — see §16); `700 20px/28px` title,
clamp 2; 40 px avatar; black-fill subscribe pill; `rgba(…,0.05)` 40 px action pills in one
segmented like/dislike group plus 8 px-separated circular buttons; up-next rows at
247.5 × 139.22 with 8 px radius and `500 14px/20px` titles. Below the 2-column breakpoint
CalmCove stacks the metadata under the player and hides nothing.

---

## 11. Shorts

**OBSERVED:** `/shorts` is reachable signed out — requesting `https://www.youtube.com/shorts`
redirected to `https://www.youtube.com/shorts/ch1vtIrnTtw` (`probe-1440.json`).
`ytd-reel-video-renderer` count 1 (one reel mounted; the rail lazy-mounts).

| viewport | container | reel | video |
|---|---|---|---|
| 1440 | `#shorts-container` 1104 × 844 @ x=240 | 452.25 × 804 @ 565.88,64 | 0 × 0 (**player not loaded**) |
| 390 | 390 × 788 @ x=0 | 338 × 748 @ 26,64 | **338 × 601 → aspect 0.56 (≈ 9:16)** |

**OBSERVED:** overlay text is present (`#title` "Comments 29", `#channel-name`
"Sailor Blox") at 390 with title `700 15px` and channel `500 14px/20px`; the action rail
(`#actions`, per-reel buttons) returned **0 × 0 / zero buttons** on both captures because the
reel player never finished mounting in headless. Screenshots `shorts-1440.png`,
`shorts-390.png`.

**IMPLEMENTATION CHOICE:** CalmCove Shorts uses a 9:16 player box (338 × 601 at 390 →
`aspect-ratio: 9 / 16`), a 338 × 748 reel shell, centred in the content area, with title
`700 15px` and channel `500 14px/20px`. The action rail is specified from the *watch* page
control tokens (§10) because the reference rail could not be measured.

---

## 12. Signed-out gating states

### 12.1 Home feed is EMPTY without local watch activity — OBSERVED

| state | rich items | chips | nudge | evidence |
|---|---|---|---|---|
| **fresh private profile** (port 9444, never browsed) | **0** | **0** | `ytd-feed-nudge-renderer` present | `measure-home-1440-freshprofile.json`, `home-1440-freshprofile.png`, and the pre-existing `home-1440.json` (19:24) |
| same profile **after** watch-page navigation | **34** | **21** | absent | `measure-home-1440.json`, `home-1440.png`, `trending-1440.png` |

Body text of the empty state ends: `… Try searching to get started | Start watching videos to
help us build a feed of videos you'll love.` (`measure-home-1440-freshprofile.json` → `text`).
Masthead, guide (240 expanded, 16 entries), and the empty `ytd-rich-grid-renderer` shell are
all present in both states — only the items and chips differ.

**INFERRED:** the signed-out home feed is populated from *local profile state*, not an account.
REA corroborates non-zero local storage of 3,219,875 bytes for the origin
(`ev_308d9847…`) but REA does not read storage values, so this stays an inference.

### 12.2 `/feed/trending` redirects to `/` — OBSERVED

`https://www.youtube.com/feed/trending` resolved to `https://www.youtube.com/`
(`measure-trending-1440.json` → `url`, `measure-trending-390.json`,
`probe-1440.json` first row). **Trending was not reachable signed out**, so the requested
"rich grid geometry from Trending" was taken from the home feed and `/@NASA/videos` instead.
Screenshots `trending-1440.png` / `trending-390.png` are therefore
*home-feed* screenshots (1,054 KB — the populated grid, not a Trending page).

### 12.3 `/feed/subscriptions` — OBSERVED sign-in gate

| property | 1440 | 390 |
|---|---|---|
| `ytd-background-promo-renderer` | 1070 × 432 @ 305,56 | 214 × 448 @ 88,56 |
| promo style | `padding: 140px 0 0`, `text-align: center`, transparent bg | same |
| title | "Don't miss new videos", `700 24px/32px`, `rgb(15,15,15)` | `700 20px/28px` |
| body | "Sign in to see updates from your favorite YouTube channels", `400 14px/20px` | same |
| button | 104.63 × 40 @ 787.69,432, radius 20, `500 14px`, `color: rgb(6,95,212)`, transparent bg, text "Sign in" | 104.63 × 40 @ 142.69 |

Evidence: `measure-subscriptions-1440.json`, `measure-subscriptions-390.json`,
`subscriptions-1440.png`, `subscriptions-390.png`. Rich items: **0**.

### 12.4 `/feed/history` — OBSERVED sign-in gate (different shape)

No `ytd-background-promo-renderer` (`promoPresent: false`); the page renders history
*controls* that are inert plus an inline message. `#page-manager` text:
`Clear all watch history | Pause watch history | Clear all search history |
Pause search history | Keep track of what you watch | Watch history isn't viewable when
signed out. Learn more | Sign in`
(`gaps.json` → `historyDetail.mainText`; `measure-history-1440.json`).
Screenshots `history-1440.png` (74 KB) and `history-390.png` (31 KB) are near-empty pages.

**IMPLEMENTATION CHOICE:** CalmCove needs three distinct gate states, mirroring the
reference: (a) *empty feed* — illustration + one-line explanation + "try searching" hint;
(b) *subscriptions gate* — centred 140 px-top promo, 24/32 bold title, 14/20 body, blue text
button; (c) *history gate* — the page chrome renders, the list does not, and an inline
"not viewable" notice carries the sign-in link.

---

## 13. Type scale summary

| role | size / weight / line-height | clamp | source |
|---|---|---|---|
| rich-card title | `500 16px/22px` | 2 | `probe3-card.json`, all grids |
| rich-card metadata / channel | `400 14px/20px` | — | `probe3-card.json` |
| duration badge | `500 12px/18px` | — | `measure-channel-1440.json` |
| ad badge ("Sponsored") | `700 14px/20px` | — | `measure-home-390.json` |
| guide entry label | `500 14px/20px` | — | `measure-home-1440.json` |
| chip label | `500 14px/20px` | — | `probe3-chip.json` |
| search input | `400 16px/22px` | — | `measure-home-1440.json` |
| search-result title | `400 18px/26px` | 2 | `measure-search-1440.json` |
| search-result byline + meta | `400 12px/18px` | — | same |
| watch title (desktop) | `700 20px/28px` | 2 | `measure-watch-1440.json` |
| watch title (narrow) | `700 18px/26px` | 2 | `measure-watch-390.json` |
| watch owner name | `500 16px/22px` | — | `gaps.json` |
| watch subscriber count | `400 12px/18px` | 1 | same |
| watch info line | `500 14px/20px` | — | same |
| watch description | `400 14px/20px` | — | same |
| watch action pill label | `500 14px/40px` | — | `gaps.json` |
| subscribe pill label | `500 14px/40px` | — | same |
| up-next title | `500 14px/20px` | 2 | same |
| up-next meta | `400 12px/18px` | — | same |
| promo title (desktop / narrow) | `700 24px/32px` / `700 20px/28px` | — | §12.3 |
| sign-in button | `500 14px` | — | `measure-home-1440.json` |
| shorts title / channel | `700 15px` / `500 14px/20px` | — | `measure-shorts-390.json` |

**OBSERVED:** font family is **Roboto** for every sampled text node
(`fontFamily: "Roboto"` throughout all dumps). Letter-spacing is `normal` everywhere sampled —
the reference does **not** use tracking on labels, chips or buttons.

---

## 14. Page weight (from REA)

| page | DOM nodes | AX nodes | AX text bytes | scripts | REA evidence |
|---|---|---|---|---|---|
| home (empty feed tab) | 4,281 | 443 | 1,666 | 18 | `ev_1c1bc6d6…`, `ev_308d9847…`, `ev_b2b6a950…` |
| watch | 7,849 | 1,319 | 7,749 | 52 | `ev_596ee84f…`, `ev_350bd69f…` |
| search results | 16,099 | 3,158 | 30,915 | 44 | `ev_ecd7cefb…`, `ev_131a785e…` |

**OBSERVED:** all three pages report `RootWebArea` + `banner`/`navigation`/`main` landmarks.
**IMPLEMENTATION CHOICE:** CalmCove keeps landmark regions (`header`/`nav`/`main`) and aims
for a small fraction of these node counts; the reference numbers are recorded as a *ceiling
to avoid*, not a target.

---

## 15. Reference gaps — what could NOT be observed, and why

| # | gap | why |
|---|---|---|
| 1 | **Populated signed-out home feed on a clean profile** | Self-contradictory by construction: the fresh profile renders the empty state. Captured both states instead (§12.1). |
| 2 | **`/feed/trending`** | Redirects to `/` when signed out (§12.2). Grid geometry borrowed from home + channel videos. |
| 3 | **Comments: composer, thread, avatars, comment typography, comment counts** | The sampled video reports *"Comments are turned off."* (`gaps.json`). A different video would be needed. |
| 4 | **Shorts action rail** (like / dislike / comment / share / remix buttons) | `ytd-reel-video-renderer` mounted but `#actions` was 0 × 0 and the button list empty at both widths — the reel player never finished loading headless. |
| 5 | **Shorts overlay metadata at 1440** | Same mount failure; only the 390 capture resolved overlay text. |
| 6 | **Signed-in surfaces**: your account menu, notifications panel, create/upload menu, avatar button, "You" guide section contents, watch-later/playlist UI, history *contents* | Would require signing in, which is prohibited. |
| 7 | **Hover, focus, active, pressed and ripple visuals** | `:hover` cannot be forced from script and REA does not synthesise input. Only *static* computed styles and the `yt-interaction .fill` base colours were sampled. Disabled/loading/error states likewise unobserved. |
| 8 | **Search suggestions / autocomplete dropdown** | The suggestions container existed but was `display: none` in every capture (`probe2-channel.json` → `.ytSearchboxComponentSuggestionsContainer` 0 × 0, `display:none`). Typing into search was not attempted. |
| 9 | **Search filters panel** ("Filters" button target), sort menus, chip overflow ">" affordance | Not opened; opening is a UI interaction outside the read-only plan. |
| 10 | **Anything below the fold that needs scrolling** | REA explicitly does not scroll; the driver screenshots are viewport-only. Comments, full descriptions, footer, and infinite-scroll pagination are unmeasured. |
| 11 | **Theater / fullscreen / miniplayer player modes** | Not entered. `full-bleed-player_` and `theater_` attributes were false in the sampled state (`measure-watch-1440.json`). |
| 12 | **Exact guide-persistence and mini-guide breakpoints** | Only bounded: persistent at 1366 / mini at 1280; mini at 800 / absent at 700. The true values are inside those windows. |
| 13 | **≥ 1440 and 4-column grid behaviour** | Not captured. The reference publishes `items-per-row: 3` and a `calc(3*(700px+16px)-16px)` content cap at 1440, so a 4th column is not implied — but 1600 px+ was not measured. |
| 14 | **Dark theme via the real UI toggle** | Dark values were obtained by setting `html[dark]` from script (method recorded in each dump). The UI path was not used, so any transition/animation is unobserved. Dark CTA blue, dark duration-badge fill and dark subscribe fill were not resolved. |
| 15 | **`m.youtube.com` mobile-web UI** | The 390 captures keep a desktop UA, so no `ytm-*` shell, no pivot/bottom nav, no mobile guide drawer animation. `bottomNavPresent: false` everywhere. |
| 16 | **Watch page at 390 as a coherent layout** | The desktop layout overflows (viewport reported 425 × 918, `#primary` at x=-18.33, up-next collapsed to 0, description 0 × 0). A real mobile watch design could not be measured. |
| 17 | **Any personalised surface**: chip catalogue, ad formats/slots, "For you" shelves, live badges, members-only badges, premiere states | Contents vary per profile and per request; e.g. chip count moved 17 → 19 → 21 across runs. Only *structure and metrics* are trustworthy. |
| 18 | **Colours of scrims/gradients**: duration-badge fill, thumbnail bottom-overlay gradient, player control bar, shadows | The sampled nodes expose only part of the stack; `boxShadow` was `none` on the nodes measured and the gradient lives on `yt-thumbnail-bottom-overlay-view-model`, not sampled. |
| 19 | **`--yt-spec-*` token names/values** | Not published on `:root` in this build (§2). Element-sampled `rgb()` values are used instead. |
| 20 | **Exact fonts beyond Roboto** (loaded subsets, variable axes, fallback chain) | Only `fontFamily` first-family and metrics were read; no font files inspected. |
| 21 | **Keyboard focus rings, ARIA live-region behaviour, reduced-motion** | `outline` sampled as `none` at rest only; REA's AX snapshot gives roles/names but not interaction. |

---

## 16. Differences from CalmCove's current implementation

Read from `calmcove/app/globals.css` (911 lines, already present). CalmCove's own palette is
intentionally calmer and cooler than the reference — that is a **deliberate branding
difference** and is *not* a defect. The items below are **geometry/behaviour** deltas where
the current values disagree with what was measured.

| # | CalmCove now | Reference measured | tag | action (IMPLEMENTATION CHOICE) |
|---|---|---|---|---|
| 1 | `.cc-chip` has `border: 1px solid var(--cc-border)` + `border-radius: 8px` | chip has **no border**; flat `rgba(0,0,0,0.05)` fill; radius **8 px**; height **32 px**; `padding: 0 12px` | OBSERVED | drop the border; set height 32, padding `0 12px`; keep radius 8 |
| 2 | grid row gap `40px` (`gap: 40px var(--cc-card-gap)`) | row gap = bottom margin **36 px** on home, **32 px** on channel pages | OBSERVED | use 36 px (home/feed) and 32 px (channel) |
| 3 | columns: 1 → 2 @ ≥656 px → 3 @ ≥1000 px → **4 @ ≥1600 px** | 3 columns at 1200–1440; **2** columns 700–1100; **1** column ≤600; no 4-column tier observed | OBSERVED (2/1 tiers), gap at ≥1600 | align the 2→1 boundary to ~650 px; drive columns from `item-min-width` 326.8 / 270; do not ship a 4-col tier until measured |
| 4 | watch columns `minmax(0,1fr) 402px` @ ≥1100 px | `#secondary` is **412 px** (with `padding: 12px 16px 0 0`), `#primary` 1012, player 996 | OBSERVED | set the secondary track to 412 px |
| 5 | guide collapses at `@media (max-width: 1099px)` | persistent guide survives to **1366**; mini-guide from **1280** down to **800**; hidden from **700** down | OBSERVED bounds | move the persistent→mini boundary to ~1313 px and add a mini→hidden boundary at ~792 px |
| 6 | chip bar height token `--cc-chip-bar-h: 56px` | chip bar is **56 px** tall at y=56 | OBSERVED | already correct |
| 7 | `--cc-masthead-h: 56px`, `--cc-guide-w: 240px`, `--cc-mini-guide-w: 72px`, `--cc-thumb-radius: 12px`, `--cc-card-gap: 16px`, guide entry `border-radius: 10px` | 56 / 240 / 72 / 12 / 16 / 10 | OBSERVED | already correct — these six tokens match the reference exactly |
| 8 | chips are enabled globally (`.cc-chips` styled at top level) | chips appear on home and `/results` only; **absent** on channel, watch, shorts, feed pages | OBSERVED | render the chip bar only on home + results |
| 9 | search field styling not encoded as tokens | search field **640 × 40**, pill radius **40 px**, fill `#fff` / btn `#f8f8f8`, input `16px/22px`, button 64 × 40 | OBSERVED | add the `--ref-search-*` tokens from §4 |
| 10 | card type scale not tokenised in the block read | card title `500 16px/22px` clamp 2; metadata `400 14px/20px`; gap thumbnail→title **12 px**; badge `500 12px/18px`, radius 4, `padding: 1px 4px` | OBSERVED | adopt §4's type tokens |
| 11 | watch action buttons | all action pills are **40 px tall, radius 20 px**, fill `rgba(0,0,0,0.05)`; like 90.67 (radius `20 0 0 20`) + dislike 56 (radius `0 20 20 0`) form one segment; share/save/more are 40 × 40 circles separated by **8 px** | OBSERVED | encode the segmented group + 8 px separation |
| 12 | subscribe button | bg `rgb(15,15,15)` / text `#f1f1f1`, radius 20, `padding: 0 16px`, height 40 | OBSERVED | CalmCove should use `--cc-accent` instead of black to stay on-brand, keeping the geometry |
| 13 | dark CTA / duration-badge fill / dark subscribe fill unspecified | not observed (§15 #14) | gap | CalmCove picks brand equivalents; do not claim they match |
| 14 | no "empty feed" or "gate" components referenced in the token block | three distinct gate states exist (§12) | OBSERVED | implement the empty-feed nudge, the subscription promo, and the history inline notice |
| 15 | `.cc-chip` hover/selected use `--cc-hover` / `--cc-chip-selected-*` | reference selected chip is the **inverted** fill (light: `#0f0f0f` bg / `#f1f1f1` text) | OBSERVED | CalmCove's `--cc-chip-selected-bg: #0f1416` is the same *strategy* with its own hue — acceptable |

**OBSERVED:** CalmCove currently enforces auth on all app routes
(`app/(app)/layout.tsx` → `requireUser()`), so it cannot reproduce the reference's
signed-out gate states without a public route group. **IMPLEMENTATION CHOICE (for the lead):**
the reference's signed-out behaviour is documented here for fidelity, but CalmCove's product
decision to require sign-in is out of scope for this spec.

---

## 17. Citation index

| claim area | primary evidence |
|---|---|
| Masthead geometry | `measure-home-1440.json`, `measure-home-390.json`, `measure-search-390.json`, `probe2-home.json` |
| Signed-out masthead contents | `measure-home-1440.json` → `mastheadPresence`, `mastheadButtons`, `endChildren` |
| Guide geometry + active fill | `measure-home-1440.json` → `guide`, `gaps.json` |
| Guide/mini-guide/breakpoints | `measure-responsive-sweep.json`, `capture-manifest.json` → `sweep` |
| Chips | `measure-home-1440.json` → `chips`, `probe3-chip.json`, `probe3-chip-unselected.json` |
| Rich grid (home) | `measure-home-1440.json` → `grid.rich`, `measure-home-390.json` |
| Rich grid (channel) | `measure-channel-1440.json`, `measure-channel-390.json` → `grid.richInBrowse` |
| Card typography | `probe3-card.json`, `probe3-search-item.json`, `probe3-watch-meta.json` |
| Search results | `measure-search-1440.json`, `measure-search-390.json`, `probe3-search-item.json` |
| Watch layout + controls | `measure-watch-1440.json`, `measure-watch-390.json`, `gaps.json` → `watchDetail` |
| Shorts | `measure-shorts-1440.json`, `measure-shorts-390.json`, `probe-1440.json` |
| Trending redirect | `measure-trending-1440.json` → `url`, `probe-1440.json` first row |
| Subscriptions gate | `measure-subscriptions-1440.json`, `measure-subscriptions-390.json` |
| History gate | `measure-history-1440.json`, `measure-history-390.json`, `gaps.json` → `historyDetail` |
| Empty vs populated home | `measure-home-1440-freshprofile.json`, `home-1440.json`, `measure-home-1440.json` |
| Dark/light colours | `gaps.json` → `darkHome`, `lightHome`; `measure-*.json` → `colors` |
| DOM files | `dom-home-1440.html`, `dom-home-390.html`, `dom-search-1440.html`, `dom-search-390.html`, `dom-watch-1440.html`, `dom-watch-390.html` |
| Screenshots | `docs/reference/*.png` (originals in `.reference-capture/`) |
| REA | `.reference-capture/rea-evidence.md`; IDs `ev_b92d56bb…`, `ev_1c1bc6d6…`, `ev_308d9847…`, `ev_b2b6a950…`, `ev_596ee84f…`, `ev_350bd69f…`, `ev_ecd7cefb…`, `ev_131a785e…`, `ev_666a8270…`, `ev_ba78024f…`, `ev_28d3ec1c…` (full digests in that file) |

**Reproduce with:**
```bash
cd /Users/yash/projects/YouTube_alternative
node .reference-capture/scripts/capture.mjs            # all pages, both viewports + sweep
node .reference-capture/scripts/capture.mjs --only sweep
node .reference-capture/scripts/gaps.mjs               # dark theme + watch detail + history
node .reference-capture/scripts/probe3.mjs <url> <selector> <out.json> <w> [mobile] [deepSel] [depth]
```
