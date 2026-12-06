#!/usr/bin/env node
/**
 * Minimal Chrome DevTools Protocol driver used for reference measurement and
 * later for end-to-end verification of CalmCove.
 *
 * It never touches the user's real Chrome profile: it always launches its own
 * Chrome with a private --user-data-dir under the OS temp directory.
 *
 * Usage:
 *   node tools/cdp.mjs start   [--headful] [--port 9333]
 *   node tools/cdp.mjs stop
 *   node tools/cdp.mjs open   --url <u> [--width 1440] [--height 900]
 *   node tools/cdp.mjs eval   --url <u> [--width W] [--height H] --file script.js
 *   node tools/cdp.mjs shot   --url <u> [--width W] [--height H] --out out.png [--full] [--wait-ms 4000]
 *   node tools/cdp.mjs dom    --url <u> --out page.html
 */
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const CHROME = process.env.CHROME_PATH
  || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';

function arg(name, dflt) {
  const i = process.argv.indexOf(`--${name}`);
  if (i === -1) return dflt;
  const v = process.argv[i + 1];
  if (v === undefined || v.startsWith('--')) return true;
  return v;
}
const has = (name) => process.argv.includes(`--${name}`);

const PORT = Number(arg('port', process.env.CDP_PORT || 9333));
const PROFILE = path.join(os.tmpdir(), `calmcove-cdp-${PORT}`);
const LOG = path.join(os.tmpdir(), `calmcove-cdp-${PORT}.log`);

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function browserVersion() {
  try {
    const r = await fetch(`http://127.0.0.1:${PORT}/json/version`, { signal: AbortSignal.timeout(2000) });
    if (!r.ok) return null;
    return await r.json();
  } catch {
    return null;
  }
}

export async function startBrowser({ headful = false } = {}) {
  if (await browserVersion()) return;
  fs.mkdirSync(PROFILE, { recursive: true });
  const args = [
    `--remote-debugging-port=${PORT}`,
    `--user-data-dir=${PROFILE}`,
    '--no-first-run',
    '--no-default-browser-check',
    '--disable-features=Translate,OptimizationHints',
    '--disable-background-networking',
    '--window-size=1440,900',
    'about:blank',
  ];
  if (!headful) args.unshift('--headless=new');
  const log = fs.openSync(LOG, 'a');
  const child = spawn(CHROME, args, { detached: true, stdio: ['ignore', log, log] });
  child.unref();
  for (let i = 0; i < 100; i += 1) {
    await sleep(200);
    if (await browserVersion()) return;
  }
  throw new Error(`Chrome did not expose CDP on ${PORT}. See ${LOG}`);
}

async function newPageTarget(url) {
  const r = await fetch(`http://127.0.0.1:${PORT}/json/new?${encodeURIComponent(url)}`, { method: 'PUT' });
  if (!r.ok) throw new Error(`cannot open target: ${r.status}`);
  return r.json();
}

class CDP {
  constructor(ws) { this.ws = ws; this.id = 0; this.pending = new Map(); this.events = []; }

  static async connect(wsUrl) {
    const ws = new WebSocket(wsUrl);
    await new Promise((res, rej) => {
      ws.onopen = res;
      ws.onerror = (e) => rej(new Error(`ws error: ${e.message || 'unknown'}`));
    });
    const c = new CDP(ws);
    ws.onmessage = (m) => {
      const msg = JSON.parse(m.data);
      if (msg.id && c.pending.has(msg.id)) {
        const { res, rej } = c.pending.get(msg.id);
        c.pending.delete(msg.id);
        if (msg.error) rej(new Error(`${msg.error.message} (${msg.error.code})`));
        else res(msg.result);
      } else if (msg.method) {
        c.events.push(msg);
      }
    };
    return c;
  }

  send(method, params = {}) {
    const id = ++this.id;
    this.ws.send(JSON.stringify({ id, method, params }));
    return new Promise((res, rej) => {
      this.pending.set(id, { res, rej });
      setTimeout(() => {
        if (this.pending.has(id)) {
          this.pending.delete(id);
          rej(new Error(`CDP timeout: ${method}`));
        }
      }, 60000);
    });
  }

  close() { try { this.ws.close(); } catch { /* ignore */ } }
}

async function withPage({ url, width = 1440, height = 900, mobile = false }, fn) {
  await startBrowser({ headful: has('headful') });
  const target = await newPageTarget('about:blank');
  const cdp = await CDP.connect(target.webSocketDebuggerUrl);
  try {
    await cdp.send('Page.enable');
    await cdp.send('Runtime.enable');
    await cdp.send('Emulation.setDeviceMetricsOverride', {
      width, height, deviceScaleFactor: 1, mobile,
    });
    if (url) {
      await cdp.send('Page.navigate', { url });
      await waitForLoad(cdp, Number(arg('wait-ms', 4000)));
    }
    return await fn(cdp);
  } finally {
    cdp.close();
    try { await fetch(`http://127.0.0.1:${PORT}/json/close/${target.id}`); } catch { /* ignore */ }
  }
}

async function waitForLoad(cdp, settleMs) {
  const deadline = Date.now() + 45000;
  while (Date.now() < deadline) {
    const r = await cdp.send('Runtime.evaluate', {
      expression: 'document.readyState', returnByValue: true,
    });
    if (r.result?.value === 'complete') break;
    await sleep(250);
  }
  await sleep(settleMs);
}

async function main() {
  const cmd = process.argv[2];
  if (cmd === 'start') {
    await startBrowser({ headful: has('headful') });
    const v = await browserVersion();
    console.log(JSON.stringify({ ok: true, port: PORT, profile: PROFILE, browser: v.Browser }));
    return;
  }
  if (cmd === 'stop') {
    try {
      const list = await (await fetch(`http://127.0.0.1:${PORT}/json/list`)).json();
      for (const t of list) await fetch(`http://127.0.0.1:${PORT}/json/close/${t.id}`);
    } catch { /* ignore */ }
    console.log(JSON.stringify({ ok: true, stopped: PORT }));
    return;
  }
  if (cmd === 'open') {
    await withPage({ url: arg('url') }, async (cdp) => {
      const r = await cdp.send('Runtime.evaluate', {
        expression: 'JSON.stringify({url:location.href,title:document.title})',
        returnByValue: true,
      });
      console.log(r.result.value);
    });
    return;
  }
  if (cmd === 'eval') {
    const src = fs.readFileSync(String(arg('file')), 'utf8');
    await withPage({
      url: arg('url'), width: Number(arg('width', 1440)), height: Number(arg('height', 900)),
      mobile: has('mobile'),
    }, async (cdp) => {
      const r = await cdp.send('Runtime.evaluate', {
        expression: `(async () => { ${src} })()`,
        awaitPromise: true, returnByValue: true,
      });
      if (r.exceptionDetails) {
        console.error(JSON.stringify(r.exceptionDetails.exception?.description || r.exceptionDetails, null, 2));
        process.exitCode = 1;
        return;
      }
      console.log(typeof r.result.value === 'string' ? r.result.value : JSON.stringify(r.result.value, null, 2));
    });
    return;
  }
  if (cmd === 'dom') {
    await withPage({ url: arg('url'), width: Number(arg('width', 1440)) }, async (cdp) => {
      const r = await cdp.send('Runtime.evaluate', {
        expression: 'document.documentElement.outerHTML', returnByValue: true,
      });
      fs.writeFileSync(String(arg('out')), r.result.value);
      console.log(JSON.stringify({ ok: true, bytes: r.result.value.length, out: arg('out') }));
    });
    return;
  }
  if (cmd === 'shot') {
    await withPage({
      url: arg('url'), width: Number(arg('width', 1440)), height: Number(arg('height', 900)),
      mobile: has('mobile'),
    }, async (cdp) => {
      const params = { format: 'png', captureBeyondViewport: has('full') };
      const r = await cdp.send('Page.captureScreenshot', params);
      const out = String(arg('out'));
      fs.mkdirSync(path.dirname(out), { recursive: true });
      fs.writeFileSync(out, Buffer.from(r.data, 'base64'));
      console.log(JSON.stringify({ ok: true, out, bytes: fs.statSync(out).size }));
    });
    return;
  }
  if (cmd === 'click') {
    await withPage({
      url: arg('url'), width: Number(arg('width', 1440)), height: Number(arg('height', 900)),
      mobile: has('mobile'),
    }, async (cdp) => {
      const selector = String(arg('selector'));
      const rect = await cdp.send('Runtime.evaluate', {
        expression: `(() => { const el = document.querySelector(${JSON.stringify(selector)}); if (!el) return null;
          const r = el.getBoundingClientRect(); return JSON.stringify({ x: r.x + r.width/2, y: r.y + r.height/2, w: r.width, h: r.height }); })()`,
        returnByValue: true,
      });
      if (!rect.result.value) {
        console.error(JSON.stringify({ error: `selector not found: ${selector}` }));
        process.exitCode = 1;
        return;
      }
      const { x, y, w, h } = JSON.parse(rect.result.value);
      // A real input event, so the page gets genuine user activation
      // (synthetic JS clicks do not satisfy browser autoplay policies).
      for (const type of ['mousePressed', 'mouseReleased']) {
        await cdp.send('Input.dispatchMouseEvent', {
          type, x, y, button: 'left', clickCount: 1, buttons: type === 'mousePressed' ? 1 : 0,
        });
      }
      // Optionally observe the effect in the SAME page load (the click's user
      // activation does not survive into another harness invocation).
      let after = null;
      if (arg('after')) {
        await sleep(Number(arg('after-ms', 6000)));
        const src = fs.readFileSync(String(arg('after')), 'utf8');
        const r = await cdp.send('Runtime.evaluate', {
          expression: `(async () => { ${src} })()`, awaitPromise: true, returnByValue: true,
        });
        after = r.result?.value ?? null;
      }
      console.log(JSON.stringify({ ok: true, clicked: selector, x: Math.round(x), y: Math.round(y), w: Math.round(w), h: Math.round(h), after }));
    });
    return;
  }
  if (cmd === 'console') {
    await withPage({
      url: arg('url'), width: Number(arg('width', 1440)), height: Number(arg('height', 900)),
      mobile: has('mobile'),
    }, async (cdp) => {
      await cdp.send('Log.enable').catch(() => {});
      // Re-navigate so console output produced during load is captured.
      await cdp.send('Page.navigate', { url: String(arg('url')) });
      await waitForLoad(cdp, Number(arg('wait-ms', 4000)));
      const messages = [];
      for (const ev of cdp.events) {
        if (ev.method === 'Runtime.consoleAPICalled' && ['error', 'warning', 'assert'].includes(ev.params?.type)) {
          messages.push({
            kind: ev.params.type,
            text: (ev.params.args ?? []).map((a) => a.value ?? a.description ?? a.type).join(' ').slice(0, 300),
          });
        }
        if (ev.method === 'Log.entryAdded') {
          const e = ev.params?.entry ?? {};
          if (e.level === 'error' || e.level === 'warning') {
            messages.push({ kind: e.level, text: String(e.text ?? '').slice(0, 300), source: e.source });
          }
        }
        if (ev.method === 'Runtime.exceptionThrown') {
          messages.push({ kind: 'exception', text: String(ev.params?.exceptionDetails?.exception?.description ?? '').slice(0, 300) });
        }
      }
      console.log(JSON.stringify({ url: arg('url'), count: messages.length, messages }, null, 1));
    });
    return;
  }
  console.error('usage: cdp.mjs <start|stop|open|eval|shot|dom|console|click> [options]');
  process.exitCode = 2;
}

main().catch((e) => { console.error(String(e && e.stack || e)); process.exitCode = 1; });
