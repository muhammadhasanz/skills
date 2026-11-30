#!/usr/bin/env node
// Zero-dependency CDP CLI so any agent with a shell can drive the browser started by setup_browser.ps1.
// Needs Node.js 22+ (built-in fetch + WebSocket). Endpoint: env CDP_URL (default http://127.0.0.1:9223).
// Uses the first http(s) tab (or env CDP_TAB=<tab id>). Selector: CSS, or text=Label to match a
// visible button/link/label by its text.
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { homedir, tmpdir } from 'node:os';
import { join, resolve } from 'node:path';

const BASE = process.env.CDP_URL || 'http://127.0.0.1:9223';
const TAB_FILE = join(tmpdir(), `cdp-tab-${new URL(BASE).port}`);
const LAST_TAB = existsSync(TAB_FILE) ? readFileSync(TAB_FILE, 'utf8').trim() : '';
const [PAUSE_MIN, PAUSE_MAX] = (process.env.CDP_PAUSE || '3-8').split('-').map(Number);
const USAGE = `usage: node cdp.mjs <command> [args]
  tabs                       list open tabs (used: true = active target tab)
  use <tab id>               switch target to another tab
  open <url>                 navigate the tab and wait for load
  eval <js | @file.js | ->   run JS in the page and print the result (JSON for objects)
  click <selector>           smooth-scroll into view, then a trusted mouse click
  type <selector> <text>     replace the field's text
  select <selector> <option> pick a <select> option by value or label
  upload <selector> <file..> attach file(s) to an <input type=file>`;
const NEED = { tabs: 0, use: 1, open: 1, eval: 1, click: 1, type: 2, select: 2, upload: 2 };
const PACED = ['click', 'type', 'select', 'upload'];
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const rand = (min, max) => min + Math.random() * (max - min);
const expand = (f) => resolve(f.replace(/^~(?=$|[\\/])/, homedir()));
// Runs in the page: selector -> element or null.
const FIND = `(s) => {
  if (!s.startsWith('text=')) return document.querySelector(s);
  const want = s.slice(5).trim().toLowerCase(), text = (e) => (e.innerText || e.value || '').trim().toLowerCase();
  const els = [...document.querySelectorAll('button, a, label, summary, [role=button], [role=link], [role=tab], [role=option], [role=radio], [role=checkbox], input[type=submit], input[type=button]')]
    .filter((e) => e.getClientRects().length);
  return els.find((e) => text(e) === want) || els.find((e) => text(e).includes(want)) || null;
}`;
const SELECT = `function (v) {
  const opts = [...this.options], low = v.toLowerCase();
  const o = opts.find((x) => x.value === v || x.text.trim() === v) || opts.find((x) => x.text.trim().toLowerCase().includes(low));
  if (!o) return opts.map((x) => x.text.trim());
  Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, 'value').set.call(this, o.value);
  this.dispatchEvent(new Event('input', { bubbles: true }));
  this.dispatchEvent(new Event('change', { bubbles: true }));
  return true;
}`;

async function getJson(path, init) {
  try {
    return await (await fetch(BASE + path, init)).json();
  } catch {
    throw new Error(`no browser at ${BASE}; run scripts/setup_browser.ps1 first`);
  }
}
// Filter out internal browser pages (edge://, chrome://, devtools://)
const pages = async () => (await getJson('/json/list'))
  .filter((t) => t.type === 'page' && !/^(?:edge|chrome|devtools):/.test(t.url));

async function connect() {
  const all = await pages();
  const targetId = process.env.CDP_TAB || LAST_TAB;
  const tab = all.find((t) => t.id === targetId)
    || all.find((t) => /^https?:/.test(t.url))
    || all.find((t) => t.url !== 'about:blank')
    || all[0]
    || (await getJson('/json/new?about:blank', { method: 'PUT' }));
  try { writeFileSync(TAB_FILE, tab.id); } catch {}
  let wsUrl = tab.webSocketDebuggerUrl;
  if (!wsUrl) throw new Error(`cannot attach to ${tab.url}: no webSocketDebuggerUrl`);
  try {
    const baseHost = new URL(BASE).host;
    wsUrl = wsUrl.replace(/^ws:\/\/[^/]+/, `ws://${baseHost}`);
  } catch {}
  const ws = new WebSocket(wsUrl);
  await new Promise((ok, fail) => { ws.onopen = ok; ws.onerror = () => fail(new Error(`cannot attach to ${tab.url}`)); });
  const pending = new Map();
  let seq = 0;
  ws.onmessage = ({ data }) => {
    const msg = JSON.parse(data), p = pending.get(msg.id);
    if (!p) return;
    pending.delete(msg.id);
    msg.error ? p.fail(new Error(msg.error.message)) : p.ok(msg.result);
  };
  return (method, params = {}) => new Promise((ok, fail) => {
    pending.set(++seq, { ok, fail });
    ws.send(JSON.stringify({ id: seq, method, params }));
  });
}

function check(r) {
  if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description || r.exceptionDetails.text);
  return r.result;
}
const callOn = async (send, objectId, fn, ...args) => check(await send('Runtime.callFunctionOn', {
  objectId, functionDeclaration: fn, arguments: args.map((value) => ({ value })), returnByValue: true, awaitPromise: true,
})).value;

async function find(send, selector, timeoutMs = 10000) {
  for (const end = Date.now() + timeoutMs; ; await sleep(250)) {
    // A protocol error here usually means the page is mid-navigation: keep polling.
    const r = await send('Runtime.evaluate', { expression: `(${FIND})(${JSON.stringify(selector)})` }).catch(() => null);
    if (r && check(r).objectId) return r.result.objectId;
    if (Date.now() > end) throw new Error(`element not found: ${selector}`);
  }
}

async function click(send, selector) {
  const el = await find(send, selector);
  await callOn(send, el, 'function () { this.scrollIntoView({ block: "center", behavior: "smooth" }); }');
  await sleep(rand(600, 1200));
  const box = await callOn(send, el, 'function () { const r = this.getBoundingClientRect(); return { x: r.x, y: r.y, w: r.width, h: r.height }; }');
  if (!box.w || !box.h) { // visually hidden input (custom checkbox/radio): plain DOM click
    await callOn(send, el, 'function () { this.click(); }');
    return el;
  }
  const x = box.x + box.w * rand(0.3, 0.7), y = box.y + box.h * rand(0.3, 0.7);
  await send('Input.dispatchMouseEvent', { type: 'mouseMoved', x, y });
  await sleep(rand(80, 200));
  for (const type of ['mousePressed', 'mouseReleased']) {
    await send('Input.dispatchMouseEvent', { type, x, y, button: 'left', clickCount: 1 });
    await sleep(rand(40, 120));
  }
  return el;
}

const [cmd, ...args] = process.argv.slice(2);
if (!(cmd in NEED) || args.length < NEED[cmd]) {
  console.log(USAGE);
  process.exit(cmd ? 1 : 0);
}
try {
  let out;
  if (cmd === 'tabs') {
    const targetId = process.env.CDP_TAB || LAST_TAB;
    out = (await pages()).map(({ id, title, url }) => ({ id, title, url, used: id === targetId }));
  } else if (cmd === 'use') {
    const all = await pages();
    if (!all.some((t) => t.id === args[0])) throw new Error(`no tab ${args[0]}; see: node cdp.mjs tabs`);
    writeFileSync(TAB_FILE, args[0]);
    out = `OK use ${args[0]}`;
  } else {
    const send = await connect();
    if (PACED.includes(cmd)) await sleep(rand(PAUSE_MIN, PAUSE_MAX) * 1000);
    switch (cmd) {
      case 'open': {
        const nav = await send('Page.navigate', { url: args[0] });
        if (nav.errorText) throw new Error(`${args[0]}: ${nav.errorText}`);
        for (const end = Date.now() + 30000; Date.now() < end; await sleep(300)) {
          const r = await send('Runtime.evaluate', { expression: 'document.readyState' }).catch(() => null);
          if (r?.result?.value === 'complete') break;
        }
        out = check(await send('Runtime.evaluate', {
          expression: "({ url: location.href, title: document.title, status: performance.getEntriesByType('navigation')[0]?.responseStatus })",
          returnByValue: true,
        })).value;
        break;
      }
      case 'eval': {
        const a = args[0];
        const src = a === '-' ? readFileSync(0, 'utf8') : a.startsWith('@') ? readFileSync(expand(a.slice(1)), 'utf8') : a;
        out = check(await send('Runtime.evaluate', { expression: src, returnByValue: true, awaitPromise: true, replMode: true })).value;
        break;
      }
      case 'click':
        await click(send, args[0]);
        out = `OK click ${args[0]}`;
        break;
      case 'type': {
        const el = await click(send, args[0]);
        await callOn(send, el, 'function () { this.focus(); if (this.select) this.select(); }');
        await send('Input.insertText', { text: args[1] });
        out = `OK type ${args[0]}`;
        break;
      }
      case 'select': {
        const res = await callOn(send, await find(send, args[0]), SELECT, args[1]);
        if (res !== true) throw new Error(`no option "${args[1]}"; options: ${JSON.stringify(res)}`);
        out = `OK select ${args[0]} = ${args[1]}`;
        break;
      }
      case 'upload': {
        const files = args.slice(1).map(expand);
        const missing = files.find((f) => !existsSync(f));
        if (missing) throw new Error(`file not found: ${missing}`);
        await send('DOM.setFileInputFiles', { objectId: await find(send, args[0]), files });
        out = `OK upload ${files.join(', ')}`;
        break;
      }
    }
  }
  const text = typeof out === 'string' ? out : JSON.stringify(out, null, 1);
  process.stdout.write(text === undefined ? '' : `${text}\n`, () => process.exit(0));
} catch (e) {
  console.error(`ERROR: ${e.message}`);
  process.exit(1);
}
