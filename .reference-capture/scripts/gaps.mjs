#!/usr/bin/env node
// Focused gap-filler: (a) dark-theme element colours, (b) watch-page control detail,
// (c) history page main content. Writes .reference-capture/gaps.json
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const CAP = path.resolve(HERE, '..');
const PORT = Number(process.env.CDP_PORT || 9333);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

class CDP {
  constructor(ws) { this.ws = ws; this.id = 0; this.pending = new Map(); }
  static async connect(wsUrl) {
    const ws = new WebSocket(wsUrl);
    await new Promise((res, rej) => { ws.onopen = res; ws.onerror = () => rej(new Error('ws')); });
    const c = new CDP(ws);
    ws.onmessage = (m) => {
      const msg = JSON.parse(m.data);
      if (msg.id && c.pending.has(msg.id)) {
        const { res, rej } = c.pending.get(msg.id); c.pending.delete(msg.id);
        if (msg.error) rej(new Error(`${msg.error.message} (${msg.error.code})`)); else res(msg.result);
      }
    };
    return c;
  }
  send(method, params = {}) {
    const id = ++this.id;
    this.ws.send(JSON.stringify({ id, method, params }));
    return new Promise((res, rej) => {
      this.pending.set(id, { res, rej });
      setTimeout(() => { if (this.pending.has(id)) { this.pending.delete(id); rej(new Error(`timeout ${method}`)); } }, 120000);
    });
  }
  close() { try { this.ws.close(); } catch { /* */ } }
}

const HELPERS = `
const N=(v)=>typeof v==='number'?Math.round(v*100)/100:v;
const q=(s,r)=>{try{return (r||document).querySelector(s)}catch{return null}};
const qa=(s,r)=>{try{return [...(r||document).querySelectorAll(s)]}catch{return []}};
const st=(s,r)=>{const e=q(s,r);if(!e)return null;const c=getComputedStyle(e);const b=e.getBoundingClientRect();
  return {tag:e.tagName.toLowerCase(),cls:(typeof e.className==='string'?e.className:'').slice(0,70),box:[N(b.width),N(b.height),N(b.x),N(b.y)],
  color:c.color,bg:c.backgroundColor,radius:c.borderRadius,font:c.fontWeight+' '+c.fontSize+'/'+c.lineHeight,
  pad:c.padding,margin:c.margin,border:c.border,opacity:c.opacity,fill:c.fill,text:(e.textContent||'').trim().replace(/\\s+/g,' ').slice(0,70)};};
const chain=(s)=>{const out=[];let e=q(s);let d=0;while(e&&d<6){const c=getComputedStyle(e);out.push({tag:e.tagName.toLowerCase(),cls:(typeof e.className==='string'?e.className:'').slice(0,60),bg:c.backgroundColor,color:c.color,radius:c.borderRadius,opacity:c.opacity,fill:c.fill});e=e.parentElement;d++;}return out;};
`;

const DARK_SCRIPT = `(() => {${HELPERS}
  const res={theme:'dark',samples:{}};
  document.documentElement.setAttribute('dark','');
  void document.body.offsetHeight;
  res.rootBg=getComputedStyle(document.documentElement).backgroundColor;
  res.appBg=(()=>{const a=q('ytd-app');return a?getComputedStyle(a).backgroundColor:null})();
  const sel={
    cardTitle:'a.ytLockupMetadataViewModelTitle, #video-title',
    cardMetaText:'.ytContentMetadataViewModelMetadataText, #metadata-line span',
    guideEntryTitle:'ytd-guide-entry-renderer yt-formatted-string.title',
    guideActiveEntry:'ytd-guide-entry-renderer[active]',
    guideActiveFill:'ytd-guide-entry-renderer[active] yt-interaction .fill',
    chipSelected:'yt-chip-cloud-chip-renderer[selected] .ytChipShapeChip, yt-chip-cloud-chip-renderer[selected]',
    chipUnselected:'yt-chip-cloud-chip-renderer:not([selected]) .ytChipShapeChip',
    searchInputBox:'.ytSearchboxComponentInputBox',
    searchButton:'button.ytSearchboxComponentSearchButton',
    masthead:'ytd-masthead',
    guide:'ytd-guide-renderer',
    guideContent:'#guide-content',
    durationBadge:'badge-shape',
    scrollbarThumb:'#guide-content',
  };
  for (const [k,s] of Object.entries(sel)) res.samples[k]=st(s);
  res.bodyBg=getComputedStyle(document.body).backgroundColor;
  res.bodyColor=getComputedStyle(document.body).color;
  document.documentElement.removeAttribute('dark');
  void document.body.offsetHeight;
  return res;
})()`;

const WATCH_SCRIPT = `(() => {${HELPERS}
  const res={};
  res.subscribe=st('#subscribe-button');
  res.subscribeChain=chain('#subscribe-button button');
  res.subscribeButton=st('#subscribe-button button');
  res.ownerRow=st('ytd-video-owner-renderer');
  res.ownerAvatar=st('ytd-video-owner-renderer #avatar img');
  res.ownerAvatarShadow=st('ytd-video-owner-renderer #avatar');
  res.ownerName=st('ytd-video-owner-renderer #channel-name a');
  res.likeButton=st('#segmented-like-button button, like-button-view-model button');
  res.dislikeButton=st('#segmented-dislike-button button, dislike-button-view-model button');
  res.shareButton=st('button[aria-label="Share"]');
  res.saveButton=st('button[aria-label="Save to playlist"]');
  res.moreButton=st('button[aria-label="More actions"]');
  res.actionRow=st('#top-level-buttons-computed, #actions-inner');
  res.descExpander=st('#description-inline-expander');
  res.descInner=st('#description-inline-expander #expanded, ytd-text-inline-expander');
  res.descInfoRow=st('#description-inline-expander #info, #info-container');
  res.viewCount=st('#info span, #view-count, .ytd-video-view-count-renderer');
  res.comments=st('ytd-comments');
  res.commentsHeader=st('ytd-comments-header-renderer');
  res.commentsBody=st('#comments #contents, ytd-comments #contents');
  res.commentsAnyText=(()=>{const c=q('ytd-comments');return c?(c.textContent||'').trim().replace(/\\s+/g,' ').slice(0,300):null})();
  res.chatOrUpNext=st('#secondary');
  res.upNextLockup=st('#secondary yt-lockup-view-model');
  res.upNextTitle=st('#secondary a.ytLockupMetadataViewModelTitle, #secondary #video-title');
  res.upNextMeta=st('#secondary .ytContentMetadataViewModelMetadataText');
  res.upNextThumb=st('#secondary yt-thumbnail-view-model, #secondary ytd-thumbnail');
  res.upNextCount=qa('#secondary yt-lockup-view-model').length;
  res.secondaryHtmlHead=(()=>{const s=q('#secondary-inner');return s?s.innerHTML.slice(0,400):null})();
  return res;
})()`;

const HISTORY_SCRIPT = `(() => {${HELPERS}
  const res={};
  res.mainText=(()=>{const m=q('#page-manager')||document.body;return (m.innerText||'').replace(/\\s*\\n\\s*/g,' | ').slice(0,700)})();
  res.promo=st('ytd-background-promo-renderer, ytd-feed-nudge-renderer');
  res.promoTitleText=(()=>{const p=q('ytd-background-promo-renderer,#empty-state-message,.ytd-background-promo-renderer');return p?(p.textContent||'').trim().replace(/\\s+/g,' ').slice(0,300):null})();
  res.emptyMessage=st('#empty-state-message, .empty-state-message, ytd-background-promo-renderer #message');
  res.promoHtml=(()=>{const p=q('ytd-background-promo-renderer');return p?p.innerHTML.slice(0,600):null})();
  res.titles=qa('h1,h2,yt-formatted-string#title').map(e=>(e.textContent||'').trim()).filter(Boolean).slice(0,8);
  return res;
})()`;

const t = await (await fetch(`http://127.0.0.1:${PORT}/json/new?${encodeURIComponent('about:blank')}`, { method: 'PUT' })).json();
const cdp = await CDP.connect(t.webSocketDebuggerUrl);
await cdp.send('Page.enable');
await cdp.send('Runtime.enable');
await cdp.send('Emulation.setDeviceMetricsOverride', { width: 1440, height: 900, deviceScaleFactor: 1, mobile: false });

const out = {};
async function go(url, waitSel, script, key, settle = 5500) {
  await cdp.send('Page.navigate', { url });
  const deadline = Date.now() + 35000;
  for (;;) {
    let v = { r: '', f: false };
    try { v = JSON.parse((await cdp.send('Runtime.evaluate', { expression: `JSON.stringify({r:document.readyState,f:${waitSel ? `!!document.querySelector(${JSON.stringify(waitSel)})` : 'true'}})`, returnByValue: true })).result.value); } catch { /* */ }
    if ((v.r === 'complete' && v.f) || Date.now() > deadline) break;
    await sleep(300);
  }
  await sleep(settle);
  const r = await cdp.send('Runtime.evaluate', { expression: script, returnByValue: true });
  if (r.exceptionDetails) { out[key] = { error: r.exceptionDetails.exception?.description || 'error' }; console.log(key, 'ERROR'); }
  else { out[key] = r.result.value; console.log(key, 'ok'); }
}

await go('https://www.youtube.com/', 'a.ytLockupMetadataViewModelTitle', DARK_SCRIPT, 'darkHome');
await go('https://www.youtube.com/watch?v=Lbnb_HZP9io', 'ytd-watch-metadata', WATCH_SCRIPT, 'watchDetail');
await go('https://www.youtube.com/feed/history', 'ytd-masthead', HISTORY_SCRIPT, 'historyDetail');
// light-theme home samples for comparison of the same selectors
await go('https://www.youtube.com/', 'a.ytLockupMetadataViewModelTitle', DARK_SCRIPT.replace("setAttribute('dark','')", "removeAttribute('dark')"), 'lightHome');

fs.writeFileSync(path.join(CAP, 'gaps.json'), JSON.stringify(out, null, 2));
console.log(JSON.stringify({ ok: true, out: '.reference-capture/gaps.json', keys: Object.keys(out) }));
cdp.close();
await fetch(`http://127.0.0.1:${PORT}/json/close/${t.id}`);
