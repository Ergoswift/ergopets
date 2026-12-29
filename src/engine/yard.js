// ErgoPets engine: renderer-agnostic and Office-agnostic.
// World units are sprite pixels, y grows downward, and times are milliseconds.
// The engine only receives *signals* (an edit happened, the selection moved).
// It never sees cell values. Pets never speak: they show emotes.
//
// Surfaces a pet can be on: 'ground', 'wallL', 'wallR', 'air' (flying) or a
// perch id. Perches are platforms the pane reports (the date chip, the leaf button).

export const FRAME = 32;
export const EDGE = 14;          // keeps a pet's whole frame inside the yard
export const GROUND_OFFSET = 34; // feet line above the bottom of the yard (matches scene-*.png)

export function makeRng(seed = 1) {
  let s = seed >>> 0 || 1;
  return () => {
    s ^= s << 13; s >>>= 0;
    s ^= s >>> 17;
    s ^= s << 5; s >>>= 0;
    return s / 4294967296;
  };
}

export const DEFAULT_SETTINGS = {
  reactions: true,        // nap when idle, wake on edits, peek at selections
  sleepAfterMs: 120000,
  breakNudge: false,      // pets take a break now and then; timing is in wellbeing.js
  breakEvery: 50,         // minutes of work before one
  climbing: true,         // pets explore the walls and perches
  events: 0,              // zoomies, piggybacks, fly-bys...: 0 none, 1 now and then, 2 often
  maxBalls: 1,
};

// How the working mode changes the pets. 'free' is the ordinary yard.
//   pace: walking speed   rest: how long they stay put between strolls
//   peek: trot over when the selection moves   settle: stay beside you, awake
//   events: how often surprises happen
export const MODES = {
  free: { pace: 1, rest: 1, peek: true, events: 1 },
  focus: { pace: 0.7, rest: 1, settle: true, events: 0 },
};

const STRETCH_MS = 9000;
const GAZE_MS = 20000;         // about as long as eyes need for a rest from the screen
const GRAVITY = 260;
const HAPPY_MS = 1300;
const PEEK_MS = 2600;
const PEEK_COOLDOWN_MS = 15000;
const CLIMB_FACTOR = 0.6;
const FLY_FACTOR = 1.8;
const FIXED = new Set(['ground', 'wallL', 'wallR', 'air']);
const BOWL_SIZE = 4;
const BALL_MS = 45000;         // balls are put away this long after you last touched them
const BALL_SIZES = [2, 2.5, 2.5, 3, 4, 6]; // radius
const FLOAT_SPEED = 55;        // how gently a carried pet comes down
const POOP_MS = 240000;        // it tidies itself up in the end
const WANT_MS = 40000;
const HANDLED = new Set(['held', 'float', 'ride']); // off its own feet

export class Yard {
  constructor({ width, height = 200, anims, durations, speeds = {}, flyers = {}, nonClimbers = {}, backs = {}, rng = makeRng(7), settings = {} }) {
    this.width = width;
    this.height = height;
    this.anims = anims;
    this.durations = durations;
    this.speeds = speeds;
    this.flyers = flyers;
    this.nonClimbers = nonClimbers;
    this.backs = backs;   // how high each kind's back is, for piggybacks
    this.rng = rng;
    this.settings = { ...DEFAULT_SETTINGS, ...settings };
    this.pets = [];
    this.perches = [];
    this.balls = [];
    this.poops = [];
    this.flyby = null;    // something crossing the sky
    this.flybyTypes = ['butterfly'];
    this.nextEvent = 20000;
    this.lastEvent = null;
    this.bowl = null;     // { x, food } once the pane places it
    this.effects = [];
    this.now = 0;
    this.lastActivity = 0;
    this.lastPeek = -Infinity;
    this.mode = 'free';
    this.breaks = 0;
    this.paused = false;
    this.listeners = {};
  }

  get groundY() { return this.height - GROUND_OFFSET; }
  get ball() { return this.balls[0] || null; }
  set ball(b) { this.balls = b ? [b] : []; }

  on(evt, fn) { (this.listeners[evt] ||= []).push(fn); }
  emit(evt, data) { (this.listeners[evt] || []).forEach((fn) => fn(data)); }

  addPet({ id, kind, name }) {
    const pet = {
      id, kind, name,
      x: EDGE + this.rng() * Math.max(1, this.width - 2 * EDGE), y: this.groundY,
      surface: 'ground', dir: this.rng() < 0.5 ? 1 : -1,
      state: 'idle', anim: 'idle', frame: 0, frameT: 0,
      plan: [], until: null, next: 1500 + this.rng() * 3000, emote: null,
    };
    this.pets.push(pet);
    return pet;
  }

  removePet(id) { this.pets = this.pets.filter((p) => p.id !== id); }
  pet(id) { return this.pets.find((p) => p.id === id); }
  perch(id) { return this.perches.find((q) => q.id === id); }

  resize(width, height = this.height) {
    this.width = width;
    this.height = height;
    if (this.bowl) this.bowl.x = clamp(this.bowl.x, EDGE, width - EDGE);
    for (const b of this.balls) { b.x = clamp(b.x, b.r, width - b.r); b.y = clamp(b.y, 0, this.groundY - 2 * b.r); }
    for (const q of this.poops) q.x = clamp(q.x, 5, width - 5);
    for (const p of this.pets) {
      if (p.hold) p.hold = { x: clamp(p.hold.x, EDGE, width - EDGE), y: clamp(p.hold.y, 34, this.groundY) };
      if (p.surface === 'ground') { p.y = this.groundY; p.x = clamp(p.x, EDGE, width - EDGE); }
      if (p.surface === 'wallR') p.x = width;
      if (p.surface === 'wallL' || p.surface === 'wallR') p.y = clamp(p.y, 20, this.groundY);
      if (p.surface === 'air') { p.x = clamp(p.x, 0, width); p.y = Math.min(p.y, this.groundY); }
      if (p.plan.length && p.surface === 'ground') { p.plan = []; this.setState(p, 'idle'); }
      for (const s of p.plan) { // on a wall, a perch or in the air: the ground it's heading for moved too
        if (s.type === 'climb') s.y = Math.min(s.y, this.groundY);
        if (s.surface !== 'ground') continue;
        if (s.x !== undefined) s.x = clamp(s.x, EDGE, width - EDGE);
        if (s.y !== undefined) s.y = this.groundY;
      }
    }
  }

  /** Platforms from the pane: [{ id, x0, x1, y }] in world coordinates. */
  setPerches(list) {
    this.perches = list.filter((q) => q.x1 - q.x0 >= 10 && q.y > 20 && q.y < this.groundY - 20);
    for (const p of this.pets) {
      const onLost = !FIXED.has(p.surface) && !this.perch(p.surface);
      const planLost = p.plan.some((s) => s.surface && !FIXED.has(s.surface) && !this.perch(s.surface));
      if (onLost || planLost) { this.drop(p); continue; }
      // A perch can move or shrink (a narrower pane): keep its pets, and anyone on the way to it, on it.
      const on = this.perch(p.surface);
      if (on) { p.y = on.y; p.x = clamp(p.x, on.x0, on.x1); }
      for (const s of p.plan) {
        const q = this.perch(s.surface);
        if (q && s.x !== undefined) s.x = clamp(s.x, q.x0, q.x1);
        if (q && s.type === 'fly') s.y = q.y;
      }
    }
  }

  /** The pet loses its footing or its way: it lands safely on the ground. */
  drop(p) {
    p.on = null;
    p.surface = 'ground';
    p.y = this.groundY;
    p.x = clamp(p.x, EDGE, this.width - EDGE);
    p.plan = [];
    this.setState(p, 'happy', { ms: 700 });
  }

  // ---------------------------------------------------------------- signals
  activity() { this.lastActivity = this.now; }

  /** A worksheet edit happened. No values are passed in. */
  onEdit() {
    this.activity();
    if (!this.settings.reactions) return;
    for (const p of this.pets) {
      if (p.state !== 'sleep') continue;
      if (!this.rules.peek) { this.setState(p, 'idle'); continue; } // Focus: no fanfare
      this.setState(p, 'happy', { ms: HAPPY_MS });
      this.emote(p, '!', 1200);
    }
  }

  /** The selection moved. Pets don't talk, so the address isn't needed. */
  onSelect() {
    this.activity();
    if (!this.settings.reactions || !this.rules.peek || this.now - this.lastPeek < PEEK_COOLDOWN_MS) return;
    const awake = this.pets.filter((p) => p.surface === 'ground' && (p.state === 'idle' || p.state === 'walk') && !this.busy(p));
    if (!awake.length) return;
    this.lastPeek = this.now;
    const p = awake[Math.floor(this.rng() * awake.length)];
    this.go(p, [{ type: 'walk', x: EDGE, surface: 'ground' }, { type: 'face', dir: -1 }, { type: 'emote', emote: '?', ms: PEEK_MS }]);
  }

  /** Awake pets on the ground trot over to x (e.g. the pointer on the website). */
  follow(x) {
    this.activity();
    let i = 0;
    for (const p of this.pets) {
      if (p.surface !== 'ground' || (p.state !== 'idle' && p.state !== 'walk') || this.busy(p)) continue;
      const offset = (i % 2 ? 1 : -1) * (16 + 30 * Math.floor(i / 2)); // stand side by side, not stacked
      i += 1;
      const spot = clamp(x + offset, EDGE, this.width - EDGE);
      if (Math.abs(spot - p.x) > 4) this.go(p, [{ type: 'walk', x: spot, surface: 'ground' }, { type: 'face', dir: offset > 0 ? -1 : 1 }]);
    }
  }

  /** On an errand that shouldn't be interrupted (dinner, or bringing a ball back). */
  busy(p) { return HANDLED.has(p.state) || p.state === 'poop' || p.plan.some((st) => ['eat', 'drop', 'float'].includes(st.type)); }

  // ---------------------------------------------------------------- wellbeing
  get rules() { return MODES[this.mode] || MODES.free; }

  setMode(mode) {
    if (!MODES[mode] || mode === this.mode) return;
    this.mode = mode;
    this.activity(); // someone just chose this, so nobody nods off straight away
    if (!this.rules.events) { this.flyby = null; for (const p of this.pets) p.want = null; }
    for (const p of this.pets) {
      if (this.busy(p)) continue;
      if (this.rules.settle) this.settle(p);
      else if (p.state === 'idle') { this.setState(p, 'idle'); p.next = this.rng() * 1500; }
    }
  }

  /** Its own spot near the middle, so settled pets sit side by side. */
  spotFor(p) {
    const n = this.pets.length;
    const gap = Math.min(40, (this.width - 2 * EDGE) / n);
    return clamp(this.width * 0.55 + (this.pets.indexOf(p) - (n - 1) / 2) * gap, EDGE, this.width - EDGE);
  }

  /** Go and sit beside whoever is working. */
  settle(p) {
    const x = this.spotFor(p);
    if (p.surface === 'ground' && Math.abs(p.x - x) < 2) { p.dir = 1; if (p.state !== 'idle') this.setState(p, 'idle'); return; }
    this.go(p, this.route(p, 'ground', x));
  }

  /** A pet takes a break where you can see it: a stretch or a gaze into the distance, in turn. */
  takeBreak() {
    const free = this.pets.filter((p) => !['wallL', 'wallR', 'air'].includes(p.surface) && ['idle', 'walk', 'sleep'].includes(p.state) && !this.busy(p));
    if (!free.length) return null;
    const p = free[Math.floor(this.rng() * free.length)];
    const type = this.breaks++ % 2 ? 'gaze' : 'stretch';
    p.plan = [];
    this.setState(p, type, { ms: type === 'stretch' ? STRETCH_MS : GAZE_MS });
    p.anim = 'idle';
    p.since = this.now;
    if (type === 'gaze') this.emote(p, 'cloud', GAZE_MS);
    this.emit('break', { id: p.id, type });
    return type;
  }

  // ---------------------------------------------------------------- food bowl
  /** Place the bowl on the ground at x (keeps its food). */
  setBowl(x) {
    this.bowl = { x: clamp(x, EDGE, this.width - EDGE), food: this.bowl?.food ?? 0, ringAt: this.bowl?.ringAt ?? -Infinity };
  }

  /** Top the bowl up (it holds one serving per pet, up to 4). */
  fillBowl() {
    if (!this.bowl) return;
    this.bowl.food = BOWL_SIZE;
    this.emit('fill', {});
  }

  /** Ring/shake the bowl: every pet comes running, waking up if needed, to eat. */
  ringBowl() {
    if (!this.bowl) return;
    this.activity();
    this.bowl.ringAt = this.now;
    this.emit('ring', {});
    const order = [...this.pets].sort((a, b) => Math.abs(a.x - this.bowl.x) - Math.abs(b.x - this.bowl.x));
    order.forEach((p, i) => {
      if (p.state === 'held') return;
      const side = i % 2 ? 1 : -1;
      const spot = clamp(this.bowl.x + side * (12 + 12 * Math.floor(i / 2)), EDGE, this.width - EDGE);
      if (p.state === 'sleep') this.emote(p, '!', 900);
      if (p.surface === 'wallL' || p.surface === 'wallR') this.drop(p);
      this.go(p, [...this.route(p, 'ground', spot), { type: 'eat' }]);
    });
  }

  // ---------------------------------------------------------------- actions
  petPet(id) {
    const p = this.pet(id);
    if (!p) return;
    this.activity();
    this.satisfy(p, 'pat');
    if (!HANDLED.has(p.state)) {
      p.plan = [];
      if (p.surface === 'air') this.drop(p);
      this.setState(p, 'happy', { ms: HAPPY_MS });
    }
    const [cx, cy] = this.centre(p);
    this.effects.push({ type: 'heart', x: cx, y: cy - 18, born: this.now, ttl: 1200 });
    this.emit('petted', { id, x: cx, y: cy });
  }

  treat() {
    this.activity();
    for (const p of this.pets) {
      this.satisfy(p, 'food');
      if (!HANDLED.has(p.state)) {
        p.plan = [];
        if (p.surface === 'air') this.drop(p);
        this.setState(p, 'happy', { ms: HAPPY_MS });
      }
      const [cx, cy] = this.centre(p);
      this.effects.push({ type: 'treat', x: cx + 8 * (p.dir || 1), y: cy + 10, born: this.now, ttl: 1000 });
    }
    this.emit('treat', {});
  }

  nap() {
    for (const p of this.pets) {
      if (p.state === 'held') continue;
      if (p.surface === 'air' || p.surface === 'wallL' || p.surface === 'wallR') this.drop(p);
      p.plan = [];
      this.setState(p, 'sleep');
    }
  }

  throwBall() {
    if (this.paused) return;
    this.tossBall();
    this.playtime();
  }

  /** You threw or kicked something: everyone's up, and whoever wanted a game has one. */
  playtime() {
    this.activity();
    for (const p of this.pets) {
      this.satisfy(p, 'ball');
      if (p.state === 'sleep') this.setState(p, 'idle');
    }
  }

  tossBall() {
    const fromLeft = this.rng() < 0.5;
    const r = this.settings.maxBalls > 1 ? BALL_SIZES[Math.floor(this.rng() * BALL_SIZES.length)] : 2.5;
    this.balls.push({
      x: fromLeft ? 6 : this.width - 6, y: 30, r, look: Math.floor(this.rng() * 5), spin: 0,
      vx: (fromLeft ? 1 : -1) * (50 + this.rng() * 40), vy: 90 + this.rng() * 40, born: this.now,
      home: this.width / 2, rest: 0,
    });
    while (this.balls.length > this.settings.maxBalls) this.balls.shift();
  }

  /** The ball under (x, y), if any. Generous, because some are tiny. */
  ballAt(x, y) {
    return [...this.balls].reverse().find((b) => Math.hypot(x - b.x, y - (this.groundY - b.y - b.r)) <= b.r + 5) || null;
  }

  /** You pick a ball up and move it about. */
  moveBall(b, x, y) {
    b.held = true;
    b.carrier = null;
    b.x = clamp(x, b.r, this.width - b.r);
    b.y = clamp(this.groundY - y - b.r, 0, this.groundY - 2 * b.r);
    b.vx = b.vy = 0;
    b.born = this.now;
  }

  /** You let go, throw it or kick it. Speeds are world units a second, up is positive. */
  kickBall(b, vx, vy) {
    b.held = false;
    b.carrier = null;
    b.vx = clamp(vx, -320, 320);
    b.vy = clamp(vy, -200, 330);
    b.born = this.now;
    b.home = b.x;
    b.rest = 0;
    this.playtime();
  }

  // ---------------------------------------------------------------- picking pets up
  /** Up you come: the pet rides a little cloud. A sleeping pet sleeps on. */
  lift(id) {
    const p = this.pet(id);
    if (!p) return false;
    this.activity();
    const [cx, cy] = this.centre(p);
    const asleep = p.state === 'sleep' || (HANDLED.has(p.state) && p.anim === 'sleep');
    for (const q of this.pets) if (q.on === id) this.go(q, [{ type: 'float', land: true }]);
    p.on = null;
    p.plan = [];
    p.surface = 'air';
    p.x = cx;
    p.y = cy + 12;
    p.hold = { x: p.x, y: p.y };
    this.setState(p, 'held');
    p.anim = asleep ? 'sleep' : 'idle';
    return true;
  }

  /** Where the pet's cloud should drift to. (x, y) is the middle of the pet. */
  carry(id, x, y) {
    const p = this.pet(id);
    if (p?.state === 'held') p.hold = { x: clamp(x, EDGE, this.width - EDGE), y: clamp(y + 12, 34, this.groundY) };
  }

  /** The cloud sinks gently and the pet steps off onto whatever is below. */
  putDown(id) {
    const p = this.pet(id);
    if (p?.state === 'held') this.go(p, [{ type: 'float', land: true }]);
  }

  /** What a pet floating down at p would land on. */
  below(p) {
    const found = { y: this.groundY, surface: 'ground' };
    for (const q of this.perches) if (p.x >= q.x0 && p.x <= q.x1 && q.y >= p.y - 2 && q.y < found.y) Object.assign(found, { y: q.y, surface: q.id });
    for (const q of this.pets) {
      const top = q.y - this.backOf(q);
      if (q === p || !this.canCarry(q) || Math.abs(q.x - p.x) > 12 || top < p.y - 2 || top >= found.y) continue;
      Object.assign(found, { y: top, surface: 'ground', on: q.id });
    }
    return found;
  }

  backOf(p) { return this.backs[p.kind] ?? 15; }
  /** Standing somewhere flat with nobody on board yet. */
  canCarry(q) {
    return ['idle', 'sleep', 'happy', 'walk', 'ride'].includes(q.state) && !['wallL', 'wallR'].includes(q.surface) && !this.pets.some((r) => r.on === q.id);
  }

  // ---------------------------------------------------------------- surprises
  /** Fun things that just happen. Returns false if it isn't possible right now. */
  surprise(type) {
    const free = this.pets.filter((p) => p.surface === 'ground' && (p.state === 'idle' || p.state === 'walk') && !this.busy(p));
    const pick = (list) => list[Math.floor(this.rng() * list.length)];
    const p = pick(free);
    switch (type) {
      case 'flyby': {
        if (this.flyby || !this.flybyTypes.length) return false;
        const kind = pick(this.flybyTypes), dir = this.rng() < 0.5 ? 1 : -1;
        const low = kind === 'butterfly';
        this.flyby = { type: kind, dir, x: dir > 0 ? -30 : this.width + 30, base: low ? this.groundY - 34 : this.height * (0.2 + this.rng() * 0.2), v: { butterfly: 26, balloon: 12, star: 150, sleigh: 48 }[kind] || 34, born: this.now };
        this.flyby.y = this.flyby.base;
        if (low && p) this.go(p, [{ type: 'walk', x: dir > 0 ? this.width - EDGE : EDGE, surface: 'ground', rush: 1.3 }]);
        return true;
      }
      case 'zoomies':
        if (!p) return false;
        this.zoomies(p);
        return true;
      case 'pile': {
        const under = pick(free.filter((q) => q !== p && this.canCarry(q)));
        if (!under) return false;
        this.setState(under, 'idle');
        under.plan = [];
        under.next = 9000;
        this.go(p, [{ type: 'walk', x: under.x, surface: 'ground', rush: 1.4 }, { type: 'mount', on: under.id }]);
        return true;
      }
      case 'poop':
        if (!p || this.poops.length >= 2) return false;
        this.go(p, [{ type: 'walk', x: EDGE + this.rng() * (this.width - 2 * EDGE), surface: 'ground' }, { type: 'poop' }]);
        return true;
      case 'want': {
        if (!p || this.pets.some((q) => q.want) || this.now - this.lastActivity > 120000) return false;
        const kinds = this.bowl && !this.bowl.food ? ['pat', 'ball', 'food'] : ['pat', 'ball'];
        p.want = { type: pick(kinds), until: this.now + WANT_MS };
        this.emit('want', { id: p.id, type: p.want.type });
        return true;
      }
      default: return false;
    }
  }

  zoomies(p) {
    const ends = p.x < this.width / 2 ? [this.width - EDGE, EDGE] : [EDGE, this.width - EDGE];
    this.go(p, [...ends, ...ends].map((x) => ({ type: 'walk', x, surface: 'ground', rush: 5 })));
  }

  /** Someone gave the pet what it was hoping for. If nobody does, it simply moves on. */
  satisfy(p, type) {
    if (p.want?.type !== type) return;
    p.want = null;
    const [cx, cy] = this.centre(p);
    for (const [i, dx] of [-9, 0, 9].entries()) this.effects.push({ type: 'heart', x: cx + dx, y: cy - 16, born: this.now + i * 150, ttl: 1400 });
    this.emit('thanks', { id: p.id, type });
  }

  poopAt(x, y) { return this.poops.find((q) => Math.abs(x - q.x) <= 7 && y >= this.groundY - 11 && y <= this.groundY + 5) || null; }
  clean(q) {
    this.poops = this.poops.filter((o) => o !== q);
    this.effects.push({ type: 'sparkle', x: q.x, y: this.groundY - 5, born: this.now, ttl: 700 });
  }

  flybyAt(x, y) { const f = this.flyby; return f && Math.abs(x - f.x) <= 18 && Math.abs(y - f.y) <= 16 ? f : null; }
  /** You waved at it: off it goes with a sparkle. */
  greet(f) {
    f.v *= 1.8;
    f.greeted = true;
    this.effects.push({ type: 'sparkle', x: f.x, y: f.y, born: this.now, ttl: 700 });
  }

  updateSurprises(s) {
    this.poops = this.poops.filter((q) => this.now - q.born < POOP_MS);
    const f = this.flyby;
    if (f) {
      f.x += f.dir * f.v * s;
      const t = (this.now - f.born) / 1000;
      f.y = f.type === 'star' ? f.base + t * 40 : f.base + Math.sin(t * (f.type === 'butterfly' ? 3 : 1.1)) * (f.type === 'butterfly' ? 9 : 4);
      for (const p of this.pets) if (p.state === 'idle' && p.surface === 'ground' && !this.rules.settle) p.dir = f.x >= p.x ? 1 : -1;
      if (f.x < -40 || f.x > this.width + 40) this.flyby = null;
    }
    const rate = this.settings.events * (this.rules.events || 0);
    if (!rate) { this.nextEvent = Math.max(this.nextEvent, this.now + 8000); return; }
    if (this.now < this.nextEvent) return;
    this.nextEvent = this.now + (40000 + this.rng() * 50000) / rate;
    const bag = ['flyby', 'flyby', 'flyby', 'zoomies', 'zoomies', 'pile', 'pile', 'want', 'want', 'poop'].filter((t) => t !== this.lastEvent && !(t === 'poop' && this.settings.tidy));
    for (let i = 0; i < 6; i++) {
      const type = bag[Math.floor(this.rng() * bag.length)];
      if (this.surprise(type)) { this.lastEvent = type; return; }
    }
  }

  /** Hit test in world coordinates (y from the top). */
  petAt(x, y) {
    for (let i = this.pets.length - 1; i >= 0; i--) {
      const p = this.pets[i];
      const [cx, cy] = this.centre(p);
      if (Math.abs(x - cx) <= 13 && Math.abs(y - cy) <= 13) return p;
    }
    return null;
  }

  /** Centre of a pet's body, for hit tests and effects. */
  centre(p) {
    if (p.surface === 'wallL') return [13, p.y];
    if (p.surface === 'wallR') return [this.width - 13, p.y];
    return [p.x, p.y - 12];
  }

  // ---------------------------------------------------------------- planning
  emote(p, type, ms) { p.emote = { type, until: this.now + ms }; }

  setState(p, state, { ms } = {}) {
    p.state = state;
    p.frame = 0;
    p.frameT = 0;
    p.until = ms ? this.now + ms : null;
    p.anim = state;
    if (state === 'idle') p.next = (2000 + this.rng() * 5000) * this.rules.rest;
  }

  go(p, steps) {
    p.plan = steps.slice();
    this.startStep(p);
  }

  canClimb(p) { return this.settings.climbing && !this.nonClimbers[p.kind]; }

  sideOf(q) { return q.x0 < this.width - q.x1 ? 'wallL' : 'wallR'; }

  /** Steps that take a pet from where it is to (surface, x). */
  route(p, surface, x, from = p.surface) {
    if (from === surface) return [{ type: 'walk', x, surface }];
    if (this.flyers[p.kind]) {
      const y = surface === 'ground' ? this.groundY : this.perch(surface).y;
      return [{ type: 'fly', x, y, surface }];
    }
    if (from === 'air') return [{ type: 'float' }, ...this.route(p, surface, x, 'ground')];
    const steps = [];
    if (from !== 'ground') {
      const q = this.perch(from);
      const wall = q ? this.sideOf(q) : from;
      if (q) steps.push({ type: 'walk', x: wall === 'wallL' ? q.x0 : q.x1, surface: from }, { type: 'hop', surface: wall });
      steps.push({ type: 'climb', y: this.groundY, surface: wall }, { type: 'hop', surface: 'ground' });
    }
    if (surface === 'ground') return [...steps, { type: 'walk', x, surface: 'ground' }];
    const q = this.perch(surface);
    const wall = this.sideOf(q);
    steps.push(
      { type: 'walk', x: wall === 'wallL' ? EDGE : this.width - EDGE, surface: 'ground' },
      { type: 'hop', surface: wall },
      { type: 'climb', y: q.y, surface: wall },
      { type: 'hop', surface, x: wall === 'wallL' ? q.x0 + 4 : q.x1 - 4 },
      { type: 'walk', x, surface },
    );
    return steps;
  }

  startStep(p) {
    const s = p.plan[0];
    if (!s) { this.setState(p, 'idle'); return; }
    switch (s.type) {
      case 'walk': p.state = 'walk'; p.anim = 'walk'; p.until = null; break;
      case 'climb': p.state = 'climb'; p.anim = 'walk'; p.until = null; break;
      case 'fly': p.state = 'fly'; p.anim = 'fly'; p.surface = 'air'; p.until = null; break;
      case 'hop': this.hop(p, s); this.nextStep(p); break;
      case 'face': p.dir = s.dir; this.nextStep(p); break;
      case 'eat': {
        p.plan = [];
        const b = this.bowl;
        if (b) p.dir = b.x >= p.x ? 1 : -1;
        if (b && b.food > 0) {
          b.food -= 1;
          this.setState(p, 'happy', { ms: 1600 });
          this.effects.push({ type: 'crumbs', x: b.x, y: this.groundY, born: this.now, ttl: 900 });
          this.satisfy(p, 'food');
          this.emit('ate', { id: p.id, x: p.x, y: p.y });
        } else {
          this.setState(p, 'idle');
          this.emote(p, '?', 1500);
        }
        break;
      }
      case 'float': p.anim = p.anim === 'sleep' ? 'sleep' : 'idle'; p.state = 'float'; p.surface = 'air'; p.on = null; p.until = null; break;
      case 'mount': {
        const q = this.pet(s.on);
        p.plan = [];
        if (!q || !this.canCarry(q) || q.surface !== p.surface || Math.abs(q.x - p.x) > 22) { this.setState(p, 'idle'); break; }
        this.ride(p, q);
        break;
      }
      case 'poop':
        p.plan = [];
        this.setState(p, 'poop', { ms: 2200 });
        p.anim = 'idle';
        p.since = this.now;
        break;
      case 'drop': { // brought the ball back
        for (const b of this.balls) if (b.carrier === p.id) { b.carrier = null; b.vx = p.dir * 12; b.vy = 20; b.rest = this.now + 6000; }
        p.plan = [];
        this.setState(p, 'happy', { ms: 900 });
        const [cx, cy] = this.centre(p);
        this.effects.push({ type: 'heart', x: cx, y: cy - 18, born: this.now, ttl: 1200 });
        this.emit('fetch', { id: p.id });
        break;
      }
      case 'emote':
        p.plan = [];
        this.setState(p, 'idle');
        this.emote(p, s.emote, s.ms);
        p.next = s.ms;
        break;
      default: this.nextStep(p);
    }
  }

  nextStep(p) { p.plan.shift(); this.startStep(p); }

  hop(p, s) {
    p.surface = s.surface;
    if (s.surface === 'wallL') p.x = 0;
    else if (s.surface === 'wallR') p.x = this.width;
    else if (s.surface === 'ground') { p.y = this.groundY; p.x = p.x < this.width / 2 ? EDGE : this.width - EDGE; }
    else { const q = this.perch(s.surface); p.y = q.y; p.x = s.x ?? p.x; }
  }

  /** Hop on: p sits on q's back for a while. */
  ride(p, q) {
    const asleep = p.anim === 'sleep';
    this.setState(p, 'ride', { ms: 12000 + this.rng() * 10000 });
    p.anim = asleep ? 'sleep' : 'idle';
    p.on = q.id;
    p.surface = 'air';
  }

  /** What a pet does when it has been still for a while. */
  whatNext(p) {
    if (this.rules.settle) {
      this.settle(p);
      if (!p.plan.length) p.next = 4000;
    } else this.wander(p);
  }

  wander(p) {
    const r = this.rng();
    const roam = (q) => q.x0 + 6 + this.rng() * Math.max(1, q.x1 - q.x0 - 12);
    if (p.surface === 'ground' && this.perches.length && (this.canClimb(p) || this.flyers[p.kind]) && r < 0.25) {
      const q = this.perches[Math.floor(this.rng() * this.perches.length)];
      this.go(p, this.route(p, q.id, roam(q)));
    } else if (p.surface !== 'ground' && r < 0.5) {
      this.go(p, this.route(p, 'ground', EDGE + this.rng() * (this.width - 2 * EDGE)));
    } else if (p.surface === 'ground') {
      this.go(p, [{ type: 'walk', x: EDGE + this.rng() * (this.width - 2 * EDGE), surface: 'ground' }]);
    } else {
      const q = this.perch(p.surface);
      if (q) this.go(p, [{ type: 'walk', x: roam(q), surface: p.surface }]);
      else this.drop(p);
    }
  }

  // ---------------------------------------------------------------- update
  update(dt) {
    if (this.paused) return;
    this.now += dt;
    const s = dt / 1000;
    for (const b of [...this.balls]) this.updateBall(b, s);
    this.updateSurprises(s);
    for (const p of this.pets) this.updatePet(p, dt, s);
    this.effects = this.effects.filter((e) => this.now - e.born < e.ttl);
  }

  updatePet(p, dt, s) {
    const anims = this.anims[p.kind] || {};
    const count = anims[p.anim] || anims.walk || 1;
    const durs = this.durations[p.anim] || [200];
    p.frameT += p.state === 'walk' && p.plan[0]?.rush > 2 ? dt * 2.5 : dt;
    while (p.frameT >= durs[p.frame % durs.length]) {
      p.frameT -= durs[p.frame % durs.length];
      p.frame = (p.frame + 1) % count;
    }
    if (p.emote && this.now >= p.emote.until) p.emote = null;

    if (p.want && this.now >= p.want.until) p.want = null;

    // ground pets chase the nearest ball
    const ball = this.nearestBall(p);
    if (ball && p.surface === 'ground' && (p.state === 'idle' || p.state === 'walk') && !this.busy(p)) {
      const reach = clamp(ball.x, EDGE, this.width - EDGE);
      if (Math.abs(reach - p.x) > 5) {
        p.plan = [{ type: 'walk', x: reach, surface: 'ground' }];
        p.state = 'walk';
        p.anim = 'walk';
      } else if (ball.y < 4 && Math.abs(ball.x - p.x) <= 16 && ball.r < 5 && this.rng() < 0.35) { // fetch!
        ball.carrier = p.id;
        this.go(p, [{ type: 'walk', x: clamp(ball.home, EDGE, this.width - EDGE), surface: 'ground' }, { type: 'drop' }]);
      } else if ((ball.y < 4 || (ball.vy < 0 && ball.y > 14 && ball.y < 24)) && Math.abs(ball.x - p.x) <= 16) { // a kick, or a header
        const up = ball.y >= 4 || this.rng() < 0.3;
        ball.vx = (p.dir || 1) * (up ? 15 + this.rng() * 30 : 60 + this.rng() * 40);
        ball.vy = (up ? 110 : 80) + this.rng() * 40;
        p.plan = [];
        this.setState(p, 'happy', { ms: 900 });
        this.emit('kick', { id: p.id });
      }
    }

    const speed = (this.speeds[p.kind] || 22) * this.rules.pace;
    const step = p.plan[0];
    switch (p.state) {
      case 'walk': {
        if (!step) { this.setState(p, 'idle'); break; }
        const dx = step.x - p.x;
        const d = speed * s * (step.rush || 1);
        if (step.rush > 2 && this.now - (p.dust || 0) > 110) { p.dust = this.now; this.effects.push({ type: 'dust', x: p.x - Math.sign(dx) * 12, y: p.y, born: this.now, ttl: 420 }); }
        if (Math.abs(dx) <= d) { p.x = step.x; this.nextStep(p); } else { p.x += Math.sign(dx) * d; p.dir = Math.sign(dx); }
        break;
      }
      case 'climb': {
        if (!step) { this.drop(p); break; }
        const dy = step.y - p.y;
        const d = speed * CLIMB_FACTOR * s;
        if (Math.abs(dy) <= d) { p.y = step.y; this.nextStep(p); } else { p.y += Math.sign(dy) * d; p.dir = Math.sign(dy); }
        break;
      }
      case 'fly': {
        if (!step) { this.drop(p); break; }
        const dx = step.x - p.x;
        const dy = step.y - p.y;
        const dist = Math.hypot(dx, dy);
        const d = speed * FLY_FACTOR * s;
        if (dist <= d) { p.x = step.x; p.y = step.y; p.surface = step.surface; this.nextStep(p); } else {
          p.x += (dx / dist) * d;
          p.y += (dy / dist) * d;
          if (Math.abs(dx) > 0.5) p.dir = Math.sign(dx);
        }
        break;
      }
      case 'held': { // drifts after the pointer, never yanked
        const k = 1 - Math.exp(-9 * s);
        p.x += (p.hold.x - p.x) * k;
        p.y += (p.hold.y - p.y) * k;
        if (Math.abs(p.hold.x - p.x) > 6) p.dir = Math.sign(p.hold.x - p.x);
        break;
      }
      case 'float': {
        if (!step) { this.drop(p); break; }
        const to = step.land ? this.below(p) : { y: this.groundY, surface: 'ground' };
        p.y += FLOAT_SPEED * s;
        if (p.y < to.y) break;
        p.y = to.y;
        if (to.on) { p.plan = []; this.ride(p, this.pet(to.on)); break; }
        p.surface = to.surface;
        p.x = to.surface === 'ground' ? clamp(p.x, EDGE, this.width - EDGE) : p.x;
        if (!step.land) this.nextStep(p);
        else { p.plan = []; if (p.anim === 'sleep') this.setState(p, 'sleep'); else this.setState(p, 'happy', { ms: 800 }); }
        break;
      }
      case 'ride': {
        const q = this.pet(p.on);
        const steady = q && ['idle', 'sleep', 'happy', 'walk', 'ride', 'stretch', 'gaze'].includes(q.state) && !['wallL', 'wallR'].includes(q.surface) && !(q.plan[0]?.rush > 2);
        if (!steady || this.now >= p.until) { this.go(p, [{ type: 'float' }]); break; }
        const top = q.y - this.backOf(q);
        p.x += (q.x - p.x) * Math.min(1, 14 * s);
        p.y = Math.abs(top - p.y) < 2 ? top : p.y + Math.sign(top - p.y) * Math.min(Math.abs(top - p.y), 130 * s);
        p.dir = q.dir;
        break;
      }
      case 'poop':
        if (this.now < p.until) break;
        this.poops.push({ x: clamp(p.x - p.dir * 9, 5, this.width - 5), born: this.now });
        this.emit('poop', { id: p.id });
        this.go(p, [{ type: 'walk', x: clamp(p.x + p.dir * 50, EDGE, this.width - EDGE), surface: 'ground', rush: 2.5 }]); // proud of that one
        break;
      case 'happy':
      case 'stretch':
      case 'gaze':
        if (p.until != null && this.now >= p.until) this.setState(p, 'idle');
        break;
      case 'idle':
        p.next -= dt;
        if (this.settings.reactions && !this.rules.settle && this.now - this.lastActivity >= this.settings.sleepAfterMs && !this.ball) this.setState(p, 'sleep');
        else if (p.next <= 0) this.whatNext(p);
        break;
      default:
        break;
    }
  }

  nearestBall(p) {
    let best = null;
    for (const b of this.balls) if (!b.held && !b.carrier && this.now >= b.rest && (!best || Math.abs(b.x - p.x) < Math.abs(best.x - p.x))) best = b;
    return best;
  }

  updateBall(b, s) {
    if (b.held) return;
    if (b.carrier) {
      const p = this.pet(b.carrier);
      if (p?.plan.some((st) => st.type === 'drop')) { b.x = clamp(p.x + p.dir * 11, b.r, this.width - b.r); b.y = 7; b.vx = b.vy = 0; return; }
      b.carrier = null; // something came up
    }
    b.spin += (b.vx * s) / b.r;
    b.vy -= GRAVITY * s;
    b.x += b.vx * s;
    b.y += b.vy * s;
    if (b.y <= 0) {
      b.y = 0;
      b.vy = Math.abs(b.vy) > 30 ? -b.vy * (b.r > 4 ? 0.7 : 0.55) : 0;
      b.vx *= 0.8;
    }
    const edge = Math.max(3, b.r);
    if (b.x < edge) { b.x = edge; b.vx = Math.abs(b.vx) * 0.7; }
    if (b.x > this.width - edge) { b.x = this.width - edge; b.vx = -Math.abs(b.vx) * 0.7; }
    if (b.y > this.groundY - 2 * b.r) { b.y = this.groundY - 2 * b.r; b.vy = -Math.abs(b.vy) * 0.5; }
    if (b.y === 0) b.vx *= Math.pow(0.35, s);
    if (this.now - b.born > BALL_MS) this.balls = this.balls.filter((o) => o !== b);
  }

  /** How a pet's body is squashed or stretched just now, as [x, y] scale factors. */
  shape(p) {
    if (p.state === 'poop') return [1.1, 0.84 + 0.03 * Math.sin((this.now - p.since) / 70)];
    if (p.state === 'stretch') { // three long, slow stretches
      const v = Math.sin(((this.now - p.since) / STRETCH_MS) * 3 * Math.PI) ** 2;
      return [1 + 0.28 * v, 1 - 0.2 * v];
    }
    return [1, 1];
  }

  snapshot() {
    return {
      pets: this.pets.map((p) => ({
        id: p.id, kind: p.kind, name: p.name, x: p.x, y: p.y, surface: p.surface, dir: p.dir,
        state: p.state, anim: p.anim, frame: p.frame, emote: p.emote?.type || null, shape: this.shape(p),
        want: p.want?.type || null, on: p.on || null,
      })),
      ball: this.ball ? { x: this.ball.x, y: this.ball.y } : null,
      balls: this.balls.map((b) => ({ x: b.x, y: b.y, r: b.r, look: b.look, spin: b.spin, age: this.now - b.born, left: BALL_MS - (this.now - b.born) })),
      poops: this.poops.map((q) => ({ x: q.x, age: this.now - q.born })),
      flyby: this.flyby ? { ...this.flyby, age: this.now - this.flyby.born } : null,
      bowl: this.bowl ? { x: this.bowl.x, food: this.bowl.food, ringing: this.now - this.bowl.ringAt < 700 } : null,
      effects: this.effects.map((e) => ({ ...e, age: this.now - e.born })),
    };
  }
}

function clamp(v, lo, hi) { return Math.max(lo, Math.min(hi, v)); }
