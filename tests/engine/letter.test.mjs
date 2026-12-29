// Pet mail's letters: what goes in comes out, and nothing a stranger types into a link gets through unchecked.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { encodeLetter, decodeLetter, findCode, linkFor, messageFor, plain, NOTE_MAX } from '../../src/engine/letter.js';

const data = JSON.parse(fs.readFileSync(new URL('../../src/assets/pets.json', import.meta.url), 'utf8'));
const miso = { id: 'miso', kind: 'miso', animal: 'cat', name: 'Miso', custom: false };
const mochi = { id: 'cabc1', custom: true, animal: 'cat', name: 'Mochi', colours: { coat: '#F6F0E8', ears: '#5A4A4E', chest: '#FFFFFF' } };
const letter = { note: 'You found the missing cents. I owe you a coffee.', from: 'Sam', date: '2027-01-08', pet: miso };
const raw = (o) => Buffer.from(typeof o === 'string' ? o : JSON.stringify(o)).toString('base64url');
const good = { v: 1, n: 'Hi', f: 'Sam', d: '2027-01-08', p: { i: 'miso', n: 'Miso', k: 'miso' } };

test('a letter survives the trip, in any language', () => {
  assert.deepEqual(decodeLetter(encodeLetter(letter), data), { ...letter, pats: null });
  for (const note of ['Grüße aus Zürich 🎉', '数字が合いました。ありがとう！', 'شكرا جزيلا', '👩‍👩‍👧 “quoted” & <b>']) {
    assert.equal(decodeLetter(encodeLetter({ ...letter, note }), data).note, note);
  }
});

test('a pet somebody made keeps its colours, and a reply its pats', () => {
  const back = decodeLetter(encodeLetter({ ...letter, pet: mochi, pats: 3 }), data);
  assert.deepEqual(back.pet, { ...mochi, kind: data.recolour.cat.base });
  assert.equal(back.pats, 3);
  const look = { ears: 'folded', build: 'standard', marks: ['patches'], second: '#E8953F', eyes: 'green' };
  assert.deepEqual(decodeLetter(encodeLetter({ ...letter, pet: { ...mochi, look } }), data).pet.look, look);
});

test('the longest letter still makes a link of a sensible length', () => {
  const code = encodeLetter({ ...letter, note: 'é'.repeat(500), pet: mochi });
  assert.equal([...decodeLetter(code, data).note].length, NOTE_MAX);
  assert.ok(linkFor(code).length < 800, String(linkFor(code).length));
});

test('damaged, foreign and booby-trapped links open nothing', () => {
  const bad = {
    empty: '', cut: encodeLetter(letter).slice(0, -9), noise: '%%%', notJson: raw('hello'), aNull: raw('null'), aList: raw('[]'), tooLong: 'A'.repeat(5000),
    version: raw({ ...good, v: 2 }), blankNote: raw({ ...good, n: ' \u202e ' }), noteNotText: raw({ ...good, n: { toString: 1 } }), noPet: raw({ ...good, p: null }),
    unknownPet: raw({ ...good, p: { i: 'x', n: 'X', k: 'dragon' } }), protoPet: raw({ ...good, p: { i: 'x', n: 'X', k: '__proto__' } }), ctorPet: raw({ ...good, p: { i: 'x', n: 'X', a: 'constructor', c: ['#000000', '#000000', '#000000'] } }),
    badColour: raw({ ...good, p: { i: 'x', n: 'X', a: 'cat', c: ['red;background:url(//x)', '#000000', '#000000'] } }), badId: raw({ ...good, p: { ...good.p, i: '"><img>' } }),
    notText: Buffer.from([0xff, 0xfe, 0x7b]).toString('base64url'),
  };
  for (const [name, code] of Object.entries(bad)) assert.equal(decodeLetter(code, data), null, name);
  assert.ok(decodeLetter(raw(good), data), 'the plain one does open');
});

test('text is one tidy line without invisible tricks', () => {
  assert.equal(plain('  a\n\nb\u0000\u202Ec\u200B ', 20), 'a b c');
  assert.equal(plain(42, 20), '');
  const odd = decodeLetter(raw({ ...good, f: '\u202E', d: '2027-99-99', r: -4, p: { ...good.p, n: '', l: 5 } }), data);
  assert.deepEqual([odd.from, odd.date, odd.pats, odd.pet.name], ['a colleague', null, null, 'A pet']);
});

test('the code is found in a link, a whole message and a wrapped email link', () => {
  const code = encodeLetter(letter);
  assert.equal(findCode(linkFor(code)), code);
  assert.equal(findCode(messageFor(letter, code)), code);
  assert.equal(findCode(`https://eur01.safelinks.protection.outlook.com/?url=${encodeURIComponent(linkFor(code))}&data=05%7C02&reserved=0`), code);
  for (const t of ['', 'https://ergopets.app/', 'https://example.com/mail#abc', code]) assert.equal(findCode(t), null, t);
  assert.match(messageFor({ ...letter, pats: 2 }, code), /^Miso is back with a letter: https:/);
});
