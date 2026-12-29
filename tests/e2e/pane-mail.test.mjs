// End-to-end tests of pet mail in the pane.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { chromium } from 'playwright-core';
import { serve } from '../../tools/serve.mjs';
import { encodeLetter, decodeLetter, findCode, linkFor } from '../../src/engine/letter.js';

const MOCK = fs.readFileSync(path.join(import.meta.dirname, 'office-mock.js'), 'utf8');
const SHOTS = path.join(import.meta.dirname, '..', '..', 'docs', 'preview', 'pet-mail');
const CHROME = process.env.CHROME_PATH || '/usr/bin/google-chrome';
const data = JSON.parse(fs.readFileSync(new URL('../../src/assets/pets.json', import.meta.url), 'utf8'));
const DAY = { settings: { scene: 'day', weather: false } };
const mochi = { id: 'cabc1', custom: true, animal: 'cat', name: 'Mochi', colours: { coat: '#F6F0E8', ears: '#5A4A4E', chest: '#FFFFFF' } };
const today = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
const letter = { note: 'You found the missing cents. I owe you a coffee.', from: 'Sam', date: today(), pet: mochi };
let server, browser, base, origin;

test.before(async () => {
  server = await serve(0);
  origin = `http://127.0.0.1:${server.address().port}`;
  base = `${origin}/pane/taskpane.html`;
  browser = await chromium.launch({ executablePath: CHROME, args: ['--no-sandbox', '--disable-background-networking'] });
});
test.after(async () => { await browser?.close(); server?.close(); });

async function open({ storage = DAY, width = 340, height = 640 } = {}) {
  const ctx = await browser.newContext({ viewport: { width, height } });
  await ctx.grantPermissions(['clipboard-read', 'clipboard-write'], { origin });
  const page = await ctx.newPage();
  const errors = [], asked = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  page.on('console', (m) => { if (m.type() === 'error' && !/Failed to load resource/.test(m.text())) errors.push(m.text()); });
  page.on('request', (r) => { if (!r.url().startsWith(origin)) asked.push(r.url()); });
  await page.route('https://fonts.googleapis.com/**', (r) => r.abort());
  await page.route('https://officeapis.public.onecdn.static.microsoft/**', (r) => r.fulfill({ contentType: 'text/javascript', body: MOCK }));
  await page.addInitScript((s) => { if (!sessionStorage.getItem('seeded')) { localStorage.setItem('ergopets.v1', s); sessionStorage.setItem('seeded', '1'); } }, JSON.stringify(storage));
  await page.goto(base);
  await page.waitForSelector('body[data-ready="true"]');
  return { page, ctx, errors, asked };
}
const mailbox = async (page) => { if (await page.isHidden('#phone')) { await page.click('#leaf'); await page.click('#bar-more'); } await page.click('[data-open="mail"]'); };
const inYard = (page) => page.evaluate(() => window.__ergopets.yard.pets.map((p) => p.id));
/** Run pet mail fast. */
const walk = (page, ms = 12000) => page.evaluate((m) => { for (let t = 0; t < m; t += 50) window.__ergopets.mail.update(50); }, ms);
const saved = (page) => page.evaluate(() => JSON.parse(localStorage.getItem('ergopets.v1')).mail);
const popOut = async (page) => { await page.click('#leaf'); await page.click('#dock-pop'); };
async function letIn(page, l) {
  await mailbox(page);
  await page.click('#mail-got');
  await page.fill('#mail-paste', `Look! ${linkFor(encodeLetter(l))}`);
}

test('write a note, hand it to a pet, copy the link, and the pet is out delivering until it comes back', async () => {
  const { page, ctx, errors, asked } = await open();
  await mailbox(page);
  assert.equal(await page.locator('.carrier').count(), 3, 'the pets in the yard');
  assert.ok(await page.isDisabled('#mail-hand'), 'nothing to send yet');
  await page.click('.carrier[data-pet="miso"]');
  await page.click('#mail-quick button:first-child');
  assert.equal(await page.inputValue('#mail-note'), 'Thank you! You made my day easier.');
  await page.fill('#mail-from', 'Sam');
  await page.screenshot({ path: path.join(SHOTS, 'pane-write.png') });
  await page.click('#mail-hand');
  assert.equal(await page.textContent('#phone-title'), 'Miso is ready');
  assert.equal(await page.textContent('#mail-draft .mail-words'), 'Thank you! You made my day easier.');
  await page.screenshot({ path: path.join(SHOTS, 'pane-ready.png') });
  await page.click('#mail-copy');
  await page.waitForSelector('#view-mail-off:not([hidden])');
  const text = await page.evaluate(() => navigator.clipboard.readText());
  assert.match(text, /^Miso has a letter for you: https:\/\/ergopets\.app\/mail#/);
  assert.equal(await page.getAttribute('#mail-look', 'href'), linkFor(findCode(text)));
  const sent = decodeLetter(findCode(text), data);
  assert.deepEqual([sent.note, sent.from, sent.date, sent.pet.kind, sent.pats], ['Thank you! You made my day easier.', 'Sam', today(), 'miso', null]);
  assert.equal(await page.textContent('#phone-title'), 'Copied. Off Miso goes!');
  await page.click('#mail-done');
  await page.waitForTimeout(500);
  await page.screenshot({ path: path.join(SHOTS, 'pane-off.png') });
  await walk(page);
  assert.ok(!(await inYard(page)).includes('miso'));
  assert.match(await page.textContent('#chip-note'), /Miso’s out delivering/);
  await mailbox(page);
  assert.deepEqual(await page.locator('.carrier').evaluateAll((l) => l.map((b) => b.dataset.pet)), ['swifty', 'capy']);
  assert.equal(await page.inputValue('#mail-from'), 'Sam', 'the name is remembered');
  assert.equal(await page.inputValue('#mail-note'), '');

  await page.reload();
  await page.waitForSelector('body[data-ready="true"]');
  assert.ok(!(await inYard(page)).includes('miso'), 'still out after a restart');
  await page.evaluate(() => { window.__ergopets.state.mail.away[0].until = Date.now() - 1; });
  await walk(page);
  assert.ok((await inYard(page)).includes('miso'), 'and back later');
  assert.deepEqual(asked.filter((u) => !/fonts\.googleapis|officeapis/.test(u)), [], 'nothing is sent anywhere');
  assert.deepEqual(errors, []);
  await ctx.close();
});

test('a colleague’s pet visits with a letter; a pat opens it; the answer goes home with it', async () => {
  const { page, ctx, errors } = await open();
  await letIn(page, letter);
  assert.equal(await page.textContent('#mail-found-text'), 'It’s Mochi, with a letter from Sam');
  await page.screenshot({ path: path.join(SHOTS, 'pane-let-in.png') });
  await page.click('#mail-let');
  assert.ok(await page.isHidden('#phone'));
  assert.equal(await page.textContent('#chip-note'), 'You’ve got mail');
  await walk(page);
  const id = (await inYard(page)).find((x) => x.startsWith('visit-'));
  assert.ok(id);
  await page.waitForSelector('#mail-tag:not([hidden])');
  assert.equal(await page.textContent('#mail-tag'), 'Mochi, visiting from Sam');
  const box = (s) => page.locator(s).boundingBox(), tag = await box('#mail-tag'), leaf = await box('#leaf');
  assert.ok(tag.x >= 8 && tag.x + tag.width <= leaf.x, 'the tag never covers the menu button');
  await page.screenshot({ path: path.join(SHOTS, 'pane-visitor.png') });

  await page.reload();
  await page.waitForSelector('#mail-tag:not([hidden])'); // still waiting after a restart
  await page.focus('#mail-tag');
  await page.keyboard.press('Enter');
  assert.ok(await page.isVisible('#view-mail-letter'));
  assert.equal(await page.textContent('#phone-title'), 'From Sam');
  assert.equal(await page.textContent('#mail-paper .mail-words'), letter.note);
  assert.equal(await page.textContent('#mail-stay'), 'Mochi is staying for the day.');
  await page.waitForTimeout(300);
  await page.screenshot({ path: path.join(SHOTS, 'pane-letter.png') });
  await page.evaluate((v) => window.__ergopets.yard.petPet(v), id);

  await page.click('#mail-answer');
  assert.equal(await page.textContent('#phone-title'), 'Write back to Sam');
  assert.equal(await page.textContent('#mail-hand'), 'Hand it to Mochi');
  await page.fill('#mail-note', 'Coffee accepted.');
  await page.fill('#mail-from', 'Priya');
  await page.click('#mail-hand');
  await page.click('#mail-copy');
  await page.waitForSelector('#view-mail-off:not([hidden])');
  const answer = decodeLetter(findCode(await page.evaluate(() => navigator.clipboard.readText())), data);
  assert.deepEqual([answer.note, answer.from, answer.pats, answer.pet.id], ['Coffee accepted.', 'Priya', 2, 'cabc1']);
  await walk(page);
  assert.deepEqual((await inYard(page)).sort(), ['capy', 'miso', 'swifty']);
  assert.deepEqual((await saved(page)).letters, []);
  assert.deepEqual(errors, []);
  await ctx.close();
});

test('an answer brings your own pet home, not a second one', async () => {
  const { page, ctx, errors } = await open({ storage: { ...DAY, mail: { from: 'Sam', away: [{ id: 'miso', until: Date.now() + 200000 }], letters: [] } } });
  assert.ok(!(await inYard(page)).includes('miso'));
  await letIn(page, { ...letter, from: 'Priya', pats: 3, pet: { id: 'miso', kind: 'miso', name: 'Miso' } });
  await page.click('#mail-let');
  await walk(page);
  assert.deepEqual((await inYard(page)).sort(), ['capy', 'miso', 'swifty']);
  await page.waitForSelector('#mail-tag:not([hidden])');
  assert.equal(await page.textContent('#mail-tag'), 'Miso’s back with a letter');
  await page.click('#mail-tag');
  assert.equal(await page.textContent('#mail-pats'), 'Priya gave Miso 3 pats.');
  assert.ok(await page.isHidden('#mail-stay'));
  await page.waitForTimeout(300);
  await page.screenshot({ path: path.join(SHOTS, 'pane-answer.png') });
  await page.click('#mail-answer');
  assert.equal(await page.textContent('#phone-title'), 'Write back to Priya');
  assert.equal(await page.locator('.carrier').count(), 3);
  assert.deepEqual(errors, []);
  await ctx.close();
});

test('visits last a day; an unread letter waits; the same link twice brings one pet', async () => {
  const { page, ctx, errors } = await open();
  await letIn(page, letter);
  await page.click('#mail-let');
  await walk(page);
  await letIn(page, letter);
  await page.click('#mail-let');
  assert.match(await page.textContent('#mail-bad'), /already in your yard/);
  await page.click('#phone-close');
  await page.evaluate(() => { window.__ergopets.state.mail.letters[0].day = '2020-01-01'; });
  await walk(page);
  assert.equal((await inYard(page)).length, 4, 'unread, so it waits');
  await page.click('#mail-tag');
  await page.click('#phone-close');
  await walk(page);
  assert.equal((await inYard(page)).length, 4, 'read today, so it stays');
  await page.evaluate(() => { window.__ergopets.state.mail.letters[0].day = '2020-01-01'; });
  await walk(page);
  assert.equal((await inYard(page)).length, 3, 'gone home the next day');
  assert.deepEqual(errors, []);
  await ctx.close();
});

test('at most three visitors, and wrong links are turned away kindly', async () => {
  const { page, ctx, errors } = await open();
  await mailbox(page);
  await page.click('#mail-got');
  for (const bad of ['hello', 'https://example.com/mail#abc', 'https://ergopets.app/mail#abc']) {
    await page.fill('#mail-paste', bad);
    assert.match(await page.textContent('#mail-bad'), /doesn’t look like a pet mail link/);
    assert.ok(await page.isDisabled('#mail-let'));
  }
  await page.click('#phone-close');
  for (let i = 0; i < 4; i++) {
    await letIn(page, { ...letter, note: `Note ${i}` });
    await page.click('#mail-let');
    if (i < 3) { assert.ok(await page.isHidden('#phone')); await walk(page); }
  }
  assert.match(await page.textContent('#mail-bad'), /3 visitors already/);
  assert.equal((await inYard(page)).length, 6);
  assert.deepEqual(errors, []);
  await ctx.close();
});

test('a letter full of code is only ever text', async () => {
  const { page, ctx, errors } = await open();
  const note = '<img src=x onerror=alert(1)>';
  await letIn(page, { ...letter, note, from: '<b>Sam</b>', pet: { ...mochi, name: '<i>M</i>' } });
  await page.click('#mail-let');
  await walk(page);
  await page.click('#mail-tag');
  assert.equal(await page.textContent('#mail-paper .mail-words'), note);
  assert.equal(await page.locator('#phone img, #phone .mail-form b, #phone i:not(.dot)').count(), 0);
  assert.deepEqual(errors, []);
  await ctx.close();
});

test('if Excel won’t copy, the link is there to copy by hand, and the pet still goes', async () => {
  const { page, ctx, errors } = await open();
  await page.evaluate(() => { navigator.clipboard.writeText = () => Promise.reject(new Error('blocked')); document.execCommand = () => false; });
  await mailbox(page);
  await page.fill('#mail-note', 'Hi');
  await page.click('#mail-hand');
  await page.click('#mail-copy');
  await page.waitForSelector('#mail-byhand:not([hidden])');
  assert.ok(await page.evaluate(() => { const l = document.getElementById('mail-link'); return document.activeElement === l && l.selectionEnd === l.value.length && l.value.startsWith('https://ergopets.app/mail#'); }));
  assert.equal(await page.textContent('#mail-copy'), 'I’ve copied it');
  await page.click('#mail-copy');
  assert.ok(await page.isVisible('#view-mail-off'));
  assert.deepEqual(errors, []);
  await ctx.close();
});

test('changing your mind keeps the pet at home and the note in the box; long words fit a narrow pane', async () => {
  const { page, ctx, errors } = await open({ width: 300, height: 560 });
  await mailbox(page);
  await page.fill('#mail-note', 'W'.repeat(140));
  await page.fill('#mail-from', 'W'.repeat(24));
  assert.equal(await page.textContent('#mail-left'), '0 letters left');
  await page.click('#mail-hand');
  const fits = () => page.evaluate(() => { const p = document.getElementById('phone'); return p.scrollWidth <= p.clientWidth; });
  assert.ok(await fits(), 'ready');
  await page.click('#phone-back');
  assert.ok(await page.isVisible('#view-mail'), 'back goes to the note');
  assert.equal((await page.inputValue('#mail-note')).length, 140);
  assert.ok(await fits(), 'write');
  await page.click('#phone-close');
  assert.equal((await inYard(page)).length, 3);
  assert.deepEqual(errors, []);
  await ctx.close();
});

test('while the pets are in their own window, their mail is too; it all comes back with them', async () => {
  const { page, ctx, errors } = await open();
  await letIn(page, letter);
  await page.click('#mail-let');
  await walk(page);
  await page.waitForSelector('#mail-tag:not([hidden])');
  const [win] = await Promise.all([ctx.waitForEvent('page'), popOut(page)]);
  await win.waitForSelector('#mail-tag:not([hidden])');
  assert.equal(await win.textContent('#mail-tag'), 'Mochi, visiting from Sam');
  assert.ok(await page.isVisible('#away'));
  await page.waitForSelector('#mail-tag', { state: 'hidden' });
  assert.deepEqual(await inYard(page), [], 'nobody is in two places');
  await win.click('#mail-tag');
  assert.equal(await win.textContent('#mail-paper .mail-words'), letter.note);
  await page.click('#away-home');
  assert.equal((await inYard(page)).length, 4);
  assert.ok((await saved(page)).letters[0].read, 'opened over there, so opened here');
  assert.deepEqual(errors, []);
  await ctx.close();
});

test('a pet with its own markings arrives with them', async () => {
  const { page, ctx, errors } = await open();
  const look = { ears: 'folded', build: 'standard', marks: ['patches'], second: '#E8953F', eyes: 'green' };
  await letIn(page, { ...letter, pet: { ...mochi, look } });
  await page.click('#mail-let');
  await walk(page);
  const pet = await page.evaluate(() => { const m = window.__ergopets.mail; return m.petOf(m.inYard().find((x) => x.startsWith('visit-'))); });
  assert.deepEqual(pet.look, look);
  assert.deepEqual(errors, []);
  await ctx.close();
});
