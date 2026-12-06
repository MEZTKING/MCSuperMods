/* Blockloom paintings — framed scenes in a small palette (U16). DOM-free, deterministic,
 * clean-room: every scene is built here from layered bands and simple subjects.
 *
 * generatePainting({ width, height, scene, palette | colour, seed }): width and height are whole
 * multiples of 16 (one block each), up to 64 x 64. A one-pixel wooden frame runs round the edge.
 */
import { itemRamp } from './itemart.js';

export const PAINTING_ENGINE_VERSION = '1.0.0';
export const PAINTING_SCENES = ['landscape', 'sea', 'night', 'mountains', 'meadow', 'abstract'];

const clamp = (v, min = 0, max = 1) => Math.min(max, Math.max(min, v));
const normalizeHex = (value) => {
  const hex = String(value || '').trim();
  return /^#[0-9a-f]{6}$/i.test(hex) ? hex.toLowerCase() : null;
};

function hash(x, y, seed) {
  let h = Math.imul((x | 0) + 0x9e3779b9, 0x85ebca6b);
  h ^= Math.imul((y | 0) + 0x7f4a7c15, 0xc2b2ae35);
  h ^= Math.imul((seed | 0) + 0x27d4eb2f, 0x165667b1);
  h = Math.imul(h ^ (h >>> 15), 0x2c1b3c6d);
  h = Math.imul(h ^ (h >>> 12), 0x297a2d39);
  h ^= h >>> 15;
  return (h >>> 0) / 4294967295;
}

/* A smooth 1D line of hills: value noise over x with `bumps` bumps across the width. */
function ridge(x, width, bumps, seed) {
  const X = (x / width) * bumps;
  const i = Math.floor(X);
  const t = X - i;
  const s = t * t * (3 - 2 * t);
  return hash(i, 1, seed) * (1 - s) + hash(i + 1, 1, seed) * s;
}

const SCENE_COLOURS = {
  landscape: { sky: '#7ab8e8', far: '#7a9ac0', near: '#5a9a3a', ground: '#8a6a3a', sun: '#f8e07a' },
  sea: { sky: '#9ac8f0', far: '#3a78b8', near: '#2a5a9a', ground: '#e0c890', sun: '#fff0b0' },
  night: { sky: '#1a2248', far: '#2a3460', near: '#1a2a2a', ground: '#2a3a2a', sun: '#f0f0d0' },
  mountains: { sky: '#b0d0f0', far: '#8a90a8', near: '#5a6478', ground: '#4a7a3a', sun: '#ffffff' },
  meadow: { sky: '#a8d8f0', far: '#7ab04a', near: '#5a9a3a', ground: '#4a8a2a', sun: '#f8e07a' },
  abstract: { sky: '#e0b070', far: '#c0502e', near: '#3a62a0', ground: '#2a2a3a', sun: '#f0ece0' },
};

/**
 * A framed scene.
 * @param {object} [options]
 * @param {number} [options.width=32] @param {number} [options.height=16] Multiples of 16, up to 64.
 * @param {string} [options.scene='landscape'] One of PAINTING_SCENES.
 * @param {string[]} [options.palette] Two to eight colours, darkest first: the whole picture is
 *   drawn in them. @param {number} [options.seed=1]
 */
export function generatePainting(options = {}) {
  const step = (value, fallback) => Math.max(16, Math.min(64, Math.round((Number(value) || fallback) / 16) * 16));
  const width = step(options.width, 32);
  const height = step(options.height, 16);
  const scene = PAINTING_SCENES.includes(options.scene) ? options.scene : PAINTING_SCENES[0];
  const seed = Math.max(1, Math.min(999999999, Math.round(Number(options.seed) || 1)));
  const palette = Array.isArray(options.palette) && options.palette.length >= 2 && options.palette.length <= 8
    && options.palette.every((hex) => normalizeHex(hex)) ? options.palette.map((hex) => normalizeHex(hex)) : null;
  const colours = SCENE_COLOURS[scene];
  const ramps = Object.fromEntries(Object.entries(colours).map(([k, hex]) => [k, itemRamp(hex, 5)]));
  const frame = itemRamp('#7a5430', 4);
  const rgba = new Uint8ClampedArray(width * height * 4);
  const horizon = Math.round(height * (scene === 'mountains' ? 0.62 : 0.55));
  const sunX = width * (0.2 + hash(1, 2, seed) * 0.6);
  const sunY = height * (scene === 'night' ? 0.25 : 0.22);
  const sunR = Math.max(2, height * 0.1);

  // Each pixel takes a layer (sky, sun, far, near, ground) and a lightness 0..1 in it.
  const layerAt = (x, y) => {
    const fy = y / height;
    if (scene === 'abstract') {
      const band = Math.floor((x / width) * 3 + Math.sin((y / height) * Math.PI * 2 + seed) * 0.6);
      const disc = (x - sunX) ** 2 + (y - height * 0.5) ** 2 < (height * 0.28) ** 2;
      if (disc) return ['sun', 0.6 + (sunX - x) / (height * 0.6)];
      return [['sky', 'far', 'near', 'ground'][((band % 4) + 4) % 4], 0.4 + (1 - fy) * 0.3];
    }
    if (Math.hypot(x + 0.5 - sunX, y + 0.5 - sunY) <= sunR) return ['sun', 0.8];
    if (scene === 'night' && hash(x, y, seed + 5) > 0.97 && y < horizon) return ['sun', 0.9];
    const farLine = horizon - (scene === 'mountains' ? height * 0.45 : height * 0.18) * ridge(x, width, scene === 'mountains' ? 3 : 2, seed + 7);
    const nearLine = horizon - height * 0.1 * ridge(x, width, 4, seed + 11) + height * 0.05;
    if (y >= horizon + height * 0.12) {
      if (scene === 'sea') return ['ground', 0.55 + (hash(x, y, seed + 3) - 0.5) * 0.2];
      return ['ground', 0.4 + (hash(Math.floor(x / 2), y, seed + 3) - 0.5) * 0.3];
    }
    if (scene === 'sea' && y >= farLine + height * 0.05) {
      const wave = Math.sin(x * 0.9 + y * 2.1 + seed) > 0.6;
      return ['far', wave ? 0.85 : 0.45 + fy * 0.2];
    }
    if (y >= nearLine && scene !== 'sea') return ['near', 0.5 + (x - sunX > 0 ? -0.12 : 0.1) + (hash(x, y, seed + 9) - 0.5) * 0.15];
    if (y >= farLine) {
      const snow = scene === 'mountains' && y < farLine + height * 0.06;
      return ['far', snow ? 0.98 : 0.5 + (x < sunX ? 0.1 : -0.1)];
    }
    // Sky: bands lighter towards the horizon.
    return ['sky', 0.3 + fy * 0.8];
  };

  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      let rgb;
      if (x === 0 || y === 0 || x === width - 1 || y === height - 1) {
        rgb = frame[x === 0 || y === 0 ? 2 : 0];
      } else {
        const [layer, t] = layerAt(x, y);
        if (palette) {
          // A person's own palette: each layer takes a band of it, darkest at the ground.
          const order = { ground: 0, near: 1, far: 2, sky: 3, sun: 4 }[layer];
          const span = palette.length / 5;
          const index = clamp(Math.floor(order * span + clamp(t) * span), 0, palette.length - 1);
          rgb = [1, 3, 5].map((i) => parseInt(palette[index].slice(i, i + 2), 16));
        } else {
          const ramp = ramps[layer];
          rgb = ramp[clamp(Math.floor(clamp(t) * ramp.length), 0, ramp.length - 1)];
        }
      }
      rgba.set([...rgb, 255], (y * width + x) * 4);
    }
  }
  return {
    width,
    height,
    rgba,
    recipe: { kind: 'painting', scene, width, height, palette, seed, engineVersion: PAINTING_ENGINE_VERSION },
    version: PAINTING_ENGINE_VERSION,
  };
}
