// The Microsoft Marketplace edition (?ch=store): focus tools first, nothing unfinished on show.
import test from 'node:test';
import assert from 'node:assert/strict';
import { open, phone, app, openView } from './pane-helpers.mjs';

const STORE = { query: '?ch=store', storage: { settings: { scene: 'day' } } };
const PLAIN = { ...STORE, storage: { settings: { scene: 'day' }, welcomed: true } };
const longDay = (mins) => { const e = window.__ergopets, now = Date.now(); e.breaks.activity(now - mins * 60000); for (let t = mins - 1; t > 1; t--) e.breaks.activity(now - t * 60000); e.breaks.activity(now - 25000); e.wellbeingTick(); };

test('Store: the welcome says what it does, starts a focus session and is shown once', async () => {
  const { page, ctx, errors } = await open(STORE);
  assert.ok(await page.isVisible('#welcome'));
  assert.match(await page.textContent('#welcome'), /Focus timer[\s\S]*Break reminders[\s\S]*never reads or changes your cells/);
  await page.check('#welcome-break');
  await page.click('#welcome-focus');
  assert.ok(await page.isHidden('#welcome'));
  assert.match(await page.textContent('#badge'), /Focus together\s*(25:00|24:5\d) remaining/);
  assert.equal(await page.evaluate(() => window.__ergopets.state.settings.breakNudge), true);
  await page.reload();
  await page.waitForSelector('body[data-ready="true"]');
  assert.ok(await page.isHidden('#welcome'));
  assert.deepEqual(errors, []);
  await ctx.close();
});

test('Store: "Look around first" changes nothing else', async () => {
  const { page, ctx } = await open(STORE);
  await page.click('#welcome-look');
  assert.ok(await page.isHidden('#welcome'));
  const s = await page.evaluate(() => { const { state } = window.__ergopets; return [state.welcomed, state.settings.breakNudge, state.mode.id]; });
  assert.deepEqual(s, [true, false, 'free']);
  await ctx.close();
});

test('Store: no Premium, locks or "coming" anywhere; Focus and Sounds come first', async () => {
  const { page, ctx, errors } = await open(PLAIN);
  await phone(page);
  assert.deepEqual((await page.locator('#view-home .app').allInnerTexts()).slice(0, 2), ['Focus', 'Sounds']);
  for (const v of await page.$$eval('#view-home [data-open]', (els) => els.map((e) => e.dataset.open))) {
    await app(page, v);
    const text = await page.innerText('#phone');
    assert.ok(!/premium|coming|poop/i.test(text), `${v}: ${text}`);
    assert.equal(await page.locator('#phone .lock:visible, #phone .locked:visible').count(), 0, v);
    await page.click('#phone-back');
  }
  assert.deepEqual(errors, []);
  await ctx.close();
});

test('Store: break reminders sit with the timer, and the time before one can be chosen', async () => {
  const { page, ctx } = await open(PLAIN);
  await openView(page, 'modes');
  assert.equal(await page.textContent('#phone-title'), 'Focus');
  await page.check('#set-break');
  await page.selectOption('#set-break-every', '25');
  await page.evaluate(longDay, 20);
  assert.equal(await page.textContent('#mode-note'), '', 'not after 20 minutes');
  await page.evaluate(() => window.__ergopets.breaks.reset());
  await page.evaluate(longDay, 30);
  assert.equal(await page.textContent('#mode-note'), 'Time for a break? You’ve worked for about 25 minutes.');
  await ctx.close();
});

test('Store: a finished focus session says so and offers a break', async () => {
  const { page, ctx } = await open({ ...PLAIN, storage: { ...PLAIN.storage, settings: { scene: 'day', breakNudge: true } } });
  await openView(page, 'modes');
  await page.selectOption('#mode-minutes', '5');
  await page.click('[data-mode="focus"]');
  await page.evaluate(() => { window.__ergopets.state.mode.until = Date.now() - 1; window.__ergopets.wellbeingTick(); });
  assert.equal(await page.textContent('#mode-note'), 'Time for a break. You focused for 5 minutes.');
  assert.match(await page.textContent('#badge'), /Break time/);
  await page.click('#phone-close');
  await page.click('#badge [data-act="end"]');
  assert.equal(await page.textContent('#mode-note'), '', 'dismissing the break clears the line');
  await ctx.close();
});

test('Store: the pop-out pages stay the Store edition, and the browser page opens', async () => {
  const { page, ctx } = await open(PLAIN);
  await page.click('#leaf');
  await page.focus('#dock-pop');
  await page.keyboard.press('ArrowDown');
  await page.click('#pop-browser');
  const url = await page.evaluate(() => window.__browserUrl);
  assert.match(url, /\?popout=browser&ch=store#pets=/);
  await page.goto('about:blank');
  await page.goto(url);
  await page.waitForSelector('body[data-ready="true"]');
  assert.equal(new URL(page.url()).hash, '', 'the pets are unpacked and cleared from the address');
  assert.ok(await page.isHidden('#welcome'));
  assert.equal(await page.locator('[data-premium]').count(), 0);
  await ctx.close();
});

test('the ordinary edition has no welcome and keeps its Premium labels', async () => {
  const { page, ctx } = await open();
  assert.ok(await page.isHidden('#welcome'));
  assert.equal(await page.locator('#view-home .lock').count(), 2);
  await ctx.close();
});
