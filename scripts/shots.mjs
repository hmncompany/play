// Loads each game in headless Chrome, saves a screenshot to public/shots/ and
// reports whether the page actually drew something.
// Usage: node scripts/shots.mjs [file] [--all] [--play] [slug ...]
//   By default only games without a screenshot are loaded.
//   --play also clicks and presses keys to start the game, and saves what that
//   led to as <slug>-play.webp.
//   CHROME=/path/to/chrome overrides the browser. Games load one at a time:
//   tabs sharing a headless window come out at the wrong size. AT_ONCE raises it.
import { readFile, writeFile, mkdir, access, rm } from 'node:fs/promises';
import { spawn } from 'node:child_process';
import { tmpdir } from 'node:os';
import path from 'node:path';

const args = process.argv.slice(2);
const all = args.includes('--all');
const play = args.includes('--play');
const file = args.find((a) => a.endsWith('.json')) ?? 'games.json';
const only = args.filter((a) => !a.startsWith('--') && !a.endsWith('.json'));
const chrome = process.env.CHROME ?? 'google-chrome';
const port = 9300 + Math.floor(Math.random() * 500);
const out = 'public/shots';
const settle = Number(process.env.SETTLE_MS ?? 9000);
const atOnce = Number(process.env.AT_ONCE ?? 1);

const exists = (p) => access(p).then(() => true, () => false);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

let games = JSON.parse(await readFile(file, 'utf8'));
if (only.length) games = games.filter((g) => only.includes(g.slug));
else if (!all) {
  const missing = [];
  for (const g of games) if (!(await exists(`${out}/${g.slug}.webp`))) missing.push(g);
  games = missing;
}

await mkdir(out, { recursive: true });
const profile = path.join(tmpdir(), `play-shots-${process.pid}`);
const browser = spawn(
  chrome,
  [
    '--headless=new', `--remote-debugging-port=${port}`, `--user-data-dir=${profile}`,
    '--no-first-run', '--mute-audio', '--hide-scrollbars', '--window-size=960,600',
    '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--no-sandbox', 'about:blank',
  ],
  { stdio: 'ignore' },
);

async function devtools(pathname, method = 'GET') {
  for (let attempt = 0; ; attempt += 1) {
    try {
      const res = await fetch(`http://127.0.0.1:${port}${pathname}`, { method });
      return method === 'PUT' ? await res.json() : await res.text();
    } catch (error) {
      if (attempt > 40) throw error;
      await sleep(250);
    }
  }
}

function session(wsUrl) {
  const ws = new WebSocket(wsUrl);
  const waiting = new Map();
  const errors = [];
  let id = 0;
  ws.onmessage = ({ data }) => {
    const msg = JSON.parse(data);
    if (msg.id) waiting.get(msg.id)?.(msg.result ?? {});
    if (msg.method === 'Runtime.exceptionThrown') errors.push(msg.params.exceptionDetails.text);
    // An alert or prompt freezes the page, and every later call with it.
    if (msg.method === 'Page.javascriptDialogOpening') send('Page.handleJavaScriptDialog', { accept: false });
  };
  const send = (method, params = {}) =>
    new Promise((resolve) => {
      waiting.set(++id, resolve);
      ws.send(JSON.stringify({ id, method, params }));
    });
  return new Promise((resolve) => (ws.onopen = () => resolve({ send, errors, close: () => ws.close() })));
}

async function start(page) {
  const mouse = (type, y) => page.send('Input.dispatchMouseEvent', { type, x: 480, y, button: 'left', clickCount: 1 });
  const key = (type, name, code, text) =>
    page.send('Input.dispatchKeyEvent', { type, key: name, code: name === ' ' ? 'Space' : name, windowsVirtualKeyCode: code, text });
  await page.send('Runtime.evaluate', {
    expression: `[...document.querySelectorAll('button, [role=button], a[href^="#"]')]
      .find((b) => b.offsetParent && /^\\W*(play|start|begin|new game|single|continue|enter)/i.test(b.innerText.trim()))?.click()`,
  });
  await sleep(1500);
  await mouse('mousePressed', 300);
  await mouse('mouseReleased', 300);
  for (const [name, code, text] of [['Enter', 13, '\r'], [' ', 32, ' ']]) {
    await key('keyDown', name, code, text);
    await key('keyUp', name, code);
    await sleep(700);
  }
  await key('keyDown', 'ArrowRight', 39);
  await sleep(1500);
  await key('keyUp', 'ArrowRight', 39);
  await sleep(1500);
}

async function shoot(game) {
  const tab = await devtools(`/json/new?${encodeURIComponent('about:blank')}`, 'PUT');
  const page = await session(tab.webSocketDebuggerUrl);
  try {
    await page.send('Runtime.enable');
    await page.send('Page.enable');
    await page.send('Emulation.setDeviceMetricsOverride', { width: 960, height: 600, deviceScaleFactor: 1, mobile: false });
    await page.send('Page.navigate', { url: game.playUrl });
    await sleep(settle);
    const probe = await page.send('Runtime.evaluate', {
      returnByValue: true,
      expression: `({ canvases: document.querySelectorAll('canvas').length, text: document.body?.innerText.trim().length ?? 0, elements: document.body?.querySelectorAll('*').length ?? 0 })`,
    });
    const shot = await page.send('Page.captureScreenshot', { format: 'webp', quality: 80 });
    const bytes = Buffer.from(shot.data ?? '', 'base64');
    const facts = probe.result?.value ?? { canvases: 0, text: 0, elements: 0 };
    // A webp of a flat colour at this size is a few hundred bytes.
    const drew = bytes.length > 4000 && (facts.canvases > 0 || facts.elements > 5);
    if (drew) await writeFile(`${out}/${game.slug}.webp`, bytes);
    if (drew && play) {
      // A heavy game can stall here; that says nothing about whether it loaded.
      const started = start(page).then(() => page.send('Page.captureScreenshot', { format: 'webp', quality: 80 }));
      const played = await Promise.race([started, sleep(40000)]);
      if (played?.data) await writeFile(`${out}/${game.slug}-play.webp`, Buffer.from(played.data, 'base64'));
    }
    return { slug: game.slug, drew, bytes: bytes.length, ...facts, errors: page.errors.length };
  } finally {
    page.close();
    await devtools(`/json/close/${tab.id}`);
  }
}

const results = [];
try {
  for (let i = 0; i < games.length; i += atOnce) {
    const batch = await Promise.all(
      games.slice(i, i + atOnce).map((g) =>
        Promise.race([shoot(g), sleep(settle + (play ? 85000 : 30000)).then(() => Promise.reject(new Error('timed out')))]).catch(
          (e) => ({ slug: g.slug, drew: false, failure: e.message }),
        ),
      ),
    );
    for (const r of batch) console.log(JSON.stringify(r));
    results.push(...batch);
  }
} finally {
  browser.kill();
  await sleep(300);
  await rm(profile, { recursive: true, force: true });
}

const blank = results.filter((r) => !r.drew);
console.log(`${results.length - blank.length} of ${results.length} games drew a screen`);
process.exit(blank.length ? 1 : 0);
