// Small hand-placed pixel art for things that aren't pets: balls, clouds,
// visitors in the sky, and the focus corner.
const PIX = { K: '#2B1B1E', R: '#E2342D', W: '#FFFFFF', Y: '#E8B04B' };

export function drawPix(ctx, art, x, y, map = PIX, flip = false, k = 1) {
  for (let r = 0; r < art.length; r++) for (let c = 0; c < art[r].length; c++) {
    const ch = art[r][flip ? art[r].length - 1 - c : c];
    if (ch === '.') continue;
    ctx.fillStyle = map[ch] || PIX[ch];
    ctx.fillRect(Math.round(x) + c * k, Math.round(y) + r * k, k, k);
  }
}

// ------------------------------------------------------------------ balls
const LOOKS = [['#E2342D', '#FFFFFF'], ['#3E8EDE', '#FFE28A'], ['#5DB34A', '#F2FFE0'], ['#F2A62B', '#FFF3D0'], ['#A566D6', '#FFD9F2']];
export function drawBall(ctx, b, groundY) {
  if (b.left < 3000 && Math.floor(b.left / 180) % 2) return; // blinks before it's put away
  const [main, stripe] = LOOKS[b.look % LOOKS.length], r = b.r;
  const cx = Math.round(b.x - 0.5) + 0.5, cy = Math.round(groundY - b.y - r - 0.5) + 0.5;
  const n = Math.ceil(r) + 1;
  for (let y = -n; y <= n; y++) for (let x = -n; x <= n; x++) {
    const px = Math.floor(cx) + x, py = Math.floor(cy) + y, dx = px + 0.5 - cx, dy = py + 0.5 - cy, d = Math.hypot(dx, dy);
    if (d > r + 0.75) continue;
    const across = dx * Math.cos(b.spin) + dy * Math.sin(b.spin);
    ctx.fillStyle = d > r - 0.25 ? '#2B1B1E' : dx < -r * 0.2 && dy < -r * 0.35 && d < r * 0.75 ? '#FFFFFF' : Math.abs(across) < r * 0.3 ? stripe : main;
    ctx.fillRect(px, py, 1, 1);
  }
}

// ------------------------------------------------------------------ yard bits
const CLOUD = ['.......WWWWW....WWW.......', '....WWWWWWWWWWWWWWWWWW....', '..WWWWWWWWWWWWWWWWWWWWWW..', '.WWWWWWWWWWWWWWWWWWWWWWWW.', 'WWWWWWWWWWWWWWWWWWWWWWWWWW', 'SWWWWWWWWWWWWWWWWWWWWWWWWS', '.SSWWWWWSSWWWWWWWSSWWWWSS.', '...SSSSS..SSSSSSS..SSSS...'];
/** The cushion a pet rides on while you carry it. */
export function drawCloud(ctx, x, y) { drawPix(ctx, CLOUD, x - 13, y - 3, { W: '#FFFFFF', S: '#D5E0F2' }); }

const POOP = ['....K....', '...KBK...', '..KBBLK..', '..KBBBK..', '.KBWBWLK.', '.KBBBBBK.', 'KBBBBBBLK', 'KKKKKKKKK'];
export function drawPoop(ctx, q, groundY, t) {
  drawPix(ctx, POOP, q.x - 4, groundY - 6, { B: '#8A5A35', L: '#B98352', W: '#FFFFFF' });
  if (q.age < 6000) for (const i of [-4, 0, 4]) drawPix(ctx, ['A.', '.A', 'A.'], q.x + i, groundY - 13 - ((t / 200 + i) & 1), { A: 'rgba(160,190,110,.8)' });
}

const WANTS = {
  pat: ['.R.R.', 'RRRRR', 'RRRRR', '.RRR.', '..R..'],
  ball: ['.KKK.', 'KRRWK', 'KRRRK', 'KWRRK', '.KKK.'],
  food: ['Y.....Y', 'YYYYYYY', 'YYYYYYY', 'Y.....Y'],
};
const BUBBLE = ['..KKKKKKKKK..', '.KWWWWWWWWWK.', 'KWWWWWWWWWWWK', 'KWWWWWWWWWWWK', 'KWWWWWWWWWWWK', 'KWWWWWWWWWWWK', 'KWWWWWWWWWWWK', '.KWWWWWWWWWK.', '..KKKKKKKKK..', '....KWK......', '...KK........'];
export function drawWant(ctx, type, x, y) {
  drawPix(ctx, BUBBLE, x - 6, y - 11);
  drawPix(ctx, WANTS[type], x - (WANTS[type][0].length >> 1), y - 9, { Y: '#C98A2E' });
}

export function drawEffect(ctx, e) {
  const v = e.age / e.ttl;
  if (e.type === 'dust') {
    ctx.fillStyle = `rgba(255,250,235,${0.8 * (1 - v)})`;
    const r = 1 + Math.round(v * 2);
    ctx.fillRect(Math.round(e.x) - r, Math.round(e.y) - r - Math.round(v * 3), 2 * r, 2 * r - 1);
  }
  if (e.type === 'sparkle') {
    ctx.fillStyle = '#FFE9A0';
    for (let i = 0; i < 6; i++) { const a = (i * Math.PI) / 3, d = 3 + v * 9; ctx.fillRect(Math.round(e.x + Math.cos(a) * d), Math.round(e.y + Math.sin(a) * d), v < 0.5 ? 2 : 1, v < 0.5 ? 2 : 1); }
  }
}

// ------------------------------------------------------------------ visitors
const SKY = {
  butterfly: [['PP...PP', 'PPPKPPP', '.PPKPP.', '..PKP..', '.PP.PP.'], ['..P.P..', '..PKP..', '..PKP..', '..PKP..', '...P...']],
  plane: [['KK............', 'KWKKK.........', '.KWWWKKKK.....', '..KWWWWWWKKK..', '..KSSSSWWWWWKK', '.KSSKKKKKKK...', '.KKK..........']],
  birds: [['K...K.......', '.K.K...K...K', '..K.....K.K.', '.........K..'], ['............', 'KK.KK.......', '..K....KK.KK', '.........K..']],
  balloon: [['....KKKKK....', '..KKRRYRRKK..', '.KRRRYYYRRRK.', '.KRRYYYYYRRK.', 'KRRRYYYYYRRRK', 'KRRRYYYYYRRRK', 'KRRRYYYYYRRRK', '.KRRYYYYYRRK.', '.KRRRYYYRRRK.', '..KRRYYYRRK..', '...KRRYRRK...', '....K.K.K....', '....K...K....', '....KBBBK....', '....KBBBK....', '.....KKK.....']],
  leaf: [['..KKK.', '.KGGGK', 'KGGGK.', '.KKK..', 'K.....'], ['......', '.KKKK.', 'KGGGGK', '.KKKK.', '.K....']],
  star: [['T.T.T.TYYW', '.T.T.TYYWW', 'T.T.T.TYYW']],
  owl: [['K.......K', 'BK.KKK.KB', 'BBKYBYKBB', '.BBBOBBB.', '...BBB...'], ['...KKK...', '..KYBYK..', 'BBBBOBBBB', 'BBBBBBBBB', 'K..BBB..K']],
  sleigh: [['...................W......', '..............K.K.RR...KK.', '.K.K..K.K......KK.RSS..RK.', '..KK...KK..R.BBBB.RRR.RRK.', '.BBBB.BBBB.....BBBKKKRRRRK', '...BBB..BBBKKKBBB..KRRRRRK', '..BBBB.BBBB...B..B..KKKKK.', '..B..B.B..B..B....BYY.Y.YY', '...................YYYYYY.']],
};
const SKY_COLOURS = { P: '#F28FB5', S: '#D7E1F0', B: '#9A6B45', G: '#E58A3C', T: 'rgba(255,240,190,.5)', O: '#F2A62B' };
export function drawFlyby(ctx, f, night) {
  const frames = SKY[f.type];
  if (!frames) return;
  const art = frames[Math.floor(f.age / (f.type === 'leaf' ? 420 : 170)) % frames.length];
  const map = { ...SKY_COLOURS, ...(f.type === 'star' || f.type === 'birds' ? { K: night ? '#C9D3F2' : '#4A5168', Y: '#FFE9A0' } : { Y: '#FFC83D' }) };
  if (f.type === 'sleigh') map.S = '#F2C9A8';
  const k = ['butterfly', 'leaf'].includes(f.type) ? 1 : 2;
  drawPix(ctx, art, f.x - (art[0].length * k) / 2, f.y - (art.length * k) / 2, map, f.type === 'sleigh' ? f.dir > 0 : f.dir < 0, k);
}

/** Who might pass by right now. */
export function visitors({ night, kind, month }) {
  if (['rain', 'storm', 'snow'].includes(kind)) return month === 11 ? ['leaf', 'sleigh'] : ['leaf'];
  const list = night ? ['star', 'owl'] : ['butterfly', 'butterfly', 'plane', 'birds', 'balloon', 'leaf'];
  return month === 11 ? [...list, 'sleigh', 'sleigh'] : list;
}

// ------------------------------------------------------------------ focus corner
const LAPTOP = ['........KK.', '.......KBBK', '.......KBBK', '......KBBK.', '......KBBK.', '.....KBBK..', 'KKKKKKKKK..', 'KSSSSSSSK..', 'KKKKKKKKK..'];
const LANTERN = ['...KKK...', '..K...K..', '..KKKKK..', '.KYYYYYK.', 'KYYWWWYYK', 'KYWWWWWYK', 'KYYWWWYYK', '.KYYYYYK.', '..KKKKK..', '....K....'];
const POT = ['KKKKKKKKK', 'KTTTTTTTK', '.KTTTTTK.', '.KTTTTTK.', '..KKKKK..'];

/** Dusk falls round the desks and a lantern comes on. `v`: 0 off to 1 fully lit. */
export function drawStudy(ctx, w, h, { v, x0, x1, groundY, t }) {
  ctx.fillStyle = `rgba(22,18,58,${0.5 * v})`;
  ctx.fillRect(0, 0, w, h);
  const cx = (x0 + x1) / 2, wide = (x1 - x0) / 2 + 46, flick = Math.round(Math.sin(t / 900));
  for (const [k, a] of [[1, 0.05], [0.88, 0.05], [0.76, 0.06], [0.64, 0.06], [0.52, 0.07], [0.4, 0.07]]) {
    ctx.fillStyle = `rgba(255,196,110,${a * v})`;
    const rx = wide * k + flick, ry = 74 * k + flick;
    for (let y = -Math.round(ry); y <= 34; y += 2) { const half = Math.round(rx * Math.sqrt(Math.max(0, 1 - (y / (y > 0 ? 40 * k : ry)) ** 2))); ctx.fillRect(Math.round(cx - half), Math.round(groundY - 6 + y), 2 * half, 2); }
  }
  ctx.globalAlpha = v;
  const sway = Math.round(Math.sin(t / 1300)); // it hangs from the trees
  ctx.fillStyle = '#4A3328';
  ctx.fillRect(Math.round(cx), groundY - 150, 1, 92);
  drawPix(ctx, LANTERN, cx - 4 + sway, groundY - 60, { Y: '#FFC83D', W: '#FFF6D8', K: '#4A3328' });
  ctx.globalAlpha = 1;
}
/** `busy`: you're typing, so they are too. */
export function drawLaptop(ctx, x, groundY, busy, t) {
  drawPix(ctx, LAPTOP, x, groundY - 6, { B: busy && Math.floor(t / 140) % 2 ? '#DDF3FF' : '#8FD0FF', S: '#C9CFDD', K: '#3A3448' });
}
/** A seedling that grows over the session. No numbers, and nothing wilts if you stop. */
export function drawSprout(ctx, x, groundY, grown) {
  const top = groundY - 3, tall = Math.round(2 + 13 * grown);
  ctx.fillStyle = '#4E9A3C';
  ctx.fillRect(Math.round(x), top - tall, 1, tall);
  for (let i = 1; i * 4 < tall; i++) { const s = i % 2 ? 1 : -3; ctx.fillStyle = '#6CC255'; ctx.fillRect(Math.round(x) + s, top - i * 4, 3, 1); ctx.fillRect(Math.round(x) + s + (i % 2 ? 1 : 0), top - i * 4 - 1, 2, 1); }
  if (grown < 0.25) { ctx.fillStyle = '#6CC255'; ctx.fillRect(Math.round(x) - 1, top - tall, 3, 1); }
  if (grown > 0.8) drawPix(ctx, grown > 0.95 ? ['.P.P.', 'PPYPP', '.YYY.', 'PPYPP', '.P.P.'] : ['.P.', 'PPP', '.G.'], x - (grown > 0.95 ? 2 : 1), top - tall - 3, { P: '#F48FA0', Y: '#FFC83D', G: '#4E9A3C' });
  drawPix(ctx, POT, x - 4, groundY - 3, { T: '#C9693F' });
}
