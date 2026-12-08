// Procedural audio. No sound files: everything is synthesized with Web Audio.
// Every sound goes through one bus that feeds a long convolution reverb, so hits ring
// down an empty hall. Positional sounds use a stereo panner (pan -1 left .. +1 right).

let A = null;

// Music and drone for the current level. Set by setTheme() when a level loads.
let theme = { drone: 41, cutoff: 170, scale: [440, 523.25, 587.33, 659.25, 783.99, 880] };

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

function impulse(ac, secs, decay) {
  const len = Math.floor(ac.sampleRate * secs);
  const buf = ac.createBuffer(2, len, ac.sampleRate);
  for (let ch = 0; ch < 2; ch++) {
    const d = buf.getChannelData(ch);
    for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, decay);
  }
  return buf;
}

export function init() {
  if (A) {
    if (A.ac.state === 'suspended') A.ac.resume();
    return;
  }
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC) return;
  const ac = new AC();
  const master = ac.createGain();
  master.gain.value = 0.8;
  master.connect(ac.destination);

  // Shared bus: dry signal plus a long, dark reverb tail
  const bus = ac.createGain();
  bus.connect(master);
  const verb = ac.createConvolver();
  verb.buffer = impulse(ac, 2.8, 3.4);
  const wet = ac.createGain();
  wet.gain.value = 0.45;
  bus.connect(verb);
  verb.connect(wet);
  wet.connect(master);

  const buf = ac.createBuffer(1, ac.sampleRate * 2, ac.sampleRate);
  const data = buf.getChannelData(0);
  for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
  A = { ac, master, bus, noise: buf, drone: null };
  buildDrone();
}

// Layered drone: three detuned oscillators, a slow breathing LFO, and a dissonant layer
// that fades in with tension.
function buildDrone() {
  const { ac, bus } = A;
  const lp = ac.createBiquadFilter();
  lp.type = 'lowpass';
  lp.frequency.value = theme.cutoff;
  const g = ac.createGain();
  g.gain.value = 0.05;
  lp.connect(g);
  g.connect(bus);
  const oscs = [1, 1.05, 1.5].map((m, i) => {
    const o = ac.createOscillator();
    o.type = i === 2 ? 'triangle' : 'sawtooth';
    o.frequency.value = theme.drone * m;
    o.connect(lp);
    o.start();
    return o;
  });
  const dis = ac.createOscillator();
  dis.type = 'sine';
  dis.frequency.value = theme.drone * 1.414;
  const disG = ac.createGain();
  disG.gain.value = 0;
  dis.connect(disG);
  disG.connect(bus);
  dis.start();
  const lfo = ac.createOscillator();
  lfo.frequency.value = 0.07;
  const lfoG = ac.createGain();
  lfoG.gain.value = 0.015;
  lfo.connect(lfoG);
  lfoG.connect(g.gain);
  lfo.start();
  A.drone = { lp, g, oscs, dis, disG };
}

// Per-level sound: drone pitch, filter, and music scale
export function setTheme(t) {
  theme = { ...theme, drone: t.drone, cutoff: t.cutoff, scale: t.scale };
  if (!A || !A.drone) return;
  const now = A.ac.currentTime;
  const D = A.drone;
  [1, 1.05, 1.5].forEach((m, i) => D.oscs[i].frequency.setTargetAtTime(theme.drone * m, now, 0.8));
  D.dis.frequency.setTargetAtTime(theme.drone * 1.414, now, 0.8);
  D.lp.frequency.setTargetAtTime(theme.cutoff, now, 0.8);
}

// x: 0 calm .. 1 hunted. Opens the filter, swells the drone, adds a tritone
export function setTension(x) {
  if (!A || !A.drone) return;
  const k = clamp(x, 0, 1);
  const now = A.ac.currentTime;
  const D = A.drone;
  D.lp.frequency.setTargetAtTime(theme.cutoff + k * 420, now, 0.4);
  D.g.gain.setTargetAtTime(0.05 + k * 0.06, now, 0.4);
  D.disG.gain.setTargetAtTime(k * 0.03, now, 0.4);
}

// Routes a node to the bus, through a stereo panner when a pan is given
function route(node, pan) {
  const { ac, bus } = A;
  if (pan !== undefined && ac.createStereoPanner) {
    const p = ac.createStereoPanner();
    p.pan.value = clamp(pan, -1, 1);
    node.connect(p);
    p.connect(bus);
  } else {
    node.connect(bus);
  }
}

function noiseHit(time, dur, freq, q, vol, type, pan) {
  const { ac, noise } = A;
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
  route(g, pan);
  src.start(time, Math.random(), dur + 0.05);
}

function tone(time, freq, dur, vol, type, glideTo, pan) {
  const { ac } = A;
  const o = ac.createOscillator();
  o.type = type || 'sine';
  o.frequency.setValueAtTime(freq, time);
  if (glideTo > 0) o.frequency.exponentialRampToValueAtTime(glideTo, time + dur);
  const g = ac.createGain();
  g.gain.setValueAtTime(0.0001, time);
  g.gain.exponentialRampToValueAtTime(Math.max(vol, 0.0001), time + 0.01);
  g.gain.exponentialRampToValueAtTime(0.0001, time + dur);
  o.connect(g);
  route(g, pan);
  o.start(time);
  o.stop(time + dur + 0.05);
}

const now = (delay) => A.ac.currentTime + (delay || 0);

// The cymbal clash. Louder and longer when it is hunting.
export function clang(vol, far, delay, pan) {
  if (!A) return;
  const t = now(delay);
  const v = (vol || 1) * (far ? 0.3 : 1);
  noiseHit(t, 1.1, 5200, 3, v * 0.9, undefined, pan);
  noiseHit(t, 0.6, 2600, 1.5, v * 0.5, undefined, pan);
  tone(t, 1800, 0.7, v * 0.12, 'sine', null, pan);
  tone(t, 3300, 0.45, v * 0.08, 'triangle', null, pan);
}

export function thump(vol, delay, pan) {
  if (!A) return;
  tone(now(delay), 72, 0.4, vol || 0.5, 'sine', 35, pan);
}

export function heartbeat(fast) {
  if (!A) return;
  const t = now();
  tone(t, 60, 0.16, fast ? 0.55 : 0.34, 'sine', 35);
  tone(t + (fast ? 0.2 : 0.25), 55, 0.16, fast ? 0.42 : 0.26, 'sine', 30);
}

export function footstep(running, pan) {
  if (!A) return;
  noiseHit(now(), 0.08, 600, 1, running ? 0.1 : 0.05, 'lowpass', pan);
}

// The monkey's heavy feet: a thud, a drag, and a scrape. Panned to where it is.
export function monkeyStep(vol, pan, chase) {
  if (!A) return;
  const t = now();
  const v = clamp(vol, 0, 1);
  noiseHit(t, chase ? 0.16 : 0.22, 260, 0.9, 0.35 * v + 0.02, 'lowpass', pan);
  tone(t, chase ? 70 : 55, 0.28, 0.35 * v, 'sine', 30, pan);
  noiseHit(t + 0.12, 0.12, 1600, 2, 0.08 * v, 'bandpass', pan);
}

// Its breathing, a slow swell of filtered noise
export function breath(vol) {
  if (!A) return;
  const t = now();
  const { ac, noise } = A;
  const src = ac.createBufferSource();
  src.buffer = noise;
  const f = ac.createBiquadFilter();
  f.type = 'bandpass';
  f.frequency.value = 700;
  f.Q.value = 0.8;
  const g = ac.createGain();
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(Math.max(0.28 * clamp(vol, 0, 1), 0.0001), t + 0.5);
  g.gain.exponentialRampToValueAtTime(0.0001, t + 1.4);
  src.connect(f);
  f.connect(g);
  route(g);
  src.start(t, Math.random() * 1.5, 1.5);
}

// A whisper from the dark: chopped, moving formant noise, panned toward the monkey
export function whisper(pan, vol) {
  if (!A) return;
  const t = now();
  const { ac, noise } = A;
  const src = ac.createBufferSource();
  src.buffer = noise;
  const f = ac.createBiquadFilter();
  f.type = 'bandpass';
  f.Q.value = 6;
  f.frequency.setValueAtTime(800, t);
  f.frequency.linearRampToValueAtTime(2200, t + 1.6);
  f.frequency.linearRampToValueAtTime(900, t + 2.6);
  const peak = 0.2 * clamp(vol, 0.2, 1);
  const g = ac.createGain();
  g.gain.setValueAtTime(0.0001, t);
  for (let k = 0; k < 5; k++) {
    const s = t + 0.3 + k * 0.42;
    g.gain.exponentialRampToValueAtTime(peak, s + 0.08);
    g.gain.exponentialRampToValueAtTime(0.002, s + 0.3);
  }
  g.gain.exponentialRampToValueAtTime(0.0001, t + 2.8);
  src.connect(f);
  f.connect(g);
  route(g, pan);
  src.start(t, Math.random() * 1.5, 2.9);
}

// Old door hinge, used when the monkey peeks through a locker crack
export function creak(pan) {
  if (!A) return;
  const t = now();
  tone(t, 130, 1.1, 0.12, 'sawtooth', 62, pan);
  noiseHit(t + 0.2, 0.9, 420, 3, 0.12, 'bandpass', pan);
}

// Chord and noise burst when it notices you
export function stinger() {
  if (!A) return;
  const t = now();
  tone(t, 110, 1.8, 0.09, 'sawtooth', 55, -0.3);
  tone(t, 116.54, 1.8, 0.09, 'sawtooth', 58, 0.3);
  tone(t, 164.81, 1.8, 0.07, 'sawtooth', 82, 0);
  noiseHit(t, 0.9, 2000, 1.2, 0.5, 'highpass');
  clang(0.7, false, 0.05);
  thump(0.8, 0.02);
}

export function musicBox() {
  if (!A) return;
  const t = now(0.1);
  const scale = theme.scale;
  const n = 5 + Math.floor(Math.random() * 3);
  for (let i = 0; i < n; i++) {
    const f = scale[Math.floor(Math.random() * scale.length)] * (1 + (Math.random() - 0.5) * 0.02);
    tone(t + i * 0.42, f, 1.3, 0.035, 'triangle');
    tone(t + i * 0.42, f * 2, 0.6, 0.012, 'sine');
  }
}

export function crash() {
  if (!A) return;
  const t = now();
  noiseHit(t, 1.6, 900, 0.8, 0.45, 'lowpass');
  noiseHit(t + 0.3, 0.9, 2500, 2, 0.2);
}

// Jumpscare sting: a harsh burst, a sub hit and a high screech under a cymbal crash
export function jumpSting() {
  if (!A) return;
  const t = now();
  noiseHit(t, 0.6, 3000, 1, 0.8, 'highpass');
  tone(t, 90, 0.9, 0.8, 'sine', 30);
  tone(t, 1500, 0.5, 0.14, 'square', 600);
  thump(0.8, 0.02);
  clang(0.7, false, 0.05);
}

// Attack screech
export function screech() {
  if (!A) return;
  const t = now();
  noiseHit(t, 1.8, 2400, 4, 0.55, 'bandpass');
  tone(t, 1400, 1.4, 0.13, 'sawtooth', 300);
  tone(t + 0.05, 2100, 1.0, 0.08, 'square', 500);
  thump(1, 0.05);
}

// Keyboard clatter while hacking, panned to the terminal
export function keyClatter(pan) {
  if (!A) return;
  const t = now();
  for (let i = 0; i < 4; i++) {
    noiseHit(t + i * 0.055 + Math.random() * 0.02, 0.03, 3500 + Math.random() * 1500, 2, 0.12, 'highpass', pan);
  }
}

export function click() {
  if (!A) return;
  noiseHit(now(), 0.02, 2200, 2, 0.1, 'highpass');
}

export function pickup() {
  if (!A) return;
  const t = now();
  tone(t, 660, 0.25, 0.1, 'triangle', 990);
  tone(t + 0.12, 990, 0.3, 0.1, 'triangle', 1320);
}

export function terminalDone() {
  if (!A) return;
  const t = now();
  tone(t, 440, 0.15, 0.12, 'square');
  tone(t + 0.12, 880, 0.2, 0.12, 'square');
  tone(t + 0.26, 1320, 0.4, 0.1, 'sine');
  clang(0.4, false, 0.3);
}

// The exit gate grinds open with rattling chain, then a stinger
export function gateOpen() {
  if (!A) return;
  const t = now();
  noiseHit(t, 2.4, 300, 1, 0.5, 'lowpass');
  for (let i = 0; i < 9; i++) noiseHit(t + 0.1 * i, 0.05, 900, 3, 0.2);
  tone(t + 0.2, 180, 2.2, 0.08, 'sawtooth', 320);
  clang(0.9, false, 2.2);
}
