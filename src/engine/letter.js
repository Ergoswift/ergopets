// Pet mail: a letter and the pet carrying it, packed into a link.
//
//   https://ergopets.app/mail#<letter>
//
// Browsers keep everything after the # to themselves, so the website never
// receives a letter. Anyone can type such a link though, so opening one checks
// every part and gives back plain text, known animals and plain colours only.

export const MAIL_URL = 'https://ergopets.app/mail';
export const NOTE_MAX = 140;
export const NAME_MAX = 24;
const PET_NAME_MAX = 16;
const CODE_MAX = 4000;

const HEX = /^#[0-9a-f]{6}$/i;
const WORD = /^[a-z]{1,12}$/;
const ID = /^[\w-]{1,24}$/;
const SLOTS = ['coat', 'ears', 'chest'];
// Control characters, and the invisible ones that can flip or hide text. Joiners stay: emoji need them.
const HIDDEN = /[\u0000-\u001f\u007f-\u009f\u200b\u200e\u200f\u2028-\u202e\u2060-\u2069\ufeff]+/g;

/** One line of plain text, at most `max` characters. */
export function plain(text, max) {
  if (typeof text !== 'string') return '';
  return [...text.slice(0, max * 8).replace(HIDDEN, ' ').replace(/\s+/g, ' ').trim()].slice(0, max).join('').trim();
}

const pack = (o) => btoa(String.fromCharCode(...new TextEncoder().encode(JSON.stringify(o)))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const unpack = (code) => JSON.parse(new TextDecoder('utf-8', { fatal: true }).decode(Uint8Array.from(atob(code.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0))));

/** The look of a made-up pet, as plain words and colours. The renderer decides what it can draw. */
function cleanLook(l) {
  if (!l || typeof l !== 'object') return null;
  const out = {};
  for (const k of ['ears', 'build', 'eyes']) if (WORD.test(l[k])) out[k] = l[k];
  if (HEX.test(l.second)) out.second = l.second;
  out.marks = Array.isArray(l.marks) ? l.marks.filter((m) => WORD.test(m)).slice(0, 8) : [];
  return out;
}

/**
 * letter: { note, from, date: 'YYYY-MM-DD', pet, pats? }. `pats` makes it a reply:
 * how many pats the pet was given while it was away.
 */
export function encodeLetter({ note, from, date, pet, pats }) {
  const p = { i: pet.id, n: plain(pet.name, PET_NAME_MAX) };
  if (pet.custom) {
    p.a = pet.animal;
    p.c = SLOTS.map((s) => pet.colours[s]);
    if (pet.look) p.l = cleanLook(pet.look);
  } else p.k = pet.kind;
  const o = { v: 1, n: plain(note, NOTE_MAX), f: plain(from, NAME_MAX), d: date, p };
  if (Number.isInteger(pats)) o.r = Math.min(999, Math.max(0, pats));
  return pack(o);
}

/** The letter in `code`, or null if it's damaged or not one of ours. `data` is pets.json. */
export function decodeLetter(code, data) {
  try {
    if (typeof code !== 'string' || !code || code.length > CODE_MAX) return null;
    const o = unpack(code);
    const p = o?.p;
    const note = plain(o?.n, NOTE_MAX);
    if (o?.v !== 1 || !note || !p || !ID.test(p.i)) return null;
    let pet;
    if (p.a !== undefined) {
      if (!Object.hasOwn(data.recolour, p.a) || !Array.isArray(p.c) || !SLOTS.every((_, i) => HEX.test(p.c[i]))) return null;
      pet = { id: p.i, custom: true, animal: p.a, kind: data.recolour[p.a].base, colours: Object.fromEntries(SLOTS.map((s, i) => [s, p.c[i]])) };
      const look = cleanLook(p.l);
      if (look) pet.look = look;
    } else {
      if (!Object.hasOwn(data.pets, p.k)) return null;
      pet = { id: p.i, custom: false, animal: data.pets[p.k].animal, kind: p.k };
    }
    pet.name = plain(p.n, PET_NAME_MAX) || 'A pet';
    const real = /^\d{4}-\d\d-\d\d$/.test(o.d) && !Number.isNaN(Date.parse(o.d));
    return { note, from: plain(o.f, NAME_MAX) || 'a colleague', date: real ? o.d : null, pet, pats: Number.isInteger(o.r) && o.r >= 0 ? Math.min(999, o.r) : null };
  } catch { return null; }
}

export const linkFor = (code) => `${MAIL_URL}#${code}`;

/** What goes on the clipboard: a line that reads well in a chat, and the link. */
export const messageFor = (letter, code) => (letter.pats === undefined || letter.pats === null
  ? `${plain(letter.pet.name, PET_NAME_MAX)} has a letter for you: ${linkFor(code)}`
  : `${plain(letter.pet.name, PET_NAME_MAX)} is back with a letter: ${linkFor(code)}`);

/** The letter's code from whatever was pasted: the link, the whole message, or a link an email service has wrapped. */
export function findCode(text) {
  const m = String(text).slice(0, 20000).match(/ergopets\.app(?:\/|%2F)mail(?:\/|%2F|\.html)?(?:#|%23)([\w-]+)/i);
  return m ? m[1] : null;
}

/** '8 Jan' for the postmark. */
export function postmark(date) {
  const d = date ? new Date(`${date}T12:00:00`) : new Date();
  return d.toLocaleDateString(undefined, { day: 'numeric', month: 'short' });
}
