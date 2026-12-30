// End-to-end tests of ErgoPets in Google Sheets: real Sidebar.html + real Code.gs + built pane/sheets.html.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import vm from 'node:vm';
import { chromium } from 'playwright-core';
import { build } from '../../tools/build.mjs';
import { DAY, RELAY_RAIN } from './pane-helpers.mjs';

const ROOT = path.join(import.meta.dirname, '..', '..');
const CHROME = process.env.CHROME_PATH || (process.platform === 'win32' ? 'C:/Program Files/Google/Chrome/Application/chrome.exe' : '/usr/bin/google-chrome');
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.png': 'image/png', '.xml': 'application/xml', '.webp': 'image/webp' };

let dist, server, browser, origin;

/** Run the real sheets/Code.gs against an in-memory CacheService. */
function makeGasBackend() {
  const store = new Map();
  const cache = {
    put(k, v) { store.set(k, String(v)); },
    getAll(keys) { const o = {}; for (const k of keys) if (store.has(k)) o[k] = store.get(k); return o; },
  };
  const ctx = {
    Date, Number, String,
    ScriptApp: { AuthMode: { NONE: 'NONE', LIMITED: 'LIMITED', FULL: 'FULL' } },
    CacheService: { getUserCache: () => cache, getDocumentCache: () => cache },
  };
  vm.createContext(ctx);
  vm.runInContext(fs.readFileSync(path.join(ROOT, 'sheets', 'Code.gs'), 'utf8'), ctx);
  return ctx;
}

const sidebarTpl = fs.readFileSync(path.join(ROOT, 'sheets', 'Sidebar.html'), 'utf8');

test.before(async () => {
  dist = fs.mkdtempSync(path.join(os.tmpdir(), 'ergopets-sheets-e2e-'));
  build('https://ergopets.app/addin', dist);

  server = http.createServer((req, res) => {
    const u = new URL(req.url, 'http://x');
    if (u.pathname === '/sidebar') {
      const query = u.searchParams.get('store') ? '?ch=store' : '';
      const html = sidebarTpl
        .replace('<?= paneOrigin ?>', origin)
        .replace('<?= initEdit ?>', '0')
        .replace('<?= initSelect ?>', '0')
        .replace('<?= paneUrl ?>', `${origin}/pane/sheets.html${query}`)
        .replace('<head>', `<head><script>
          window.google = {
            script: {
              run: {
                withSuccessHandler(ok) {
                  return {
                    withFailureHandler() {
                      return { pollSignal() { window.__pollSignal().then(ok); } };
                    },
                  };
                },
              },
            },
          };
        </script>`);
      res.writeHead(200, { 'Content-Type': 'text/html' });
      res.end(html);
      return;
    }
    const p = path.normalize(decodeURIComponent(u.pathname)).replace(/^([/\\])+/, '');
    const file = path.join(dist, p);
    if (!file.startsWith(dist) || !fs.existsSync(file) || fs.statSync(file).isDirectory()) { res.writeHead(404); res.end(); return; }
    res.writeHead(200, { 'Content-Type': TYPES[path.extname(file)] || 'application/octet-stream', 'Cache-Control': 'no-store' });
    fs.createReadStream(file).pipe(res);
  });
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  origin = `http://127.0.0.1:${server.address().port}`;
  browser = await chromium.launch({ executablePath: CHROME, args: ['--no-sandbox', '--disable-background-networking', '--disable-sync', '--no-first-run'] });
});

test.after(async () => {
  await browser?.close();
  server?.close();
  fs.rmSync(dist, { recursive: true, force: true });
});

async function openSidebar({ store = false, storage = DAY } = {}) {
  const gas = makeGasBackend();
  const ctx = await browser.newContext({ viewport: { width: 320, height: 640 } });
  const page = await ctx.newPage();
  const errors = [];
  const officeRequests = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  page.on('console', (m) => { if (m.type() === 'error' && !/Failed to load resource/.test(m.text())) errors.push(m.text()); });
  await ctx.route('https://fonts.googleapis.com/**', (r) => r.abort());
  await ctx.route('https://officeapis.public.onecdn.static.microsoft/**', (r) => { officeRequests.push(r.request().url()); r.abort(); });
  await ctx.route('https://ergopets-weather.d-moriarty.workers.dev/**', (r) => r.fulfill({ contentType: 'application/json', body: JSON.stringify(RELAY_RAIN) }));
  await page.exposeFunction('__pollSignal', () => gas.pollSignal());
  if (storage) {
    await page.addInitScript((s) => {
      if (!sessionStorage.getItem('seeded')) { localStorage.setItem('ergopets.v1', s); sessionStorage.setItem('seeded', '1'); }
    }, JSON.stringify(storage));
  }
  await page.goto(`${origin}/sidebar${store ? '?store=1' : ''}`);
  const frame = page.frameLocator('#pane');
  await frame.locator('body[data-ready="true"]').waitFor({ timeout: 10000 });
  const pane = page.frames().find((f) => f.url().includes('/pane/sheets.html'));
  return { page, ctx, pane, gas, errors, officeRequests };
}

test('Sheets sidebar connects without Office.js, reacts to selection peeks and wakes on edits', async () => {
  const { ctx, pane, gas, errors, officeRequests } = await openSidebar();
  assert.deepEqual(officeRequests, [], 'Google Sheets pane never requests office.js');
  assert.equal(await pane.evaluate(() => window.__ergopets.mode), 'sheets');
  assert.equal(await pane.textContent('#mode-note'), '');

  // Selection change in Code.gs -> Sidebar polls -> a pet starts walking to peek with ?
  gas.onSelectionChange({ authMode: 'LIMITED' });
  await pane.waitForFunction(
    () => window.__ergopets.yard.pets.some((p) => p.emote === '?' || p.plan.some((s) => s.emote === '?')),
    null,
    { timeout: 6000 },
  );

  // Nap all pets, then fire an edit in Code.gs -> pets wake up with !
  await pane.evaluate(() => window.__ergopets.yard.nap());
  assert.ok(await pane.evaluate(() => window.__ergopets.yard.pets.every((p) => p.state === 'sleep')));
  gas.onEdit({ authMode: 'LIMITED' });
  await pane.waitForFunction(
    () => window.__ergopets.yard.pets.some((p) => p.state !== 'sleep' && p.emote?.type === '!'),
    null,
    { timeout: 6000 },
  );

  assert.deepEqual(errors, []);
  await ctx.close();
});

test('Sheets pop-out offers window and browser (not iframe PiP) and forwards live edits to the popped-out window', async () => {
  const { page, ctx, pane, gas, errors } = await openSidebar();
  await pane.click('#leaf');
  await pane.focus('#dock-pop');
  await page.keyboard.press('ArrowDown');
  assert.equal(await pane.isVisible('#pop-window'), true);
  assert.equal(await pane.isVisible('#pop-browser'), true);
  assert.equal(await pane.isHidden('#pop-float'), true);

  const [popup] = await Promise.all([ctx.waitForEvent('page'), pane.click('#pop-window')]);
  await popup.waitForSelector('body[data-ready="true"]');
  assert.match(popup.url(), /\/pane\/sheets\.html\?popout=window$/);
  await popup.click('#leaf');
  assert.equal(await popup.getAttribute('#dock-pop', 'aria-label'), 'Take the pets back to Google Sheets');

  await popup.evaluate(() => window.__ergopets.yard.nap());
  // Return focus to the Google Sheets tab (in real use, editing happens there while the popup floats beside it).
  await page.bringToFront();
  gas.onEdit({ authMode: 'LIMITED' });
  await popup.waitForFunction(
    () => window.__ergopets.yard.pets.some((p) => p.state !== 'sleep' && p.emote?.type === '!'),
    null,
    { timeout: 6000 },
  );

  assert.deepEqual(errors, []);
  await ctx.close();
});

test('Sheets Marketplace edition (?ch=store) shows the welcome and hides Premium locks', async () => {
  const { ctx, pane, errors } = await openSidebar({ store: true });
  assert.equal(await pane.isVisible('#welcome'), true);
  assert.equal(await pane.locator('[data-premium]').count(), 0);
  await pane.click('#welcome-focus');
  assert.match(await pane.textContent('#badge'), /Focus together/);
  assert.deepEqual(errors, []);
  await ctx.close();
});
