// Procedural audio. No sound files: everything is synthesized with Web Audio.
let A = null;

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

  const buf = ac.createBuffer(1, ac.sampleRate * 2, ac.sampleRate);
  const data = buf.getChannelData(0);
  for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
  A = { ac, master, noise: buf };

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
  const { ac, master, noise } = A;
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
  const { ac, master } = A;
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

const now = (delay) => A.ac.currentTime + (delay || 0);

export function clang(vol, far, delay) {
  if (!A) return;
  const t = now(delay);
  const v = (vol || 1) * (far ? 0.3 : 1);
  noiseHit(t, 0.9, 5200, 3, v * 0.9);
  noiseHit(t, 0.5, 2600, 1.5, v * 0.5);
  tone(t, 1800, 0.6, v * 0.12, 'sine');
  tone(t, 3300, 0.4, v * 0.08, 'triangle');
}

export function thump(vol, delay) {
  if (!A) return;
  tone(now(delay), 72, 0.35, vol || 0.5, 'sine', 35);
}

export function heartbeat(fast) {
  if (!A) return;
  const t = now();
  tone(t, 60, 0.15, fast ? 0.45 : 0.3, 'sine', 35);
  tone(t + (fast ? 0.2 : 0.25), 55, 0.15, fast ? 0.35 : 0.22, 'sine', 30);
}

export function footstep(running) {
  if (!A) return;
  noiseHit(now(), 0.08, 600, 1, running ? 0.1 : 0.05, 'lowpass');
}

export function musicBox() {
  if (!A) return;
  const t = now(0.1);
  const scale = [440, 523.25, 587.33, 659.25, 783.99, 880];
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
  noiseHit(t, 1.4, 900, 0.8, 0.45, 'lowpass');
  noiseHit(t + 0.3, 0.8, 2500, 2, 0.2);
}

// Jumpscare sting: harsh noise burst plus a low hit
export function jumpSting() {
  if (!A) return;
  const t = now();
  noiseHit(t, 0.5, 3000, 1, 0.7, 'highpass');
  tone(t, 90, 0.6, 0.7, 'sine', 40);
  clang(0.6, false, 0.05);
}

// Attack screech
export function screech() {
  if (!A) return;
  const t = now();
  noiseHit(t, 1.6, 2400, 4, 0.5, 'bandpass');
  tone(t, 1400, 1.2, 0.12, 'sawtooth', 300);
  tone(t + 0.05, 2100, 0.9, 0.07, 'square', 500);
}
