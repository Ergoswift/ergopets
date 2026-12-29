// The letter page: somebody's pet walks in with a letter, wants a pat for the
// postage, and can carry an answer home. The letter is in the address after the
// #, which browsers never send, so everything here happens on this computer.
import { decodeLetter, encodeLetter, messageFor, linkFor, postmark, NOTE_MAX } from './lib/engine/letter.js';
import { SpriteBank } from './lib/render/sprites.js';
import { posePostie, drawStamp } from './lib/render/postie.js';
import { copyText } from './lib/pane/copy.js';

const $ = (id) => document.getElementById(id);
const SOUNDS = { swift: 'Chirp!', cat: 'Purr!', dog: 'Woof!', capybara: 'Squeak!', frog: 'Ribbit!' };
const still = matchMedia('(prefers-reduced-motion: reduce)').matches;

const data = await (await fetch('lib/assets/pets.json')).json();
const bank = new SpriteBank(data);
const code = location.hash.slice(1);
const letter = decodeLetter(code, data);
let pats = 0, reply = null;

// ------------------------------------------------------------------ the pet
const pose = { anim: 'idle', mail: true, mirror: false, since: 0, until: 0 };
let drawn = '';
function draw(t) {
  if (pose.until && t > pose.until) { pose.until = 0; pose.anim = 'idle'; }
  const count = data.pets[letter.pet.kind].states[pose.anim].length, times = data.durations[pose.anim];
  let at = still ? 0 : (t - pose.since) % times.slice(0, count).reduce((a, b) => a + b, 0), frame = 0;
  while (at >= times[frame]) at -= times[frame++];
  const key = [pose.anim, frame, pose.mirror, pose.mail].join();
  if (key === drawn) return;
  drawn = key;
  posePostie($('pet'), bank, letter.pet, { ...pose, frame });
}
function act(anim, ms = 0) {
  const now = performance.now();
  Object.assign(pose, { anim, since: now, until: ms ? now + ms : 0 });
  draw(now);
}
function pat() {
  pats += 1;
  act('happy', 1300);
  const h = $('hearts');
  h.textContent = SOUNDS[letter.pet.animal];
  h.classList.remove('up');
  void h.offsetWidth; // start again from the bottom
  h.classList.add('up');
}

// ------------------------------------------------------------------ steps
function show(step) {
  $('hero').dataset.step = step;
  for (const s of ['arrive', 'open', 'reply', 'sent', 'lost']) $(`s-${s}`).hidden = s !== step;
  $('star').hidden = step === 'lost';
  $('star').classList.toggle('aside', step === 'open' || step === 'reply');
  $('get').hidden = step !== 'open' && step !== 'sent';
  $('invite').hidden = step !== 'open';
}

if (!letter) {
  show('lost');
} else {
  const { pet, from } = letter, name = pet.name;
  const home = letter.pats !== null; // it's an answer, so the pet belongs to whoever is reading
  $('arrive-title').textContent = home ? `${name} is back with a letter` : `${name} has a letter for you`;
  $('arrive-from').textContent = `From ${from}`;
  $('open').textContent = `Pat ${name} to open it`;
  $('star').setAttribute('aria-label', `Pat ${name}`);
  $('note').textContent = letter.note;
  $('from').textContent = from;
  $('mark').textContent = `Paid\n${postmark(letter.date)}`;
  $('pat').textContent = `Pat ${name} again`;
  $('reply-title').textContent = `Write back to ${from}`;
  $('hand').textContent = `Hand it to ${name}`;
  $('sent-title').textContent = `${name} is ready to go`;
  $('sent-to').textContent = `Copy the link and paste it to ${from}`;
  $('home').textContent = home ? 'Little companions for big spreadsheets' : `${name} lives in ${from === 'a colleague' ? 'a colleague' : from}’s Excel`;
  $('made').textContent = pet.custom && !home ? `${from === 'a colleague' ? 'Somebody' : from} made ${name}. Making your own is coming with ErgoPets Premium.` : '';
  $('invite').textContent = home ? `Bring ${name} to my yard` : `Invite ${name} to my yard`;
  if (home) {
    $('pats').textContent = `${from === 'a colleague' ? 'Your colleague' : from} gave ${name} ${letter.pats === 1 ? '1 pat' : `${letter.pats} pats`}.`;
    $('pats').hidden = letter.pats === 0;
  }
  drawStamp($('stamp'), bank, pet);

  show('arrive');
  if (!still) {
    act('walk');
    $('star').classList.add('coming');
    $('star').addEventListener('animationend', (e) => { if (e.animationName === 'come') { $('star').classList.remove('coming'); if (pose.anim === 'walk') act('idle'); } });
  } else act('idle');

  const open = () => {
    $('star').classList.remove('coming');
    pose.mail = false;
    show('open');
    pat();
    $('letter').focus({ preventScroll: true });
    scrollTo(0, 0);
  };
  $('open').addEventListener('click', open);
  $('pat').addEventListener('click', pat);
  $('star').addEventListener('click', () => {
    const step = $('hero').dataset.step;
    if (step === 'arrive') open(); else if (step !== 'sent') pat();
  });

  const count = () => { const n = NOTE_MAX - $('back').value.length; $('left').textContent = `${n} ${n === 1 ? 'letter' : 'letters'} left`; };
  $('back').addEventListener('input', () => { $('back').setCustomValidity(''); count(); });
  $('write').addEventListener('click', () => { show('reply'); count(); $('back').focus(); });
  $('cancel').addEventListener('click', () => { show('open'); $('write').focus(); });
  $('reply').addEventListener('submit', (e) => {
    e.preventDefault();
    if (!$('back').value.trim()) { $('back').setCustomValidity('Write a few words first.'); $('back').reportValidity(); return; }
    const d = new Date();
    const date = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
    // An answer to an answer is a fresh delivery: whoever is reading now is sending their own pet out again.
    reply = { note: $('back').value, from: $('me').value, date, pet, ...(home ? {} : { pats }) };
    const answer = encodeLetter(reply);
    $('link').value = linkFor(answer);
    $('copy').textContent = 'Copy the link';
    $('copied').hidden = true;
    $('copy').onclick = async () => {
      if (!await copyText(messageFor(reply, answer))) {
        $('link').select();
        $('copied').textContent = 'Press Ctrl+C to copy it.';
        $('copied').hidden = false;
        return;
      }
      $('sent-title').textContent = home ? `Off ${name} goes` : `${name} is heading home`;
      $('sent-to').textContent = `Copied. Now paste it to ${from}`;
      $('copy').textContent = 'Copy again';
      if (!still && !$('star').classList.contains('leaving')) { $('star').classList.add('leaving'); act('walk'); }
    };
    pose.mail = true;
    pose.mirror = true;
    act('idle');
    show('sent');
    $('sent-title').focus({ preventScroll: true });
    scrollTo(0, 0);
  });
  $('invite').addEventListener('click', async () => {
    const ok = await copyText(linkFor(code));
    $('invited').textContent = ok ? 'Copied. In ErgoPets, open Pet mail, choose “Got a letter?” and paste it there.' : 'Copy this page’s address, then in ErgoPets open Pet mail, choose “Got a letter?” and paste it there.';
  });

  if (!still) requestAnimationFrame(function loop(t) { draw(t); requestAnimationFrame(loop); });
}

addEventListener('hashchange', () => location.reload()); // another letter opened in the same tab
document.body.dataset.ready = 'true';
