// Shared monkey artwork.
// Art units: the body is centred on (0,0), feet at +126, ear tops at -126.
// In first person the monkey is 2.6 tiles tall, so 252 art units = 2.6 tiles.

export const CLAP_TIME = 0.3;
export const SPR = 480; // sprite canvas size
export const SPR_C = 240; // sprite centre (where art (0,0) sits)

const FUR = '#7b5334';
const FUR_DARK = '#4f3420';
const BELLY = '#c9996a';
const MUZZLE = '#dcb287';

function grinY(t) {
  return (1 - t) * (1 - t) * -46 + 2 * t * (1 - t) * -12 + t * t * -46;
}

export function drawCymbal(g, x, y, pulse) {
  g.save();
  g.translate(x, y);
  const grd = g.createRadialGradient(-10, -12, 4, 0, 0, 56);
  grd.addColorStop(0, '#fff3c4');
  grd.addColorStop(0.45, '#d8a834');
  grd.addColorStop(1, '#6e4f12');
  g.fillStyle = grd;
  g.beginPath();
  g.arc(0, 0, 54, 0, Math.PI * 2);
  g.fill();
  g.strokeStyle = 'rgba(80,55,15,0.9)';
  g.lineWidth = 3;
  g.beginPath();
  g.arc(0, 0, 36, 0, Math.PI * 2);
  g.stroke();
  g.fillStyle = '#fff6d0';
  g.beginPath();
  g.arc(0, 0, 11, 0, Math.PI * 2);
  g.fill();
  if (pulse > 0.5) {
    g.strokeStyle = 'rgba(255,240,180,' + pulse + ')';
    g.lineWidth = 4;
    g.beginPath();
    g.arc(0, 0, 62 + pulse * 10, 0, Math.PI * 2);
    g.stroke();
  }
  g.restore();
}

// Draws the full monkey. Caller sets up the transform (translate to centre, scale by face).
// o: { chasing, clapT, t }
export function drawMonkeyArt(g, o) {
  const chasing = !!o.chasing;
  const t = o.t || 0;
  const pulse = o.clapT > 0 ? Math.sin((o.clapT / CLAP_TIME) * Math.PI) : 0;
  const spread = 150 - 105 * pulse;
  const breathe = Math.sin(t * (chasing ? 0.02 : 0.005)) * (chasing ? 6 : 3);

  // Legs
  g.fillStyle = FUR_DARK;
  g.beginPath();
  g.ellipse(-30, 92, 26, 34, 0, 0, Math.PI * 2);
  g.fill();
  g.beginPath();
  g.ellipse(30, 92, 26, 34, 0, 0, Math.PI * 2);
  g.fill();

  // Tail
  g.strokeStyle = FUR;
  g.lineWidth = 14;
  g.lineCap = 'round';
  g.beginPath();
  g.moveTo(48, 60);
  g.bezierCurveTo(120, 70, 130, 0, 100, -20);
  g.stroke();

  // Body
  g.fillStyle = FUR;
  g.beginPath();
  g.ellipse(0, 14 + breathe, 58, 72, 0, 0, Math.PI * 2);
  g.fill();
  g.fillStyle = BELLY;
  g.beginPath();
  g.ellipse(0, 26 + breathe, 32, 44, 0, 0, Math.PI * 2);
  g.fill();

  // Stitched seams
  g.strokeStyle = '#2a170c';
  g.lineWidth = 2;
  g.setLineDash([4, 4]);
  g.beginPath();
  g.moveTo(-50, 10);
  g.quadraticCurveTo(-60, 40, -44, 70);
  g.moveTo(50, 10);
  g.quadraticCurveTo(60, 40, 44, 70);
  g.stroke();
  g.setLineDash([]);

  // Arms reaching out to the cymbals
  g.strokeStyle = FUR;
  g.lineWidth = 24;
  g.beginPath();
  g.moveTo(-44, -10);
  g.lineTo(-spread, -48);
  g.stroke();
  g.beginPath();
  g.moveTo(44, -10);
  g.lineTo(spread, -48);
  g.stroke();

  drawCymbal(g, -spread, -48, pulse);
  drawCymbal(g, spread, -48, pulse);

  if (pulse > 0.7) {
    g.fillStyle = 'rgba(255,230,140,' + (pulse - 0.5) + ')';
    g.beginPath();
    g.arc(0, -48, 30 * pulse, 0, Math.PI * 2);
    g.fill();
  }

  // Ears
  g.fillStyle = FUR;
  g.beginPath();
  g.arc(-42, -106, 20, 0, Math.PI * 2);
  g.fill();
  g.beginPath();
  g.arc(42, -106, 20, 0, Math.PI * 2);
  g.fill();
  g.fillStyle = '#b07a58';
  g.beginPath();
  g.arc(-42, -106, 11, 0, Math.PI * 2);
  g.fill();
  g.beginPath();
  g.arc(42, -106, 11, 0, Math.PI * 2);
  g.fill();

  // Head
  g.fillStyle = FUR;
  g.beginPath();
  g.arc(0, -74, 50, 0, Math.PI * 2);
  g.fill();

  // Muzzle and nose
  g.fillStyle = MUZZLE;
  g.beginPath();
  g.ellipse(0, -52, 30, 22, 0, 0, Math.PI * 2);
  g.fill();
  g.fillStyle = '#2a1a12';
  g.beginPath();
  g.ellipse(0, -62, 9, 6, 0, 0, Math.PI * 2);
  g.fill();

  // Grin with teeth
  g.strokeStyle = '#3b0d0d';
  g.lineWidth = 5;
  g.beginPath();
  g.moveTo(-32, -46);
  g.quadraticCurveTo(0, -12, 32, -46);
  g.stroke();
  g.fillStyle = '#f1e8cf';
  for (const tt of [0.2, 0.35, 0.5, 0.65, 0.8]) {
    const x = -32 + 64 * tt;
    g.beginPath();
    g.moveTo(x - 4, -46);
    g.lineTo(x + 4, -46);
    g.lineTo(x, grinY(tt));
    g.closePath();
    g.fill();
  }

  // Eyes: button eyes, glowing red when hunting
  g.fillStyle = '#120c08';
  g.beginPath();
  g.arc(-20, -84, 15, 0, Math.PI * 2);
  g.fill();
  g.beginPath();
  g.arc(20, -84, 15, 0, Math.PI * 2);
  g.fill();
  g.fillStyle = chasing ? '#ff2a1a' : '#8a1a12';
  g.beginPath();
  g.arc(-20, -84, 7, 0, Math.PI * 2);
  g.fill();
  g.beginPath();
  g.arc(20, -84, 7, 0, Math.PI * 2);
  g.fill();
  g.fillStyle = 'rgba(255,255,255,0.85)';
  g.beginPath();
  g.arc(-23, -88, 2.5, 0, Math.PI * 2);
  g.fill();

  // Stitches across the right eye
  g.strokeStyle = '#2a170c';
  g.lineWidth = 2;
  g.beginPath();
  g.moveTo(8, -96);
  g.lineTo(32, -72);
  g.moveTo(32, -96);
  g.lineTo(8, -72);
  g.stroke();
}

// Offscreen sprite, reused for every monkey draw.
const sprite = document.createElement('canvas');
sprite.width = SPR;
sprite.height = SPR;
const sg = sprite.getContext('2d');

// Renders the monkey into the shared sprite. darkness 0..1 darkens it (first-person only).
export function renderMonkeySprite(face, chasing, clapT, t, darkness) {
  sg.setTransform(1, 0, 0, 1, 0, 0);
  sg.clearRect(0, 0, SPR, SPR);
  sg.save();
  sg.translate(SPR_C, SPR_C);
  sg.scale(face, 1);
  drawMonkeyArt(sg, { chasing, clapT, t });
  sg.restore();
  if (darkness > 0) {
    sg.save();
    sg.globalCompositeOperation = 'source-atop';
    sg.fillStyle = 'rgba(2,2,8,' + Math.min(1, darkness) + ')';
    sg.fillRect(0, 0, SPR, SPR);
    sg.restore();
  }
  return sprite;
}

// Glowing red eyes drawn in screen space. cx,cy = monkey centre, scale = pixels per art unit.
export function drawMonkeyEyes(g, cx, cy, scale, glow) {
  if (glow <= 0.01) return;
  g.save();
  g.globalCompositeOperation = 'lighter';
  for (const ex of [-20, 20]) {
    const x = cx + ex * scale;
    const y = cy - 84 * scale;
    const r = 46 * scale;
    const gr = g.createRadialGradient(x, y, 0, x, y, r);
    gr.addColorStop(0, 'rgba(255,40,30,' + glow + ')');
    gr.addColorStop(1, 'rgba(255,40,30,0)');
    g.fillStyle = gr;
    g.beginPath();
    g.arc(x, y, r, 0, Math.PI * 2);
    g.fill();
  }
  g.restore();
}
