// Wellbeing logic: break timing, the focus timer and which sounds go together.
// Pure functions and plain objects: no Office, DOM or audio code.
//
// Ground rules: nothing here interrupts, scores or
// reports anyone. Times are kept in memory only and never leave the pane.

import { makeRng } from './yard.js';

const MIN = 60000;

/**
 * Notices a natural pause after a long stretch of work. It only learns *when*
 * something happened, never what.
 *   - cues come in a lull, never while someone is typing
 *   - time away counts as a break, so it starts afresh
 *   - an ignored cue isn't repeated until another full stretch has passed
 */
export class BreakWatcher {
  constructor({ everyMs = 50 * MIN, lullMs = 20000, awayMs = 5 * MIN } = {}) {
    Object.assign(this, { everyMs, lullMs, awayMs });
    this.start = null;
    this.last = null;
  }

  activity(now) {
    if (this.start === null || now - this.last >= this.awayMs) this.start = now;
    this.last = now;
  }

  reset() { this.start = null; this.last = null; }

  /** True once, when it's a good moment for a break. */
  check(now) {
    if (this.start === null) return false;
    const quiet = now - this.last;
    if (quiet >= this.awayMs) { this.reset(); return false; }
    if (quiet < this.lullMs || this.last - this.start < this.everyMs) return false;
    this.start = this.last = now;
    return true;
  }
}

// ------------------------------------------------------------------ session timer
const READY_MS = 5 * MIN; // how long "another round?" stays before it slips away

/** Where a session is up to: { phase, left } or null. `mode` is the saved working mode. */
export function sessionAt(mode, now) {
  if (mode.id !== 'free') {
    if (!mode.until) return { phase: 'open' };
    return { phase: mode.pausedAt ? 'paused' : 'running', left: Math.max(0, mode.until - (mode.pausedAt || now)) };
  }
  if (!mode.rest || now >= mode.rest + READY_MS) return null;
  return now < mode.rest ? { phase: 'rest', left: mode.rest - now } : { phase: 'ready' };
}

export function pauseSession(mode, now) {
  if (mode.id !== 'free' && mode.until && !mode.pausedAt) mode.pausedAt = now;
}

/** Carry on where it stopped: the time spent paused doesn't count. */
export function resumeSession(mode, now) {
  if (!mode.pausedAt) return;
  const gap = Math.max(0, now - mode.pausedAt);
  mode.until += gap;
  mode.since += gap;
  mode.pausedAt = null;
}

/** How long to work before a break reminder, in minutes. Anything odd in a save means the usual 50. */
export const BREAK_EVERY = [25, 50, 90];
export const breakEvery = (minutes) => (BREAK_EVERY.includes(minutes) ? minutes : 50);

/** A break after a timed focus: 5 minutes, or 10 after a long one. */
export const restFor = (minutes) => (minutes >= 50 ? 10 : 5) * MIN;

// ------------------------------------------------------------------ sounds
/** Sounds people can pick. "Rain when it rains" controls the `nature` one. */
export const SOUNDS = [
  { id: 'lofi', name: 'Lofi' },
  { id: 'rain', name: 'Rain', nature: true },
];
const KNOWN = new Set(SOUNDS.map((s) => s.id));

/** The sounds Focus brings, if the person asked for them. */
export const MODE_SOUNDS = { focus: { lofi: 0.4, rain: 0.4 } };

/** How hard it rains in the sounds, for the weather outside. */
const RAIN = { drizzle: 0.3, rain: 0.6, storm: 0.7 };

/** What should be heard: { soundId: level }. Sounds this version doesn't have are left out. */
export function chooseMix({ sound, modeSounds = null, kind = 'clear' }) {
  if (modeSounds) return { ...modeSounds };
  const mix = Object.fromEntries(Object.entries(sound.on).filter(([id, v]) => KNOWN.has(id) && v > 0 && v <= 1));
  if (!sound.match) return mix;
  delete mix.rain;
  return RAIN[kind] ? { ...mix, rain: RAIN[kind] } : mix;
}

// ------------------------------------------------------------------ lofi
// Mellow seventh and ninth chords, as MIDI notes, bass note first.
const PROGRESSIONS = [
  [[38, 53, 57, 60, 64], [43, 53, 59, 64, 69], [36, 52, 55, 59, 62], [45, 55, 60, 64, 71]],
  [[41, 52, 57, 60, 64], [40, 50, 55, 59, 62], [38, 53, 57, 60, 64], [36, 52, 55, 59, 64]],
  [[45, 55, 60, 64, 67], [38, 53, 57, 60, 65], [43, 53, 57, 59, 64], [36, 52, 55, 59, 67]],
  [[41, 55, 57, 60, 64], [43, 53, 57, 59, 64], [40, 55, 59, 62, 66], [45, 55, 59, 60, 64]],
];
const SCALE = [67, 69, 72, 74, 76, 79, 81]; // five notes that suit every chord above

/** A short tune, stepping up and down the scale. The same number always gives the same tune. */
function tune(n) {
  const rng = makeRng(n * 7919 + 17);
  let i = 1 + Math.floor(rng() * 5), beat = rng() < 0.5 ? 0.5 : 1;
  const notes = [];
  while (beat < 3.6 && notes.length < 5) {
    const beats = [0.5, 0.5, 1, 1.5][Math.floor(rng() * 4)];
    notes.push({ beat, midi: SCALE[i], beats: beats + 0.4 });
    i = Math.max(0, Math.min(SCALE.length - 1, i + [-2, -1, -1, 1, 1, 2][Math.floor(rng() * 6)]));
    beat += beats;
  }
  return notes;
}

/**
 * One bar of lofi as a list of events, times in beats (4 to a bar). Music is
 * made up as it plays, so there are no recordings to license or download.
 */
export function lofiBar(bar, rng) {
  const chords = PROGRESSIONS[Math.floor(bar / 8) % PROGRESSIONS.length];
  const [root, ...notes] = chords[bar % 4];
  const ev = [{ type: 'bass', beat: 0, midi: root, beats: 1.7, vel: 0.9 }];
  if (rng() < 0.7) ev.push({ type: 'bass', beat: 2.5, midi: root + (rng() < 0.25 ? 7 : 0), beats: 1.2, vel: 0.65 });
  notes.forEach((midi, i) => ev.push({ type: 'keys', beat: i * 0.035, midi, beats: 3.5, vel: 0.6 + rng() * 0.2 }));
  if (rng() < 0.4) notes.slice(1).forEach((midi) => ev.push({ type: 'keys', beat: 2.58, midi, beats: 1.2, vel: 0.3 + rng() * 0.1 }));
  // a tune is played, answered by a gap, then comes back: it should feel like a song, not a wind chime
  const section = Math.floor(bar / 8), place = bar % 8;
  if (section % 3 !== 0 && [0, 2, 4, 5].includes(place)) {
    for (const n of tune(section * 2 + (place === 5 ? 1 : 0))) if (rng() < 0.92) ev.push({ type: 'bell', ...n, vel: 0.42 + rng() * 0.18 });
  }
  if (bar % 16 >= 2) { // two bars of just chords now and then
    ev.push({ type: 'kick', beat: 0, vel: 0.9 }, { type: 'kick', beat: rng() < 0.5 ? 2.58 : 2, vel: 0.7 });
    if (rng() < 0.25) ev.push({ type: 'kick', beat: 3.58, vel: 0.4 });
    ev.push({ type: 'snare', beat: 1.02, vel: 0.6 }, { type: 'snare', beat: 3.02, vel: 0.65 });
    for (let i = 0; i < 8; i++) if (i % 2 === 0 || rng() < 0.75) ev.push({ type: 'hat', beat: i / 2 + (i % 2 ? 0.09 : 0), vel: (i % 2 ? 0.25 : 0.4) * (0.7 + rng() * 0.3) });
  }
  return ev;
}
