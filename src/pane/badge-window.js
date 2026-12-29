// The tiny window. It shows what the pane tells it and passes button presses back.
import { makeBadge } from './badge.js';
import { reachPane } from './popout.js';

let pane = null;
const show = makeBadge(document.getElementById('badge'), (act) => pane?.send({ type: 'act', act }));
pane = await reachPane((m) => {
  if (m?.type !== 'badge') return;
  document.body.classList.toggle('theme-dark', !!m.view.dark);
  document.body.classList.toggle('theme-light', !m.view.dark);
  show(m.view);
  document.body.dataset.ready = 'true';
}).catch(() => null);
pane?.send({ type: 'hello' });
