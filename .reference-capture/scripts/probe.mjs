#!/usr/bin/env node
// Probe a list of youtube.com URLs on the shared private Chrome (port 9333).
// Reports final URL, key element counts and a body-text snippet — no screenshots.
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

const PROBE = `(() => {
  const n = (s) => { try { return document.querySelectorAll(s).length; } catch { return -1; } };
  const sel = (s) => { try { return !!document.querySelector(s); } catch { return false; } };
  const info = (s) => { const e = document.querySelector(s); if (!e) return null; const r = e.getBoundingClientRect(); return { w: Math.round(r.width), h: Math.round(r.height), x: Math.round(r.x), y: Math.round(r.y) }; };
  return {
    href: location.href,
    title: document.title,
    signedInLink: sel('a[href*="accounts.google.com"]'),
    consent: n('ytd-consent-bump-v2-lightbox'),
    counts: {
      richItem: n('ytd-rich-item-renderer'),
      richGrid: n('ytd-rich-grid-renderer'),
      videoRenderer: n('ytd-video-renderer'),
      compactVideo: n('ytd-compact-video-renderer'),
      gridVideo: n('ytd-grid-video-renderer'),
      reelItem: n('ytd-reel-item-renderer'),
      reelVideo: n('ytd-reel-video-renderer'),
      shortsLockup: n('ytm-shorts-lockup-view-model, shorts-lockup-view-model'),
      guideEntry: n('ytd-guide-entry-renderer'),
      chips: n('yt-chip-cloud-chip-renderer'),
      commentThreads: n('ytd-comment-thread-renderer'),
      lockupVM: n('yt-lockup-view-model'),
      mediaItem: n('ytd-rich-grid-media'),
    },
    searchbox: { ytd: n('ytd-searchbox'), yt: n('yt-searchbox'), inputSearch: n('input#search'), form: n('#search-form'), box: info('#search-form') },
    masthead: info('ytd-masthead'),
    guide: info('ytd-guide-renderer'),
    miniGuide: info('ytd-mini-guide-renderer'),
    pageManager: info('#page-manager'),
    text: (document.body.innerText || '').replace(/\\s*\\n\\s*/g, ' | ').slice(0, 400),
  };
})()`;

const urls = JSON.parse(fs.readFileSync(process.argv[2], 'utf8'));
const width = Number(process.argv[3] || 1440);
const mobile = process.argv[5] === 'mobile';
const settle = Number(process.argv[4] || 6000);

const t = await (await fetch(`http://127.0.0.1:${PORT}/json/new?${encodeURIComponent('about:blank')}`, { method: 'PUT' })).json();
const cdp = await CDP.connect(t.webSocketDebuggerUrl);
await cdp.send('Page.enable');
await cdp.send('Runtime.enable');
await cdp.send('Emulation.setDeviceMetricsOverride', { width, height: 900, deviceScaleFactor: 1, mobile });

const results = [];
for (const url of urls) {
  try {
    await cdp.send('Page.navigate', { url });
    const deadline = Date.now() + 40000;
    for (;;) {
      const r = await cdp.send('Runtime.evaluate', { expression: 'document.readyState', returnByValue: true });
      if (r.result?.value === 'complete' || Date.now() > deadline) break;
      await sleep(300);
    }
    await sleep(settle);
    const r = await cdp.send('Runtime.evaluate', { expression: PROBE, returnByValue: true });
    results.push({ requested: url, ...r.result.value });
    console.log(JSON.stringify({ requested: url, final: r.result.value.href, items: r.result.value.counts, searchbox: r.result.value.searchbox.ytd + '/' + r.result.value.searchbox.yt }));
  } catch (e) {
    results.push({ requested: url, error: String(e.message) });
    console.log(JSON.stringify({ requested: url, error: String(e.message) }));
  }
}
fs.writeFileSync(process.argv[6] || '/tmp/probe.json', JSON.stringify(results, null, 2));
cdp.close();
await fetch(`http://127.0.0.1:${PORT}/json/close/${t.id}`);
