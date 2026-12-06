// Runs inside the YouTube page (signed out). Returns layout measurements.
const px = (v) => Math.round(v * 100) / 100;
const box = (el) => {
  if (!el) return null;
  const r = el.getBoundingClientRect();
  const cs = getComputedStyle(el);
  return {
    w: px(r.width), h: px(r.height), x: px(r.x), y: px(r.y),
    bg: cs.backgroundColor, color: cs.color, radius: cs.borderRadius,
    font: `${cs.fontWeight} ${cs.fontSize}/${cs.lineHeight} ${cs.fontFamily.split(',')[0]}`,
    padding: cs.padding, gap: cs.gap, display: cs.display,
  };
};
const pick = (...sels) => {
  for (const s of sels) { const el = document.querySelector(s); if (el) return el; }
  return null;
};
const out = { url: location.href, title: document.title };

out.flags = {
  signInButton: !!pick('a[href*="accounts.google.com"]', 'ytd-button-renderer a[href*="ServiceLogin"]'),
  consentDialog: !!pick('ytd-consent-bump-v2-lightbox', 'form[action*="consent"]'),
  chipsBar: !!pick('ytd-feed-filter-chip-bar-renderer', '#chips-wrapper'),
  miniGuide: !!pick('ytd-mini-guide-renderer'),
  richGrid: !!pick('ytd-rich-grid-renderer'),
};

out.layout = {
  masthead: box(pick('ytd-masthead', '#masthead-container')),
  mastheadInner: box(pick('ytd-masthead #container', 'ytd-masthead #background')),
  guide: box(pick('ytd-guide-renderer', '#guide')),
  guideInner: box(pick('#guide-content', '#guide #guide-inner-content')),
  miniGuide: box(pick('ytd-mini-guide-renderer')),
  app: box(pick('ytd-app')),
  pageManager: box(pick('#page-manager')),
  chipsWrapper: box(pick('#chips-wrapper', 'ytd-feed-filter-chip-bar-renderer #chips-wrapper')),
  chipBar: box(pick('ytd-feed-filter-chip-bar-renderer')),
  richGrid: box(pick('ytd-rich-grid-renderer #contents', '#contents.ytd-rich-grid-renderer')),
  firstRow: box(pick('ytd-rich-grid-row')),
  firstItem: box(pick('ytd-rich-item-renderer')),
  thumbnail: box(pick('ytd-rich-item-renderer ytd-thumbnail', 'ytd-thumbnail')),
  thumbnailImg: box(pick('ytd-rich-item-renderer ytd-thumbnail img')),
  avatar: box(pick('ytd-rich-item-renderer #avatar-link yt-img-shadow img')),
  title: box(pick('ytd-rich-item-renderer #video-title', 'a#video-title-link')),
  meta: box(pick('ytd-rich-item-renderer #metadata-line', '#metadata-line')),
  channelName: box(pick('ytd-rich-item-renderer ytd-channel-name #text')),
  searchBox: box(pick('ytd-masthead #search', 'ytd-searchbox')),
  searchInput: box(pick('input#search')),
  logo: box(pick('ytd-masthead #logo #logo-icon', 'a#logo')),
};

// Text styles for video card typography.
const titleEl = pick('ytd-rich-item-renderer #video-title');
if (titleEl) {
  const cs = getComputedStyle(titleEl);
  out.titleType = {
    fontSize: cs.fontSize, fontWeight: cs.fontWeight, lineHeight: cs.lineHeight,
    color: cs.color, maxLines: cs.webkitLineClamp, family: cs.fontFamily,
  };
}
const metaEl = pick('ytd-rich-item-renderer #metadata-line');
if (metaEl) {
  const cs = getComputedStyle(metaEl);
  out.metaType = { fontSize: cs.fontSize, color: cs.color, lineHeight: cs.lineHeight };
}
const chEl = pick('ytd-rich-item-renderer ytd-channel-name #text');
if (chEl) {
  const cs = getComputedStyle(chEl);
  out.channelType = { fontSize: cs.fontSize, color: cs.color };
}
const chip = pick('ytd-feed-filter-chip-bar-renderer yt-chip-cloud-chip-renderer');
if (chip) {
  const cs = getComputedStyle(chip);
  const inner = chip.querySelector('#chip-container, .ytChipShapeButtonReset');
  out.chip = {
    box: box(chip), fontSize: cs.fontSize, bg: cs.backgroundColor, color: cs.color,
    radius: cs.borderRadius, height: inner ? px(inner.getBoundingClientRect().height) : null,
    selected: chip.hasAttribute('selected'),
  };
}

// Column geometry: how many cards per row and their width.
const items = [...document.querySelectorAll('ytd-rich-item-renderer')].slice(0, 12);
out.grid = {
  count: document.querySelectorAll('ytd-rich-item-renderer').length,
  firstSix: items.slice(0, 6).map((el) => {
    const r = el.getBoundingClientRect();
    return { w: px(r.width), h: px(r.height), x: px(r.x), y: px(r.y) };
  }),
  distinctRowYs: [...new Set(items.map((el) => Math.round(el.getBoundingClientRect().y)))],
};

// Sampled page colours.
const cs = getComputedStyle(document.body);
out.colors = {
  bodyBg: cs.backgroundColor,
  bodyColor: cs.color,
  htmlBg: getComputedStyle(document.documentElement).backgroundColor,
  appBg: (() => { const a = pick('ytd-app'); return a ? getComputedStyle(a).backgroundColor : null; })(),
  mastheadBg: (() => { const m = pick('ytd-masthead'); return m ? getComputedStyle(m).backgroundColor : null; })(),
  guideBg: (() => { const g = pick('ytd-guide-renderer'); return g ? getComputedStyle(g).backgroundColor : null; })(),
};

out.text = (document.body.innerText || '').slice(0, 700);
return out;
