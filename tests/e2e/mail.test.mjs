// End-to-end tests of the letter page, served with the same security headers as the live site.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { chromium } from 'playwright-core';
import { serve } from '../../tools/serve.mjs';
import { buildSite } from '../../tools/build_site.mjs';
import { encodeLetter, decodeLetter, findCode } from '../../src/engine/letter.js';

const CHROME = process.env.CHROME_PATH || '/usr/bin/google-chrome';
const SHOTS = path.join(import.meta.dirname, '..', '..', 'docs', 'preview', 'pet-mail');
const data = JSON.parse(fs.readFileSync(new URL('../../src/assets/pets.json', import.meta.url), 'utf8'));
const mochi = { id: 'cabc1', custom: true, animal: 'cat', name: 'Mochi', colours: { coat: '#F6F0E8', ears: '#5A4A4E', chest: '#FFFFFF' } };
const letter = { note: 'You found the missing cents. I owe you a coffee.', from: 'Sam', date: '2027-01-08', pet: mochi };
let server, browser, base, out, csp;

test.before(async () => {
  out = buildSite(fs.mkdtempSync(path.join(os.tmpdir(), 'ergopets-mail-')));
  csp = fs.readFileSync(path.join(out, '_headers'), 'utf8').match(/^\/mail\r?\n\s+Content-Security-Policy: (.+?)\r?$/m)[1];
  server = await serve(0, out);
  base = `http://127.0.0.1:${server.address().port}`;
  browser = await chromium.launch({ executablePath: CHROME, args: ['--no-sandbox', '--disable-background-networking'] });
});
test.after(async () => { await browser?.close(); server?.close(); fs.rmSync(out, { recursive: true, force: true }); });

async function open(code, { width = 1280, height = 844, clipboard = true, ...options } = {}) {
  const ctx = await browser.newContext({ viewport: { width, height }, ...options });
  if (clipboard) await ctx.grantPermissions(['clipboard-read', 'clipboard-write'], { origin: base });
  const page = await ctx.newPage();
  const errors = [], asked = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  page.on('console', (m) => { if (m.type() === 'error' && !/ERR_FAILED/.test(m.text())) errors.push(m.text()); });
  page.on('request', (r) => asked.push(r.url() + (r.postData() || '')));
  await page.route('https://fonts.googleapis.com/**', (r) => r.abort());
  await page.route('**/mail.html*', async (r) => { const res = await r.fetch(); r.fulfill({ response: res, headers: { ...res.headers(), 'content-security-policy': csp } }); });
  await page.goto(`${base}/mail.html#${code}`);
  await page.waitForSelector('body[data-ready="true"]');
  return { page, ctx, errors, asked };
}
const copied = (page) => page.evaluate(() => navigator.clipboard.readText());

test('the pet walks in, a pat opens the letter, and the answer goes home with the pats', async () => {
  const { page, ctx, errors, asked } = await open(encodeLetter(letter));
  assert.equal(await page.textContent('#arrive-title'), 'Mochi has a letter for you');
  assert.ok(await page.isHidden('#letter'), 'the letter stays shut until the postage is paid');
  assert.ok(await page.isHidden('#get'));
  await page.waitForFunction(() => !document.getElementById('star').classList.contains('coming'));
  await page.screenshot({ path: path.join(SHOTS, 'web-arrive.png') });
  await page.click('#star');
  assert.equal(await page.textContent('#note'), letter.note);
  assert.match(await page.textContent('#mark'), /Paid\n.*8/);
  assert.match(await page.textContent('#get'), /Mochi lives in Sam’s Excel.*Sam made Mochi\. Making your own is coming with ErgoPets Premium/s);
  await page.click('#pat');
  await page.click('#star');
  await page.screenshot({ path: path.join(SHOTS, 'web-letter.png') });

  await page.click('#write');
  assert.equal(await page.textContent('#left'), '140 letters left');
  await page.fill('#back', 'Coffee accepted. Mochi can come too.');
  await page.fill('#me', 'Priya');
  await page.screenshot({ path: path.join(SHOTS, 'web-reply.png') });
  await page.click('#hand');
  await page.click('#copy');
  await page.waitForSelector('#star.leaving');
  await page.screenshot({ path: path.join(SHOTS, 'web-heading-home.png') });
  const text = await copied(page);
  assert.match(text, /^Mochi is back with a letter: https:\/\/ergopets\.app\/mail#/);
  const answer = decodeLetter(findCode(text), data);
  assert.deepEqual([answer.note, answer.from, answer.pats, answer.pet.id, answer.pet.colours], ['Coffee accepted. Mochi can come too.', 'Priya', 3, 'cabc1', mochi.colours]);

  const secret = [encodeLetter(letter), 'missing', 'Coffee', 'Priya'];
  for (const url of asked) for (const s of secret) assert.ok(!url.split('#')[0].includes(s), `a letter left the page: ${url}`);
  assert.deepEqual(asked.filter((u) => !u.startsWith(base) && !u.startsWith('https://fonts.googleapis.com')), []);
  assert.deepEqual(errors, []);
  await ctx.close();
});

test('opening the answer says how many pats the pet got', async () => {
  const { page, ctx, errors } = await open(encodeLetter({ ...letter, from: 'Priya', pats: 1 }));
  assert.equal(await page.textContent('#arrive-title'), 'Mochi is back with a letter');
  await page.click('#open');
  assert.equal(await page.textContent('#pats'), 'Priya gave Mochi 1 pat.');
  await page.click('#invite');
  assert.match(await copied(page), /^https:\/\/ergopets\.app\/mail#/);
  assert.deepEqual(errors, []);
  await ctx.close();
});

test('a damaged link says so kindly', async () => {
  for (const code of ['', 'abc', encodeLetter(letter).slice(0, -20)]) {
    const { page, ctx, errors } = await open(code);
    assert.ok(await page.isVisible('#lost-title'), code);
    assert.ok(await page.isHidden('#star'));
    assert.deepEqual(errors, []);
    await ctx.close();
  }
});

test('a note that looks like code or a link stays plain text', async () => {
  const note = '<img src=x onerror=alert(1)> https://example.com';
  const { page, ctx, errors } = await open(encodeLetter({ ...letter, note, from: '<b>Sam</b>', pet: { ...mochi, name: '<i>M</i>' } }));
  await page.click('#open');
  assert.equal(await page.textContent('#note'), note);
  assert.equal(await page.locator('#hero img, #hero b, #hero i, #note a').count(), 0);
  assert.deepEqual(errors, []);
  await ctx.close();
});

test('on a phone, with the longest words, nothing spills sideways', async () => {
  const long = { ...letter, note: 'W'.repeat(140), from: 'W'.repeat(24), pet: { ...mochi, name: 'W'.repeat(16) }, pats: 999 };
  for (const [name, l] of [['phone', letter], ['long', long]]) {
    const { page, ctx } = await open(encodeLetter(l), { width: 390 });
    const fits = async (step) => assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), `${name} ${step}`);
    await fits('arrive');
    await page.click('#open');
    await page.waitForTimeout(600);
    await fits('open');
    if (name === 'phone') await page.screenshot({ path: path.join(SHOTS, 'web-letter-phone.png'), fullPage: true });
    await page.click('#write');
    await fits('reply');
    await page.fill('#back', 'ok');
    await page.click('#hand');
    await fits('sent');
    await ctx.close();
  }
});

test('with reduced motion the pet is simply there, and the keyboard is enough', async () => {
  const { page, ctx, errors } = await open(encodeLetter(letter), { reducedMotion: 'reduce' });
  assert.equal(await page.locator('.coming').count(), 0);
  await page.focus('#open');
  await page.keyboard.press('Enter');
  assert.ok(await page.isVisible('#note'));
  await page.focus('#write');
  await page.keyboard.press('Enter');
  await page.keyboard.type('Thanks');
  await page.keyboard.press('Tab');
  await page.keyboard.press('Enter');
  assert.ok(await page.isVisible('#copy'));
  assert.deepEqual(errors, []);
  await ctx.close();
});

test('if copying is blocked, the link is selected to copy by hand', async () => {
  const { page, ctx } = await open(encodeLetter(letter));
  await page.evaluate(() => { navigator.clipboard.writeText = () => Promise.reject(new Error('blocked')); document.execCommand = () => false; });
  await page.click('#open');
  await page.click('#write');
  await page.fill('#back', '   ');
  await page.click('#hand');
  assert.ok(await page.isHidden('#link'), 'an empty letter isn’t sent');
  await page.fill('#back', 'Hi');
  await page.click('#hand');
  await page.click('#copy');
  assert.equal(await page.textContent('#copied'), 'Press Ctrl+C to copy it.');
  assert.ok(await page.evaluate(() => { const l = document.getElementById('link'); return l.selectionEnd - l.selectionStart === l.value.length; }));
  await ctx.close();
});
