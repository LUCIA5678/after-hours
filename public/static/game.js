(() => {
  'use strict';

  // ------------------------------------------------------------------
  // MAP
  // '#' wall  'S' shelf  'L' locker (hide)  'T' table  'E' escalator
  // 'G' exit gate (locked until 3 keycards)  '.' floor
  // Keycards (K), batteries (B), and spawns are listed below the map.
  // ------------------------------------------------------------------
  const TILE = 32;
  const DIRS = [[1, 0], [-1, 0], [0, 1], [0, -1]];

  const RAW_MAP = [
    '########################################',
    '#......#...........#...........#.......#',
    '#.SS...#.LL........#.SSSSS.....#...K...#',
    '#.SS...#.LL........#.SSSSS.....#.......#',
    '#......#...........#...........#.LLL...#',
    '#......#.....T.....#...........#.LLL...#',
    '###.#########.###########.#########..###',
    '#......................................#',
    '#..EE..............................TT..#',
    '#......................................#',
    '#.....SSS.........TTT......LLL.....K...#',
    '#.....SSS...........................#',
    '#.......................................G',
    '#.....B.......LL.........TT.......#....#',
    '#......................................#',
    '#####.###########.######.####.####.#####',
    '#.....#.............#.......#..........#',
    '#..K..#...SSSS......#..L.L..#..........#',
    '#.....#...SSSS......#..L.L..#.....B....#',
    '#......................................#',
    '#......................................#',
    '########################################',
  ];

  const PLAYER_START = { c: 3, r: 7 };
  const MONKEY_START = { c: 30, r: 19 };

  const ROWS = RAW_MAP.length;
  const COLS = Math.max(...RAW_MAP.map((r) => r.length));
  const WORLD_W = COLS * TILE;
  const WORLD_H = ROWS * TILE;
  const SOLID = new Set(['#', 'S', 'L', 'T', 'E', 'G']);

  const PLAYER_HW = 9;
  const MONKEY_HW = 15; // physical size (doorways are 1 tile); drawn much bigger
  const WALK = 120;
  const RUN = 205;
  const CHASE = 165;
  const SEARCH = 110;
  const PATROL = 75;
  const CLAP_TIME = 0.3;

  const FUR = '#7b5334';
  const FUR_DARK = '#4f3420';
  const BELLY = '#c9996a';
  const MUZZLE = '#dcb287';

  // ------------------------------------------------------------------
  // DOM / STATE
  // ------------------------------------------------------------------
  const canvas = document.getElementById('game');
  const ctx = canvas.getContext('2d');
  const maskCanvas = document.createElement('canvas');
  const mctx = maskCanvas.getContext('2d');
  const overlayEl = document.getElementById('overlay');
  const titleEl = document.getElementById('overlay-title');
  const textEl = document.getElementById('overlay-text');
  const btnEl = document.getElementById('overlay-btn');

  const input = { up: false, down: false, left: false, right: false, sprint: false };
  const mouse = { x: 0, y: 0, moved: false };
  const KEYMAP = {
    w: 'up', arrowup: 'up', s: 'down', arrowdown: 'down',
    a: 'left', arrowleft: 'left', d: 'right', arrowright: 'right',
  };

  let W = 0;
  let H = 0;
  let grid = [];
  let lights = [];
  let keyItems = [];
  let batteryItems = [];
  let gate = { c: 0, r: 0 };
  let gateOpen = false;
  let player = null;
  let monkey = null;
  let audio = null;
  let phase = 'menu'; // menu | play | dying | over
  let lit = true;
  let flashOn = true;
  let battery = 100;
  let keysHeld = 0;
  let elapsed = 0;
  let shake = 0;
  let flash = 0;
  let msg = '';
  let msgT = 0;
  let deathReason = '';
  let deathT = 0;
  let ambientT = 6;
  let musicT = 12;
  let crashT = 22;
  let pressE = false;
  let pressF = false;
  let camX = 0;
  let camY = 0;
  let lastTime = 0;

  // ------------------------------------------------------------------
  // HELPERS
  // ------------------------------------------------------------------
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const rand = (a, b) => a + Math.random() * (b - a);
  const tileAt = (c, r) => (c < 0 || r < 0 || c >= COLS || r >= ROWS ? '#' : grid[r][c]);
  const solidAt = (c, r) => SOLID.has(tileAt(c, r));
  const solidPx = (x, y) => solidAt(Math.floor(x / TILE), Math.floor(y / TILE));
  const centerPx = (c) => (c + 0.5) * TILE;

  function fmtTime(s) {
    const m = Math.floor(s / 60);
    const sec = Math.floor(s % 60);
    return String(m).padStart(2, '0') + ':' + String(sec).padStart(2, '0');
  }

  function showMsg(text, t) {
    msg = text;
    msgT = t || 2;
  }

  // ------------------------------------------------------------------
  // WORLD SETUP
  // ------------------------------------------------------------------
  function buildWorld() {
    grid = RAW_MAP.map((row) => row.padEnd(COLS, '#').split(''));
    keyItems = [];
    batteryItems = [];
    lights = [];
    gateOpen = false;
    for (let r = 0; r < ROWS; r++) {
      for (let c = 0; c < COLS; c++) {
        const ch = grid[r][c];
        if (ch === 'K') {
          keyItems.push({ x: centerPx(c), y: centerPx(r), taken: false });
          grid[r][c] = '.';
        } else if (ch === 'B') {
          batteryItems.push({ x: centerPx(c), y: centerPx(r), taken: false });
          grid[r][c] = '.';
        } else if (ch === 'G') {
          gate = { c, r };
        }
      }
    }
    for (let r = 1; r < ROWS - 1; r++) {
      for (let c = 1; c < COLS - 1; c++) {
        if (grid[r][c] === '.' && c % 7 === 3 && r % 5 === 2) {
          lights.push({ c, r, on: true, k: 1, timer: rand(1, 6) });
        }
      }
    }
  }

  function newGame() {
    buildWorld();
    player = {
      x: centerPx(PLAYER_START.c),
      y: centerPx(PLAYER_START.r),
      hw: PLAYER_HW,
      hidden: false,
      hideC: 0,
      hideR: 0,
      stamina: 100,
      sprinting: false,
      dirX: 0,
      dirY: 1,
      aim: 0,
      stepT: 0,
    };
    monkey = {
      x: centerPx(MONKEY_START.c),
      y: centerPx(MONKEY_START.r),
      hw: MONKEY_HW,
      face: 1,
      state: 'patrol',
      path: [],
      repathT: 0,
      lostT: 0,
      searchT: 0,
      pauseT: 1,
      clapT: 0,
      clapCD: 3,
      heartT: 0,
      stuckT: 0,
      lastX: centerPx(MONKEY_START.c),
      lastY: centerPx(MONKEY_START.r),
      lastSeenX: 0,
      lastSeenY: 0,
    };
    flashOn = true;
    battery = 100;
    keysHeld = 0;
    elapsed = 0;
    shake = 0;
    flash = 0;
    msg = '';
    msgT = 0;
    deathReason = '';
    deathT = 0;
    ambientT = 6;
    musicT = 12;
    crashT = 22;
  }

  // ------------------------------------------------------------------
  // AUDIO (procedural, no external files)
  // ------------------------------------------------------------------
  function initAudio() {
    if (audio) {
      if (audio.ac.state === 'suspended') audio.ac.resume();
      return;
    }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    const ac = new AC();
    const master = ac.createGain();
    master.gain.value = 0.8;
    master.connect(ac.destination);

    const buf = ac.createBuffer(1, ac.sampleRate * 2, ac.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
    audio = { ac, master, noise: buf };

    // Low, uneasy drone
    const lp = ac.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = 170;
    const droneGain = ac.createGain();
    droneGain.gain.value = 0.05;
    lp.connect(droneGain);
    droneGain.connect(master);
    [41, 43.6, 62].forEach((f, i) => {
      const o = ac.createOscillator();
      o.type = i === 2 ? 'triangle' : 'sawtooth';
      o.frequency.value = f;
      o.connect(lp);
      o.start();
    });
  }

  function noiseHit(time, dur, freq, q, vol, type) {
    const { ac, master, noise } = audio;
    const src = ac.createBufferSource();
    src.buffer = noise;
    const f = ac.createBiquadFilter();
    f.type = type || 'bandpass';
    f.frequency.value = freq;
    f.Q.value = q;
    const g = ac.createGain();
    g.gain.setValueAtTime(vol, time);
    g.gain.exponentialRampToValueAtTime(0.0001, time + dur);
    src.connect(f);
    f.connect(g);
    g.connect(master);
    src.start(time, Math.random(), dur + 0.05);
  }

  function tone(time, freq, dur, vol, type, glideTo) {
    const { ac, master } = audio;
    const o = ac.createOscillator();
    o.type = type || 'sine';
    o.frequency.setValueAtTime(freq, time);
    if (glideTo) o.frequency.exponentialRampToValueAtTime(glideTo, time + dur);
    const g = ac.createGain();
    g.gain.setValueAtTime(0.0001, time);
    g.gain.exponentialRampToValueAtTime(vol, time + 0.01);
    g.gain.exponentialRampToValueAtTime(0.0001, time + dur);
    o.connect(g);
    g.connect(master);
    o.start(time);
    o.stop(time + dur + 0.05);
  }

  function clang(vol, far) {
    if (!audio) return;
    const t = audio.ac.currentTime;
    const v = (vol || 1) * (far ? 0.3 : 1);
    noiseHit(t, 0.9, 5200, 3, v * 0.9);
    noiseHit(t, 0.5, 2600, 1.5, v * 0.5);
    tone(t, 1800, 0.6, v * 0.12, 'sine');
    tone(t, 3300, 0.4, v * 0.08, 'triangle');
  }

  function thump(vol) {
    if (!audio) return;
    const t = audio.ac.currentTime;
    tone(t, 72, 0.35, vol || 0.5, 'sine', 35);
  }

  function footstep(running) {
    if (!audio) return;
    noiseHit(audio.ac.currentTime, 0.08, 600, 1, running ? 0.1 : 0.05, 'lowpass');
  }

  function musicBox() {
    if (!audio) return;
    const t = audio.ac.currentTime + 0.1;
    const scale = [440, 523.25, 587.33, 659.25, 783.99, 880];
    const n = 5 + Math.floor(Math.random() * 3);
    for (let i = 0; i < n; i++) {
      const f = scale[Math.floor(Math.random() * scale.length)] * (1 + (Math.random() - 0.5) * 0.02);
      tone(t + i * 0.42, f, 1.3, 0.035, 'triangle');
      tone(t + i * 0.42, f * 2, 0.6, 0.012, 'sine');
    }
  }

  function crash() {
    if (!audio) return;
    const t = audio.ac.currentTime;
    noiseHit(t, 1.4, 900, 0.8, 0.45, 'lowpass');
    noiseHit(t + 0.3, 0.8, 2500, 2, 0.2);
  }

  // ------------------------------------------------------------------
  // COLLISION + PATHING
  // ------------------------------------------------------------------
  function boxBlocked(x, y, hw) {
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

  function moveBody(e, dx, dy) {
    if (dx && !boxBlocked(e.x + dx, e.y, e.hw)) e.x += dx;
    if (dy && !boxBlocked(e.x, e.y + dy, e.hw)) e.y += dy;
  }

  function lineClear(x0, y0, x1, y1) {
    const dx = x1 - x0;
    const dy = y1 - y0;
    const steps = Math.ceil(Math.hypot(dx, dy) / 12);
    for (let i = 1; i < steps; i++) {
      const t = i / steps;
      if (solidPx(x0 + dx * t, y0 + dy * t)) return false;
    }
    return true;
  }

  // BFS on the tile grid. Returns array of {c,r} (excluding start) or null.
  function findPath(fromX, fromY, toX, toY) {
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

  function randomFloorPoint(fromX, fromY) {
    for (let i = 0; i < 200; i++) {
      const c = Math.floor(rand(1, COLS - 1));
      const r = Math.floor(rand(1, ROWS - 1));
      if (solidAt(c, r)) continue;
      const x = centerPx(c);
      const y = centerPx(r);
      if (Math.hypot(x - fromX, y - fromY) > 160) return { x, y };
    }
    return { x: centerPx(MONKEY_START.c), y: centerPx(MONKEY_START.r) };
  }

  // Walk along a tile path. Returns true when the path is finished.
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

  function moveToward(m, tx, ty, step) {
    const dx = tx - m.x;
    const dy = ty - m.y;
    const d = Math.hypot(dx, dy);
    if (d < 0.001) return;
    const s = Math.min(step, d);
    moveBody(m, (dx / d) * s, (dy / d) * s);
  }

  // Go straight if there is a clear line, otherwise follow a BFS path.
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

  // ------------------------------------------------------------------
  // MONKEY AI
  // ------------------------------------------------------------------
  function canDetect(dist) {
    const p = player;
    if (p.hidden) return false;
    if (dist < 80) return true;
    if (p.sprinting && dist < 280) return true;
    const range = lit ? 330 : 190;
    if (dist > range) return false;
    return lineClear(monkey.x, monkey.y, p.x, p.y);
  }

  function onSpotted() {
    clang(1.0, false);
    thump(0.7);
    shake = Math.max(shake, 0.6);
    flash = Math.max(flash, 0.3);
    showMsg('IT SAW YOU. RUN!', 1.6);
  }

  function updateMonkey(dt) {
    const m = monkey;
    const p = player;
    const dist = Math.hypot(p.x - m.x, p.y - m.y);

    const seen = canDetect(dist);
    if (seen) {
      m.lastSeenX = p.x;
      m.lastSeenY = p.y;
      m.lostT = 0;
      if (m.state !== 'chase') {
        m.state = 'chase';
        m.path = [];
        onSpotted();
      }
    }

    // Clapping cymbals: a warning that gets faster when it hunts
    m.clapCD -= dt;
    if (m.clapCD <= 0) {
      m.clapT = CLAP_TIME;
      const chasing = m.state === 'chase';
      clang(chasing ? 1 : 0.45, dist > 500);
      if (chasing && dist < 300) shake = Math.max(shake, 0.25);
      m.clapCD = chasing ? 0.9 : rand(2.5, 5.5);
    }
    if (m.clapT > 0) m.clapT -= dt;

    // State machine
    if (m.state === 'chase') {
      if (seen) {
        pursue(m, p.x, p.y, CHASE, dt);
      } else {
        m.lostT += dt;
        if (m.lostT > 3.2) {
          m.state = 'search';
          m.searchT = 4;
          m.path = [];
        } else {
          pursue(m, m.lastSeenX, m.lastSeenY, CHASE, dt);
        }
      }
    } else if (m.state === 'search') {
      const d = Math.hypot(m.lastSeenX - m.x, m.lastSeenY - m.y);
      if (d > 60) {
        pursue(m, m.lastSeenX, m.lastSeenY, SEARCH, dt);
      } else {
        m.searchT -= dt;
        if (m.searchT <= 0) {
          m.state = 'patrol';
          m.path = [];
          m.pauseT = rand(0.5, 2);
        }
      }
    } else {
      // patrol
      if (m.pauseT > 0) {
        m.pauseT -= dt;
      } else if (!m.path || m.path.length === 0) {
        const t = randomFloorPoint(m.x, m.y);
        m.path = findPath(m.x, m.y, t.x, t.y) || [];
        if (m.path.length === 0) m.pauseT = 0.5;
      } else if (followPath(m, PATROL, dt)) {
        m.pauseT = rand(1.2, 3.5);
      }
    }

    // Stuck recovery: if it barely moved, drop the path and re-plan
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

    // Heartbeat thumps when it is near or hunting
    m.heartT -= dt;
    if (m.heartT <= 0) {
      const chasing = m.state === 'chase';
      if (chasing || dist < 300) thump(chasing ? 0.6 : 0.35);
      m.heartT = chasing ? 0.55 : dist < 220 ? 0.9 : 1.6;
    }

    // Catch checks (monkey distance to player center)
    if (phase === 'play') {
      if (!p.hidden && dist < 44) die('It caught you in the open.');
      else if (p.hidden && dist < 74) die('It pulled you out of the locker.');
    }
  }

  // ------------------------------------------------------------------
  // PLAYER
  // ------------------------------------------------------------------
  function flashActive() {
    return flashOn && !player.hidden && battery > 0;
  }

  function updatePlayer(dt) {
    const p = player;
    if (p.hidden) {
      p.sprinting = false;
      return;
    }
    let ix = (input.right ? 1 : 0) - (input.left ? 1 : 0);
    let iy = (input.down ? 1 : 0) - (input.up ? 1 : 0);
    const moving = ix !== 0 || iy !== 0;
    if (moving) {
      const len = Math.hypot(ix, iy);
      ix /= len;
      iy /= len;
      p.dirX = ix;
      p.dirY = iy;
    }
    p.sprinting = input.sprint && moving && p.stamina > 0;
    if (p.sprinting) p.stamina = Math.max(0, p.stamina - 28 * dt);
    else p.stamina = Math.min(100, p.stamina + 16 * dt);

    const speed = p.sprinting ? RUN : WALK;
    moveBody(p, ix * speed * dt, iy * speed * dt);

    if (moving) {
      p.stepT -= dt;
      if (p.stepT <= 0) {
        footstep(p.sprinting);
        p.stepT = p.sprinting ? 0.28 : 0.46;
      }
    }

    // Aim: mouse if it has moved, otherwise the direction of travel
    if (mouse.moved) {
      p.aim = Math.atan2(mouse.y + camY - p.y, mouse.x + camX - p.x);
    } else if (moving) {
      p.aim = Math.atan2(p.dirY, p.dirX);
    }

    if (flashActive()) battery = Math.max(0, battery - 1.4 * dt);

    // Pickups
    for (const k of keyItems) {
      if (!k.taken && Math.hypot(k.x - p.x, k.y - p.y) < 26) {
        k.taken = true;
        keysHeld++;
        showMsg('Keycard ' + keysHeld + '/3 found.', 2.5);
        clang(0.2, false);
        if (keysHeld >= 3) {
          grid[gate.r][gate.c] = 'g';
          gateOpen = true;
          showMsg('The exit gate unlocked! Get to the EXIT!', 4);
        }
      }
    }
    for (const b of batteryItems) {
      if (!b.taken && Math.hypot(b.x - p.x, b.y - p.y) < 26) {
        b.taken = true;
        battery = Math.min(100, battery + 45);
        showMsg('Battery found. Flashlight recharged.', 2.5);
      }
    }

    // Reaching the open gate
    if (gateOpen && tileAt(Math.floor(p.x / TILE), Math.floor(p.y / TILE)) === 'g') {
      win();
    }
  }

  function hide(c, r) {
    const p = player;
    p.hidden = true;
    p.hideC = c;
    p.hideR = r;
    p.x = centerPx(c);
    p.y = centerPx(r);
    p.sprinting = false;
    showMsg('Hidden. Hold still... [E] to come out.', 3);
    clang(0.25, false);
    // Monkey may hear the locker door
    if (monkey.state === 'patrol' && Math.random() < 0.55) {
      monkey.state = 'search';
      monkey.lastSeenX = p.x;
      monkey.lastSeenY = p.y;
      monkey.searchT = 6;
      monkey.path = [];
    }
  }

  function interact() {
    const p = player;
    if (phase !== 'play') return;
    if (p.hidden) {
      const dirs = [[1, 0], [-1, 0], [0, 1], [0, -1]];
      for (const [dc, dr] of dirs) {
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

  function currentHint() {
    const p = player;
    if (p.hidden) return '[E] Come out of the locker';
    const pc = Math.floor(p.x / TILE);
    const pr = Math.floor(p.y / TILE);
    for (let dr = -1; dr <= 1; dr++) {
      for (let dc = -1; dc <= 1; dc++) {
        if (tileAt(pc + dc, pr + dr) === 'L') return '[E] Hide in locker';
      }
    }
    if (!gateOpen && Math.hypot(centerPx(gate.c) - p.x, centerPx(gate.r) - p.y) < 110) {
      return 'EXIT GATE LOCKED. Find all 3 keycards.';
    }
    return '';
  }

  // ------------------------------------------------------------------
  // GAME FLOW
  // ------------------------------------------------------------------
  function die(reason) {
    if (phase !== 'play') return;
    phase = 'dying';
    deathReason = reason;
    deathT = 1.8;
    shake = 1;
    flash = 1;
    clang(1.4, false);
    thump(1);
  }

  function win() {
    if (phase !== 'play') return;
    phase = 'over';
    musicBox();
    showEnd(
      'YOU MADE IT OUT',
      'You slipped through the exit gate at ' + fmtTime(elapsed) + '.\n' +
      'Behind you, the lights go out one by one.\n\nPress Enter or click to play again.',
      'Play again'
    );
  }

  function showEnd(title, text, btn) {
    titleEl.textContent = title;
    textEl.textContent = text;
    btnEl.textContent = btn;
    overlayEl.classList.remove('hidden');
  }

  function startGame() {
    initAudio();
    newGame();
    phase = 'play';
    lit = true;
    overlayEl.classList.add('hidden');
  }

  // ------------------------------------------------------------------
  // LIGHTS / AMBIENCE
  // ------------------------------------------------------------------
  function updateLights(dt) {
    for (const l of lights) {
      l.timer -= dt;
      if (l.timer <= 0) {
        l.on = !l.on;
        l.timer = l.on ? (Math.random() < 0.25 ? 0.12 : rand(1.5, 7)) : rand(0.08, 0.7);
      }
      l.k += ((l.on ? 1 : 0) - l.k) * Math.min(1, dt * 18);
    }
  }

  function updateAmbient(dt) {
    ambientT -= dt;
    if (ambientT <= 0 && lights.length) {
      ambientT = rand(5, 11);
      const l = lights[Math.floor(Math.random() * lights.length)];
      l.on = false;
      l.timer = rand(0.4, 1.4);
    }
    musicT -= dt;
    if (musicT <= 0) {
      musicT = rand(14, 24);
      musicBox();
    }
    crashT -= dt;
    if (crashT <= 0) {
      crashT = rand(20, 40);
      crash();
    }
  }

  // ------------------------------------------------------------------
  // UPDATE
  // ------------------------------------------------------------------
  function update(dt) {
    if (phase === 'dying') {
      deathT -= dt;
      shake = Math.max(0, shake - dt * 0.4);
      flash = Math.max(0, flash - dt * 0.6);
      if (deathT <= 0) {
        phase = 'over';
        showEnd('IT FOUND YOU', deathReason + '\n\nPress Enter or click to try again.', 'Try again');
      }
      return;
    }
    if (phase !== 'play') return;

    elapsed += dt;
    if (pressE) {
      pressE = false;
      interact();
    }
    if (pressF) {
      pressF = false;
      if (!player.hidden) {
        flashOn = !flashOn;
        showMsg(flashOn ? 'Flashlight on.' : 'Flashlight off.', 1.2);
      }
    }

    updatePlayer(dt);
    if (phase !== 'play') return;

    lit = flashActive() && !(battery < 15 && Math.random() < 0.12);
    updateMonkey(dt);
    if (phase !== 'play') return;

    updateLights(dt);
    updateAmbient(dt);

    msgT -= dt;
    shake = Math.max(0, shake - dt * 1.5);
    flash = Math.max(0, flash - dt * 1.2);
  }

  // ------------------------------------------------------------------
  // RENDERING
  // ------------------------------------------------------------------
  function resize() {
    W = window.innerWidth;
    H = window.innerHeight;
    canvas.width = W;
    canvas.height = H;
    maskCanvas.width = W;
    maskCanvas.height = H;
  }

  function computeCamera() {
    camX = WORLD_W <= W ? (WORLD_W - W) / 2 : clamp(player.x - W / 2, 0, WORLD_W - W);
    camY = WORLD_H <= H ? (WORLD_H - H) / 2 : clamp(player.y - H / 2, 0, WORLD_H - H);
  }

  const hash = (c, r) => ((c * 73856093) ^ (r * 19349663)) >>> 0;

  function drawFloor(x, y, c, r) {
    ctx.fillStyle = (c + r) % 2 ? '#24222b' : '#201e26';
    ctx.fillRect(x, y, TILE, TILE);
    const h = hash(c, r) % 100;
    if (h < 7) {
      ctx.fillStyle = 'rgba(40,20,10,0.45)';
      ctx.beginPath();
      ctx.arc(x + 12 + (h % 8), y + 16, 6 + (h % 4), 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.strokeStyle = 'rgba(0,0,0,0.35)';
    ctx.lineWidth = 1;
    ctx.strokeRect(x + 0.5, y + 0.5, TILE - 1, TILE - 1);
  }

  function drawWall(x, y, c, r) {
    ctx.fillStyle = '#2b2a34';
    ctx.fillRect(x, y, TILE, TILE);
    ctx.fillStyle = '#3e3d4a';
    ctx.fillRect(x, y, TILE, 4);
    if (solidAt(c, r + 1) && tileAt(c, r + 1) !== '#') {
      ctx.fillStyle = '#17161d';
      ctx.fillRect(x, y + TILE - 3, TILE, 3);
    }
  }

  function drawShelf(x, y, c, r) {
    ctx.fillStyle = '#4a3b30';
    ctx.fillRect(x + 1, y + 1, TILE - 2, TILE - 2);
    const palette = ['#6b2e2e', '#2e4a6b', '#5b5b2e', '#3e5b3e', '#6b5a2e'];
    const h = hash(c, r);
    for (let i = 0; i < 3; i++) {
      for (let j = 0; j < 2; j++) {
        ctx.fillStyle = palette[(h + i * 2 + j) % palette.length];
        ctx.fillRect(x + 4 + i * 9, y + 4 + j * 13, 7, 9);
      }
    }
  }

  function drawLocker(x, y) {
    ctx.fillStyle = '#44566e';
    ctx.fillRect(x + 1, y + 1, TILE - 2, TILE - 2);
    ctx.fillStyle = '#2d3a4b';
    ctx.fillRect(x + 15, y + 2, 2, TILE - 4);
    ctx.fillStyle = '#7d8ea3';
    ctx.fillRect(x + 4, y + 8, 3, 2);
    ctx.fillRect(x + 4, y + 20, 3, 2);
    ctx.fillStyle = '#18202b';
    for (let i = 0; i < 4; i++) ctx.fillRect(x + 20, y + 6 + i * 5, 7, 1);
  }

  function drawTable(x, y) {
    ctx.fillStyle = '#5a4632';
    ctx.beginPath();
    ctx.arc(x + TILE / 2, y + TILE / 2, 13, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#3b2c1f';
    ctx.beginPath();
    ctx.arc(x + TILE / 2, y + TILE / 2, 4, 0, Math.PI * 2);
    ctx.fill();
  }

  function drawEscalator(x, y) {
    ctx.fillStyle = '#5e5e68';
    ctx.fillRect(x, y, TILE, TILE);
    ctx.fillStyle = '#8a8a96';
    for (let i = -TILE; i < TILE * 2; i += 8) {
      ctx.fillRect(x + i, y, 3, TILE);
    }
    ctx.fillStyle = '#2a2a30';
    ctx.fillRect(x, y, 2, TILE);
    ctx.fillRect(x + TILE - 2, y, 2, TILE);
  }

  function drawGate(x, y, open) {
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

  function drawWorld() {
    const c0 = Math.max(0, Math.floor(camX / TILE) - 1);
    const c1 = Math.min(COLS - 1, Math.floor((camX + W) / TILE) + 1);
    const r0 = Math.max(0, Math.floor(camY / TILE) - 1);
    const r1 = Math.min(ROWS - 1, Math.floor((camY + H) / TILE) + 1);
    for (let r = r0; r <= r1; r++) {
      for (let c = c0; c <= c1; c++) {
        const x = c * TILE - camX;
        const y = r * TILE - camY;
        const ch = grid[r][c];
        if (ch === '#') {
          drawWall(x, y, c, r);
          continue;
        }
        drawFloor(x, y, c, r);
        if (ch === 'S') drawShelf(x, y, c, r);
        else if (ch === 'L') drawLocker(x, y);
        else if (ch === 'T') drawTable(x, y);
        else if (ch === 'E') drawEscalator(x, y);
        else if (ch === 'G') drawGate(x, y, false);
        else if (ch === 'g') drawGate(x, y, true);
      }
    }
  }

  function drawItems(t) {
    for (const k of keyItems) {
      if (k.taken) continue;
      const x = k.x - camX;
      const y = k.y - camY;
      const pulse = 0.5 + 0.5 * Math.sin(t * 0.005);
      const glow = ctx.createRadialGradient(x, y, 0, x, y, 22);
      glow.addColorStop(0, 'rgba(255,210,90,' + (0.35 + pulse * 0.25) + ')');
      glow.addColorStop(1, 'rgba(255,210,90,0)');
      ctx.fillStyle = glow;
      ctx.beginPath();
      ctx.arc(x, y, 22, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#d9b44a';
      ctx.fillRect(x - 6, y - 8, 12, 16);
      ctx.fillStyle = '#5a4010';
      ctx.fillRect(x - 6, y - 3, 12, 3);
    }
    for (const b of batteryItems) {
      if (b.taken) continue;
      const x = b.x - camX;
      const y = b.y - camY;
      ctx.fillStyle = '#3fbf5a';
      ctx.fillRect(x - 5, y - 7, 10, 14);
      ctx.fillStyle = '#d8ffe0';
      ctx.fillRect(x - 2, y - 4, 4, 2);
      ctx.fillRect(x - 3, y - 1, 6, 2);
      ctx.fillRect(x - 2, y + 2, 4, 2);
    }
  }

  function drawPlayer() {
    const x = player.x - camX;
    const y = player.y - camY;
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

  function drawCymbal(g, x, y, pulse) {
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

  // Quadratic curve Y for the monkey's grin (x from -32 to 32, control y -12)
  const grinY = (t) => (1 - t) * (1 - t) * -46 + 2 * t * (1 - t) * -12 + t * t * -46;

  function drawMonkey(g, m, pass, t) {
    const sx = m.x - camX;
    const sy = m.y - camY;
    const chasing = m.state === 'chase';
    const dist = Math.hypot(player.x - m.x, player.y - m.y);

    g.save();
    g.translate(sx, sy);
    g.scale(m.face, 1);

    if (pass === 'body') {
      const pulse = m.clapT > 0 ? Math.sin((m.clapT / CLAP_TIME) * Math.PI) : 0;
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

      // Stitched seams (toy look)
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

      // Arms (reaching out to the cymbals)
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

      // Clash burst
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
        const yc = grinY(tt);
        g.beginPath();
        g.moveTo(x - 4, -46);
        g.lineTo(x + 4, -46);
        g.lineTo(x, yc);
        g.closePath();
        g.fill();
      }

      // Eyes: one black button eye, one stitched eye that glows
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
    } else if (pass === 'eyes') {
      // Glowing eyes show through the darkness
      const glow = clamp(1 - dist / 560, 0, 1) * (chasing ? 1 : 0.5);
      if (glow > 0.02) {
        g.globalCompositeOperation = 'lighter';
        for (const ex of [-20, 20]) {
          const gr = g.createRadialGradient(ex, -84, 0, ex, -84, 46);
          gr.addColorStop(0, 'rgba(255,40,30,' + glow + ')');
          gr.addColorStop(1, 'rgba(255,40,30,0)');
          g.fillStyle = gr;
          g.beginPath();
          g.arc(ex, -84, 46, 0, Math.PI * 2);
          g.fill();
        }
        g.globalCompositeOperation = 'source-over';
      }
    }
    g.restore();
  }

  function glowGrad(g, x, y, r, stops) {
    const gr = g.createRadialGradient(x, y, 0, x, y, r);
    for (const [o, a] of stops) gr.addColorStop(o, 'rgba(0,0,0,' + a + ')');
    return gr;
  }

  // Darkness mask: everything is dark except what the player and lamps reveal
  function buildMask() {
    const g = mctx;
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.globalCompositeOperation = 'source-over';
    g.fillStyle = 'rgba(2,2,6,0.985)';
    g.fillRect(0, 0, W, H);
    g.globalCompositeOperation = 'destination-out';

    const sx = player.x - camX;
    const sy = player.y - camY;

    // Faint personal light around the player
    g.fillStyle = glowGrad(g, sx, sy, 80, [[0, 0.8], [0.6, 0.4], [1, 0]]);
    g.beginPath();
    g.arc(sx, sy, 80, 0, Math.PI * 2);
    g.fill();

    // Ceiling lamps
    for (const l of lights) {
      if (l.k < 0.01) continue;
      const x = centerPx(l.c) - camX;
      const y = centerPx(l.r) - camY;
      if (x < -200 || y < -200 || x > W + 200 || y > H + 200) continue;
      g.fillStyle = glowGrad(g, x, y, 150, [[0, 0.9 * l.k], [0.5, 0.45 * l.k], [1, 0]]);
      g.beginPath();
      g.arc(x, y, 150, 0, Math.PI * 2);
      g.fill();
    }

    // Flashlight cone
    if (lit) {
      const a = player.aim;
      const L = 420;
      const sp = 0.36;
      g.beginPath();
      g.moveTo(sx, sy);
      g.arc(sx, sy, L, a - sp, a + sp);
      g.closePath();
      g.fillStyle = glowGrad(g, sx, sy, L, [[0, 1], [0.55, 0.95], [1, 0]]);
      g.fill();
    }
    g.globalCompositeOperation = 'source-over';
  }

  function drawBeamTint() {
    if (!lit) return;
    const sx = player.x - camX;
    const sy = player.y - camY;
    const a = player.aim;
    const L = 420;
    const sp = 0.36;
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.beginPath();
    ctx.moveTo(sx, sy);
    ctx.arc(sx, sy, L, a - sp, a + sp);
    ctx.closePath();
    const gr = ctx.createRadialGradient(sx, sy, 0, sx, sy, L);
    gr.addColorStop(0, 'rgba(255,225,160,0.10)');
    gr.addColorStop(1, 'rgba(255,225,160,0)');
    ctx.fillStyle = gr;
    ctx.fill();
    ctx.restore();
  }

  function drawVignette(t) {
    const d = Math.hypot(player.x - monkey.x, player.y - monkey.y);
    const threat = monkey.state === 'chase' ? 1 : clamp(1 - (d - 150) / 450, 0, 1) * 0.5;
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
      red.addColorStop(1, 'rgba(140,0,0,' + (threat * 0.4 * (0.6 + 0.4 * beat)) + ')');
      ctx.fillStyle = red;
      ctx.fillRect(0, 0, W, H);
    }
  }

  function drawHUD() {
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.font = 'bold 13px "Courier New", monospace';
    ctx.textBaseline = 'middle';

    // Left panel (rows: keycards, flashlight, battery bar, stamina bar)
    const panelY = H - 136;
    ctx.fillStyle = 'rgba(0,0,0,0.6)';
    ctx.fillRect(14, panelY, 240, 122);
    ctx.fillStyle = '#e8c35a';
    ctx.fillText('KEYCARDS ' + keysHeld + '/3', 26, panelY + 18);
    ctx.fillStyle = flashOn ? '#d8d2c4' : '#776f62';
    ctx.fillText('FLASHLIGHT ' + (flashOn ? 'ON' : 'OFF') + ' [F]', 26, panelY + 40);

    ctx.font = '11px "Courier New", monospace';
    ctx.fillStyle = '#8f8a80';
    ctx.fillText('BATTERY', 26, panelY + 62);
    ctx.fillStyle = '#2a2a30';
    ctx.fillRect(26, panelY + 74, 216, 8);
    ctx.fillStyle = battery < 20 ? '#c8201c' : '#e2d88a';
    ctx.fillRect(26, panelY + 74, 216 * (battery / 100), 8);

    ctx.fillStyle = '#8f8a80';
    ctx.fillText('STAMINA  (SHIFT to run)', 26, panelY + 92);
    ctx.fillStyle = '#2a2a30';
    ctx.fillRect(26, panelY + 104, 216, 8);
    ctx.fillStyle = '#7fb0d8';
    ctx.fillRect(26, panelY + 104, 216 * (player.stamina / 100), 8);
    ctx.font = 'bold 13px "Courier New", monospace';

    // Clock top-right
    ctx.font = 'bold 14px "Courier New", monospace';
    ctx.fillStyle = 'rgba(0,0,0,0.6)';
    ctx.fillRect(W - 130, 14, 116, 28);
    ctx.fillStyle = '#c9c2b0';
    ctx.textAlign = 'center';
    ctx.fillText('TIME ' + fmtTime(elapsed), W - 72, 28);

    // Hint + message
    ctx.font = 'bold 15px "Courier New", monospace';
    const hint = currentHint();
    if (hint) {
      ctx.fillStyle = 'rgba(0,0,0,0.6)';
      const tw = ctx.measureText(hint).width;
      ctx.fillRect(W / 2 - tw / 2 - 12, H - 62, tw + 24, 28);
      ctx.fillStyle = '#f0e6cc';
      ctx.fillText(hint, W / 2, H - 48);
    }
    if (msgT > 0 && msg) {
      ctx.font = 'bold 18px "Courier New", monospace';
      ctx.fillStyle = 'rgba(0,0,0,0.65)';
      const tw = ctx.measureText(msg).width;
      ctx.fillRect(W / 2 - tw / 2 - 14, 64, tw + 28, 34);
      ctx.fillStyle = '#f2e7d0';
      ctx.fillText(msg, W / 2, 81);
    }
    ctx.textAlign = 'left';
  }

  function render(t) {
    const sx = shake > 0 ? rand(-1, 1) * shake * 10 : 0;
    const sy = shake > 0 ? rand(-1, 1) * shake * 10 : 0;

    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.fillStyle = '#050407';
    ctx.fillRect(0, 0, W, H);

    ctx.save();
    ctx.translate(sx, sy);
    drawWorld();
    drawItems(t);
    drawMonkey(ctx, monkey, 'body', t);
    if (!player.hidden) drawPlayer();

    // Glowing eyes punch through the dark
    drawMonkey(ctx, monkey, 'eyes', t);
    ctx.restore();

    // Darkness is drawn in screen space, so it does not wobble with shake
    buildMask();
    ctx.drawImage(maskCanvas, 0, 0);
    ctx.save();
    ctx.translate(sx, sy);
    drawBeamTint();
    ctx.restore();

    drawVignette(t);
    if (flash > 0) {
      ctx.fillStyle = 'rgba(180,0,0,' + flash * 0.35 + ')';
      ctx.fillRect(0, 0, W, H);
    }
    drawHUD();
  }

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
    if (k === 'e' && !e.repeat) pressE = true;
    if (k === 'f' && !e.repeat) pressF = true;
    if (k === 'enter' && (phase === 'over' || phase === 'menu')) {
      startGame();
    }
  });

  window.addEventListener('keyup', (e) => {
    const k = e.key.toLowerCase();
    if (KEYMAP[k]) input[KEYMAP[k]] = false;
    if (k === 'shift') input.sprint = false;
  });

  window.addEventListener('blur', () => {
    for (const k of Object.keys(input)) input[k] = false;
  });

  canvas.addEventListener('mousemove', (e) => {
    const rect = canvas.getBoundingClientRect();
    mouse.x = e.clientX - rect.left;
    mouse.y = e.clientY - rect.top;
    mouse.moved = true;
  });

  btnEl.addEventListener('click', () => startGame());
  window.addEventListener('resize', resize);

  // ------------------------------------------------------------------
  // BOOT
  // ------------------------------------------------------------------
  resize();
  newGame();
  requestAnimationFrame(frame);
})();
