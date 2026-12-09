// Entry point: game flow, input, level loading, and the frame loop.
import {
  G, input, mouse, flags, TILE, PLAYER_HW, MONKEY_HW, WALK, RUN, HACK_TIME,
  rand, clamp, showMsg, centerPx, tileAt, solidAt, moveBody, fmtTime, nearestTerminal, panFor,
} from './state.js';
import { LEVEL_DEFS, getLevel } from './levels.js';
import { updateMonkey, updateDread, startScare, die } from './ai.js';
import { haptic } from './haptics.js';
import * as audio from './audio.js';
import {
  resizeRender, renderTop, renderFirst, renderVignette, renderHUD, renderScare, renderAttack,
} from './render.js';

const TURN_SPEED = 2.6; // radians per second in first person
const KEYMAP = {
  w: 'up', arrowup: 'up', s: 'down', arrowdown: 'down',
  a: 'left', arrowleft: 'left', d: 'right', arrowright: 'right',
};
const CONTROLS = 'WASD / arrows: move (first person: A/D turn)   SHIFT: run\nF: flashlight   E: hide / leave locker   HOLD E: hack terminal   V: switch view';

// ------------------------------------------------------------------
// DOM
// ------------------------------------------------------------------
const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const overlayEl = document.getElementById('overlay');
const titleEl = document.getElementById('overlay-title');
const textEl = document.getElementById('overlay-text');
const btnEl = document.getElementById('overlay-btn');
const povEl = document.getElementById('pov-choice');
const povFirstBtn = document.getElementById('pov-first');
const povTopBtn = document.getElementById('pov-top');

let btnAction = null;

function overlayVisible() {
  return !overlayEl.classList.contains('hidden');
}

function showOverlay(title, text, label, action, menu) {
  titleEl.textContent = title;
  textEl.textContent = text;
  btnEl.textContent = label;
  btnAction = action;
  povEl.classList.toggle('hidden', !menu);
  overlayEl.classList.remove('hidden');
}

function hideOverlay() {
  overlayEl.classList.add('hidden');
  btnAction = null;
}

function setPov(pov) {
  G.pov = pov;
  povFirstBtn.classList.toggle('selected', pov === 'first');
  povTopBtn.classList.toggle('selected', pov === 'top');
  povFirstBtn.setAttribute('aria-pressed', String(pov === 'first'));
  povTopBtn.setAttribute('aria-pressed', String(pov === 'top'));
}

// ------------------------------------------------------------------
// LEVEL FLOW
// ------------------------------------------------------------------
function loadLevel(index) {
  const L = getLevel(index);
  G.levelIndex = index;
  G.level = L;
  G.grid = L.grid.map((row) => row.split(''));
  G.lamps = L.lights.map((l) => ({ c: l.c, r: l.r, on: true, k: 1, timer: rand(1, 6) }));
  G.terminals = L.terminals.map((t) => ({
    c: t.c, r: t.r, x: centerPx(t.c), y: centerPx(t.r), hacked: false, progress: 0,
  }));
  G.hacked = 0;
  G.hackFocus = null;
  G.hackTick = 0;
  G.dread = 0;
  G.whisperT = 4;
  audio.setTheme(L.theme);
  G.batteryItems = L.batteries.map((b) => ({ x: centerPx(b.c), y: centerPx(b.r), taken: false }));
  G.gate = { c: L.gate.c, r: L.gate.r };
  G.gateOpen = false;
  G.battery = 100;
  G.flashOn = true;
  G.lit = true;
  G.scare = null;
  G.attack = null;
  G.shake = 0;
  G.flash = 0;
  G.msg = '';
  G.msgT = 0;
  G.lastScareT = -99;
  G.ambientT = 6;
  G.musicT = 12;
  G.crashT = 22;

  const px = centerPx(L.player.c);
  const py = centerPx(L.player.r);
  G.player = {
    x: px, y: py, hw: PLAYER_HW,
    hidden: false, hideC: 0, hideR: 0,
    stamina: 100, sprinting: false,
    dirX: 1, dirY: 0, aim: 0, stepT: 0,
  };
  const mx = centerPx(L.monkey.c);
  const my = centerPx(L.monkey.r);
  G.monkey = {
    x: mx, y: my, hw: MONKEY_HW, face: 1,
    state: 'patrol', path: [], repathT: 0,
    lostT: 0, searchT: 0, pauseT: 1,
    clapT: 0, clapCD: 3, heartT: 0,
    stuckT: 0, lastX: mx, lastY: my, prevX: mx,
    lastSeenX: px, lastSeenY: py,
  };
}

function beginLevel() {
  G.phase = 'play';
  hideOverlay();
  showMsg(G.level.name + '  -  ' + G.level.time, 3);
}

function showIntro(index) {
  const L = getLevel(index);
  G.phase = 'intro';
  const extra = index === 0 ? '\n\n' + CONTROLS : '';
  showOverlay(L.name, L.time + '\n\n' + L.intro + extra, 'Begin', beginLevel, false);
}

function startGame() {
  audio.init();
  G.elapsed = 0;
  G.levelIndex = 0;
  loadLevel(0);
  showIntro(0);
}

function retryLevel() {
  loadLevel(G.levelIndex);
  beginLevel();
}

function levelWon() {
  if (G.phase !== 'play') return;
  audio.musicBox();
  G.hackFocus = null;
  const i = G.levelIndex;
  const L = G.level;
  if (i + 1 < LEVEL_DEFS.length) {
    const next = getLevel(i + 1);
    G.phase = 'clear';
    showOverlay(
      'LEVEL CLEAR',
      L.name + ' cleared at ' + fmtTime(G.elapsed) + '.\n\nNEXT: ' + next.name + ' (' + next.time + ')\n' + next.intro,
      'Continue',
      () => {
        loadLevel(i + 1);
        beginLevel();
      },
      false
    );
  } else {
    G.phase = 'over';
    showOverlay(
      'YOU MADE IT OUT',
      'You slipped through the exit gate at ' + fmtTime(G.elapsed) + '.\n\nThe gate drags shut behind you. Inside, the lights go out one by one, in order, toward you.\nIn the car park, a radio you do not remember leaving on starts playing a cymbal crash.\nYou are not sure which of you clapped.\n\nPress Enter or click to play again.',
      'Play again',
      startGame,
      false
    );
  }
}

function gameOver() {
  G.phase = 'over';
  showOverlay('IT FOUND YOU', G.reason + '\n\nPress Enter or click to try again.', 'Try again', retryLevel, false);
}

// ------------------------------------------------------------------
// PLAYER
// ------------------------------------------------------------------
function flashActive() {
  return G.flashOn && !G.player.hidden && G.battery > 0;
}

function hide(c, r) {
  const p = G.player;
  p.hidden = true;
  p.hideC = c;
  p.hideR = r;
  p.x = centerPx(c);
  p.y = centerPx(r);
  p.sprinting = false;
  showMsg('Hidden. Hold still... [E] to come out.', 3);
  audio.clang(0.25, false);
  haptic.hide();
  const m = G.monkey;
  if (m.state === 'patrol' && Math.random() < 0.55) {
    m.state = 'search';
    m.lastSeenX = p.x;
    m.lastSeenY = p.y;
    m.searchT = 6;
    m.path = [];
  }
}

function interact() {
  const p = G.player;
  if (p.hidden) {
    for (const [dc, dr] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const c = p.hideC + dc;
      const r = p.hideR + dr;
      if (!solidAt(c, r)) {
        p.x = centerPx(c);
        p.y = centerPx(r);
        p.hidden = false;
        showMsg('You step out. Quietly.', 1.5);
        return;
      }
    }
    return;
  }
  const pc = Math.floor(p.x / TILE);
  const pr = Math.floor(p.y / TILE);
  for (let dr = -1; dr <= 1; dr++) {
    for (let dc = -1; dc <= 1; dc++) {
      if (tileAt(pc + dc, pr + dr) === 'L') {
        hide(pc + dc, pr + dr);
        return;
      }
    }
  }
  showMsg('Nothing to hide in here.', 1.5);
}

// Hacking: hold E beside a terminal. You stand still while the progress fills.
function completeHack(t) {
  t.hacked = true;
  t.progress = 0;
  G.hackFocus = null;
  G.grid[t.r][t.c] = 'x';
  G.hacked++;
  audio.terminalDone();
  haptic.hackDone();
  if (G.hacked >= G.level.needed) {
    G.grid[G.gate.r][G.gate.c] = 'g';
    G.gateOpen = true;
    audio.gateOpen();
    haptic.gate();
    showMsg('Terminal ' + G.hacked + ' hacked. The exit gate is open. GET OUT!', 4);
  } else {
    showMsg('Terminal ' + G.hacked + '/' + G.level.needed + ' hacked.', 2.5);
  }
  // Each terminal yields a recovered document; the game pauses while it is read
  const doc = G.level.logs && G.level.logs[G.hacked - 1];
  if (doc && G.phase === 'play') showLog(doc, G.hacked, G.level.logs.length);
}

function showLog(doc, n, total) {
  G.phase = 'log';
  G.hackFocus = null;
  showOverlay(
    'RECOVERED FILE ' + n + ' OF ' + total,
    doc.title + '\n\n' + doc.text,
    'Continue',
    closeLog,
    false
  );
}

function closeLog() {
  if (G.phase !== 'log') return;
  G.phase = 'play';
  hideOverlay();
}

function updateHacking(dt) {
  const p = G.player;
  const t = p.hidden || !input.use ? null : nearestTerminal();
  if (!t) {
    if (G.hackFocus) G.hackFocus.progress = 0;
    G.hackFocus = null;
    return;
  }
  G.hackFocus = t;
  t.progress += dt;
  // The keyboard clatter carries: the monkey hears it and drifts toward the terminal
  G.hackTick -= dt;
  if (G.hackTick <= 0) {
    G.hackTick = 0.45;
    audio.keyClatter(panFor(t.x, t.y));
    haptic.tick();
    const m = G.monkey;
    // Typing carries. Only patrolling monkey within earshot is drawn over.
    if (m.state === 'patrol' && Math.hypot(m.x - t.x, m.y - t.y) < (G.level.hackNoise || 360)) {
      m.state = 'search';
      m.lastSeenX = t.x;
      m.lastSeenY = t.y;
      m.searchT = 5;
      m.path = [];
    }
  }
  if (t.progress >= HACK_TIME) completeHack(t);
}

function updatePlayer(dt) {
  const p = G.player;
  if (p.hidden || G.hackFocus) {
    p.sprinting = false;
    return;
  }
  const up = input.up;
  const down = input.down;
  const left = input.left;
  const right = input.right;
  let mx = 0;
  let my = 0;
  let moving = false;

  if (G.pov === 'first') {
    // Tank-style: left/right turn, forward/back moves along the view direction
    const turn = (right ? 1 : 0) - (left ? 1 : 0);
    if (turn) p.aim += turn * TURN_SPEED * dt;
    const fwd = (up ? 1 : 0) - (down ? 1 : 0);
    if (fwd) {
      mx = Math.cos(p.aim) * fwd;
      my = Math.sin(p.aim) * fwd;
      moving = true;
    }
  } else {
    let ix = (right ? 1 : 0) - (left ? 1 : 0);
    let iy = (down ? 1 : 0) - (up ? 1 : 0);
    if (ix || iy) {
      const len = Math.hypot(ix, iy);
      ix /= len;
      iy /= len;
      mx = ix;
      my = iy;
      p.dirX = ix;
      p.dirY = iy;
      moving = true;
    }
  }

  p.sprinting = input.sprint && moving && p.stamina > 0;
  if (p.sprinting) p.stamina = Math.max(0, p.stamina - 28 * dt);
  else p.stamina = Math.min(100, p.stamina + 16 * dt);

  const speed = p.sprinting ? RUN : WALK;
  moveBody(p, mx * speed * dt, my * speed * dt);

  if (moving) {
    p.stepT -= dt;
    if (p.stepT <= 0) {
      audio.footstep(p.sprinting);
      p.stepT = p.sprinting ? 0.28 : 0.46;
    }
  }

  // Top-down: the flashlight follows the mouse if it has moved, otherwise the direction of travel
  if (G.pov === 'top') {
    if (mouse.moved) {
      p.aim = Math.atan2(mouse.y + G.camY - p.y, mouse.x + G.camX - p.x);
    } else if (moving) {
      p.aim = Math.atan2(p.dirY, p.dirX);
    }
  }

  if (flashActive()) G.battery = Math.max(0, G.battery - 1.4 * dt);

  for (const b of G.batteryItems) {
    if (!b.taken && Math.hypot(b.x - p.x, b.y - p.y) < 26) {
      b.taken = true;
      G.battery = Math.min(100, G.battery + 45);
      audio.pickup();
      haptic.pickup();
      showMsg('Battery found. Flashlight recharged.', 2.5);
    }
  }

  if (G.gateOpen && tileAt(Math.floor(p.x / TILE), Math.floor(p.y / TILE)) === 'g') {
    levelWon();
  }
}

// ------------------------------------------------------------------
// AMBIENCE
// ------------------------------------------------------------------
function updateLights(dt) {
  for (const l of G.lamps) {
    l.timer -= dt;
    if (l.timer <= 0) {
      l.on = !l.on;
      l.timer = l.on ? (Math.random() < 0.25 ? 0.12 : rand(1.5, 7)) : rand(0.08, 0.7);
    }
    l.k += ((l.on ? 1 : 0) - l.k) * Math.min(1, dt * 18);
  }
}

function updateAmbient(dt) {
  G.ambientT -= dt;
  if (G.ambientT <= 0 && G.lamps.length) {
    G.ambientT = rand(5, 11);
    const l = G.lamps[Math.floor(Math.random() * G.lamps.length)];
    l.on = false;
    l.timer = rand(0.4, 1.4);
  }
  G.musicT -= dt;
  if (G.musicT <= 0) {
    G.musicT = rand(14, 24);
    audio.musicBox();
  }
  G.crashT -= dt;
  if (G.crashT <= 0) {
    G.crashT = rand(20, 40);
    audio.crash();
  }
}

// ------------------------------------------------------------------
// UPDATE
// ------------------------------------------------------------------
function decayEffects(dt) {
  G.shake = Math.max(0, G.shake - dt * 1.5);
  G.flash = Math.max(0, G.flash - dt * 1.2);
}

function update(dt) {
  if (G.phase === 'attack') {
    G.attack.t += dt;
    G.shake = Math.max(0, G.shake - dt * 0.4);
    if (G.attack.t >= G.attack.dur) gameOver();
    return;
  }
  if (G.phase !== 'play') {
    decayEffects(dt);
    return;
  }

  G.elapsed += dt;

  // A scare freezes the world for a moment
  if (G.scare) {
    G.scare.t += dt;
    decayEffects(dt);
    if (G.scare.t >= G.scare.dur) G.scare = null;
    return;
  }

  if (flags.e) {
    flags.e = false;
    if (!nearestTerminal()) interact();
  }
  if (flags.f) {
    flags.f = false;
    if (!G.player.hidden) {
      G.flashOn = !G.flashOn;
      audio.click();
      showMsg(G.flashOn ? 'Flashlight on.' : 'Flashlight off.', 1.2);
    }
  }
  if (flags.v) {
    flags.v = false;
    setPov(G.pov === 'first' ? 'top' : 'first');
    if (G.pov === 'top' && document.pointerLockElement === canvas) document.exitPointerLock();
    showMsg(G.pov === 'first' ? 'First-person view. Click the view to use mouse look.' : 'Top-down view.', 2);
  }

  updateHacking(dt);
  updatePlayer(dt);
  if (G.phase !== 'play') return;

  G.lit = flashActive() && !(G.battery < 15 && Math.random() < 0.12);
  updateMonkey(dt);
  if (G.phase !== 'play') return;
  updateDread(dt);

  updateLights(dt);
  updateAmbient(dt);
  G.msgT -= dt;
  decayEffects(dt);
}

// ------------------------------------------------------------------
// RENDER
// ------------------------------------------------------------------
function computeCamera() {
  if (!G.level) return;
  const worldW = G.grid[0].length * TILE;
  const worldH = G.grid.length * TILE;
  G.camX = worldW <= G.W ? (worldW - G.W) / 2 : clamp(G.player.x - G.W / 2, 0, worldW - G.W);
  G.camY = worldH <= G.H ? (worldH - G.H) / 2 : clamp(G.player.y - G.H / 2, 0, worldH - G.H);
}

function render(t) {
  const W = G.W;
  const H = G.H;
  const sx = G.shake > 0 ? rand(-1, 1) * G.shake * 10 : 0;
  const sy = G.shake > 0 ? rand(-1, 1) * G.shake * 10 : 0;

  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.fillStyle = '#050407';
  ctx.fillRect(0, 0, W, H);

  if (G.phase === 'attack') {
    renderAttack(ctx, t);
    return;
  }
  if (!G.level) return;

  ctx.save();
  ctx.translate(sx, sy);
  if (G.pov === 'first') renderFirst(ctx, t);
  else renderTop(ctx, t);
  ctx.restore();

  ctx.setTransform(1, 0, 0, 1, 0, 0);
  renderVignette(ctx, t);
  if (G.flash > 0) {
    ctx.fillStyle = 'rgba(180,0,0,' + G.flash * 0.35 + ')';
    ctx.fillRect(0, 0, W, H);
  }
  if (G.scare) {
    renderScare(ctx, t);
  } else if (G.phase === 'play') {
    renderHUD(ctx, t);
  }
}

let lastTime = 0;
function frame(t) {
  const dt = Math.min(0.05, (t - (lastTime || t)) / 1000);
  lastTime = t;
  update(dt);
  computeCamera();
  render(t);
  requestAnimationFrame(frame);
}

// ------------------------------------------------------------------
// INPUT
// ------------------------------------------------------------------
window.addEventListener('keydown', (e) => {
  const k = e.key.toLowerCase();
  if (KEYMAP[k]) {
    input[KEYMAP[k]] = true;
    e.preventDefault();
  }
  if (k === 'shift') input.sprint = true;
  if (k === 'e') input.use = true;
  if (e.repeat) return;
  if (k === 'e') flags.e = true;
  if (k === 'f') flags.f = true;
  if (k === 'v' && G.phase === 'play') flags.v = true;
  if (k === 'enter' && overlayVisible() && btnAction) {
    e.preventDefault(); // stop the focused button from also firing a click
    btnAction();
  }
});

window.addEventListener('keyup', (e) => {
  const k = e.key.toLowerCase();
  if (KEYMAP[k]) input[KEYMAP[k]] = false;
  if (k === 'shift') input.sprint = false;
  if (k === 'e') input.use = false;
});

window.addEventListener('blur', () => {
  for (const k of Object.keys(input)) input[k] = false;
});

window.addEventListener('mousemove', (e) => {
  // Mouse look in first person, once the pointer is locked
  if (G.pov === 'first' && document.pointerLockElement === canvas && G.player) {
    G.player.aim += e.movementX * 0.0022;
    return;
  }
  mouse.x = e.clientX;
  mouse.y = e.clientY;
  mouse.moved = true;
});

canvas.addEventListener('click', () => {
  if (G.phase === 'play' && G.pov === 'first' && document.pointerLockElement !== canvas) {
    try {
      const p = canvas.requestPointerLock();
      if (p && p.catch) p.catch(() => {});
    } catch (err) {
      // Pointer lock is optional; arrow keys still turn the view
    }
  }
});

btnEl.addEventListener('click', () => {
  if (btnAction) btnAction();
});
povFirstBtn.addEventListener('click', () => setPov('first'));
povTopBtn.addEventListener('click', () => setPov('top'));

function resize() {
  G.W = window.innerWidth;
  G.H = window.innerHeight;
  canvas.width = G.W;
  canvas.height = G.H;
  resizeRender(G.W, G.H);
}
window.addEventListener('resize', resize);

// ------------------------------------------------------------------
// BOOT
// ------------------------------------------------------------------
resize();
setPov('first');
G.phase = 'menu';
showOverlay(
  'AFTER HOURS',
  'The mall closed hours ago. The shutters are down.\nSomething in the dark is still awake, and it is keeping time.\n\n' +
    'Hack the security terminals to unlock the exit gate on each floor.\nHide in lockers when it gets close. Keep your flashlight charged.\n\n' + CONTROLS,
  'Start',
  startGame,
  true
);
requestAnimationFrame(frame);
