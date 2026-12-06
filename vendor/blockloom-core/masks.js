/* Blockloom masks — shapes drawn only in fixed grey levels, which the game dyes or recolours (U11).
 * DOM-free, deterministic, clean-room: every shape is drawn here from geometry.
 *
 * - banner_pattern, shield_pattern (64 x 64): a shape in one pale grey on clear, on the banner's
 *   two cloth faces or the shield plate's front; the game dyes it.
 * - trim_layer_1, trim_layer_2 (64 x 32): a trim style on the worn armour faces, in the trim
 *   key's greys only; the game swaps each grey for the trim material's colour.
 * - pot_pattern (16 x 16): a picture for a pot face in clay colours.
 * - glider_wings (64 x 32): the wing box of the glider layout, as a skin.
 */
import { SKIN_LAYOUTS, generateSkin, skinFaces } from './skins.js';

export const MASK_ENGINE_VERSION = '1.0.0';

/** The pale grey a banner or shield pattern is drawn in (the game dyes it). */
export const PATTERN_MASK_GREY = '#e4e4e0';
/** The trim key: eight greys from dark to light around #969696 that the game recolours. */
export const TRIM_KEY_GREYS = ['#3c3c3c', '#585858', '#747474', '#969696', '#acacac', '#c2c2c2', '#d8d8d8', '#eeeeee'];

export const BANNER_SHAPES = ['diamond', 'ring', 'chevrons', 'star', 'cross', 'saltire', 'border', 'stripes', 'circle', 'half', 'checks', 'wave'];
export const TRIM_STYLES = ['bands', 'edges', 'studs'];
export const POT_PICTURES = ['sun', 'fish', 'leaf'];

const BANNER_FACES = [{ x: 1, y: 1, w: 20, h: 40 }, { x: 22, y: 1, w: 20, h: 40 }];
const SHIELD_FACES = [{ x: 1, y: 1, w: 12, h: 22 }];

export const MASK_TARGETS = {
  banner_pattern: { width: 64, height: 64, kind: 'pattern' },
  shield_pattern: { width: 64, height: 64, kind: 'pattern' },
  trim_layer_1: { width: 64, height: 32, kind: 'trim' },
  trim_layer_2: { width: 64, height: 32, kind: 'trim' },
  pot_pattern: { width: 16, height: 16, kind: 'pot' },
  glider_wings: { width: 64, height: 32, kind: 'wings' },
};

const hexToRgb = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
const normalizeHex = (value) => {
  const hex = String(value || '').trim();
  return /^#[0-9a-f]{6}$/i.test(hex) ? hex.toLowerCase() : null;
};

/* Whether a point (u, v) in 0..1 across a face is inside `shape`. */
function inShape(shape, u, v, aspect) {
  const cx = u - 0.5;
  const cy = (v - 0.5) * aspect; // in units of the face's width
  const r = Math.hypot(cx, cy);
  switch (shape) {
    case 'diamond': return Math.abs(cx) / 0.42 + Math.abs(cy) / (0.42 * Math.min(aspect, 1.6)) <= 1;
    case 'ring': return r >= 0.22 && r <= 0.36;
    case 'chevrons': {
      const k = (v * aspect - Math.abs(cx) * 1.2) * 3.2;
      return k - Math.floor(k) < 0.42;
    }
    case 'star': {
      const a = Math.atan2(cy, cx);
      const edge = 0.2 + 0.2 * (0.5 + 0.5 * Math.cos(5 * (a + Math.PI / 2)));
      return r <= edge;
    }
    case 'cross': return Math.abs(cx) < 0.12 || Math.abs(v - 0.42) * aspect < 0.12;
    case 'saltire': return Math.abs(Math.abs(cx) - Math.abs(cy) / aspect * 1) < 0.1;
    case 'border': return u < 0.12 || u > 0.88 || v < 0.12 / aspect || v > 1 - 0.12 / aspect;
    case 'stripes': return Math.floor(u * 6) % 2 === 0;
    case 'circle': return r <= 0.3;
    case 'half': return v < 0.5;
    case 'checks': return (Math.floor(u * 4) + Math.floor(v * 4 * aspect / 2)) % 2 === 0;
    case 'wave': return Math.abs(v * aspect - 0.5 * aspect - Math.sin(u * Math.PI * 2) * 0.15) < 0.14;
    default: return false;
  }
}

function patternMask(target, shape, grey) {
  const { width, height } = MASK_TARGETS[target];
  const rgba = new Uint8ClampedArray(width * height * 4);
  const faces = target === 'banner_pattern' ? BANNER_FACES : SHIELD_FACES;
  const rgb = hexToRgb(grey);
  for (const f of faces) {
    for (let y = 0; y < f.h; y++) for (let x = 0; x < f.w; x++) {
      if (inShape(shape, (x + 0.5) / f.w, (y + 0.5) / f.h, f.h / f.w)) rgba.set([...rgb, 255], ((f.y + y) * width + f.x + x) * 4);
    }
  }
  return rgba;
}

function trimMask(target, style, greys, seed) {
  const { width, height } = MASK_TARGETS[target];
  const layout = SKIN_LAYOUTS[target === 'trim_layer_1' ? 'armor_layer_1' : 'armor_layer_2'];
  const rgba = new Uint8ClampedArray(width * height * 4);
  const ramp = greys.map(hexToRgb);
  const top = ramp.length - 1;
  for (const box of layout.boxes) {
    for (const f of skinFaces(box)) {
      for (let y = 0; y < f.h; y++) for (let x = 0; x < f.w; x++) {
        let level = null;
        if (style === 'bands') {
          // Bands across the side faces every four rows: a lit top row, a mid row.
          if (f.face !== 'top' && f.face !== 'bottom') {
            const k = y % 4;
            level = k === 0 ? top - 1 : k === 1 ? Math.floor(top / 2) : null;
          }
        } else if (style === 'edges') {
          // A rim round every face: lit along the top and left, shaded along the bottom and right.
          if (x === 0 || y === 0) level = top - 1;
          else if (x === f.w - 1 || y === f.h - 1) level = 1;
        } else {
          // Studs: single raised dots on a grid, each with a lit pixel and a shaded one.
          const sx = x % 4, sy = y % 4;
          if (sx === 1 && sy === 1) level = top;
          else if (sx === 2 && sy === 2) level = 2;
        }
        if (level === null) continue;
        rgba.set([...ramp[Math.max(0, Math.min(top, level))], 255], ((f.y + y) * width + f.x + x) * 4);
      }
    }
  }
  return rgba;
}

function potMask(picture, colour) {
  const rgba = new Uint8ClampedArray(16 * 16 * 4);
  const clay = hexToRgb(colour);
  const shade = (k) => clay.map((c) => Math.max(0, Math.min(255, Math.round(c * k))));
  const base = shade(1);
  const line = shade(0.55);
  const light = shade(1.18);
  for (let y = 0; y < 16; y++) {
    for (let x = 0; x < 16; x++) {
      const u = x + 0.5 - 8;
      const v = y + 0.5 - 8;
      let rgb = (x + y) % 7 === 0 ? light : base;
      if (picture === 'sun') {
        const r = Math.hypot(u, v);
        const ray = r > 4.4 && r < 6.6 && Math.round((Math.atan2(v, u) / (Math.PI * 2)) * 12) % 2 === 0;
        if ((r > 2.4 && r < 3.6) || ray) rgb = line;
      } else if (picture === 'fish') {
        const body = (u / 4.6) ** 2 + (v / 2.6) ** 2;
        const tail = u > 3.4 && u < 6.4 && Math.abs(v) < (u - 3.4) * 0.9;
        if ((body > 0.62 && body <= 1) || tail || (Math.abs(u + 2.2) < 0.6 && Math.abs(v + 0.6) < 0.6)) rgb = line;
      } else {
        const vein = Math.abs(v + u * 0.5) < 0.55 && Math.abs(u) < 5;
        const blade = ((u * 0.8 + v * 0.4) / 5.4) ** 2 + ((v * 0.8 - u * 0.4) / 2.8) ** 2;
        if (vein || (blade > 0.72 && blade <= 1)) rgb = line;
      }
      rgba.set([...rgb, 255], (y * 16 + x) * 4);
    }
  }
  return rgba;
}

/**
 * Draw a mask or pattern picture.
 * @param {object} options
 * @param {string} options.target One of MASK_TARGETS.
 * @param {string} [options.shape] banner/shield: a BANNER_SHAPES id; trims: a TRIM_STYLES id;
 *   pot: a POT_PICTURES id.
 * @param {string} [options.grey] banner/shield: the grey (default PATTERN_MASK_GREY).
 * @param {string[]} [options.greys] trims: the key's greys, dark to light (default TRIM_KEY_GREYS).
 * @param {string} [options.colour] pot: the clay; wings: the wing colour.
 * @param {number} [options.seed=1]
 */
export function generateMask(options = {}) {
  const target = MASK_TARGETS[options.target] ? options.target : 'banner_pattern';
  const { width, height, kind } = MASK_TARGETS[target];
  const seed = Math.max(1, Math.min(999999999, Math.round(Number(options.seed) || 1)));
  let rgba;
  let shape = null;
  let greys = null;
  if (kind === 'pattern') {
    shape = BANNER_SHAPES.includes(options.shape) ? options.shape : BANNER_SHAPES[0];
    greys = [normalizeHex(options.grey) || PATTERN_MASK_GREY];
    rgba = patternMask(target, shape, greys[0]);
  } else if (kind === 'trim') {
    shape = TRIM_STYLES.includes(options.shape) ? options.shape : TRIM_STYLES[0];
    const given = Array.isArray(options.greys) ? options.greys.map(normalizeHex) : [];
    greys = given.length >= 3 && given.every(Boolean) ? given : TRIM_KEY_GREYS;
    rgba = trimMask(target, shape, greys, seed);
  } else if (kind === 'pot') {
    shape = POT_PICTURES.includes(options.shape) ? options.shape : POT_PICTURES[0];
    rgba = potMask(shape, normalizeHex(options.colour ?? options.color) || '#b06a48');
  } else {
    const wings = generateSkin({ boxes: [{ name: 'wing', u: 22, v: 0, w: 10, h: 20, d: 2 }], width, height, coat: 'cloth', colour: normalizeHex(options.colour ?? options.color) || '#8a6ab0', accent: normalizeHex(options.accent) || undefined, seed });
    rgba = wings.rgba;
  }
  return {
    width,
    height,
    rgba,
    recipe: { target, shape, greys, seed, engineVersion: MASK_ENGINE_VERSION },
    version: MASK_ENGINE_VERSION,
  };
}
