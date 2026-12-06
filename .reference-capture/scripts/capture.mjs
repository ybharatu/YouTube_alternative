#!/usr/bin/env node
/**
 * Drives the shared private headless Chrome (port 9333) over CDP to capture
 * YouTube reference material: measurement JSON, PNG screenshots and DOM dumps.
 *
 * usage:
 *   node capture.mjs [--only <recipe[,recipe]>] [--hold <seconds>] [--settle ms]
 *                    [--widths 1440,390]
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const CAP = path.resolve(HERE, '..');
const ROOT = path.resolve(CAP, '..');
const PORT = Number(process.env.CDP_PORT || 9333);

const MEASURE_SRC = fs.readFileSync(path.join(HERE, 'measure-page.js'), 'utf8');
const LIGHT_SRC = fs.readFileSync(path.join(HERE, 'responsive-probe.js'), 'utf8');

const argv = process.argv.slice(2);
const arg = (n, d) => { const i = argv.indexOf(`--${n}`); return i === -1 ? d : argv[i + 1]; };
const on = (n) => argv.includes(`--${n}`);

const ONLY = arg('only', null)?.split(',').map((s) => s.trim()).filter(Boolean) || null;
const HOLD = Number(arg('hold', 0));
const SETTLE = Number(arg('settle', 4500));
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const WATCH_ID = 'Lbnb_HZP9io';        // NASA — "The Europa Concept (Full Documentary)"
const SHORTS_ID = 'ch1vtIrnTtw';       // reached by following /shorts signed out
const CHANNEL = 'https://www.youtube.com/@NASA/videos';
const SEARCH = 'https://www.youtube.com/results?search_query=calm+nature+documentary';

const RECIPES = [
  { name: 'home', url: 'https://www.youtube.com/', w: 1440, h: 900, mobile: false, dom: true, wait: 'ytd-masthead' },
  { name: 'home', url: 'https://www.youtube.com/', w: 390, h: 844, mobile: true, dom: true, wait: 'ytd-masthead' },
  { name: 'trending', url: 'https://www.youtube.com/feed/trending', w: 1440, h: 900, mobile: false, dom: false, wait: 'ytd-masthead' },
  { name: 'trending', url: 'https://www.youtube.com/feed/trending', w: 390, h: 844, mobile: true, dom: false, wait: 'ytd-masthead' },
  { name: 'channel', url: CHANNEL, w: 1440, h: 900, mobile: false, dom: false, wait: 'ytd-rich-item-renderer' },
  { name: 'channel', url: CHANNEL, w: 390, h: 844, mobile: true, dom: false, wait: 'ytd-rich-item-renderer' },
  { name: 'search', url: SEARCH, w: 1440, h: 900, mobile: false, dom: true, wait: 'ytd-video-renderer' },
  { name: 'search', url: SEARCH, w: 390, h: 844, mobile: true, dom: true, wait: 'ytd-video-renderer' },
  { name: 'watch', url: `https://www.youtube.com/watch?v=${WATCH_ID}`, w: 1440, h: 900, mobile: false, dom: true, wait: 'ytd-watch-metadata' },
  { name: 'watch', url: `https://www.youtube.com/watch?v=${WATCH_ID}`, w: 390, h: 844, mobile: true, dom: true, wait: 'ytd-watch-metadata' },
  { name: 'shorts', url: `https://www.youtube.com/shorts/${SHORTS_ID}`, w: 1440, h: 900, mobile: false, dom: false, wait: 'ytd-reel-video-renderer' },
  { name: 'shorts', url: `https://www.youtube.com/shorts/${SHORTS_ID}`, w: 390, h: 844, mobile: true, dom: false, wait: 'ytd-reel-video-renderer' },
  { name: 'subscriptions', url: 'https://www.youtube.com/feed/subscriptions', w: 1440, h: 900, mobile: false, dom: false, wait: 'ytd-masthead' },
  { name: 'subscriptions', url: 'https://www.youtube.com/feed/subscriptions', w: 390, h: 844, mobile: true, dom: false, wait: 'ytd-masthead' },
  { name: 'history', url: 'https://www.youtube.com/feed/history', w: 1440, h: 900, mobile: false, dom: false, wait: 'ytd-masthead' },
  { name: 'history', url: 'https://www.youtube.com/feed/history', w: 390, h: 844, mobile: true, dom: false, wait: 'ytd-masthead' },
];

// Guide-collapse / responsive sweep on the channel page (rich grid, real content).
const SWEEP_WIDTHS = [1440, 1366, 1280, 1200, 1100, 1000, 900, 800, 700, 600, 500, 450, 390];

class CDP {
  constructor(ws) { this.ws = ws; this.id = 0; this.pending = new Map(); }
  static async connect(wsUrl) {
    const ws = new WebSocket(wsUrl);
    await new Promise((res, rej) => { ws.onopen = res; ws.onerror = () => rej(new Error('ws connect failed')); });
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
      setTimeout(() => { if (this.pending.has(id)) { this.pending.delete(id); rej(new Error(`timeout ${method}`)); } }, 120000);
    });
  }
  close() { try { this.ws.close(); } catch { /* */ } }
}

async function newTarget() {
  const r = await fetch(`http://127.0.0.1:${PORT}/json/new?${encodeURIComponent('about:blank')}`, { method: 'PUT' });
  if (!r.ok) throw new Error(`cannot open target: ${r.status}`);
  return r.json();
}
async function closeTarget(id) { try { await fetch(`http://127.0.0.1:${PORT}/json/close/${id}`); } catch { /* */ } }

async function evaluate(cdp, expr) {
  const r = await cdp.send('Runtime.evaluate', { expression: expr, awaitPromise: true, returnByValue: true });
  if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description || JSON.stringify(r.exceptionDetails));
  return r.result.value;
}

async function waitReady(cdp, waitSel, budgetMs) {
  const deadline = Date.now() + budgetMs;
  for (;;) {
    let ready = false; let found = false;
    try {
      const v = await evaluate(cdp, `JSON.stringify({r:document.readyState, f:${waitSel ? `!!document.querySelector(${JSON.stringify(waitSel)})` : 'true'}})`);
      const o = JSON.parse(v);
      ready = o.r === 'complete'; found = o.f;
    } catch { /* keep waiting */ }
    if (ready && found) return true;
    if (Date.now() > deadline) return found;
    await sleep(300);
  }
}

const report = { startedAt: new Date().toISOString(), recipes: [], sweep: [], errors: [] };

const target = await newTarget();
const cdp = await CDP.connect(target.webSocketDebuggerUrl);
await cdp.send('Page.enable');
await cdp.send('Runtime.enable');
console.log(JSON.stringify({ targetId: target.id, endpoint: `http://127.0.0.1:${PORT}` }));

async function setViewport(w, h, mobile) {
  await cdp.send('Emulation.setDeviceMetricsOverride', { width: w, height: h, deviceScaleFactor: 1, mobile });
}
async function navigate(url) {
  await cdp.send('Page.navigate', { url });
}

const list = RECIPES.filter((r) => !ONLY || ONLY.includes(r.name));
for (const rec of list) {
  const file = `${rec.name}-${rec.w}`;
  try {
    await setViewport(rec.w, rec.h, rec.mobile);
    await navigate(rec.url);
    await waitReady(cdp, rec.wait, 22000);
    await sleep(SETTLE);
    const json = await evaluate(cdp, `(async () => { ${MEASURE_SRC} })()`);
    fs.writeFileSync(path.join(CAP, `measure-${file}.json`), JSON.stringify(json, null, 2));
    const shot = await cdp.send('Page.captureScreenshot', { format: 'png' });
    fs.writeFileSync(path.join(CAP, `${file}.png`), Buffer.from(shot.data, 'base64'));
    if (rec.dom) {
      const html = await evaluate(cdp, 'document.documentElement.outerHTML');
      fs.writeFileSync(path.join(CAP, `dom-${file}.html`), html);
    }
    const entry = {
      file, url: rec.url, finalUrl: json.url, viewport: `${rec.w}x${rec.h}`, mobile: rec.mobile,
      mastheadH: json.responsive.mastheadHeight, guideW: json.responsive.guideWidth,
      miniGuideW: json.responsive.miniGuideWidth, searchboxW: json.responsive.searchboxWidth,
      richItems: json.flags.richItemCount, videoResults: json.flags.videoRendererCount,
      chips: json.flags.chipCount, pngBytes: fs.statSync(path.join(CAP, `${file}.png`)).size,
    };
    report.recipes.push(entry);
    console.log(JSON.stringify({ ok: true, ...entry }));
  } catch (e) {
    report.errors.push({ file, url: rec.url, error: String(e.message) });
    console.log(JSON.stringify({ ok: false, file, error: String(e.message) }));
  }
}

// ---- responsive sweep (guide collapse / mini-guide / search box behaviour)
if (!ONLY || ONLY.includes('sweep')) {
  try {
    await navigate(CHANNEL);
    await waitReady(cdp, 'ytd-rich-item-renderer', 25000);
    await sleep(2500);
    for (const w of SWEEP_WIDTHS) {
      await setViewport(w, 900, w <= 500);
      await sleep(2600);
      const v = await evaluate(cdp, `(async () => { ${LIGHT_SRC} })()`);
      report.sweep.push({ width: w, ...v });
      console.log(JSON.stringify({ sweep: w, guide: v.guideWidth, mini: v.miniGuideWidth, search: v.searchboxWidth, cols: v.gridColumns, cardW: v.cardWidth }));
    }
  } catch (e) {
    report.errors.push({ phase: 'sweep', error: String(e.message) });
    console.log(JSON.stringify({ ok: false, phase: 'sweep', error: String(e.message) }));
  }
}

// merge with a previous manifest so a sweep-only run keeps the recipe results
const mf = path.join(CAP, 'capture-manifest.json');
if (fs.existsSync(mf)) {
  try {
    const prev = JSON.parse(fs.readFileSync(mf, 'utf8'));
    if (!report.recipes.length && prev.recipes?.length) report.recipes = prev.recipes;
    if (!report.sweep.length && prev.sweep?.length) report.sweep = prev.sweep;
  } catch { /* ignore */ }
}
fs.writeFileSync(mf, JSON.stringify(report, null, 2));
fs.writeFileSync(path.join(CAP, 'measure-responsive-sweep.json'), JSON.stringify(report.sweep, null, 2));

if (HOLD > 0) {
  console.log(JSON.stringify({ holding: true, targetId: target.id, seconds: HOLD }));
  await sleep(HOLD * 1000);
}
cdp.close();
await closeTarget(target.id);
console.log(JSON.stringify({ done: true, recipes: report.recipes.length, errors: report.errors.length }));
