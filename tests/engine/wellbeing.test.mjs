import test from 'node:test';
import assert from 'node:assert/strict';
import { Yard, makeRng, MODES } from '../../src/engine/yard.js';
import { BreakWatcher, chooseMix, lofiBar, SOUNDS, MODE_SOUNDS } from '../../src/engine/wellbeing.js';
import { KINDS } from '../../src/pane/weather.js';

const anims = { cat: { idle: 4, walk: 4, happy: 4, sleep: 3 }, swift: { idle: 4, walk: 4, happy: 4, sleep: 3, fly: 4 } };
const durations = { idle: [500, 300, 500, 150], walk: [160], happy: [140], sleep: [700], fly: [110] };
const PERCH = { id: 'chip', x0: 6, x1: 80, y: 40 };
function yard(n = 3, opts = {}) {
  const y = new Yard({ width: 300, height: 200, anims, durations, flyers: { swift: true }, rng: makeRng(42), ...opts });
  for (let i = 0; i < n; i++) y.addPet({ id: 'p' + i, kind: i % 2 ? 'swift' : 'cat' });
  return y;
}
const run = (y, ms, each) => { for (let t = 0; t < ms; t += 50) { y.update(50); each?.(t); } };
const MIN = 60000;

// ------------------------------------------------------------------ breaks
/** Works from `from` to `to`, touching the sheet every `every` ms; returns when cues came. */
function work(w, from, to, every) {
  const cues = [];
  for (let t = from; t <= to; t += 1000) {
    if ((t - from) % every === 0) w.activity(t);
    if (w.check(t)) cues.push(t);
  }
  return cues;
}

test('a break cue never comes while someone is working without a pause', () => {
  assert.deepEqual(work(new BreakWatcher(), 0, 180 * MIN, 5000), []);
});

test('a break cue comes in the first lull after a long stretch, once', () => {
  const w = new BreakWatcher();
  assert.deepEqual(work(w, 0, 55 * MIN, 5000), []);
  const cues = [];
  for (let t = 55 * MIN; t < 75 * MIN; t += 1000) if (w.check(t)) cues.push(t);
  assert.equal(cues.length, 1);
  assert.ok(cues[0] - 55 * MIN >= 19000 && cues[0] - 55 * MIN <= 21000);
});

test('an ignored cue is not repeated until another full stretch', () => {
  const w = new BreakWatcher();
  const cues = work(w, 0, 125 * MIN, 30000); // a lull before every touch
  assert.equal(cues.length, 2);
  assert.ok(cues[1] - cues[0] >= 50 * MIN);
});

test('time away counts as a break', () => {
  const w = new BreakWatcher();
  assert.deepEqual(work(w, 0, 40 * MIN, 5000), []);
  assert.deepEqual(work(w, 46 * MIN, 90 * MIN, 30000), [], '44 minutes since coming back is not a long stretch');
});

test('no signals, no cues', () => {
  const w = new BreakWatcher();
  for (let t = 0; t < 200 * MIN; t += 1000) assert.equal(w.check(t), false);
});

test('a pet takes the break itself: a stretch, then a gaze next time, then carries on', () => {
  const y = yard(1);
  const seen = [];
  y.on('break', (e) => seen.push(e.type));
  assert.equal(y.takeBreak(), 'stretch');
  let wide = 1;
  run(y, 8900, () => { const [sx] = y.snapshot().pets[0].shape; wide = Math.max(wide, sx); });
  assert.ok(wide > 1.2, 'you can see it stretch');
  run(y, 200);
  assert.deepEqual(y.snapshot().pets[0].shape, [1, 1]);
  assert.equal(y.takeBreak(), 'gaze');
  assert.equal(y.snapshot().pets[0].emote, 'cloud');
  assert.deepEqual(seen, ['stretch', 'gaze']);
});

// ------------------------------------------------------------------ modes
test('focus: pets come down, settle side by side, stay awake and never peek', () => {
  const y = yard(3, { settings: { sleepAfterMs: 5000 } });
  y.setPerches([PERCH]);
  y.hop(y.pet('p0'), { surface: 'chip', x: 30 });
  y.hop(y.pet('p1'), { surface: 'chip', x: 60 });
  y.setMode('focus');
  run(y, 60000);
  const spots = y.pets.map((p) => p.x);
  run(y, 5 * MIN, () => {
    y.onSelect();
    y.onEdit();
    for (const p of y.pets) { assert.equal(p.surface, 'ground'); assert.equal(p.state, 'idle'); assert.equal(p.emote, null); }
  });
  assert.deepEqual(y.pets.map((p) => p.x), spots, 'nobody moved');
  const sorted = [...spots].sort((a, b) => a - b);
  assert.ok(sorted[1] - sorted[0] >= 30 && sorted[2] - sorted[1] >= 30, 'not stacked');
});

test('focus: you can still play, and they settle again afterwards', () => {
  const y = yard(2);
  y.setMode('focus');
  run(y, 30000);
  const spots = y.pets.map((p) => p.x);
  y.throwBall();
  run(y, 5000);
  assert.notDeepEqual(y.pets.map((p) => p.x), spots);
  run(y, 70000);
  assert.deepEqual(y.pets.map((p) => p.x), spots);
});

test('every mode keeps pets inside, and unknown modes are ignored', () => {
  for (const mode of Object.keys(MODES)) {
    const y = yard(4);
    y.setPerches([PERCH]);
    y.setMode(mode);
    y.throwBall();
    run(y, 2 * MIN, () => { for (const p of y.pets) assert.ok(p.x >= 0 && p.x <= 300 && p.y >= 0 && p.y <= y.groundY); });
  }
  const y = yard(1);
  y.setMode('overtime');
  assert.equal(y.mode, 'free');
});

// ------------------------------------------------------------------ sounds
test('rain when it rains: only wet weather brings rain, and it leaves your music alone', () => {
  const sound = { match: true, on: { lofi: 0.7, rain: 0.2 } };
  const wet = { drizzle: 0.3, rain: 0.6, storm: 0.7 };
  for (const kind of KINDS) assert.deepEqual(chooseMix({ sound, kind }), wet[kind] ? { lofi: 0.7, rain: wet[kind] } : { lofi: 0.7 }, kind);
  assert.deepEqual(chooseMix({ sound: { ...sound, match: false }, kind: 'rain' }), sound.on);
  assert.deepEqual(chooseMix({ sound, modeSounds: MODE_SOUNDS.focus, kind: 'clear' }), MODE_SOUNDS.focus);
});

test('sounds this version does not have, and broken levels, are never played', () => {
  assert.deepEqual(chooseMix({ sound: { match: false, on: { waves: 0.5, lofi: 0.5, rain: 'x', constructor: 1 } } }), { lofi: 0.5 });
  const known = new Set(SOUNDS.map((s) => s.id));
  for (const mix of Object.values(MODE_SOUNDS)) for (const id of Object.keys(mix)) assert.ok(known.has(id));
});

test('lofi bars stay in time, vary, and always have a chord', () => {
  const rng = makeRng(5);
  const bars = Array.from({ length: 64 }, (_, i) => lofiBar(i, rng));
  for (const bar of bars) {
    assert.ok(bar.filter((e) => e.type === 'keys').length >= 4);
    for (const e of bar) { assert.ok(e.beat >= 0 && e.beat < 4.1); assert.ok(e.vel > 0 && e.vel <= 1); }
  }
  assert.ok(new Set(bars.map((b) => JSON.stringify(b))).size > 60);
});
