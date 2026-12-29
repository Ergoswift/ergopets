// Balls, carrying, piggybacks and surprises.
import test from 'node:test';
import assert from 'node:assert/strict';
import { Yard, makeRng, EDGE } from '../../src/engine/yard.js';

const anims = { cat: { idle: 4, walk: 4, happy: 4, sleep: 3 }, swift: { idle: 4, walk: 4, happy: 4, sleep: 3, fly: 4 } };
const durations = { idle: [500, 300, 500, 150], walk: [160], happy: [140], sleep: [700], fly: [110] };
const PERCH = { id: 'chip', x0: 6, x1: 80, y: 40 };
function yard(n = 2, settings = {}, seed = 42) {
  const y = new Yard({ width: 300, height: 200, anims, durations, flyers: { swift: true }, rng: makeRng(seed), settings: { reactions: false, maxBalls: 5, ...settings } });
  for (let i = 0; i < n; i++) y.addPet({ id: 'p' + i, kind: i % 2 ? 'swift' : 'cat' });
  return y;
}
const run = (y, ms, each) => { for (let t = 0; t < ms; t += 50) { y.update(50); each?.(t); } };
const inside = (y) => { for (const p of y.pets) assert.ok(p.x >= 0 && p.x <= y.width && p.y >= 0 && p.y <= y.groundY + 0.01, `${p.state} ${p.x},${p.y}`); for (const b of y.balls) assert.ok(b.x >= 0 && b.x <= y.width && b.y >= 0 && b.y <= y.groundY); };

test('several balls of different sizes, five at most, and they all expire', () => {
  const y = yard(0);
  for (let i = 0; i < 9; i++) y.throwBall();
  assert.equal(y.balls.length, 5);
  assert.ok(new Set(y.balls.map((b) => b.r)).size > 1);
  run(y, 46000, () => inside(y));
  assert.equal(y.balls.length, 0);
});

test('a ball can be found, dragged, thrown and kicked, and stays in the yard', () => {
  const y = yard(0);
  y.throwBall();
  run(y, 8000);
  const b = y.ball;
  assert.equal(y.ballAt(b.x, y.groundY - b.r), b);
  assert.equal(y.ballAt(b.x + 40, y.groundY), null);
  y.moveBall(b, 100, 60);
  const at = [b.x, b.y];
  run(y, 2000);
  assert.deepEqual([b.x, b.y], at, 'it stays in your hand');
  y.kickBall(b, 9999, 9999);
  run(y, 5000, () => inside(y));
});

test('pets fetch: now and then the ball comes back to where it was thrown from', () => {
  let fetched = 0;
  for (let seed = 1; seed < 12; seed++) {
    const y = yard(1, {}, seed);
    y.on('fetch', () => { fetched++; assert.ok(Math.abs(y.pets[0].x - y.balls[0].home) < 2); });
    y.throwBall();
    const b = y.ball;
    b.r = 2.5;
    y.moveBall(b, 60, 100);
    y.kickBall(b, 90, 120);
    run(y, 40000, () => inside(y));
    assert.ok(y.balls.every((q) => !q.carrier || y.pet(q.carrier).plan.some((s) => s.type === 'drop')), 'no ball is stuck to a pet');
  }
  assert.ok(fetched >= 3, `fetched ${fetched}`);
});

test('picking up: the pet floats after your hand, then settles softly on the ground', () => {
  const y = yard(1);
  const p = y.pets[0];
  p.x = 60;
  assert.ok(y.lift('p0'));
  y.carry('p0', 200, 80);
  let step = 0;
  let before = p.y;
  run(y, 1500, () => { step = Math.max(step, Math.abs(p.y - before)); before = p.y; });
  assert.ok(Math.abs(p.x - 200) < 1 && Math.abs(p.y - 92) < 1);
  y.onSelect(); y.nap(); y.ringBowl(); y.treat(); y.petPet('p0');
  assert.equal(p.state, 'held', 'nothing snatches it out of your hands');
  y.putDown('p0');
  assert.equal(p.state, 'float');
  run(y, 3000, () => inside(y));
  assert.equal(p.surface, 'ground');
  assert.equal(p.y, y.groundY);
});

test('a sleeping pet sleeps through being moved', () => {
  const y = yard(1);
  y.nap();
  y.lift('p0');
  y.carry('p0', 150, 100);
  run(y, 1000);
  assert.equal(y.snapshot().pets[0].anim, 'sleep');
  y.putDown('p0');
  run(y, 3000);
  assert.equal(y.pets[0].state, 'sleep');
});

test('put down over a perch it stands there; over a friend it sits on their back', () => {
  const y = yard(2);
  y.setPerches([PERCH]);
  y.lift('p0'); y.carry('p0', 40, 10); run(y, 1000); y.putDown('p0'); run(y, 200);
  assert.equal(y.pet('p0').surface, 'chip');
  const [a, b] = y.pets;
  Object.assign(b, { x: 200, y: y.groundY, surface: 'ground', plan: [] }); y.setState(b, 'idle'); b.next = 1e9;
  y.lift('p0'); y.carry('p0', 202, 60); run(y, 1500); y.putDown('p0'); run(y, 2000);
  assert.equal(a.on, 'p1');
  assert.equal(a.y, b.y - 15);
  y.lift('p1');
  assert.equal(a.state, 'float', 'the rider hops off if its friend is picked up');
  run(y, 3000);
  assert.equal(a.surface, 'ground');
});

test('surprises: each kind works, and piggybacks end by themselves', () => {
  const y = yard(3);
  for (const p of y.pets) p.x = 60 + 80 * y.pets.indexOf(p);
  assert.ok(y.surprise('zoomies'));
  let fast = 0, last = y.pets.map((p) => p.x);
  run(y, 4000, () => { y.pets.forEach((p, i) => { fast = Math.max(fast, Math.abs(p.x - last[i])); }); last = y.pets.map((p) => p.x); });
  assert.ok(fast > 4, 'zoom');
  assert.ok(y.surprise('pile'));
  let rode = false;
  run(y, 60000, () => { rode ||= y.pets.some((p) => p.on); inside(y); });
  assert.ok(rode);
  assert.ok(y.pets.every((p) => p.state !== 'ride' || p.until));
  run(y, 5000);
  while (!y.surprise('poop')) run(y, 500);
  run(y, 30000);
  assert.equal(y.poops.length, 1);
  assert.ok(y.poopAt(y.poops[0].x, y.groundY));
  y.clean(y.poops[0]);
  assert.equal(y.poops.length, 0);
  assert.ok(y.surprise('flyby'));
  assert.equal(y.surprise('flyby'), false, 'one at a time');
  y.greet(y.flyby);
  run(y, 30000);
  assert.equal(y.flyby, null);
});

test('a wish is granted by the right thing, or quietly forgotten', () => {
  for (const [type, grant] of [['pat', (y, p) => y.petPet(p.id)], ['ball', (y) => y.throwBall()], ['food', (y) => y.treat()]]) {
    const y = yard(1), p = y.pets[0];
    let thanked = 0;
    y.on('thanks', () => thanked++);
    p.want = { type, until: y.now + 40000 };
    grant(y, p);
    assert.equal(p.want, null);
    assert.equal(thanked, 1);
  }
  const y = yard(1);
  y.pets[0].want = { type: 'pat', until: y.now + 1000 };
  run(y, 2000);
  assert.equal(y.pets[0].want, null);
  assert.ok(y.pets[0].state !== 'sleep');
});

test('surprises come now and then, never in Focus or when switched off', () => {
  const count = (settings, mode) => {
    const y = yard(4, settings);
    let n = 0;
    const real = y.surprise.bind(y);
    y.surprise = (t) => { const ok = real(t); if (ok) n++; return ok; };
    y.setMode(mode);
    run(y, 20 * 60000, () => { y.activity(); inside(y); });
    return n;
  };
  const free = count({ events: 1 }, 'free'), lots = count({ events: 2 }, 'free');
  assert.ok(free >= 12 && free <= 32, `${free} in 20 minutes`);
  assert.ok(lots > free * 1.4, `${lots} > ${free}`);
  assert.equal(count({ events: 1 }, 'focus'), 0);
  assert.equal(count({ events: 0 }, 'free'), 0);
});

test('chaos: a long, busy day never leaves anyone stuck or outside', () => {
  const y = yard(4, { events: 2 });
  y.setPerches([PERCH, { id: 'leaf', x0: 240, x1: 280, y: 130 }]);
  y.setBowl(90);
  const rng = makeRng(77), any = (l) => l[Math.floor(rng() * l.length)];
  const modes = ['free', 'focus'];
  run(y, 15 * 60000, () => {
    if (rng() < 0.03) any([
      () => y.lift(any(y.pets).id), () => y.pets.forEach((p) => y.carry(p.id, rng() * 300, rng() * 200)), () => y.pets.forEach((p) => y.putDown(p.id)),
      () => y.throwBall(), () => y.ringBowl(), () => y.fillBowl(), () => y.nap(), () => y.petPet(any(y.pets).id), () => y.setMode(any(modes)), () => y.onSelect(), () => y.onEdit(),
      () => y.takeBreak(), () => y.setPerches(rng() < 0.5 ? [PERCH] : []), () => y.resize(200 + Math.floor(rng() * 150), 200), () => y.surprise(any(['pile', 'zoomies', 'poop', 'flyby', 'want'])),
    ])();
    inside(y);
  });
  y.pets.forEach((p) => y.putDown(p.id));
  y.setMode('free');
  y.nap();
  run(y, 60000);
  y.onEdit();
  const start = y.pets.map((p) => p.x);
  y.pets.forEach((p) => { y.setState(p, 'idle'); });
  run(y, 60000);
  assert.ok(y.pets.every((p, i) => p.x !== start[i] || p.surface !== 'ground'), 'everyone can still move');
  assert.ok(EDGE > 0);
});
