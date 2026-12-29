// The session badge: a pet, the time left, and a couple of buttons. The pane
// shows one, and so does the tiny pop-out window (badge.html), which is only a
// remote control: the pane keeps the time and plays the music.

const icon = (d) => `<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d}</svg>`;
const NOTE = '<path d="M9 18V6l10-2v12"/><circle cx="6.500" cy="18" r="2.500"/><circle cx="16.500" cy="16" r="2.500"/>';
const PLAY = '<path d="M8 5.500v13l10.500-6.500z" fill="currentColor"/>';
/** What each button does: [icon, label]. The label is also its tooltip. */
const ACTS = {
  pause: ['<path d="M8.500 5.500v13M15.500 5.500v13"/>', 'Pause'],
  resume: [PLAY, 'Carry on'],
  time: ['<circle cx="12" cy="13.500" r="7.500"/><path d="M12 9.500v4l2.500 2M9.500 2.500h5"/>', 'Time 25 minutes'],
  again: [PLAY, 'Focus again'],
  end: ['<path d="M6 6l12 12M18 6L6 18"/>', 'Finish'],
  music: [NOTE, 'Play music'],
  hush: [NOTE, 'Stop the music'],
  out: ['<path d="M14 5h5v5M19 5l-6 6M10 19H5v-5M5 19l6-6"/>', 'Put this in its own little window'],
  back: ['<path d="M13 6v5h5M19 5l-6 6M11 18v-5H6M5 19l6-6"/>', 'Put this back with the pets'],
};

/** 25 minutes as 25:00. Rounded up, so it never says 0:00 while there is time left. */
export function clock(ms) {
  const s = Math.max(0, Math.ceil(ms / 1000));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}

/** Fills `root`, and calls onAct(name) when a button is pressed. Returns show(view). */
export function makeBadge(root, onAct) {
  const pet = document.createElement('i'), words = document.createElement('div'), title = document.createElement('strong'), line = document.createElement('span'), row = document.createElement('div');
  pet.className = 'badge-pet';
  words.className = 'badge-words';
  row.className = 'badge-acts';
  words.append(title, line);
  root.append(pet, words, row);
  const buttons = [0, 1, 2].map(() => {
    const b = document.createElement('button');
    b.addEventListener('click', () => onAct(b.dataset.act));
    return b;
  });
  row.append(...buttons);
  /** view: { title, line, pet, acts: [name], on: name } */
  return (view) => {
    title.textContent = view.title;
    line.textContent = view.line;
    pet.hidden = !view.pet;
    if (view.pet && pet.dataset.look !== view.pet) { pet.dataset.look = view.pet; pet.style.backgroundImage = `url(${view.pet})`; }
    buttons.forEach((b, i) => {
      const act = view.acts[i];
      b.hidden = !act;
      if (!act || b.dataset.act === act) return;
      b.dataset.act = act;
      b.innerHTML = icon(ACTS[act][0]);
      b.title = ACTS[act][1];
      b.setAttribute('aria-label', ACTS[act][1]);
      b.classList.toggle('on', act === 'hush');
    });
  };
}
