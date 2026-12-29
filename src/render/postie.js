// The postie outfit: a cap, and a letter held in the mouth. Drawn over any pet
// frame, so every pet (including ones people made) can carry the mail.
const COLOURS = { K: '#2B1B1E', N: '#2F4FA3', n: '#233C80', Y: '#FFC83D', W: '#FFFFFF', S: '#CDBFA8', R: '#E2342D' };
const CAP = ['..KKKKK..', '.KNNNNNK.', 'KNNNNYNNK', 'KnnnnnnnK', '.KKKKKKKK'];
const LETTER = ['KKKKKKKKKKK', 'KSWWWWWWWSK', 'KWSWWWWWSWK', 'KWWSWWWSWWK', 'KWWWRRRWWWK', 'KWWWWRWWWWK', 'KKKKKKKKKKK'];

function put(ctx, art, x, y, ox, oy, mirror) {
  art.forEach((row, r) => [...row].forEach((ch, c) => {
    if (ch === '.') return;
    ctx.fillStyle = COLOURS[ch];
    ctx.fillRect(ox + (mirror ? 31 - x - c : x + c), oy + y + r, 1, 1);
  }));
}

/** Over a 32x32 pet frame drawn at (ox, oy). Anchors are those of the unmirrored frame. */
export function drawPostie(ctx, anchors, ox, oy, mirror, { mail = true } = {}) {
  const [hx, hy] = anchors.head, [ex, ey] = anchors.eye;
  put(ctx, CAP, hx - 4, hy - 5, ox, oy, mirror);
  if (mail) put(ctx, LETTER, ex + 1, ey + 4, ox, oy, mirror);
}

export const POSTIE_W = 44, POSTIE_H = 38; // room for the cap and the letter around a frame

/** A postie pet on a canvas of its own. */
export function posePostie(canvas, bank, pet, { anim = 'idle', frame = 0, mirror = false, mail = true } = {}) {
  if (canvas.width !== POSTIE_W || canvas.height !== POSTIE_H) { canvas.width = POSTIE_W; canvas.height = POSTIE_H; }
  const ctx = canvas.getContext('2d');
  ctx.clearRect(0, 0, POSTIE_W, POSTIE_H);
  const f = bank.frame(pet, anim, frame, mirror);
  const ox = mirror ? POSTIE_W - 35 : 3;
  ctx.drawImage(f.canvas, ox, 6);
  drawPostie(ctx, f.anchors, ox, 6, mirror, { mail });
}

/** The pet's face, for its stamp. */
export function drawStamp(canvas, bank, pet) {
  canvas.width = 22; canvas.height = 20;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#BFE3FF';
  ctx.fillRect(0, 0, 22, 20);
  const f = bank.frame(pet, 'idle', 0, false);
  const ox = 11 - f.anchors.head[0], oy = 7 - f.anchors.head[1];
  ctx.drawImage(f.canvas, ox, oy);
  drawPostie(ctx, f.anchors, ox, oy, false, { mail: false });
}
