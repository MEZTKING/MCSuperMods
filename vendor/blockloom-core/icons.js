/* Blockloom icons and particles (U15) — DOM-free, deterministic, clean-room.
 *
 * - generateIcon({ shape, colour }): an 18 x 18 effect icon (drop, heart, star, flame, swirl)
 *   with a one-pixel dark outline, lit from the top left, on a see-through ground.
 * - generateParticle({ shape, colour, frames }): an 8 x 8 particle (spark, orb, puff, leaf) in
 *   `frames` frames (4 by default) stacked as a vertical strip, the way packs animate them.
 */
import { itemRamp } from './itemart.js';

export const ICON_ENGINE_VERSION = '1.0.0';
export const ICON_SHAPES = ['drop', 'heart', 'star', 'flame', 'swirl'];
export const PARTICLE_SHAPES = ['spark', 'orb', 'puff', 'leaf'];

const ICON_COLOURS = { drop: '#3a8fd0', heart: '#d0344a', star: '#f0c94f', flame: '#f08a30', swirl: '#9a6ad6' };
const PARTICLE_COLOURS = { spark: '#ffd860', orb: '#7ad04a', puff: '#d8d8d8', leaf: '#5a9a3a' };

const clamp = (v, min = 0, max = 1) => Math.min(max, Math.max(min, v));
const normalizeHex = (value) => {
  const hex = String(value || '').trim();
  return /^#[0-9a-f]{6}$/i.test(hex) ? hex.toLowerCase() : null;
};

function inPolygon(px, py, points) {
  let inside = false;
  for (let i = 0, j = points.length - 1; i < points.length; j = i++) {
    const [xi, yi] = points[i];
    const [xj, yj] = points[j];
    if ((yi > py) !== (yj > py) && px < ((xj - xi) * (py - yi)) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}

/* Shapes in a unit square (0..1), so one definition serves any size. */
const ICON_MASKS = {
  drop: (u, v) => {
    if (v < 0.5) return Math.abs(u - 0.5) <= (v - 0.08) * 0.75 && v >= 0.08;
    return (u - 0.5) ** 2 + ((v - 0.62) / 0.92) ** 2 <= 0.33 ** 2;
  },
  heart: (u, v) => {
    const x = (u - 0.5) * 2.5, y = (0.47 - v) * 2.7;
    return (x * x + y * y - 1) ** 3 - x * x * y * y * y <= 0;
  },
  star: (u, v) => {
    const points = [];
    for (let k = 0; k < 10; k++) {
      const a = -Math.PI / 2 + (k * Math.PI) / 5;
      const r = k % 2 === 0 ? 0.47 : 0.2;
      points.push([0.5 + Math.cos(a) * r, 0.53 + Math.sin(a) * r]);
    }
    return inPolygon(u, v, points);
  },
  flame: (u, v) => {
    const sway = Math.sin(v * 7) * 0.05;
    const width = v < 0.6 ? (v - 0.06) * 0.6 : 0.33 * Math.sqrt(Math.max(0, 1 - ((v - 0.68) / 0.27) ** 2));
    return v >= 0.06 && v <= 0.95 && Math.abs(u - 0.5 - sway) <= width;
  },
  swirl: (u, v) => {
    const x = u - 0.5, y = v - 0.5;
    const r = Math.hypot(x, y);
    if (r > 0.46 || r < 0.06) return false;
    const a = Math.atan2(y, x);
    const arm = ((a / (Math.PI * 2) + r * 2.2) % 0.5 + 0.5) % 0.5;
    return arm < 0.22;
  },
};

/* Fill a mask, light it from the top left, and outline it in the ramp's darkest. */
function paint(size, mask, ramp, light) {
  const inside = new Uint8Array(size * size);
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    if (mask((x + 0.5) / size, (y + 0.5) / size)) inside[y * size + x] = 1;
  }
  const at = (x, y) => (x >= 0 && y >= 0 && x < size && y < size ? inside[y * size + x] : 0);
  const rgba = new Uint8ClampedArray(size * size * 4);
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    if (at(x, y)) {
      const edgeLit = !at(x - 1, y) || !at(x, y - 1);
      const edgeDark = !at(x + 1, y) || !at(x, y + 1);
      let t = light ? light(x / size, y / size) : 0.55 - ((x + y) / size - 1) * 0.25;
      if (edgeLit && !edgeDark) t += 0.25;
      if (edgeDark && !edgeLit) t -= 0.25;
      rgba.set([...ramp[clamp(Math.floor(clamp(t) * ramp.length), 1, ramp.length - 1)], 255], (y * size + x) * 4);
    } else if (at(x - 1, y) || at(x + 1, y) || at(x, y - 1) || at(x, y + 1)) {
      rgba.set([...ramp[0].map((c) => Math.round(c * 0.55)), 255], (y * size + x) * 4);
    }
  }
  return rgba;
}

/**
 * An 18 x 18 effect icon.
 * @param {{ shape?: string, colour?: string, color?: string }} [options]
 */
export function generateIcon(options = {}) {
  const shape = ICON_SHAPES.includes(options.shape) ? options.shape : ICON_SHAPES[0];
  const colour = normalizeHex(options.colour ?? options.color) || ICON_COLOURS[shape];
  // The shape fills the middle 14 x 14, so its outline stays inside a clear one-pixel border.
  const mask = ICON_MASKS[shape];
  const rgba = paint(18, (u, v) => {
    const iu = (u * 18 - 2) / 14, iv = (v * 18 - 2) / 14;
    return iu >= 0 && iv >= 0 && iu <= 1 && iv <= 1 && mask(iu, iv);
  }, itemRamp(colour));
  return { width: 18, height: 18, rgba, recipe: { kind: 'icon', shape, colour, engineVersion: ICON_ENGINE_VERSION }, version: ICON_ENGINE_VERSION };
}

/* One 8 x 8 particle frame at time f (0..1). */
function particleFrame(shape, f, ramp, seed) {
  const size = 8;
  if (shape === 'spark') {
    // A four-point glint that flares and fades.
    const reach = [0.42, 0.48, 0.32, 0.18][Math.min(3, Math.floor(f * 4))];
    return paint(size, (u, v) => {
      const x = Math.abs(u - 0.5), y = Math.abs(v - 0.5);
      return (x < 0.08 && y < reach) || (y < 0.08 && x < reach) || (x + y < reach * 0.45);
    }, ramp, () => 0.9);
  }
  if (shape === 'orb') {
    // A round orb that pulses.
    const r = [0.28, 0.34, 0.38, 0.32][Math.min(3, Math.floor(f * 4))];
    return paint(size, (u, v) => (u - 0.5) ** 2 + (v - 0.5) ** 2 <= r * r, ramp);
  }
  if (shape === 'puff') {
    // A cloud that grows and thins out: holes open in later frames.
    const r = 0.18 + f * 0.24;
    return paint(size, (u, v) => {
      const lobes = [[0.4, 0.55], [0.6, 0.5], [0.5, 0.38]];
      const inLobe = lobes.some(([x, y]) => (u - x) ** 2 + (v - y) ** 2 <= r * r);
      const gap = f > 0.4 && ((Math.floor(u * 8) * 7 + Math.floor(v * 8) * 3 + seed) % 5 === 0);
      return inLobe && !gap;
    }, ramp);
  }
  // A leaf that spins as it falls: a quarter turn each frame, wide when flat, thin edge-on.
  const angle = Math.PI / 4 + f * Math.PI;
  const width = 0.1 + 0.14 * Math.abs(Math.cos(f * Math.PI * 2));
  return paint(size, (u, v) => {
    const x = u - 0.5, y = v - 0.5;
    const along = x * Math.cos(angle) + y * Math.sin(angle);
    const across = -x * Math.sin(angle) + y * Math.cos(angle);
    return (along / 0.42) ** 2 + (across / width) ** 2 <= 1;
  }, ramp);
}

/**
 * An 8 x 8 particle in `frames` frames, stacked as a vertical strip (8 x 8·frames).
 * @param {{ shape?: string, colour?: string, color?: string, frames?: number, seed?: number }} [options]
 */
export function generateParticle(options = {}) {
  const shape = PARTICLE_SHAPES.includes(options.shape) ? options.shape : PARTICLE_SHAPES[0];
  const colour = normalizeHex(options.colour ?? options.color) || PARTICLE_COLOURS[shape];
  const frames = Math.max(1, Math.min(16, Math.round(Number(options.frames) || 4)));
  const seed = Math.max(1, Math.min(999999999, Math.round(Number(options.seed) || 1)));
  const ramp = itemRamp(colour);
  const rgba = new Uint8ClampedArray(8 * 8 * 4 * frames);
  for (let k = 0; k < frames; k++) rgba.set(particleFrame(shape, k / frames, ramp, seed), k * 256);
  return { width: 8, height: 8 * frames, frames, rgba, recipe: { kind: 'particle', shape, colour, frames, seed, engineVersion: ICON_ENGINE_VERSION }, version: ICON_ENGINE_VERSION };
}
