// Every sound is made in the browser, so there is nothing to download.

let audio;
let on = true;

export const setSound = (value) => { on = value; };

/** Browsers only allow sound after a key press or tap. */
export function wakeSound() {
  audio ??= new (window.AudioContext || window.webkitAudioContext)();
  if (audio.state === "suspended") audio.resume();
}

function tone(frequency, start, length, volume, type = "sine") {
  const wave = audio.createOscillator();
  const gain = audio.createGain();
  wave.type = type;
  wave.frequency.value = frequency;
  gain.gain.setValueAtTime(volume, start);
  gain.gain.exponentialRampToValueAtTime(0.0001, start + length);
  wave.connect(gain).connect(audio.destination);
  wave.start(start);
  wave.stop(start + length);
}

function noise(length, volume, frequency, rise = 0.005) {
  const buffer = audio.createBuffer(1, audio.sampleRate * length, audio.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
  const source = audio.createBufferSource();
  const filter = audio.createBiquadFilter();
  const gain = audio.createGain();
  source.buffer = buffer;
  filter.type = "bandpass";
  filter.frequency.value = frequency;
  const now = audio.currentTime;
  gain.gain.setValueAtTime(0.0001, now);
  gain.gain.exponentialRampToValueAtTime(volume, now + rise);
  gain.gain.exponentialRampToValueAtTime(0.0001, now + length);
  source.connect(filter).connect(gain).connect(audio.destination);
  source.start();
}

const ready = () => on && audio;

export function playHit(runs) {
  if (!ready()) return;
  noise(0.09, 0.5 + runs * 0.06, 1500);
  tone(190, audio.currentTime, 0.1, 0.35, "triangle");
}
export const playCheer = (runs) => { if (ready()) noise(runs === 6 ? 2.2 : 1.3, runs === 6 ? 0.35 : 0.22, 900, 0.25); };
export function playOut() {
  if (!ready()) return;
  noise(0.12, 0.4, 2600);
  [330, 262, 196].forEach((f, i) => tone(f, audio.currentTime + 0.15 + i * 0.17, 0.3, 0.12, "triangle"));
}
/** A few notes for each new bowler: a skip, a gallop and a drum roll. */
export function playEntrance(kind) {
  if (!ready()) return;
  const notes = [[880, 0], [1175, 0.12], [1480, 0.24], [1175, 0.42]];
  const hooves = [[150, 0], [190, 0.09], [150, 0.28], [190, 0.37], [150, 0.56], [190, 0.65]];
  const boss = [[98, 0], [98, 0.3], [98, 0.6], [147, 0.75]];
  for (const [note, wait] of { spin: notes, pace: hooves, tricks: boss }[kind]) tone(note, audio.currentTime + wait, kind === "tricks" ? 0.4 : 0.14, kind === "spin" ? 0.1 : 0.3, kind === "spin" ? "sine" : "triangle");
}
/** "Jingle Bells" (James Pierpont, 1857), as sleigh-bell notes. */
export function playJingle() {
  if (!ready()) return;
  const E = 659, G = 784, C = 523, D = 587;
  let at = audio.currentTime + 0.1;
  for (const [note, beats] of [[E, 1], [E, 1], [E, 2], [E, 1], [E, 1], [E, 2], [E, 1], [G, 1], [C, 1.5], [D, 0.5], [E, 3]]) {
    tone(note * 2, at, 0.35, 0.09);
    tone(note * 4, at, 0.2, 0.03);
    at += beats * 0.17;
  }
}
