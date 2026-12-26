// Watches the frame rate and picks how sharp to draw. It gives up pixels when that helps, and takes them back when it can.

const WINDOW = 700; // milliseconds in one reading
export const LEAST = 0.55;

/**
 * Returns a function to call each frame with the time. It answers true when `stats.scale` has changed.
 * Below 40 frames a second with no pixels left to give, or below 28 when fewer pixels do not help, it sets `stats.struggling`.
 */
export function makePacer(stats) {
  const lowest = LEAST * 1.05;
  let start = null, last = 0, frames = 0, slow = 0, fine = 0, patience = 6, trial = null, rest = 0;
  const begin = (now) => { start = last = now; frames = 0; };
  return (now) => {
    // A long gap means a hidden tab or a pause, which says nothing about this machine.
    if (start === null || now - last > 250 || now < last) { begin(now); slow = 0; return false; }
    last = now; frames++;
    if (now - start < WINDOW) return false;
    const fps = frames * 1000 / (now - start), before = stats.scale;
    stats.fps = Math.round(fps); begin(now);
    if (trial) { // was it worth it?
      const { from, fps: old, settle } = trial;
      if (settle) { trial.settle--; return false; }
      trial = null;
      if (stats.scale < from && fps < old * 1.07) { stats.scale = from; rest = 40; slow = 0; if (fps < 28) stats.struggling = true; return true; } // no: something else sets the pace
      if (stats.scale > from && fps < 52) { stats.scale = from; patience = Math.min(patience * 2, 90); fine = 0; return true; } // too much: go back, and wait longer next time
    }
    if (rest > 0) { rest--; return false; }
    slow = fps < 50 ? slow + 1 : 0; fine = fps > 56 ? fine + 1 : 0;
    if (slow >= 3 && stats.scale > lowest) stats.scale = Math.max(stats.scale * 0.82, LEAST);
    else if (fine >= patience && stats.scale < 1) stats.scale = Math.min(stats.scale / 0.82, 1);
    if (slow >= 3 && fps < 40 && stats.scale <= lowest) stats.struggling = true;
    if (stats.scale === before) return false;
    slow = fine = 0; trial = { from: before, fps, settle: 1 };
    return true;
  };
}
