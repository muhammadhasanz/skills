// Self-check for skills/job-apply/scripts: docx.mjs output, then cdp.mjs against a headless Edge/Chrome.
// Run: node tests/scripts.test.mjs   (env BROWSER=<path to chrome/msedge> to override)
import assert from 'node:assert/strict';
import { execFileSync, spawn } from 'node:child_process';
import { existsSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const script = (name) => fileURLToPath(new URL(`../skills/job-apply/scripts/${name}`, import.meta.url));
const exe = [process.env.BROWSER,
  'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', 'C:/Program Files/Google/Chrome/Application/chrome.exe',
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', '/usr/bin/google-chrome', '/usr/bin/chromium',
].find((p) => p && existsSync(p));
assert(exe, 'no Chrome/Edge found; set BROWSER');

const port = 9339, dir = mkdtempSync(join(tmpdir(), 'job-apply-test-'));
const env = { ...process.env, CDP_URL: `http://127.0.0.1:${port}`, CDP_PAUSE: '0-0' };
const node = (name, ...args) => execFileSync(process.execPath, [script(name), ...args], { env, encoding: 'utf8' }).trim();

const md = join(dir, 'surat.md');
writeFileSync(md, 'Hal: Lamaran Backend <Node> & API\n\nDengan hormat,\nSaya Budi.\n');
const docx = node('docx.mjs', md, join(dir, 'surat.docx'));
console.log(docx);
assert.match(docx, /pages: ~?1 /);

const browser = spawn(exe, ['--headless=new', `--remote-debugging-port=${port}`, `--user-data-dir=${join(dir, 'profile')}`, '--no-first-run', 'about:blank'], { stdio: 'ignore' });
try {
  for (let i = 0; i < 50 && !(await fetch(`${env.CDP_URL}/json/version`).then(() => true, () => false)); i++) await new Promise((r) => setTimeout(r, 200));
  const html = `<input id=n value=lama><select id=s><option value=a>Satu</option><option value=b>Dua</option></select>
    <input type=file id=f><button onclick="this.textContent='ok:'+event.isTrusted">Lanjut</button>`;
  node('cdp.mjs', 'open', `data:text/html,${encodeURIComponent(html)}`);
  node('cdp.mjs', 'type', '#n', 'Budi');
  node('cdp.mjs', 'select', '#s', 'dua');
  node('cdp.mjs', 'upload', '#f', md);
  node('cdp.mjs', 'click', 'text=Lanjut');
  const state = JSON.parse(node('cdp.mjs', 'eval', '({ n: n.value, s: s.value, f: f.files[0]?.name, b: document.querySelector("button").textContent })'));
  assert.deepEqual(state, { n: 'Budi', s: 'b', f: 'surat.md', b: 'ok:true' });
  assert.equal(node('cdp.mjs', 'eval', 'const x = 1; x + 1'), '2');
  assert.equal(node('cdp.mjs', 'eval', 'const x = 2; x + 1'), '3'); // replMode: redeclaring const across calls is fine
  const used = JSON.parse(node('cdp.mjs', 'tabs')).filter((t) => t.used);
  assert.equal(used.length, 1); // every command stayed on one tab
  assert.match(used[0].url, /^data:/);
  console.log('PASS');
} finally {
  await new Promise((r) => { browser.once('exit', r); browser.kill(); });
  rmSync(dir, { recursive: true, force: true, maxRetries: 10, retryDelay: 300 });
}
