// End-to-end tests of playing with the pets, the quick controls, the city and the pop-out window.
import test from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import { open, tick, mixOf, openView, SHOTS, DAY } from './pane-helpers.mjs';

const CALM = { ...DAY, settings: { scene: 'day', reactions: false, events: 0 } };
const popOut = async (page) => { await page.click('#leaf'); await page.click('#dock-pop'); };
const mod = (page, fn, arg) => page.evaluate(fn, arg);
/** Lines the pets up, standing still, and returns where each one is on screen. */
const lineUp = (page) => mod(page, () => {
  const y = window.__ergopets.yard, k = innerWidth / y.width;
  y.pets.forEach((p, i) => { p.surface = 'ground'; p.y = y.groundY; p.x = 150 + i * 45; p.plan = []; y.setState(p, 'idle'); p.next = 1e9; });
  return Object.fromEntries(y.pets.map((p) => { const [a, b] = y.centre(p); return [p.id, { x: a * k, y: b * k }]; }));
});

test('December: everyone has a Santa hat until you say otherwise; July: nobody does', async () => {
  for (const [month, hats] of [[11, true], [6, false]]) {
    const { page, ctx } = await open({ storage: CALM, prelude: `{ const R = Date; const d = new R(2026, ${month}, 10, 11).getTime() - R.now(); window.Date = class extends R { constructor(...a) { if (a.length) super(...a); else super(R.now() + d); } static now() { return R.now() + d; } }; }` });
    assert.equal(await page.textContent('#chip-note'), hats ? 'Santa hats!' : '');
    await openView(page, 'wardrobe');
    await page.selectOption('#wardrobe-pet', 'miso');
    assert.equal(await page.getAttribute('[data-acc="santa-hat"]', 'aria-checked'), String(hats));
    if (hats) {
      for (const id of ['swifty', 'miso', 'capy']) { await page.selectOption('#wardrobe-pet', id); await page.click('[data-acc="santa-hat"]'); assert.equal(await page.getAttribute('[data-acc="santa-hat"]', 'aria-checked'), 'false'); }
      await page.waitForFunction(() => document.getElementById('chip-note').textContent === '');
    }
    await ctx.close();
  }
});

test('hold a pet to pick it up, carry it, put it down; a quick click is still a pat', async () => {
  const { page, ctx, errors } = await open({ storage: CALM });
  const at = await lineUp(page);
  await page.mouse.move(at.miso.x, at.miso.y);
  await page.mouse.down();
  await page.waitForFunction(() => window.__ergopets.yard.pet('miso').state === 'held');
  await page.mouse.move(100, 300, { steps: 6 });
  await page.waitForFunction(() => window.__ergopets.yard.pet('miso').x < 115);
  await page.screenshot({ path: path.join(SHOTS, 'pane-carry.png') });
  await page.mouse.up();
  await page.waitForFunction(() => window.__ergopets.yard.pet('miso').surface !== 'air');
  assert.equal(await mod(page, () => window.__ergopets.state.stats.petCount), 0, 'carrying is not a pat');
  const again = await lineUp(page);
  await page.mouse.click(again.capy.x, again.capy.y);
  assert.equal(await mod(page, () => window.__ergopets.state.stats.petCount), 1);
  assert.deepEqual(errors, []);
  await ctx.close();
});

test('click a ball to kick it, drag it to throw it', async () => {
  const { page, ctx } = await open({ storage: { ...CALM, yard: [] } });
  const place = () => mod(page, () => { const y = window.__ergopets.yard; if (!y.ball) y.tossBall(); Object.assign(y.ball, { x: 200, y: 0, vx: 0, vy: 0, r: 4 }); y.paused = false; const k = innerWidth / y.width; return { x: 200 * k, y: (y.groundY - 4) * k }; });
  let p = await place();
  await page.mouse.click(p.x - 3, p.y);
  let b = await mod(page, () => ({ ...window.__ergopets.yard.ball }));
  assert.ok(b.vx > 0 && (b.vy > 50 || b.y > 0), 'kicked away from the pointer');
  p = await place();
  await page.mouse.move(p.x, p.y);
  await page.mouse.down();
  await page.mouse.move(p.x - 60, p.y - 120, { steps: 5 });
  assert.ok(await mod(page, () => window.__ergopets.yard.ball.held));
  await page.mouse.up();
  b = await mod(page, () => ({ ...window.__ergopets.yard.ball }));
  assert.equal(b.held, false);
  assert.ok(b.vx < 0 && b.y > 60, 'thrown the way the hand was going');
  await ctx.close();
});

test('poops can be tidied and visitors greeted', async () => {
  const { page, ctx } = await open({ storage: { ...CALM, yard: [] } });
  const pts = await mod(page, () => { const y = window.__ergopets.yard, k = innerWidth / y.width; y.poops.push({ x: 200, born: y.now }); y.flyby = { type: 'balloon', dir: 1, x: 150, base: 300, y: 300, v: 0, born: y.now }; return [[200 * k, (y.groundY - 3) * k], [150 * k, 300 * k]]; });
  await page.mouse.click(...pts[0]);
  assert.equal(await mod(page, () => window.__ergopets.yard.poops.length), 0);
  await page.mouse.click(...pts[1]);
  assert.match(await page.textContent('#fx'), /All clean!.*Hello up there!/);
  await ctx.close();
});

test('mode button: click toggles Focus, hover offers the timer and the other way to choose', async () => {
  const { page, ctx, errors } = await open({ storage: { ...DAY, settings: { scene: 'day', events: 0, sleepAfterMs: 1000 } } });
  await page.click('#dock-mode');
  assert.equal(await mod(page, () => window.__ergopets.yard.mode), 'focus');
  await page.mouse.move(300, 440);
  await tick(page, 25000);
  await mod(page, () => { window.__ergopets.state.mode.since = Date.now() - 24.500 * 60000; });
  await page.waitForTimeout(2500);
  await page.screenshot({ path: path.join(SHOTS, 'pane-focus.png') });
  await page.click('#dock-mode');
  assert.equal(await mod(page, () => window.__ergopets.yard.mode), 'free');
  await page.mouse.move(300, 440);
  await page.waitForSelector('#fly-mode', { state: 'hidden' });
  await page.hover('#dock-mode');
  await page.waitForSelector('#fly-mode', { state: 'visible' });
  assert.deepEqual(await page.locator('#fly-mode-list button').allInnerTexts(), ['Just pets', 'Focus']);
  await page.click('[data-fly-mode="focus"]');
  await page.selectOption('#fly-minutes', '50');
  assert.match(await page.textContent('#chip-note'), /^Focus until/);
  assert.equal(await page.getAttribute('#dock-mode', 'aria-label'), 'Stop Focus');
  await page.mouse.move(300, 440);
  await page.waitForSelector('#fly-mode', { state: 'hidden' });
  assert.deepEqual(errors, []);
  await ctx.close();
});

test('speaker menu: hover for volume and sounds; keyboard works too', async () => {
  const { page, ctx } = await open({ storage: CALM });
  await page.waitForFunction(() => window.__ergopets.weather);
  await page.hover('#dock-sound');
  await page.waitForSelector('#fly-sound', { state: 'visible' });
  assert.match(await page.textContent('#fly-sound-msg'), /^Muted · Rain · /);
  assert.equal(await mixOf(page), null, 'hovering makes no noise');
  await page.waitForTimeout(250);
  await page.screenshot({ path: path.join(SHOTS, 'pane-speaker.png') });
  await page.click('[data-fly-sound="rain"]');
  assert.deepEqual(await mixOf(page), { rain: 0.6, lofi: 0.5 }, 'a muted sound in the mix is unmuted, not removed');
  await page.fill('#fly-volume', '20');
  assert.equal(await mod(page, () => window.__ergopets.state.sound.volume), 0.2);
  await page.mouse.move(60, 330);
  await page.waitForSelector('#fly-sound', { state: 'hidden' });
  await page.focus('#dock-mode');
  await page.keyboard.press('ArrowDown');
  assert.ok(await page.isVisible('#fly-mode'));
  await page.keyboard.press('Escape');
  assert.ok(await page.isHidden('#fly-mode'));
  await ctx.close();
});

test('weather card: credit sits behind the i; the city is chosen once and stays through reloads and resets', async () => {
  const { page, ctx, relayCalls, errors } = await open({ storage: CALM });
  await page.waitForFunction(() => window.__ergopets.weather);
  await page.click('#chip-icon');
  assert.ok(await page.isHidden('.w-tip'));
  await page.hover('.w-info button');
  assert.ok(await page.isVisible('.w-tip'));
  assert.match(await page.textContent('.w-tip'), /MET Norway.*CC BY 4\.0/);
  await page.screenshot({ path: path.join(SHOTS, 'pane-weather-credit.png') });
  await page.click('#w-city');
  await page.keyboard.type('hobar');
  assert.equal(await page.textContent('#place-list li'), 'Hobart TAS, Australia');
  await page.keyboard.press('Enter');
  await page.waitForFunction(() => window.__ergopets.weather?.place === 'Hobart');
  assert.match(relayCalls.at(-1), /lat=-42\.9&lon=147\.3$/);
  await page.click('#set-reset');
  await Promise.all([page.waitForNavigation(), page.click('#set-reset')]);
  await page.waitForFunction(() => window.__ergopets?.weather);
  assert.equal(await mod(page, () => window.__ergopets.weather.place), 'Hobart');
  assert.equal(await mod(page, () => window.__ergopets.weather.approx), false);
  assert.deepEqual(errors, []);
  await ctx.close();
});

for (const office of [true, false]) test(`pop-out window ${office ? 'from Excel' : 'from a browser page'}: pets move out, stay in touch and come home`, async () => {
  const { page, ctx, errors } = await open({ office, storage: CALM });
  const [win] = await Promise.all([ctx.waitForEvent('page'), popOut(page)]);
  win.on('pageerror', (e) => errors.push(String(e)));
  await win.waitForSelector('body[data-ready="true"]');
  assert.ok(await page.isVisible('#away'));
  assert.equal(await mod(page, () => window.__ergopets.yard.pets.length), 0, 'they are not in two places');
  assert.deepEqual(await mod(win, () => window.__ergopets.yard.pets.map((p) => p.id)), ['swifty', 'miso', 'capy']);
  assert.ok(await win.isHidden('#mode-note'));
  if (office) {
    await mod(win, () => window.__ergopets.yard.nap());
    await mod(page, () => window.__mock.fireChange());
    await win.waitForFunction(() => window.__ergopets.yard.now - window.__ergopets.yard.lastActivity < 3000 && window.__ergopets.yard.lastActivity > 0);
  }
  await win.click('#dock-mode'); // something changes out there
  await win.waitForTimeout(100);
  await win.screenshot({ path: path.join(SHOTS, 'popout.png') });
  await page.click('#away-home');
  assert.ok(await page.isHidden('#away'));
  assert.equal(await mod(page, () => window.__ergopets.yard.pets.length), 3);
  assert.equal(await mod(page, () => window.__ergopets.yard.mode), 'focus', 'and came back with them');
  // and again, closing the window itself this time
  const [two] = await Promise.all([ctx.waitForEvent('page'), popOut(page)]);
  await two.waitForSelector('body[data-ready="true"]');
  await popOut(two);
  await page.waitForSelector('#away', { state: 'hidden' });
  assert.deepEqual(errors, []);
  await ctx.close();
});

test('in my browser: the pets travel after the #, which is then cleared', async () => {
  const { page, ctx } = await open({ storage: { ...CALM, yard: ['frog'], names: { frog: 'Žofie' } } });
  await page.click('#leaf');
  await page.hover('#dock-pop');
  await page.click('#pop-browser');
  const url = await mod(page, () => window.__browserUrl);
  assert.equal(new URL(url).search, '?popout=browser');
  const tab = await ctx.newPage();
  await tab.goto(url);
  await tab.waitForSelector('body[data-ready="true"]');
  assert.deepEqual(await mod(tab, () => [window.__ergopets.yard.pets.map((p) => p.name), location.hash, window.__ergopets.state.yard]), [['Žofie'], '', ['frog']]);
  assert.match(await tab.getAttribute('#dock-pop', 'aria-label'), /Float on top/);
  await ctx.close();
});

test('the leaf rests below the pets, opens a bar of things to do, and tidies itself away', async () => {
  const { page, ctx, errors } = await open({ storage: CALM });
  const clear = await mod(page, () => { const y = window.__ergopets.yard, k = innerWidth / y.width; return document.getElementById('leaf').getBoundingClientRect().top - y.groundY * k; });
  assert.ok(clear >= 0, `in the grass, under everyone's feet (${clear})`);
  await page.click('#leaf');
  assert.deepEqual(await page.locator('.bar-btn').allInnerTexts(), ['Treat', 'Ball', 'Nap', 'Pop out', 'More']);
  await page.waitForTimeout(200);
  await page.screenshot({ path: path.join(SHOTS, 'pane-bar.png') });
  await page.click('#bar-ball');
  assert.equal(await mod(page, () => window.__ergopets.yard.balls.length), 1);
  assert.ok(await page.isVisible('#bar'), 'stays for another throw');
  await page.mouse.move(80, 300);
  await page.waitForSelector('#bar', { state: 'hidden', timeout: 5000 });
  await page.click('#leaf');
  await page.click('#bar-nap');
  assert.ok(await page.isHidden('#bar'));
  assert.ok(await mod(page, () => window.__ergopets.yard.pets.every((p) => p.state === 'sleep')));
  await page.click('#leaf');
  await page.click('#bar-more');
  await page.keyboard.press('Escape');
  await page.click('#leaf');
  await page.keyboard.press('Escape');
  assert.ok(await page.isHidden('#bar'));
  await page.click('#leaf');
  await page.click('#bar-more');
  assert.equal(await page.textContent('#phone-title'), 'PetPhone');
  assert.deepEqual(errors, []);
  await ctx.close();
});
