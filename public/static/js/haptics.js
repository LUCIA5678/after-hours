// Haptics: phone vibration (navigator.vibrate) and gamepad rumble (dual-rumble).
// Everything is feature-detected, and failures are silent.

const clamp01 = (v) => Math.max(0, Math.min(1, v));

function vibrate(pattern) {
  if (typeof navigator === 'undefined' || !navigator.vibrate) return;
  try {
    navigator.vibrate(pattern);
  } catch (e) {
    // Some browsers block vibration until the user has interacted; ignore
  }
}

function rumble(strong, weak, ms) {
  if (typeof navigator === 'undefined' || !navigator.getGamepads) return;
  let pads;
  try {
    pads = navigator.getGamepads();
  } catch (e) {
    return;
  }
  for (const gp of pads || []) {
    const act = gp && gp.vibrationActuator;
    if (act && act.playEffect) {
      act
        .playEffect('dual-rumble', {
          startDelay: 0,
          duration: ms,
          strongMagnitude: clamp01(strong),
          weakMagnitude: clamp01(weak),
        })
        .catch(() => {});
    }
  }
}

// One function per game event. Patterns are in milliseconds, on, off, on...
export const haptic = {
  tick() {
    vibrate(6);
    rumble(0, 0.15, 40);
  },
  pickup() {
    vibrate(20);
    rumble(0.1, 0.3, 80);
  },
  hackDone() {
    vibrate([30, 60, 30]);
    rumble(0.3, 0.5, 200);
  },
  gate() {
    vibrate([60, 80, 60, 80, 140]);
    rumble(0.6, 0.6, 700);
  },
  hide() {
    vibrate(14);
    rumble(0.1, 0.1, 60);
  },
  // Cymbal clash: a sharp hit, heavier when it is hunting
  clap(chasing) {
    vibrate(chasing ? [40, 30, 40] : 12);
    rumble(chasing ? 0.3 : 0.08, chasing ? 0.45 : 0.1, chasing ? 180 : 90);
  },
  // Heartbeat, strength 0..1
  heart(strength) {
    const s = clamp01(strength);
    vibrate([Math.round(18 + 40 * s), 110, Math.round(24 + 50 * s)]);
    rumble(0.5 * s, 0.2 * s, 120);
  },
  // Steady low rumble that grows as it gets close
  threat(level) {
    const s = clamp01(level);
    vibrate(Math.round(10 + 30 * s));
    rumble(0.05 + 0.25 * s, 0.1 + 0.3 * s, 520);
  },
  spotted() {
    vibrate([120, 80, 120]);
    rumble(0.8, 0.6, 350);
  },
  lunge() {
    vibrate([180, 60, 240]);
    rumble(1, 0.8, 500);
  },
  peek() {
    vibrate(90);
    rumble(0.5, 0.4, 250);
  },
  catchHit() {
    vibrate([400, 100, 400, 100, 700]);
    rumble(1, 1, 2600);
  },
};
