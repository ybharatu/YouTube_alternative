// Reference measurement script for youtube.com (signed out, private headless Chrome).
// Evaluated as the body of an async IIFE by tools/cdp.mjs / capture.mjs, so `return` works.
// Every value is read from getComputedStyle / getBoundingClientRect — no eyeballing.
// box() convention: { w, h, x, y } from getBoundingClientRect().

const N = (v) => (typeof v === 'number' && Number.isFinite(v) ? Math.round(v * 100) / 100 : v);
const root = document.documentElement;

const pick = (...sels) => {
  for (const s of sels) { try { const e = document.querySelector(s); if (e) return e; } catch { /* */ } }
  return null;
};
const all = (s) => { try { return [...document.querySelectorAll(s)]; } catch { return []; } };

function box(el) {
  if (!el) return null;
  const r = el.getBoundingClientRect();
  const c = getComputedStyle(el);
  return {
    w: N(r.width), h: N(r.height), x: N(r.x), y: N(r.y), right: N(r.right), bottom: N(r.bottom),
    bg: c.backgroundColor, color: c.color, radius: c.borderRadius,
    fontSize: c.fontSize, fontWeight: c.fontWeight, lineHeight: c.lineHeight,
    fontFamily: c.fontFamily.split(',')[0].replace(/"/g, ''), letterSpacing: c.letterSpacing,
    padding: c.padding, margin: c.margin, gap: c.gap, display: c.display,
    position: c.position, overflow: c.overflow, border: c.border, boxShadow: c.boxShadow,
  };
}
const boxOf = (s) => box(pick(s));

function type(el) {
  if (!el) return null;
  const c = getComputedStyle(el);
  return {
    fontSize: c.fontSize, fontWeight: c.fontWeight, lineHeight: c.lineHeight, color: c.color,
    fontFamily: c.fontFamily.split(',')[0].replace(/"/g, ''), letterSpacing: c.letterSpacing,
    textTransform: c.textTransform, webkitLineClamp: c.webkitLineClamp,
    text: (el.textContent || '').trim().replace(/\s+/g, ' ').slice(0, 200),
  };
}
const typeOf = (s) => type(pick(s));

// CSS custom properties YouTube publishes on ytd-rich-grid-renderer.
const GRID_VARS = [
  '--ytd-rich-grid-item-min-width', '--ytd-rich-grid-item-margin', '--ytd-rich-grid-items-per-row',
  '--ytd-rich-grid-content-max-width', '--ytd-rich-grid-gutter-margin', '--ytd-rich-grid-row-margin',
  '--ytd-rich-grid-posts-per-row', '--ytd-rich-grid-item-max-width',
];
// Spec colour tokens YouTube publishes on :root (light and dark variants).
const SPEC_TOKENS = [
  '--yt-spec-base-background', '--yt-spec-raised-background', '--yt-spec-menu-background',
  '--yt-spec-general-background-a', '--yt-spec-general-background-b', '--yt-spec-general-background-c',
  '--yt-spec-text-primary', '--yt-spec-text-secondary', '--yt-spec-text-disabled',
  '--yt-spec-text-primary-inverse', '--yt-spec-icon-active-other', '--yt-spec-icon-inactive',
  '--yt-spec-icon-disabled', '--yt-spec-call-to-action', '--yt-spec-brand-button-background',
  '--yt-spec-brand-link-text', '--yt-spec-badge-chip-background', '--yt-spec-10-percent-layer',
  '--yt-spec-20-percent-layer', '--yt-spec-40-percent-layer', '--yt-spec-50-percent-layer',
  '--yt-spec-60-percent-layer', '--yt-spec-static-brand-red', '--yt-spec-static-white-background',
  '--yt-spec-static-overlay-background-heavy', '--yt-spec-static-overlay-text-primary',
  '--yt-spec-suggested-action', '--yt-spec-button-chip-background-hover', '--yt-spec-touch-response',
  '--yt-spec-outline', '--yt-spec-brand-icon-active', '--yt-spec-error-indicator',
  '--yt-spec-themed-blue', '--yt-spec-additive-background', '--yt-spec-inverted-background',
  '--yt-spec-shadow', '--yt-spec-mono-filled-avatar-background', '--yt-spec-overlay-background',
];

function colorState() {
  const cs = getComputedStyle(root);
  const tokens = {};
  for (const t of SPEC_TOKENS) { const v = cs.getPropertyValue(t); if (v && v.trim()) tokens[t] = v.trim(); }
  const g = (s) => { const e = pick(s); return e ? getComputedStyle(e).backgroundColor : null; };
  return {
    htmlBg: cs.backgroundColor, htmlColor: cs.color,
    bodyBg: getComputedStyle(document.body).backgroundColor,
    bodyColor: getComputedStyle(document.body).color,
    appBg: g('ytd-app'),
    mastheadBg: g('ytd-masthead'),
    guideBg: g('ytd-guide-renderer'),
    guideContentBg: g('#guide-content'),
    chipBarBg: g('ytd-feed-filter-chip-bar-renderer'),
    scrollbarThumb: (() => {
      try { const sb = document.querySelector('#guide-content'); if (sb) return getComputedStyle(sb).scrollbarColor; } catch { /* */ }
      return null;
    })(),
    tokens,
  };
}

const out = {
  capturedAt: new Date().toISOString(),
  url: location.href,
  title: document.title,
  viewport: {
    innerWidth: window.innerWidth, innerHeight: window.innerHeight,
    devicePixelRatio: window.devicePixelRatio,
    scrollWidth: root.scrollWidth, scrollHeight: root.scrollHeight,
    ua: navigator.userAgent, hasTouch: navigator.maxTouchPoints > 0,
  },
  flags: {},
  present: {},
  layout: {},
  typography: {},
  grid: {},
  search: {},
  watch: {},
  channel: {},
  shorts: {},
  feedGate: {},
  guide: {},
  masthead: {},
  chips: {},
  colors: {},
  responsive: {},
  text: '',
};

// ------------------------------------------------------------------ presence
const PRESENCE = {
  masthead: 'ytd-masthead', guide: 'ytd-guide-renderer', miniGuide: 'ytd-mini-guide-renderer',
  guideEntry: 'ytd-guide-entry-renderer', miniGuideEntry: 'ytd-mini-guide-entry-renderer',
  chipsBar: 'ytd-feed-filter-chip-bar-renderer', chip: 'yt-chip-cloud-chip-renderer',
  richGrid: 'ytd-rich-grid-renderer', richItem: 'ytd-rich-item-renderer',
  richGridMedia: 'ytd-rich-grid-media', lockup: 'yt-lockup-view-model',
  videoRenderer: 'ytd-video-renderer', compactVideo: 'ytd-compact-video-renderer',
  reelItem: 'ytd-reel-item-renderer', reelVideo: 'ytd-reel-video-renderer',
  shortsLockup: 'shorts-lockup-view-model', searchbox: 'yt-searchbox',
  searchInput: 'input.ytSearchboxComponentInput', searchButton: 'button.ytSearchboxComponentSearchButton',
  player: '#movie_player', video: 'video', watchMetadata: 'ytd-watch-metadata',
  comments: 'ytd-comments', commentThread: 'ytd-comment-thread-renderer',
  commentComposer: 'ytd-comment-simplebox-renderer', subscribe: 'ytd-subscribe-button-renderer',
  channelHeader: 'ytd-c4-tabbed-header-renderer', tabs: 'yt-tab-shape',
  signInLink: 'a[href*="accounts.google.com"]', consent: 'ytd-consent-bump-v2-lightbox',
  bottomNav: 'ytm-pivot-bar-renderer', promo: 'ytd-background-promo-renderer',
  nudge: 'ytd-feed-nudge-renderer',
};
for (const [k, s] of Object.entries(PRESENCE)) out.present[k] = all(s).length;

out.flags = {
  hasSignInLink: !!pick('a[href*="accounts.google.com"], a[href*="ServiceLogin"]'),
  avatarImageLoadedFromGoogle: !!pick('#avatar-btn img[src*="googleusercontent"]'),
  consentDialog: !!pick('ytd-consent-bump-v2-lightbox'),
  darkAttrInitially: root.hasAttribute('dark'),
  isMobileWebSurface: !!pick('ytm-app, ytm-pivot-bar-renderer'),
  chipCount: all('yt-chip-cloud-chip-renderer').length,
  richItemCount: all('ytd-rich-item-renderer').length,
  videoRendererCount: all('ytd-video-renderer').length,
  compactVideoCount: all('ytd-compact-video-renderer').length,
  commentThreadCount: all('ytd-comment-thread-renderer').length,
};

// -------------------------------------------------------------------- tokens
if (root.hasAttribute('dark')) root.removeAttribute('dark');
void document.body.offsetHeight;
out.colors.light = colorState();
root.setAttribute('dark', '');
void document.body.offsetHeight;
out.colors.dark = colorState();
root.removeAttribute('dark');
void document.body.offsetHeight;
out.colors.darkToggleMethod =
  'document.documentElement.setAttribute("dark","") + forced reflow; values read from getComputedStyle(root)';

// ------------------------------------------------------------------ masthead
const guideBtn = pick('ytd-masthead #guide-button button', 'ytd-masthead #guide-button', 'ytd-masthead button[aria-label="Guide"]');
const guideBtnInner = pick('ytd-masthead #guide-button button', 'ytd-masthead #guide-button');
out.masthead = {
  host: boxOf('ytd-masthead'),
  background: boxOf('ytd-masthead #background'),
  container: boxOf('ytd-masthead #container'),
  start: boxOf('ytd-masthead #start'),
  center: boxOf('ytd-masthead #center'),
  end: boxOf('ytd-masthead #end'),
  guideButton: box(guideBtn),
  guideButtonIcon: box(pick('ytd-masthead #guide-button yt-icon, ytd-masthead #guide-button .yt-icon-shape')),
  logoLink: boxOf('ytd-masthead a#logo, ytd-masthead #logo'),
  logoIcon: boxOf('ytd-masthead #logo-icon, ytd-masthead ytd-logo'),
  countryCode: boxOf('ytd-masthead #country-code'),
  searchboxHost: boxOf('yt-searchbox'),
  searchInputWrapper: boxOf('.ytSearchboxComponentInputWrapper'),
  searchInputContainer: boxOf('.ytSearchboxComponentInputContainer'),
  searchInputBox: boxOf('.ytSearchboxComponentInputBox'),
  searchInputBoxStyle: (() => { const e = pick('.ytSearchboxComponentInputBox'); if (!e) return null; const c = getComputedStyle(e); return { border: c.border, borderTop: c.borderTop, boxShadow: c.boxShadow, bg: c.backgroundColor, radius: c.borderRadius, padding: c.padding }; })(),
  searchInputWrapperStyle: (() => { const e = pick('.ytSearchboxComponentInputWrapper'); if (!e) return null; const c = getComputedStyle(e); return { border: c.border, boxShadow: c.boxShadow, bg: c.backgroundColor, radius: c.borderRadius }; })(),
  searchForm: boxOf('.ytSearchboxComponentSearchForm'),
  searchInput: boxOf('input.ytSearchboxComponentInput'),
  searchButton: boxOf('button.ytSearchboxComponentSearchButton'),
  searchButtonIcon: boxOf('button.ytSearchboxComponentSearchButton .yt-icon-shape'),
  voiceButton: boxOf('#voice-search-button, button[aria-label*="Search with your voice"]'),
  createButton: boxOf('ytd-masthead #buttons a[href*="/upload"], ytd-masthead ytd-button-renderer'),
  notificationButton: boxOf('#notification-button, ytd-notification-topbar-button-renderer'),
  avatarButton: boxOf('#avatar-btn'),
  signInButton: boxOf('ytd-masthead a[href*="ServiceLogin"], ytd-masthead a[href*="accounts.google.com"]'),
  endChildren: all('ytd-masthead #end > *').map((e) => ({ tag: e.tagName.toLowerCase(), box: box(e) })),
  searchButtonAria: pick('button.ytSearchboxComponentSearchButton')?.getAttribute('aria-label') ?? null,
  searchInputAttrs: (() => {
    const i = pick('input.ytSearchboxComponentInput');
    if (!i) return null;
    const c = getComputedStyle(i);
    return { name: i.name, placeholder: i.placeholder, maxLength: i.maxLength, fontSize: c.fontSize, lineHeight: c.lineHeight, padding: c.padding, color: c.color, bg: c.backgroundColor, border: c.border, outline: c.outline, caretColor: c.caretColor };
  })(),
};
out.mastheadPresence = {
  createButton: !!pick('ytd-masthead a[href*="/upload"], ytd-masthead #buttons ytd-button-renderer a[href*="studio"]'),
  notificationButton: !!pick('#notification-button, ytd-notification-topbar-button-renderer'),
  avatarButton: !!pick('#avatar-btn'),
  signInButton: !!pick('ytd-masthead a[href*="ServiceLogin"], ytd-masthead a[href*="accounts.google.com"]'),
  voiceSearch: !!pick('#voice-search-button'),
  guideButton: !!pick('ytd-masthead #guide-button, ytd-masthead button[aria-label="Guide"]'),
  searchButton: !!pick('button.ytSearchboxComponentSearchButton'),
  skipNav: !!pick('ytd-masthead .yt-skip-navigation-button, ytd-masthead button'),
};
out.mastheadButtons = all('ytd-masthead button, ytd-masthead a[role="button"]').slice(0, 20).map((b) => {
  const r = b.getBoundingClientRect();
  return { aria: b.getAttribute('aria-label'), title: b.title, w: N(r.width), h: N(r.height), x: N(r.x), y: N(r.y) };
});

out.typography.masthead = {
  guideButtonIconSize: box(pick('ytd-masthead #guide-button yt-icon')),
  searchButtonFont: typeOf('button.ytSearchboxComponentSearchButton span'),
};

// --------------------------------------------------------------------- guide
const ge = pick('ytd-guide-entry-renderer');
const geItem = pick('ytd-guide-entry-renderer tp-yt-paper-item, ytd-guide-entry-renderer a#endpoint');
const geIcon = pick('ytd-guide-entry-renderer yt-icon.guide-icon, ytd-guide-entry-renderer .guide-icon, ytd-guide-entry-renderer yt-icon');
const geTitle = pick('ytd-guide-entry-renderer yt-formatted-string.title, ytd-guide-entry-renderer #title');
const geActive = pick('ytd-guide-entry-renderer[active]');
const me = pick('ytd-mini-guide-entry-renderer');
out.guide = {
  renderer: boxOf('ytd-guide-renderer'),
  content: boxOf('#guide-content'),
  innerContent: boxOf('#guide-inner-content'),
  sections: all('ytd-guide-section-renderer').length,
  entryCount: all('ytd-guide-entry-renderer').length,
  entry: box(ge),
  entryEndpoint: box(pick('ytd-guide-entry-renderer a#endpoint')),
  entryPaperItem: box(geItem),
  entryIcon: box(geIcon),
  entryTitle: box(geTitle),
  entryTitleType: type(geTitle),
  entryFont: geItem ? getComputedStyle(geItem).fontSize + '/' + getComputedStyle(geItem).lineHeight : null,
  entryPadding: geItem ? getComputedStyle(geItem).padding : null,
  entryRadius: ge ? getComputedStyle(ge).borderRadius : null,
  entryIconMargin: geIcon ? getComputedStyle(geIcon).margin : null,
  entryIconColor: geIcon ? getComputedStyle(geIcon).color : null,
  entryIconSize: geIcon ? box(geIcon) : null,
  entryBg: ge ? getComputedStyle(ge).backgroundColor : null,
  activeEntry: geActive ? { text: (geActive.textContent || '').trim(), box: box(geActive), bg: getComputedStyle(geActive).backgroundColor, fillBg: (() => { const f = geActive.querySelector('yt-interaction .fill'); return f ? getComputedStyle(f).backgroundColor : null; })(), fillOpacity: (() => { const f = geActive.querySelector('yt-interaction .fill'); return f ? getComputedStyle(f).opacity : null; })(), iconColor: (() => { const i = geActive.querySelector('yt-icon'); return i ? getComputedStyle(i).color : null; })() } : null,
  firstEntries: all('ytd-guide-entry-renderer').slice(0, 20).map((e) => ({
    text: (e.textContent || '').trim().replace(/\s+/g, ' ').slice(0, 50),
    active: e.hasAttribute('active'), h: N(e.getBoundingClientRect().height), w: N(e.getBoundingClientRect().width), y: N(e.getBoundingClientRect().y),
  })),
  miniGuide: boxOf('ytd-mini-guide-renderer'),
  miniGuideItems: boxOf('ytd-mini-guide-renderer #items'),
  miniEntry: box(me),
  miniEntryCount: all('ytd-mini-guide-entry-renderer').length,
  miniEntryIcon: box(pick('ytd-mini-guide-entry-renderer yt-icon, ytd-mini-guide-entry-renderer .guide-icon')),
  miniEntryTitle: box(pick('ytd-mini-guide-entry-renderer .title, ytd-mini-guide-entry-renderer yt-formatted-string')),
  miniEntryTitleType: typeOf('ytd-mini-guide-entry-renderer .title, ytd-mini-guide-entry-renderer yt-formatted-string'),
  miniGuideVisible: (() => { const m = pick('ytd-mini-guide-renderer'); return !!m && m.getBoundingClientRect().width > 0; })(),
  guideVisible: (() => { const g = pick('ytd-guide-renderer'); return !!g && g.getBoundingClientRect().width > 0; })(),
  appAttrs: (() => { const a = pick('ytd-app'); if (!a) return null; return { 'guide-persistent-and-visible': a.hasAttribute('guide-persistent-and-visible'), 'guide-docked': a.hasAttribute('guide-docked'), 'mini-guide-visible': a.hasAttribute('mini-guide-visible'), 'guide-refresh': a.hasAttribute('guide-refresh') }; })(),
};

// --------------------------------------------------------------------- chips
const chip = pick('yt-chip-cloud-chip-renderer');
out.chips = {
  bar: boxOf('ytd-feed-filter-chip-bar-renderer'),
  wrapper: boxOf('#chips-wrapper'),
  scroller: boxOf('#scroll-container'),
  chipContent: boxOf('#chips-content, #chips'),
  chipCount: all('yt-chip-cloud-chip-renderer').length,
  chip: box(chip),
  chipInner: box(pick('yt-chip-cloud-chip-renderer #chip-container, yt-chip-cloud-chip-renderer button, yt-chip-cloud-chip-renderer .ytChipShapeButtonReset')),
  chipInnerComputed: (() => { const i = pick('yt-chip-cloud-chip-renderer #chip-container, yt-chip-cloud-chip-renderer button, yt-chip-cloud-chip-renderer .ytChipShapeButtonReset'); if (!i) return null; const c = getComputedStyle(i); return { fontSize: c.fontSize, fontWeight: c.fontWeight, padding: c.padding, radius: c.borderRadius, bg: c.backgroundColor, color: c.color, height: c.height, border: c.border, textTransform: c.textTransform, letterSpacing: c.letterSpacing }; })(),
  items: all('yt-chip-cloud-chip-renderer').slice(0, 16).map((c) => {
    const cs = getComputedStyle(c);
    const inner = c.querySelector('#chip-container, button, .ytChipShapeButtonReset');
    const ics = inner ? getComputedStyle(inner) : null;
    const r = c.getBoundingClientRect();
    return {
      text: (c.textContent || '').trim().slice(0, 40), selected: c.hasAttribute('selected'),
      w: N(r.width), h: N(r.height), x: N(r.x), y: N(r.y),
      chipBg: cs.backgroundColor, chipColor: cs.color, chipRadius: cs.borderRadius, chipBorder: cs.border,
      innerBg: ics ? ics.backgroundColor : null, innerColor: ics ? ics.color : null,
      innerRadius: ics ? ics.borderRadius : null, innerPadding: ics ? ics.padding : null,
      innerFont: ics ? ics.fontWeight + ' ' + ics.fontSize + '/' + ics.lineHeight : null,
      innerBorder: ics ? ics.border : null, innerH: inner ? N(inner.getBoundingClientRect().height) : null,
    };
  }),
  isScrollable: (() => { const s = pick('#scroll-container, #chips-wrapper'); return s ? s.scrollWidth > s.clientWidth : null; })(),
  scrollWidth: (() => { const s = pick('#scroll-container, #chips-wrapper'); return s ? s.scrollWidth : null; })(),
  clientWidth: (() => { const s = pick('#scroll-container, #chips-wrapper'); return s ? s.clientWidth : null; })(),
};

// ----------------------------------------------------------------- rich grid
function gridReport(scope) {
  const g = (scope ? pick(`${scope} ytd-rich-grid-renderer`) : null) || pick('ytd-rich-grid-renderer');
  if (!g) return { present: false };
  const cs = getComputedStyle(g);
  const vars = {};
  for (const v of GRID_VARS) vars[v] = cs.getPropertyValue(v).trim() || null;
  const items = all('ytd-rich-item-renderer');
  const videoItems = items.filter((e) => e.querySelector('yt-thumbnail-view-model, ytd-thumbnail'));
  const first = videoItems.find((e) => e.querySelector('a.ytLockupMetadataViewModelTitle, #video-title, a#video-title-link'))
    || videoItems[0] || items[0];
  const rects = items.map((e) => e.getBoundingClientRect());
  const vRects = videoItems.map((e) => e.getBoundingClientRect());
  const rows = new Map();
  for (const r of rects) { const k = Math.round(r.y); if (!rows.has(k)) rows.set(k, 0); rows.set(k, rows.get(k) + 1); }
  const rowKeys = [...rows.keys()].sort((a, b) => a - b);
  // column x positions from the first row
  // choose the first row whose cards are the full grid width (the 3-up video row)
  const widest = Math.max(...vRects.map((r) => r.width), 0);
  const firstRowY = rowKeys.find((y) => rows.get(y) === 3) ?? rowKeys[0];
  const colXs = rects.filter((r) => Math.round(r.y) === firstRowY && Math.abs(r.width - widest) < 1).map((r) => N(r.x)).sort((a, b) => a - b);
  const colWs = rects.filter((r) => Math.round(r.y) === firstRowY && Math.abs(r.width - widest) < 1).map((r) => N(r.width));
  const gutters = [];
  for (let i = 1; i < colXs.length; i += 1) {
    const prev = rects.filter((r) => N(r.x) === colXs[i - 1] && Math.abs(r.width - widest) < 1)[0];
    gutters.push(N(colXs[i] - (colXs[i - 1] + prev.width)));
  }
  const thumb = first ? first.querySelector('yt-thumbnail-view-model, ytd-thumbnail') : null;
  const thumbInner = first ? first.querySelector('.ytThumbnailViewModelImage, ytd-thumbnail #thumbnail') : null;
  const img = first ? first.querySelector('yt-thumbnail-view-model img, ytd-thumbnail img') : null;
  const title = first ? first.querySelector('a.ytLockupMetadataViewModelTitle, #video-title, a#video-title-link') : null;
  const metaRow = first ? first.querySelector('.ytContentMetadataViewModelMetadataRow, #metadata-line') : null;
  const chanName = first ? first.querySelector('.ytContentMetadataViewModelMetadataText, ytd-channel-name #text, #channel-name #text') : null;
  const dur = first ? first.querySelector('badge-shape .ytBadgeShapeText, ytd-thumbnail-overlay-time-status-renderer #text, #time-status #text') : null;
  const durHost = first ? first.querySelector('badge-shape, ytd-thumbnail-overlay-time-status-renderer') : null;
  const av = first ? first.querySelector('#avatar-link img, ytd-channel-name yt-img-shadow img') : null;
  const tr = thumb ? thumb.getBoundingClientRect() : null;
  return {
    present: true,
    renderer: box(g),
    contents: boxOf('ytd-rich-grid-renderer #contents, #contents.ytd-rich-grid-renderer'),
    computed: {
      display: cs.display, padding: cs.padding, margin: cs.margin,
      gridTemplateColumns: cs.gridTemplateColumns, vars,
    },
    itemCount: items.length,
    videoItemCount: videoItems.length,
    adItemCount: items.length - videoItems.length,
    cardWidthChosen: N(widest),
    rowCount: rowKeys.length,
    rowYs: rowKeys.slice(0, 12),
    itemsPerRow: rowKeys.slice(0, 12).map((k) => rows.get(k)),
    columnXs: colXs, columnWidths: colWs, gutters,
    cardGapX: gutters.length ? gutters[0] : null,
    rowPitchY: rowKeys.length > 1 ? N(rowKeys[1] - rowKeys[0]) : null,
    item: box(first),
    itemMargin: first ? getComputedStyle(first).margin : null,
    itemPadding: first ? getComputedStyle(first).padding : null,
    itemComputedWidth: first ? getComputedStyle(first).width : null,
    thumbnail: box(thumb),
    thumbnailInner: box(thumbInner),
    thumbnailImg: box(img),
    thumbnailRadius: thumb ? getComputedStyle(thumb).borderRadius : null,
    thumbnailAspect: tr ? N(tr.width / tr.height) : null,
    titleBox: box(title),
    titleType: type(title),
    titleRadius: title ? getComputedStyle(title).borderRadius : null,
    gapThumbnailToTitle: (thumb && title) ? N(title.getBoundingClientRect().top - thumb.getBoundingClientRect().bottom) : null,
    metaRowBox: box(metaRow),
    metaRowType: type(metaRow),
    metaRowMargin: metaRow ? getComputedStyle(metaRow).margin : null,
    channelNameBox: box(chanName),
    channelNameType: type(chanName),
    durationBox: box(durHost),
    durationText: type(dur),
    durationRadius: durHost ? getComputedStyle(durHost).borderRadius : null,
    durationPadding: durHost ? getComputedStyle(durHost).padding : null,
    avatarBox: box(av),
    firstSix: items.slice(0, 6).map((e) => { const r = e.getBoundingClientRect(); return { w: N(r.width), h: N(r.height), x: N(r.x), y: N(r.y) }; }),
    sampleTitles: items.slice(0, 8).map((e) => (e.querySelector('a.ytLockupMetadataViewModelTitle, #video-title')?.textContent || '').trim().replace(/\s+/g, ' ').slice(0, 90)),
  };
}
out.grid.rich = gridReport(null);
out.grid.richInSearch = gridReport('ytd-search');
out.grid.richInBrowse = gridReport('ytd-browse');

// ------------------------------------------------------------ search results
if (location.pathname.startsWith('/results')) {
  const item = pick('ytd-video-renderer');
  const thumb = item ? item.querySelector('a#thumbnail, ytd-thumbnail') : null;
  const title = item ? item.querySelector('a#video-title, #video-title') : null;
  const byline = item ? item.querySelector('ytd-channel-name a, #channel-name a, ytd-channel-name #text') : null;
  const meta = item ? item.querySelector('#metadata-line, .inline-metadata-item') : null;
  const desc = item ? item.querySelector('#description-text') : null;
  const av = item ? item.querySelector('ytd-channel-name yt-img-shadow, #channel-name img') : null;
  const sectionList = pick('ytd-section-list-renderer #contents, #contents.ytd-section-list-renderer');
  const tr = thumb ? thumb.getBoundingClientRect() : null;
  out.search = {
    query: new URLSearchParams(location.search).get('search_query'),
    searchInputValue: pick('input.ytSearchboxComponentInput')?.value ?? null,
    resultList: box(sectionList),
    videoResultCount: all('ytd-video-renderer').length,
    shortsLockupCount: all('shorts-lockup-view-model').length,
    lockupCount: all('yt-lockup-view-model').length,
    item: box(item),
    itemMargin: item ? getComputedStyle(item).margin : null,
    itemPadding: item ? getComputedStyle(item).padding : null,
    thumbnail: box(thumb),
    thumbnailRadius: thumb ? getComputedStyle(thumb).borderRadius : null,
    thumbnailAspect: tr ? N(tr.width / tr.height) : null,
    title: box(title),
    titleType: type(title),
    bylineBox: box(byline),
    bylineType: type(byline),
    metaBox: box(meta),
    metaType: type(meta),
    descBox: box(desc),
    descType: type(desc),
    avatarBox: box(av),
    avatarRadius: av ? getComputedStyle(av).borderRadius : null,
    gapThumbnailToTitle: (thumb && title) ? N(title.getBoundingClientRect().left - thumb.getBoundingClientRect().right) : null,
    gapTitleToByline: (title && byline) ? N(byline.getBoundingClientRect().top - title.getBoundingClientRect().bottom) : null,
    firstSix: all('ytd-video-renderer').slice(0, 6).map((e) => { const r = e.getBoundingClientRect(); return { w: N(r.width), h: N(r.height), x: N(r.x), y: N(r.y) }; }),
  };
}

// -------------------------------------------------------------- watch page
if (location.pathname.startsWith('/watch')) {
  const player = pick('#movie_player, .html5-video-player');
  const video = pick('video.html5-main-video, video');
  const flexy = pick('ytd-watch-flexy');
  const primary = pick('#primary-inner, #primary');
  const secondary = pick('#secondary-inner, #secondary');
  const columns = pick('#columns');
  const title = pick('h1.ytd-watch-metadata, #title h1, h1.style-scope.ytd-watch-metadata');
  const owner = pick('ytd-video-owner-renderer');
  const ownerAv = pick('ytd-video-owner-renderer #avatar img, ytd-video-owner-renderer yt-img-shadow img, #avatar img');
  const ownerName = pick('ytd-video-owner-renderer #channel-name a, #owner #channel-name a, ytd-video-owner-renderer a.yt-simple-endpoint');
  const subs = pick('#owner-sub-count, ytd-video-owner-renderer yt-formatted-string#owner-sub-count');
  const subBtn = pick('#subscribe-button button, ytd-subscribe-button-renderer button, button.ytSpecButtonShapeNextHost');
  const actionsBar = pick('#actions-inner, ytd-menu-renderer.ytd-watch-metadata #top-level-buttons-computed, #top-level-buttons-computed');
  const likeBtn = pick('like-button-view-model button, #segmented-like-button button');
  const dislikeBtn = pick('dislike-button-view-model button');
  const shareBtn = pick('button[aria-label*="Share"], #share-button button');
  const saveBtn = pick('button[aria-label*="Save"], #save-button button');
  const desc = pick('#description-inline-expander, ytd-text-inline-expander');
  const descInner = pick('#description-inline-expander #expanded, #description-inline-expander yt-attributed-string, #description');
  const upNext = pick('ytd-compact-video-renderer');
  const upNextThumb = upNext ? upNext.querySelector('ytd-thumbnail, a#thumbnail') : null;
  const upNextTitle = upNext ? upNext.querySelector('#video-title, a#video-title') : null;
  const commentsEl = pick('ytd-comments, #comments');
  const commentComposer = pick('ytd-comment-simplebox-renderer, ytd-commentbox, #simple-box');
  const commentCountEl = pick('ytd-comments-header-renderer #count, #count.ytd-comments-header-renderer');
  const commentThread = pick('ytd-comment-thread-renderer');
  const commentAv = commentThread ? commentThread.querySelector('#author-thumbnail img, yt-img-shadow img') : null;
  const pr = player ? player.getBoundingClientRect() : null;
  const vr = video ? video.getBoundingClientRect() : null;
  out.watch = {
    videoId: new URLSearchParams(location.search).get('v'),
    flexy: box(flexy),
    flexyAttrs: flexy ? { 'is-two-columns_': flexy.hasAttribute('is-two-columns_'), 'is-one-column_': flexy.hasAttribute('is-one-column_'), 'full-bleed-player_': flexy.hasAttribute('full-bleed-player_'), 'theater_': flexy.hasAttribute('theater_'), 'flexy': flexy.getAttribute('flexy') } : null,
    columns: box(columns),
    primary: box(primary),
    secondary: box(secondary),
    player: box(player),
    playerRadius: player ? getComputedStyle(player).borderRadius : null,
    playerBg: player ? getComputedStyle(player).backgroundColor : null,
    playerAspect: pr ? N(pr.width / pr.height) : null,
    video: box(video),
    videoAspect: vr ? N(vr.width / vr.height) : null,
    metadata: boxOf('ytd-watch-metadata'),
    title: box(title), titleType: type(title),
    titleMargin: title ? getComputedStyle(title).margin : null,
    ownerRow: box(owner),
    ownerAvatar: box(ownerAv),
    ownerAvatarRadius: ownerAv ? getComputedStyle(ownerAv).borderRadius : null,
    ownerName: box(ownerName), ownerNameType: type(ownerName),
    subscriberCount: box(subs), subscriberCountType: type(subs),
    subscribeButton: box(subBtn),
    subscribeButtonComputed: subBtn ? (() => { const c = getComputedStyle(subBtn); return { bg: c.backgroundColor, color: c.color, radius: c.borderRadius, fontSize: c.fontSize, fontWeight: c.fontWeight, lineHeight: c.lineHeight, padding: c.padding, height: c.height, textTransform: c.textTransform, text: (subBtn.textContent || '').trim() }; })() : null,
    actionsBar: box(actionsBar),
    likeButton: box(likeBtn),
    likeButtonComputed: likeBtn ? (() => { const c = getComputedStyle(likeBtn); return { bg: c.backgroundColor, color: c.color, radius: c.borderRadius, fontSize: c.fontSize, fontWeight: c.fontWeight, padding: c.padding, height: c.height, text: (likeBtn.textContent || '').trim().slice(0, 20), aria: likeBtn.getAttribute('aria-label') }; })() : null,
    shareButton: box(shareBtn),
    shareButtonComputed: shareBtn ? (() => { const c = getComputedStyle(shareBtn); return { bg: c.backgroundColor, color: c.color, radius: c.borderRadius, fontSize: c.fontSize, padding: c.padding, height: c.height, aria: shareBtn.getAttribute('aria-label') }; })() : null,
    saveButton: box(saveBtn),
    actionButtons: all('#actions-inner button, #top-level-buttons-computed button, #actions button').slice(0, 10).map((b) => {
      const r = b.getBoundingClientRect(); const c = getComputedStyle(b);
      return { aria: b.getAttribute('aria-label'), text: (b.textContent || '').trim().slice(0, 24), w: N(r.width), h: N(r.height), x: N(r.x), radius: c.borderRadius, bg: c.backgroundColor, color: c.color };
    }),
    description: box(desc),
    descriptionBg: desc ? getComputedStyle(desc).backgroundColor : null,
    descriptionRadius: desc ? getComputedStyle(desc).borderRadius : null,
    descriptionPadding: desc ? getComputedStyle(desc).padding : null,
    descriptionType: type(descInner),
    upNextItem: box(upNext), upNextThumb: box(upNextThumb),
    upNextThumbAspect: upNextThumb ? N(upNextThumb.getBoundingClientRect().width / upNextThumb.getBoundingClientRect().height) : null,
    upNextTitle: box(upNextTitle), upNextTitleType: type(upNextTitle),
    upNextCount: all('ytd-compact-video-renderer').length,
    upNextLockupCount: all('#secondary yt-lockup-view-model').length,
    comments: box(commentsEl),
    commentsCountText: commentCountEl ? (commentCountEl.textContent || '').trim() : null,
    commentComposer: box(commentComposer),
    commentComposerComputed: commentComposer ? (() => { const c = getComputedStyle(commentComposer); return { bg: c.backgroundColor, radius: c.borderRadius, padding: c.padding, border: c.border, height: c.height }; })() : null,
    commentThread: box(commentThread),
    commentAvatar: box(commentAv),
    commentThreadCount: all('ytd-comment-thread-renderer').length,
  };
  out.typography.watch = {
    commentComposerPlaceholder: typeOf('ytd-comment-simplebox-renderer #placeholder, #simple-box #placeholder'),
    commentsHeader: typeOf('ytd-comments-header-renderer #count, #count.ytd-comments-header-renderer'),
  };
}

// ------------------------------------------------------------- channel page
if (pick('ytd-c4-tabbed-header-renderer, ytd-page-header-renderer')) {
  const hdr = pick('ytd-c4-tabbed-header-renderer, ytd-page-header-renderer');
  const av = pick('ytd-c4-tabbed-header-renderer #avatar img, ytd-c4-tabbed-header-renderer img#img, #channel-header #avatar img, ytd-page-header-renderer #avatar img');
  const name = pick('ytd-c4-tabbed-header-renderer #channel-name #text, ytd-c4-tabbed-header-renderer yt-formatted-string#text, #channel-name #text');
  const subsEl = pick('#subscriber-count, ytd-c4-tabbed-header-renderer #subscriber-count');
  const tab = pick('yt-tab-shape');
  const subBtn = pick('ytd-subscribe-button-renderer button, #subscribe-button button, ytd-c4-tabbed-header-renderer button');
  out.channel = {
    header: box(hdr),
    banner: boxOf('#banner, #banner-uploader-container'),
    avatar: box(av), avatarRadius: av ? getComputedStyle(av).borderRadius : null,
    name: box(name), nameType: type(name),
    subscriberCount: box(subsEl), subscriberCountType: type(subsEl),
    tabShape: box(tab),
    tabComputed: tab ? (() => { const c = getComputedStyle(tab); return { fontSize: c.fontSize, fontWeight: c.fontWeight, color: c.color, padding: c.padding, height: c.height, textTransform: c.textTransform, letterSpacing: c.letterSpacing, radius: c.borderRadius }; })() : null,
    tabs: all('yt-tab-shape').slice(0, 10).map((t) => {
      const c = getComputedStyle(t); const r = t.getBoundingClientRect();
      return { text: (t.textContent || '').trim(), selected: t.hasAttribute('selected') || t.getAttribute('aria-selected') === 'true', color: c.color, fontSize: c.fontSize, fontWeight: c.fontWeight, h: N(r.height), w: N(r.width), padding: c.padding, textTransform: c.textTransform, letterSpacing: c.letterSpacing };
    }),
    subscribeButton: box(subBtn),
    subscribeButtonComputed: subBtn ? (() => { const c = getComputedStyle(subBtn); return { bg: c.backgroundColor, color: c.color, radius: c.borderRadius, fontSize: c.fontSize, fontWeight: c.fontWeight, padding: c.padding, height: c.height, text: (subBtn.textContent || '').trim() }; })() : null,
  };
}

// -------------------------------------------------------------- shorts page
if (location.pathname.startsWith('/shorts')) {
  const reel = pick('ytd-reel-video-renderer');
  const v = pick('video');
  const vr = v ? v.getBoundingClientRect() : null;
  out.shorts = {
    path: location.pathname,
    container: boxOf('#shorts-container, ytd-shorts #container'),
    reelCount: all('ytd-reel-video-renderer').length,
    reel: box(reel),
    activeReel: box(pick('ytd-reel-video-renderer[is-active]')),
    video: box(v), videoAspect: vr ? N(vr.width / vr.height) : null,
    actions: boxOf('#actions, ytd-reel-player-overlay-renderer #actions'),
    actionButtons: all('#actions button, ytd-reel-player-overlay-renderer button').slice(0, 10).map((b) => {
      const r = b.getBoundingClientRect(); const c = getComputedStyle(b);
      return { aria: b.getAttribute('aria-label'), w: N(r.width), h: N(r.height), x: N(r.x), y: N(r.y), radius: c.borderRadius, bg: c.backgroundColor, color: c.color };
    }),
    metaTitle: typeOf('#title, ytd-reel-player-header-renderer #title'),
    channelName: typeOf('#channel-name, ytd-reel-player-header-renderer #channel-name'),
    likeCount: typeOf('#like-button, like-button-view-model'),
  };
}

// ------------------------------------------------------------ feed gating
if (location.pathname.startsWith('/feed/')) {
  const promo = pick('ytd-background-promo-renderer, ytd-feed-nudge-renderer');
  const btn = pick('ytd-background-promo-renderer ytd-button-renderer button, ytd-background-promo-renderer a, ytd-feed-nudge-renderer button');
  out.feedGate = {
    path: location.pathname,
    promoPresent: !!promo, promo: box(promo),
    promoTitle: typeOf('ytd-background-promo-renderer #title, #promo-title, .promo-title'),
    promoBody: typeOf('ytd-background-promo-renderer #description, #promo-description, .promo-body-text'),
    promoComputed: promo ? (() => { const c = getComputedStyle(promo); return { bg: c.backgroundColor, color: c.color, padding: c.padding, textAlign: c.textAlign }; })() : null,
    button: box(btn),
    buttonComputed: btn ? (() => { const c = getComputedStyle(btn); return { bg: c.backgroundColor, color: c.color, radius: c.borderRadius, fontSize: c.fontSize, fontWeight: c.fontWeight, padding: c.padding, height: c.height, textTransform: c.textTransform, text: (btn.textContent || '').trim() }; })() : null,
    bodyText: (document.body.innerText || '').replace(/\s*\n\s*/g, ' | ').slice(0, 600),
  };
}

// ------------------------------------------------------------- responsive
const pm = pick('#page-manager');
const ms = pick('ytd-masthead');
const sb = pick('yt-searchbox');
out.responsive = {
  innerWidth: window.innerWidth,
  innerHeight: window.innerHeight,
  mastheadVisible: !!ms && ms.getBoundingClientRect().height > 0,
  mastheadHeight: ms ? N(ms.getBoundingClientRect().height) : 0,
  guideWidth: (() => { const g = pick('ytd-guide-renderer'); return g ? N(g.getBoundingClientRect().width) : 0; })(),
  guideVisible: (() => { const g = pick('ytd-guide-renderer'); return !!g && g.getBoundingClientRect().width > 0; })(),
  miniGuideWidth: (() => { const m = pick('ytd-mini-guide-renderer'); return m ? N(m.getBoundingClientRect().width) : 0; })(),
  searchboxWidth: sb ? N(sb.getBoundingClientRect().width) : 0,
  searchboxVisible: !!sb && sb.getBoundingClientRect().width > 0 && getComputedStyle(sb).display !== 'none',
  pageManagerWidth: pm ? N(pm.getBoundingClientRect().width) : 0,
  pageManagerX: pm ? N(pm.getBoundingClientRect().x) : 0,
  bottomNavPresent: !!pick('ytm-pivot-bar-renderer'),
  horizontalOverflow: root.scrollWidth > window.innerWidth,
};

out.text = (document.body.innerText || '').replace(/\s*\n\s*/g, ' | ').slice(0, 3000);

return out;
