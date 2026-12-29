// Found while testing for launch: two workbooks at once, damaged saves, panes left open for days.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { chromium } from 'playwright-core';
import { serve } from '../../tools/serve.mjs';
import { encodeLetter, linkFor } from '../../src/engine/letter.js';

const MOCK = fs.readFileSync(path.join(import.meta.dirname, 'office-mock.js'), 'utf8');
const CHROME = process.env.CHROME_PATH || '/usr/bin/google-chrome';
let server, browser, url;

test.before(async () => {
  server = await serve(0);
  url = `http://127.0.0.1:${server.address().port}/pane/taskpane.html`;
  browser = await chromium.launch({ executablePath: CHROME, args: ['--no-sandbox', '--disable-background-networking', '--disable-sync', '--no-first-run'] });
});
test.after(async () => { await browser?.close(); server?.close(); });

/** One person's Excel: every page in it shares the same saved pets. */
async function excel(storage) {
  const ctx = await browser.newContext({ viewport: { width: 340, height: 640 } });
  const errors = [];
  await ctx.route('https://fonts.googleapis.com/**', (r) => r.abort());
  await ctx.route('https://officeapis.public.onecdn.static.microsoft/**', (r) => r.fulfill({ contentType: 'text/javascript', body: MOCK }));
  await ctx.route('https://ergopets-weather.d-moriarty.workers.dev/**', (r) => r.abort());
  if (storage) await ctx.addInitScript((s) => { if (!localStorage.getItem('ergopets.v1')) localStorage.setItem('ergopets.v1', s); }, JSON.stringify(storage));
  const workbook = async (ready = true) => {
    const page = await ctx.newPage();
    page.on('pageerror', (e) => errors.push(String(e)));
    await page.goto(url);
    if (ready) await page.waitForSelector('body[data-ready="true"]');
    return page;
  };
  return { ctx, errors, workbook };
}
const saved = (page) => page.evaluate(() => JSON.parse(localStorage.getItem('ergopets.v1')));
const pat = (page, id) => page.evaluate((i) => window.__ergopets.yard.petPet(i), id);
async function open(page, view) {
  await page.bringToFront();
  if (await page.isHidden('#phone')) { await page.click('#leaf'); await page.click('#bar-more'); }
  await page.click(`#view-home [data-open="${view}"]`);
}

test('two workbooks: outfits, letters and settings from one survive a pat in the other', async () => {
  const { ctx, errors, workbook } = await excel();
  const a = await workbook(), b = await workbook();
  await open(a, 'wardrobe');
  await a.selectOption('#wardrobe-pet', 'miso');
  await a.click('[data-acc="flower"]');
  await a.click('#phone-back');
  await open(a, 'settings');
  await a.selectOption('#set-size', '2');
  await a.click('#phone-back');
  await open(a, 'mail');
  await a.click('#mail-got');
  await a.fill('#mail-paste', linkFor(encodeLetter({ note: 'Hello', from: 'Sam', date: '2026-12-28', pet: { id: 'miso', kind: 'miso', name: 'Miso' } })));
  await a.click('#mail-let');

  await b.waitForFunction(() => window.__ergopets.state.mail.letters.length === 1);
  await pat(b, 'capy');
  const s = await saved(b);
  assert.equal(s.equipped.miso.head, 'flower');
  assert.equal(s.settings.petSize, 2);
  assert.equal(s.mail.letters.length, 1);
  assert.equal(s.mail.letters[0].read, false);

  // ...and a setting changed in the second workbook builds on the first one's.
  await open(b, 'settings');
  assert.equal(await b.inputValue('#set-size'), '2');
  await b.selectOption('#set-scene', 'night');
  await a.waitForFunction(() => window.__ergopets.state.settings.scene === 'night');
  await pat(a, 'capy');
  const t = (await saved(a));
  assert.deepEqual([t.settings.scene, t.settings.petSize, t.stats.petCount], ['night', 2, 2]);
  assert.deepEqual(errors, []);
  await ctx.close();
});

test('two workbooks: an answer being written in one still goes home after the other saves', async () => {
  const { ctx, errors, workbook } = await excel();
  const a = await workbook(), b = await workbook();
  await open(a, 'mail');
  await a.click('#mail-got');
  await a.fill('#mail-paste', linkFor(encodeLetter({ note: 'Hello', from: 'Sam', date: '2026-12-28', pet: { id: 'miso', kind: 'miso', name: 'Miso' } })));
  await a.click('#mail-let');
  await a.waitForSelector('#mail-tag:not([hidden])', { timeout: 20000 });
  await a.evaluate(() => document.getElementById('mail-tag').click()); // it moves with the pet
  await a.click('#mail-answer');
  await a.fill('#mail-note', 'Hi Sam');
  await pat(b, 'capy');
  await a.waitForFunction(() => window.__ergopets.state.stats.petCount === 2);
  await a.click('#mail-hand');
  assert.match(await a.textContent('#phone-title'), /is ready/);
  assert.match(await a.textContent('#mail-how'), /Copy the link/);
  await a.click('#phone-back');
  assert.equal(await a.textContent('#phone-title'), 'Write back to Sam');
  assert.deepEqual(errors, []);
  await ctx.close();
});

test('two workbooks: Focus follows you, sound stays where you started it, and the city is shared', async () => {
  const { ctx, errors, workbook } = await excel({ settings: { scene: 'day' }, mode: { minutes: 25 } });
  const a = await workbook(), b = await workbook();
  const playing = (p) => p.evaluate(() => window.__ergopets.scape.playing), mode = (p) => p.evaluate(() => window.__ergopets.yard.mode);
  await a.bringToFront();
  await a.click('#dock-mode');
  await a.click('#badge [data-act="music"]');
  assert.ok(await playing(a));
  await b.waitForFunction(() => window.__ergopets.yard.mode === 'focus' && window.__ergopets.state.mode.sounds);
  assert.equal(await playing(b), false, 'sound never starts by itself');
  assert.ok(await b.isVisible('#badge'));
  await b.bringToFront();
  await b.click('#badge [data-act="pause"]');
  await a.waitForFunction(() => window.__ergopets.state.mode.pausedAt && !window.__ergopets.scape.playing);
  await b.click('#badge [data-act="resume"]');
  await a.waitForFunction(() => window.__ergopets.scape.playing);
  assert.equal(await playing(b), false);
  await b.mouse.move(200, 400);
  await b.click('#dock-mode');
  await a.waitForFunction(() => window.__ergopets.yard.mode === 'free' && !window.__ergopets.scape.playing);
  assert.equal(await mode(b), 'free');
  assert.ok(await a.isHidden('#badge'));

  await open(b, 'settings');
  await b.fill('#set-place', 'hobar');
  await b.keyboard.press('Enter');
  await a.waitForFunction(() => window.__ergopets.place?.name === 'Hobart');
  assert.deepEqual(errors, []);
  await ctx.close();
});

test('two workbooks: pets in their own window stay there when the other workbook saves', async () => {
  const { ctx, errors, workbook } = await excel();
  const a = await workbook(), b = await workbook();
  await a.bringToFront();
  await a.click('#leaf');
  const [win] = await Promise.all([ctx.waitForEvent('page'), a.click('#dock-pop')]);
  await win.waitForSelector('body[data-ready="true"]');
  await open(b, 'wardrobe');
  await b.selectOption('#wardrobe-pet', 'miso');
  await b.click('[data-acc="flower"]');
  await win.waitForFunction(() => window.__ergopets.state.equipped.miso?.head === 'flower');
  assert.equal(await a.evaluate(() => window.__ergopets.yard.pets.length), 0, 'not in two places');
  await win.evaluate(() => window.__ergopets.yard.petPet('capy'));
  await a.waitForFunction(() => window.__ergopets.state.stats.petCount === 1);
  const s = await saved(a);
  assert.deepEqual([s.equipped.miso.head, s.stats.petCount], ['flower', 1]);
  await a.bringToFront();
  await a.click('#away-home');
  assert.equal(await a.evaluate(() => window.__ergopets.yard.pets.length), 3);
  assert.deepEqual(errors, []);
  await ctx.close();
});

const DAMAGED = {
  'no yard': { yard: null },
  'an unknown pet in the yard': { yard: ['ghost', 'miso'] },
  'no names': { names: null },
  'no outfits': { equipped: null },
  'broken mail': { mail: 'x' },
  'a made-up pet of an animal this version does not have': { custom: [{ id: 'moo', name: 'Moo', animal: 'cow', colours: {} }] },
  'broken sounds and modes': { sound: { volume: 'loud', on: [1] }, mode: 'x' },
  'Premium modes and sounds': { sound: { match: false, on: { waves: 0.6 } }, mode: { id: 'unwind', last: 'energise' }, settings: { windDown: true, finishAt: '17:00' } },
};
for (const [what, storage] of Object.entries(DAMAGED)) {
  test(`a damaged save (${what}) still opens`, async () => {
    const { ctx, errors, workbook } = await excel(storage);
    const page = await workbook();
    for (const v of ['pets', 'wardrobe', 'mail', 'modes', 'sounds', 'settings']) { await open(page, v); await page.click('#phone-back'); }
    if (storage.custom) assert.equal((await saved(page)).custom[0].name, 'Moo', 'kept, in case a later version knows it');
    assert.deepEqual(errors, []);
    await ctx.close();
  });
}

test('leaving Settings takes back a half-finished reset', async () => {
  const { ctx, workbook } = await excel();
  const page = await workbook();
  for (const leave of ['#phone-close', '#phone-back']) {
    await open(page, 'settings');
    await page.click('#set-reset');
    assert.equal(await page.textContent('#set-reset'), 'Click again to reset');
    await page.click(leave);
    await open(page, 'settings');
    assert.equal(await page.textContent('#set-reset'), 'Reset ErgoPets');
    await page.click('#phone-back');
  }
  await ctx.close();
});

test('a pane left open overnight counts the next day once it is used', async () => {
  const { ctx } = await excel();
  const page = await ctx.newPage();
  await page.clock.install({ time: new Date('2026-12-28T16:00:00') });
  await page.goto(url);
  await page.waitForSelector('body[data-ready="true"]');
  await page.clock.setSystemTime(new Date('2026-12-29T09:00:00'));
  await page.waitForTimeout(300);
  assert.equal((await saved(page)).stats.streak, 1, 'an open pane nobody touches is not a visit');
  await page.evaluate(() => window.__mock.fireChange());
  assert.equal((await saved(page)).stats.streak, 2);
  await ctx.close();
});

test('if the pets cannot be loaded, the pane says what to do', async () => {
  const { ctx, workbook } = await excel();
  await ctx.route('**/assets/pets.json', (r) => r.abort());
  const page = await workbook(false);
  await page.waitForFunction(() => document.getElementById('mode-note').textContent);
  assert.match(await page.textContent('#mode-note'), /couldn’t load.*open it again/);
  assert.ok(await page.isVisible('#mode-note'));
  await ctx.close();
});
