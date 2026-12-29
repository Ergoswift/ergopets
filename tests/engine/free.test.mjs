// The free version is published for anyone to read, so no Premium code may ship in it.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { MODES, Yard } from '../../src/engine/yard.js';
import { SOUNDS, MODE_SOUNDS } from '../../src/engine/wellbeing.js';

const ROOT = path.join(import.meta.dirname, '..', '..');
const files = ['src', 'site'].flatMap((d) => fs.readdirSync(path.join(ROOT, d), { recursive: true }).map((f) => path.join(d, f))).filter((f) => /\.(js|mjs|html|css|json)$/.test(f));
const PREMIUM = {
  'other modes': /\b(energise|unwind)\s*:|\brouse\(/,
  'breathing': /breathAt|BREATH_|startBreathing|breathe-(start|list|edit)/,
  'the end-of-day wind-down': /windDown|curledUp|finishAt/,
  'other sounds': /birdsong|crackle|trills|case '(birds|waves|wind|fire|crickets|noise|thunder)'/,
  'the pet maker': /maker-(add|save|name|preview)|c-coat/,
  'lookalike pets': /applyLook|EYE_COLOURS|looks\.js/,
};

test('no Premium code ships in the free version', () => {
  assert.ok(files.length > 30, 'the files were found');
  for (const f of files) {
    const text = fs.readFileSync(path.join(ROOT, f), 'utf8');
    for (const [what, words] of Object.entries(PREMIUM)) assert.ok(!words.test(text), `${f} has ${what}: ${words.exec(text)?.[0]}`);
  }
  for (const f of ['src/pane/birdsong.js', 'src/render/looks.js']) assert.ok(!fs.existsSync(path.join(ROOT, f)), f);
});

test('the free version has Focus, Lofi and Rain', () => {
  assert.deepEqual(Object.keys(MODES), ['free', 'focus']);
  assert.deepEqual(SOUNDS.map((s) => s.id), ['lofi', 'rain']);
  assert.deepEqual(Object.keys(MODE_SOUNDS), ['focus']);
  const y = new Yard({ width: 100, anims: {}, durations: {} });
  y.setMode('energise');
  assert.equal(y.mode, 'free');
});
