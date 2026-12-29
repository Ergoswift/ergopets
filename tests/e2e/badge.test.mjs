// The session badge: countdown, pause, music, break, and its own little window.
import test from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import { open, mixOf, SHOTS } from './pane-helpers.mjs';

const CALM = { settings: { scene: 'day', events: 0, weather: false } };
const at25 = { ...CALM, mode: { id: 'free', minutes: 25 } };
const words = (p) => p.textContent('#badge .badge-words');
const act = (p, name) => p.click(`#badge [data-act="${name}"]`);
const rewind = (p, ms) => p.evaluate((v) => { const m = window.__ergopets.state.mode; m.until -= v; m.since -= v; window.__ergopets.wellbeingTick(); }, ms);

test('badge: hidden until a mode starts, then counts down, pauses and carries on', async () => {
  const { page, ctx, errors } = await open({ storage: at25 });
  assert.ok(await page.isHidden('#badge'));
  await page.click('#dock-mode');
  await page.mouse.move(300, 440);
  assert.match(await words(page), /^Focus together2[45]:\d\d remaining$/);
  await rewind(page, 7 * 60000);
  assert.match(await words(page), /1[78]:\d\d remaining/);
  assert.equal(await mixOf(page), null, 'silent unless asked for');
  await act(page, 'music');
  assert.deepEqual(Object.keys(await mixOf(page)).sort(), ['lofi', 'rain']);
  await page.waitForSelector('#fly-mode', { state: 'hidden' });
  await page.screenshot({ path: path.join(SHOTS, 'badge.png') });
  await act(page, 'pause');
  assert.equal(await mixOf(page), null, 'the music pauses too');
  const held = await words(page);
  assert.match(held, /^Focus paused/);
  assert.equal(await page.textContent('#chip-note'), 'Focus paused');
  await page.waitForTimeout(1300);
  assert.equal(await words(page), held, 'time stands still');
  await page.reload();
  await page.waitForSelector('body[data-ready="true"]');
  assert.equal(await words(page), held, 'still paused after a reload');
  await act(page, 'resume');
  assert.match(await words(page), /^Focus together1[78]:/);
  await act(page, 'pause');
  await act(page, 'end');
  assert.ok(await page.isHidden('#badge'));
  assert.deepEqual(errors, []);
  await ctx.close();
});

test('badge: a finished focus becomes a break, then an offer, then goes away by itself', async () => {
  const { page, ctx, errors } = await open({ storage: at25 });
  await page.click('#dock-mode');
  await page.mouse.move(170, 480); // the bar changes width with the clock, and could slide the sound button under a resting mouse
  await rewind(page, 25 * 60000);
  assert.match(await words(page), /^Break time(5:00|4:5\d) remaining$/);
  assert.equal(await page.evaluate(() => window.__ergopets.yard.mode), 'free');
  await page.evaluate(() => { window.__ergopets.state.mode.rest = Date.now() - 1000; window.__ergopets.wellbeingTick(); });
  assert.match(await words(page), /^Another round\?/);
  await act(page, 'again');
  assert.match(await words(page), /^Focus together2/);
  await rewind(page, 25 * 60000);
  await page.evaluate(() => { window.__ergopets.state.mode.rest = Date.now() - 301000; window.__ergopets.wellbeingTick(); });
  assert.ok(await page.isHidden('#badge'));
  assert.deepEqual(errors, []);
  await ctx.close();
});

test('badge: with no timer it offers one', async () => {
  const { page, ctx } = await open({ storage: CALM });
  await page.click('#dock-mode');
  assert.equal(await words(page), 'Focus togetherNo timer');
  await act(page, 'time');
  assert.match(await words(page), /2[45]:\d\d remaining/);
  await ctx.close();
});

for (const office of [true, false]) test(`badge: its own little window ${office ? 'from Excel' : 'from a browser page'} works the pane by remote`, async () => {
  const { page, ctx, errors } = await open({ office, storage: at25 });
  if (!office) { // no floating window here, so it falls back to a pop-up
    await page.evaluate(() => { delete window.documentPictureInPicture; });
  }
  await page.click('#dock-mode');
  const [win] = await Promise.all([ctx.waitForEvent('page'), act(page, 'out')]);
  win.on('pageerror', (e) => errors.push(String(e)));
  await win.waitForSelector('body[data-ready="true"]');
  await win.setViewportSize({ width: 320, height: office ? 110 : 76 });
  assert.ok(await page.isHidden('#badge'), 'it is not in two places');
  assert.equal(await page.evaluate(() => window.__ergopets.yard.pets.length), 3, 'the pets stay in the pane');
  assert.match(await words(win), /^Focus together2/);
  await act(win, 'music');
  await win.waitForSelector('[data-act="hush"]');
  assert.ok(await mixOf(page), 'the pane plays the music');
  await win.screenshot({ path: path.join(SHOTS, 'badge-window.png') });
  await act(win, 'pause');
  await win.waitForSelector('[data-act="resume"]');
  assert.ok(await page.evaluate(() => window.__ergopets.state.mode.pausedAt));
  await act(win, 'back');
  await page.waitForSelector('#badge', { state: 'visible' });
  assert.match(await words(page), /^Focus paused/);
  // ending the session closes the window
  const [two] = await Promise.all([ctx.waitForEvent('page'), act(page, 'out')]);
  await two.waitForSelector('body[data-ready="true"]');
  await Promise.all([two.waitForEvent('close'), act(two, 'end')]);
  assert.ok(await page.isHidden('#badge'));
  assert.deepEqual(errors, []);
  await ctx.close();
});

test('badge: floats on top where the browser can', async (t) => {
  const { page, ctx, errors } = await open({ office: false, storage: at25 });
  if (!await page.evaluate(() => 'documentPictureInPicture' in window)) { await ctx.close(); t.skip('this browser cannot'); return; }
  await page.click('#dock-mode');
  await act(page, 'out');
  const inside = (js) => page.waitForFunction(js);
  await inside(() => /^Focus together/.test(window.documentPictureInPicture.window?.document.querySelector('iframe')?.contentDocument?.querySelector('.badge-words')?.textContent || ''));
  await page.evaluate(() => window.documentPictureInPicture.window.document.querySelector('iframe').contentDocument.querySelector('[data-act="pause"]').click());
  await inside(() => window.__ergopets.state.mode.pausedAt);
  await page.evaluate(() => window.documentPictureInPicture.window.close());
  await page.waitForSelector('#badge', { state: 'visible' });
  assert.match(await words(page), /^Focus paused/);
  assert.deepEqual(errors, []);
  await ctx.close();
});
