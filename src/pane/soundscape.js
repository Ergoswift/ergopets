// Ambient soundscape. Every sound is made on the spot with Web Audio: no
// recordings, downloads, streaming or licences, and it works offline.
// What to play is decided in engine/wellbeing.js; this file only makes noise.
import { makeRng } from '../engine/yard.js';
import { lofiBar } from '../engine/wellbeing.js';

const LOOKAHEAD = 2;      // seconds planned ahead, so slowed background timers don't cause gaps
const TICK_MS = 400;
const SEAM = 0.5;         // seconds of cross-fade that hide a loop's join
const hz = (midi) => 440 * 2 ** ((midi - 69) / 12);

// ------------------------------------------------------------------ textures
/** A seamless stereo loop. fill(rate, n, rng) returns one channel of samples. */
function loopBuffer(ctx, seconds, seed, fill) {
  const rate = ctx.sampleRate;
  const n = Math.floor(seconds * rate), seam = Math.floor(SEAM * rate);
  const buf = ctx.createBuffer(2, n, rate);
  for (let ch = 0; ch < 2; ch++) {
    const src = fill(rate, n + seam, makeRng(seed + ch * 101));
    const out = buf.getChannelData(ch);
    out.set(src.subarray(0, n));
    for (let i = 0; i < seam; i++) {
      const t = (i / seam) * (Math.PI / 2);
      out[i] = src[i] * Math.sin(t) + src[n + i] * Math.cos(t);
    }
  }
  return buf;
}

function normalise(a, rms = 0.2) {
  let sum = 0;
  for (const v of a) sum += v * v;
  const k = rms / (Math.sqrt(sum / a.length) || 1);
  for (let i = 0; i < a.length; i++) a[i] *= k;
  return a;
}

function pink(rate, n, rng) {
  const out = new Float32Array(n);
  let a = 0, b = 0, c = 0;
  for (let i = 0; i < n; i++) {
    const w = rng() * 2 - 1;
    a = 0.99765 * a + w * 0.099046;
    b = 0.963 * b + w * 0.2965164;
    c = 0.57 * c + w * 1.0526913;
    out[i] = a + b + c + w * 0.1848;
  }
  return normalise(out);
}

function brown(rate, n, rng) {
  const out = new Float32Array(n);
  let v = 0;
  for (let i = 0; i < n; i++) { v = (v + 0.02 * (rng() * 2 - 1)) / 1.02; out[i] = v; }
  return normalise(out);
}

/**
 * Snaps of plain noise. They must never have a pitch: a short tone that dies
 * away is exactly what a bubble or a wet mouth sounds like.
 */
function snap(out, at, amp, tau, soft, rng) {
  const len = Math.min(out.length - at, Math.ceil(tau * 6));
  let low = 0;
  for (let i = 0; i < len; i++) {
    low += (1 - soft) * ((rng() * 2 - 1) - low);
    out[at + i] += amp * low * Math.exp(-i / tau);
  }
}

function raindrops(rate, n, rng) {
  const out = new Float32Array(n);
  for (let k = 0; k < (n / rate) * 140; k++) snap(out, Math.floor(rng() * n), 0.3 * rng() ** 3, (0.0004 + rng() * 0.0016) * rate, 0.3 + rng() * 0.4, rng);
  return out;
}

/** The odd speck on an old record: barely there. */
function dust(rate, n, rng) {
  const out = new Float32Array(n);
  for (let k = 0; k < (n / rate) * 2.5; k++) snap(out, Math.floor(rng() * n), 0.03 + 0.12 * rng() ** 3, 0.0003 * rate, 0.4, rng);
  return out;
}

const TEXTURES = {
  pink: (c) => loopBuffer(c, 9, 11, pink),
  brown: (c) => loopBuffer(c, 11, 23, brown),
  drops: (c) => loopBuffer(c, 10, 37, raindrops),
  dust: (c) => loopBuffer(c, 12, 53, dust),
  room: (c) => echo(c, 1.1, 0.2, 0.3),
};

/** An echo to convolve with: noise that fades and dulls. */
function echo(ctx, seconds, tau, dull) {
  const rate = ctx.sampleRate, n = Math.floor(seconds * rate);
  const buf = ctx.createBuffer(2, n, rate);
  for (let ch = 0; ch < 2; ch++) {
    const rng = makeRng(301 + ch), d = buf.getChannelData(ch);
    let low = 0;
    for (let i = Math.floor(0.018 * rate); i < n; i++) {
      low += (1 - Math.min(0.92, dull + (i / n) * 0.5)) * ((rng() * 2 - 1) - low);
      d[i] = low * Math.exp(-i / rate / tau);
    }
  }
  return buf;
}

// Instruments are worked out once per note at half rate: plenty for something this mellow.
const HALF = 24000;
/** An electric piano: a struck tine under a soft, round body. */
function pianoNote(ctx, midi) {
  const n = Math.floor(3.4 * HALF), buf = ctx.createBuffer(1, n, HALF), d = buf.getChannelData(0), w = (2 * Math.PI * hz(midi)) / HALF;
  for (let i = 0; i < n; i++) {
    const t = i / HALF, body = Math.exp(-t / 1.15) * (1 - i / n), tine = Math.exp(-t / 0.09);
    d[i] = Math.min(1, t / 0.006) * body * (Math.sin(w * i + (0.25 + 0.9 * Math.exp(-t / 0.35)) * Math.sin(w * i)) * 0.8 + tine * 0.1 * Math.sin(w * i * 4));
  }
  return buf;
}
/** One drum hit, from noise and (for the snare) a little wooden body. */
function hit(ctx, seconds, tau, body, bright) {
  const n = Math.floor(seconds * ctx.sampleRate), buf = ctx.createBuffer(1, n, ctx.sampleRate), d = buf.getChannelData(0), rng = makeRng(9);
  let low = 0;
  for (let i = 0; i < n; i++) {
    const t = i / ctx.sampleRate, v = rng() * 2 - 1;
    low += 0.35 * (v - low);
    d[i] = (bright ? v - low : low) * Math.exp(-t / tau) + body * Math.sin(2 * Math.PI * 185 * t) * Math.exp(-t / 0.045);
  }
  return buf;
}

// ------------------------------------------------------------------ layers
const TRIM = { lofi: 1.8, rain: 0.65 };

/**
 * Build one sound. Works with a live or an offline context (tests render it).
 * Returns { schedule(from, to), stop(at) }.
 */
export function createLayer(ctx, id, out, { rng = makeRng(Date.now() % 1e6), textures = new Map(), tempo = 74 } = {}) {
  // Evens out the loudness, so the same slider position sounds about the same.
  const trim = ctx.createGain();
  trim.gain.value = TRIM[id] ?? 1;
  trim.connect(out);
  out = trim;
  const sources = [];
  const t0 = ctx.currentTime;
  const texture = (name) => {
    if (!textures.has(name)) textures.set(name, TEXTURES[name](ctx));
    return textures.get(name);
  };
  const gain = (v, to = out) => { const g = ctx.createGain(); g.gain.value = v; g.connect(to); return g; };
  const filter = (type, f, q, to) => {
    const n = ctx.createBiquadFilter();
    n.type = type; n.frequency.value = f; n.Q.value = q; n.connect(to);
    return n;
  };
  const loop = (name, to, rate = 1) => {
    const s = ctx.createBufferSource();
    s.buffer = texture(name); s.loop = true; s.playbackRate.value = rate;
    s.connect(to); s.start(t0, rng() * s.buffer.duration);
    sources.push(s);
  };
  /** Slowly sways a parameter up and down. */
  const sway = (param, f, depth) => {
    const o = ctx.createOscillator();
    o.frequency.value = f;
    o.connect(gain(depth, param)); o.start(t0);
    sources.push(o);
  };
  const pan = (v, to) => { const p = ctx.createStereoPanner(); p.pan.value = v; p.connect(to); return p; };
  /** A single tone with a soft start and an exponential fade. */
  const tone = (type, f, at, dur, level, to, attack = 0.01) => {
    const o = ctx.createOscillator(), g = ctx.createGain();
    o.type = type; o.frequency.setValueAtTime(f, at);
    g.gain.setValueAtTime(0, at);
    g.gain.linearRampToValueAtTime(level, at + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, at + Math.max(attack + 0.02, dur));
    o.connect(g); g.connect(to); o.start(at); o.stop(at + dur + 0.05);
    return o;
  };
  /** Plays a ready-made sound once. */
  const once = (buffer, at, level, to, { rate = 1, cut = 0 } = {}) => {
    const s = ctx.createBufferSource(), g = ctx.createGain();
    s.buffer = buffer; s.playbackRate.value = rate;
    g.gain.setValueAtTime(level, at);
    if (cut) g.gain.setTargetAtTime(0, at + cut, 0.12);
    s.connect(g); g.connect(to); s.start(at);
    if (cut) s.stop(at + cut + 0.8);
  };
  const made = (key, make) => { if (!textures.has(key)) textures.set(key, make()); return textures.get(key); };
  const reverb = (name, to) => { const c = ctx.createConvolver(); c.buffer = texture(name); c.connect(to); return c; };

  let schedule = () => {};

  switch (id) {
    case 'rain':
      loop('pink', filter('highpass', 500, 0.5, filter('lowpass', 7500, 0.5, gain(0.75))));
      loop('brown', filter('lowpass', 400, 0.5, gain(0.35)));
      loop('drops', gain(0.9));
      break;
    case 'lofi': {
      // Warm and close: soft electric piano, round bass and brushed drums in a small room.
      const tape = ctx.createDelay(0.1);
      tape.delayTime.value = 0.02;
      sway(tape.delayTime, 0.35, 0.00035);
      const warm = filter('lowpass', 2600, 0.2, gain(0.6));
      const duck = gain(1, warm);  // dips a touch under each kick
      tape.connect(duck);
      const keys = pan(0, tape);
      sway(keys.pan, 0.23, 0.22);
      keys.connect(gain(0.35, reverb('room', gain(0.4))));
      const low = filter('lowpass', 420, 0.3, gain(0.55));
      const drums = filter('lowpass', 6800, 0.2, gain(0.4));
      loop('dust', gain(0.5));
      loop('pink', filter('highpass', 2500, 0.3, gain(0.008)));
      const beat = 60 / tempo;
      let bar = 16 * Math.floor(rng() * 40), next = t0 + 0.1; // start somewhere new each time
      const piano = (midi) => made(`piano-${midi}`, () => pianoNote(ctx, midi));
      const snare = made('snare', () => hit(ctx, 0.3, 0.055, 0.35, false)), hat = made('hat', () => hit(ctx, 0.09, 0.014, 0, true));
      const play = (e, at) => {
        const f = e.midi && hz(e.midi), dur = (e.beats || 0) * beat;
        if (e.type === 'keys') once(piano(e.midi), at, 0.15 * e.vel, keys, { cut: dur });
        else if (e.type === 'bell') once(piano(e.midi), at, 0.2 * e.vel, keys, { cut: dur });
        else if (e.type === 'bass') { tone('sine', f, at, dur, 0.42 * e.vel, low, 0.025); tone('triangle', f, at, dur * 0.6, 0.12 * e.vel, low, 0.025); }
        else if (e.type === 'kick') {
          tone('sine', 110, at, 0.26, 0.7 * e.vel, drums, 0.004).frequency.exponentialRampToValueAtTime(46, at + 0.09);
          duck.gain.setTargetAtTime(0.78, at, 0.012);
          duck.gain.setTargetAtTime(1, at + 0.09, 0.11);
        } else if (e.type === 'snare') once(snare, at, 0.5 * e.vel, drums);
        else if (e.type === 'hat') once(hat, at, 0.22 * e.vel, drums);
      };
      schedule = (from, to) => {
        if (next < from) next = from + 0.05;
        while (next < to) {
          for (const e of lofiBar(bar, rng)) play(e, next + e.beat * beat);
          bar += 1;
          next += 4 * beat;
        }
      };
      break;
    }
    default: throw new Error(`Unknown sound: ${id}`);
  }
  return { schedule, stop(at) { for (const s of sources) s.stop(at); } };
}

// ------------------------------------------------------------------ player
/** Plays a mix ({ soundId: level }) and fades smoothly between mixes. */
export class Soundscape {
  constructor({ volume = 0.5, AudioCtx = globalThis.AudioContext || globalThis.webkitAudioContext } = {}) {
    this.AudioCtx = AudioCtx;
    this.volume = volume;
    this.playing = false;
    this.layers = new Map();
    this.textures = new Map();
    this.ctx = null;
  }

  get supported() { return !!this.AudioCtx; }

  /** Start, or cross-fade to, a mix. Call it from a click: browsers insist. */
  play(mix, { fade = 1.5, tempo = 74 } = {}) {
    if (!this.supported) return false;
    if (!this.ctx) {
      this.ctx = new this.AudioCtx({ latencyHint: 'playback' });
      const limiter = this.ctx.createDynamicsCompressor(); // catches peaks when many sounds overlap
      limiter.threshold.value = -12;
      limiter.ratio.value = 8;
      limiter.connect(this.ctx.destination);
      this.master = this.ctx.createGain();
      this.master.gain.value = loudness(this.volume);
      this.master.connect(limiter);
    }
    clearTimeout(this.sleepTimer);
    this.ctx.resume().catch(() => {});
    this.playing = true;
    for (const id of [...this.layers.keys()]) if (!mix[id] || (id === 'lofi' && this.layers.get(id).tempo !== tempo)) this.drop(id, fade);
    for (const [id, level] of Object.entries(mix)) {
      if (!level) continue;
      let l = this.layers.get(id);
      if (!l) {
        const out = this.ctx.createGain();
        out.gain.value = 0;
        out.connect(this.master);
        l = { out, tempo, ...createLayer(this.ctx, id, out, { textures: this.textures, tempo }) };
        this.layers.set(id, l);
      }
      l.level = level;
      this.ramp(l.out.gain, loudness(level), fade);
    }
    this.timer ||= setInterval(() => this.tick(), TICK_MS);
    this.tick();
    return true;
  }

  stop(fade = 0.5) {
    if (!this.playing) return;
    this.playing = false;
    clearInterval(this.timer);
    this.timer = null;
    for (const id of [...this.layers.keys()]) this.drop(id, fade);
    // let the audio device rest once everything has faded
    this.sleepTimer = setTimeout(() => { if (!this.playing) this.ctx.suspend().catch(() => {}); }, fade * 1000 + 300);
  }

  setVolume(v) {
    this.volume = v;
    if (this.ctx) this.ramp(this.master.gain, loudness(v), 0.1);
  }

  /** The mix being played, for the screen and for tests. */
  get mix() { return Object.fromEntries([...this.layers].map(([id, l]) => [id, l.level])); }

  tick() {
    const now = this.ctx.currentTime;
    for (const l of this.layers.values()) l.schedule(now, now + LOOKAHEAD);
  }

  drop(id, fade) {
    const l = this.layers.get(id);
    this.layers.delete(id);
    this.ramp(l.out.gain, 0, fade);
    l.stop(this.ctx.currentTime + fade + 0.1);
    setTimeout(() => l.out.disconnect(), fade * 1000 + 250);
  }

  ramp(param, to, seconds) {
    const t = this.ctx.currentTime;
    const from = param.value;
    param.cancelScheduledValues(t);
    param.setValueAtTime(from, t);
    param.linearRampToValueAtTime(to, t + seconds);
  }
}

/** Slider position to gain: hearing is roughly logarithmic, so square it. */
function loudness(v) { return v * v * 1.6; }
