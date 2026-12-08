// Monkey AI: patrol, notice, search, chase, jumpscares, the catch, and dread.
import {
  G, CHASE, SEARCH, PATROL, clamp,
  rand, showMsg, lineClear, findPath, moveBody, moveToward, randomFloorPoint, centerPx, panFor,
} from './state.js';
import * as audio from './audio.js';
import { haptic } from './haptics.js';

const CLAP_TIME = 0.3;
const SCARE_COOLDOWN = 12;

function canDetect(dist) {
  const p = G.player;
  const m = G.monkey;
  if (p.hidden) return false;
  if (dist < 80) return true;
  if (p.sprinting && dist < 280) return true;
  const range = G.lit ? 330 : 190;
  if (dist > range) return false;
  return lineClear(m.x, m.y, p.x, p.y);
}

function onSpotted() {
  audio.stinger();
  haptic.spotted();
  G.shake = Math.max(G.shake, 0.8);
  G.flash = Math.max(G.flash, 0.4);
  // The lights die for a moment as it comes for you
  for (const l of G.lamps) {
    l.on = false;
    l.timer = 0.9;
  }
  showMsg('IT SAW YOU. RUN!', 1.6);
}

function followPath(m, speed, dt) {
  if (!m.path || m.path.length === 0) return true;
  const node = m.path[0];
  const tx = centerPx(node.c);
  const ty = centerPx(node.r);
  const dx = tx - m.x;
  const dy = ty - m.y;
  const d = Math.hypot(dx, dy);
  const step = speed * dt;
  if (d <= step + 0.5) {
    m.x = tx;
    m.y = ty;
    m.path.shift();
    return m.path.length === 0;
  }
  moveBody(m, (dx / d) * step, (dy / d) * step);
  return false;
}

// Straight line if clear, otherwise follow a BFS path.
function pursue(m, tx, ty, speed, dt) {
  if (lineClear(m.x, m.y, tx, ty)) {
    m.path = [];
    moveToward(m, tx, ty, speed * dt);
    return;
  }
  m.repathT -= dt;
  if (m.repathT <= 0 || !m.path || m.path.length === 0) {
    m.path = findPath(m.x, m.y, tx, ty) || [];
    m.repathT = 0.4;
  }
  if (m.path.length === 0) {
    moveToward(m, tx, ty, speed * dt);
    return;
  }
  followPath(m, speed, dt);
}

export function canScare() {
  return G.elapsed - G.lastScareT > SCARE_COOLDOWN;
}

// Freezes the world for a moment and shows a close-up of the monkey.
export function startScare(type) {
  G.lastScareT = G.elapsed;
  G.scare = { type, t: 0, dur: type === 'lunge' ? 1.1 : 1.3 };
  if (type === 'lunge') {
    audio.jumpSting();
    haptic.lunge();
  } else {
    audio.creak(panFor(G.monkey.x, G.monkey.y));
    haptic.peek();
  }
  G.shake = Math.max(G.shake, 0.7);
  G.flash = Math.max(G.flash, 0.9);
}

// The monkey rears back before it lunges in close
function backOff(m, p) {
  const a = Math.atan2(m.y - p.y, m.x - p.x);
  for (let i = 0; i < 6; i++) moveBody(m, Math.cos(a) * 8, Math.sin(a) * 8);
}

// The catch. Phase switches to 'attack'; main.js plays the sequence and then shows the game over screen.
export function die(reason) {
  if (G.phase !== 'play') return;
  G.phase = 'attack';
  G.scare = null;
  G.reason = reason;
  G.attack = { t: 0, dur: 3.1, face: G.monkey.face };
  G.shake = 1.6;
  G.flash = 1;
  audio.clang(1.5, false);
  audio.clang(1.2, false, 0.4);
  audio.screech();
  haptic.catchHit();
}

export function updateMonkey(dt) {
  const m = G.monkey;
  const p = G.player;
  const s = G.level.speed;
  const dist = Math.hypot(p.x - m.x, p.y - m.y);
  const pan = panFor(m.x, m.y);

  const seen = canDetect(dist);
  if (seen) {
    m.lastSeenX = p.x;
    m.lastSeenY = p.y;
    m.lostT = 0;
    if (m.state !== 'chase') {
      m.state = 'chase';
      m.path = [];
      if (!p.hidden && dist < 170 && canScare()) {
        backOff(m, p);
        startScare('lunge');
      } else {
        onSpotted();
      }
    }
  }

  // Cymbals: a warning that gets faster when it hunts
  m.clapCD -= dt;
  if (m.clapCD <= 0) {
    m.clapT = CLAP_TIME;
    const chasing = m.state === 'chase';
    audio.clang(chasing ? 1 : 0.45, dist > 500, 0, pan);
    haptic.clap(chasing);
    if (chasing && dist < 300) G.shake = Math.max(G.shake, 0.25);
    m.clapCD = chasing ? 0.9 : rand(2.5, 5.5);
  }
  if (m.clapT > 0) m.clapT -= dt;

  if (m.state === 'chase') {
    if (seen) {
      pursue(m, p.x, p.y, CHASE * s, dt);
    } else {
      m.lostT += dt;
      if (m.lostT > 3.2) {
        m.state = 'search';
        m.searchT = 4;
        m.path = [];
      } else {
        pursue(m, m.lastSeenX, m.lastSeenY, CHASE * s, dt);
      }
    }
  } else if (m.state === 'search') {
    const d = Math.hypot(m.lastSeenX - m.x, m.lastSeenY - m.y);
    if (d > 60) {
      pursue(m, m.lastSeenX, m.lastSeenY, SEARCH * s, dt);
    } else {
      m.searchT -= dt;
      if (m.searchT <= 0) {
        m.state = 'patrol';
        m.path = [];
        m.pauseT = rand(0.5, 2);
      }
    }
  } else {
    if (m.pauseT > 0) {
      m.pauseT -= dt;
    } else if (!m.path || m.path.length === 0) {
      const t = randomFloorPoint(m.x, m.y);
      m.path = findPath(m.x, m.y, t.x, t.y) || [];
      if (m.path.length === 0) m.pauseT = 0.5;
    } else if (followPath(m, PATROL * s, dt)) {
      m.pauseT = rand(1.2, 3.5);
    }
  }

  // Heavy footsteps, panned to where it is and louder when close
  const moved = Math.hypot(m.x - (m.stepX ?? m.x), m.y - (m.stepY ?? m.y));
  m.stepX = m.x;
  m.stepY = m.y;
  m.stepDist = (m.stepDist || 0) + moved;
  const stride = m.state === 'chase' ? 30 : 42;
  if (m.stepDist > stride) {
    m.stepDist = 0;
    audio.monkeyStep(1 - dist / 520, pan, m.state === 'chase');
  }

  // Stuck recovery
  m.stuckT += dt;
  if (m.stuckT > 0.8) {
    if (Math.hypot(m.x - m.lastX, m.y - m.lastY) < 4) m.path = [];
    m.lastX = m.x;
    m.lastY = m.y;
    m.stuckT = 0;
  }

  // Facing
  const vx = m.x - (m.prevX ?? m.x);
  m.prevX = m.x;
  if (Math.abs(vx) > 0.5) m.face = vx > 0 ? 1 : -1;

  // Breathing when it is hunting or close
  m.breathT = (m.breathT ?? 0) - dt;
  if (m.breathT <= 0 && (m.state === 'chase' || dist < 220)) {
    audio.breath(clamp(1 - dist / 260, 0.3, 1));
    m.breathT = m.state === 'chase' ? 1.1 : 2.1;
  }

  // Heartbeat when near or hunting
  m.heartT -= dt;
  if (m.heartT <= 0) {
    const chasing = m.state === 'chase';
    if (chasing || dist < 300) {
      audio.heartbeat(chasing);
      haptic.heart(chasing ? 1 : dist < 220 ? 0.6 : 0.3);
    }
    m.heartT = chasing ? 0.55 : dist < 220 ? 0.9 : 1.6;
  }

  // Hiding: it peeks at the locker door sometimes
  if (p.hidden && dist < 120 && canScare() && Math.random() < dt * 0.5) {
    startScare('peek');
  }

  // Caught? (not during a jumpscare close-up, so the scare can play out)
  if (G.scare) return;
  if (!p.hidden && dist < 44) die('It caught you in the open.');
  else if (p.hidden && dist < 74) die('It pulled you out of the locker.');
}

// Dread: builds as it gets close, even before it notices you.
// Drives the drone, whispers from its direction, lamp stutters and gamepad rumble.
export function updateDread(dt) {
  const m = G.monkey;
  const p = G.player;
  if (!m || !p || G.phase !== 'play') return;
  const dist = Math.hypot(p.x - m.x, p.y - m.y);
  const chasing = m.state === 'chase';

  const target = p.hidden ? 0.35 : clamp(1 - (dist - 150) / 360, 0, 1);
  G.dread = (G.dread ?? 0) + (target - (G.dread ?? 0)) * Math.min(1, dt * 1.5);
  audio.setTension(chasing ? 1 : G.dread * 0.8);

  G.whisperT = (G.whisperT ?? 3) - dt;
  if (G.whisperT <= 0 && G.dread > 0.3) {
    audio.whisper(panFor(m.x, m.y), G.dread);
    G.whisperT = rand(2.5, 5) * (1.3 - G.dread);
  }

  // Lights stutter near it: flicker the lamp closest to the monkey
  if (G.dread > 0.55 && Math.random() < dt * (0.6 + G.dread)) {
    let best = null;
    let bestD = Infinity;
    for (const l of G.lamps) {
      const d = Math.hypot(centerPx(l.c) - m.x, centerPx(l.r) - m.y);
      if (d < bestD) {
        bestD = d;
        best = l;
      }
    }
    if (best) {
      best.on = false;
      best.timer = rand(0.1, 0.45);
    }
  }

  m.threatT = (m.threatT ?? 0) - dt;
  if (m.threatT <= 0 && G.dread > 0.4) {
    haptic.threat(G.dread);
    m.threatT = 0.6;
  }
}
