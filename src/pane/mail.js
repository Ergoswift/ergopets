// Pet mail in the pane: write a letter, hand it to a pet, and let pets who
// arrive with one into the yard. Letters travel inside links that people paste
// themselves; nothing here talks to a server, or knows what's in the workbook.
//
// Pets walking in or out are drawn here, not by the yard: they join it when
// they arrive and leave it as they set off.
import { encodeLetter, decodeLetter, findCode, linkFor, messageFor, plain, postmark, NOTE_MAX, NAME_MAX } from '../engine/letter.js';
import { drawPostie, drawStamp, posePostie } from '../render/postie.js';
import { copyText } from './copy.js';

const AWAY_MS = 5 * 60000;   // how long a delivery takes
const MAX_VISITORS = 3;
const TROT = 55;             // world pixels a second
const OUT = 24;              // far enough past the edge to be out of sight
const QUICK = { 'Thank you!': 'Thank you! You made my day easier.', 'Coffee?': 'Coffee? You need a break.', 'Well done': 'Well done. That was a big one.' };
const $ = (id) => document.getElementById(id);

/** `h` is how the pane lends its state, yard and screens. */
export function createMail(h) {
  const draft = { note: '', carrier: null, answering: null, letter: null, code: '' };
  let walkers = [];          // { id, pet, x, to, dir, mail, t, done }
  let reading = null;        // the entry whose letter is open
  let found = null;          // a pasted letter, before its pet is let in
  let checked = 0;

  const box = () => {
    const m = h.state.mail ||= {};
    m.from ??= ''; m.away ??= []; m.letters ??= [];
    return m;
  };
  // An entry is a letter that has come here: { id, code, letter, visitor, read, pats, day }.
  // `id` is the pet in the yard: a visitor's own id, or one of this person's pets home with an answer.
  const entries = () => box().letters;
  const waiting = (id) => entries().find((e) => e.id === id && !e.read);
  const visitor = (id) => entries().find((e) => e.id === id && e.visitor);
  const petOf = (id) => { const v = visitor(id); return v && { ...v.letter.pet, id }; };
  const walking = (id) => walkers.some((w) => w.id === id);
  const isAway = (id) => box().away.some((a) => a.id === id);
  const who = (from, start = false) => (from === 'a colleague' && start ? 'A colleague' : from);

  /** Everyone who should be standing in the yard right now. */
  const inYard = () => [...h.state.yard.filter((id) => !isAway(id)), ...entries().filter((e) => e.visitor).map((e) => e.id)].filter((id) => !walking(id));

  /** What a pet in the yard has on: null, or { mail } for the cap with or without a letter. */
  function outfit(id) {
    if (waiting(id)) return { mail: true };
    if (draft.letter && draft.carrier === id && h.view() === 'mail-ready') return { mail: true };
    if (visitor(id) || reading?.id === id) return { mail: false };
    return null;
  }

  // ------------------------------------------------------------------ comings and goings
  function setOff(id, { mail, then }) {
    const p = h.yard.pet(id);
    walkers.push({ id, pet: h.petById(id), x: p ? p.x : h.yard.width / 2, to: h.yard.width + OUT, dir: 1, mail, t: 0, done: then });
    h.yard.removePet(id);
  }
  function arrive(id, mail, done) {
    h.yard.removePet(id);
    walkers = walkers.filter((w) => w.id !== id);
    walkers.push({ id, pet: h.petById(id), x: -OUT, to: Math.round(h.yard.width * (0.45 + Math.random() * 0.25)), dir: 1, mail, t: 0, done });
  }
  function join(w) {
    if (!inYard().includes(w.id) || h.yard.pet(w.id)) return;
    const p = h.yard.addPet({ id: w.id, kind: w.pet.kind, name: w.pet.name });
    Object.assign(p, { x: w.x, dir: w.dir });
  }

  function update(dt) {
    if (h.away) { walkers = []; $('mail-tag').hidden = true; return; }
    if (h.yard.paused) return;
    for (const w of walkers) {
      w.t += dt;
      w.x += w.dir * Math.min(TROT * dt / 1000, Math.abs(w.to - w.x));
    }
    const there = walkers.filter((w) => w.x === w.to);
    if (there.length) {
      walkers = walkers.filter((w) => w.x !== w.to);
      for (const w of there) { w.done?.(); join(w); }
    }
    placeTag();
    checked += dt;
    if (checked < 1000) return;
    checked = 0;
    const back = box().away.filter((a) => Date.now() >= a.until || a.until > Date.now() + AWAY_MS); // or the clock was changed
    if (back.length) {
      box().away = box().away.filter((a) => !back.includes(a));
      h.persist();
      for (const { id } of back) if (h.state.yard.includes(id) && h.petById(id)) { arrive(id, false); h.chipNote(`${h.petById(id).name}’s back`, 20000); }
    }
    for (const e of entries().filter((o) => o.read && o.day !== h.day() && o !== reading)) { // visits last a day; an unread letter waits
      if (e.visitor && h.yard.pet(e.id)) setOff(e.id, { mail: false });
      forget(e);
    }
  }
  function forget(e) { box().letters = entries().filter((o) => o !== e); h.persist(); }

  function draw(ctx) {
    for (const w of walkers) {
      const { canvas, anchors } = h.bank.frame(w.pet, 'walk', Math.floor(w.t / 130), w.dir < 0);
      const ox = Math.round(w.x) - 16, oy = h.yard.groundY - 30;
      ctx.drawImage(canvas, ox, oy);
      drawPostie(ctx, anchors, ox, oy, w.dir < 0, { mail: w.mail });
    }
  }

  /** A label over the pet with a letter. It's a button, so a letter can be opened without a mouse. */
  function placeTag() {
    const tag = $('mail-tag');
    const e = entries().find((o) => !o.read && h.yard.pet(o.id));
    tag.hidden = !e || h.view() !== null;
    if (tag.hidden) return;
    const { name } = h.petById(e.id), text = e.visitor ? `${name}, visiting from ${e.letter.from}` : `${name}’s back with a letter`;
    if (tag.textContent !== text) { tag.textContent = text; tag.setAttribute('aria-label', `${text}. Pat to open the letter`); }
    const p = h.yard.pet(e.id), k = h.cssPerWorld(), w = tag.offsetWidth;
    const x = Math.max(8, Math.min($('leaf').getBoundingClientRect().left - w - 8, p.x * k - w / 2)), y = Math.max(90, (p.y - 40) * k - tag.offsetHeight);
    tag.style.transform = `translate(${Math.round(x)}px, ${Math.round(y)}px)`;
  }

  /** A pat pays the postage. */
  function petted(id) {
    const e = waiting(id) || entries().filter((o) => o.id === id).at(-1);
    if (!e) return;
    e.pats += 1;
    const first = !e.read;
    if (first) { e.read = true; e.day = h.day(); h.clearChipNote(); }
    h.persist();
    if (first) read(e);
  }
  function read(e) { reading = e; h.openPhone('mail-letter'); }

  // ------------------------------------------------------------------ writing
  function carriers() {
    const free = h.allPets().filter((p) => !isAway(p.id) && !walking(p.id));
    const near = free.filter((p) => h.state.yard.includes(p.id));
    return near.length ? near : free;
  }
  function card(p, on) {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'carrier';
    b.dataset.pet = p.id;
    b.setAttribute('role', 'radio');
    b.setAttribute('aria-checked', String(on));
    const cv = document.createElement('canvas');
    h.preview(cv, p);
    b.append(cv, p.name);
    b.addEventListener('click', () => { draft.carrier = p.id; renderWrite(); $('mail-carriers').querySelector('[aria-checked="true"]')?.focus(); });
    return b;
  }
  function renderWrite() {
    const to = draft.answering && entries().includes(draft.answering) ? draft.answering : null;
    draft.answering = to;
    const list = to?.visitor ? [h.petById(to.id)] : carriers();
    if (!list.some((p) => p.id === draft.carrier)) draft.carrier = list[0]?.id ?? null;
    h.title(to ? `Write back to ${who(to.letter.from)}` : 'Pet mail');
    $('mail-who').hidden = $('mail-carriers').hidden = !!to?.visitor;
    $('mail-carriers').replaceChildren(...list.map((p) => card(p, p.id === draft.carrier)));
    $('mail-note').value = draft.note;
    if (document.activeElement !== $('mail-from')) $('mail-from').value = box().from;
    $('mail-hand').textContent = draft.carrier ? `Hand it to ${h.petById(draft.carrier).name}` : 'Everyone’s out delivering';
    $('mail-got').hidden = !!to;
    const kept = entries().filter((e) => e.read);
    $('mail-kept').hidden = !!to || !kept.length;
    $('mail-kept').replaceChildren('Today’s letters: ', ...kept.map((e) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'quick';
      b.textContent = who(e.letter.from, true);
      b.addEventListener('click', () => { reading = e; h.showView('mail-letter'); });
      return b;
    }));
    counted();
  }
  function counted() {
    const n = NOTE_MAX - $('mail-note').value.length;
    $('mail-left').textContent = `${n} ${n === 1 ? 'letter' : 'letters'} left`;
    $('mail-hand').disabled = !draft.carrier || !plain($('mail-note').value, NOTE_MAX);
  }

  function hand(e) {
    e.preventDefault();
    if ($('mail-hand').disabled) return;
    const pet = h.petById(draft.carrier), to = draft.answering;
    const own = to?.visitor ? { ...to.letter.pet } : pet; // a visitor goes home under the name its own yard knows
    draft.letter = { note: draft.note, from: box().from, date: h.day(), pet: own, ...(to?.visitor ? { pats: to.pats } : {}) };
    draft.code = encodeLetter(draft.letter);
    h.showView('mail-ready');
  }
  function renderReady() {
    if (!draft.letter) { h.showView('mail'); return; }
    const shown = decodeLetter(draft.code, h.data); // exactly what they'll see
    h.title(`${shown.pet.name} is ready`);
    fill($('mail-draft'), shown, false);
    $('mail-how').textContent = `Copy the link and paste it into Teams, Slack or an email. ${shown.pet.name} walks in when they open it.`;
    $('mail-look').href = linkFor(draft.code);
    $('mail-link').value = linkFor(draft.code);
    $('mail-byhand').hidden = true;
    $('mail-copy').textContent = 'Copy the link';
    $('mail-copy').dataset.byhand = '';
  }
  async function copy() {
    if (!draft.letter) return;
    if (!$('mail-copy').dataset.byhand && !await copyText(messageFor(draft.letter, draft.code))) {
      $('mail-byhand').hidden = false;
      $('mail-link').focus();
      $('mail-link').select();
      $('mail-copy').textContent = 'I’ve copied it';
      $('mail-copy').dataset.byhand = 'yes';
      return;
    }
    if (!draft.letter || h.view() !== 'mail-ready') return; // closed while copying
    const id = draft.carrier, name = h.petById(id).name, to = draft.answering;
    if (to?.visitor) { setOff(id, { mail: true }); forget(to); } else {
      box().away.push({ id, until: Date.now() + AWAY_MS });
      setOff(id, { mail: true });
      h.chipNote(`${name}’s out delivering`, AWAY_MS);
    }
    $('mail-off-text').textContent = to?.visitor ? `Now paste it to ${who(to.letter.from)}. ${name} is on the way home.` : `Now paste it to your colleague. ${name} will be back in your yard soon.`;
    h.persist();
    h.showView('mail-off');
    h.title(`Copied. Off ${name} goes!`);
    Object.assign(draft, { note: '', letter: null, code: '', answering: null, carrier: null });
  }

  // ------------------------------------------------------------------ letters that arrive
  function fill(paper, letter, stamped) {
    paper.querySelector('.mail-words').textContent = letter.note;
    paper.querySelector('.mail-sig').textContent = who(letter.from, true);
    drawStamp(paper.querySelector('canvas'), h.bank, letter.pet);
    const mark = paper.querySelector('.mail-mark');
    mark.hidden = !stamped;
    mark.textContent = `Paid\n${postmark(letter.date)}`;
  }
  function look() {
    const text = $('mail-paste').value, code = findCode(text);
    const letter = code && decodeLetter(code, h.data);
    found = letter ? { code, letter } : null;
    $('mail-found').hidden = !letter;
    $('mail-let').disabled = !letter;
    $('mail-let').textContent = letter ? `Let ${letter.pet.name} in` : 'Let them in';
    $('mail-bad').textContent = letter || !text.trim() ? '' : 'That doesn’t look like a pet mail link. Copy the whole link and try again.';
    if (!letter) return;
    posePostie($('mail-found-pet'), h.bank, letter.pet);
    $('mail-found-text').textContent = `It’s ${letter.pet.name}, with a letter from ${letter.from}`;
  }
  function letIn(ev) {
    ev.preventDefault();
    look();
    if (!found) return;
    const { code, letter } = found;
    const already = entries().find((e) => e.code === code);
    if (already) { $('mail-bad').textContent = already.read ? 'You’ve already opened this one. It’s in today’s letters.' : `${letter.pet.name} is already in your yard with it.`; return; }
    const mine = letter.pats === null ? null : h.allPets().find((p) => p.id === letter.pet.id && p.kind === letter.pet.kind);
    if (mine && !h.state.yard.includes(mine.id) && h.state.yard.length < h.maxPets) h.state.yard.push(mine.id);
    const home = mine && h.state.yard.includes(mine.id);
    if (!home && entries().filter((e) => e.visitor).length >= MAX_VISITORS) { $('mail-bad').textContent = `Your yard has ${MAX_VISITORS} visitors already. Write back to one first.`; return; }
    const id = home ? mine.id : `visit-${Date.now().toString(36)}`;
    if (home) box().away = box().away.filter((a) => a.id !== id);
    entries().push({ id, code, letter, visitor: !home, read: false, pats: 0, day: h.day() });
    h.persist();
    arrive(id, true);
    h.chipNote('You’ve got mail', 10 * 60000);
    $('mail-paste').value = '';
    found = null;
    h.closePhone();
  }
  function renderLetter() {
    if (!reading) { h.showView('mail'); return; }
    const { letter, visitor: guest } = reading, name = h.petById(reading.id)?.name ?? letter.pet.name;
    h.title(`From ${who(letter.from)}`);
    fill($('mail-paper'), letter, true);
    $('mail-pats').hidden = !letter.pats;
    $('mail-pats').textContent = `${who(letter.from, true)} gave ${name} ${letter.pats === 1 ? '1 pat' : `${letter.pats} pats`}.`;
    $('mail-stay').hidden = !guest;
    $('mail-stay').textContent = `${name} is staying for the day.`;
  }

  // ------------------------------------------------------------------ screens
  const RENDER = { mail: renderWrite, 'mail-ready': renderReady, 'mail-in': () => { $('mail-paste').value = ''; look(); }, 'mail-letter': renderLetter, 'mail-off': () => {} };
  /** The pane changed screen. `view` is null when the phone closes. */
  function show(view) {
    if (view !== 'mail-letter') reading = null;
    if (view !== 'mail-ready' && view !== 'mail') { draft.letter = null; if (view !== 'mail-letter') draft.answering = null; }
    RENDER[view]?.();
  }

  function setup() {
    $('mail-note').maxLength = NOTE_MAX;
    $('mail-from').maxLength = NAME_MAX;
    $('mail-note').addEventListener('input', () => { draft.note = $('mail-note').value; counted(); });
    $('mail-from').addEventListener('input', () => { box().from = $('mail-from').value; h.persist(); });
    $('mail-quick').replaceChildren(...Object.entries(QUICK).map(([label, text]) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'quick';
      b.textContent = label;
      b.addEventListener('click', () => { draft.note = $('mail-note').value = text; counted(); });
      return b;
    }));
    $('mail-form').addEventListener('submit', hand);
    $('mail-copy').addEventListener('click', copy);
    $('mail-got').addEventListener('click', () => h.showView('mail-in'));
    $('mail-paste').addEventListener('input', look);
    $('mail-in-form').addEventListener('submit', letIn);
    $('mail-again').addEventListener('click', () => h.showView('mail'));
    $('mail-done').addEventListener('click', () => h.closePhone());
    $('mail-treat').addEventListener('click', () => h.yard.treat());
    $('mail-answer').addEventListener('click', () => {
      const e = reading;
      if (draft.answering !== e) draft.note = '';
      Object.assign(draft, { answering: e, carrier: e.id });
      h.showView('mail');
    });
    $('mail-tag').addEventListener('click', () => { const e = entries().find((o) => !o.read && h.yard.pet(o.id)); if (e) h.yard.petPet(e.id); });
    h.yard.on('petted', ({ id }) => petted(id));
  }

  /** The saved letters were read again: point at the same letters in the new list. */
  function refresh() {
    const same = (e) => e && (entries().find((o) => o.id === e.id && o.code === e.code) || e);
    reading = same(reading);
    draft.answering = same(draft.answering);
  }

  return { setup, show, update, draw, refresh, inYard, outfit, petOf, isAway, get walkers() { return walkers; } };
}
