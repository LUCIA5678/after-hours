// Shared game state and world helpers.
import { isSolidChar } from './levels.js';

export const TILE = 32;
export const PLAYER_HW = 9;
export const MONKEY_HW = 15;
export const WALK = 120;
export const RUN = 205;
export const CHASE = 165;
export const SEARCH = 110;
export const PATROL = 75;
export const FOV = Math.PI / 3;
export const DIRS = [[1, 0], [-1, 0], [0, 1], [0, -1]];

export const input = { up: false, down: false, left: false, right: false, sprint: false, use: false };
export const HACK_TIME = 2.6; // seconds of holding E beside a terminal
export const mouse = { x: 0, y: 0, moved: false, dx: 0 };
// One-shot key presses, consumed by the update loop
export const flags = { e: false, f: false, v: false };

export const G = {
  W: 0,
  H: 0,
  pov: 'top', // 'first' | 'top'
  phase: 'menu', // menu | intro | play | attack | clear | over
  levelIndex: 0,
  level: null,
  grid: [],
  lamps: [],
  terminals: [],
  hacked: 0,
  hackFocus: null, // the terminal being hacked right now
  hackTick: 0,
  batteryItems: [],
  signBoxes: {},
  gate: { c: 0, r: 0 },
  gateOpen: false,
  player: null,
  monkey: null,
  flashOn: true,
  battery: 100,
  elapsed: 0,
  lit: true,
  shake: 0,
  flash: 0,
  msg: '',
  msgT: 0,
  scare: null, // { type: 'lunge' | 'peek', t, dur }
  lastScareT: -99,
  attack: null, // { t, dur, face }
  reason: '',
  camX: 0,
  camY: 0,
  ambientT: 6,
  musicT: 12,
  crashT: 22,
};

export function clamp(v, a, b) {
  return Math.max(a, Math.min(b, v));
}

export function rand(a, b) {
  return a + Math.random() * (b - a);
}

export function fmtTime(s) {
  const m = Math.floor(s / 60);
  const sec = Math.floor(s % 60);
  return String(m).padStart(2, '0') + ':' + String(sec).padStart(2, '0');
}

// The unhacked terminal close enough to use, or null
export function nearestTerminal() {
  const p = G.player;
  let best = null;
  let bestD = 56;
  for (const t of G.terminals) {
    if (t.hacked) continue;
    const d = Math.hypot(t.x - p.x, t.y - p.y);
    if (d < bestD) {
      bestD = d;
      best = t;
    }
  }
  return best;
}

export function showMsg(text, t) {
  G.msg = text;
  G.msgT = t || 2;
}

export const centerPx = (c) => (c + 0.5) * TILE;

// Stereo position (-1 left, +1 right) of a world point, relative to where the player is looking
export function panFor(x, y) {
  const p = G.player;
  const dx = x - p.x;
  const dy = y - p.y;
  const lat = -dx * Math.sin(p.aim) + dy * Math.cos(p.aim);
  return clamp(lat / 220, -1, 1);
}

export function tileAt(c, r) {
  const g = G.grid;
  if (r < 0 || r >= g.length || c < 0 || c >= g[0].length) return '#';
  return g[r][c];
}

export function solidAt(c, r) {
  return isSolidChar(tileAt(c, r));
}

export function solidPx(x, y) {
  return solidAt(Math.floor(x / TILE), Math.floor(y / TILE));
}

export function boxBlocked(x, y, hw) {
  const c0 = Math.floor((x - hw) / TILE);
  const c1 = Math.floor((x + hw - 0.001) / TILE);
  const r0 = Math.floor((y - hw) / TILE);
  const r1 = Math.floor((y + hw - 0.001) / TILE);
  for (let r = r0; r <= r1; r++) {
    for (let c = c0; c <= c1; c++) {
      if (solidAt(c, r)) return true;
    }
  }
  return false;
}

export function moveBody(e, dx, dy) {
  if (dx && !boxBlocked(e.x + dx, e.y, e.hw)) e.x += dx;
  if (dy && !boxBlocked(e.x, e.y + dy, e.hw)) e.y += dy;
}

export function moveToward(m, tx, ty, step) {
  const dx = tx - m.x;
  const dy = ty - m.y;
  const d = Math.hypot(dx, dy);
  if (d < 0.001) return;
  const s = Math.min(step, d);
  moveBody(m, (dx / d) * s, (dy / d) * s);
}

export function lineClear(x0, y0, x1, y1) {
  const dx = x1 - x0;
  const dy = y1 - y0;
  const steps = Math.ceil(Math.hypot(dx, dy) / 12);
  for (let i = 1; i < steps; i++) {
    const t = i / steps;
    if (solidPx(x0 + dx * t, y0 + dy * t)) return false;
  }
  return true;
}

// BFS on the tile grid. Returns [{c, r}, ...] (excluding start) or null.
export function findPath(fromX, fromY, toX, toY) {
  const COLS = G.grid[0].length;
  const ROWS = G.grid.length;
  const sc = clamp(Math.floor(fromX / TILE), 0, COLS - 1);
  const sr = clamp(Math.floor(fromY / TILE), 0, ROWS - 1);
  const tc = clamp(Math.floor(toX / TILE), 0, COLS - 1);
  const tr = clamp(Math.floor(toY / TILE), 0, ROWS - 1);
  if (sc === tc && sr === tr) return [];
  const startI = sr * COLS + sc;
  const goalI = tr * COLS + tc;
  const prev = new Int32Array(COLS * ROWS).fill(-1);
  prev[startI] = startI;
  const queue = [startI];
  let found = false;
  for (let qi = 0; qi < queue.length; qi++) {
    const cur = queue[qi];
    if (cur === goalI) {
      found = true;
      break;
    }
    const c = cur % COLS;
    const r = (cur - c) / COLS;
    for (const [dc, dr] of DIRS) {
      const nc = c + dc;
      const nr = r + dr;
      if (nc < 0 || nr < 0 || nc >= COLS || nr >= ROWS) continue;
      const ni = nr * COLS + nc;
      if (prev[ni] !== -1) continue;
      if (solidAt(nc, nr) && ni !== goalI) continue;
      prev[ni] = cur;
      queue.push(ni);
    }
  }
  if (!found) return null;
  const path = [];
  let i = goalI;
  while (i !== startI) {
    const c = i % COLS;
    const r = (i - c) / COLS;
    path.push({ c, r });
    i = prev[i];
  }
  path.reverse();
  return path;
}

export function randomFloorPoint(fromX, fromY) {
  const COLS = G.grid[0].length;
  const ROWS = G.grid.length;
  for (let i = 0; i < 200; i++) {
    const c = Math.floor(rand(1, COLS - 1));
    const r = Math.floor(rand(1, ROWS - 1));
    if (solidAt(c, r)) continue;
    const x = centerPx(c);
    const y = centerPx(r);
    if (Math.hypot(x - fromX, y - fromY) > 160) return { x, y };
  }
  return { x: G.monkey.x, y: G.monkey.y };
}

// Light contributions. Both views use these so the look matches.
export function lampAt(x, y) {
  let s = 0;
  for (const l of G.lamps) {
    if (l.k < 0.02) continue;
    const d = Math.hypot(centerPx(l.c) - x, centerPx(l.r) - y);
    if (d > TILE * 6) continue;
    const t = 1 - d / (TILE * 6);
    s += l.k * t * t;
  }
  return s;
}

export const BEAM_RANGE = TILE * 13;
export const BEAM_HALF = 0.42;

export function flashAt(x, y) {
  const p = G.player;
  if (!G.lit || !G.flashOn || p.hidden || G.battery <= 0) return 0;
  const dx = x - p.x;
  const dy = y - p.y;
  const d = Math.hypot(dx, dy);
  if (d > BEAM_RANGE) return 0;
  const ang = Math.atan2(dy, dx);
  const diff = Math.atan2(Math.sin(ang - p.aim), Math.cos(ang - p.aim));
  if (Math.abs(diff) > BEAM_HALF) return 0;
  const t = 1 - d / BEAM_RANGE;
  return t * (1 - (Math.abs(diff) / BEAM_HALF) * 0.4);
}

export function lightAt(x, y) {
  const p = G.player;
  const d = Math.hypot(x - p.x, y - p.y);
  const personal = Math.max(0, 1 - d / (TILE * 2.6)) * 0.14;
  return 0.03 + lampAt(x, y) * 0.85 + flashAt(x, y) * 1.0 + personal;
}
