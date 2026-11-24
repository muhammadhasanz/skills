// Self-check for skills/job-apply/scripts/cdp.mjs: starts a headless Edge/Chrome, runs each command, asserts page state.
// Run: node tests/cdp.test.mjs   (env BROWSER=<path to chrome/msedge> to override)
import assert from 'node:assert/strict';
import { execFileSync, spawn } from 'node:child_process';
import { existsSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const cli = fileURLToPath(new URL('../skills/job-apply/scripts/cdp.mjs', import.meta.url));
const exe = [process.env.BROWSER,
  'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', 'C:/Program Files/Google/Chrome/Application/chrome.exe',
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', '/usr/bin/google-chrome', '/usr/bin/chromium',
].find((p) => p && existsSync(p));
assert(exe, 'no Chrome/Edge found; set BROWSER');

const port = 9339, dir = mkdtempSync(join(tmpdir(), 'cdp-test-'));
const browser = spawn(exe, ['--headless=new', `--remote-debugging-port=${port}`, `--user-data-dir=${dir}`, '--no-first-run', 'about:blank'], { stdio: 'ignore' });
const env = { ...process.env, CDP_URL: `http://127.0.0.1:${port}` };
const run = (...args) => execFileSync(process.execPath, [cli, ...args], { env, encoding: 'utf8' }).trim();

try {
  for (let i = 0; i < 50 && !(await fetch(`${env.CDP_URL}/json/version`).then(() => true, () => false)); i++) await new Promise((r) => setTimeout(r, 200));
  const html = `<input id=n value=lama><select id=s><option value=a>Satu</option><option value=b>Dua</option></select>
    <input type=file id=f><button onclick="this.textContent='ok:'+event.isTrusted">Lanjut</button>`;
  run('open', `data:text/html,${encodeURIComponent(html)}`);
  run('type', '#n', 'Budi');
  run('select', '#s', 'dua');
  run('upload', '#f', cli);
  run('click', 'text=Lanjut');
  const state = JSON.parse(run('eval', '({ n: n.value, s: s.value, f: f.files[0]?.name, b: document.querySelector("button").textContent })'));
  assert.deepEqual(state, { n: 'Budi', s: 'b', f: 'cdp.mjs', b: 'ok:true' });
  assert.equal(run('eval', 'const x = 1; x + 1'), '2');
  assert.equal(run('eval', 'const x = 2; x + 1'), '3'); // replMode: redeclaring const across calls is fine
  console.log('PASS');
} finally {
  await new Promise((r) => { browser.once('exit', r); browser.kill(); });
  rmSync(dir, { recursive: true, force: true, maxRetries: 10, retryDelay: 300 });
}
