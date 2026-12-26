// PBR textures, made in code. Each one starts as a height map; its bumps, colour and roughness come from that.

import * as THREE from "three";

const hash = (x, y) => { let h = Math.imul(x, 374761393) ^ Math.imul(y, 668265263); h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 2 ** 32; };
const ease = (t) => t * t * (3 - 2 * t);
/** Smooth noise that repeats every `period`, so the texture tiles without a seam. */
function noise(x, y, period) {
  const xi = Math.floor(x), yi = Math.floor(y), u = ease(x - xi), v = ease(y - yi);
  const at = (i, j) => hash(((xi + i) % period + period) % period, ((yi + j) % period + period) % period);
  return (at(0, 0) * (1 - u) + at(1, 0) * u) * (1 - v) + (at(0, 1) * (1 - u) + at(1, 1) * u) * v;
}
const layers = (x, y, period, count) => {
  let sum = 0, size = 0.5;
  for (let i = 0; i < count; i++) { sum += noise(x * period, y * period, period) * size; period *= 2; size /= 2; }
  return sum / (1 - 2 ** -count);
};
/** Distance to the nearest crack: the border between scattered cells. */
function crack(x, y, period) {
  x *= period; y *= period;
  let first = 9, second = 9;
  for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) {
    const cx = Math.floor(x) + i, cy = Math.floor(y) + j, wx = ((cx % period) + period) % period, wy = ((cy % period) + period) % period;
    const d = Math.hypot(cx + hash(wx + 31, wy) - x, cy + hash(wx, wy + 57) - y);
    if (d < first) [first, second] = [d, first]; else if (d < second) second = d;
  }
  return second - first;
}

function surface({ size = 256, bump, height, colour, rough }) {
  const heights = new Float32Array(size * size);
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) heights[y * size + x] = height(x / size, y / size);
  const make = (space, paint) => {
    const data = new Uint8Array(size * size * 4);
    for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
      const [r, g, b] = paint(heights[y * size + x], x, y), i = (y * size + x) * 4;
      data[i] = r; data[i + 1] = g; data[i + 2] = b; data[i + 3] = 255;
    }
    const t = new THREE.DataTexture(data, size, size);
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter;
    t.generateMipmaps = true; t.anisotropy = 8; t.colorSpace = space; t.needsUpdate = true;
    return t;
  };
  const at = (x, y) => heights[((y + size) % size) * size + ((x + size) % size)];
  return {
    map: make(THREE.SRGBColorSpace, (h, x, y) => colour(h, x / size, y / size)),
    normalMap: make(THREE.NoColorSpace, (h, x, y) => {
      const nx = (at(x - 1, y) - at(x + 1, y)) * bump, ny = (at(x, y - 1) - at(x, y + 1)) * bump, l = Math.hypot(nx, ny, 1);
      return [(nx / l + 1) * 127.5, (ny / l + 1) * 127.5, (1 / l + 1) * 127.5];
    }),
    roughnessMap: make(THREE.NoColorSpace, (h, x, y) => { const v = rough(h, x / size, y / size) * 255; return [v, v, v]; }),
  };
}
const grey = (v) => [v, v, v];
const mix = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t);

export function makeSurfaces(christmas) {
  return {
    // Two mown stripes, light and dark.
    grass: surface({
      size: 512, bump: 5, height: (x, y) => layers(x, y, 32, 4),
      colour: (h, x, y) => mix(mix([22, 66, 34], [58, 120, 58], h), christmas ? [170, 195, 200] : [96, 128, 60], Math.max(layers(x, y, 6, 3) - 0.5, 0) * (christmas ? 0.9 : 0.6)).map((v) => v * (x < 0.5 ? 1.14 : 0.88)),
      rough: (h) => 0.75 + h * 0.25,
    }),
    // Dry, cracked clay.
    clay: surface({
      bump: 4, height: (x, y) => (1 - (1 - Math.min(crack(x, y, 9) * 16, 1)) * Math.max(layers(x, y, 4, 2) * 2 - 0.75, 0)) * 0.45 + layers(x, y, 16, 4) * 0.55,
      colour: (h, x, y) => mix([96, 74, 46], [214, 184, 132], Math.min(h * 1.15, 1)).map((v) => v * (0.9 + layers(x, y, 5, 3) * 0.2)),
      rough: (h) => 0.95 - h * 0.25,
    }),
    // Woven cloth. The colour comes from whoever wears it.
    cloth: surface({
      size: 128, bump: 1.6, height: (x, y) => { const u = x * 16, v = y * 16, over = (Math.floor(u) + Math.floor(v)) % 2; return Math.sin((over ? u : v) % 1 * Math.PI) * 0.8 + noise(x * 64, y * 64, 64) * 0.2; },
      colour: (h) => grey(196 + h * 59), rough: (h) => 0.98 - h * 0.18,
    }),
    // Willow, with the grain running along the bat.
    wood: surface({
      bump: 1.8, height: (x, y) => layers(x + Math.sin(y * Math.PI * 2) * 0.012, y / 16 - Math.floor(y / 16), 24, 3),
      colour: (h, x) => mix([168, 122, 70], [240, 208, 152], h * 0.7 + (Math.sin(x * Math.PI * 24) + 1) * 0.15), rough: (h) => 0.35 + h * 0.3,
    }),
    // Shiny red leather with a stitched seam round the middle.
    leather: surface({
      bump: 4, height: (x, y) => { const seam = Math.abs(y - 0.5); return seam < 0.05 ? 0.6 + (Math.sin(x * Math.PI * 80) > 0 && seam > 0.015 ? 0.4 : 0) : 0.45 + layers(x, y, 24, 3) * 0.16; },
      colour: (h, x, y) => (Math.abs(y - 0.5) < 0.05 && h > 0.9 ? [250, 244, 226] : mix([128, 12, 18], [206, 30, 36], h)), rough: (h, x, y) => (Math.abs(y - 0.5) < 0.05 ? 0.8 : 0.2 + h * 0.25),
    }),
  };
}
