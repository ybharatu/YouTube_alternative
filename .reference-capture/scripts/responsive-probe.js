// Lightweight responsive probe: guide/mini-guide/search-box/grid state at one width.
const N = (v) => (typeof v === 'number' && Number.isFinite(v) ? Math.round(v * 100) / 100 : v);
const q = (s) => { try { return document.querySelector(s); } catch { return null; } };
const qa = (s) => { try { return [...document.querySelectorAll(s)]; } catch { return []; } };
const rect = (e) => { if (!e) return null; const r = e.getBoundingClientRect(); return { w: N(r.width), h: N(r.height), x: N(r.x), y: N(r.y) }; };

const g = q('ytd-guide-renderer');
const m = q('ytd-mini-guide-renderer');
const sb = q('yt-searchbox');
const pm = q('#page-manager');
const grid = q('ytd-rich-grid-renderer');
const items = qa('ytd-rich-item-renderer');
const rows = new Map();
for (const it of items) { const k = Math.round(it.getBoundingClientRect().y); rows.set(k, (rows.get(k) || 0) + 1); }
const rowKeys = [...rows.keys()].sort((a, b) => a - b);
const gr = grid ? getComputedStyle(grid) : null;

return {
  innerWidth: window.innerWidth,
  guideVisible: !!g && g.getBoundingClientRect().width > 0,
  guideWidth: g ? N(g.getBoundingClientRect().width) : 0,
  miniGuideVisible: !!m && m.getBoundingClientRect().width > 0,
  miniGuideWidth: m ? N(m.getBoundingClientRect().width) : 0,
  appGuideAttrs: (() => { const a = q('ytd-app'); if (!a) return null; return { persistentVisible: a.hasAttribute('guide-persistent-and-visible'), docked: a.hasAttribute('guide-docked'), miniGuideVisible: a.hasAttribute('mini-guide-visible') }; })(),
  searchboxVisible: !!sb && sb.getBoundingClientRect().width > 0,
  searchboxWidth: sb ? N(sb.getBoundingClientRect().width) : 0,
  searchboxRect: rect(sb),
  voiceButtonVisible: (() => { const v = q('#voice-search-button'); return !!v && v.getBoundingClientRect().width > 0; })(),
  mastheadHeight: (() => { const h = q('ytd-masthead'); return h ? N(h.getBoundingClientRect().height) : 0; })(),
  pageManagerX: pm ? N(pm.getBoundingClientRect().x) : 0,
  pageManagerWidth: pm ? N(pm.getBoundingClientRect().width) : 0,
  gridWidth: grid ? N(grid.getBoundingClientRect().width) : 0,
  gridContentsWidth: (() => { const c = q('ytd-rich-grid-renderer #contents'); return c ? N(c.getBoundingClientRect().width) : 0; })(),
  gridItemMinWidth: gr ? gr.getPropertyValue('--ytd-rich-grid-item-min-width').trim() : null,
  gridItemsPerRowVar: gr ? gr.getPropertyValue('--ytd-rich-grid-items-per-row').trim() : null,
  gridItemMargin: gr ? gr.getPropertyValue('--ytd-rich-grid-item-margin').trim() : null,
  gridRowMargin: gr ? gr.getPropertyValue('--ytd-rich-grid-row-margin').trim() : null,
  gridContentMaxWidth: gr ? gr.getPropertyValue('--ytd-rich-grid-content-max-width').trim() : null,
  cardCount: items.length,
  gridColumns: rowKeys.length ? rows.get(rowKeys[0]) : 0,
  cardWidth: items.length ? N(items[0].getBoundingClientRect().width) : 0,
  cardHeight: items.length ? N(items[0].getBoundingClientRect().height) : 0,
  cardMargin: items.length ? getComputedStyle(items[0]).margin : null,
  thumbnailAspect: (() => { const t = items.length ? items[0].querySelector('yt-thumbnail-view-model, ytd-thumbnail') : null; if (!t) return null; const r = t.getBoundingClientRect(); return N(r.width / r.height); })(),
  titleFontSize: (() => { const t = items.length ? items[0].querySelector('a.ytLockupMetadataViewModelTitle, #video-title') : null; return t ? getComputedStyle(t).fontSize + ' ' + getComputedStyle(t).fontWeight + '/' + getComputedStyle(t).lineHeight : null; })(),
  horizontalOverflow: document.documentElement.scrollWidth > window.innerWidth,
  bodyScrollWidth: document.documentElement.scrollWidth,
  channelHeaderVisible: (() => { const h = q('ytd-c4-tabbed-header-renderer, ytd-page-header-renderer'); return !!h && h.getBoundingClientRect().height > 0; })(),
  bannerHeight: (() => { const b = q('#banner'); return b ? N(b.getBoundingClientRect().height) : 0; })(),
  tabShapeH: (() => { const t = q('yt-tab-shape'); return t ? N(t.getBoundingClientRect().height) : 0; })(),
};
