#!/usr/bin/env node
// Dump every text-bearing descendant (tag, classes, box, font, colour) inside the
// first match of a selector, so card typography/geometry can be pinned down.
// usage: node probe3.mjs <url> <selector> <out.json> [width] [mobile] [depth]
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

export function buildScript(selector, deepOutlineSel, maxDepth) {
  return `(() => {
  const R = (v) => Math.round(v * 100) / 100;
  const q = (s, r) => { try { return (r || document).querySelector(s); } catch { return null; } };
  const qa = (s, r) => { try { return [...(r || document).querySelectorAll(s)]; } catch { return []; } };
  const desc = (el) => {
    const r = el.getBoundingClientRect();
    const cs = getComputedStyle(el);
    const own = [...el.childNodes].filter((n) => n.nodeType === 3).map((n) => n.textContent.trim()).join(' ').trim();
    const cls = typeof el.className === 'string' ? el.className : '';
    return {
      t: el.tagName.toLowerCase() + (el.id ? '#' + el.id : '') + (cls ? '.' + cls.trim().split(/\\s+/).slice(0, 3).join('.') : ''),
      box: [R(r.width), R(r.height), R(r.x), R(r.y)],
      font: cs.fontWeight + ' ' + cs.fontSize + '/' + cs.lineHeight,
      fam: cs.fontFamily.split(',')[0].replace(/"/g, ''),
      color: cs.color,
      bg: cs.backgroundColor !== 'rgba(0, 0, 0, 0)' ? cs.backgroundColor : undefined,
      pad: cs.padding !== '0px' ? cs.padding : undefined,
      margin: cs.margin !== '0px' ? cs.margin : undefined,
      radius: cs.borderRadius !== '0px' ? cs.borderRadius : undefined,
      ls: cs.letterSpacing !== 'normal' ? cs.letterSpacing : undefined,
      clamp: cs.webkitLineClamp !== 'none' ? cs.webkitLineClamp : undefined,
      overflow: cs.overflow !== 'visible' ? cs.overflow : undefined,
      display: cs.display,
      text: own ? own.slice(0, 140) : undefined,
    };
  };
  const root = q(${JSON.stringify(selector)});
  const out = { href: location.href, selector: ${JSON.stringify(selector)}, found: !!root, rows: [], deep: null };
  if (root) out.rows = [root, ...qa('*', root)].map(desc).filter((r) => r.text || r.radius || r.bg || r.clamp);
  const deepSel = ${JSON.stringify(deepOutlineSel || '')};
  if (deepSel) {
    const d = q(deepSel);
    const walk = (el, depth) => {
      if (!el || depth > ${maxDepth || 7}) return null;
      const o = { ...desc(el) };
      const kids = [...el.children].slice(0, 16).map((k) => walk(k, depth + 1)).filter(Boolean);
      if (kids.length) o.kids = kids;
      return o;
    };
    out.deep = walk(d, 0);
  }
  return out;
})()`;
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const url = process.argv[2];
  const selector = process.argv[3];
  const outPath = process.argv[4] || '/tmp/probe3.json';
  const width = Number(process.argv[5] || 1440);
  const mobile = process.argv[6] === 'mobile';
  const deepSel = process.argv[7] || '';
  const maxDepth = Number(process.argv[8] || 7);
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
  const r = await cdp.send('Runtime.evaluate', { expression: buildScript(selector, deepSel, maxDepth), returnByValue: true });
  fs.writeFileSync(outPath, JSON.stringify(r.result.value, null, 2));
  console.log(JSON.stringify({ out: outPath, href: r.result.value.href, found: r.result.value.found, rows: r.result.value.rows.length }));
  cdp.close();
  await fetch(`http://127.0.0.1:${PORT}/json/close/${t.id}`);
}
