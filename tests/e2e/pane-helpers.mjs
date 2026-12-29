// Shared set-up for the pane tests: headless Chrome with a mocked Office.js.
import test from 'node:test';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright-core';
import { serve } from '../../tools/serve.mjs';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const MOCK = fs.readFileSync(path.join(HERE, 'office-mock.js'), 'utf8');
export const SHOTS = path.join(HERE, '..', '..', 'docs', 'preview');
const CHROME = process.env.CHROME_PATH || (process.platform === 'win32' ? 'C:/Program Files/Google/Chrome/Application/chrome.exe' : '/usr/bin/google-chrome');
export const DAY = { settings: { scene: 'day' } };
export const hour = (h, code, t) => ({ time: new Date(Date.now() + h * 3600e3).toISOString(),
  data: { instant: { details: { air_temperature: t } }, next_1_hours: { summary: { symbol_code: code } }, next_6_hours: { details: { precipitation_amount: 2.4 } } } });
export const RELAY_RAIN = { properties: { timeseries: [hour(0, 'rain', 18), hour(1, 'rain', 19), hour(2, 'heavyrain', 17)] } };

let server, browser, base;

test.before(async () => {
  server = await serve(0);
  base = `http://127.0.0.1:${server.address().port}/pane/taskpane.html`;
  browser = await chromium.launch({ executablePath: CHROME, args: ['--no-sandbox', '--disable-background-networking', '--disable-sync', '--no-first-run'] });
});
test.after(async () => { await browser?.close(); server?.close(); });

export async function open({ office = true, prelude = '', storage = DAY, width = 340, height = 640, query = '', relayReply = RELAY_RAIN } = {}) {
  const ctx = await browser.newContext({ viewport: { width, height }, acceptDownloads: true });
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  page.on('console', (m) => { if (m.type() === 'error' && !/Failed to load resource/.test(m.text())) errors.push(m.text()); });
  await ctx.route('https://fonts.googleapis.com/**', (r) => r.abort());
  await ctx.route('https://officeapis.public.onecdn.static.microsoft/**', (r) => r.fulfill({ contentType: 'text/javascript', body: office ? `${prelude}\n${MOCK}` : '' }));
  const relayCalls = [];
  await ctx.route('https://ergopets-weather.d-moriarty.workers.dev/**', (r) => { relayCalls.push(r.request().url()); r.fulfill({ contentType: 'application/json', body: JSON.stringify(relayReply) }); });
  if (storage) {
    await page.addInitScript((s) => {
      if (!sessionStorage.getItem('seeded')) { localStorage.setItem('ergopets.v1', s); sessionStorage.setItem('seeded', '1'); }
    }, JSON.stringify(storage));
  }
  const external = [];
  page.on('request', (r) => { if (/api\.met\.no|open-meteo|geolocation/.test(r.url())) external.push(r.url()); });
  await page.goto(base + query);
  await page.waitForSelector('body[data-ready="true"]');
  return { page, ctx, errors, external, relayCalls };
}

export const app = (page, view) => page.click(`#view-home [data-open="${view}"]`);
export const phone = async (page) => { if (await page.isHidden('#phone')) { if (await page.isHidden('#bar')) await page.click('#leaf'); await page.click('#bar-more'); } };
export const openView = async (page, view) => { await phone(page); await app(page, view); };
export const mixOf = (page) => page.evaluate(() => (window.__ergopets.scape.playing ? window.__ergopets.scape.mix : null));
/** Run the engine fast inside the page. */
export const tick = (page, ms) => page.evaluate((m) => { const y = window.__ergopets.yard; for (let t = 0; t < m; t += 20) y.update(20); }, ms);

