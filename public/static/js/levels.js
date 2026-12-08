// Procedural mall levels.
//
// Each level is generated from a fixed seed and then validated: every keycard,
// battery, the exit gate and both spawn points must be reachable on foot.
// If a layout fails, the generator tries the next variation automatically.
//
// Tile legend:
//   '#' wall           '.' floor          'D' store doorway (walkable)
//   '1'..'9' store sign (solid, shows the store name)
//   'S' shelf  'L' locker (hide)  'T' table  'P' planter  'F' fountain
//   'M' mannequin  'C' counter  'E' escalator  'G' exit gate (closed)
//   'Q' pillar
//   'g' exit gate (open, set at runtime)

export const LEVEL_DEFS = [
  {
    name: 'THE CONCOURSE',
    time: '9:40 PM',
    intro: 'The shutters are down. The atrium lights hum, flicker, and go out.\nFind the three keycards to open the exit gate.',
    seed: 11,
    cols: 44,
    rows: 24,
    top: 4,
    bottom: 4,
    decor: 'fountain',
    keys: 3,
    batteries: 3,
    lampStep: 9,
    speed: 1.0,
    stores: ['TOY TOWN', 'GAME WORLD', 'SOLE SHOP', 'PET PALACE', 'PAGE TURNER', 'GOLD & GEMS', 'ARCADE ZONE', 'PRETZEL PARADISE'],
  },
  {
    name: 'THE FOOD COURT',
    time: '10:25 PM',
    intro: 'The grills are still warm. Chairs are stacked on the tables.\nSomething moved behind the counter, and it was not you.',
    seed: 27,
    cols: 50,
    rows: 26,
    top: 5,
    bottom: 4,
    decor: 'foodcourt',
    keys: 3,
    batteries: 3,
    lampStep: 11,
    speed: 1.12,
    stores: ['FASHION FORWARD', 'CINEMA 6', 'COOKIE COTTAGE', 'WOK & ROLL', 'TECH HUT', 'PHONE PARADISE', 'FRAME SHOP', 'TOY TOWN', 'NAILS & MORE'],
  },
  {
    name: 'THE STOCKROOM',
    time: '11:50 PM',
    intro: 'Below the mall. Shelves reach the ceiling and the elevators are dead.\nThe loading dock door does not open from this side. Something down here knows the way.',
    seed: 41,
    cols: 40,
    rows: 22,
    top: 3,
    bottom: 3,
    decor: 'stockroom',
    keys: 3,
    batteries: 3,
    lampStep: 15,
    speed: 1.25,
    stores: ['RECEIVING', 'STOCK OFFICE', 'MAINTENANCE', 'SECURITY', 'FREIGHT', 'COLD STORAGE'],
  },
];

const SOLID = new Set(['#', 'S', 'L', 'T', 'P', 'F', 'M', 'C', 'E', 'G', 'Q']);

export function isSolidChar(ch) {
  return SOLID.has(ch) || (ch >= '1' && ch <= '9');
}

function mulberry32(seed) {
  let a = seed >>> 0;
  return function next() {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function reachable(g, start) {
  const H = g.length;
  const W = g[0].length;
  const seen = new Set([start.c + ',' + start.r]);
  const queue = [start];
  while (queue.length) {
    const { c, r } = queue.pop();
    for (const [dc, dr] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const nc = c + dc;
      const nr = r + dr;
      if (nc < 0 || nr < 0 || nc >= W || nr >= H) continue;
      const key = nc + ',' + nr;
      if (seen.has(key) || isSolidChar(g[nr][nc])) continue;
      seen.add(key);
      queue.push({ c: nc, r: nr });
    }
  }
  return seen;
}

function generate(def, seed) {
  const rnd = mulberry32(seed);
  const W = def.cols;
  const H = def.rows;
  const g = Array.from({ length: H }, () => Array(W).fill('#'));
  const signs = {};
  const concT = 5; // first concourse row (below top store signs)
  const concB = H - 6; // last concourse row (above bottom store signs)
  const midR = Math.floor((concT + concB) / 2);
  const cap = Math.floor((W - 10) / 10) + 1;
  const topN = Math.min(def.top, cap);
  const botN = Math.min(def.bottom, cap);
  const storeLamps = [];
  let storeNo = 0;

  // A store is 9 wide: walls at x0 and x0+8, a 7-wide interior, and a sign row
  // facing the concourse with a doorway in the middle.
  const buildStore = (x0, top) => {
    storeNo += 1;
    const sign = String(storeNo);
    signs[sign] = def.stores[storeNo - 1] || 'SHOP';
    const cx = x0 + 4;
    const signRow = top ? 4 : H - 5;
    const ints = top ? [1, 2, 3] : [H - 2, H - 3, H - 4]; // far, middle, near
    for (let c = x0; c <= x0 + 8; c++) g[signRow][c] = sign;
    g[signRow][cx] = 'D';
    for (const r of ints) {
      g[r][x0] = '#';
      g[r][x0 + 8] = '#';
      for (let c = x0 + 1; c <= x0 + 7; c++) g[r][c] = '.';
    }
    const [far, mid, near] = ints;
    for (let c = x0 + 1; c <= x0 + 7; c++) if (c !== cx) g[far][c] = 'S';
    g[far][[x0 + 1, x0 + 2, x0 + 6, x0 + 7][Math.floor(rnd() * 4)]] = '.';
    if (rnd() < 0.5) g[mid][[x0 + 1, x0 + 2, x0 + 6, x0 + 7][Math.floor(rnd() * 4)]] = 'T';
    if (rnd() < 0.5) g[near][x0 + 1] = 'L';
    if (rnd() < 0.5) g[near][x0 + 7] = 'L';
    if (rnd() < 0.6) storeLamps.push({ c: cx, r: mid });
  };

  for (let r = concT; r <= concB; r++) for (let c = 1; c <= W - 2; c++) g[r][c] = '.';
  for (let i = 0; i < topN; i++) buildStore(1 + i * 10, true);
  for (let i = 0; i < botN; i++) buildStore(1 + i * 10, false);

  // Exit gate on the east wall, with a clear approach
  g[midR][W - 1] = 'G';
  for (let c = W - 5; c <= W - 2; c++) g[midR][c] = '.';

  // Mall decor, kept away from the spawn points, the gate, and store doorways
  const decorOK = (c, r) => c >= 5 && c <= W - 6 && r >= concT + 2 && r <= concB - 2 && g[r][c] === '.';
  const put = (ch, c, r) => {
    if (!decorOK(c, r)) return false;
    g[r][c] = ch;
    return true;
  };
  const block = (ch, c0, r0, w, h) => {
    for (let r = r0; r < r0 + h; r++) for (let c = c0; c < c0 + w; c++) if (!decorOK(c, r)) return false;
    for (let r = r0; r < r0 + h; r++) for (let c = c0; c < c0 + w; c++) g[r][c] = ch;
    return true;
  };
  const randCell = () => ({
    c: 5 + Math.floor(rnd() * (W - 11)),
    r: concT + 2 + Math.floor(rnd() * (concB - concT - 3)),
  });
  const scatter = (ch, n) => {
    let placed = 0;
    for (let tries = 0; tries < 400 && placed < n; tries++) {
      const p = randCell();
      if (put(ch, p.c, p.r)) placed++;
    }
  };

  // Place a w x h cluster (planter, kiosk, fountain...) on open floor, up to n times
  const clusters = (ch, w, h, n) => {
    let placed = 0;
    for (let tries = 0; tries < 300 && placed < n; tries++) {
      const p = randCell();
      if (block(ch, p.c, p.r, w, h)) placed++;
    }
  };
  // A row of pillars, spaced so the lanes between them stay open
  const columns = (rows) => {
    for (const r of rows) for (let c = 9; c <= W - 10; c += 8) put('Q', c, r);
  };
  const cx = Math.floor(W / 2);

  if (def.decor === 'fountain') {
    block('F', cx - 2, midR - 2, 4, 4); // big central fountain
    block('E', 8, concT + 2, 2, 1);
    block('E', W - 12, concB - 2, 2, 1);
    columns([concT + 3, concB - 3]);
    clusters('P', 2, 2, 16); // planters
    clusters('C', 3, 1, 7); // information kiosks
    clusters('Q', 1, 1, 9); // loose pillars
    clusters('P', 1, 1, 12); // single potted plants
    clusters('T', 2, 2, 4); // benches and tables
    scatter('M', 4);
  } else if (def.decor === 'foodcourt') {
    clusters('T', 2, 2, 11); // food court tables
    clusters('C', 3, 1, 6); // counters
    clusters('P', 2, 2, 4); // more planters
    block('F', cx - 1, midR - 1, 3, 3); // small fountain
    columns([concT + 2, concB - 2]);
    clusters('P', 2, 2, 9); // planters
    clusters('P', 1, 1, 6); // single potted plants
    scatter('M', 4);
  } else {
    for (let r = concT + 2; r <= concB - 2; r += 3) {
      for (let c = 7; c <= W - 10; c++) if (c % 6 !== 0) put('S', c, r);
    }
    columns([concB - 2, concT + 2]);
    clusters('P', 2, 1, 8); // dead plants in the storage aisles
    clusters('P', 1, 1, 5);
    clusters('Q', 1, 1, 4);
    scatter('L', 6);
  }

  // Spawn points, forced to floor
  const player = { c: 2, r: midR };
  const monkey = { c: Math.floor(W * 0.7), r: concB - 1 };
  g[player.r][player.c] = '.';
  g[monkey.r][monkey.c] = '.';

  // Lamps only along the middle of the concourse, so most of the mall is dark
  const lights = [...storeLamps];
  for (let c = def.lampStep; c < W - 4; c += def.lampStep) {
    if (g[midR][c] === '.') lights.push({ c, r: midR });
  }

  // Keys and batteries on random floor cells, spread apart
  const cand = [];
  for (let r = 1; r < H - 1; r++) {
    for (let c = 1; c < W - 6; c++) {
      if (g[r][c] === '.' && Math.max(Math.abs(c - player.c), Math.abs(r - player.r)) > 4) cand.push({ c, r });
    }
  }
  for (let i = cand.length - 1; i > 0; i--) {
    const j = Math.floor(rnd() * (i + 1));
    [cand[i], cand[j]] = [cand[j], cand[i]];
  }
  const taken = [];
  const place = (n) => {
    const out = [];
    for (const p of cand) {
      if (out.length >= n) break;
      if (taken.every((q) => Math.max(Math.abs(q.c - p.c), Math.abs(q.r - p.r)) >= 4)) {
        out.push(p);
        taken.push(p);
      }
    }
    return out;
  };
  const keys = place(def.keys);
  const batteries = place(def.batteries);

  // Validation: everything the player needs must be reachable on foot
  if (keys.length < def.keys || batteries.length < def.batteries) return null;
  const seen = reachable(g, player);
  const ok = (p) => seen.has(p.c + ',' + p.r);
  if (!keys.every(ok) || !batteries.every(ok) || !ok(monkey) || !ok({ c: W - 2, r: midR })) return null;

  return {
    name: def.name,
    time: def.time,
    intro: def.intro,
    W,
    H,
    grid: g.map((row) => row.join('')),
    signs,
    player,
    monkey,
    keys,
    batteries,
    gate: { c: W - 1, r: midR },
    lights,
    speed: def.speed,
    keysNeeded: def.keys,
  };
}

function buildLevel(def) {
  for (let attempt = 0; attempt < 80; attempt++) {
    const level = generate(def, def.seed + attempt * 7919);
    if (level) return level;
  }
  throw new Error('Could not build level: ' + def.name);
}

const cache = [];
export function getLevel(index) {
  if (!cache[index]) cache[index] = buildLevel(LEVEL_DEFS[index]);
  return cache[index];
}
