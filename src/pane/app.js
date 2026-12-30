import { Yard, makeRng } from '../engine/yard.js';
import { ACCESSORIES, isUnlocked, lockReason, recordVisit, isBirthday } from '../engine/progress.js';
import { SpriteBank, drawAccessories } from '../render/sprites.js';
import { BreakWatcher, SOUNDS as AMBIENT, MODE_SOUNDS, chooseMix, sessionAt, pauseSession, resumeSession, restFor, breakEvery } from '../engine/wellbeing.js';
import { STORE, IN_SHEETS } from './channel.js';
import { Soundscape } from './soundscape.js';
import { load, save, reset, upgrade, loadPlace, savePlace, onSavedElsewhere } from './storage.js';
import { connectExcel } from './excel-adapter.js';
import { connectSheets } from './sheets-adapter.js';
import { createMail } from './mail.js';
import { drawPostie } from '../render/postie.js';
import { getWeather, LABELS, formatTemp, useFahrenheit } from './weather.js';
import { findPlaces } from './places.js';
import { drawPix, drawBall, drawCloud, drawPoop, drawWant, drawEffect, drawFlyby, visitors, drawStudy, drawLaptop, drawSprout } from './art.js';
import { POPOUT, waysOut, openWindow, reachPane, openInBrowser, unpack, floatOnTop, badgeWay, floatBadge } from './popout.js';
import { makeBadge, clock } from './badge.js';

const MAX_IN_YARD = 4;
const SOUNDS = { swift: 'Chirp!', cat: 'Mew!', dog: 'Woof!', capybara: 'Squeak!', frog: 'Ribbit!' };
const $ = (id) => document.getElementById(id);

let data, bank, yard, state, mail, scenes = {};
let px = 1;          // device pixels per world pixel
let theme = 'day';   // scenery: 'day' | 'night'
let officeDark = false;
let weather = null;    // today's weather, or null (no live weather)
let tzPlaces = null;
const weatherOverride = new URLSearchParams(location.search).get('weather');
const today = () => new Date();
const isoToday = () => { const d = today(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };

// ------------------------------------------------------------------ pets
/** Made-up pets this version can't draw are kept in the save, but not shown. */
const drawable = (c) => data.recolour[c.animal] && ['coat', 'ears', 'chest'].every((k) => /^#[0-9a-f]{6}$/i.test(c.colours?.[k]));
function allPets() {
  const builtIns = Object.values(data.pets).map((p) => ({ id: p.id, kind: p.id, name: state.names[p.id] || p.name, custom: false, animal: p.animal }));
  const customs = state.custom.filter(drawable).map((c) => ({ ...c, kind: data.recolour[c.animal].base, custom: true }));
  return [...builtIns, ...customs];
}
const petById = (id) => allPets().find((p) => p.id === id) || mail?.petOf(id); // or a colleague's pet, here with a letter
const festive = () => today().getMonth() === 11;
/** What a pet has on. In December everyone gets a Santa hat, unless you've chosen otherwise. */
const outfit = (id) => ({ ...(festive() ? { head: 'santa-hat' } : {}), ...state.equipped[id] });
const equippedIds = (id) => Object.values(outfit(id)).filter(Boolean);
const petCtx = (id) => ({ birthday: data.pets[id]?.birthday || state.birthdays?.[id] });
const wearable = (id) => equippedIds(id).filter((a) => {
  const acc = ACCESSORIES.find((x) => x.id === a);
  return acc && isUnlocked(acc, state.stats, today(), petCtx(id));
});
const persist = () => { save(state); pane?.send({ type: 'state', state, place }); };

/** Using the pane or the workbook counts as today's visit, even if the pane was never closed overnight. */
function visit() {
  if (state.stats.lastVisit === isoToday()) return;
  state.stats = recordVisit(state.stats, today());
  persist();
}

/** Two workbooks have two panes but one set of pets: take over what the other one saved. */
function adopt(next, nextPlace) {
  const { settings: was, mode } = state, moved = JSON.stringify(place) !== JSON.stringify(nextPlace);
  state = next;
  place = nextPlace;
  if (out) return; // the pets are in their own window, which heard this too
  const s = state.settings;
  if (moved || s.weather !== was.weather || s.weatherPrecise !== was.weatherPrecise) refreshWeather();
  mail.refresh();
  Object.assign(yard.settings, s);
  if (s.petSize !== was.petSize) resize();
  syncYardPets();
  followMode(mode);
  scape.setVolume(state.sound.volume);
  showSettings();
  applyTheme();
  showSound();
  chipNoteUntil = Math.min(chipNoteUntil, Date.now() + 8000);
  refreshChip();
  if ($('phone').hidden) return;
  if (view === 'pets') renderPetList();
  if (view === 'wardrobe') renderWardrobe();
  if (view === 'modes') renderModes();
}

/** Focus was started, paused or ended in the other workbook. Sound never starts here because of it. */
function followMode(was) {
  const now = state.mode;
  yard.setMode(now.id);
  if (now.pausedAt && !was.pausedAt) hush();
  if (!now.pausedAt && was.pausedAt) unhush();
  if (modeSounds && !(now.sounds && MODE_SOUNDS[now.id])) syncModeSounds();
  showMode();
  showBadge();
}

// ------------------------------------------------------------------ world size
function measure() {
  const dpr = window.devicePixelRatio || 1;
  px = Math.max(1, Math.round(dpr)) * Number(state.settings.petSize || 1);
  const c = $('yard');
  c.width = Math.max(96, Math.ceil((window.innerWidth * dpr) / px));
  c.height = Math.max(120, Math.ceil((window.innerHeight * dpr) / px));
  return { w: c.width, h: c.height, cssPerWorld: c.getBoundingClientRect().width / c.width || px / dpr };
}

let cssPerWorld = 1;
function resize() {
  const m = measure();
  cssPerWorld = m.cssPerWorld;
  skyCache = null;
  yard?.resize(m.w, m.h);
  placeBowl();
  updatePerches();
}

/** The top bar and the open phone are platforms pets can stand on. */
function updatePerches() {
  if (!yard) return;
  const toWorld = (r, id, inset = 0) => ({ id, x0: (r.left + inset) / cssPerWorld, x1: (r.right - inset) / cssPerWorld, y: r.top / cssPerWorld });
  const list = [toWorld($('chip').getBoundingClientRect(), 'chip', 8)];
  if (!$('phone').hidden) list.push(toWorld($('phone').getBoundingClientRect(), 'phone', 20));
  yard.setPerches(list);
}

// ------------------------------------------------------------------ yard
/** How high a pet's back is above its feet, read off its drawing. */
function backHeight(rows) {
  const top = rows.findIndex((r) => [...r.slice(11, 19)].filter((c) => c !== '.').length >= 5);
  return Math.max(8, 28 - top);
}

function buildYard() {
  const anims = {}, speeds = {}, flyers = {}, nonClimbers = {}, backs = {};
  for (const [id, p] of Object.entries(data.pets)) {
    anims[id] = Object.fromEntries(Object.entries(p.states).map(([s, f]) => [s, f.length]));
    speeds[id] = p.speed;
    backs[id] = backHeight(p.states.idle[0].rows);
    if (p.canFly) flyers[id] = true;
    if (p.animal === 'capybara') nonClimbers[id] = true; // capybaras prefer to lounge
  }
  const c = $('yard');
  yard = new Yard({ width: c.width, height: c.height, anims, durations: data.durations, speeds, flyers, nonClimbers, backs,
    rng: makeRng(Date.now() % 100000), settings: { ...state.settings, maxBalls: 5 } });
  for (const id of mail.inYard()) {
    const p = petById(id);
    if (p) yard.addPet({ id: p.id, kind: p.kind, name: p.name });
  }
  yard.on('petted', ({ id, x, y }) => {
    state.stats.petCount += 1;
    persist();
    const p = petById(id);
    popText(`${SOUNDS[p?.animal] || '♥'} +1 pat`, x, y - 20);
    if (state.stats.petCount >= 2 && !state.toldAboutCarrying) { state.toldAboutCarrying = true; persist(); setChipNote('Press and hold a pet to pick it up', 12000); }
  });
  yard.on('treat', () => popText('Yum!', yard.width / 2, yard.groundY - 40));
  yard.on('ate', ({ x, y }) => popText('Nom!', x, y - 34));
  yard.on('break', ({ id, type }) => setChipNote(`${petById(id)?.name} is ${type === 'stretch' ? 'having a stretch' : 'watching the clouds'}`, 20000));
  yard.on('want', ({ id, type }) => setChipNote(`${petById(id)?.name} ${{ pat: 'would love a pat', ball: 'wants to play ball', food: 'is peckish' }[type]}`, 20000));
  yard.on('thanks', () => { chipNoteUntil = 0; refreshChip(); });
  yard.setMode(state.mode.id);
}

function syncYardPets() {
  const want = new Set(mail.inYard());
  for (const p of [...yard.pets]) if (!want.has(p.id)) yard.removePet(p.id);
  for (const id of want) if (!yard.pet(id)) { const p = petById(id); if (p) yard.addPet({ id: p.id, kind: p.kind, name: p.name }); }
}

function popText(text, wx, wy) {
  const el = document.createElement('div');
  el.className = 'pop';
  el.textContent = text;
  el.style.left = `${wx * cssPerWorld}px`;
  el.style.top = `${wy * cssPerWorld}px`;
  $('fx').append(el);
  setTimeout(() => el.remove(), 1500);
}

// ------------------------------------------------------------------ theme
function sceneTheme() {
  const s = state.settings.scene || 'auto';
  if (s !== 'auto') return s;
  const h = today().getHours();
  return h >= 6 && h < 18 ? 'day' : 'night';
}

function applyTheme() {
  theme = sceneTheme();
  const dark = theme === 'night' || officeDark;
  document.body.classList.toggle('theme-dark', dark);
  document.body.classList.toggle('theme-light', !dark);
  $('chip-icon').innerHTML = weatherIcon(weather?.kind || 'clear', theme === 'night');
  skyCache = null;
  if (scape.playing && state.sound.match && !modeSounds) playSound(6); // the weather or the time of day moved on
}

function detectOfficeDark() {
  try {
    const bg = globalThis.Office?.context?.officeTheme?.bodyBackgroundColor;
    if (bg && /^#?[0-9a-f]{6}$/i.test(bg)) {
      const n = parseInt(bg.replace('#', ''), 16);
      const lum = (0.299 * (n >> 16) + 0.587 * ((n >> 8) & 255) + 0.114 * (n & 255)) / 255;
      return lum < 0.45;
    }
  } catch { /* not in Office */ }
  return false;
}

// ------------------------------------------------------------------ weather
const SUN = '<circle cx="12" cy="12" r="4.6" fill="#FFC83D" stroke="#F2A62B" stroke-width="1.6"/><path d="M12 2.5v2.4M12 19.1v2.4M2.5 12h2.4M19.1 12h2.4M5.3 5.3L7 7M17 17l1.7 1.7M5.3 18.7L7 17M17 7l1.7-1.7" stroke="#F2A62B" stroke-width="2" stroke-linecap="round"/>';
const MOON = '<path d="M19.5 14.5A8 8 0 1 1 9.5 4.5a6.5 6.5 0 0 0 10 10z" fill="#F4E9C8" stroke="#D8C89A" stroke-width="1.2"/>';
const CLOUD = (x = 0, y = 0, fill = '#FFFFFF', stroke = '#9AA6C0') => `<path transform="translate(${x} ${y})" d="M7 19h10.5a4 4 0 0 0 .4-8 5.5 5.5 0 0 0-10.6-1.2A4.6 4.6 0 0 0 7 19z" fill="${fill}" stroke="${stroke}" stroke-width="1.5" stroke-linejoin="round"/>`;
const DROPS = '<path d="M9 20.5l-1 2M13 20.5l-1 2M17 20.5l-1 2" stroke="#5AA9E6" stroke-width="1.8" stroke-linecap="round"/>';
const FLAKES = '<path d="M9 21.5h.01M13 22.5h.01M17 21.5h.01" stroke="#9FC9F0" stroke-width="2.6" stroke-linecap="round"/>';
const BOLT = '<path d="M13 17l-2.5 4h3l-2 3.5" stroke="#FFC83D" stroke-width="1.8" fill="none" stroke-linecap="round" stroke-linejoin="round"/>';
const FOG = '<path d="M4 20h16M6 23h12" stroke="#9AA6C0" stroke-width="1.8" stroke-linecap="round"/>';

function weatherIcon(kind, night) {
  const orb = night ? MOON : SUN;
  const lift = (inner) => `<g transform="translate(0 -2.5)">${inner}</g>`;
  const body = {
    clear: orb,
    partly: `<g transform="translate(-3 -4) scale(.85)">${orb}</g>${CLOUD(1, 1)}`,
    cloudy: `${CLOUD(-3, -3, '#E8ECF6')}${CLOUD(1, 1)}`,
    fog: `${lift(CLOUD())}${FOG}`,
    drizzle: `<g transform="translate(-3 -6) scale(.8)">${orb}</g>${lift(CLOUD(1, 0))}${DROPS}`,
    rain: `${lift(CLOUD(0, 0, '#DCE3F0'))}${DROPS}`,
    snow: `${lift(CLOUD())}${FLAKES}`,
    storm: `${lift(CLOUD(0, 0, '#B8C1D6', '#6D7894'))}${BOLT}`,
  }[kind] || orb;
  return `<svg viewBox="0 0 24 26" aria-hidden="true">${body}</svg>`;
}

function renderWeatherCard() {
  const card = $('weather-card');
  const night = theme === 'night';
  if (!weather) {
    const off = !state.settings.weather;
    card.innerHTML = `<div class="w-top">${weatherIcon('clear', night)}<div><div class="w-label">${night ? 'Night time' : 'Day time'}</div>
      <div class="w-small">${off ? 'Local weather is off. Turn it on in PetPhone › Settings.' : 'Live weather isn’t connected yet, so the yard shows plain ' + (night ? 'night' : 'day') + '.'}</div></div></div>`;
    return;
  }
  const units = state.settings.units;
  const f = units === 'f' || (units !== 'c' && useFahrenheit());
  const rain = weather.rainChance != null ? `${weather.rainChance}%` : weather.rainMm != null ? `${weather.rainMm} mm` : '–';
  card.innerHTML = `<div class="w-top">${weatherIcon(weather.kind, night)}<div><div class="w-now">${formatTemp(weather.temp, f)}</div>
    <div class="w-label">${LABELS[weather.kind]}</div></div></div>
    <div class="w-row"><span>High ${formatTemp(weather.high, f)}</span><span>Low ${formatTemp(weather.low, f)}</span><span>Rain ${rain}</span></div>
    <div class="w-foot"><span>${escapeHtml(weather.place)}${weather.approx ? ' (from your time zone)' : ''}<br><button class="link" id="w-city">${weather.approx ? 'Set my city' : 'Change city'}</button></span>
      <span class="w-info"><button aria-label="Where this comes from">i</button><span class="w-tip" role="tooltip">${weather.sourceUrl ? `Weather data from <a href="${weather.sourceUrl}" target="_blank" rel="noopener">${escapeHtml(weather.source)}</a>, used under CC BY 4.0.` : escapeHtml(weather.source)}</span></span></div>`;
  $('w-city').addEventListener('click', (e) => { e.stopPropagation(); hideWeatherCard(); openPhone('settings'); $('set-place').scrollIntoView({ block: 'center' }); $('set-place').focus(); });
}

function escapeHtml(t) { return String(t).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c])); }

async function refreshWeather() {
  try {
    tzPlaces ||= await (await fetch(new URL('../assets/tz-places.json', import.meta.url))).json();
  } catch { tzPlaces = {}; }
  weather = await getWeather({ enabled: state.settings.weather !== false, precise: !!state.settings.weatherPrecise, place, tzPlaces, override: weatherOverride });
  applyTheme();
  if (!$('weather-card').hidden) renderWeatherCard();
}

let cardByHover = false;
function showWeatherCard(byHover) { cardByHover = byHover; renderWeatherCard(); $('weather-card').hidden = false; $('chip-icon').setAttribute('aria-expanded', 'true'); }
function hideWeatherCard() { $('weather-card').hidden = true; $('chip-icon').setAttribute('aria-expanded', 'false'); }

function setupWeather() {
  const card = $('weather-card'), icon = $('chip-icon');
  icon.addEventListener('click', (e) => {
    e.stopPropagation();
    if (card.hidden) showWeatherCard(false);
    else if (cardByHover) cardByHover = false; // it was only peeking: a click keeps it
    else hideWeatherCard();
  });
  let timer;
  const later = (ms, fn) => (e) => { if (e.pointerType === 'mouse') { clearTimeout(timer); timer = setTimeout(fn, ms); } };
  icon.addEventListener('pointerenter', later(200, () => { if (card.hidden) showWeatherCard(true); }));
  card.addEventListener('pointerenter', () => clearTimeout(timer));
  for (const el of [icon, card]) el.addEventListener('pointerleave', later(350, () => { if (cardByHover && !card.hidden) hideWeatherCard(); }));
  document.addEventListener('click', (e) => { if (!card.hidden && !card.contains(e.target)) hideWeatherCard(); });
  setInterval(refreshWeather, 30 * 60 * 1000);
}

// ------------------------------------------------------------------ chip
let chipNoteUntil = 0;
function setChipNote(text, ms) { $('chip-note').textContent = text; chipNoteUntil = Date.now() + ms; }
function refreshChip() {
  const d = today();
  $('chip-date').textContent = d.toLocaleDateString(undefined, { weekday: 'short', day: 'numeric', month: 'short' });
  if (Date.now() < chipNoteUntil) return;
  if (state.mode.id !== 'free') { $('chip-note').textContent = modeNote(); return; }
  const bday = allPets().find((p) => isBirthday(petCtx(p.id).birthday, d));
  const hats = festive() && state.yard.some((id) => outfit(id).head === 'santa-hat');
  $('chip-note').textContent = bday ? `Happy birthday, ${bday.name}!` : hats ? 'Santa hats!' : '';
}

// ------------------------------------------------------------------ Premium
// Shown by name with a small lock, and nothing more: none of it is in this version.
const LOCK = '<svg class="lock" width="18" height="18" viewBox="0 0 24 24" role="img" aria-label="Premium"><rect x="5" y="10.5" width="14" height="10" rx="2.5" fill="currentColor"/><path d="M8 11V8a4 4 0 0 1 8 0v3" fill="none" stroke="currentColor" stroke-width="2.6"/></svg>';
const PREMIUM = STORE ? { modes: [], sounds: [] } : { modes: ['Energise', 'Unwind'], sounds: ['Birds', 'Waves', 'Breeze', 'Fireplace', 'Crickets', 'Soft noise'] };
function lockedItem(name, className) {
  const el = document.createElement('div'), label = document.createElement('span');
  el.className = `${className} locked`;
  el.innerHTML = LOCK;
  label.textContent = name;
  el.append(label);
  return el;
}

// ------------------------------------------------------------------ working modes
const MODE_INFO = {
  free: ['Just pets', 'The ordinary yard.'],
  focus: ['Focus', 'The light dims and pets work quietly beside you.'],
};
const breaks = new BreakWatcher();
let breakNoteUntil = 0;
/** A pet stretches, and a line under the top bar says why. It goes by itself. */
function remindBreak(why) {
  yard.takeBreak();
  $('mode-note').textContent = why;
  breakNoteUntil = Date.now() + 30000;
}
function clearBreakNote() { if (breakNoteUntil && Date.now() >= breakNoteUntil) { breakNoteUntil = 0; $('mode-note').textContent = ''; } }

function modeNote() {
  const { id, until, pausedAt } = state.mode;
  if (pausedAt) return `${MODE_INFO[id][0]} paused`;
  return MODE_INFO[id][0] + (until ? ` until ${new Date(until).toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' })}` : '');
}

function setMode(id) {
  const m = state.mode, changed = m.id !== id;
  m.id = id;
  m.since = Date.now();
  m.until = id !== 'free' && m.minutes ? Date.now() + m.minutes * 60000 : null;
  m.day = isoToday();
  if (id !== 'free') m.last = id;
  m.pausedAt = m.rest = null;
  if (breakNoteUntil) { breakNoteUntil = 1; clearBreakNote(); }
  resumeSound = false;
  persist();
  if (yard.paused && id !== 'free') togglePause();
  yard.setMode(id);
  syncModeSounds();
  chipNoteUntil = 0;
  refreshChip();
  renderModes();
  showMode();
  showBadge();
  if (changed && id !== 'free') popText('Focus time', yard.width / 2, yard.groundY - 70);
}

/** A timer ran out, or a new day began: back to the ordinary yard. */
function endMode({ quietly = false } = {}) {
  const { minutes } = state.mode;
  setMode('free');
  if (quietly) return;
  state.mode.rest = Date.now() + restFor(minutes);
  persist();
  showBadge();
  breaks.reset();
  setChipNote('Focus time is up', 30000);
  yard.treat();
  confetti();
  if (state.settings.breakNudge && !yard.paused) remindBreak(`Time for a break. You focused for ${minutes} minutes.`);
}

function renderModes() {
  $('mode-list').replaceChildren(...Object.entries(MODE_INFO).map(([id, [name, about]]) => {
    const b = document.createElement('button');
    b.className = 'mode';
    b.dataset.mode = id;
    b.setAttribute('role', 'radio');
    b.setAttribute('aria-checked', String(state.mode.id === id));
    const n = document.createElement('strong');
    n.textContent = name;
    const a = document.createElement('span');
    a.textContent = about;
    b.append(n, a);
    b.addEventListener('click', () => { setMode(id); document.querySelector(`[data-mode="${id}"]`).focus(); });
    return b;
  }), ...PREMIUM.modes.map((name) => lockedItem(name, 'mode')));
  $('mode-minutes').value = String(state.mode.minutes);
  $('mode-sounds').checked = state.mode.sounds;
  $('mode-msg').textContent = state.mode.id === 'free' ? '' : `${modeNote()}.`;
}

function setupModes() {
  $('mode-minutes').addEventListener('change', (e) => { state.mode.minutes = Number(e.target.value); setMode(state.mode.id); });
  $('mode-sounds').addEventListener('change', (e) => { state.mode.sounds = e.target.checked; persist(); syncModeSounds(); });
}

/** Once a second, on the real clock: the drawing loop stops while the pane is hidden. */
function wellbeingTick() {
  if (out) return; // the pets are looking after themselves in their own window
  const now = Date.now(), m = state.mode, s = state.settings;
  if (m.id !== 'free' && m.day !== isoToday()) endMode({ quietly: true });
  else if (m.until && !m.pausedAt && now >= m.until) endMode();
  showBadge();
  clearBreakNote();
  breaks.everyMs = breakEvery(s.breakEvery) * 60000;
  const undisturbed = m.id === 'focus' && m.until; // the timer's end is the cue
  if (s.breakNudge && !yard.paused && !undisturbed && breaks.check(now)) remindBreak(`Time for a break? You’ve worked for about ${breakEvery(s.breakEvery)} minutes.`);
}

// ------------------------------------------------------------------ session badge
let drawBadge = null;
let resumeSound = false;  // pausing hushed something, so carrying on brings it back
let mini = null;          // the badge's own little window: { send, close }
let sentBadge = null;     // what it last showed, or null until it says hello

/** Two frames of the first pet side by side, dressed as it is in the yard. */
let petStrip = { key: '', url: null };
function badgePet() {
  const pet = petById(state.yard[0]);
  if (!pet) return null;
  const desk = state.mode.id === 'focus' && !state.mode.pausedAt;
  let acc = wearable(pet.id);
  if (desk) acc = [...acc.filter((a) => ACCESSORIES.find((x) => x.id === a).slot !== 'head'), 'headphones'];
  const key = JSON.stringify([pet, acc]);
  if (petStrip.key === key) return petStrip.url;
  const c = document.createElement('canvas');
  c.width = 64; c.height = 32;
  const ctx = c.getContext('2d'), frames = data.pets[bank.baseKind(pet)].states.idle.length;
  for (const i of [0, 1]) {
    const { canvas, anchors } = bank.frame(pet, 'idle', i % frames, false);
    ctx.drawImage(canvas, i * 32, 0);
    drawAccessories(ctx, acc, anchors, i * 32, 0, false, data.ink);
  }
  petStrip = { key, url: c.toDataURL() };
  return petStrip.url;
}

/** What the badge should say and offer right now, or null for no badge. */
function badgeView() {
  const m = state.mode, at = sessionAt(m, Date.now());
  if (!at) return null;
  const name = MODE_INFO[m.id][0], music = scape.supported && (scape.playing ? 'hush' : 'music');
  const [title, line, acts] = {
    open: [`${name} together`, 'No timer', ['time', music]],
    running: [`${name} together`, `${clock(at.left)} remaining`, ['pause', music]],
    paused: [`${name} paused`, `${clock(at.left)} remaining`, ['resume', 'end']],
    rest: ['Break time', `${clock(at.left)} remaining`, ['again', 'end']],
    ready: ['Another round?', 'Whenever you like', ['again', 'end']],
  }[at.phase];
  return { title, line, pet: badgePet(), acts: [...acts.filter(Boolean), mini ? 'back' : badgeWay(inOffice, inSheets) && 'out'].filter(Boolean), dark: document.body.classList.contains('theme-dark') };
}

function showBadge() {
  if (!drawBadge) return;
  const view = out ? null : badgeView();
  if (mini && !view) { shutMini(); return; }
  const here = !!view && !mini;
  $('badge').hidden = !here;
  document.body.classList.toggle('has-badge', here);
  if (here) drawBadge(view);
  if (mini) {
    const text = JSON.stringify(view);
    if (sentBadge !== null && text !== sentBadge) { sentBadge = text; mini.send({ type: 'badge', view }); }
  }
}

function hush() { resumeSound = scape.playing; scape.stop(1); showSound(); }
function unhush() { if (resumeSound && !scape.playing) playSound(1.5); resumeSound = false; }
const BADGE_ACTS = {
  pause() { pauseSession(state.mode, Date.now()); hush(); },
  resume() { resumeSession(state.mode, Date.now()); unhush(); },
  time() { state.mode.minutes = 25; setMode(state.mode.id); },
  again() { setMode('focus'); },
  end() { setMode('free'); },
  // the sounds that suit the mode, and the choice is remembered for next time
  music() { state.mode.sounds = true; syncModeSounds(); },
  hush() { state.mode.sounds = false; stopSound(); },
  out: badgeOut,
  back: () => shutMini(),
};
function badgeAct(act) {
  if (!Object.hasOwn(BADGE_ACTS, act)) return;
  BADGE_ACTS[act]();
  persist();
  chipNoteUntil = 0;
  refreshChip();
  renderModes();
  showBadge();
}

/** Move the badge to its own window. The pets, the time and the music all stay here. */
async function badgeOut() {
  if (mini) return;
  let w = null, gone = false;
  sentBadge = null;
  const opts = {
    inOffice, badge: true,
    onMessage: (m) => {
      if (m?.type === 'hello') { sentBadge = ''; showBadge(); }
      if (m?.type === 'act') badgeAct(m.act);
    },
    onClosed: () => { gone = true; if (mini === w) { mini = null; showBadge(); } },
  };
  try { w = await (badgeWay(inOffice, inSheets) === 'float' ? floatBadge(opts) : openWindow(opts)); } catch { /* blocked */ }
  if (!w) { setChipNote('The window couldn’t open', 8000); return; }
  if (gone) return;
  mini = w;
  showBadge();
}
function shutMini() {
  const w = mini;
  mini = null;
  w?.close();
  showBadge();
}

// ------------------------------------------------------------------ soundscape
const scape = new Soundscape();
let modeSounds = null;       // the working mode's sounds, while they stand in for the person's own mix
let playedBefore = false;    // was something already on when the mode's sounds began?
const LINE = (d) => `<svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d}</svg>`;
const SOUND_ICONS = {
  lofi: '<path d="M4 14v-2a8 8 0 0 1 16 0v2"/><rect x="3" y="14" width="4" height="6" rx="1.5"/><rect x="17" y="14" width="4" height="6" rx="1.5"/>',
  rain: '<path d="M7 14h10a3.5 3.5 0 0 0 .4-7A5 5 0 0 0 7.8 6 4 4 0 0 0 7 14zM8 18l-1 2.5M12.5 18l-1 2.5M17 18l-1 2.5"/>',
};
const SPEAKER = '<path d="M4 9.500v5h3.500L12 18.500v-13L7.500 9.500z"/>';
const heardMix = () => chooseMix({ sound: state.sound, modeSounds, kind: weather?.kind || 'clear' });

function playSound(fade) {
  scape.play(heardMix(), { fade });
  showSound();
}
function stopSound(fade) {
  scape.stop(fade);
  modeSounds = null;
  showSound();
}
function toggleSound() {
  if (scape.playing) { stopSound(); return; }
  if (!Object.keys(heardMix()).length) state.sound.on = { ...state.sound.on, lofi: 0.5 };
  persist();
  playSound();
}

/** The mode's sounds start, change or give way as the mode does. */
function syncModeSounds() {
  const want = state.mode.sounds ? MODE_SOUNDS[state.mode.id] : null;
  if (want) {
    if (!modeSounds) playedBefore = scape.playing;
    modeSounds = want;
    playSound(3);
  } else if (modeSounds) {
    modeSounds = null;
    if (playedBefore) playSound(5); else stopSound(5);
  }
}

/** Tapping a sound adjusts what's being heard, whoever chose it. */
function toggleSoundTile(id) {
  const s = state.sound;
  const nature = AMBIENT.find((x) => x.id === id).nature;
  if (!scape.playing && heardMix()[id]) { playSound(); return; } // already in the mix, just muted
  if (modeSounds || (s.match && nature)) {
    s.on = heardMix();
    s.match = false;
    modeSounds = null;
  }
  const adding = !s.on[id];
  if (adding) s.on[id] = 0.5; else delete s.on[id];
  persist();
  if (!Object.keys(heardMix()).length) stopSound();
  else if (adding || scape.playing) playSound();
  else showSound();
}

/** The speaker in the top bar: always there, and muted until you click it. */
function showSound() {
  const on = scape.playing, b = $('dock-sound');
  b.innerHTML = LINE(SPEAKER + (on ? '<path d="M15.500 9a4 4 0 0 1 0 6M18.500 6.500a8 8 0 0 1 0 11"/>' : '<path d="M16 9.500l5 5M21 9.500l-5 5"/>'));
  b.setAttribute('aria-label', on ? 'Mute' : 'Unmute');
  b.classList.toggle('off', !on);
  if (!$('view-sounds').hidden) renderSounds();
  if (!$('fly-sound').hidden) renderSoundFly();
  showBadge();
}

function soundNote() {
  if (!scape.supported) return `This version of ${hostName} can’t play sounds.`;
  if (modeSounds) return `Playing the ${MODE_INFO[state.mode.id][0]} sounds.`;
  if (!state.sound.match) return '';
  return weather ? `${LABELS[weather.kind]} · ${weather.place}` : 'No live weather right now, so no rain either.';
}

function soundTile(id, name, key) {
  const b = document.createElement('button');
  b.className = 'sound';
  b.dataset[key] = id;
  b.innerHTML = LINE(SOUND_ICONS[id]);
  b.append(name);
  b.addEventListener('click', () => toggleSoundTile(id));
  return b;
}

function renderSoundFly() {
  const mix = heardMix(), list = $('fly-sound-list');
  $('fly-sound-msg').textContent = `${scape.playing ? 'Playing' : 'Muted'}${soundNote() ? ` · ${soundNote()}` : ''}`;
  $('fly-volume').value = String(Math.round(state.sound.volume * 100));
  $('fly-match').checked = state.sound.match && !modeSounds;
  if (!list.children.length) list.append(...AMBIENT.map(({ id, name }) => soundTile(id, name, 'flySound')));
  for (const b of list.children) b.setAttribute('aria-pressed', String(!!mix[b.dataset.flySound]));
}

function renderSounds() {
  const s = state.sound, mix = heardMix();
  $('sound-play').textContent = scape.playing ? 'Mute' : 'Unmute';
  $('sound-play').disabled = !scape.supported;
  $('sound-volume').value = String(Math.round(s.volume * 100));
  $('sound-match').checked = s.match && !modeSounds;
  $('sound-msg').textContent = soundNote();
  if (!$('sound-list').children.length) $('sound-list').append(...AMBIENT.map(({ id, name }) => soundTile(id, name, 'sound')), ...PREMIUM.sounds.map((name) => lockedItem(name, 'sound')));
  for (const b of $('sound-list').querySelectorAll('[data-sound]')) b.setAttribute('aria-pressed', String(!!mix[b.dataset.sound]));
  // a level for each sound the person picked themselves
  const mine = modeSounds ? [] : AMBIENT.filter(({ id, nature }) => s.on[id] && !(s.match && nature));
  $('sound-mix').replaceChildren(...mine.map(({ id, name }) => {
    const l = document.createElement('label');
    l.className = 'level';
    const n = document.createElement('span');
    n.textContent = name;
    const r = document.createElement('input');
    r.type = 'range'; r.min = '10'; r.max = '100'; r.step = '5';
    r.value = String(Math.round(s.on[id] * 100));
    r.dataset.level = id;
    r.addEventListener('input', () => { s.on[id] = Number(r.value) / 100; if (scape.playing) scape.play(heardMix(), { fade: 0.15 }); });
    r.addEventListener('change', persist);
    l.append(n, r);
    return l;
  }));
}

function setupSounds() {
  scape.setVolume(state.sound.volume);
  $('sound-play').addEventListener('click', toggleSound);
  $('dock-sound').addEventListener('click', toggleSound);
  for (const id of ['sound-volume', 'fly-volume']) {
    $(id).addEventListener('input', (e) => { state.sound.volume = Number(e.target.value) / 100; scape.setVolume(state.sound.volume); });
    $(id).addEventListener('change', persist);
  }
  for (const id of ['sound-match', 'fly-match']) {
    $(id).addEventListener('change', (e) => {
      state.sound.match = e.target.checked;
      modeSounds = null;
      persist();
      if (state.sound.match || (scape.playing && Object.keys(heardMix()).length)) playSound();
      else stopSound();
    });
  }
  showSound();
}

// ------------------------------------------------------------------ quick controls
const MODE_ICONS = {
  free: '<circle cx="12" cy="12" r="8.500"/><circle cx="12" cy="12" r="3.500"/>',
  focus: '<circle cx="12" cy="12" r="8.500"/><circle cx="12" cy="12" r="3.500" fill="currentColor"/>',
};
/** The mode button: click for on or off, hover to choose. */
function showMode() {
  const id = state.mode.id, b = $('dock-mode'), next = state.mode.last || 'focus';
  b.innerHTML = LINE(MODE_ICONS[id === 'free' ? next : id]);
  b.classList.toggle('on', id !== 'free');
  b.setAttribute('aria-pressed', String(id !== 'free'));
  b.setAttribute('aria-label', id === 'free' ? `Start ${MODE_INFO[next][0]}` : `Stop ${MODE_INFO[id][0]}`);
  if (!$('fly-mode').hidden) renderModeFly();
}
function renderModeFly() {
  if (!$('fly-mode-list').children.length) {
    $('fly-mode-list').append(...Object.keys(MODE_INFO).map((id) => {
      const b = document.createElement('button');
      b.dataset.flyMode = id;
      b.innerHTML = LINE(id === 'free' ? '<path d="M5 19c0-8 5-13 14-14-1 9-6 14-14 14z"/>' : MODE_ICONS[id]).replace('width="24" height="24"', 'width="18" height="18"');
      b.append(MODE_INFO[id][0]);
      b.addEventListener('click', () => setMode(id));
      return b;
    }));
    $('fly-minutes').append(...[...$('mode-minutes').options].map((o) => new Option(o.text, o.value)));
    $('fly-minutes').addEventListener('change', (e) => { state.mode.minutes = Number(e.target.value); setMode(state.mode.id); });
  }
  for (const b of $('fly-mode-list').children) b.setAttribute('aria-pressed', String(b.dataset.flyMode === state.mode.id));
  $('fly-minutes').value = String(state.mode.minutes);
}

/** Click a dock button to switch it; hover (or hold, or press the down arrow) for its menu. */
function setupDock() {
  const fill = { 'fly-sound': renderSoundFly, 'fly-mode': renderModeFly };
  const items = [...document.querySelectorAll('.dock-item')].map((el) => ({ el, btn: el.querySelector('.dock-btn'), fly: el.querySelector('.fly'), timer: 0 }));
  const shut = (it) => { clearTimeout(it.timer); it.fly.hidden = true; it.btn.setAttribute('aria-expanded', 'false'); };
  const open = (it) => {
    if (it.locked) return;
    items.forEach((o) => { if (o !== it) shut(o); });
    clearTimeout(it.timer);
    hideWeatherCard();
    fill[it.fly.id]?.();
    it.fly.hidden = false;
    it.btn.setAttribute('aria-expanded', 'true');
  };
  for (const it of items) {
    it.el.addEventListener('pointerenter', (e) => { if (e.pointerType === 'mouse') { clearTimeout(it.timer); it.timer = setTimeout(() => open(it), 160); } });
    it.el.addEventListener('pointerleave', (e) => {
      clearTimeout(it.timer);
      const picking = document.activeElement?.tagName === 'SELECT' && it.el.contains(document.activeElement); // its list hangs outside the menu
      if (e.pointerType === 'mouse' && !picking) it.timer = setTimeout(() => shut(it), 320);
    });
    let held = false;
    it.btn.addEventListener('pointerdown', (e) => { held = false; if (e.pointerType !== 'mouse') it.timer = setTimeout(() => { held = true; open(it); }, 450); });
    it.btn.addEventListener('pointerup', (e) => { if (e.pointerType !== 'mouse') clearTimeout(it.timer); });
    it.btn.addEventListener('click', (e) => { if (held) { held = false; e.stopImmediatePropagation(); } }, true);
    it.btn.addEventListener('keydown', (e) => { if (e.key === 'ArrowDown' || e.key === 'ArrowLeft') { e.preventDefault(); open(it); it.fly.querySelector('button:not([hidden]), input, select')?.focus(); } });
    it.el.addEventListener('focusout', (e) => { if (e.relatedTarget && !it.el.contains(e.relatedTarget)) shut(it); });
  }
  const shutAll = () => items.forEach(shut);
  document.addEventListener('pointerdown', (e) => { if (!e.target.closest('.dock-item')) shutAll(); });
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape') { const it = items.find((o) => !o.fly.hidden); if (it) { e.preventDefault(); shut(it); it.btn.focus(); } } });
  document.querySelectorAll('.fly [data-goto]').forEach((b) => b.addEventListener('click', () => { shutAll(); openPhone(b.dataset.goto); }));
  $('dock-mode').addEventListener('click', () => setMode(state.mode.id === 'free' ? state.mode.last || 'focus' : 'free'));
  showMode();
  if (POPOUT) items.find((o) => o.fly.id === 'fly-pop').locked = true;
}

// ------------------------------------------------------------------ out of Excel
let out = null;       // the window the pets are in: { send, close }
let pane = null;      // in that window: the way back to the pane
let place = null;     // the city chosen for the weather
let inOffice = false;
let inSheets = false;
const hostName = IN_SHEETS ? 'Google Sheets' : 'Excel';

function setAway(away) {
  $('away').hidden = !away;
  document.body.classList.toggle('is-away', away);
  if (away) { hideBar(); closePhone(); stopSound(); yard.pets = []; yard.balls = []; } else syncYardPets();
}

/** Take on what changed in the pets' own window, or what they brought with them. */
function takeOn(next, nextPlace) {
  state = upgrade(next);
  save(state);
  if (nextPlace) { place = nextPlace; savePlace(place); }
}

function comeHome() {
  if (!out) return;
  out = null;
  setAway(false);
  Object.assign(yard.settings, state.settings);
  yard.setMode(state.mode.id);
  mail.refresh();
  scape.setVolume(state.sound.volume);
  showSettings();
  showMode();
  resize();
  refreshChip();
  refreshWeather();
}

async function letOut() {
  if (out) return;
  shutMini(); // Excel allows one window at a time
  let early = false;
  const greet = () => out.send({ type: 'state', state, place, dark: officeDark });
  const w = await openWindow({
    inOffice,
    onMessage: (m) => {
      if (m?.type === 'hello') { if (out) greet(); else early = true; }
      if (m?.type === 'state') takeOn(m.state, m.place);
      if (m?.type === 'home') { out?.close(); comeHome(); }
    },
    onClosed: comeHome,
  });
  if (!w) { setChipNote('The window couldn’t open', 8000); return; }
  out = w;
  setAway(true);
  if (early) greet();
}

async function floatPets() {
  try {
    shutMini(); // so do browsers
    const w = await floatOnTop(() => { if (out) { takeOn(load(), loadPlace()); comeHome(); } });
    out = { send() {}, close: w.close };
    setAway(true);
  } catch { setChipNote('The window couldn’t open', 8000); }
}

function setupPopout() {
  const ways = waysOut(inOffice, inSheets), btn = $('dock-pop');
  const go = { window: letOut, browser: () => openInBrowser({ state, place }), float: floatPets };
  for (const k of Object.keys(go)) { $(`pop-${k}`).hidden = !ways[k]; $(`pop-${k}`).addEventListener('click', go[k]); }
  const first = Object.keys(go).find((k) => ways[k]);
  $('dock-pop-item').hidden = !first && !pane;
  if (pane) { btn.setAttribute('aria-label', `Take the pets back to ${hostName}`); btn.querySelector('span').textContent = 'Go home'; }
  else if (first === 'float') btn.setAttribute('aria-label', 'Float on top of everything');
  else if (IN_SHEETS) btn.setAttribute('aria-label', 'Let the pets out of Google Sheets');
  btn.title = btn.getAttribute('aria-label');
  btn.addEventListener('click', () => { if (pane) { pane.send({ type: 'home' }); window.close(); } else go[first](); });
  $('away-home').addEventListener('click', () => { out?.close(); comeHome(); });
}

/** Messages from the pane, once the pets are in their own window. */
let firstState = null;
function hearPane(m) {
  if (m?.type === 'state') { officeDark = !!m.dark; takeOn(m.state, m.place); firstState?.(); firstState = null; }
  if (m?.type === 'edit') onExcelEdit();
  if (m?.type === 'select') onExcelSelect();
}
function onExcelEdit() { visit(); lastEdit = performance.now(); breaks.activity(Date.now()); yard?.onEdit(); out?.send({ type: 'edit' }); }
function onExcelSelect() { visit(); breaks.activity(Date.now()); yard?.onSelect(); out?.send({ type: 'select' }); }

// ------------------------------------------------------------------ drawing
const EMOTES = {
  '?': ['.KKK.', 'K...K', '...K.', '..K..', '.....', '..K..'],
  '!': ['..K..', '..K..', '..K..', '..K..', '.....', '..K..'],
  cloud: ['...KK...', '.KKKKKK.', 'KKKKKKKK', '........', '..K.....'],
};
const HEART = ['.K.K.', 'KRKRK', 'KRRRK', '.KRK.', '..K..'];
const TREAT = ['.KKK.', 'KYYYK', 'KYKYK', '.KKK.'];
let skyCache = null;
function sky(w, h) {
  const kind = weather?.kind || 'clear';
  if (skyCache && skyCache.w === w && skyCache.h === h && skyCache.theme === theme && skyCache.kind === kind) return skyCache.c;
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  const ctx = c.getContext('2d');
  const grey = { clear: 0, partly: 0.1, cloudy: 0.45, fog: 0.55, drizzle: 0.45, rain: 0.6, snow: 0.4, storm: 0.75 }[kind];
  const base = theme === 'night' ? [[22, 28, 54], [52, 62, 104]] : [[176, 218, 255], [232, 246, 255]];
  const greyTo = theme === 'night' ? [[30, 32, 44], [58, 60, 74]] : [[150, 160, 178], [205, 210, 220]];
  const [top, bottom] = base.map((c, i) => c.map((v, k) => Math.round(v + (greyTo[i][k] - v) * grey)));
  const bayer = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];
  const steps = 7;
  const img = ctx.createImageData(w, h);
  for (let y = 0; y < h; y++) {
    const f = (y / h) * steps;
    const band = Math.floor(f);
    for (let x = 0; x < w; x++) {
      const b = band + ((f - band) * 16 > bayer[(y % 4) * 4 + (x % 4)] ? 1 : 0);
      const t = Math.min(1, b / steps);
      const i = (y * w + x) * 4;
      for (let k = 0; k < 3; k++) img.data[i + k] = Math.round(top[k] + (bottom[k] - top[k]) * t);
      img.data[i + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
  const rng = makeRng(99);
  if (theme === 'night' && grey < 0.4) {
    for (let i = 0; i < (w * h) / 900; i++) {
      ctx.fillStyle = rng() < 0.8 ? '#E6ECFF' : '#FFE6AA';
      ctx.fillRect(Math.floor(rng() * w), Math.floor(rng() * h * 0.6), 1, 1);
    }
    const mx = Math.floor(w * 0.78), my = 26;
    ctx.fillStyle = '#F4ECD2';
    for (let y = -7; y <= 7; y++) for (let x = -7; x <= 7; x++) if (x * x + y * y <= 49) ctx.fillRect(mx + x, my + y, 1, 1);
    ctx.fillStyle = '#DCD1B0';
    for (const [x, y] of [[2, -2], [3, -2], [-3, 2], [1, 3]]) ctx.fillRect(mx + x, my + y, 1, 1);
  }
  const clouds = { clear: theme === 'night' ? 0 : 1, partly: 3, cloudy: 7, fog: 4, drizzle: 6, rain: 8, snow: 6, storm: 9 }[kind];
  ctx.fillStyle = theme === 'night' ? (grey > 0.3 ? '#4A4E66' : '#3A4472') : (grey > 0.3 ? '#E4E8EF' : '#FFFFFF');
  if (clouds) {
    for (let i = 0; i < Math.max(1, (w / 200) * clouds); i++) {
      const cx = Math.floor(rng() * w), cy = 10 + Math.floor(rng() * h * 0.35);
      const k = 1 + Math.floor(rng() * 2);
      ctx.fillRect(cx, cy, 16 * k, 4 * k); ctx.fillRect(cx + 3 * k, cy - 3 * k, 8 * k, 3 * k); ctx.fillRect(cx + 9 * k, cy - 2 * k, 5 * k, 2 * k);
    }
  }
  skyCache = { w, h, theme, kind, c };
  return c;
}

let lastEdit = -Infinity;
let studyLight = 0;   // how far the focus lamp has faded up
const typing = () => performance.now() - lastEdit < 2500;
/** In focus, a pet that has reached its spot is at its desk. */
const atDesk = (p) => yard.mode === 'focus' && p.state === 'idle' && p.surface === 'ground' && Math.abs(p.x - yard.spotFor(yard.pet(p.id))) < 2;

function drawPet(ctx, pet, p) {
  const anim = data.pets[bank.baseKind(pet)].states[p.anim] ? p.anim : (p.anim === 'fly' ? 'walk' : 'idle');
  const onWall = p.surface === 'wallL' || p.surface === 'wallR';
  const mirror = onWall ? (p.surface === 'wallL' ? p.dir < 0 : p.dir > 0) : p.dir < 0;
  const { canvas, anchors } = bank.frame(pet, anim, p.frame, mirror);
  const post = mail.outfit(pet.id);
  let acc = wearable(pet.id);
  const desk = atDesk(p) && !post; // the postie cap wins over headphones
  if (post) acc = acc.filter((x) => ACCESSORIES.find((y) => y.id === x).slot !== 'head');
  if (desk) acc = [...acc.filter((a) => ACCESSORIES.find((x) => x.id === a).slot !== 'head'), 'headphones'];
  if (p.state === 'held' || p.state === 'float') drawCloud(ctx, p.x, p.y);
  if (onWall) {
    const cx = p.surface === 'wallL' ? 14 : yard.width - 14;
    ctx.save();
    ctx.translate(cx, Math.round(p.y));
    ctx.rotate(p.surface === 'wallL' ? Math.PI / 2 : -Math.PI / 2);
    ctx.drawImage(canvas, -16, -16);
    drawAccessories(ctx, acc, anchors, -16, -16, mirror, data.ink);
    if (post) drawPostie(ctx, anchors, -16, -16, mirror, post);
    ctx.restore();
    return;
  }
  const [sx, sy] = p.shape || [1, 1];
  if (sx !== 1 || sy !== 1) { // stretching: feet stay put
    ctx.save();
    ctx.translate(Math.round(p.x), Math.round(p.y) + 2);
    ctx.scale(sx, sy);
    ctx.drawImage(canvas, -16, -32);
    drawAccessories(ctx, acc, anchors, -16, -32, mirror, data.ink);
    if (post) drawPostie(ctx, anchors, -16, -32, mirror, post);
    ctx.restore();
    return;
  }
  const ox = Math.round(p.x) - 16;
  const nod = desk && typing() ? Math.floor(performance.now() / 190 + yard.pets.findIndex((q) => q.id === p.id)) % 2 : 0;
  const oy = Math.round(p.y) - 30 + nod;
  ctx.drawImage(canvas, ox, oy);
  drawAccessories(ctx, acc, anchors, ox, oy, mirror, data.ink);
  if (post) drawPostie(ctx, anchors, ox, oy, mirror, post);
}

let bits = [];
function confetti() {
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  const colours = ['#E2342D', '#FFC83D', '#5AA9E6', '#62B84A', '#F48FA0'];
  for (let i = 0; i < 60; i++) bits.push({ x: Math.random() * yard.width, y: -Math.random() * 60, v: 40 + Math.random() * 50, s: Math.random() * 6, c: colours[i % 5] });
}
function drawConfetti(ctx, dt) {
  bits = bits.filter((b) => { b.y += (b.v * dt) / 1000; ctx.fillStyle = b.c; ctx.fillRect(Math.round(b.x + Math.sin(b.y / 11 + b.s) * 4), Math.round(b.y), 2, Math.sin(b.y / 5 + b.s) > 0 ? 2 : 1); return b.y < yard.groundY; });
}

/** The focus corner: dusk, a lantern, and a seedling that grows as the session goes on. */
function drawFocus(ctx, w, h, dt) {
  studyLight += ((yard.mode === 'focus' && yard.pets.length ? 1 : 0) - studyLight) * Math.min(1, dt / 700);
  if (studyLight < 0.02) { studyLight = 0; return; }
  const xs = yard.pets.map((p) => yard.spotFor(p));
  const x0 = Math.min(...xs, w), x1 = Math.max(...xs, 0);
  drawStudy(ctx, w, h, { v: studyLight, x0, x1, groundY: yard.groundY, t: performance.now() });
  if (yard.mode !== 'focus') return;
  const m = state.mode, whole = m.until ? m.until - m.since : 25 * 60000;
  let x = x0 - 46;
  if (yard.bowl && Math.abs(x - yard.bowl.x) < 14) x = yard.bowl.x - 16; // not in anyone's dinner
  drawSprout(ctx, Math.max(6, x), yard.groundY, Math.max(0, Math.min(1, ((m.pausedAt || Date.now()) - (m.since || Date.now())) / whole)));
}

function render(dt = 16) {
  const c = $('yard');
  const ctx = c.getContext('2d');
  ctx.imageSmoothingEnabled = false;
  const w = c.width, h = c.height, now = performance.now();
  ctx.drawImage(sky(w, h), 0, 0);
  const snap = yard.snapshot();
  const low = snap.flyby?.type === 'butterfly';
  if (snap.flyby && !low) drawFlyby(ctx, snap.flyby, theme === 'night');
  const strip = scenes[theme];
  if (strip?.complete) for (let x = 0; x < w; x += strip.width) ctx.drawImage(strip, x, h - strip.height);
  drawFocus(ctx, w, h, dt);
  if (snap.bowl) drawBowl(ctx, snap.bowl);
  for (const q of snap.poops) drawPoop(ctx, q, yard.groundY, now);
  // carried pets in front, and riders in front of whoever is carrying them
  const depth = (p) => (p.state === 'held' ? 8 : p.on ? 1 + depth(snap.pets.find((q) => q.id === p.on) || {}) : 0);
  snap.pets.sort((a, b) => depth(a) - depth(b));
  for (const p of snap.pets) {
    drawPet(ctx, petById(p.id) || p, p);
    if (atDesk(p)) drawLaptop(ctx, p.x + 9, yard.groundY, typing(), now + p.x * 40);
    const [cx, cy] = yard.centre(yard.pet(p.id));
    if (p.want) drawWant(ctx, p.want, cx + 6, cy - 20 + Math.round(Math.sin(now / 350)));
    else if (p.emote && EMOTES[p.emote]) drawPix(ctx, EMOTES[p.emote], cx - (EMOTES[p.emote][0].length >> 1), cy - 26, { K: theme === 'night' || studyLight > 0.5 ? '#FFE6AA' : '#2B1B1E' });
  }
  for (const b of snap.balls) drawBall(ctx, b, yard.groundY);
  mail.draw(ctx);
  if (low) drawFlyby(ctx, snap.flyby, theme === 'night');
  for (const e of snap.effects) {
    if (e.age < 0) continue;
    const rise = (e.age / e.ttl) * 14;
    if (e.type === 'heart') drawPix(ctx, HEART, e.x - 2, e.y - rise);
    if (e.type === 'treat') drawPix(ctx, TREAT, e.x - 2, e.y - 4);
    if (e.type === 'crumbs') drawPix(ctx, ['Y.Y', '.Y.'], e.x - 1 + Math.round(Math.sin(e.age / 60) * 2), e.y - 8 - rise / 2);
    drawEffect(ctx, e);
  }
  drawConfetti(ctx, dt);
  drawWeather(ctx, w, h);
}

// ------------------------------------------------------------------ weather effects
let drops = [];
let flashUntil = 0;
function drawWeather(ctx, w, h) {
  const kind = weather?.kind;
  const rate = { drizzle: 0.03, rain: 0.08, storm: 0.12, snow: 0.04 }[kind] || 0;
  const snow = kind === 'snow';
  if (rate && !yard.paused) {
    for (let i = 0; i < w * rate; i++) if (Math.random() < 0.25) drops.push({ x: Math.random() * (w + 40) - 20, y: -4, v: snow ? 12 + Math.random() * 10 : 120 + Math.random() * 60, s: Math.random() });
  }
  const dt = 1 / 60;
  ctx.fillStyle = snow ? '#FFFFFF' : theme === 'night' ? 'rgba(170,190,230,0.7)' : 'rgba(90,120,170,0.6)';
  drops = drops.filter((d) => {
    if (!yard.paused) { d.y += d.v * dt; d.x += snow ? Math.sin(d.y / 9 + d.s * 6) * 0.3 : -d.v * dt * 0.25; }
    if (snow) ctx.fillRect(Math.round(d.x), Math.round(d.y), d.s > 0.7 ? 2 : 1, d.s > 0.7 ? 2 : 1);
    else { ctx.fillRect(Math.round(d.x), Math.round(d.y), 1, 3); }
    return d.y < yard.groundY + 8;
  });
  if (kind === 'fog') {
    ctx.fillStyle = theme === 'night' ? 'rgba(120,130,160,0.22)' : 'rgba(235,240,245,0.38)';
    ctx.fillRect(0, h - 150, w, 150);
    ctx.fillRect(0, h - 90, w, 90);
  }
  if (kind === 'storm' && !yard.paused) {
    const t = performance.now();
    if (t > flashUntil + 6000 && Math.random() < 0.004) flashUntil = t + 90;
    if (t < flashUntil) { ctx.fillStyle = 'rgba(255,255,240,0.55)'; ctx.fillRect(0, 0, w, h); }
  }
}

// ------------------------------------------------------------------ food bowl
const BOWL = ['..KKKKKKKK..', '.KRRRRRRRRK.', 'KRRWRRRRRRRK', '.KRRRRRRRRK.', '..KKKKKKKK..'];
const FOOD = ['..YBYYBY..', '.YYBYYBYY.'];
const NOTE = ['..KK', '..K.', '.KK.', 'KKK.', 'KK..'];
function bowlRect() { const b = yard.bowl; return { x: Math.round(b.x) - 6, y: yard.groundY - 6, w: 12, h: 7 }; }
function drawBowl(ctx, b) {
  const r = bowlRect();
  const shake = b.ringing ? Math.round(Math.sin(performance.now() / 30) * 1.5) : 0;
  if (b.food > 0) drawPix(ctx, b.food > 2 ? FOOD : [FOOD[1]], r.x + 1 + shake, r.y - (b.food > 2 ? 1 : 0), { Y: '#E8B04B', B: '#B07A3A' });
  drawPix(ctx, BOWL, r.x + shake, r.y + 1);
  if (b.ringing) {
    const ink = theme === 'night' ? '#FFE6AA' : '#2B1B1E';
    drawPix(ctx, NOTE, r.x - 6, r.y - 10, { K: ink });
    drawPix(ctx, NOTE, r.x + 13, r.y - 13, { K: ink });
  }
}
function placeBowl() { if (yard) yard.setBowl(Math.max(30, Math.round(yard.width * 0.3))); }

let last = 0, lastPerch = 0;
function loop(t) {
  const dt = Math.min(100, last ? t - last : 16);
  last = t;
  if (t - lastPerch > 1000) { lastPerch = t; updatePerches(); yard.flybyTypes = visitors({ night: theme === 'night', kind: weather?.kind, month: today().getMonth() }); refreshChip(); if (sceneTheme() !== theme) applyTheme(); }
  yard.update(dt);
  mail.update(dt);
  render(dt);
  requestAnimationFrame(loop);
}

// ------------------------------------------------------------------ previews
function petPreview(canvas, pet, extraAcc) {
  canvas.width = 32; canvas.height = 32;
  const ctx = canvas.getContext('2d');
  ctx.clearRect(0, 0, 32, 32);
  const { canvas: f, anchors } = bank.frame(pet, 'idle', 0, false);
  ctx.drawImage(f, 0, 0);
  drawAccessories(ctx, extraAcc ?? wearable(pet.id), anchors, 0, 0, false, data.ink);
}

// ------------------------------------------------------------------ phone
const TITLES = { home: 'PetPhone', pets: 'My pets', maker: 'Make a pet', wardrobe: 'Wardrobe', modes: 'Modes', breathe: 'Breathe', sounds: 'Sounds', settings: 'Settings',
  mail: 'Pet mail', 'mail-ready': 'Pet mail', 'mail-off': 'Pet mail', 'mail-in': 'Got a letter?', 'mail-letter': 'Pet mail' };
const BACK = { 'mail-ready': 'mail', 'mail-in': 'mail', 'mail-letter': 'mail' };
let view = 'home';
function openPhone(to = 'home') {
  hideBar();
  $('phone').hidden = false;
  $('leaf').setAttribute('aria-expanded', 'true');
  showView(to);
  updatePerches();
}
function closePhone() {
  $('phone').hidden = true;
  $('leaf').setAttribute('aria-expanded', 'false');
  disarmReset();
  mail.show(null);
  updatePerches();
}
function showView(to) {
  view = to;
  disarmReset();
  for (const v of Object.keys(TITLES)) $(`view-${v}`).hidden = v !== view;
  $('phone-title').textContent = TITLES[view];
  $('phone-back').hidden = view === 'home';
  if (view === 'pets') renderPetList();
  if (view === 'maker') renderMaker();
  if (view === 'wardrobe') renderWardrobe();
  if (view === 'modes') renderModes();
  if (view === 'sounds') renderSounds();
  mail.show(view);
  requestAnimationFrame(updatePerches);
}

/** The leaf's bar: the things people do most, with everything else under More. */
let barTimer = 0;
function showBar() { $('bar').hidden = false; $('leaf').setAttribute('aria-expanded', 'true'); }
function hideBar() { clearTimeout(barTimer); $('bar').hidden = true; $('leaf').setAttribute('aria-expanded', String(!$('phone').hidden)); }
function setupBar() {
  $('leaf').addEventListener('click', () => { if (!$('phone').hidden) closePhone(); else if ($('bar').hidden) showBar(); else hideBar(); });
  $('bar-treat').addEventListener('click', () => yard.treat());
  $('bar-ball').addEventListener('click', () => { if (yard.paused) togglePause(); yard.throwBall(); });
  $('bar-nap').addEventListener('click', () => { hideBar(); yard.nap(); });
  $('bar-more').addEventListener('click', () => openPhone());
  // it tidies itself away once you've moved on
  $('tray').addEventListener('pointerleave', (e) => { if (e.pointerType === 'mouse') { clearTimeout(barTimer); barTimer = setTimeout(hideBar, 2500); } });
  $('tray').addEventListener('pointerenter', () => clearTimeout(barTimer));
  document.addEventListener('pointerdown', (e) => { if (!$('bar').hidden && !$('tray').contains(e.target)) hideBar(); });
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && !e.defaultPrevented && !$('bar').hidden && $('fly-pop').hidden) { hideBar(); $('leaf').focus(); } });
}

function togglePause() {
  yard.paused = !yard.paused;
  $('act-pause').setAttribute('aria-pressed', String(yard.paused));
  $('pause-label').textContent = yard.paused ? 'Resume' : 'Pause';
}

function setupPhone() {
  setupBar();
  $('phone-close').addEventListener('click', closePhone);
  $('phone-back').addEventListener('click', () => showView(BACK[view] || 'home'));
  document.querySelectorAll('[data-open]').forEach((b) => b.addEventListener('click', () => showView(b.dataset.open)));
  document.querySelectorAll('canvas[data-icon]').forEach((cv) => petPreview(cv, petById(cv.dataset.icon), cv.dataset.acc ? [cv.dataset.acc] : []));
  $('act-treat').addEventListener('click', () => { closePhone(); yard.treat(); });
  $('act-ball').addEventListener('click', () => { closePhone(); if (yard.paused) togglePause(); yard.throwBall(); });
  $('act-nap').addEventListener('click', () => { closePhone(); yard.nap(); });
  $('act-pause').addEventListener('click', togglePause);
  setupHands();
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && !$('phone').hidden) closePhone(); });
  $('wardrobe-pet').addEventListener('change', renderWardrobe);
}

// ------------------------------------------------------------------ hands in the yard
const HOLD_MS = 280;
/** Click to pat, kick, feed or tidy. Hold a pet to pick it up; drag a ball to throw it. */
function setupHands() {
  const cv = $('yard');
  let press = null; // what the pointer went down on
  const at = (e) => [e.clientX / cssPerWorld, e.clientY / cssPerWorld];
  const onBowl = (x, y) => { if (!yard.bowl) return false; const r = bowlRect(); return x >= r.x - 3 && x <= r.x + r.w + 3 && y >= r.y - 6 && y <= r.y + r.h + 3; };
  const lift = () => {
    clearTimeout(press.timer);
    if (press.lifted || yard.paused || !yard.lift(press.pet.id)) return;
    press.lifted = true;
    cv.style.cursor = 'grabbing';
    yard.carry(press.pet.id, press.x, press.y - 6);
  };

  cv.addEventListener('pointerdown', (e) => {
    if (e.button || press) return;
    const [x, y] = at(e);
    const ball = yard.paused ? null : yard.ballAt(x, y);
    const over = ball ? null : yard.petAt(x, y);
    const pet = over && (!onBowl(x, y) || y < bowlRect().y) ? over : null; // a pet in front of the bowl still gets its pat
    press = { id: e.pointerId, x, y, sx: x, sy: y, ball, pet, trail: [[e.timeStamp, x, y]] };
    cv.setPointerCapture(e.pointerId);
    if (pet) press.timer = setTimeout(lift, HOLD_MS);
  });

  cv.addEventListener('pointermove', (e) => {
    const [x, y] = at(e);
    if (!press) { cv.style.cursor = yard.ballAt(x, y) || yard.petAt(x, y) ? 'grab' : onBowl(x, y) || yard.poopAt(x, y) || yard.flybyAt(x, y) ? 'pointer' : 'default'; return; }
    if (e.pointerId !== press.id) return;
    Object.assign(press, { x, y });
    const far = Math.hypot(x - press.sx, y - press.sy) * cssPerWorld;
    if (press.pet) {
      if (!press.lifted && far > 10) lift();
      if (press.lifted) yard.carry(press.pet.id, x, y - 6);
    }
    if (press.ball && (press.dragged || far > 5)) {
      press.dragged = true;
      cv.style.cursor = 'grabbing';
      press.trail = [...press.trail.filter(([t]) => e.timeStamp - t < 90), [e.timeStamp, x, y]];
      yard.moveBall(press.ball, x, y);
    }
  });

  const finish = (e, cancelled) => {
    if (!press || e.pointerId !== press.id) return;
    const p = press;
    press = null;
    clearTimeout(p.timer);
    cv.style.cursor = 'default';
    const [x, y] = at(e);
    if (p.lifted) { yard.putDown(p.pet.id); return; }
    if (p.dragged) { // let go with whatever speed your hand had
      const [t0, x0, y0] = p.trail[0], s = Math.max(0.03, (e.timeStamp - t0) / 1000);
      yard.kickBall(p.ball, (x - x0) / s, (y0 - y) / s);
      return;
    }
    if (cancelled) return;
    if (p.ball) { // a kick, away from the side you clicked
      const side = p.ball.x - x || Math.random() - 0.5;
      yard.kickBall(p.ball, Math.sign(side) * (70 + Math.random() * 70) + side * 12, 150 + Math.random() * 70);
      return;
    }
    if (!p.pet && onBowl(x, y)) {
      if (yard.bowl.food < 4) { yard.fillBowl(); popText('Bowl filled', yard.bowl.x, yard.groundY - 12); }
      yard.ringBowl();
      return;
    }
    if (p.pet) { yard.petPet(p.pet.id); return; }
    const poop = yard.poopAt(x, y);
    if (poop) { yard.clean(poop); popText('All clean!', poop.x, yard.groundY - 12); return; }
    const f = yard.flybyAt(x, y);
    if (f && !f.greeted) { yard.greet(f); popText({ sleigh: 'Ho ho ho!', star: 'Make a wish', balloon: 'Hello up there!', owl: 'Hoot!', plane: 'Whoosh!' }[f.type] || 'Hello!', Math.max(30, Math.min(yard.width - 30, f.x)), f.y + 24); }
  };
  cv.addEventListener('pointerup', (e) => finish(e, false));
  cv.addEventListener('pointercancel', (e) => finish(e, true));
}

// ------------------------------------------------------------------ my pets
function renderPetList() {
  $('pet-list').replaceChildren(...allPets().map((p) => {
    const li = document.createElement('li');
    li.setAttribute('role', 'checkbox');
    li.setAttribute('aria-checked', String(state.yard.includes(p.id)));
    li.tabIndex = 0;
    li.dataset.pet = p.id;
    const cv = document.createElement('canvas');
    petPreview(cv, p);
    const name = document.createElement('div');
    name.textContent = p.name;
    const sub = document.createElement('span');
    sub.className = 'sub';
    const b = petCtx(p.id).birthday;
    sub.textContent = b ? `Birthday ${new Date(2000, +b.slice(5, 7) - 1, +b.slice(8, 10)).toLocaleDateString(undefined, { day: 'numeric', month: 'short' })}` : '';
    li.append(cv, name, sub);
    if (p.custom) {
      const del = document.createElement('button');
      del.className = 'del';
      del.setAttribute('aria-label', `Remove ${p.name}`);
      del.textContent = '×';
      del.addEventListener('click', (e) => { e.stopPropagation(); removeCustom(p.id); });
      li.append(del);
    }
    const toggle = () => toggleInYard(p.id);
    li.addEventListener('click', toggle);
    li.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); toggle(); } });
    return li;
  }));
}

function toggleInYard(id) {
  if (state.yard.includes(id)) state.yard = state.yard.filter((x) => x !== id);
  else if (state.yard.length < MAX_IN_YARD) state.yard.push(id);
  else { $('pets-msg').textContent = `The yard fits ${MAX_IN_YARD} pets. Send one home first.`; return; }
  $('pets-msg').textContent = '';
  persist();
  syncYardPets();
  renderPetList();
}

function removeCustom(id) {
  state.custom = state.custom.filter((c) => c.id !== id);
  state.yard = state.yard.filter((x) => x !== id);
  delete state.equipped[id];
  delete state.birthdays[id];
  persist();
  syncYardPets();
  renderPetList();
}

// ------------------------------------------------------------------ make a pet
// Making pets is part of Premium. This shows what it does; pets made earlier still live in the yard.
const SAMPLES = [
  ['dog', { coat: '#E8B04B', ears: '#C98A2E', chest: '#F6D58E' }],
  ['cat', { coat: '#A3A3AD', ears: '#6A6A78', chest: '#E6E6EC' }],
  ['dog', { coat: '#332D31', ears: '#332D31', chest: '#FFFFFF' }],
];
function renderMaker() {
  $('maker-samples').replaceChildren(...SAMPLES.map(([animal, colours], i) => {
    const cv = document.createElement('canvas');
    petPreview(cv, { id: `sample${i}`, custom: true, animal, colours }, []);
    return cv;
  }));
  $('maker-kept').hidden = !state.custom.length;
}

// ------------------------------------------------------------------ wardrobe
function renderWardrobe() {
  const sel = $('wardrobe-pet');
  const pets = allPets();
  const current = sel.value && petById(sel.value) ? sel.value : (state.yard.find((id) => pets.some((p) => p.id === id)) || pets[0].id);
  sel.replaceChildren(...pets.map((p) => new Option(p.name, p.id, false, p.id === current)));
  sel.value = current;
  const pet = petById(current);
  const eq = outfit(pet.id);
  $('acc-list').replaceChildren(...ACCESSORIES.map((acc) => {
    const li = document.createElement('li');
    const unlocked = isUnlocked(acc, state.stats, today(), petCtx(pet.id));
    li.dataset.acc = acc.id;
    li.tabIndex = 0;
    li.setAttribute('role', 'checkbox');
    li.setAttribute('aria-checked', String(eq[acc.slot] === acc.id));
    li.setAttribute('aria-disabled', String(!unlocked));
    const cv = document.createElement('canvas');
    petPreview(cv, pet, [acc.id]);
    const name = document.createElement('div');
    name.textContent = acc.name;
    const sub = document.createElement('span');
    sub.className = 'sub';
    sub.textContent = unlocked ? '' : lockReason(acc, state.stats, petCtx(pet.id));
    li.append(cv, name, sub);
    const choose = () => {
      if (!unlocked) return;
      const e = { ...(state.equipped[pet.id] || {}) };
      e[acc.slot] = eq[acc.slot] === acc.id ? null : acc.id;
      state.equipped[pet.id] = e;
      persist();
      renderWardrobe();
    };
    li.addEventListener('click', choose);
    li.addEventListener('keydown', (ev) => { if (ev.key === 'Enter' || ev.key === ' ') { ev.preventDefault(); choose(); } });
    return li;
  }));
}

// ------------------------------------------------------------------ settings
let resetArmed = false;
function disarmReset() {
  if (!resetArmed) return;
  resetArmed = false;
  $('set-reset').textContent = 'Reset ErgoPets';
  $('reset-msg').textContent = '';
}

function showSettings() {
  const s = state.settings;
  $('set-reactions').checked = s.reactions;
  $('set-sleep').value = String(s.sleepAfterMs);
  $('set-break').checked = s.breakNudge;
  $('set-break-every').value = String(breakEvery(s.breakEvery));
  $('set-climb').checked = s.climbing !== false;
  $('set-events').value = String(s.events);
  $('set-scene').value = s.scene || 'auto';
  $('set-size').value = String(s.petSize || 1);
  $('set-weather').checked = s.weather !== false;
  $('set-precise').checked = !!s.weatherPrecise;
  $('set-units').value = s.units;
  if (document.activeElement !== $('set-place')) $('set-place').value = place ? place.name : '';
}

/** Type a few letters, pick your city. It's kept until you change it. */
function setupPlace() {
  const box = $('set-place'), list = $('place-list'), msg = $('place-msg');
  let found = [], active = 0;
  const shut = () => { list.hidden = true; box.setAttribute('aria-expanded', 'false'); box.removeAttribute('aria-activedescendant'); };
  const choose = (p) => {
    place = p;
    savePlace(p);
    box.value = p ? p.name : '';
    if (p) { state.settings.weatherPrecise = false; $('set-precise').checked = false; }
    msg.textContent = p ? `Weather for ${p.name}, ${p.region}. This stays put, even if you reset ErgoPets.` : 'Using your time zone’s city.';
    persist();
    shut();
    refreshWeather();
  };
  const show = () => {
    list.replaceChildren(...found.map((p, i) => {
      const li = document.createElement('li'), r = document.createElement('span');
      li.id = `place-${i}`;
      li.setAttribute('role', 'option');
      li.setAttribute('aria-selected', String(i === active));
      r.textContent = ` ${p.region}`;
      li.append(p.name, r);
      li.addEventListener('pointerdown', (e) => { e.preventDefault(); choose(p); });
      return li;
    }));
    list.hidden = !found.length;
    box.setAttribute('aria-expanded', String(!!found.length));
    if (found.length) box.setAttribute('aria-activedescendant', `place-${active}`);
  };
  box.addEventListener('input', () => {
    found = findPlaces(box.value, tzPlaces || {});
    active = 0;
    show();
    msg.textContent = found.length || box.value.trim().length < 3 ? '' : 'Not on the list. Try a bigger place nearby, or type its name and position, like: Yass -34.8, 148.9';
  });
  box.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && !list.hidden) { e.stopPropagation(); shut(); return; }
    if (list.hidden) return;
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); active = (active + (e.key === 'ArrowDown' ? 1 : found.length - 1)) % found.length; show(); }
    if (e.key === 'Enter') { e.preventDefault(); choose(found[active]); }
  });
  box.addEventListener('focus', () => box.select());
  box.addEventListener('blur', () => { shut(); if (!box.value.trim() && place) choose(null); else box.value = place ? place.name : ''; });
}

// ------------------------------------------------------------------ Store edition
/** The focus tools come first, and only what works today is shown. */
function setupStore() {
  if (!STORE) return;
  yard.settings.tidy = true;
  document.querySelectorAll('[data-premium]').forEach((el) => el.remove());
  $('events-hint').textContent = 'Zoomies, piggybacks and visitors in the sky. Never during Focus.';
  $('tile-modes').textContent = TITLES.modes = 'Focus';
  document.querySelector('.apps').prepend(...['modes', 'sounds'].map((v) => document.querySelector(`[data-open="${v}"]`)));
  $('view-modes').append($('break-settings')); // reminders sit with the timer
  document.querySelector('[data-goto="modes"]').textContent = 'Focus and breaks';
  if (POPOUT || state.welcomed) return;
  $('welcome').hidden = false;
  const done = () => {
    $('welcome').hidden = true;
    state.welcomed = true;
    if ($('welcome-break').checked) { state.settings.breakNudge = yard.settings.breakNudge = true; breaks.reset(); showSettings(); }
    persist();
  };
  $('welcome-focus').addEventListener('click', () => { done(); state.mode.minutes = 25; setMode('focus'); });
  $('welcome-look').addEventListener('click', done);
}

function setupSettings() {
  showSettings();
  setupPlace();
  const apply = () => {
    const s = state.settings;
    const sizeChanged = String(s.petSize || 1) !== $('set-size').value;
    s.reactions = $('set-reactions').checked;
    s.sleepAfterMs = Number($('set-sleep').value);
    if ($('set-break').checked && !s.breakNudge) breaks.reset(); // the 50 minutes start when it's switched on
    s.breakNudge = $('set-break').checked;
    s.breakEvery = Number($('set-break-every').value);
    s.climbing = $('set-climb').checked;
    s.events = Number($('set-events').value);
    s.units = $('set-units').value;
    s.scene = $('set-scene').value;
    s.petSize = Number($('set-size').value);
    const weatherChanged = s.weather !== $('set-weather').checked || !!s.weatherPrecise !== $('set-precise').checked;
    s.weather = $('set-weather').checked;
    s.weatherPrecise = $('set-precise').checked;
    if (weatherChanged) refreshWeather();
    Object.assign(yard.settings, s);
    persist();
    applyTheme();
    wellbeingTick();
    if (sizeChanged) resize();
  };
  ['set-reactions', 'set-sleep', 'set-break', 'set-break-every', 'set-climb', 'set-events', 'set-scene', 'set-size', 'set-weather', 'set-precise', 'set-units'].forEach((id) => $(id).addEventListener('change', apply));
  $('set-reset').addEventListener('click', () => {
    if (!resetArmed) {
      resetArmed = true;
      $('set-reset').textContent = 'Click again to reset';
      $('reset-msg').textContent = 'This clears your pets, outfits and progress on this computer. Your city stays.';
      return;
    }
    state = reset();
    persist();
    location.reload();
  });
}

// ------------------------------------------------------------------ start
function loadImage(url) {
  return new Promise((resolve) => { const i = new Image(); i.onload = () => resolve(i); i.onerror = () => resolve(null); i.src = url; });
}

async function start() {
  data = await (await fetch(new URL('../assets/pets.json', import.meta.url))).json();
  const [day, night] = await Promise.all(['day', 'night'].map((n) => loadImage(new URL(`../assets/scene-${n}.png`, import.meta.url))));
  scenes = { day, night };
  bank = new SpriteBank(data);
  state = load();
  place = loadPlace();
  if (POPOUT) document.body.classList.add('popout');
  if (POPOUT === 'browser') { const bag = unpack(); if (bag?.state) takeOn(bag.state, bag.place); }
  if (POPOUT === 'window') {
    pane = await reachPane(hearPane).catch(() => null);
    if (pane) await new Promise((done) => { firstState = done; pane.send({ type: 'hello' }); setTimeout(done, 4000); });
  }
  state.birthdays ||= {};
  state.stats = recordVisit(state.stats, today());
  persist();

  mail = createMail({
    data, bank, petById, allPets, persist, preview: petPreview, openPhone, closePhone, showView, day: isoToday, maxPets: MAX_IN_YARD,
    get state() { return state; }, get yard() { return yard; },
    view: () => ($('phone').hidden ? null : view),
    title: (t) => { $('phone-title').textContent = t; },
    get away() { return !!out; }, // the pets, and their mail, are in the other window
    chipNote: (t, ms) => setChipNote(t, state.mode.id === 'free' ? ms : Math.min(ms, 8000)), // a working mode wants the chip back
    clearChipNote: () => { chipNoteUntil = 0; refreshChip(); },
    cssPerWorld: () => cssPerWorld,
  });

  applyTheme();
  measure();
  buildYard();
  resize();
  setupPhone();
  mail.setup();
  setupModes();
  drawBadge = makeBadge($('badge'), badgeAct);
  setupSounds();
  setupDock();
  setupSettings();
  setupStore();
  setupWeather();
  refreshChip();
  refreshWeather();
  window.addEventListener('resize', resize);
  document.addEventListener('pointerdown', visit);
  document.addEventListener('keydown', visit);
  onSavedElsewhere(adopt);
  requestAnimationFrame(loop);
  wellbeingTick();
  setInterval(wellbeingTick, 1000);

  if (IN_SHEETS) $('mail-byhand').querySelector('label').textContent = 'Google Sheets didn’t allow copying. Press Ctrl+C to copy this:';
  const conn = POPOUT
    ? { mode: 'popout' }
    : IN_SHEETS
      ? await connectSheets({ onEdit: onExcelEdit, onSelect: onExcelSelect })
          .catch((e) => ({ mode: 'error', detail: [e?.code, e?.message].filter(Boolean).join(': ') }))
      : await connectExcel({ onEdit: onExcelEdit, onSelect: onExcelSelect })
          .catch((e) => ({ mode: 'error', detail: [e?.code, e?.message].filter(Boolean).join(': ') }));
  inOffice = !IN_SHEETS && !['browser', 'popout'].includes(conn.mode);
  inSheets = IN_SHEETS && !['browser', 'popout'].includes(conn.mode);
  setupPopout();
  showBadge();
  if (!POPOUT && inOffice) officeDark = detectOfficeDark();
  applyTheme();
  const notes = {
    browser: `Demo mode: open ErgoPets in ${hostName} for naps, wake-ups and peeks.`,
    'excel-no-events': 'This version of Excel can’t send ErgoPets edit and selection signals, so reactions are off.',
    'sheets-no-events': 'Couldn’t connect to Google Sheets events. Your pets still work; reactions are off.',
    error: `Couldn’t connect to ${hostName} events. Your pets still work; reactions are off.`,
    excel: '',
    sheets: '',
  };
  $('mode-note').textContent = (notes[conn.mode] ?? '') + (conn.detail ? ` (${conn.detail})` : '');
  window.__ergopets = { yard, mail, get state() { return state; }, mode: conn.mode, openPhone, closePhone, get theme() { return theme; }, get weather() { return weather; }, get place() { return place; }, get out() { return out; }, bowlRect, scape, breaks, wellbeingTick };
  document.body.dataset.ready = 'true';
}

start().catch((e) => {
  console.warn('ErgoPets could not start', e);
  $('mode-note').textContent = 'ErgoPets couldn’t load. Check your internet connection, then close this pane and open it again.';
});
