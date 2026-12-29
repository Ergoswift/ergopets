// End-to-end tests of the ErgoPets pane in headless Chrome with a mocked Office.js.
import test from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import { open, app, phone, tick, openView, mixOf, hour, SHOTS, DAY } from './pane-helpers.mjs';

test('the whole pane is the yard: pets drawn, chip and leaf button shown, no errors', async () => {
  const { page, ctx, errors } = await open();
  assert.equal(await page.evaluate(() => window.__ergopets.mode), 'excel');
  const box = await page.evaluate(() => {
    const c = document.getElementById('yard').getBoundingClientRect();
    return { w: c.width, h: c.height, vw: innerWidth, vh: innerHeight };
  });
  assert.equal(box.w, box.vw);
  assert.equal(box.h, box.vh);
  assert.ok(await page.isVisible('#chip'));
  assert.ok(await page.isVisible('#leaf'));
  assert.ok(await page.isHidden('#phone'));
  await page.waitForTimeout(400);
  await page.screenshot({ path: path.join(SHOTS, 'pane-day.png') });
  assert.deepEqual(errors, []);
  await ctx.close();
});

test('never reads values, ranges or details, and never writes to the workbook', async () => {
  const { page, ctx } = await open();
  await page.evaluate(() => { window.__mock.fireChange(); window.__mock.fireSelect('Sheet1!$B$7'); });
  await page.waitForTimeout(100);
  const log = await page.evaluate(() => window.__mock.log);
  const allowed = new Set(['context.workbook', 'workbook.worksheets', 'worksheets.onChanged', 'worksheets.onSelectionChanged', 'context.sync', 'selectEvent.address']);
  const extra = log.filter((k) => !allowed.has(k));
  assert.deepEqual(extra, [], `unexpected Excel access: ${extra.join(', ')}`);
  await ctx.close();
});

test('nap from the PetPhone, then an edit wakes everyone with a ! emote', async () => {
  const { page, ctx } = await open();
  await phone(page);
  await page.click('#act-nap');
  assert.ok(await page.isHidden('#phone'), 'actions close the phone');
  assert.ok(await page.evaluate(() => window.__ergopets.yard.pets.every((p) => p.state === 'sleep')));
  await page.evaluate(() => window.__mock.fireChange());
  const st = await page.evaluate(() => window.__ergopets.yard.pets.map((p) => [p.state, p.emote?.type]));
  assert.ok(st.every(([s, e]) => s !== 'sleep' && e === '!'));
  await ctx.close();
});

test('a selection change sends a pet to the edge with a ? emote, and no words', async () => {
  const { page, ctx } = await open();
  await page.evaluate(() => { for (const p of window.__ergopets.yard.pets) { p.x = 30; p.plan = []; p.state = 'idle'; } });
  await page.evaluate(() => window.__mock.fireSelect('Sheet1!$B$7'));
  await tick(page, 3000);
  const emotes = await page.evaluate(() => window.__ergopets.yard.pets.map((p) => p.emote?.type).filter(Boolean));
  assert.deepEqual(emotes, ['?']);
  assert.equal(await page.$('.bubble'), null);
  await ctx.close();
});

test('clicking a pet pets it: "+1 pat" pop-up with its own sound, count saved', async () => {
  const { page, ctx } = await open();
  await page.evaluate(() => { const y = window.__ergopets.yard; y.paused = true; });
  const pos = await page.evaluate(() => {
    const y = window.__ergopets.yard;
    for (const q of y.pets) { q.surface = 'ground'; q.y = y.groundY; q.x = 20; q.plan = []; q.state = 'idle'; } // everyone else out of the way
    const p = y.pets.find((q) => q.id === 'miso');
    p.x = Math.round(y.width * 0.6); // clear of the bowl and the leaf button
    const [cx, cy] = y.centre(p);
    const k = document.getElementById('yard').getBoundingClientRect().width / document.getElementById('yard').width;
    return { x: cx * k, y: cy * k };
  });
  await page.mouse.click(pos.x, pos.y);
  const pop = await page.waitForSelector('.pop');
  assert.equal(await pop.textContent(), 'Mew! +1 pat');
  assert.equal(await page.evaluate(() => JSON.parse(localStorage.getItem('ergopets.v1')).stats.petCount), 1);
  await ctx.close();
});

test('ball and treats from the PetPhone', async () => {
  const { page, ctx } = await open();
  await phone(page);
  await page.click('#act-ball');
  assert.ok(await page.evaluate(() => !!window.__ergopets.yard.ball));
  await phone(page);
  await page.click('#act-treat');
  assert.ok(await page.evaluate(() => window.__ergopets.yard.pets.every((p) => p.state === 'happy')));
  await ctx.close();
});

test('PetPhone opens and closes; back and Escape work', async () => {
  const { page, ctx } = await open();
  await phone(page);
  assert.equal(await page.getAttribute('#leaf', 'aria-expanded'), 'true');
  await page.waitForTimeout(300);
  await page.screenshot({ path: path.join(SHOTS, 'pane-phone.png') });
  await app(page, 'settings');
  assert.equal(await page.textContent('#phone-title'), 'Settings');
  await page.click('#phone-back');
  assert.equal(await page.textContent('#phone-title'), 'PetPhone');
  await page.keyboard.press('Escape');
  assert.ok(await page.isHidden('#phone'));
  await ctx.close();
});

test('My pets: lists the cast with birthdays and toggles pets in and out', async () => {
  const { page, ctx } = await open();
  await phone(page);
  await app(page, 'pets');
  const names = await page.$$eval('#pet-list li div', (els) => els.map((e) => e.textContent));
  assert.deepEqual(names, ['Swifty Rick', 'Miso', 'Biscuit', 'Capy', 'Pickle']);
  assert.match(await page.textContent('#pet-list li[data-pet="capy"] .sub'), /Birthday/);
  await page.click('#pet-list li[data-pet="frog"]');
  assert.ok(await page.evaluate(() => window.__ergopets.yard.pets.some((p) => p.id === 'frog')));
  await page.click('#pet-list li[data-pet="biscuit"]');
  assert.equal(await page.evaluate(() => window.__ergopets.state.yard.length), 4);
  await page.click('#pet-list li[data-pet="biscuit"]');
  await page.click('#pet-list li[data-pet="frog"]');
  assert.ok(await page.evaluate(() => !window.__ergopets.yard.pets.some((p) => p.id === 'frog')));
  await ctx.close();
});

test('the yard holds at most 4 pets', async () => {
  const { page, ctx } = await open();
  await phone(page);
  await app(page, 'pets');
  await page.click('#pet-list li[data-pet="biscuit"]');
  await page.click('#pet-list li[data-pet="frog"]');
  assert.equal(await page.evaluate(() => window.__ergopets.state.yard.length), 4);
  assert.match(await page.textContent('#pets-msg'), /fits 4/);
  await ctx.close();
});

test('Make a pet is shown as Premium: no maker, and pets made earlier are kept', async () => {
  const { page, ctx, errors } = await open({ storage: { ...DAY, yard: ['cmade'],
    custom: [{ id: 'cmade', name: 'Mochi', animal: 'cat', colours: { coat: '#FFFFFF', ears: '#F48FA0', chest: '#FFFFFF' } }] } });
  await phone(page);
  assert.equal(await page.isVisible('[data-open="maker"] .lock[aria-label="Premium"]'), true);
  await app(page, 'maker');
  assert.match(await page.textContent('#view-maker'), /coming with ErgoPets Premium/);
  assert.equal(await page.locator('#view-maker').locator('button, input').count(), 0);
  assert.equal(await page.isVisible('#maker-kept'), true);
  await page.screenshot({ path: path.join(SHOTS, 'pane-maker.png') });
  await page.click('#phone-back');
  await app(page, 'pets');
  assert.equal(await page.getAttribute('#pet-list li[data-pet="cmade"]', 'aria-checked'), 'true');
  assert.deepEqual(errors, []);
  await ctx.close();
});

test('Wardrobe: free items equip; earned, seasonal and birthday rules hold', async () => {
  const storage = { ...DAY, stats: { petCount: 150, bestStreak: 9, streak: 9, lastVisit: null },
    custom: [{ id: 'cmade', name: 'Mochi', animal: 'cat', colours: { coat: '#FFFFFF', ears: '#F48FA0', chest: '#FFFFFF' } }],
    birthdays: { cmade: `2020-${String(new Date().getMonth() + 1).padStart(2, '0')}-${String(new Date().getDate()).padStart(2, '0')}` } };
  const { page, ctx, errors } = await open({ storage });
  await phone(page);
  await app(page, 'wardrobe');
  await page.selectOption('#wardrobe-pet', 'swifty');
  await page.click('#acc-list li[data-acc="flower"]');
  assert.equal(await page.evaluate(() => window.__ergopets.state.equipped.swifty.head), 'flower');
  assert.equal(await page.getAttribute('#acc-list li[data-acc="shades"]', 'aria-disabled'), 'false');
  assert.equal(await page.getAttribute('#acc-list li[data-acc="scarf"]', 'aria-disabled'), 'false');
  assert.equal(await page.getAttribute('#acc-list li[data-acc="party-hat"]', 'aria-disabled'), 'true');
  await page.selectOption('#wardrobe-pet', 'cmade');
  assert.equal(await page.getAttribute('#acc-list li[data-acc="party-hat"]', 'aria-disabled'), 'false', 'party hat on Mochi’s birthday');
  assert.match(await page.textContent('#chip-note'), /Happy birthday, Mochi!/);
  await page.screenshot({ path: path.join(SHOTS, 'pane-wardrobe.png') });
  assert.deepEqual(errors, []);
  await ctx.close();
});

test('fresh install: shades and scarf are locked with a reason', async () => {
  const { page, ctx } = await open();
  await phone(page);
  await app(page, 'wardrobe');
  assert.equal(await page.getAttribute('#acc-list li[data-acc="shades"]', 'aria-disabled'), 'true');
  assert.match(await page.textContent('#acc-list li[data-acc="shades"] .sub'), /7 days in a row/);
  await page.click('#acc-list li[data-acc="shades"]', { force: true });
  assert.equal(await page.evaluate(() => window.__ergopets.state.equipped.swifty?.eyes), undefined);
  await ctx.close();
});

test('the top bar and open phone are perches; a cat climbs the wall to the chip', async () => {
  const { page, ctx } = await open({ storage: { ...DAY, settings: { scene: 'day', reactions: false } } });
  const ids = await page.evaluate(() => window.__ergopets.yard.perches.map((q) => q.id));
  assert.deepEqual(ids, ['chip']);
  await phone(page);
  await page.waitForTimeout(50);
  assert.ok(await page.evaluate(() => window.__ergopets.yard.perches.some((q) => q.id === 'phone')));
  await page.click('#phone-close');
  const result = await page.evaluate(() => {
    const y = window.__ergopets.yard;
    const p = y.pets.find((q) => q.id === 'miso');
    const chip = y.perch('chip');
    y.go(p, y.route(p, 'chip', (chip.x0 + chip.x1) / 2));
    const seen = new Set();
    for (let i = 0; i < 4000 && p.surface !== 'chip'; i++) { y.update(20); for (const q of y.pets) if (q !== p) q.state = 'idle'; seen.add(p.surface); }
    return { surface: p.surface, walls: [...seen].filter((s) => s.startsWith('wall')) };
  });
  assert.equal(result.surface, 'chip');
  assert.deepEqual(result.walls, ['wallL']);
  // freeze one pet halfway up the right wall for the screenshot
  await page.evaluate(() => {
    const y = window.__ergopets.yard;
    y.paused = true;
    const s = y.pets.find((q) => q.id === 'capy');
    s.x = y.width / 2;
    const sw = y.pets.find((q) => q.id === 'swifty');
    sw.surface = 'wallR'; sw.x = y.width; sw.y = y.groundY - 60; sw.dir = -1; sw.state = 'climb'; sw.anim = 'walk';
  });
  await page.waitForTimeout(200);
  await page.screenshot({ path: path.join(SHOTS, 'pane-climb.png') });
  await ctx.close();
});

test('night scenery after dark, with dark UI; day scenery by day', async () => {
  const clear = { properties: { timeseries: [hour(0, 'clearsky_night', 15)] } };
  const { page, ctx } = await open({ storage: { settings: { scene: 'night' } }, relayReply: clear });
  await page.waitForFunction(() => window.__ergopets.weather);
  assert.equal(await page.evaluate(() => window.__ergopets.theme), 'night');
  assert.ok(await page.evaluate(() => document.body.classList.contains('theme-dark')));
  await page.waitForTimeout(300);
  await page.screenshot({ path: path.join(SHOTS, 'pane-night.png') });
  await phone(page);
  await page.waitForTimeout(300);
  assert.match(await page.innerHTML('#chip-icon'), /F4E9C8/, 'the moon at night');
  await page.screenshot({ path: path.join(SHOTS, 'pane-night-phone.png') });
  await ctx.close();
  const d = await open();
  assert.equal(await d.page.evaluate(() => window.__ergopets.theme), 'day');
  assert.ok(await d.page.evaluate(() => document.body.classList.contains('theme-light')));
  await d.ctx.close();
});

test('“follow the clock” picks day or night from the local time', async () => {
  const { page, ctx } = await open({ storage: { settings: { scene: 'auto' } } });
  const [theme, hour] = await page.evaluate(() => [window.__ergopets.theme, new Date().getHours()]);
  assert.equal(theme, hour >= 6 && hour < 18 ? 'day' : 'night');
  await ctx.close();
});

test('Office in dark mode gives the UI dark colours even in daytime scenery', async () => {
  const { page, ctx } = await open({ prelude: 'window.__MOCK_THEME__ = "#1F1F1F";' });
  assert.equal(await page.evaluate(() => window.__ergopets.theme), 'day');
  assert.ok(await page.evaluate(() => document.body.classList.contains('theme-dark')));
  await ctx.close();
});

test('settings persist across a reload', async () => {
  const { page, ctx } = await open();
  await phone(page);
  await app(page, 'settings');
  await page.uncheck('#set-reactions');
  await page.check('#set-break');
  await page.uncheck('#set-climb');
  await page.selectOption('#set-sleep', '300000');
  await page.selectOption('#set-scene', 'night');
  await page.selectOption('#set-size', '2');
  await page.reload();
  await page.waitForSelector('body[data-ready="true"]');
  const s = await page.evaluate(() => window.__ergopets.state.settings);
  assert.equal(s.reactions, false);
  assert.equal(s.breakNudge, true);
  assert.equal(s.climbing, false);
  assert.equal(s.sleepAfterMs, 300000);
  assert.equal(s.scene, 'night');
  assert.equal(s.petSize, 2);
  assert.equal(await page.evaluate(() => window.__ergopets.yard.settings.climbing), false);
  const ratio = await page.evaluate(() => innerWidth / document.getElementById('yard').width);
  assert.ok(Math.abs(ratio - 2) < 0.1, `big pets double the pixel size (got ${ratio})`);
  await ctx.close();
});

test('reset needs two clicks', async () => {
  const { page, ctx } = await open({ storage: { ...DAY, stats: { petCount: 42 } } });
  await phone(page);
  await app(page, 'settings');
  await page.click('#set-reset');
  assert.equal(await page.evaluate(() => window.__ergopets.state.stats.petCount), 42);
  await Promise.all([page.waitForNavigation(), page.click('#set-reset')]);
  await page.waitForSelector('body[data-ready="true"]');
  assert.equal(await page.evaluate(() => window.__ergopets.state.stats.petCount), 0);
  await ctx.close();
});

test('outside Excel it runs as a demo with a note', async () => {
  const { page, ctx, errors } = await open({ office: false });
  assert.equal(await page.evaluate(() => window.__ergopets.mode), 'browser');
  assert.match(await page.textContent('#mode-note'), /Demo mode/);
  assert.deepEqual(errors, []);
  await ctx.close();
});

test('old Excel without the events API: reactions note, no crash', async () => {
  const { page, ctx, errors } = await open({ prelude: 'window.__MOCK_SUPPORTED__ = false;' });
  assert.equal(await page.evaluate(() => window.__ergopets.mode), 'excel-no-events');
  assert.deepEqual(errors, []);
  await ctx.close();
});

test('a resized pane keeps every pet inside', async () => {
  const { page, ctx } = await open({ width: 520, height: 800 });
  await page.setViewportSize({ width: 300, height: 500 });
  await page.waitForTimeout(200);
  const ok = await page.evaluate(() => {
    const y = window.__ergopets.yard;
    return y.pets.every((p) => p.x >= 0 && p.x <= y.width && p.y <= y.groundY);
  });
  assert.ok(ok);
  await ctx.close();
});

test('live weather comes only from our relay, for the time-zone city, and shows in the chip and card', async () => {
  const { page, ctx, external, relayCalls } = await open();
  await page.waitForFunction(() => window.__ergopets.weather);
  assert.deepEqual(external, [], 'nothing goes straight to MET or Open-Meteo');
  assert.equal(relayCalls.length, 1);
  assert.match(relayCalls[0], /^https:\/\/ergopets-weather\.d-moriarty\.workers\.dev\/forecast\?lat=-?\d+(\.\d)?&lon=-?\d+(\.\d)?$/);
  assert.equal(await page.evaluate(() => window.__ergopets.weather.kind), 'rain');
  await page.click('#chip-icon');
  assert.match(await page.textContent('#weather-card'), /Rain.*from your time zone.*MET Norway/s);
  await page.mouse.click(200, 300);
  assert.ok(await page.isHidden('#weather-card'), 'clicking elsewhere closes it');
  await page.reload();
  await page.waitForFunction(() => window.__ergopets?.weather);
  assert.equal(relayCalls.length, 1, 'served from the 3-hour cache after a reload');
  await ctx.close();
});

test('weather switched off: no requests, the card says how to turn it on', async () => {
  const { page, ctx, relayCalls } = await open({ storage: { settings: { scene: 'day', weather: false } } });
  await page.waitForTimeout(400);
  assert.equal(relayCalls.length, 0);
  await page.click('#chip-icon');
  assert.match(await page.textContent('#weather-card'), /Local weather is off/);
  await ctx.close();
});

test('relay down: the yard carries on without weather', async () => {
  const { page, ctx, errors } = await open({ relayReply: { nope: true } });
  await page.waitForTimeout(500);
  assert.equal(await page.evaluate(() => window.__ergopets.weather), null);
  assert.deepEqual(errors, []);
  await ctx.close();
});

for (const kind of ['rain', 'snow', 'partly', 'storm', 'fog']) {
  test(`weather in the yard: ${kind}`, async () => {
    const { page, ctx, errors } = await open({ query: `?weather=${kind}` });
    await page.waitForTimeout(700);
    assert.equal(await page.evaluate(() => window.__ergopets.weather.kind), kind);
    await page.click('#chip-icon');
    await page.waitForTimeout(250);
    const text = await page.textContent('#weather-card');
    assert.match(text, /High .*Low .*Rain/);
    await page.screenshot({ path: path.join(SHOTS, `pane-weather-${kind}.png`) });
    assert.deepEqual(errors, []);
    await ctx.close();
  });
}

test('tapping the bowl fills it and rings it; the pets come and eat', async () => {
  const { page, ctx } = await open({ storage: { ...DAY, settings: { scene: 'day', reactions: false } } });
  const pt = await page.evaluate(() => {
    const r = window.__ergopets.bowlRect();
    const k = document.getElementById('yard').getBoundingClientRect().width / document.getElementById('yard').width;
    for (const p of window.__ergopets.yard.pets) { p.x = window.__ergopets.yard.width - 20; p.plan = []; p.state = 'idle'; p.surface = 'ground'; p.y = window.__ergopets.yard.groundY; }
    return { x: (r.x + r.w / 2) * k, y: (r.y + r.h / 2) * k };
  });
  await page.mouse.click(pt.x, pt.y);
  assert.equal(await page.textContent('.pop'), 'Bowl filled');
  assert.equal(await page.evaluate(() => window.__ergopets.yard.bowl.food), 4);
  await page.waitForTimeout(150);
  await page.screenshot({ path: path.join(SHOTS, 'pane-bowl.png') });
  await tick(page, 30000); // Capy is a slow walker
  const food = await page.evaluate(() => window.__ergopets.yard.bowl.food);
  assert.equal(food, 1, 'three pets each ate a serving');
  await ctx.close();
});

// ------------------------------------------------------------------ modes, breaks, sounds

test('Modes: choosing Focus settles the pets, shows on the chip and survives a reload', async () => {
  const { page, ctx, errors } = await open();
  await openView(page, 'modes');
  await page.click('[data-mode="focus"]');
  assert.equal(await page.getAttribute('[data-mode="focus"]', 'aria-checked'), 'true');
  assert.equal(await page.textContent('#chip-note'), 'Focus');
  assert.equal(await mixOf(page), null, 'silent unless asked for');
  await page.selectOption('#mode-minutes', '25');
  assert.match(await page.textContent('#chip-note'), /^Focus until \d/);
  await page.screenshot({ path: path.join(SHOTS, 'pane-modes.png') });
  await page.click('#phone-close');
  await tick(page, 30000);
  assert.ok(await page.evaluate(() => window.__ergopets.yard.pets.every((p) => p.state === 'idle' && p.surface === 'ground')));
  await page.reload();
  await page.waitForSelector('body[data-ready="true"]');
  assert.equal(await page.evaluate(() => window.__ergopets.yard.mode), 'focus');
  assert.deepEqual(errors, []);
  await ctx.close();
});

test('Modes: a finished timer returns to the ordinary yard and fades only its own sounds', async () => {
  const { page, ctx } = await open();
  await openView(page, 'modes');
  await page.check('#mode-sounds');
  await page.selectOption('#mode-minutes', '15');
  await page.click('[data-mode="focus"]');
  assert.deepEqual(Object.keys(await mixOf(page)).sort(), ['lofi', 'rain']);
  await page.evaluate(() => { window.__ergopets.state.mode.until = Date.now() - 1; window.__ergopets.wellbeingTick(); });
  assert.equal(await page.evaluate(() => window.__ergopets.yard.mode), 'free');
  assert.equal(await page.textContent('#chip-note'), 'Focus time is up');
  assert.equal(await mixOf(page), null);
  await ctx.close();
});

test('Modes: a mode left on overnight is gone in the morning', async () => {
  const { page, ctx } = await open({ storage: { ...DAY, mode: { id: 'focus', minutes: 0, until: null, day: '2020-01-01' } } });
  assert.equal(await page.evaluate(() => window.__ergopets.yard.mode), 'free');
  await ctx.close();
});

test('breaks: off by default; when on, a pet stretches in a lull and the chip says so', async () => {
  const longDay = () => { const e = window.__ergopets, now = Date.now(); e.breaks.activity(now - 60 * 60000); for (let t = 59; t > 1; t--) e.breaks.activity(now - t * 60000); e.breaks.activity(now - 25000); e.wellbeingTick(); };
  const off = await open();
  await off.page.evaluate(longDay);
  assert.ok(await off.page.evaluate(() => window.__ergopets.yard.pets.every((p) => p.state !== 'stretch')));
  await off.ctx.close();
  const { page, ctx } = await open({ storage: { settings: { scene: 'day', breakNudge: true } } });
  await page.evaluate(longDay);
  assert.ok(await page.evaluate(() => window.__ergopets.yard.pets.some((p) => p.state === 'stretch')));
  assert.match(await page.textContent('#chip-note'), /is having a stretch$/);
  await ctx.close();
  // a timed focus session is left alone
  const f = await open({ storage: { settings: { scene: 'day', breakNudge: true } } });
  await f.page.evaluate(() => { const m = window.__ergopets.state.mode; m.id = 'focus'; m.until = Date.now() + 1e6; m.day = new Date().toLocaleDateString('sv'); });
  await f.page.evaluate(longDay);
  assert.ok(await f.page.evaluate(() => window.__ergopets.yard.pets.every((p) => p.state !== 'stretch')));
  await f.ctx.close();
});

test('breaks: the 50 minutes start when they are switched on', async () => {
  const { page, ctx } = await open();
  await page.evaluate(() => { const { breaks } = window.__ergopets, now = Date.now(); for (let t = 60; t > 1; t--) breaks.activity(now - t * 60000); breaks.activity(now - 25000); });
  await openView(page, 'settings');
  await page.check('#set-break');
  await page.waitForTimeout(1200);
  assert.ok(await page.evaluate(() => window.__ergopets.yard.pets.every((p) => p.state !== 'stretch')));
  await ctx.close();
});

test('Premium is visible but quiet: a small lock, nothing to press, no pop-ups', async () => {
  const { page, ctx, errors } = await open();
  await phone(page);
  assert.equal(await page.locator('#view-home .lock[aria-label="Premium"]').count(), 2, 'Make a pet and Breathe');
  await app(page, 'breathe');
  assert.match(await page.textContent('#view-breathe'), /coming with ErgoPets Premium/);
  assert.equal(await page.locator('#view-breathe').locator('button, input, select').count(), 0);
  await page.click('#phone-back');
  await app(page, 'modes');
  assert.deepEqual(await page.locator('#view-modes .locked').allInnerTexts(), ['Energise', 'Unwind']);
  await page.click('#view-modes .locked >> nth=0');
  assert.equal(await page.evaluate(() => window.__ergopets.yard.mode), 'free');
  await page.click('#phone-back');
  await app(page, 'sounds');
  assert.deepEqual(await page.locator('#view-sounds .locked').allInnerTexts(), ['Birds', 'Waves', 'Breeze', 'Fireplace', 'Crickets', 'Soft noise']);
  await page.click('#view-sounds .locked >> nth=1');
  assert.equal(await mixOf(page), null);
  assert.ok(await page.isVisible('#phone'), 'still where you were');
  assert.deepEqual(errors, []);
  await ctx.close();
});

test('Sounds: muted at first; mix, volume and quick stop work and are remembered', async () => {
  const { page, ctx, errors } = await open();
  assert.equal(await mixOf(page), null);
  assert.equal(await page.getAttribute('#dock-sound', 'aria-label'), 'Unmute');
  await openView(page, 'sounds');
  await page.uncheck('#sound-match');
  assert.equal(await mixOf(page), null);
  await page.click('[data-sound="rain"]');
  assert.deepEqual(await mixOf(page), { rain: 0.5, lofi: 0.5 });
  await page.fill('[data-level="rain"]', '80');
  assert.equal((await mixOf(page)).rain, 0.8);
  await page.fill('#sound-volume', '30');
  await page.waitForTimeout(300);
  await page.screenshot({ path: path.join(SHOTS, 'pane-sounds.png') });
  await page.click('#phone-close');
  await page.click('#dock-sound');
  assert.equal(await mixOf(page), null);
  assert.equal(await page.getAttribute('#dock-sound', 'aria-label'), 'Unmute');
  await page.click('#dock-sound');
  assert.deepEqual(await mixOf(page), { rain: 0.8, lofi: 0.5 });
  await page.reload();
  await page.waitForSelector('body[data-ready="true"]');
  assert.equal(await mixOf(page), null, 'every visit starts muted');
  assert.deepEqual(await page.evaluate(() => window.__ergopets.state.sound), { volume: 0.3, match: false, on: { rain: 0.8, lofi: 0.5 } });
  assert.deepEqual(errors, []);
  await ctx.close();
});

test('Sounds: the speaker plays lofi straight away; rain follows the forecast, and tapping it takes over', async () => {
  const { page, ctx, external } = await open();
  await page.waitForFunction(() => window.__ergopets.weather);
  await page.click('#dock-sound');
  assert.deepEqual(await mixOf(page), { rain: 0.6, lofi: 0.5 });
  await openView(page, 'sounds');
  assert.ok(await page.isChecked('#sound-match'));
  assert.match(await page.textContent('#sound-msg'), /^Rain · /);
  await page.click('[data-sound="lofi"]');
  assert.deepEqual(await mixOf(page), { rain: 0.6 });
  assert.ok(await page.isChecked('#sound-match'), 'music sits alongside the weather');
  await page.click('[data-sound="rain"]');
  assert.equal(await page.isChecked('#sound-match'), false);
  assert.equal(await mixOf(page), null, 'nothing left to play');
  await page.click('#sound-play');
  assert.deepEqual(await mixOf(page), { lofi: 0.5 }, 'unmuting always plays something');
  assert.deepEqual(external, []);
  await ctx.close();
});

for (const ids of [['lofi'], ['rain']]) test(`every sound is audible, clean and never clips: ${ids.join(', ')}`, async () => {
  const { page, ctx } = await open();
  const out = await page.evaluate(async (ids) => {
    const { createLayer } = await import('/pane/soundscape.js');
    const { makeRng } = await import('/engine/yard.js');
    const res = {};
    for (const id of ids) {
      const ctx = new OfflineAudioContext(2, 44100 * 24, 44100);
      const t = performance.now();
      const layer = createLayer(ctx, id, ctx.destination, { rng: makeRng(9) });
      const setup = performance.now() - t;
      layer.schedule(0, 24);
      const a = (await ctx.startRendering()).getChannelData(0);
      let sum = 0, peak = 0, jump = 0, dc = 0;
      for (let i = 1; i < a.length; i++) { sum += a[i] * a[i]; dc += a[i]; peak = Math.max(peak, Math.abs(a[i])); jump = Math.max(jump, Math.abs(a[i] - a[i - 1])); }
      res[id] = { rms: Math.sqrt(sum / a.length), peak, jump, dc: Math.abs(dc / a.length), setup: Math.round(setup) };
    }
    return res;
  }, ids);
  if (process.env.SHOW_LEVELS) console.table(out);
  for (const [id, r] of Object.entries(out)) {
    assert.ok(r.rms > 0.004, `${id} is audible (${r.rms})`);
    assert.ok(r.peak < 1, `${id} doesn't clip (${r.peak})`);
    assert.ok(r.dc < 0.01, `${id} is centred (${r.dc})`);
  }
  await ctx.close();
});
