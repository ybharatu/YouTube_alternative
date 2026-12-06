#!/usr/bin/env node
// Navigate one URL and dump a structural outline of key subtrees, plus watch ids.
// usage: node probe2.mjs <url> <out.json> [width] [mobile]
import fs from 'node:fs';

const PORT = Number(process.env.CDP_PORT || 9333);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

class CDP {
  constructor(ws) { this.ws = ws; this.id = 0; this.pending = new Map(); }
  static async connect(wsUrl) {
    const ws = new WebSocket(wsUrl);
    await new Promise((res, rej) => { ws.onopen = res; ws.onerror = () => rej(new Error('ws error')); });
    const c = new CDP(ws);
    ws.onmessage = (m) => {
      const msg = JSON.parse(m.data);
      if (msg.id && c.pending.has(msg.id)) {
        const { res, rej } = c.pending.get(msg.id);
        c.pending.delete(msg.id);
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
      setTimeout(() => { if (this.pending.has(id)) { this.pending.delete(id); rej(new Error(`timeout ${method}`)); } }, 90000);
    });
  }
  close() { try { this.ws.close(); } catch { /* ignore */ } }
}

const url = process.argv[2];
const outPath = process.argv[3] || '/tmp/probe2.json';
const width = Number(process.argv[4] || 1440);
const mobile = process.argv[5] === 'mobile';

const SCRIPT = `(() => {
  const R = (v) => Math.round(v * 100) / 100;
  function outline(el, depth, maxDepth) {
    if (!el || depth > maxDepth) return null;
    const r = el.getBoundingClientRect();
    const cs = getComputedStyle(el);
    const o = {
      tag: el.tagName.toLowerCase(),
      id: el.id || undefined,
      cls: (typeof el.className === 'string' ? el.className : '').slice(0, 90) || undefined,
      box: [R(r.width), R(r.height), R(r.x), R(r.y)],
      display: cs.display,
      pad: cs.padding !== '0px' ? cs.padding : undefined,
      margin: cs.margin !== '0px' ? cs.margin : undefined,
      gap: cs.gap && cs.gap !== 'normal' ? cs.gap : undefined,
      bg: cs.backgroundColor !== 'rgba(0, 0, 0, 0)' ? cs.backgroundColor : undefined,
      color: cs.color,
      radius: cs.borderRadius !== '0px' ? cs.borderRadius : undefined,
      font: cs.fontSize !== '10px' ? (cs.fontWeight + ' ' + cs.fontSize + '/' + cs.lineHeight) : undefined,
      border: cs.border && !cs.border.startsWith('0px') ? cs.border : undefined,
    };
    if (depth < maxDepth) {
      const kids = [...el.children].slice(0, 14).map((k) => outline(k, depth + 1, maxDepth)).filter(Boolean);
      if (kids.length) o.kids = kids;
      const shadow = el.shadowRoot;
      if (shadow) {
        const sk = [...shadow.children].slice(0, 10).map((k) => outline(k, depth + 1, maxDepth)).filter(Boolean);
        if (sk.length) o.shadowKids = sk;
      }
    }
    return o;
  }
  const q = (s) => { try { return document.querySelector(s); } catch { return null; } };
  const qa = (s) => { try { return [...document.querySelectorAll(s)]; } catch { return []; } };

  const res = { href: location.href, title: document.title };
  res.watchIds = [...new Set(qa('a[href*="/watch?v="]').map((a) => {
    try { return new URL(a.href).searchParams.get('v'); } catch { return null; }
  }).filter(Boolean))].slice(0, 12);
  res.shortIds = [...new Set(qa('a[href*="/shorts/"]').map((a) => {
    const m = a.getAttribute('href').match(/\\/shorts\\/([\\w-]+)/); return m ? m[1] : null;
  }).filter(Boolean))].slice(0, 12);

  res.outline = {
    searchbox: outline(q('yt-searchbox'), 0, 5),
    masthead: outline(q('ytd-masthead'), 0, 3),
    richItem: outline(q('ytd-rich-item-renderer'), 0, 6),
    richGrid: outline(q('ytd-rich-grid-renderer'), 0, 2),
    videoRenderer: outline(q('ytd-video-renderer'), 0, 4),
    lockup: outline(q('yt-lockup-view-model'), 0, 5),
    chips: outline(q('yt-chip-cloud-chip-renderer'), 0, 4),
    chipBar: outline(q('ytd-feed-filter-chip-bar-renderer'), 0, 3),
    guideEntry: outline(q('ytd-guide-entry-renderer'), 0, 4),
    miniGuide: outline(q('ytd-mini-guide-renderer'), 0, 3),
    promo: outline(q('ytd-background-promo-renderer, ytd-feed-nudge-renderer'), 0, 5),
    reel: outline(q('ytd-reel-video-renderer'), 0, 3),
  };
  res.searchInputs = qa('input').map((i) => ({ id: i.id, name: i.name, type: i.type, cls: (typeof i.className === 'string' ? i.className : '').slice(0, 70), ph: i.placeholder, box: [R(i.getBoundingClientRect().width), R(i.getBoundingClientRect().height)] })).slice(0, 14);
  res.buttons = qa('ytd-masthead button, ytd-masthead a[role="button"], ytd-masthead [role="button"]').map((b) => ({ tag: b.tagName.toLowerCase(), id: b.id, aria: b.getAttribute('aria-label'), title: b.title, box: [R(b.getBoundingClientRect().width), R(b.getBoundingClientRect().height), R(b.getBoundingClientRect().x)] })).slice(0, 24);
  return res;
})()`;

const t = await (await fetch(`http://127.0.0.1:${PORT}/json/new?${encodeURIComponent('about:blank')}`, { method: 'PUT' })).json();
const cdp = await CDP.connect(t.webSocketDebuggerUrl);
await cdp.send('Page.enable');
await cdp.send('Runtime.enable');
await cdp.send('Emulation.setDeviceMetricsOverride', { width, height: 900, deviceScaleFactor: 1, mobile });
await cdp.send('Page.navigate', { url });
const deadline = Date.now() + 40000;
for (;;) {
  const r = await cdp.send('Runtime.evaluate', { expression: 'document.readyState', returnByValue: true });
  if (r.result?.value === 'complete' || Date.now() > deadline) break;
  await sleep(300);
}
await sleep(6000);
const r = await cdp.send('Runtime.evaluate', { expression: SCRIPT, returnByValue: true });
fs.writeFileSync(outPath, JSON.stringify(r.result.value, null, 2));
console.log(JSON.stringify({ out: outPath, href: r.result.value.href, watchIds: r.result.value.watchIds, shortIds: r.result.value.shortIds, inputs: r.result.value.searchInputs.length }));
cdp.close();
await fetch(`http://127.0.0.1:${PORT}/json/close/${t.id}`);
