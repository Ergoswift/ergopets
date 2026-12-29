// Local-only persistence in the add-in's own browser storage.
// Pet state is never written into the workbook (that would pollute files
// and can clear Excel's undo history).
import { newStats } from '../engine/progress.js';
import { DEFAULT_SETTINGS, MODES } from '../engine/yard.js';
import { validPlace } from './places.js';

const KEY = 'ergopets.v1';
// The chosen city has its own entry, so nothing that rewrites, resets or
// upgrades the rest of the settings can lose it.
const PLACE_KEY = 'ergopets.place';

export function defaultState() {
  return {
    version: 2,
    yard: ['swifty', 'miso', 'capy'],
    custom: [],          // make-your-pet: {id, name, animal, colours:{coat,ears,chest}}
    names: {},           // renamed built-ins
    equipped: {},        // petId -> {head, eyes, neck}
    stats: newStats(),
    settings: { ...DEFAULT_SETTINGS, scene: 'auto', petSize: 1, weather: true, weatherPrecise: false, units: 'auto', events: 1 },
    sound: { volume: 0.5, match: true, on: { lofi: 0.5 } },   // on: {soundId: level}. Every visit starts muted.
    mode: { id: 'free', minutes: 0, until: null, day: null, sounds: false, pausedAt: null, rest: null },
    birthdays: {},       // made-up pets: the day they were created
  };
}

export function load(store = safeStorage()) {
  try {
    const raw = store?.getItem(KEY);
    if (!raw) return defaultState();
    return upgrade(JSON.parse(raw));
  } catch {
    return defaultState();
  }
}

const obj = (v) => (v && typeof v === 'object' && !Array.isArray(v) ? v : {});

/**
 * Fill in whatever an older version (or the pop-out window) didn't know about.
 * A save with a damaged part keeps everything else, and the pane still opens.
 * Things only Premium knows about are kept as they are.
 */
export function upgrade(s) {
  const d = defaultState();
  const sound = { ...d.sound, ...obj(s?.sound) }, mode = { ...d.mode, ...obj(s?.mode) };
  if (!(sound.volume >= 0 && sound.volume <= 1)) sound.volume = d.sound.volume;
  sound.on = s?.sound?.on ? obj(sound.on) : d.sound.on;
  if (!Object.hasOwn(MODES, mode.id)) Object.assign(mode, d.mode);
  if (!Object.hasOwn(MODES, mode.last)) delete mode.last;
  return { ...d, ...obj(s), version: d.version, yard: Array.isArray(s?.yard) ? s.yard : d.yard, custom: Array.isArray(s?.custom) ? s.custom.filter((c) => c?.id) : [],
    names: obj(s?.names), equipped: obj(s?.equipped), birthdays: obj(s?.birthdays), mail: obj(s?.mail),
    stats: { ...d.stats, ...obj(s?.stats) }, settings: { ...d.settings, ...obj(s?.settings) }, sound, mode };
}

/** The city chosen for the weather, or null. */
export function loadPlace(store = safeStorage()) {
  try { const p = JSON.parse(store?.getItem(PLACE_KEY)); return validPlace(p) ? p : null; } catch { return null; }
}
export function savePlace(p, store = safeStorage()) {
  try { if (p) store?.setItem(PLACE_KEY, JSON.stringify(p)); else store?.removeItem(PLACE_KEY); return true; } catch { return false; }
}

/** Another workbook's pane saved: `fn` gets the new state and city, so neither overwrites the other. */
export function onSavedElsewhere(fn) {
  globalThis.addEventListener?.('storage', (e) => { if ((e.key === KEY && e.newValue) || e.key === PLACE_KEY) fn(load(), loadPlace()); });
}

export function save(state, store = safeStorage()) {
  try { store?.setItem(KEY, JSON.stringify(state)); return true; } catch { return false; }
}

export function reset(store = safeStorage()) {
  try { store?.removeItem(KEY); } catch { /* ignore */ }
  return defaultState();
}

function safeStorage() {
  try { return globalThis.localStorage; } catch { return null; }
}
