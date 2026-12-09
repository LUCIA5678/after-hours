// Procedural levels.
//
// Two kinds of level:
//   'mall'     a concourse with store fronts (signs 1..9, shops along the edges)
//   'garage'   parking bays between driving aisles, with pillars and parked cars
//   'office'   a corridor with offices off both sides, each with a door
//   'facility' rooms joined by corridors, under the mall
//
// Goal on every level: hack security terminals (hold E next to one) until enough are
// done to open the exit gate, then reach the gate. Hunted by the monkey the whole time.
//
// Each level is generated from a fixed seed and then validated: the player spawn,
// every battery pack, the monkey spawn, the gate approach and every terminal must be
// reachable on foot. If a layout fails, the generator tries the next variation.
//
// Tile legend:
//   '#' wall           '.' floor          'D' store doorway (walkable)
//   '1'..'9' store sign (solid, shows the store name)
//   'S' shelf  'L' locker (hide)  'T' table  'P' planter  'F' fountain
//   'M' mannequin  'C' counter/desk  'E' escalator  'B' bench  'Q' pillar  'K' parked car
//   'X' security terminal (hack it)   'G' exit gate (closed)
//   'x' hacked terminal, 'g' exit gate open (both set at runtime)

// Per-floor look and sound. lamp/tint colour the light; drone/cutoff/scale set the audio.
const THEMES = {
  warm: {
    tint: [1, 0.9, 0.74], lamp: [255, 179, 92], drone: 41, cutoff: 170,
    scale: [440, 523.25, 587.33, 659.25, 783.99, 880],
    signs: [
      { bg: '#4a1818', border: '#c8961e', fg: '#ffd27a' },
      { bg: '#16304a', border: '#5aa0d8', fg: '#bfe3ff' },
      { bg: '#1f3d1f', border: '#8ad06a', fg: '#dfffd0' },
    ],
  },
  fluorescent: {
    tint: [0.86, 1, 0.84], lamp: [184, 255, 192], drone: 46, cutoff: 200,
    scale: [392, 440, 523.25, 587.33, 659.25, 783.99],
    signs: [
      { bg: '#103a3a', border: '#48c8c0', fg: '#c8fff8' },
      { bg: '#4a2a10', border: '#f09a40', fg: '#ffe0b0' },
      { bg: '#3a1030', border: '#e060c0', fg: '#ffd0f0' },
    ],
  },
  cold: {
    tint: [0.78, 0.87, 1], lamp: [156, 200, 255], drone: 34, cutoff: 130,
    scale: [392, 415.3, 466.16, 523.25, 587.33, 622.25],
    signs: [
      { bg: '#202630', border: '#8090a8', fg: '#dfe8f5' },
      { bg: '#2a2a18', border: '#c8b040', fg: '#fff2a0' },
      { bg: '#1a2a2a', border: '#60a0a0', fg: '#d0f0f0' },
    ],
  },
  dusk: {
    tint: [0.96, 0.82, 1], lamp: [220, 168, 255], drone: 52, cutoff: 190,
    scale: [349.23, 392, 466.16, 523.25, 587.33, 698.46],
    signs: [
      { bg: '#30164a', border: '#d8a040', fg: '#ffe6a8' },
      { bg: '#1a1a48', border: '#8a7ae0', fg: '#e0dcff' },
      { bg: '#143a28', border: '#40c080', fg: '#d8ffe8' },
    ],
  },
  emergency: {
    tint: [1, 0.6, 0.56], lamp: [255, 74, 58], drone: 33, cutoff: 150,
    scale: [311.13, 369.99, 415.3, 493.88, 587.33],
    signs: [{ bg: '#3a0a0a', border: '#ffcc00', fg: '#ffe066' }],
  },
  // Sodium lamps: orange light, flat and warm, for the parking garage
  sodium: {
    tint: [1, 0.84, 0.55], lamp: [255, 150, 50], drone: 36, cutoff: 140,
    scale: [311.13, 349.23, 392, 466.16, 523.25],
    signs: [
      { bg: '#2a2410', border: '#e8a020', fg: '#ffd070' },
      { bg: '#202020', border: '#c0c0c0', fg: '#f0f0f0' },
    ],
  },
  // Dim office light: cool, slightly grey, with a quiet hum
  office: {
    tint: [0.95, 1, 1.05], lamp: [210, 232, 255], drone: 40, cutoff: 160,
    scale: [392, 440, 523.25, 587.33, 659.25, 783.99],
    signs: [{ bg: '#1a2a40', border: '#4a88c8', fg: '#d0e8ff' }],
  },
};

export const LEVEL_DEFS = [
  {
    name: 'THE CONCOURSE',
    logs: [
      { title: "SHIFT LOG  |  HALDEN PROPERTY GROUP  |  9:02 PM", text: "Mall closed to the public. Night crew: 3. Promo unit CM-7 ('Cymbal Chimp') is powered for overnight calibration. Do not feed it after dark. Do not let it hear you clap." },
      { title: "MAINTENANCE TICKET #4471", text: "Atrium speakers keep playing the same cymbal crash every forty seconds. Reported by three guards. Reported by zero guards now." },
      { title: "NOTE FROM D. OKAFOR, SECURITY", text: "I walked the atrium with my flashlight. The chimp was facing the fountain. I was sure it had been facing the doors. I am not going back for my radio." },
      { title: "PRESS RELEASE  (DRAFT, NOT PUBLISHED)", text: "'Cymbal Chimp: the toy that listens, now with Night Mode.' Legal asked us to remove the word listens." },
    ],
    time: '9:40 PM',
    kind: 'mall',
    intro: 'The shutters are down. The atrium lights hum, flicker, and go out.\nHack three of the four security terminals to open the exit gate.',
    seed: 11,
    cols: 44,
    rows: 24,
    top: 4,
    bottom: 4,
    floor: 'marble',
    decor: 'fountain',
    theme: THEMES.warm,
    terminals: 4,
    needed: 3,
    batteries: 3,
    lampStep: 9,
    speed: 1.0,
    stores: ['TOY TOWN', 'GAME WORLD', 'SOLE SHOP', 'PET PALACE', 'PAGE TURNER', 'GOLD & GEMS', 'ARCADE ZONE', 'PRETZEL PARADISE'],
  },
  {
    name: 'THE FOOD COURT',
    logs: [
      { title: "CUSTOMER FEEDBACK CARD", text: "'My daughter says the monkey counts her when she sleeps.' Forwarded to engineering. Engineering replied: 'Expected behaviour.'" },
      { title: "INCIDENT REPORT #88", text: "Staff member found kneeling behind the fryers, clapping slowly. Would not stop. Taken to the back office. Not seen since." },
      { title: "COOKIE COTTAGE POS LOG  10:14 PM", text: "One large pretzel, no salt, for the chimp. Card on file: Halden Property Group. Order processed." },
      { title: "WORK ORDER", text: "Remove dead fish from the seating area. Replace the Wok & Roll sign. Do NOT open the service door under the escalator." },
    ],
    time: '10:25 PM',
    kind: 'mall',
    intro: 'The grills are still warm. Chairs are stacked on the tables.\nSomething moved behind the counter, and it was not you. Hack three terminals.',
    seed: 27,
    cols: 50,
    rows: 26,
    top: 5,
    bottom: 4,
    floor: 'tile',
    decor: 'foodcourt',
    theme: THEMES.fluorescent,
    terminals: 4,
    needed: 3,
    batteries: 3,
    lampStep: 11,
    speed: 1.12,
    stores: ['FASHION FORWARD', 'CINEMA 6', 'COOKIE COTTAGE', 'WOK & ROLL', 'TECH HUT', 'PHONE PARADISE', 'FRAME SHOP', 'TOY TOWN', 'NAILS & MORE'],
  },
  {
    name: 'THE STOCKROOM',
    logs: [
      { title: "MANIFEST  |  BRASSY TOYS", text: "40 units of CM-7 received. Returned from stores: 39. Units counted in this room: 40. Recount requested. Recount not done." },
      { title: "RECALL NOTICE  (INTERNAL)", text: "Returned units were reactivated for behavioural study. Do not ask who signed off on this." },
      { title: "COLD STORAGE TEMPERATURE LOG", text: "Unit CM-7 #22 registered body heat at 11:58 PM. The unit is in cold storage. The unit is not supposed to be in cold storage." },
      { title: "LOADING DOCK SCHEDULE", text: "Dock sealed 11:45 PM until further notice. Only exit is through the Facility access door. Good luck." },
    ],
    time: '11:50 PM',
    kind: 'mall',
    intro: 'Below the mall. Shelves reach the ceiling and the elevators are dead.\nThe loading dock door does not open from this side. Hack three terminals to open it.',
    seed: 41,
    cols: 40,
    rows: 22,
    top: 3,
    bottom: 3,
    floor: 'concrete',
    decor: 'stockroom',
    theme: THEMES.cold,
    terminals: 4,
    needed: 3,
    batteries: 3,
    lampStep: 15,
    speed: 1.2,
    stores: ['RECEIVING', 'STOCK OFFICE', 'MAINTENANCE', 'SECURITY', 'FREIGHT', 'COLD STORAGE'],
  },
  {
    name: 'THE GRAND MALL',
    logs: [
      { title: "BOARD MINUTES", text: "'Night Mode raised evening footfall by 31 percent.' Motion to keep the chimp running after nine. Carried." },
      { title: "ENGINEERING NOTE", text: "The unit learns from the people it hunts. Every chase makes it faster. We have not told the board about the speed curve." },
      { title: "SECURITY CAMERA LOG  |  FEED 14", text: "A man walks backward toward the fountain, clapping. Timestamp 12:05 AM. The same man is on Feed 9, in the Food Court, at the same moment." },
      { title: "FOUNTAIN SERVICE REPORT", text: "Water in basin 3 is warm. Basin 3 has no pump installed. Something has been splashing in it all night." },
      { title: "JEWEL BOX POINT OF SALE  12:19 AM", text: "Customer bought a gold cymbal, paid in cash. Customer does not appear on the camera for that aisle." },
      { title: "SEALED MEMO", text: "Staff who stop moving are reassigned. Staff who keep moving are fine. Do not record this memo." },
    ],
    time: '12:30 AM',
    kind: 'mall',
    intro: 'The biggest atrium in the city, built to be heard from every store.\nThree fountains are dry. Something is still splashing in them. Hack four of six terminals.',
    seed: 53,
    cols: 72,
    rows: 36,
    top: 5,
    bottom: 4,
    floor: 'marble',
    decor: 'grand',
    theme: THEMES.dusk,
    terminals: 6,
    needed: 4,
    batteries: 4,
    lampStep: 10,
    speed: 1.22,
    stores: ['NORTH WING', 'SPORTS DEPOT', 'BOOK NOOK', 'JEWEL BOX', 'BAGEL BROS', 'VIDEO RENTAL', 'ICE CREAM ISLAND', 'SHOE CITY', 'TEA HOUSE'],
  },
  {
    name: 'THE PARKING GARAGE',
    logs: [
      { title: "PARKING TICKET  |  LEVEL 3", text: "Vehicle entered 9:14 PM. Exit not recorded. Owner: check the windscreen." },
      { title: "ATTENDANT NOTE", text: "Car #4 has been running with its lights on since Tuesday. Battery is fine. Nobody is inside. The radio is tuned to a cymbal crash." },
      { title: "PA ANNOUNCEMENT  (RECORDED)", text: "Please do not take the stairs to the surface after 1 AM. The chimp is not permitted above ground. We keep it in the dark." },
      { title: "LOST PROPERTY TAG", text: "One keycard, one shoe, one toy monkey hand. Tagged DO NOT RETURN." },
      { title: "INSPECTION REPORT  |  RAMP GATE", text: "Gate motor disabled by Halden remote. The remote was last logged in the Facility. Do not wait for it to be returned." },
    ],
    time: '2:05 AM',
    kind: 'garage',
    intro: 'Level three of the lot. Your car is still parked somewhere down here, windows fogged from the inside.\nThe exit ramp is chained shut. Hack three terminals on the walls to release it.',
    seed: 79,
    cols: 60,
    rows: 26,
    floor: 'concrete',
    theme: THEMES.sodium,
    terminals: 5,
    needed: 3,
    batteries: 3,
    lampStep: 8,
    speed: 1.15,
  },
  {
    name: 'THE OFFICE FLOOR',
    logs: [
      { title: "NIGHT OPS MONITOR  |  DESK 4", text: "UNIT CM-7. CHASE SESSION 212. SUBJECT: IN BUILDING. Subject has been logged as Night Crew since 9:14 PM." },
      { title: "HR FILE  (RETURNED TO SENDER)", text: "'Subject was on site during the Stockroom incident. Subject has not signed out. Subject has been assigned a locker.'" },
      { title: "MEETING ROOM WHITEBOARD", text: "Q3 goal: a monkey that can find anyone, anywhere. Someone has added in pen: and make them clap back." },
      { title: "BREAK ROOM FRIDGE", text: "A lunch box with your name on it. The date on the label is tomorrow." },
      { title: "LOBBY ACCESS LOG  |  2:38 AM", text: "Door opened from the inside. Badge used: yours. You are still in the building." },
    ],
    time: '2:40 AM',
    kind: 'office',
    intro: 'Upstairs from the mall, the night shift left mid-task. The coffee is still warm and the badge readers are dead.\nHack three terminals in the offices to release the lobby door at the end of the hall.',
    seed: 91,
    cols: 56,
    rows: 29,
    floor: 'tile',
    theme: THEMES.office,
    terminals: 5,
    needed: 3,
    batteries: 3,
    speed: 1.18,
  },
  {
    name: 'THE FACILITY',
    logs: [
      { title: "FACILITY ACCESS LOG  |  CHAMBER 1", text: "Origin of Night Mode. The first unit was built to keep a child company. It was switched on the night the mall closed for good." },
      { title: "TEST SUBJECT RECORDS", text: "Unit CM-7 has learned the shape of the people it hunts. Recommendation: do not let them get away a second time." },
      { title: "BLUEPRINT FRAGMENT", text: "The mall was built over this site in 1979. The first Cymbal Chimp was a safety demonstrator for the children's play area. The play area is under your feet." },
      { title: "LAST ENTRY  |  HANDWRITTEN", text: "If you are reading this, it is still listening. Do not clap." },
      { title: "CONTROL ROOM  |  EXIT OVERRIDE", text: "Exit override confirmed. The gate is released from this room. Whatever is following you will know it too." },
    ],
    time: '1:15 AM',
    kind: 'facility',
    intro: 'Under the mall is a corridor that was never on any map. Every door was sealed by someone who expected to come back.\nHack four terminals to open the sealed exit. Do not stop moving.',
    seed: 67,
    cols: 60,
    rows: 34,
    rooms: 14,
    floor: 'metal',
    theme: THEMES.emergency,
    terminals: 5,
    needed: 4,
    batteries: 4,
    speed: 1.22,
    hackNoise: 240, // the facility's walls swallow sound: less hacking noise carries
  },
];

const SOLID = new Set(['#', 'S', 'L', 'T', 'P', 'F', 'M', 'C', 'E', 'G', 'Q', 'B', 'X', 'x', 'K']);
const DIRS4 = [[1, 0], [-1, 0], [0, 1], [0, -1]];
// Store interiors cycle through these so neighbouring shops look different
const FILLS = ['shelves', 'counter', 'mannequins', 'tables', 'shelves'];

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

function shuffle(arr, rnd) {
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(rnd() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
}

function reachable(g, start) {
  const H = g.length;
  const W = g[0].length;
  const seen = new Set([start.c + ',' + start.r]);
  const queue = [start];
  while (queue.length) {
    const { c, r } = queue.pop();
    for (const [dc, dr] of DIRS4) {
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

// Shared tail for every level: spawns, batteries, and the reachability checks.
function finish(def, g, o) {
  const H = g.length;
  const W = g[0].length;
  const { rnd, player, monkey, gate, terminals, lights, signs } = o;
  g[player.r][player.c] = '.';
  g[monkey.r][monkey.c] = '.';

  // Battery packs on random floor cells, spread apart
  const cand = [];
  for (let r = 1; r < H - 1; r++) {
    for (let c = 1; c < W - 1; c++) {
      if (g[r][c] === '.' && Math.max(Math.abs(c - player.c), Math.abs(r - player.r)) > 4) cand.push({ c, r });
    }
  }
  shuffle(cand, rnd);
  const batteries = [];
  for (const p of cand) {
    if (batteries.length >= def.batteries) break;
    if (batteries.every((q) => Math.max(Math.abs(q.c - p.c), Math.abs(q.r - p.r)) >= 4)) batteries.push(p);
  }

  if (batteries.length < def.batteries || terminals.length < def.terminals) return null;
  const seen = reachable(g, player);
  const ok = (p) => seen.has(p.c + ',' + p.r);
  if (!batteries.every(ok) || !ok(monkey) || !ok({ c: gate.c - 1, r: gate.r })) return null;
  // Each terminal needs a walkable side the player can stand on
  if (!terminals.every((t) => DIRS4.some(([dc, dr]) => ok({ c: t.c + dc, r: t.r + dr })))) return null;

  return {
    name: def.name,
    time: def.time,
    intro: def.intro,
    kind: def.kind,
    floor: def.floor,
    W,
    H,
    grid: g.map((row) => row.join('')),
    signs,
    signColors: o.signColors || {},
    theme: def.theme,
    hackNoise: def.hackNoise || 360,
    player,
    monkey,
    terminals,
    batteries,
    gate,
    lights,
    speed: def.speed,
    needed: def.needed,
    logs: def.logs || [],
  };
}

// ------------------------------------------------------------------
// MALL
// ------------------------------------------------------------------
function generateMall(def, rnd) {
  const W = def.cols;
  const H = def.rows;
  const g = Array.from({ length: H }, () => Array(W).fill('#'));
  const signs = {};
  const signColors = {};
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
    signColors[sign] = def.theme.signs[(storeNo - 1) % def.theme.signs.length];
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
    const fill = FILLS[storeNo % FILLS.length];
    const backCols = [];
    for (let c = x0 + 1; c <= x0 + 7; c++) if (c !== cx) backCols.push(c);
    backCols.forEach((c, i) => {
      if (fill === 'shelves') g[far][c] = 'S';
      else if (fill === 'counter') g[far][c] = 'C';
      else if (fill === 'mannequins' && i % 2 === 0) g[far][c] = 'M';
    });
    if (fill === 'tables') {
      g[mid][x0 + 2] = 'T';
      g[mid][x0 + 6] = 'T';
    }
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
  // Place a w x h cluster (planter, kiosk, bench...) on open floor, up to n times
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
  // Security terminals on open floor with a walkable side, spread apart
  const terminals = [];
  const scatterTerminals = (n) => {
    for (let tries = 0; tries < 1000 && terminals.length < n; tries++) {
      const p = randCell();
      if (!decorOK(p.c, p.r)) continue;
      if (terminals.some((q) => Math.max(Math.abs(q.c - p.c), Math.abs(q.r - p.r)) < 7)) continue;
      if (!DIRS4.some(([dc, dr]) => g[p.r + dr][p.c + dc] === '.')) continue;
      g[p.r][p.c] = 'X';
      terminals.push({ c: p.c, r: p.r });
    }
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
    clusters('T', 2, 2, 4); // tables
    clusters('B', 2, 1, 4); // benches
    scatter('M', 4);
  } else if (def.decor === 'foodcourt') {
    clusters('T', 2, 2, 11); // food court tables
    clusters('C', 3, 1, 6); // counters
    clusters('B', 2, 1, 4); // benches
    clusters('P', 2, 2, 4); // planters
    block('F', cx - 1, midR - 1, 3, 3); // small fountain
    columns([concT + 2, concB - 2]);
    clusters('P', 2, 2, 9);
    clusters('P', 1, 1, 6);
    scatter('M', 4);
  } else if (def.decor === 'grand') {
    block('F', cx - 2, midR - 2, 4, 4); // centre fountain
    block('F', Math.floor(W * 0.25) - 1, midR - 1, 2, 2); // side fountains
    block('F', Math.floor(W * 0.75) - 1, midR - 1, 2, 2);
    block('E', 8, concT + 2, 2, 1);
    block('E', W - 12, concB - 2, 2, 1);
    columns([concT + 3, concB - 3]);
    clusters('P', 2, 2, 22);
    clusters('C', 3, 1, 8);
    clusters('B', 2, 1, 10);
    clusters('T', 2, 2, 8);
    clusters('Q', 1, 1, 12);
    clusters('P', 1, 1, 14);
    scatter('M', 6);
  } else {
    // stockroom: shelf aisles
    for (let r = concT + 2; r <= concB - 2; r += 3) {
      for (let c = 7; c <= W - 10; c++) if (c % 6 !== 0) put('S', c, r);
    }
    columns([concB - 2, concT + 2]);
    clusters('P', 2, 1, 8); // dead plants in the storage aisles
    clusters('P', 1, 1, 5);
    clusters('Q', 1, 1, 4);
    scatter('L', 6);
  }

  scatterTerminals(def.terminals);

  // Store fronts light up, plus a line of ceiling lights down the middle of the concourse
  const lights = [...storeLamps];
  for (let c = def.lampStep; c < W - 4; c += def.lampStep) {
    if (g[midR][c] === '.') lights.push({ c, r: midR });
  }

  return finish(def, g, {
    rnd,
    player: { c: 2, r: midR },
    monkey: { c: Math.floor(W * 0.7), r: concB - 1 },
    gate: { c: W - 1, r: midR },
    terminals,
    lights,
    signs,
    signColors,
  });
}

// ------------------------------------------------------------------
// FACILITY (rooms and corridors)
// ------------------------------------------------------------------
function generateFacility(def, rnd) {
  const W = def.cols;
  const H = def.rows;
  const g = Array.from({ length: H }, () => Array(W).fill('#'));

  // Rooms: random rectangles that keep a gap from each other
  const rooms = [];
  for (let tries = 0; tries < 600 && rooms.length < def.rooms; tries++) {
    const w = 5 + Math.floor(rnd() * 5);
    const h = 4 + Math.floor(rnd() * 4);
    const x = 2 + Math.floor(rnd() * (W - w - 4));
    const y = 2 + Math.floor(rnd() * (H - h - 4));
    const apart = rooms.every((q) => x > q.x + q.w + 2 || q.x > x + w + 2 || y > q.y + q.h + 2 || q.y > y + h + 2);
    if (apart) rooms.push({ x, y, w, h });
  }
  if (rooms.length < 6) return null;
  rooms.sort((a, b) => a.x - b.x);

  const center = (q) => ({ c: q.x + (q.w >> 1), r: q.y + (q.h >> 1) });
  for (const q of rooms) {
    for (let r = q.y; r < q.y + q.h; r++) for (let c = q.x; c < q.x + q.w; c++) g[r][c] = '.';
  }
  // L-shaped corridors: a chain through every room, plus a few loops
  const link = (a, b) => {
    const A = center(a);
    const B = center(b);
    for (let c = Math.min(A.c, B.c); c <= Math.max(A.c, B.c); c++) g[A.r][c] = '.';
    for (let r = Math.min(A.r, B.r); r <= Math.max(A.r, B.r); r++) g[r][B.c] = '.';
  };
  for (let i = 0; i + 1 < rooms.length; i++) link(rooms[i], rooms[i + 1]);
  for (let i = 0; i + 2 < rooms.length; i++) if (rnd() < 0.35) link(rooms[i], rooms[i + 2]);

  // Spawn in the leftmost room, gate on the east wall of the furthest room, monkey in the middle
  const spawnRoom = rooms[0];
  const gateRoom = rooms.reduce((a, b) => (b.x + b.w > a.x + a.w ? b : a));
  const monkeyRoom = rooms[Math.floor(rooms.length * 0.6)];
  const gate = { c: gateRoom.x + gateRoom.w, r: gateRoom.y + (gateRoom.h >> 1) };
  if (gateRoom === spawnRoom || g[gate.r][gate.c] !== '#') return null;
  g[gate.r][gate.c] = 'G';

  // Furniture: desks, shelves and lockers. Centre rows and columns stay clear for corridors.
  const lights = [];
  for (const q of rooms) {
    const cc = center(q);
    if (q !== spawnRoom && q !== gateRoom) {
      const n = 1 + Math.floor(rnd() * 3);
      for (let i = 0; i < n; i++) {
        const c = q.x + 1 + Math.floor(rnd() * (q.w - 2));
        const r = q.y + 1 + Math.floor(rnd() * (q.h - 2));
        if (c === cc.c || r === cc.r || g[r][c] !== '.') continue;
        const roll = rnd();
        if (roll < 0.4 && c + 1 < q.x + q.w - 1 && g[r][c + 1] === '.' && c + 1 !== cc.c) {
          g[r][c] = 'C';
          g[r][c + 1] = 'C';
        } else if (roll < 0.7) {
          g[r][c] = 'S';
        } else {
          g[r][c] = 'L';
        }
      }
    }
    if (rnd() < 0.7) lights.push({ c: cc.c, r: cc.r });
  }

  // Terminals against the north or south wall of the middle rooms
  const terminals = [];
  const mids = rooms.slice(1, -1);
  shuffle(mids, rnd);
  for (const q of mids) {
    if (terminals.length >= def.terminals) break;
    const cc = center(q);
    for (const row of [q.y, q.y + q.h - 1]) {
      const inward = row === q.y ? 1 : -1;
      const c = q.x + 1 + Math.floor(rnd() * (q.w - 2));
      if (c === cc.c || g[row][c] !== '.' || g[row + inward][c] !== '.') continue;
      g[row][c] = 'X';
      terminals.push({ c, r: row });
      break;
    }
  }

  return finish(def, g, {
    rnd,
    player: center(spawnRoom),
    monkey: center(monkeyRoom),
    gate,
    terminals,
    lights,
    signs: {},
  });
}

// ------------------------------------------------------------------
// GARAGE: parking bays between driving aisles, with pillars and parked cars
// ------------------------------------------------------------------
const at = (g, c, r) => (r >= 0 && r < g.length && c >= 0 && c < g[0].length ? g[r][c] : '#');

// Pick up to n terminal spots from candidates, spread apart, each with a walkable side
function placeTerminals(g, n, rnd, cands, spacing) {
  shuffle(cands, rnd);
  const out = [];
  for (const p of cands) {
    if (out.length >= n) break;
    if (out.some((q) => Math.max(Math.abs(q.c - p.c), Math.abs(q.r - p.r)) < spacing)) continue;
    if (!DIRS4.some(([dc, dr]) => at(g, p.c + dc, p.r + dr) === '.')) continue;
    g[p.r][p.c] = 'X';
    out.push({ c: p.c, r: p.r });
  }
  return out;
}

function generateGarage(def, rnd) {
  const W = def.cols;
  const H = def.rows;
  const g = Array.from({ length: H }, () => Array(W).fill('#'));
  for (let r = 1; r < H - 1; r++) for (let c = 1; c < W - 1; c++) g[r][c] = '.';

  // Driving aisles run east-west in pairs of rows; parking bays fill the rows between them
  const aisleRows = new Set([3, 4, 11, 12, 19, 20]);
  const beside = (r) => aisleRows.has(r - 1) || aisleRows.has(r + 1);
  // Clear lanes: the walls at each end, and a centre lane linking the aisles
  const lanes = new Set([1, 2, Math.floor(W / 2), W - 3, W - 2]);
  for (let r = 1; r < H - 1; r++) {
    if (aisleRows.has(r)) continue;
    for (let c = 3; c < W - 3; c++) {
      if (lanes.has(c)) continue;
      if (beside(r)) {
        // Cars nose-in along the aisles
        if (rnd() < 0.55) g[r][c] = 'K';
      } else if (c % 8 === 4) {
        g[r][c] = 'Q'; // concrete pillars in the middle of the bays
      } else if (rnd() < 0.2) {
        g[r][c] = 'K';
      }
    }
  }

  // Terminals sit on the north and south walls, like wall-mounted kiosks
  const cands = [];
  for (let c = 3; c < W - 3; c++) {
    if (at(g, c, 1) === '.') cands.push({ c, r: 0 });
    if (at(g, c, H - 2) === '.') cands.push({ c, r: H - 1 });
  }
  const terminals = placeTerminals(g, def.terminals, rnd, cands, 7);

  // Exit ramp gate on the east wall, at the end of the top aisle
  const gateRow = 3;
  g[gateRow][W - 1] = 'G';

  // Sodium lamps along each aisle
  const lights = [];
  for (const r of [3, 7, 11, 15, 19, 23]) {
    for (let c = 6; c < W - 6; c += def.lampStep) if (g[r][c] === '.') lights.push({ c, r });
  }

  return finish(def, g, {
    rnd,
    player: { c: 2, r: gateRow },
    monkey: { c: Math.floor(W * 0.6), r: 19 },
    gate: { c: W - 1, r: gateRow },
    terminals,
    lights,
    signs: {},
  });
}

// ------------------------------------------------------------------
// OFFICE: a corridor with offices along both sides, each with a door onto it
// ------------------------------------------------------------------
function generateOffice(def, rnd) {
  const W = def.cols;
  const H = def.rows;
  const g = Array.from({ length: H }, () => Array(W).fill('#'));
  const CORR_T = 13;
  const CORR_B = 15;
  const NORTH = { r0: 1, r1: 11, door: 12 };
  const SOUTH = { r0: 17, r1: 27, door: 16 };

  for (let r = CORR_T; r <= CORR_B; r++) for (let c = 1; c <= W - 2; c++) g[r][c] = '.';

  // Office walls every 9 columns; each office is 8 wide with a door in the middle of its corridor wall
  const rooms = [];
  for (let k = 0; 1 + 9 * k + 9 <= W - 1; k++) {
    const a = 1 + 9 * k;
    for (const blk of [NORTH, SOUTH]) {
      for (let r = blk.r0; r <= blk.r1; r++) for (let c = a + 1; c <= a + 8; c++) g[r][c] = '.';
      g[blk.door][a + 4] = '.';
      rooms.push({ a, c0: a + 1, blk });
    }
  }

  // Furniture. The column under each door (c0 + 3) always stays clear.
  const put = (ch, c, r) => {
    if (g[r][c] === '.') g[r][c] = ch;
  };
  const lights = [];
  for (const room of rooms) {
    const { c0, blk } = room;
    const r0 = blk.r0;
    const v = Math.floor(rnd() * 3);
    if (v === 0) {
      // Desk pod: four desks and a filing cabinet
      for (const r of [r0 + 2, r0 + 6]) {
        put('C', c0 + 1, r); put('C', c0 + 2, r);
        put('C', c0 + 5, r); put('C', c0 + 6, r);
      }
      put('S', c0 + 7, r0 + 1);
    } else if (v === 1) {
      // Meeting room: a 2x2 table and a plant
      for (const r of [r0 + 3, r0 + 4]) { put('T', c0 + 5, r); put('T', c0 + 6, r); }
      put('P', c0 + 7, r0 + 7);
    } else {
      // Break room: lockers, a counter and a plant
      for (const r of [r0 + 1, r0 + 2, r0 + 3]) put('L', c0, r);
      put('C', c0 + 5, r0 + 1); put('C', c0 + 6, r0 + 1);
      put('P', c0 + 7, r0 + 7);
    }
    lights.push({ c: c0 + 3, r: r0 + 5 });
  }
  for (let c = 4; c < W - 3; c += 6) lights.push({ c, r: 14 });

  // Terminals on the back wall of each office (the row against the outer wall)
  const cands = [];
  for (const room of rooms) {
    const { c0, blk } = room;
    const row = blk === NORTH ? blk.r0 : blk.r1;
    for (let c = c0; c < c0 + 8; c++) if (c !== c0 + 3 && g[row][c] === '.') cands.push({ c, r: row });
  }
  const terminals = placeTerminals(g, def.terminals, rnd, cands, 9);

  // Lobby door at the east end of the corridor
  const gateRow = 14;
  g[gateRow][W - 1] = 'G';

  return finish(def, g, {
    rnd,
    player: { c: 2, r: gateRow },
    monkey: { c: 33, r: 22 },
    gate: { c: W - 1, r: gateRow },
    terminals,
    lights,
    signs: {},
  });
}

function generate(def, seed) {
  const rnd = mulberry32(seed);
  if (def.kind === 'facility') return generateFacility(def, rnd);
  if (def.kind === 'garage') return generateGarage(def, rnd);
  if (def.kind === 'office') return generateOffice(def, rnd);
  return generateMall(def, rnd);
}

function buildLevel(def) {
  for (let attempt = 0; attempt < 120; attempt++) {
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
