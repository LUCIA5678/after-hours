// Rendering: top-down view, first-person raycaster, HUD, jumpscares and the attack sequence.
import {
  G, TILE, BEAM_RANGE, BEAM_HALF, HACK_TIME, clamp, centerPx, tileAt, lightAt, fmtTime, nearestTerminal,
} from './state.js';
import { isSolidChar } from './levels.js';
import { renderMonkeySprite, drawMonkeyEyes, SPR, SPR_C } from './monkey-art.js';

const PLANE = Math.tan(Math.PI / 6); // camera plane length, gives a 60 degree field of view
const SCALE = 3; // first-person buffer is drawn at 1/3 resolution for a lo-fi look
const ART_HALF = 230; // art units covering the arms and cymbals
const C = [0, 0, 0]; // scratch colour for wall and floor shading

const isDigit = (ch) => ch >= '1' && ch <= '9';
// Base wall colour per level kind: painted plaster for offices, grey concrete for the garage
const WALL_BASE = { facility: [66, 62, 52], office: [138, 132, 116], garage: [84, 84, 84] };
const hash = (a, b) => ((a * 73856093) ^ (b * 19349663)) >>> 0;
const easeOut = (x) => 1 - Math.pow(1 - x, 3);
const set = (r, g, b) => {
  C[0] = r;
  C[1] = g;
  C[2] = b;
};

const maskCanvas = document.createElement('canvas');
const mctx = maskCanvas.getContext('2d');
const buf = document.createElement('canvas');
const bctx = buf.getContext('2d');
let bw = 1;
let bh = 1;
let zBuf = new Float32Array(1);
const signCache = {};
let nowT = 0; // frame time, drives the blinking terminal screens

// Per-floor look: tile colours for the top-down view and [r,g,b] for the first-person floor
const FLOOR_STYLE = {
  marble: { tiles: ['#2d2b35', '#27252e'], seam: 'rgba(0,0,0,0.35)', rgb: [42, 40, 48], rgbB: [50, 48, 58] },
  tile: { tiles: ['#3a3d40', '#2f3235'], seam: 'rgba(0,0,0,0.5)', rgb: [46, 50, 52], rgbB: [38, 42, 44] },
  concrete: { tiles: ['#2b2b2b', '#262626'], seam: 'rgba(0,0,0,0.45)', rgb: [40, 40, 40], rgbB: [33, 33, 33] },
  metal: { tiles: ['#1f2b2e', '#1a2427'], seam: 'rgba(90,130,130,0.3)', rgb: [30, 42, 44], rgbB: [23, 34, 36] },
};

export function resizeRender(W, H) {
  maskCanvas.width = W;
  maskCanvas.height = H;
  bw = Math.max(1, Math.floor(W / SCALE));
  bh = Math.max(1, Math.floor(H / SCALE));
  buf.width = bw;
  buf.height = bh;
  zBuf = new Float32Array(bw);
}

// Each store gets its own sign colours from the floor's theme
const DEFAULT_SIGN = { bg: '#4a1818', border: '#c8961e', fg: '#ffd27a' };
function signStyle(digit) {
  return (G.level.signColors && G.level.signColors[digit]) || DEFAULT_SIGN;
}

// The run of sign tiles (plus doorway gaps) that makes up one store sign.
function spanOf(c, r) {
  const row = G.grid[r];
  const d = row[c];
  let s = c;
  let e = c;
  while (s > 0 && (row[s - 1] === d || row[s - 1] === 'D')) s--;
  while (e < row.length - 1 && (row[e + 1] === d || row[e + 1] === 'D')) e++;
  return { start: s, len: e - s + 1 };
}

// Pixel data of a rendered store-name sign, cached per level and digit.
function signData(digit) {
  const key = G.level.name + '|' + digit;
  if (signCache[key]) return signCache[key];
  const cv = document.createElement('canvas');
  cv.width = 256;
  cv.height = 64;
  const g = cv.getContext('2d');
  const st = signStyle(digit);
  g.fillStyle = st.bg;
  g.fillRect(0, 0, 256, 64);
  g.strokeStyle = st.border;
  g.lineWidth = 4;
  g.strokeRect(3, 3, 250, 58);
  g.fillStyle = st.fg;
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  const name = G.level.signs[digit] || 'SHOP';
  let size = 34;
  g.font = 'bold ' + size + 'px "Courier New", monospace';
  while (g.measureText(name).width > 232 && size > 10) {
    size--;
    g.font = 'bold ' + size + 'px "Courier New", monospace';
  }
  g.fillText(name, 128, 33);
  const data = g.getImageData(0, 0, 256, 64).data;
  signCache[key] = data;
  return data;
}

// ------------------------------------------------------------------
// TOP-DOWN VIEW
// ------------------------------------------------------------------
function circle(ctx, x, y, r, color) {
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.fill();
}

function drawGate(ctx, x, y, open) {
  if (open) {
    ctx.fillStyle = '#1f4a3a';
    ctx.fillRect(x, y, TILE, TILE);
    ctx.fillStyle = 'rgba(120,255,190,0.25)';
    ctx.fillRect(x + 4, y, TILE - 8, TILE);
    return;
  }
  ctx.fillStyle = '#6a6a72';
  ctx.fillRect(x, y, TILE, TILE);
  ctx.strokeStyle = '#3f3f46';
  ctx.lineWidth = 2;
  for (let i = 4; i < TILE; i += 8) {
    ctx.beginPath();
    ctx.moveTo(x + i, y);
    ctx.lineTo(x + i, y + TILE);
    ctx.stroke();
  }
  ctx.fillStyle = '#c8201c';
  ctx.fillRect(x + 6, y + 13, TILE - 12, 6);
}

function drawTile(ctx, ch, x, y, c, r, view) {
  if (ch === '#') {
    ctx.fillStyle = '#2b2a34';
    ctx.fillRect(x, y, TILE, TILE);
    ctx.fillStyle = '#3e3d4a';
    ctx.fillRect(x, y, TILE, 4);
    return;
  }
  const fs = FLOOR_STYLE[G.level.floor] || FLOOR_STYLE.marble;
  ctx.fillStyle = (c + r) % 2 ? fs.tiles[0] : fs.tiles[1];
  ctx.fillRect(x, y, TILE, TILE);
  ctx.strokeStyle = fs.seam;
  ctx.lineWidth = 1;
  ctx.strokeRect(x + 0.5, y + 0.5, TILE - 1, TILE - 1);
  const mx = x + TILE / 2;
  const my = y + TILE / 2;

  switch (ch) {
    case 'S': {
      ctx.fillStyle = '#4a3b30';
      ctx.fillRect(x + 1, y + 1, TILE - 2, TILE - 2);
      const pal = ['#6b2e2e', '#2e4a6b', '#5b5b2e', '#3e5b3e', '#6b5a2e'];
      const h = hash(c, r);
      for (let i = 0; i < 3; i++) {
        for (let j = 0; j < 2; j++) {
          ctx.fillStyle = pal[(h + i * 2 + j) % pal.length];
          ctx.fillRect(x + 4 + i * 9, y + 4 + j * 13, 7, 9);
        }
      }
      break;
    }
    case 'L':
      ctx.fillStyle = '#44566e';
      ctx.fillRect(x + 1, y + 1, TILE - 2, TILE - 2);
      ctx.fillStyle = '#2d3a4b';
      ctx.fillRect(x + 15, y + 2, 2, TILE - 4);
      ctx.fillStyle = '#7d8ea3';
      ctx.fillRect(x + 4, y + 8, 3, 2);
      ctx.fillRect(x + 4, y + 20, 3, 2);
      break;
    case 'T':
      circle(ctx, mx, my, 13, '#5a4632');
      circle(ctx, mx, my, 4, '#3b2c1f');
      break;
    case 'P':
      circle(ctx, mx, my, 12, '#2f6a34');
      circle(ctx, mx, my, 6, '#4f9a4e');
      break;
    case 'F': {
      // Stone basin with water that runs into neighbouring fountain tiles
      const isF = (cc, rr) => tileAt(cc, rr) === 'F';
      ctx.fillStyle = '#8c8c96';
      ctx.fillRect(x, y, TILE, TILE);
      const x0 = isF(c - 1, r) ? x : x + 3;
      const x1 = isF(c + 1, r) ? x + TILE : x + TILE - 3;
      const y0 = isF(c, r - 1) ? y : y + 3;
      const y1 = isF(c, r + 1) ? y + TILE : y + TILE - 3;
      ctx.fillStyle = (c + r) % 2 ? '#2f6a94' : '#2a5f86';
      ctx.fillRect(x0, y0, x1 - x0, y1 - y0);
      if (hash(c, r) % 3 === 0) {
        ctx.fillStyle = 'rgba(180,220,255,0.35)';
        ctx.fillRect(x + 6 + (hash(c, r) % 12), y + 10 + (hash(r, c) % 12), 9, 2);
      }
      break;
    }
    case 'B':
      ctx.fillStyle = '#6b4a2e';
      ctx.fillRect(x + 3, y + 10, TILE - 6, 12);
      ctx.fillStyle = '#8a6240';
      ctx.fillRect(x + 3, y + 10, TILE - 6, 3);
      ctx.fillStyle = '#3a2a1a';
      ctx.fillRect(x + 5, y + 22, 3, 6);
      ctx.fillRect(x + TILE - 8, y + 22, 3, 6);
      break;
    case 'X':
    case 'x': {
      // Security terminal: a dark console with a screen. Amber and blinking until hacked, green after.
      const hacked = ch === 'x';
      ctx.fillStyle = '#2a2a33';
      ctx.fillRect(x + 4, y + 6, TILE - 8, TILE - 12);
      const glow = 0.55 + 0.45 * Math.sin(nowT * 0.006 + c * 0.7 + r);
      ctx.fillStyle = hacked ? 'rgba(90,230,140,0.85)' : 'rgba(255,170,40,' + glow + ')';
      ctx.fillRect(x + 7, y + 9, TILE - 14, TILE - 20);
      ctx.fillStyle = '#15151b';
      ctx.fillRect(x + 6, y + TILE - 9, TILE - 12, 3);
      break;
    }
    case 'K': {
      // Parked car seen from above: painted body, windscreen, roof, tyres, headlights
      const body = ['#8a1f1f', '#2a4a7a', '#d8d8d0', '#3a3a3a', '#6a7a4a'][hash(c, r) % 5];
      ctx.fillStyle = 'rgba(0,0,0,0.4)';
      ctx.fillRect(x + 3, y + 3, TILE - 4, TILE - 4); // shadow
      ctx.fillStyle = body;
      ctx.fillRect(x + 4, y + 2, TILE - 8, TILE - 4);
      ctx.fillStyle = '#1a2230';
      ctx.fillRect(x + 7, y + 5, TILE - 14, 5); // windscreen
      ctx.fillRect(x + 7, y + TILE - 10, TILE - 14, 5); // rear window
      ctx.fillStyle = 'rgba(255,255,255,0.12)';
      ctx.fillRect(x + 8, y + 12, TILE - 16, 8); // roof
      ctx.fillStyle = '#0c0c0c';
      ctx.fillRect(x + 2, y + 5, 3, 6);
      ctx.fillRect(x + TILE - 5, y + 5, 3, 6);
      ctx.fillRect(x + 2, y + TILE - 11, 3, 6);
      ctx.fillRect(x + TILE - 5, y + TILE - 11, 3, 6);
      ctx.fillStyle = '#ffe9a0';
      ctx.fillRect(x + 6, y + 2, 3, 2); // headlights
      ctx.fillRect(x + TILE - 9, y + 2, 3, 2);
      break;
    }
    case 'Q':
      circle(ctx, mx, my + 1, 11, 'rgba(0,0,0,0.35)');
      circle(ctx, mx, my, 10, '#6e6e78');
      circle(ctx, mx - 2, my - 2, 5, '#9a9aa6');
      break;
    case 'M':
      circle(ctx, mx, my, 8, '#c8b49a');
      circle(ctx, mx, my - 3, 4, '#e6d6bf');
      break;
    case 'C':
      if (G.level.kind === 'office') {
        // Wooden desk with a monitor
        ctx.fillStyle = '#6e4e30';
        ctx.fillRect(x + 2, y + 6, TILE - 4, TILE - 12);
        ctx.fillStyle = '#8a6440';
        ctx.fillRect(x + 2, y + 6, TILE - 4, 3);
        ctx.fillStyle = '#1d2a3a';
        ctx.fillRect(x + 8, y + 9, 12, 8);
        ctx.fillStyle = '#7fb0e0';
        ctx.fillRect(x + 9, y + 10, 10, 6);
        break;
      }
      ctx.fillStyle = '#8c8c96';
      ctx.fillRect(x + 2, y + 8, TILE - 4, TILE - 16);
      ctx.fillStyle = '#b5b5be';
      ctx.fillRect(x + 2, y + 8, TILE - 4, 3);
      break;
    case 'E':
      ctx.fillStyle = '#5e5e68';
      ctx.fillRect(x, y, TILE, TILE);
      ctx.fillStyle = '#8a8a96';
      for (let i = 0; i < TILE; i += 8) ctx.fillRect(x + i, y, 3, TILE);
      break;
    case 'G':
      drawGate(ctx, x, y, false);
      break;
    case 'g':
      drawGate(ctx, x, y, true);
      break;
    default:
      if (isDigit(ch)) {
        const st = signStyle(ch);
        ctx.fillStyle = st.bg;
        ctx.fillRect(x, y + 3, TILE, TILE - 6);
        ctx.fillStyle = st.border;
        ctx.fillRect(x, y + TILE - 6, TILE, 2);
        // The store name is drawn once, over the visible part of its sign
        const sp = spanOf(c, r);
        const vs = Math.max(sp.start, view.c0);
        const ve = Math.min(sp.start + sp.len - 1, view.c1);
        if (c === vs) {
          const tx = x + ((ve - vs + 1) * TILE) / 2;
          ctx.fillStyle = signStyle(ch).fg;
          ctx.font = 'bold 12px "Courier New", monospace';
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillText(G.level.signs[ch] || 'SHOP', tx, y + TILE / 2 - 1);
          ctx.textAlign = 'left';
        }
      }
  }
}

function drawWorldItems(ctx, t) {
  // Unhacked terminals get a soft amber pulse so they can be spotted in the dark
  for (const term of G.terminals) {
    if (term.hacked) continue;
    const x = term.x - G.camX;
    const y = term.y - G.camY;
    const pulse = 0.5 + 0.5 * Math.sin(t * 0.005 + term.c);
    const glow = ctx.createRadialGradient(x, y, 0, x, y, 26);
    glow.addColorStop(0, 'rgba(255,170,40,' + (0.22 + pulse * 0.2) + ')');
    glow.addColorStop(1, 'rgba(255,170,40,0)');
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.arc(x, y, 26, 0, Math.PI * 2);
    ctx.fill();
  }
  for (const b of G.batteryItems) {
    if (b.taken) continue;
    const x = b.x - G.camX;
    const y = b.y - G.camY;
    ctx.fillStyle = '#3fbf5a';
    ctx.fillRect(x - 5, y - 7, 10, 14);
    ctx.fillStyle = '#d8ffe0';
    ctx.fillRect(x - 2, y - 4, 4, 2);
    ctx.fillRect(x - 3, y - 1, 6, 2);
    ctx.fillRect(x - 2, y + 2, 4, 2);
  }
}

function drawPlayer(ctx, x, y) {
  ctx.fillStyle = 'rgba(0,0,0,0.4)';
  ctx.beginPath();
  ctx.ellipse(x, y + 12, 10, 4, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#2f4d6e';
  ctx.fillRect(x - 7, y - 2, 14, 16);
  ctx.fillStyle = '#d8b08c';
  ctx.beginPath();
  ctx.arc(x, y - 7, 6, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#1a1410';
  ctx.beginPath();
  ctx.arc(x, y - 9, 6, Math.PI, 0);
  ctx.fill();
}

function radial(g, x, y, r, stops) {
  const gr = g.createRadialGradient(x, y, 0, x, y, r);
  for (const [o, a] of stops) gr.addColorStop(o, 'rgba(0,0,0,' + a + ')');
  g.fillStyle = gr;
  g.beginPath();
  g.arc(x, y, r, 0, Math.PI * 2);
  g.fill();
}

// Darkness over the top-down view: only lamps, the flashlight cone and the player reveal the floor
function buildTopMask() {
  const g = mctx;
  const W = G.W;
  const H = G.H;
  const p = G.player;
  g.setTransform(1, 0, 0, 1, 0, 0);
  g.globalCompositeOperation = 'source-over';
  g.fillStyle = 'rgba(2,2,6,0.985)';
  g.fillRect(0, 0, W, H);
  g.globalCompositeOperation = 'destination-out';

  const sx = p.x - G.camX;
  const sy = p.y - G.camY;
  radial(g, sx, sy, 80, [[0, 0.8], [0.6, 0.4], [1, 0]]);

  for (const l of G.lamps) {
    if (l.k < 0.01) continue;
    const x = centerPx(l.c) - G.camX;
    const y = centerPx(l.r) - G.camY;
    if (x < -200 || y < -200 || x > W + 200 || y > H + 200) continue;
    radial(g, x, y, 150, [[0, 0.9 * l.k], [0.5, 0.45 * l.k], [1, 0]]);
  }

  if (G.lit && !p.hidden) {
    const a = p.aim;
    g.beginPath();
    g.moveTo(sx, sy);
    g.arc(sx, sy, BEAM_RANGE, a - BEAM_HALF, a + BEAM_HALF);
    g.closePath();
    const gr = g.createRadialGradient(sx, sy, 0, sx, sy, BEAM_RANGE);
    gr.addColorStop(0, 'rgba(0,0,0,1)');
    gr.addColorStop(0.55, 'rgba(0,0,0,0.95)');
    gr.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = gr;
    g.fill();
  }
  g.globalCompositeOperation = 'source-over';
}

function drawBeamTint(ctx) {
  if (!G.lit) return;
  const p = G.player;
  const sx = p.x - G.camX;
  const sy = p.y - G.camY;
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  ctx.beginPath();
  ctx.moveTo(sx, sy);
  ctx.arc(sx, sy, BEAM_RANGE, p.aim - BEAM_HALF, p.aim + BEAM_HALF);
  ctx.closePath();
  const gr = ctx.createRadialGradient(sx, sy, 0, sx, sy, BEAM_RANGE);
  gr.addColorStop(0, 'rgba(255,225,160,0.10)');
  gr.addColorStop(1, 'rgba(255,225,160,0)');
  ctx.fillStyle = gr;
  ctx.fill();
  ctx.restore();
}

// Coloured glow around each lamp, in the floor's light colour
function drawLampTint(ctx) {
  const lamp = G.level.theme ? G.level.theme.lamp : [255, 210, 150];
  const rgb = lamp.join(',');
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  for (const l of G.lamps) {
    if (l.k < 0.05) continue;
    const x = centerPx(l.c) - G.camX;
    const y = centerPx(l.r) - G.camY;
    if (x < -160 || y < -160 || x > G.W + 160 || y > G.H + 160) continue;
    const gr = ctx.createRadialGradient(x, y, 0, x, y, 150);
    gr.addColorStop(0, 'rgba(' + rgb + ',' + 0.16 * l.k + ')');
    gr.addColorStop(1, 'rgba(' + rgb + ',0)');
    ctx.fillStyle = gr;
    ctx.fillRect(x - 150, y - 150, 300, 300);
  }
  ctx.restore();
}

export function renderTop(ctx, t) {
  nowT = t;
  const W = G.W;
  const H = G.H;
  const p = G.player;
  const m = G.monkey;
  const cols = G.grid[0].length;
  const rows = G.grid.length;
  const c0 = Math.max(0, Math.floor(G.camX / TILE) - 1);
  const c1 = Math.min(cols - 1, Math.floor((G.camX + W) / TILE) + 1);
  const r0 = Math.max(0, Math.floor(G.camY / TILE) - 1);
  const r1 = Math.min(rows - 1, Math.floor((G.camY + H) / TILE) + 1);
  const view = { c0, c1 };

  ctx.setTransform(1, 0, 0, 1, 0, 0);
  for (let r = r0; r <= r1; r++) {
    for (let c = c0; c <= c1; c++) {
      drawTile(ctx, G.grid[r][c], c * TILE - G.camX, r * TILE - G.camY, c, r, view);
    }
  }
  drawWorldItems(ctx, t);

  // Progress ring while hacking a terminal
  if (G.hackFocus) {
    const frac = clamp(G.hackFocus.progress / HACK_TIME, 0, 1);
    ctx.strokeStyle = '#7dffb0';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.arc(G.hackFocus.x - G.camX, G.hackFocus.y - G.camY, 24, -Math.PI / 2, -Math.PI / 2 + frac * Math.PI * 2);
    ctx.stroke();
  }

  const sx = m.x - G.camX;
  const sy = m.y - G.camY;
  const sp = renderMonkeySprite(m.face, m.state === 'chase', m.clapT, t, 0);
  ctx.drawImage(sp, sx - SPR_C, sy - SPR_C);
  if (!p.hidden) drawPlayer(ctx, p.x - G.camX, p.y - G.camY);

  buildTopMask();
  ctx.drawImage(maskCanvas, 0, 0);
  drawLampTint(ctx);
  drawBeamTint(ctx);

  const dist = Math.hypot(p.x - m.x, p.y - m.y);
  const glow = clamp(1 - dist / 560, 0, 1) * (m.state === 'chase' ? 1 : 0.5);
  drawMonkeyEyes(ctx, sx, sy, 1, glow);
}

// ------------------------------------------------------------------
// FIRST-PERSON VIEW (raycaster)
// ------------------------------------------------------------------
function wallColor(ch, u, v, c, r) {
  switch (ch) {
    case 'S': {
      const bx = Math.floor(u * 4);
      const by = Math.floor(v * 3);
      const cu = (u * 4) % 1;
      const cv = (v * 3) % 1;
      if (cu > 0.15 && cu < 0.85 && cv > 0.2 && cv < 0.9) {
        const pal = [[150, 60, 60], [60, 100, 150], [150, 150, 70], [70, 140, 70], [160, 130, 60]];
        const p = pal[hash(c * 3 + bx, r * 5 + by) % pal.length];
        set(p[0], p[1], p[2]);
      } else {
        set(92, 64, 44);
      }
      return;
    }
    case 'L': {
      const k = (u * 6) % 1 < 0.06 ? 0.6 : 1;
      if (u > 0.78 && u < 0.86 && v > 0.45 && v < 0.55) set(190, 190, 200);
      else set(60 * k, 80 * k, 104 * k);
      return;
    }
    case 'T': {
      const k = v < 0.12 ? 1.3 : 1;
      set(120 * k, 92 * k, 60 * k);
      return;
    }
    case 'P':
      if (v > 0.7) set(80, 55, 35);
      else set(46, 96, 52);
      return;
    case 'F': {
      const k = 0.9 + 0.1 * Math.sin(u * 18 + v * 6);
      if (v > 0.85) set(150, 150, 160);
      else set(40 * k, 80 * k, 120 * k);
      return;
    }
    case 'M':
      if (v < 0.25) set(200, 176, 150);
      else set(170, 150, 130);
      return;
    case 'C': {
      if (G.level.kind === 'office') {
        // Wooden desk front with a drawer seam
        const k = v % 0.5 < 0.03 ? 0.7 : 1;
        set(120 * k, 84 * k, 50 * k);
        return;
      }
      const k = (u * 4) % 1 < 0.04 ? 0.7 : 1;
      set(150 * k, 150 * k, 156 * k);
      return;
    }
    case 'E': {
      const k = ((u + v) * 8) % 1 < 0.35 ? 1.25 : 1;
      set(90 * k, 90 * k, 100 * k);
      return;
    }
    case 'Q': {
      // Round pillar: shade by the curve of the cylinder
      const k = 0.7 + 0.3 * Math.sin(u * Math.PI);
      set(140 * k, 140 * k, 150 * k);
      return;
    }
    case 'G': {
      const k = (u * 6) % 1 < 0.5 ? 1 : 0.6;
      set(120 * k, 120 * k, 128 * k);
      if (v > 0.4 && v < 0.5) set(200, 30, 30);
      return;
    }
    case 'K': {
      // Car side: painted body, dark side windows, a chrome trim line, black tyres, headlights at the ends
      const body = [[138, 31, 31], [42, 74, 122], [216, 216, 208], [58, 58, 58], [106, 122, 74]][hash(c, r) % 5];
      if (v > 0.84 && (u < 0.2 || u > 0.8)) set(14, 14, 14); // tyres
      else if (v > 0.9) set(20, 20, 20); // sill shadow
      else if (v < 0.2 && (u < 0.12 || u > 0.88)) set(255, 232, 160); // headlights
      else if (v > 0.48 && v < 0.52) set(190, 190, 196); // chrome trim
      else if (v > 0.26 && v < 0.46 && u > 0.14 && u < 0.86) set(26, 34, 48); // side windows
      else set(body[0] * 0.92, body[1] * 0.92, body[2] * 0.92);
      return;
    }
    case 'B':
      if (v > 0.6) set(70, 48, 30);
      else set(120, 88, 56);
      return;
    case 'X':
    case 'x': {
      const on = u > 0.28 && u < 0.72 && v > 0.3 && v < 0.62;
      if (!on) set(40, 40, 46);
      else if (ch === 'x') set(90, 230, 140);
      else {
        const k = 0.6 + 0.4 * Math.sin(nowT * 0.006 + c);
        set(255 * k, 170 * k, 40 * k);
      }
      return;
    }
    case 'g':
      set(40, 110, 80);
      return;
    default: {
      // Concrete wall with seams
      let k = 1;
      if (v % 0.25 < 0.02) k = 0.55;
      if (u < 0.03 || u > 0.97) k *= 0.7;
      const n = 0.94 + ((hash(c * 3 + Math.floor(u * 8), r * 5 + Math.floor(v * 6)) % 17) / 17) * 0.12;
      const base = WALL_BASE[G.level.kind] || [58, 57, 70];
      set(base[0] * k * n, base[1] * k * n, base[2] * k * n);
    }
  }
}

function renderLocker(ctx, t) {
  const W = G.W;
  const H = G.H;
  ctx.fillStyle = '#040406';
  ctx.fillRect(0, 0, W, H);
  for (let x = 0; x < W; x += 44) {
    ctx.fillStyle = '#121219';
    ctx.fillRect(x + 4, 0, 36, H);
  }
  ctx.fillStyle = 'rgba(255,220,160,' + (0.04 + 0.02 * Math.sin(t * 0.002)) + ')';
  ctx.fillRect(W / 2 - 2, 0, 4, H * 0.7);
}

// Draws the monkey as a billboard, cut off by any wall in front of it.
function drawFirstMonkey(ctx, t, dirX, dirY) {
  const p = G.player;
  const m = G.monkey;
  const W = G.W;
  const H = G.H;
  const rx = (m.x - p.x) / TILE;
  const ry = (m.y - p.y) / TILE;
  const depth = rx * dirX + ry * dirY;
  if (depth < 0.25) return;
  const lat = -rx * dirY + ry * dirX;
  const camX = lat / (PLANE * depth);
  if (Math.abs(camX) > 1.6) return;

  const sx = ((1 + camX) * W) / 2;
  const ppt = H / depth; // pixels per tile at this depth
  const projH = 2.6 * ppt; // the monkey is 2.6 tiles tall
  const k = projH / 252; // pixels per art unit
  const feetY = H / 2 + 0.5 * ppt;
  const cy = feetY - projH / 2;

  const dark = clamp(1 - lightAt(m.x, m.y) * 1.5, 0, 0.92);
  const sprite = renderMonkeySprite(m.face, m.state === 'chase', m.clapT, t, dark);

  const halfW = ART_HALF * k;
  const dx = sx - SPR_C * k;
  const dy = cy - SPR_C * k;
  const dh = SPR * k;
  const left = Math.max(0, Math.floor(sx - halfW));
  const right = Math.min(W, Math.ceil(sx + halfW));
  for (let x = left; x < right; x += 3) {
    const bx = Math.min(bw - 1, Math.floor(x / SCALE));
    if (zBuf[bx] < depth - 0.1) continue; // a wall is in front of it
    const srcX = (x - dx) / k;
    const srcW = 3 / k;
    if (srcX < 0 || srcX + srcW > SPR) continue;
    ctx.drawImage(sprite, srcX, 0, srcW, SPR, x, dy, 3, dh);
  }

  const bxC = Math.min(bw - 1, Math.max(0, Math.floor(sx / SCALE)));
  if (zBuf[bxC] >= depth - 0.1) {
    const glow = clamp(1 - depth / 14, 0, 1) * (m.state === 'chase' ? 1 : 0.45);
    drawMonkeyEyes(ctx, sx, cy, k, glow);
  }
}

// Keycards and batteries as glowing billboards so they can be found in first person
function drawFirstItems(ctx, t, dirX, dirY) {
  const p = G.player;
  const W = G.W;
  const H = G.H;
  const pulse = 0.5 + 0.5 * Math.sin(t * 0.005);
  const list = [];
  for (const b of G.batteryItems) if (!b.taken) list.push([b, 'battery']);
  for (const [it, kind] of list) {
    const rx = (it.x - p.x) / TILE;
    const ry = (it.y - p.y) / TILE;
    const depth = rx * dirX + ry * dirY;
    if (depth < 0.2 || depth > 12) continue;
    const camX = (-rx * dirY + ry * dirX) / (PLANE * depth);
    if (Math.abs(camX) > 1) continue;
    const bx = Math.min(bw - 1, Math.max(0, Math.floor(((1 + camX) * W) / 2 / SCALE)));
    if (zBuf[bx] < depth) continue;
    const ppt = H / depth;
    const sx = ((1 + camX) * W) / 2;
    const sy = H / 2 + (0.5 - 0.25) * ppt;
    const size = Math.min(40, 0.32 * ppt);
    const glowR = size * 1.6;
    const gr = ctx.createRadialGradient(sx, sy, 0, sx, sy, glowR);
    const col = kind === 'battery' ? '90,255,140' : '255,210,90';
    gr.addColorStop(0, 'rgba(' + col + ',' + (0.35 + pulse * 0.25) + ')');
    gr.addColorStop(1, 'rgba(' + col + ',0)');
    ctx.fillStyle = gr;
    ctx.beginPath();
    ctx.arc(sx, sy, glowR, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#3fbf5a';
    ctx.fillRect(sx - size * 0.25, sy - size * 0.4, size * 0.5, size * 0.8);
  }
}

export function renderFirst(ctx, t) {
  const p = G.player;
  const W = G.W;
  const H = G.H;
  if (p.hidden) {
    renderLocker(ctx, t);
    return;
  }
  const dirX = Math.cos(p.aim);
  const dirY = Math.sin(p.aim);
  const plX = -dirY * PLANE;
  const plY = dirX * PLANE;
  const posX = p.x / TILE;
  const posY = p.y / TILE;
  const horizon = bh / 2;
  const img = bctx.createImageData(bw, bh);
  const d = img.data;
  const fs = FLOOR_STYLE[G.level.floor] || FLOOR_STYLE.marble;
  const tint = G.level.theme ? G.level.theme.tint : [1, 1, 1];
  nowT = t;

  // Floor and ceiling
  for (let y = 0; y < bh; y++) {
    const dyP = y + 0.5 - horizon;
    if (dyP === 0) continue;
    const rowDist = (0.5 * bh) / Math.abs(dyP);
    const floorRow = dyP > 0;
    const fog = clamp(1 - rowDist / 11, 0, 1);
    let L = 0;
    for (let x = 0; x < bw; x++) {
      const cam = (2 * (x + 0.5)) / bw - 1;
      const wx = posX + rowDist * (dirX + plX * cam);
      const wy = posY + rowDist * (dirY + plY * cam);
      const cx = Math.floor(wx);
      const cy = Math.floor(wy);
      const fx = wx - cx;
      const fy = wy - cy;
      if (floorRow) {
        const base = (cx + cy) & 1 ? fs.rgbB : fs.rgb;
        const k = fx < 0.03 || fy < 0.03 ? 0.5 : 1;
        set(base[0] * k, base[1] * k, base[2] * k);
      } else if (fx < 0.04 || fy < 0.04) {
        set(22, 21, 28);
      } else {
        set(32, 31, 39);
      }
      if ((x & 3) === 0) L = lightAt(wx * TILE, wy * TILE);
      const f = L * fog;
      const idx = (y * bw + x) * 4;
      d[idx] = C[0] * f * tint[0];
      d[idx + 1] = C[1] * f * tint[1];
      d[idx + 2] = C[2] * f * tint[2];
      d[idx + 3] = 255;
    }
  }

  // Walls, one ray per column
  for (let x = 0; x < bw; x++) {
    const cam = (2 * (x + 0.5)) / bw - 1;
    const rdx = dirX + plX * cam;
    const rdy = dirY + plY * cam;
    let mapX = Math.floor(posX);
    let mapY = Math.floor(posY);
    const ddx = Math.abs(1 / (rdx || 1e-9));
    const ddy = Math.abs(1 / (rdy || 1e-9));
    let stepX;
    let stepY;
    let sdx;
    let sdy;
    if (rdx < 0) {
      stepX = -1;
      sdx = (posX - mapX) * ddx;
    } else {
      stepX = 1;
      sdx = (mapX + 1 - posX) * ddx;
    }
    if (rdy < 0) {
      stepY = -1;
      sdy = (posY - mapY) * ddy;
    } else {
      stepY = 1;
      sdy = (mapY + 1 - posY) * ddy;
    }
    let side = 0;
    let ch = '#';
    let hit = false;
    for (let guard = 0; guard < 80 && !hit; guard++) {
      if (sdx < sdy) {
        sdx += ddx;
        mapX += stepX;
        side = 0;
      } else {
        sdy += ddy;
        mapY += stepY;
        side = 1;
      }
      const c = tileAt(mapX, mapY);
      if (isSolidChar(c)) {
        hit = true;
        ch = c;
      }
    }
    const perp = side === 0 ? (mapX - posX + (1 - stepX) / 2) / rdx : (mapY - posY + (1 - stepY) / 2) / rdy;
    zBuf[x] = perp;

    const lh = bh / perp;
    const top = horizon - lh / 2;
    const y0 = Math.max(0, Math.floor(top));
    const y1 = Math.min(bh - 1, Math.floor(top + lh));
    const hitX = (posX + perp * rdx) * TILE;
    const hitY = (posY + perp * rdy) * TILE;
    const shade = (side ? 0.72 : 1) * clamp(1 - perp / 11, 0.06, 1);
    const L = lightAt(hitX, hitY) * shade;

    let u = side === 0 ? posY + perp * rdy : posX + perp * rdx;
    u -= Math.floor(u);

    // Store signs: the name texture spans the whole sign, not one tile
    let sign = null;
    let uu = u;
    if (isDigit(ch) && side === 1) {
      const sp = spanOf(mapX, mapY);
      uu = (mapX - sp.start + u) / sp.len;
      if (rdy > 0) uu = 1 - uu; // mirror so the text reads from the concourse
      sign = signData(ch);
    }

    for (let y = y0; y <= y1; y++) {
      const v = (y + 0.5 - top) / lh;
      if (sign && v >= 0.1 && v <= 0.5) {
        const vb = (v - 0.1) / 0.4;
        const px = Math.min(255, Math.floor(uu * 256));
        const py = Math.min(63, Math.floor(vb * 64));
        const si = (py * 256 + px) * 4;
        set(sign[si], sign[si + 1], sign[si + 2]);
      } else if (sign) {
        set(60, 25, 25);
      } else {
        wallColor(ch, u, v, mapX, mapY);
      }
      const idx = (y * bw + x) * 4;
      d[idx] = C[0] * L * tint[0];
      d[idx + 1] = C[1] * L * tint[1];
      d[idx + 2] = C[2] * L * tint[2];
      d[idx + 3] = 255;
    }
  }

  bctx.putImageData(img, 0, 0);
  ctx.imageSmoothingEnabled = false;
  ctx.drawImage(buf, 0, 0, W, H);
  ctx.imageSmoothingEnabled = true;
  drawFirstItems(ctx, t, dirX, dirY);
  drawFirstMonkey(ctx, t, dirX, dirY);
}

// ------------------------------------------------------------------
// SHARED OVERLAYS
// ------------------------------------------------------------------
export function renderVignette(ctx, t) {
  const W = G.W;
  const H = G.H;
  const m = G.monkey;
  const p = G.player;
  const d = Math.hypot(p.x - m.x, p.y - m.y);
  const threat = m.state === 'chase' ? 1 : clamp(1 - (d - 150) / 450, 0, 1) * 0.5;
  const beat = 0.5 + 0.5 * Math.sin(t * 0.004 * (1 + threat * 2));
  const cx = W / 2;
  const cy = H / 2;
  const dark = ctx.createRadialGradient(cx, cy, Math.min(W, H) * 0.3, cx, cy, Math.max(W, H) * 0.75);
  dark.addColorStop(0, 'rgba(0,0,0,0)');
  dark.addColorStop(1, 'rgba(0,0,0,0.9)');
  ctx.fillStyle = dark;
  ctx.fillRect(0, 0, W, H);
  if (threat > 0.01) {
    const red = ctx.createRadialGradient(cx, cy, Math.min(W, H) * 0.2, cx, cy, Math.max(W, H) * 0.7);
    red.addColorStop(0, 'rgba(120,0,0,0)');
    red.addColorStop(1, 'rgba(140,0,0,' + threat * 0.4 * (0.6 + 0.4 * beat) + ')');
    ctx.fillStyle = red;
    ctx.fillRect(0, 0, W, H);
  }
}

function currentHint() {
  const p = G.player;
  if (p.hidden) return '[E] Come out of the locker';
  if (G.hackFocus) return 'HACKING... keep holding E';
  if (nearestTerminal()) return '[HOLD E] Hack security terminal (' + G.hacked + '/' + G.level.needed + ')';
  const pc = Math.floor(p.x / TILE);
  const pr = Math.floor(p.y / TILE);
  for (let dr = -1; dr <= 1; dr++) {
    for (let dc = -1; dc <= 1; dc++) {
      if (tileAt(pc + dc, pr + dr) === 'L') return '[E] Hide in locker';
    }
  }
  if (!G.gateOpen && Math.hypot(centerPx(G.gate.c) - p.x, centerPx(G.gate.r) - p.y) < 110) {
    return 'EXIT LOCKED. Hack ' + (G.level.needed - G.hacked) + ' more terminal(s).';
  }
  return '';
}

export function renderHUD(ctx, t) {
  const W = G.W;
  const H = G.H;
  const p = G.player;
  const L = G.level;
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.textBaseline = 'middle';
  ctx.textAlign = 'left';

  // Top-left: level and view
  ctx.font = 'bold 13px "Courier New", monospace';
  ctx.fillStyle = 'rgba(0,0,0,0.6)';
  ctx.fillRect(14, 14, 380, 28);
  ctx.fillStyle = '#c8201c';
  ctx.fillText(L.name, 24, 28);
  ctx.fillStyle = '#9d9789';
  ctx.fillText((G.pov === 'first' ? 'FIRST PERSON' : 'TOP-DOWN') + ' [V]', 24 + ctx.measureText(L.name + '   ').width, 28);

  // Top-right: clock
  ctx.font = 'bold 14px "Courier New", monospace';
  ctx.fillStyle = 'rgba(0,0,0,0.6)';
  ctx.fillRect(W - 130, 14, 116, 28);
  ctx.fillStyle = '#c9c2b0';
  ctx.textAlign = 'center';
  ctx.fillText('TIME ' + fmtTime(G.elapsed), W - 72, 28);
  ctx.textAlign = 'left';

  // Bottom-left panel
  const panelY = H - 136;
  ctx.fillStyle = 'rgba(0,0,0,0.6)';
  ctx.fillRect(14, panelY, 240, 122);
  ctx.font = 'bold 13px "Courier New", monospace';
  ctx.fillStyle = '#e8c35a';
  ctx.fillText('TERMINALS ' + G.hacked + '/' + L.needed, 26, panelY + 18);
  ctx.fillStyle = G.flashOn ? '#d8d2c4' : '#776f62';
  ctx.fillText('FLASHLIGHT ' + (G.flashOn ? 'ON' : 'OFF') + ' [F]', 26, panelY + 40);
  ctx.font = '11px "Courier New", monospace';
  ctx.fillStyle = '#8f8a80';
  ctx.fillText('BATTERY', 26, panelY + 62);
  ctx.fillStyle = '#2a2a30';
  ctx.fillRect(26, panelY + 74, 216, 8);
  ctx.fillStyle = G.battery < 20 ? '#c8201c' : '#e2d88a';
  ctx.fillRect(26, panelY + 74, 216 * (G.battery / 100), 8);
  ctx.fillStyle = '#8f8a80';
  ctx.fillText('STAMINA  (SHIFT to run)', 26, panelY + 92);
  ctx.fillStyle = '#2a2a30';
  ctx.fillRect(26, panelY + 104, 216, 8);
  ctx.fillStyle = '#7fb0d8';
  ctx.fillRect(26, panelY + 104, 216 * (p.stamina / 100), 8);

  // Crosshair in first person
  if (G.pov === 'first' && !p.hidden) {
    ctx.strokeStyle = 'rgba(230,220,200,0.5)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(W / 2 - 6, H / 2);
    ctx.lineTo(W / 2 + 6, H / 2);
    ctx.moveTo(W / 2, H / 2 - 6);
    ctx.lineTo(W / 2, H / 2 + 6);
    ctx.stroke();
  }

  // Interaction hint
  ctx.font = 'bold 15px "Courier New", monospace';
  const hint = currentHint();
  if (hint) {
    const tw = ctx.measureText(hint).width;
    ctx.fillStyle = 'rgba(0,0,0,0.6)';
    ctx.fillRect(W / 2 - tw / 2 - 12, H - 62, tw + 24, 28);
    ctx.fillStyle = '#f0e6cc';
    ctx.textAlign = 'center';
    ctx.fillText(hint, W / 2, H - 48);
    ctx.textAlign = 'left';
  }

  // Hacking progress bar
  if (G.hackFocus) {
    const frac = clamp(G.hackFocus.progress / HACK_TIME, 0, 1);
    ctx.fillStyle = 'rgba(0,0,0,0.6)';
    ctx.fillRect(W / 2 - 122, H - 96, 244, 14);
    ctx.fillStyle = '#7dffb0';
    ctx.fillRect(W / 2 - 120, H - 94, 240 * frac, 10);
  }

  // Messages
  if (G.msgT > 0 && G.msg) {
    ctx.font = 'bold 18px "Courier New", monospace';
    ctx.textAlign = 'center';
    const tw = ctx.measureText(G.msg).width;
    ctx.fillStyle = 'rgba(0,0,0,0.65)';
    ctx.fillRect(W / 2 - tw / 2 - 14, 64, tw + 28, 34);
    ctx.fillStyle = '#f2e7d0';
    ctx.fillText(G.msg, W / 2, 81);
    ctx.textAlign = 'left';
  }
}

// Jumpscares: a lunge close-up, or a face in the locker door crack
export function renderScare(ctx, t) {
  const s = G.scare;
  if (!s) return;
  const W = G.W;
  const H = G.H;
  const p = clamp(s.t / s.dur, 0, 1);
  if (s.type === 'lunge') {
    ctx.fillStyle = 'rgba(0,0,0,' + 0.5 * clamp(p * 4, 0, 1) + ')';
    ctx.fillRect(0, 0, W, H);
    const k = 1.1 + 2.4 * easeOut(clamp(p * 1.7, 0, 1));
    const jx = (Math.random() - 0.5) * 20 * (1 - p);
    const jy = (Math.random() - 0.5) * 20 * (1 - p);
    const cx = W / 2 + jx;
    const cy = H * 0.58 + jy;
    const sp = renderMonkeySprite(1, true, 0, t, 0);
    ctx.drawImage(sp, cx - 240 * k, cy - 240 * k, 480 * k, 480 * k);
    drawMonkeyEyes(ctx, cx, cy, k, 1);
    ctx.fillStyle = 'rgba(200,0,0,' + 0.5 * (1 - p) + ')';
    ctx.fillRect(0, 0, W, H);
  } else {
    ctx.fillStyle = '#000';
    ctx.fillRect(0, 0, W, H);
    const sw = W * 0.2;
    const sh = H * 0.72;
    const x0 = (W - sw) / 2;
    const y0 = (H - sh) / 2;
    ctx.save();
    ctx.beginPath();
    ctx.rect(x0, y0, sw, sh);
    ctx.clip();
    const lit = 0.6 + 0.4 * Math.sin(t * 0.03);
    ctx.fillStyle = 'rgba(255,235,190,' + 0.12 * lit + ')';
    ctx.fillRect(x0, y0, sw, sh);
    const sp = renderMonkeySprite(1, true, 0, t, 0.2);
    const cx = W / 2;
    const cy = H / 2 - 10;
    ctx.drawImage(sp, cx - 240, cy - 240, 480, 480);
    drawMonkeyEyes(ctx, cx, cy, 1, 1);
    ctx.restore();
    ctx.strokeStyle = '#2a1a12';
    ctx.lineWidth = 6;
    ctx.strokeRect(x0, y0, sw, sh);
  }
}

// The catch: a glitching close-up, cymbals crashing, then blackout.
export function renderAttack(ctx, t) {
  const a = G.attack;
  const W = G.W;
  const H = G.H;
  const T = a.t;
  if (T < 0.35) {
    ctx.fillStyle = 'rgba(140,0,0,' + ((0.35 - T) / 0.35) * 0.8 + ')';
    ctx.fillRect(0, 0, W, H);
  }
  const zoom = easeOut(clamp((T - 0.25) / 1.5, 0, 1));
  const k = 1.1 + 3.4 * zoom;
  const clapT = Math.max(0, 0.3 - (T % 0.35));
  const shaking = T > 0.5 && T < 2.4;
  const jx = shaking ? (Math.random() - 0.5) * 24 : 0;
  const jy = shaking ? (Math.random() - 0.5) * 24 : 0;
  const cx = W / 2 + jx;
  const cy = H * 0.5 + 60 * zoom + jy;
  if (T > 0.25 && T < 2.5) {
    const sp = renderMonkeySprite(1, true, clapT, t, 0);
    ctx.drawImage(sp, cx - 240 * k, cy - 240 * k, 480 * k, 480 * k);
    drawMonkeyEyes(ctx, cx, cy, k, 1);
  }
  if (T > 0.9 && T < 2.4) {
    for (let i = 0; i < 4; i++) {
      if (Math.random() < 0.35) {
        ctx.fillStyle = Math.random() < 0.5 ? 'rgba(255,0,0,0.25)' : 'rgba(0,0,0,0.6)';
        ctx.fillRect(0, Math.random() * H, W, 4 + Math.random() * 18);
      }
    }
  }
  if (T > 0.9 && T < 2.5) {
    ctx.font = 'bold 64px "Courier New", monospace';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#ff2a1a';
    ctx.fillText('IT GOT YOU', W / 2 + jx, H * 0.18);
    ctx.textAlign = 'left';
  }
  const fade = clamp((T - 2.35) / 0.7, 0, 1);
  if (fade > 0) {
    ctx.fillStyle = 'rgba(0,0,0,' + fade + ')';
    ctx.fillRect(0, 0, W, H);
  }
}
