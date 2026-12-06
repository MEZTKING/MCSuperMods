/* Blockloom item pictures — deterministic 16 x 16 item sprites built from geometric parts.
 *
 * Clean-room: every shape is drawn here from polygons, thick strokes and ellipses with a
 * generic outline and top-left light pass; no pixels are copied from any game's textures.
 * No DOM, canvas, network, randomness or AI: the same options give the same bytes.
 * Sizes 32 and 64 are whole-pixel scales of the 16 x 16 drawing.
 */
export const ITEM_ART_ENGINE_VERSION = '1.2.0';

import { drawFromModel, modelHash } from './learn.js';
import { TRAINED_ITEMS } from './trained/index.js';

const N = 16;
const clamp = (v, min = 0, max = 1) => Math.min(max, Math.max(min, v));

function hash(x, y, seed) {
  let h = Math.imul((x | 0) + 0x9e3779b9, 0x85ebca6b);
  h ^= Math.imul((y | 0) + 0x7f4a7c15, 0xc2b2ae35);
  h ^= Math.imul((seed | 0) + 0x27d4eb2f, 0x165667b1);
  h = Math.imul(h ^ (h >>> 15), 0x2c1b3c6d);
  h = Math.imul(h ^ (h >>> 12), 0x297a2d39);
  h ^= h >>> 15;
  return (h >>> 0) / 4294967295;
}

/* ---------- colour: OKLab ramps ---------- */

const toLinear = (c) => { const v = c / 255; return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; };
const toSrgb = (v) => { const c = v <= 0.0031308 ? v * 12.92 : 1.055 * v ** (1 / 2.4) - 0.055; return Math.round(clamp(c) * 255); };

function rgbToOklab([r8, g8, b8]) {
  const r = toLinear(r8), g = toLinear(g8), b = toLinear(b8);
  const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b);
  const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b);
  const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
  return [
    0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s,
    1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s,
    0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s,
  ];
}

function oklchToRgb(L, C, h) {
  let chroma = C;
  for (let i = 0; i < 24; i++) {
    const a = chroma * Math.cos(h), b = chroma * Math.sin(h);
    const l = (L + 0.3963377774 * a + 0.2158037573 * b) ** 3;
    const m = (L - 0.1055613458 * a - 0.0638541728 * b) ** 3;
    const s = (L - 0.0894841775 * a - 1.291485548 * b) ** 3;
    const lin = [
      4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s,
      -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s,
      -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s,
    ];
    if (lin.every((v) => v >= -1e-6 && v <= 1 + 1e-6) || chroma < 1e-4) return lin.map(toSrgb);
    chroma *= 0.88;
  }
  return [toSrgb(L ** 3), toSrgb(L ** 3), toSrgb(L ** 3)];
}

const hexToRgb = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));

/* A six-step ramp around a colour: shadows cooler and a little more saturated, lights warmer
 * and paler, the classic pixel-art hue shift, kept small so the colour asked still reads. */
export function itemRamp(hex, steps = 6) {
  const [L, a, b] = rgbToOklab(hexToRgb(hex));
  const C = Math.hypot(a, b);
  const h = Math.atan2(b, a);
  const span = Math.min(0.5, Math.max(0.36, 0.42));
  const low = clamp(L - span * 0.55, 0.12, 0.8);
  const high = clamp(L + span * 0.45, low + 0.25, 0.97);
  const ramp = [];
  for (let i = 0; i < steps; i++) {
    const t = i / (steps - 1);
    const Li = low + (high - low) * t;
    const away = Math.abs(Li - L);
    const Ci = C * clamp(1 - away * (Li > L ? 1.6 : 0.6), 0.25, 1.15);
    const warm = C < 0.02 ? 0 : (t - 0.5) * 0.18; // radians, towards yellow when lit
    ramp.push(oklchToRgb(Li, Ci, h + warm * Math.sign(Math.sin(1.4 - h) || 1)));
  }
  return ramp;
}

function outlineOf(ramp) {
  const [L, a, b] = rgbToOklab(ramp[0]);
  return oklchToRgb(Math.max(0.08, L * 0.62), Math.hypot(a, b) * 0.8, Math.atan2(b, a));
}

/* ---------- presets ---------- */

export const ITEM_ART_MATERIALS = [
  { id: 'iron', name: 'Iron', colour: '#cfcfcf' },
  { id: 'gold', name: 'Gold', colour: '#f2c94c' },
  { id: 'copper', name: 'Copper', colour: '#c8714a' },
  { id: 'diamond', name: 'Diamond', colour: '#4fd8d0' },
  { id: 'emerald', name: 'Emerald', colour: '#36c46c' },
  { id: 'netherite', name: 'Netherite', colour: '#4a4048' },
  { id: 'amethyst', name: 'Amethyst', colour: '#9a6ad6' },
  { id: 'ruby', name: 'Ruby', colour: '#d0344a' },
  { id: 'lapis', name: 'Lapis', colour: '#3b62c9' },
  { id: 'quartz', name: 'Quartz', colour: '#e6ddd0' },
  { id: 'obsidian', name: 'Obsidian', colour: '#3a2c4a' },
  { id: 'stone', name: 'Stone', colour: '#8c8c8c' },
  { id: 'wood', name: 'Wood', colour: '#a0763f' },
];

const HANDLE = '#7a5430';
const LEAF = '#4f9a3a';
const GLASS = '#cfe6ee';
const CORK = '#a8784a';

export const ITEM_ART_KINDS = [
  { id: 'ingot', name: 'Ingot', family: 'material', colour: '#cfcfcf' },
  { id: 'gem', name: 'Gem', family: 'material', colour: '#4fd8d0' },
  { id: 'nugget', name: 'Nugget', family: 'material', colour: '#f2c94c' },
  { id: 'dust', name: 'Dust', family: 'material', colour: '#c8202a' },
  { id: 'shard', name: 'Shard', family: 'material', colour: '#9a6ad6' },
  { id: 'sword', name: 'Sword', family: 'weapon', colour: '#cfcfcf' },
  { id: 'dagger', name: 'Dagger', family: 'weapon', colour: '#cfcfcf' },
  { id: 'pickaxe', name: 'Pickaxe', family: 'tool', colour: '#cfcfcf' },
  { id: 'axe', name: 'Axe', family: 'tool', colour: '#cfcfcf' },
  { id: 'shovel', name: 'Shovel', family: 'tool', colour: '#cfcfcf' },
  { id: 'hoe', name: 'Hoe', family: 'tool', colour: '#cfcfcf' },
  { id: 'fruit', name: 'Fruit', family: 'food', colour: '#c8322e' },
  { id: 'bread', name: 'Bread', family: 'food', colour: '#c58a42' },
  { id: 'meat', name: 'Meat', family: 'food', colour: '#b0503e' },
  { id: 'cookie', name: 'Cookie', family: 'food', colour: '#c08544' },
  { id: 'potion', name: 'Potion', family: 'bottle', colour: '#d03a8c' },
  { id: 'bottle', name: 'Bottle', family: 'bottle', colour: '#3a8fd0' },
  // U7 shapes. `second` is the default second colour; without one it is a darker shade of the first.
  { id: 'spear', name: 'Spear', family: 'weapon', colour: '#cfcfcf' },
  { id: 'mace', name: 'Mace', family: 'weapon', colour: '#9a9a9a' },
  { id: 'knife', name: 'Knife', family: 'weapon', colour: '#d8d8d8' },
  { id: 'boomerang', name: 'Boomerang', family: 'weapon', colour: '#b07a3e' },
  { id: 'disc', name: 'Disc', family: 'misc', colour: '#2e2e34', second: '#d0344a' },
  { id: 'spawn_egg', name: 'Spawn Egg', family: 'misc', colour: '#d8c8a0' },
  { id: 'ball', name: 'Ball', family: 'misc', colour: '#e07a2a', second: '#3b62c9' },
  { id: 'flask', name: 'Flask', family: 'bottle', colour: '#5ac06a' },
  { id: 'totem', name: 'Totem', family: 'misc', colour: '#e0b84a', second: '#3a9a5a' },
  { id: 'smithing_template', name: 'Smithing Template', family: 'misc', colour: '#5a6470', second: '#4fd8d0' },
  { id: 'pattern_sheet', name: 'Pattern Sheet', family: 'misc', colour: '#e6dcc4', second: '#b0302a' },
  { id: 'pottery_sherd', name: 'Pottery Sherd', family: 'misc', colour: '#b06a48' },
  { id: 'pie', name: 'Pie', family: 'food', colour: '#d29a52', second: '#c0502e' },
  { id: 'seeds', name: 'Seeds', family: 'food', colour: '#9aa040' },
  { id: 'produce', name: 'Produce', family: 'food', colour: '#e07a2a', second: LEAF },
  { id: 'boat', name: 'Boat', family: 'misc', colour: '#a0763f' },
  { id: 'flag', name: 'Flag', family: 'misc', colour: '#3b62c9', second: '#f0ece0' },
  { id: 'timer', name: 'Timer', family: 'misc', colour: '#a0763f', second: '#e0c070' },
  { id: 'glider', name: 'Glider', family: 'misc', colour: '#8a6ab0', second: '#4a4048' },
  { id: 'helmet', name: 'Helmet', family: 'armour', colour: '#cfcfcf' },
  { id: 'chestplate', name: 'Chestplate', family: 'armour', colour: '#cfcfcf' },
  { id: 'leggings', name: 'Leggings', family: 'armour', colour: '#cfcfcf' },
  { id: 'boots', name: 'Boots', family: 'armour', colour: '#cfcfcf' },
  { id: 'horse_armor', name: 'Horse Armour', family: 'armour', colour: '#cfcfcf', second: '#7a4a2a' },
  { id: 'wolf_armor', name: 'Wolf Armour', family: 'armour', colour: '#cfcfcf', second: '#7a4a2a' },
  // U16: pictures for the community game types.
  { id: 'heart', name: 'Heart', family: 'game', colour: '#d0344a' },
  { id: 'beacon', name: 'Revive Beacon', family: 'game', colour: '#7a7a82', second: '#7af0e0' },
  { id: 'generator', name: 'Generator Mark', family: 'game', colour: '#3a4a6a', second: '#f0d040' },
  { id: 'card', name: 'Catalogue Card', family: 'game', colour: '#3b62c9', second: '#5aa040' },
  // U8: items drawn in several states.
  { id: 'bow', name: 'Bow', family: 'weapon', colour: '#9c6e3a', second: '#e8e4d8' },
  { id: 'crossbow', name: 'Crossbow', family: 'weapon', colour: '#8c8c8c', second: '#e8e4d8' },
  { id: 'shield', name: 'Shield', family: 'weapon', colour: '#9a9a9a', second: '#a0763f' },
];

const KIND_BY_ID = new Map(ITEM_ART_KINDS.map((kind) => [kind.id, kind]));
const MATERIAL_BY_ID = new Map(ITEM_ART_MATERIALS.map((material) => [material.id, material]));

export function listItemArtKinds() {
  return ITEM_ART_KINDS.map((kind) => ({ ...kind }));
}

/** The 34 item shapes MSM names (U7), in its order: what generate({ kind: 'item', shape }) draws. */
/** U8: the drawn states of the animated items; `shape: 'bow_pulling_1'` names one directly. */
export const ITEM_STATES = {
  bow: ['standby', 'pulling_0', 'pulling_1', 'pulling_2'],
  crossbow: ['standby', 'pulling_0', 'pulling_1', 'pulling_2', 'arrow', 'firework'],
  shield: ['standby'],
};

/* 'crossbow_pulling_2' -> ['crossbow', 'pulling_2']; a plain id keeps its own state. */
export function splitItemState(id, state) {
  for (const base of Object.keys(ITEM_STATES)) {
    if (id.startsWith(`${base}_`) && ITEM_STATES[base].includes(id.slice(base.length + 1))) return [base, id.slice(base.length + 1)];
  }
  return [id, ITEM_STATES[id]?.includes(state) ? state : ITEM_STATES[id] ? 'standby' : null];
}

/** The pixels (16 x 16, 1 = frame) an animated item's frame covers: the same in every state. */
export function itemFrameMask(shape) {
  const [base] = splitItemState(String(shape || ''), null);
  const canvas = createCanvas();
  const main = itemRamp('#808080');
  if (base === 'bow') bowFrame(canvas, main);
  else if (base === 'crossbow') crossbowFrame(canvas, main, itemRamp(HANDLE));
  else if (base === 'shield') DRAW.shield(canvas, { main, second: main });
  else return null;
  return Uint8Array.from(canvas.ramp, (ramp) => (ramp ? 1 : 0));
}

/** U16: the community game pictures, drawn as items (generate({ kind: 'item', shape })). */
export const GAME_PICTURE_SHAPES = ['heart', 'beacon', 'generator', 'card'];

export const ITEM_SHAPES = [
  'sword', 'pickaxe', 'axe', 'shovel', 'hoe', 'spear', 'mace', 'knife', 'boomerang',
  'gem', 'ingot', 'disc', 'spawn_egg', 'ball', 'bottle', 'flask', 'totem', 'smithing_template',
  'pattern_sheet', 'pottery_sherd', 'fruit', 'pie', 'seeds', 'produce', 'boat', 'flag', 'timer',
  'glider', 'helmet', 'chestplate', 'leggings', 'boots', 'horse_armor', 'wolf_armor',
];

/* A darker shade of a colour: the default second colour. */
function darker(hex) {
  const [L, a, b] = rgbToOklab(hexToRgb(hex));
  const rgb = oklchToRgb(Math.max(0.15, L * 0.68), Math.hypot(a, b) * 1.05, Math.atan2(b, a));
  return `#${rgb.map((v) => v.toString(16).padStart(2, '0')).join('')}`;
}

export function listItemArtMaterials() {
  return ITEM_ART_MATERIALS.map((material) => ({ ...material }));
}

/* ---------- geometry ---------- */

function inPolygon(px, py, points) {
  let inside = false;
  for (let i = 0, j = points.length - 1; i < points.length; j = i++) {
    const [xi, yi] = points[i];
    const [xj, yj] = points[j];
    if ((yi > py) !== (yj > py) && px < ((xj - xi) * (py - yi)) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}

function segmentDistance(px, py, [ax, ay], [bx, by]) {
  const dx = bx - ax, dy = by - ay;
  const t = clamp(((px - ax) * dx + (py - ay) * dy) / (dx * dx + dy * dy || 1));
  return { d: Math.hypot(px - (ax + t * dx), py - (ay + t * dy)), t, side: (px - ax) * dy - (py - ay) * dx };
}

const polygon = (points) => (x, y) => inPolygon(x + 0.5, y + 0.5, points);
const stroke = (a, b, r) => (x, y) => segmentDistance(x + 0.5, y + 0.5, a, b).d <= r;
const ellipse = (cx, cy, rx, ry) => (x, y) => ((x + 0.5 - cx) / rx) ** 2 + ((y + 0.5 - cy) / ry) ** 2 <= 1;
const union = (...masks) => (x, y) => masks.some((mask) => mask(x, y));
const minus = (mask, cut) => (x, y) => mask(x, y) && !cut(x, y);

/* ---------- canvas ---------- */

function createCanvas() {
  return { ramp: new Array(N * N).fill(null), t: new Float64Array(N * N), lit: new Uint8Array(N * N), alpha: new Uint8Array(N * N) };
}

/* Fill `mask` with `ramp`; `shade(x, y)` gives a lightness 0..1, or null for the generic light
 * pass (rounded shading from the silhouette, light from the top left). */
function fill(canvas, mask, ramp, shade = null, alpha = 255) {
  for (let y = 0; y < N; y++) {
    for (let x = 0; x < N; x++) {
      if (!mask(x, y)) continue;
      const i = y * N + x;
      canvas.ramp[i] = ramp;
      canvas.alpha[i] = alpha;
      const value = shade ? shade(x, y) : null;
      canvas.lit[i] = value === null ? 1 : 0;
      canvas.t[i] = value === null ? 0.5 : value;
    }
  }
}

function filled(canvas, x, y) {
  return x >= 0 && y >= 0 && x < N && y < N && canvas.ramp[y * N + x] !== null;
}

/* Generic light: brighter towards the top-left edge of each part, darker towards the
 * bottom-right, from a chamfer distance to the part's own edge. */
function lightPass(canvas) {
  const D = new Float64Array(N * N).fill(99);
  const same = (i, x, y) => filled(canvas, x, y) && canvas.ramp[y * N + x] === canvas.ramp[i];
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const i = y * N + x;
    if (canvas.ramp[i] === null) continue;
    if (!same(i, x - 1, y) || !same(i, x + 1, y) || !same(i, x, y - 1) || !same(i, x, y + 1)) D[i] = 1;
  }
  for (let pass = 0; pass < 6; pass++) {
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
      const i = y * N + x;
      if (canvas.ramp[i] === null) continue;
      for (const [dx, dy] of [[-1, 0], [1, 0], [0, -1], [0, 1]]) {
        if (same(i, x + dx, y + dy)) D[i] = Math.min(D[i], D[(y + dy) * N + x + dx] + 1);
      }
    }
  }
  const at = (i, x, y) => (same(i, x, y) ? D[y * N + x] : 0);
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const i = y * N + x;
    if (!canvas.lit[i]) continue;
    const slope = at(i, x + 1, y + 1) - at(i, x - 1, y - 1);
    let t = 0.5 + clamp(slope, -2, 2) * 0.14;
    if (D[i] === 1 && (!same(i, x - 1, y) || !same(i, x, y - 1)) && same(i, x + 1, y + 1)) t += 0.22;
    if (D[i] === 1 && (!same(i, x + 1, y) || !same(i, x, y + 1))) t -= 0.2;
    canvas.t[i] = clamp(t);
  }
}

function render(canvas, seed, { outline = true } = {}) {
  lightPass(canvas);
  const rgba = new Uint8ClampedArray(N * N * 4);
  for (let i = 0; i < N * N; i++) {
    const ramp = canvas.ramp[i];
    if (!ramp) continue;
    const index = clamp(Math.floor(canvas.t[i] * ramp.length), 0, ramp.length - 1);
    rgba.set([...ramp[index], canvas.alpha[i]], i * 4);
  }
  if (outline) {
    /* One outline colour per item: the darkest outline shade of the parts it uses, so the
     * outline is darker than every part and the silhouette reads as one closed line. */
    const lum = (rgb) => rgbToOklab(rgb)[0];
    const ramps = [...new Set(canvas.ramp.filter(Boolean))];
    const ink = ramps.map(outlineOf).reduce((a, b) => (lum(b) < lum(a) ? b : a));
    const edge = [];
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
      if (filled(canvas, x, y)) continue;
      if ([[-1, 0], [1, 0], [0, -1], [0, 1]].some(([dx, dy]) => filled(canvas, x + dx, y + dy))) edge.push([y * N + x, ink]);
    }
    for (const [i, rgb] of edge) rgba.set([...rgb, 255], i * 4);
  }
  return rgba;
}

/* ---------- kinds ---------- */

const pickOf = (seed, salt) => (n) => Math.floor(hash(salt, 1, seed) * n);

/* The bow's limbs and grip: one fixed frame for every state. */
function bowFrame(c, main) {
  const curve = (t) => {
    const u = 1 - t;
    return [u * u * 3 + 2 * u * t * 12.6 + t * t * 13, u * u * 3 + 2 * u * t * 3.4 + t * t * 13];
  };
  fill(c, (x, y) => {
    for (let k = 0; k <= 48; k++) {
      const [px, py] = curve(k / 48);
      if (Math.hypot(x + 0.5 - px, y + 0.5 - py) <= 0.75) return true;
    }
    return false;
  }, main, (x, y) => (x + y < 16 ? 0.7 : 0.45));
  fill(c, ellipse(10.2, 5.8, 1.05, 1.05), itemRamp(HANDLE), () => 0.4);
}

/* The crossbow's stock and prod: one fixed frame for every state. A thick stock with a trigger
 * guard, and a short, flat prod across its front end. */
function crossbowFrame(c, main, handle) {
  fill(c, union(stroke([3.2, 12.8], [11, 5], 1), stroke([5.6, 11.4], [7.2, 12.6], 0.55)), handle);
  fill(c, union(stroke([6.6, 3], [11, 5.4], 0.8), stroke([11, 5.4], [13, 9.4], 0.8)), main, (x, y) => (x + y < 16 ? 0.8 : 0.45));
}

const DRAW = {
  ingot(c, { main, seed }) {
    // A tapered bar seen from above and in front: lit top, mid front, dark end.
    const k = pickOf(seed, 3)(2);
    const top = [[2.5, 8.5], [9.5, 4.5 - k], [13.5, 6.5 - k], [6.5, 10.5]];
    const front = [[2.5, 8.5], [6.5, 10.5], [6.5, 14], [2.5, 12]];
    const side = [[6.5, 10.5], [13.5, 6.5 - k], [13.5, 10 - k], [6.5, 14]];
    fill(c, polygon(side), main, (x, y) => 0.4 + (hash(x, y, seed) > 0.85 ? 0.12 : 0));
    fill(c, polygon(front), main, () => 0.18);
    fill(c, polygon(top), main, (x, y) => {
      const edge = inPolygon(x + 0.5, y + 1.5, top) ? 0 : 0.18;
      return 0.7 + edge + (hash(x, y, seed + 1) > 0.9 ? 0.1 : 0);
    });
  },

  gem(c, { main, seed }) {
    // A cut stone: a lit table and facets shaded by the way each one faces the light.
    const cut = pickOf(seed, 5)(3);
    const outer = cut === 0
      ? [[8, 2], [12.5, 4.5], [14, 8], [12.5, 11.5], [8, 14], [3.5, 11.5], [2, 8], [3.5, 4.5]]
      : cut === 1
        ? [[5, 3], [11, 3], [13.5, 5.5], [13.5, 10.5], [11, 13], [5, 13], [2.5, 10.5], [2.5, 5.5]]
        : [[8, 1.5], [13, 6], [8, 14.5], [3, 6]];
    const cx = 8, cy = cut === 2 ? 7 : 8;
    const table = outer.map(([x, y]) => [cx + (x - cx) * 0.45, cy + (y - cy) * 0.45]);
    fill(c, polygon(outer), main, (x, y) => {
      if (inPolygon(x + 0.5, y + 0.5, table)) return x + y < cx + cy - 1 ? 0.92 : 0.74;
      const angle = Math.atan2(y + 0.5 - cy, x + 0.5 - cx);
      const facing = Math.cos(angle - (-3 * Math.PI) / 4);
      return clamp(0.42 + facing * 0.36);
    });
  },
  nugget(c, { main, seed }) {
    const random = pickOf(seed, 7);
    const lumps = [[6, 9, 3.2, 2.8], [10.5, 7.5, 2.6, 2.3], [8.5, 11.5, 2.4, 2], [5.5 + random(2), 5.5, 1.8, 1.6]];
    fill(c, union(...lumps.map(([x, y, rx, ry]) => ellipse(x, y, rx, ry))), main);
  },
  dust(c, { main, seed }) {
    // A heap of powder: a peaked mound with loose grains on and around it.
    const heap = (x, y) => {
      const cx = x + 0.5 - 8;
      const top = 6 + Math.abs(cx) * 0.85 + (hash(x, 3, seed + 8) > 0.6 ? 0.5 : 0);
      return y + 0.5 >= top && y + 0.5 <= 13.5 && Math.abs(cx) <= 5.5;
    };
    fill(c, heap, main);
    lightPass(c);
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
      const i = y * N + x;
      if (heap(x, y)) {
        c.lit[i] = 0;
        if (hash(x, y, seed + 9) > 0.82) c.t[i] = clamp(c.t[i] + 0.3);
      } else if (y >= 10 && y <= 13 && x >= 2 && x <= 13 && hash(x, y, seed + 10) > 0.9) {
        c.ramp[i] = main;
        c.t[i] = 0.6;
        c.alpha[i] = 255;
      }
    }
  },

  shard(c, { main, seed }) {
    const lean = pickOf(seed, 11)(3) - 1;
    const shards = [
      [[7, 2 + lean], [9.5, 6], [8, 14], [5, 7]],
      [[11.5, 5], [13, 9], [11, 14], [9.5, 9]],
      [[4, 8], [5.5, 11], [4.5, 14], [2.5, 11]],
    ];
    for (const points of shards) {
      const midX = (Math.min(...points.map((p) => p[0])) + Math.max(...points.map((p) => p[0]))) / 2;
      fill(c, polygon(points), main, (x) => (x + 0.5 < midX ? 0.8 : 0.42));
    }
  },
  sword(c, { main, handle, seed }) {
    const long = pickOf(seed, 13)(2);
    const end = [11.8 - long, 4.2 + long];
    fill(c, stroke([5.4, 10.6], end, 1.1), main, (x, y) => {
      const { side } = segmentDistance(x + 0.5, y + 0.5, [5.4, 10.6], end);
      return side < -0.4 ? 0.85 : side > 0.6 ? 0.3 : 0.58;
    });
    fill(c, stroke(end, [13 - long, 3 + long], 0.55), main, () => 0.85);
    fill(c, stroke([3.6, 9.2], [6.8, 12.4], 0.7), handle, () => 0.62);
    fill(c, stroke([3.4, 12.6], [5, 11], 0.7), handle);
    fill(c, ellipse(3, 13, 0.9, 0.9), main, () => 0.7);
  },

  dagger(c, { main, handle }) {
    fill(c, stroke([6.5, 9.5], [11.5, 4.5], 1.1), main, (x, y) => {
      const { side } = segmentDistance(x + 0.5, y + 0.5, [6.5, 9.5], [11.5, 4.5]);
      return side < -0.3 ? 0.85 : 0.45;
    });
    fill(c, stroke([11.5, 4.5], [12.5, 3.5], 0.55), main, () => 0.9);
    fill(c, stroke([4.5, 8.5], [7.5, 11.5], 0.8), main, () => 0.35);
    fill(c, stroke([3.5, 12.5], [5.5, 10.5], 0.75), handle);
  },
  pickaxe(c, { main, handle }) {
    // A curved head across the top of the handle, tapering to two points.
    fill(c, stroke([3, 13], [10, 6], 0.75), handle);
    const curve = (t) => {
      const [a, b, d] = [[3.2, 3.6], [11.5, 1.2], [12.6, 12.6]];
      const u = 1 - t;
      return [u * u * a[0] + 2 * u * t * b[0] + t * t * d[0], u * u * a[1] + 2 * u * t * b[1] + t * t * d[1]];
    };
    fill(c, (x, y) => {
      for (let k = 0; k <= 40; k++) {
        const t = k / 40;
        const [px, py] = curve(t);
        const r = 0.55 + Math.sin(t * Math.PI) * 0.75;
        if (Math.hypot(x + 0.5 - px, y + 0.5 - py) <= r) return true;
      }
      return false;
    }, main);
  },

  axe(c, { main, handle }) {
    fill(c, stroke([3, 13], [11, 5], 0.75), handle);
    fill(c, polygon([[8, 3], [11, 2], [13.5, 4], [14, 8], [12, 9.5], [9.5, 6.5]]), main);
  },
  shovel(c, { main, handle }) {
    fill(c, stroke([3, 13], [9.5, 6.5], 0.75), handle);
    fill(c, (x, y) => {
      const u = (x + 0.5 - 11.3 + (y + 0.5 - 4.7)) / Math.SQRT2;
      const v = (x + 0.5 - 11.3 - (y + 0.5 - 4.7)) / Math.SQRT2;
      return (u / 2.2) ** 2 + (v / 3.6) ** 2 <= 1;
    }, main);
  },
  hoe(c, { main, handle }) {
    fill(c, stroke([3, 13], [11, 5], 0.75), handle);
    fill(c, union(stroke([8.5, 3.5], [12, 3.5], 1), stroke([12, 3.5], [12.5, 6], 0.9)), main);
  },
  fruit(c, { main, seed }) {
    const tall = pickOf(seed, 17)(2) * 0.4;
    fill(c, minus(ellipse(8, 9, 5.2, 4.5 + tall * 0.5), ellipse(8, 4.2 - tall * 0.5, 1.4, 1.2)), main);
    fill(c, stroke([8, 5], [8.8, 2.6], 0.5), itemRamp(HANDLE), () => 0.4);
    fill(c, ellipse(10.6, 3.6, 1.6, 0.9), itemRamp(LEAF));
  },
  bread(c, { main, seed }) {
    const loaf = (x, y) => {
      const u = (x + 0.5 - 8 + (y + 0.5 - 8.5)) / Math.SQRT2;
      const v = (-(x + 0.5 - 8) + (y + 0.5 - 8.5)) / Math.SQRT2;
      return (u / 6.6) ** 2 + (v / 3.4) ** 2 <= 1;
    };
    fill(c, loaf, main);
    const offset = pickOf(seed, 19)(2);
    lightPass(c);
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
      if (!loaf(x, y)) continue;
      const along = x + y + offset;
      if (along % 4 === 0 && Math.abs(x - y) < 4) c.t[y * N + x] = 0.95;
      c.lit[y * N + x] = 0;
    }
  },
  meat(c, { main, seed }) {
    const body = union(ellipse(7.5, 9, 5.6, 4.4), ellipse(10.5, 7, 3.4, 3));
    fill(c, body, main, null);
    lightPass(c);
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
      const i = y * N + x;
      if (!body(x, y)) continue;
      c.lit[i] = 0;
      const inner = ellipse(7.8, 8.8, 4.2, 3.1)(x, y) || ellipse(10.3, 7.2, 2.2, 1.9)(x, y);
      if (!inner) c.t[i] = 0.9; // fat rim
      else if (hash(x, y, seed + 23) > 0.86) c.t[i] = 0.75; // marbling
    }
  },
  cookie(c, { main, seed }) {
    const disc = ellipse(8, 8.5, 6, 5.6);
    const chips = itemRamp('#4a2a1a');
    fill(c, disc, main);
    lightPass(c);
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
      const i = y * N + x;
      if (!disc(x, y)) continue;
      c.lit[i] = 0;
      if (!ellipse(8, 8.5, 4.8, 4.4)(x, y)) continue;
      if (hash(Math.floor((x + 1) / 3), Math.floor((y + 1) / 3), seed + 29) > 0.55 && hash(x, y, seed + 31) > 0.45) {
        c.ramp[i] = chips;
        c.t[i] = (x + y) % 3 === 0 ? 0.6 : 0.3;
      }
    }
  },

  potion(c, { main }) {
    const glass = itemRamp(GLASS);
    const body = ellipse(8, 10.2, 4.6, 4.1);
    const neck = polygon([[7, 4.4], [9, 4.4], [9, 7], [7, 7]]);
    fill(c, union(body, neck), glass, (x, y) => (x < 7 && y < 10 ? 0.95 : 0.7), 170);
    fill(c, (x, y) => body(x, y) && y + 0.5 >= 9, main);
    fill(c, polygon([[6.5, 2.4], [9.5, 2.4], [9.5, 4.4], [6.5, 4.4]]), itemRamp(CORK));
    fill(c, (x, y) => (x === 6 && y === 9) || (x === 5 && y === 10), glass, () => 0.99, 255);
  },
  bottle(c, { main }) {
    const glass = itemRamp(GLASS);
    const body = polygon([[4.5, 7], [6.5, 5.5], [9.5, 5.5], [11.5, 7], [11.5, 14], [4.5, 14]]);
    const neck = polygon([[7, 3.4], [9, 3.4], [9, 6], [7, 6]]);
    fill(c, union(body, neck), glass, (x, y) => (x < 6 ? 0.95 : 0.7), 170);
    fill(c, (x, y) => body(x, y) && y + 0.5 >= 8.5, main);
    fill(c, polygon([[6.5, 2.1], [9.5, 2.1], [9.5, 3.4], [6.5, 3.4]]), itemRamp(CORK));
    fill(c, (x, y) => x === 5 && y >= 8 && y <= 11, glass, () => 0.99, 255);
  },
  /* ---- U8 states: the frame is painted last, so its pixels are the same in every state ---- */
  bow(c, { main, second, state }) {
    const pull = { standby: 0, pulling_0: 1, pulling_1: 2, pulling_2: 3 }[state] ?? 0;
    const nock = [[8.6, 7.4], [7.2, 8.8], [6.2, 9.8], [5.2, 10.8]][pull];
    const string = union(stroke([3.4, 3.4], nock, 0.42), stroke(nock, [12.6, 12.6], 0.42));
    fill(c, string, second, () => 0.8);
    if (pull > 0) {
      const tip = [nock[0] + 5.2, nock[1] - 5.2];
      fill(c, stroke(nock, tip, 0.45), itemRamp(HANDLE), () => 0.6);
      fill(c, polygon([[tip[0] + 1.2, tip[1] - 1.2], [tip[0] - 0.9, tip[1] - 0.2], [tip[0] + 0.2, tip[1] + 0.9]]), itemRamp('#b8b8b8'));
      fill(c, union(stroke([nock[0] + 0.2, nock[1] - 0.2], [nock[0] - 0.9, nock[1] - 0.2], 0.45), stroke([nock[0] + 0.2, nock[1] - 0.2], [nock[0] + 0.2, nock[1] + 0.9], 0.45)), itemRamp('#e8e4d8'));
    }
    bowFrame(c, main);
  },
  crossbow(c, { main, second, handle, state }) {
    const pull = { standby: 0, pulling_0: 1, pulling_1: 2, pulling_2: 3, arrow: 3, firework: 3 }[state] ?? 0;
    const nock = [[9.4, 6.6], [8.6, 7.4], [7.8, 8.2], [7, 9]][pull];
    fill(c, union(stroke([6.6, 3], nock, 0.42), stroke(nock, [13, 9.4], 0.42)), second, () => 0.8);
    if (state === 'arrow') {
      // A bolt lies along the top edge of the stock, its head past the prod.
      fill(c, stroke([5.4, 8.6], [10.4, 3.6], 0.45), itemRamp('#e8e4d8'), () => 0.6);
      fill(c, polygon([[11.8, 2.2], [9.6, 3], [11, 4.4]]), itemRamp('#b8b8b8'));
    } else if (state === 'firework') {
      // A rocket lies along the top edge of the stock, its cap past the prod.
      fill(c, stroke([5.4, 8.6], [9.6, 4.4], 0.75), itemRamp('#c8302a'), (x, y) => ((x + y) % 3 === 0 ? 0.85 : 0.5));
      fill(c, polygon([[11.6, 2.2], [9, 3.4], [10.4, 4.8]]), itemRamp('#e0e0d8'));
    }
    crossbowFrame(c, main, handle);
  },
  shield(c, { main, second }) {
    // The shield item from the front: a heater shape with a metal rim and boss and a field
    // in the second colour, crossed by a darker band.
    const outer = polygon([[3.2, 2.6], [12.8, 2.6], [12.8, 9], [8, 13.6], [3.2, 9]]);
    const inner = polygon([[4.4, 3.8], [11.6, 3.8], [11.6, 8.6], [8, 12.2], [4.4, 8.6]]);
    fill(c, outer, main, (x, y) => (x + y < 12 ? 0.8 : 0.4));
    fill(c, inner, second, (x, y) => (Math.abs(x + 0.5 - 8) < 0.9 ? 0.3 : x < 8 ? 0.7 : 0.5));
    fill(c, ellipse(8, 7.4, 1.4, 1.4), main, (x, y) => (x + y < 15 ? 0.9 : 0.45));
  },

  /* ---- U16: pictures for the community game types ---- */
  heart(c, { main }) {
    const heart = (x, y) => {
      const X = (x + 0.5 - 8) / 5, Y = (8 - (y + 0.5)) / 5 + 0.1;
      return (X * X + Y * Y - 1) ** 3 - X * X * Y * Y * Y <= 0;
    };
    fill(c, heart, main);
    fill(c, (x, y) => heart(x, y) && ((x === 5 && y >= 4 && y <= 5) || (x === 6 && y === 4)), main, () => 0.98);
  },
  beacon(c, { main, second }) {
    // A revive beacon: a stone base, a glass case and a bright core sending a beam up.
    const glass = itemRamp(GLASS);
    fill(c, polygon([[3.2, 11], [12.8, 11], [12.8, 13.8], [3.2, 13.8]]), main, (x, y) => (y === 11 ? 0.75 : 0.35));
    fill(c, polygon([[4.2, 5.2], [11.8, 5.2], [11.8, 11], [4.2, 11]]), glass, (x) => (x <= 5 ? 0.95 : 0.65), 170);
    fill(c, ellipse(8, 8.2, 1.9, 1.9), second, (x, y) => (x + y < 16 ? 0.95 : 0.65));
    fill(c, polygon([[7.2, 2.2], [8.8, 2.2], [8.8, 5.2], [7.2, 5.2]]), second, () => 0.9);
  },
  generator(c, { main, second }) {
    // A generator mark: a round badge with a lightning bolt.
    fill(c, ellipse(8, 8, 5.9, 5.9), main, (x, y) => (Math.hypot(x + 0.5 - 8, y + 0.5 - 8) > 4.6 ? 0.3 : 0.55));
    fill(c, polygon([[9.2, 3.2], [5.6, 8.6], [7.8, 8.6], [6.8, 12.8], [10.4, 7.2], [8.2, 7.2]]), second, (x, y) => (x + y < 15 ? 0.95 : 0.7));
  },
  card(c, { main, second, seed }) {
    // A catalogue card: a pale card with a coloured header, a picture box and text lines.
    const paper = itemRamp('#ece4d0');
    fill(c, polygon([[3.2, 2.2], [12.8, 2.2], [12.8, 13.8], [3.2, 13.8]]), paper, (x, y) => (x === 3 || y === 2 ? 0.95 : x === 12 || y === 13 ? 0.45 : 0.75));
    fill(c, polygon([[4, 3], [12, 3], [12, 5], [4, 5]]), main, () => 0.6);
    fill(c, polygon([[5, 6], [11, 6], [11, 9.6], [5, 9.6]]), second, (x, y) => (x + y < 15 ? 0.8 : 0.5));
    fill(c, (x, y) => (y === 11 && x >= 5 && x <= 10) || (y === 12 && x >= 5 && x <= 5 + 2 + pickOf(seed, 51)(4)), paper, () => 0.15);
  },

  /* ---- U7 shapes: drawn clean-room, inside a transparent one-pixel border ---- */
  spear(c, { main, handle }) {
    fill(c, stroke([3, 13], [9.6, 6.4], 0.6), handle);
    fill(c, polygon([[13.4, 2.6], [12.4, 5.6], [10.4, 6.9], [9.1, 5.6], [10.4, 3.6]]), main, (x, y) => (x + y < 15.5 ? 0.85 : 0.42));
  },
  mace(c, { main, handle }) {
    // A studded head on a wrapped grip with a pommel.
    fill(c, stroke([3.4, 12.6], [7.8, 8.2], 0.7), handle, (x, y) => ((x + y) % 2 === 0 ? 0.65 : 0.4));
    fill(c, ellipse(3, 13, 1.1, 1.1), main, () => 0.6);
    const studs = [0, 1, 2, 3, 4, 5, 6, 7].map((k) => [10 + Math.cos((k * Math.PI) / 4) * 3.1, 6 + Math.sin((k * Math.PI) / 4) * 3.1]);
    fill(c, union(ellipse(10, 6, 2.6, 2.6), ...studs.map(([x, y]) => ellipse(x, y, 0.6, 0.6))), main, (x, y) => {
      const d = Math.hypot(x + 0.5 - 10, y + 0.5 - 6);
      if (d > 2.7) return x + y < 16 ? 0.95 : 0.45;
      return clamp(0.6 + (16 - x - y) * 0.05);
    });
  },


  knife(c, { main, handle }) {
    fill(c, stroke([3, 13], [5.6, 10.4], 0.8), handle);
    fill(c, polygon([[6, 10.6], [6.4, 9], [12.6, 2.8], [13.4, 3.4], [8.4, 10.8]]), main, (x, y) => {
      const { side } = segmentDistance(x + 0.5, y + 0.5, [6.4, 9.6], [13, 3.1]);
      return side < 0 ? 0.88 : 0.5;
    });
  },
  boomerang(c, { main }) {
    fill(c, union(stroke([3.4, 4.6], [7.6, 11.4], 1.25), stroke([7.6, 11.4], [12.6, 5.2], 1.25)), main);
  },
  disc(c, { main, second }) {
    fill(c, ellipse(8, 8, 5.9, 5.9), main, (x, y) => {
      const d = Math.hypot(x + 0.5 - 8, y + 0.5 - 8);
      const groove = Math.round(d) % 2 === 0 ? 0.08 : 0;
      return clamp(0.32 + groove + (x + y < 14 && d > 4.4 ? 0.3 : 0));
    });
    fill(c, minus(ellipse(8, 8, 2.4, 2.4), ellipse(8, 8, 0.6, 0.6)), second);
    fill(c, ellipse(8, 8, 0.6, 0.6), main, () => 0);
  },
  spawn_egg(c, { main, second, seed }) {
    const egg = (x, y) => {
      const v = (y + 0.5 - 8.4) / 5.4;
      const rx = 4.3 * (1 + 0.18 * v);
      return Math.abs(v) <= 1 && ((x + 0.5 - 8) / rx) ** 2 + v * v <= 1;
    };
    fill(c, egg, main);
    lightPass(c);
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
      if (!egg(x, y)) continue;
      c.lit[y * N + x] = 0;
      if (hash(Math.floor((x + 1) / 2), Math.floor(y / 2), seed + 41) > 0.68) {
        c.ramp[y * N + x] = second;
        c.t[y * N + x] = x + y < 15 ? 0.7 : 0.4;
      }
    }
  },
  ball(c, { main, second }) {
    // A sphere with one curved stripe running across it from top right to bottom left.
    const ball = ellipse(8, 8.2, 5.3, 5.3);
    fill(c, ball, main);
    lightPass(c);
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
      if (!ball(x, y)) continue;
      const u = x + 0.5 - 8, v = y + 0.5 - 8.2;
      const across = u + v - (u - v) * (u - v) * 0.06;
      if (Math.abs(across) < 1.3) { c.ramp[y * N + x] = second; c.t[y * N + x] = clamp(c.t[y * N + x] + 0.05); }
    }
  },


  flask(c, { main }) {
    const glass = itemRamp(GLASS);
    const body = polygon([[7, 6.5], [9, 6.5], [12.8, 13.2], [3.2, 13.2]]);
    const neck = polygon([[7, 3.2], [9, 3.2], [9, 6.6], [7, 6.6]]);
    fill(c, union(body, neck), glass, (x) => (x < 7 ? 0.95 : 0.7), 170);
    fill(c, (x, y) => body(x, y) && y + 0.5 >= 9.5, main);
    fill(c, polygon([[6.6, 2], [9.4, 2], [9.4, 3.3], [6.6, 3.3]]), itemRamp(CORK));
  },
  totem(c, { main, second }) {
    fill(c, polygon([[5.5, 2.5], [10.5, 2.5], [10.5, 7], [5.5, 7]]), main);
    fill(c, polygon([[4.5, 7], [11.5, 7], [11, 13.4], [5, 13.4]]), main);
    fill(c, union(polygon([[2.6, 7.4], [4.6, 7.4], [4.6, 11], [2.6, 10]]), polygon([[11.4, 7.4], [13.4, 7.4], [13.4, 10], [11.4, 11]])), main, () => 0.4);
    fill(c, (x, y) => (x === 6 || x === 9) && y === 4, second, () => 0.9);
    fill(c, (x, y) => x >= 6 && x <= 9 && y === 9, second, () => 0.6);
  },
  smithing_template(c, { main, second }) {
    fill(c, polygon([[3.2, 2.2], [12.8, 2.2], [12.8, 13.8], [3.2, 13.8]]), main, (x, y) => {
      const frame = x <= 3 || x >= 12 || y <= 2 || y >= 13;
      if (frame) return x <= 3 || y <= 2 ? 0.62 : 0.2;
      return 0.45;
    });
    const motif = polygon([[8, 4.6], [10.6, 8], [8, 11.4], [5.4, 8]]);
    fill(c, motif, second, (x, y) => (x + y < 16 ? 0.85 : 0.38));
  },
  pattern_sheet(c, { main, second }) {
    const sheet = polygon([[3.4, 3], [12.6, 2.4], [12.8, 12], [10.6, 13.6], [3.2, 13.4]]);
    fill(c, sheet, main, (x, y) => (x >= 11 && y >= 11 ? 0.3 : 0.7));
    fill(c, union(ellipse(8, 7.6, 2.2, 2.2), stroke([8, 9.8], [8, 11.4], 0.55)), second);
  },
  pottery_sherd(c, { main, seed }) {
    const j = (k) => (hash(k, 2, seed + 43) - 0.5) * 1.2;
    const sherd = polygon([[4 + j(1), 3 + j(2)], [10 + j(3), 2.6], [13 + j(4), 7 + j(5)], [11.4, 13 + j(6) * 0.5], [5.6 + j(7), 12.6], [2.8, 8 + j(8)]]);
    fill(c, sherd, main);
    lightPass(c);
    const mark = union(stroke([6, 9], [8, 6.5], 0.45), stroke([8, 6.5], [10, 9], 0.45));
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
      if (sherd(x, y) && mark(x, y)) { c.lit[y * N + x] = 0; c.t[y * N + x] = 0.02; }
    }
  },
  pie(c, { main, second }) {
    fill(c, ellipse(8, 8.4, 5.8, 5.2), main);
    fill(c, ellipse(8, 8.4, 3.8, 3.3), second);
    lightPass(c);
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
      const i = y * N + x;
      if (c.ramp[i] === second && (x + y) % 3 === 0) { c.ramp[i] = main; c.t[i] = 0.85; c.lit[i] = 0; }
    }
  },
  seeds(c, { main, seed }) {
    const spots = [[5, 5], [10, 4.5], [7.5, 8], [4.5, 11], [11, 9.5], [8.5, 12]];
    const masks = spots.map(([x, y], k) => {
      const dx = (hash(k, 3, seed + 47) - 0.5) * 1.2;
      const dy = (hash(k, 4, seed + 47) - 0.5) * 1.2;
      return ellipse(x + dx, y + dy, 1.35, 0.95);
    });
    fill(c, union(...masks), main);
  },
  produce(c, { main, second }) {
    fill(c, polygon([[4.6, 6.2], [7.6, 5], [9, 6.4], [4.4, 13.4], [3.6, 13]]), main);
    fill(c, union(stroke([8.2, 5.6], [11.6, 2.6], 0.6), stroke([8.4, 5.8], [12.8, 5.4], 0.6), stroke([8, 5.4], [9, 2.4], 0.55)), second);
  },
  boat(c, { main, handle }) {
    // A hull from the side: bow and stern rising at the ends, a lit gunwale along the top,
    // planked sides down to the keel, and a paddle laid across it.
    const hull = polygon([[2.2, 5.6], [4.2, 8.2], [11.8, 8.2], [13.8, 6.2], [12.6, 11.6], [4, 11.6]]);
    fill(c, hull, main, (x, y) => (y <= 8 ? 0.9 : y === 9 ? 0.25 : y >= 11 ? 0.2 : (x % 4 === 0 ? 0.45 : 0.55)));
    fill(c, stroke([5, 3.2], [10.4, 9.8], 0.5), handle, () => 0.62);
    fill(c, ellipse(4.6, 2.8, 1, 0.8), handle, () => 0.5);
  },


  flag(c, { main, second }) {
    fill(c, stroke([4, 2.6], [4, 13.4], 0.55), itemRamp('#8a8a8a'));
    const cloth = (x, y) => {
      const wave = Math.sin((x + 0.5) * 0.9) * 0.6;
      return x + 0.5 >= 4.6 && x + 0.5 <= 13 && y + 0.5 >= 3 + wave && y + 0.5 <= 9 + wave;
    };
    fill(c, cloth, main);
    fill(c, (x, y) => cloth(x, y) && Math.abs(y + 0.5 - 6 - Math.sin((x + 0.5) * 0.9) * 0.6) < 0.8, second, () => 0.6);
  },
  timer(c, { main, second }) {
    const glass = itemRamp(GLASS);
    const bulbs = polygon([[4.6, 4], [11.4, 4], [8.6, 8], [11.4, 12], [4.6, 12], [7.4, 8]]);
    fill(c, bulbs, glass, (x) => (x < 7 ? 0.95 : 0.7), 170);
    fill(c, (x, y) => bulbs(x, y) && (y >= 10 || (y >= 5 && y <= 6)), second);
    fill(c, union(polygon([[3.4, 2.2], [12.6, 2.2], [12.6, 3.8], [3.4, 3.8]]), polygon([[3.4, 12.2], [12.6, 12.2], [12.6, 13.8], [3.4, 13.8]])), main);
  },
  glider(c, { main, second }) {
    const wing = polygon([[2.4, 8.6], [8, 3.4], [13.6, 8.6], [12, 11.4], [8, 9.2], [4, 11.4]]);
    fill(c, wing, main);
    lightPass(c);
    const ribs = union(stroke([8, 3.6], [8, 9], 0.45), stroke([8, 3.8], [4.2, 10.6], 0.45), stroke([8, 3.8], [11.8, 10.6], 0.45));
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
      if (wing(x, y) && ribs(x, y)) { c.ramp[y * N + x] = second; c.lit[y * N + x] = 0; c.t[y * N + x] = 0.5; }
    }
  },
  helmet(c, { main }) {
    const dome = (x, y) => ellipse(8, 8, 5.6, 5.6)(x, y) && y + 0.5 <= 8.6;
    const guards = union(polygon([[2.6, 8], [5.6, 8], [5.6, 12.6], [2.8, 11.6]]), polygon([[10.4, 8], [13.4, 8], [13.2, 11.6], [10.4, 12.6]]));
    fill(c, union(dome, guards), main, (x, y) => {
      if (y === 8 || y === 7) return 0.18;
      if (y >= 9) return x < 8 ? 0.55 : 0.35;
      return clamp(0.5 + (8 - x - y + 4) * 0.06);
    });
  },
  chestplate(c, { main }) {
    const body = polygon([[2.6, 2.6], [6, 2.6], [7, 4.2], [9, 4.2], [10, 2.6], [13.4, 2.6], [13.4, 6.6], [11.6, 6.8], [11.6, 13.4], [4.4, 13.4], [4.4, 6.8], [2.6, 6.6]]);
    fill(c, body, main, (x, y) => {
      if (y >= 12 || (y <= 4 && x >= 6 && x <= 9)) return 0.18;
      if (x <= 3 || x >= 12) return 0.45;
      return x < 8 ? 0.72 : 0.52;
    });
  },
  leggings(c, { main }) {
    const legs = union(
      polygon([[3.6, 2.6], [12.4, 2.6], [12.4, 5], [3.6, 5]]),
      polygon([[3.6, 5], [7.4, 5], [7.2, 13.4], [3.8, 13.4]]),
      polygon([[8.6, 5], [12.4, 5], [12.2, 13.4], [8.8, 13.4]]),
    );
    fill(c, legs, main, (x, y) => (y <= 4 ? 0.2 : x === 4 || x === 9 ? 0.75 : 0.5));
  },
  boots(c, { main }) {
    const boots = union(
      polygon([[3.6, 5], [6.6, 5], [6.6, 11], [7.4, 13.4], [2.6, 13.4], [3.6, 11]]),
      polygon([[9.4, 5], [12.4, 5], [12.4, 11], [13.4, 13.4], [8.6, 13.4], [9.4, 11]]),
    );
    fill(c, boots, main, (x, y) => (y <= 5 ? 0.2 : y >= 13 ? 0.25 : x === 4 || x === 10 ? 0.75 : 0.5));
  },
  horse_armor(c, { main, second }) {
    // A flat barding panel side-on: a saddle-cloth top edge dipping in the middle, the neck
    // plate rising at one end, a scalloped hem below, rivets along the top and a strap; no legs.
    const top = (x) => 4 + 1.6 * (1 - ((x + 0.5 - 7) / 4.6) ** 2);
    const panel = (x, y) => {
      const hem = 12.4 + (Math.floor((x - 2) / 2) % 2 === 0 ? 1 : 0);
      return x + 0.5 >= 2.4 && x + 0.5 <= 11.8 && y + 0.5 >= top(x) && y + 0.5 <= hem;
    };
    fill(c, panel, main, (x, y) => {
      if (y + 0.5 < top(x) + 1) return 0.88;
      if (y >= 12) return 0.3;
      return 0.55 + (x % 3 === 0 ? -0.08 : 0) + (x < 5 ? 0.08 : 0);
    });
    fill(c, polygon([[11, 4.6], [11.8, 2.2], [13.6, 2.6], [13.6, 9.6], [11.6, 10.4]]), main, (x, y) => (x <= 11 || y <= 2 ? 0.85 : 0.45));
    fill(c, (x, y) => panel(x, y) && x % 2 === 1 && Math.abs(y + 0.5 - (top(x) + 1.6)) < 0.5, main, () => 0.98);
    fill(c, (x, y) => panel(x, y) && (x === 6 || x === 7) && y + 0.5 > top(x) + 2, second, (x) => (x === 6 ? 0.65 : 0.4));
  },



  wolf_armor(c, { main, second }) {
    // A plated vest seen from above: a body-shaped plate wider at the shoulders, rows of
    // plates, a collar at the neck, two straps across with buckles, and rivets.
    const vest = (x, y) => {
      const v = (y + 0.5 - 3.6) / 10;
      if (v < 0 || v > 1) return false;
      const half = 4.2 - 1.2 * Math.sin(v * Math.PI) * 0.6 - (v > 0.85 ? (v - 0.85) * 12 : 0);
      return Math.abs(x + 0.5 - 8) <= half;
    };
    fill(c, vest, main, (x, y) => ((y - 4) % 3 === 0 ? 0.32 : x < 8 ? 0.7 : 0.55));
    fill(c, minus(ellipse(8, 3.4, 2.8, 1.5), ellipse(8, 3.6, 1.3, 0.8)), second, (x) => (x < 8 ? 0.7 : 0.45));
    fill(c, (x, y) => (y === 6 || y === 10) && x >= 3 && x <= 12, second, (x) => (x === 3 || x === 12 ? 0.35 : 0.55));
    fill(c, (x, y) => (x === 8 && (y === 6 || y === 10)), itemRamp('#d8b040'), () => 0.9);
    fill(c, (x, y) => vest(x, y) && (y === 8 || y === 12) && (x === 6 || x === 10), main, () => 0.98);
  },



};

function normalizeHex(value) {
  const hex = String(value || '').trim();
  return /^#[0-9a-f]{6}$/i.test(hex) ? hex.toLowerCase() : null;
}

/**
 * Draw one item picture.
 * @param {object} [options]
 * @param {string} [options.kind='ingot'] One of listItemArtKinds().
 * @param {string} [options.material] A preset from listItemArtMaterials() (iron, gold, ...).
 * @param {string} [options.colour] #rrggbb; wins over the material. `color` is accepted too.
 * @param {string[]} [options.palette] Two to eight #rrggbb colours, darkest first; wins over both.
 * @param {string} [options.secondColor] #rrggbb for a shape's second part (egg spots, disc label,
 *   flag stripe...); defaults to the shape's own, else a darker shade of the first colour.
 * @param {number} [options.seed=1] Picks the variant (gem cut, blade length, ...).
 * @param {number} [options.size=16] 16, 32 or 64.
 */
export function generateItemPicture(options = {}) {
  const [kindId, state] = splitItemState(String(options.kind || ''), options.state);
  const kind = KIND_BY_ID.get(kindId) || ITEM_ART_KINDS[0];
  const material = MATERIAL_BY_ID.get(options.material) || null;
  const colour = normalizeHex(options.colour ?? options.color) || material?.colour || kind.colour;
  const palette = Array.isArray(options.palette) && options.palette.length >= 2 && options.palette.length <= 8
    && options.palette.every((hex) => normalizeHex(hex))
    ? options.palette.map((hex) => normalizeHex(hex))
    : null;
  const seed = Math.max(1, Math.min(999999999, Math.round(Number(options.seed) || 1)));
  const requested = Math.round(Number(options.size) || 16);
  const size = requested <= 16 ? 16 : requested <= 32 ? 32 : 64;
  const main = palette ? palette.map(hexToRgb) : itemRamp(colour);
  const secondColour = normalizeHex(options.secondColor ?? options.secondColour) || kind.second || darker(colour);
  const second = itemRamp(secondColour);
  // A trained model of this shape (or one passed in) draws it, unless asked not to.
  const model = options.trained === false || state ? null
    : options.model && typeof options.model === 'object' ? options.model : TRAINED_ITEMS[kind.id] || null;
  let native;
  if (model) {
    native = drawFromModel(model, { colour: normalizeHex(options.colour ?? options.color) || material?.colour || model.colour, seed });
  } else {
    const canvas = createCanvas();
    DRAW[kind.id](canvas, { main, second, handle: itemRamp(HANDLE), seed, state });
    native = render(canvas, seed);
  }
  const scale = size / N;
  const rgba = new Uint8ClampedArray(size * size * 4);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const from = (Math.floor(y / scale) * N + Math.floor(x / scale)) * 4;
      rgba.set(native.subarray(from, from + 4), (y * size + x) * 4);
    }
  }
  return {
    width: size,
    height: size,
    rgba,
    recipe: {
      kind: kind.id,
      family: kind.family,
      state: state || null,
      material: material?.id || null,
      colour: palette ? null : colour,
      secondColor: secondColour,
      palette,
      trained: model ? { hash: modelHash(model), examples: model.examples } : null,
      seed,
      size,
      engineVersion: ITEM_ART_ENGINE_VERSION,
    },
    version: ITEM_ART_ENGINE_VERSION,
  };
}

/* ---------- U13: plant and crop sprites (cut-outs, no outline, may reach the edge) ---------- */

const STEM = '#4f8a32';
const SOIL = '#7a5236';

/* A leaf: an ellipse along a direction, lit on its upper side. */
function leaf(cx, cy, length, width, angle) {
  const c = Math.cos(angle), s = Math.sin(angle);
  return (x, y) => {
    const dx = x + 0.5 - cx, dy = y + 0.5 - cy;
    const u = dx * c + dy * s, v = -dx * s + dy * c;
    return (u / length) ** 2 + (v / width) ** 2 <= 1;
  };
}

const PLANT_STAGES = {
  crop: [0, 1, 2, 3],
  berry_bush: [0, 1, 2, 3],
};

const PLANTS = {
  sapling(c, { main, seed }) {
    const lean = (hash(1, 2, seed) - 0.5) * 1.2;
    fill(c, stroke([8, 15.5], [8 + lean, 9], 0.55), itemRamp('#6a4a2a'));
    const leaves = [[8 + lean, 6.5, 3.2, 2.6], [5.6 + lean, 8.6, 2.4, 1.8], [10.4 + lean, 8.4, 2.4, 1.8], [8 + lean, 3.8, 2, 1.8]];
    fill(c, union(...leaves.map(([x, y, rx, ry]) => ellipse(x, y, rx, ry))), main, (x, y) => (hash(x, y, seed + 3) > 0.8 ? 0.2 : null));
  },
  crop(c, { main, second, stage, seed }) {
    // The same plant growing: more and taller stems each stage, heads from stage 2.
    if (stage === 0) {
      // Just sown: three short sprouts, each with a pair of leaves.
      for (const [x, k] of [[3.5, 0], [8, 1], [12.5, 2]]) {
        const top = 12.6 - hash(k, 4, seed) * 1.2;
        fill(c, stroke([x, 16], [x, top], 0.5), main, () => 0.45);
        fill(c, union(leaf(x - 1.2, top - 0.2, 1.3, 0.55, 0.5), leaf(x + 1.2, top - 0.2, 1.3, 0.55, -0.5)), main, (px) => (px + 0.5 < x ? 0.8 : 0.6));
      }
      return;
    }
    const height = [4, 7, 10, 12][stage];
    const stems = [3, 5, 7, 7][stage];
    for (let k = 0; k < stems; k++) {
      const x = 1.5 + (13 / Math.max(1, stems - 1)) * k + (hash(k, 3, seed) - 0.5);
      const top = 16 - height + hash(k, 4, seed) * 2;
      fill(c, stroke([x, 16], [x + (hash(k, 5, seed) - 0.5) * 1.5, top], 0.45), main, () => 0.45);
      if (stage >= 1) fill(c, leaf(x + 1.1, 16 - height * 0.45, 1.6, 0.6, -0.6), main, () => 0.7);
      if (stage >= 2) fill(c, ellipse(x, top, 0.9, stage === 3 ? 1.6 : 1.1), stage === 3 ? second : main, () => (stage === 3 ? 0.65 : 0.8));
    }
  },
  strand(c, { main, seed }) {
    // Hanging strands that run off the top and bottom edges, so the sprite stacks.
    for (let k = 0; k < 4; k++) {
      const x0 = 2.5 + k * 3.6 + (hash(k, 6, seed) - 0.5);
      fill(c, (x, y) => Math.abs(x + 0.5 - (x0 + Math.sin((y + 0.5) / 16 * Math.PI * 2 + k) * 1.1)) <= 0.55, main, (x, y) => ((y + k * 3) % 5 === 0 ? 0.85 : 0.45));
    }
  },
  stalk(c, { main }) {
    // A segmented stalk that stacks vertically, with joints and a side leaf.
    fill(c, polygon([[6, 0], [10, 0], [10, 16], [6, 16]]), main, (x, y) => (y % 8 === 0 ? 0.15 : x === 6 ? 0.8 : x === 9 ? 0.35 : 0.55));
    fill(c, leaf(12, 5, 2.6, 0.9, -0.5), main, () => 0.7);
    fill(c, leaf(4, 12, 2.6, 0.9, 0.5), main, () => 0.6);
  },
  lichen(c, { main, second, seed }) {
    // Flat growth across a face: clumps in the first colour flecked with the second.
    const clumps = [[4, 4], [11, 5], [6, 11], [12, 12], [8, 8]];
    const mask = union(...clumps.map(([x, y], k) => ellipse(x, y, 2.2 + hash(k, 7, seed), 1.8 + hash(k, 8, seed))));
    fill(c, mask, main);
    lightPass(c);
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
      const i = y * N + x;
      if (mask(x, y) && hash(x, y, seed + 9) > 0.72) { c.ramp[i] = second; c.lit[i] = 0; c.t[i] = 0.7; }
    }
  },
  dripleaf(c, { main }) {
    fill(c, stroke([8, 16], [8, 6], 0.55), main, () => 0.4);
    fill(c, (x, y) => ellipse(8, 5.5, 6.6, 3)(x, y) && y + 0.5 <= 7, main, (x, y) => (y <= 4 ? 0.85 : 0.6));
  },
  pot(c, { main }) {
    fill(c, polygon([[4.5, 9], [11.5, 9], [10.6, 15.6], [5.4, 15.6]]), main, (x) => (x < 7 ? 0.7 : 0.45));
    fill(c, polygon([[4, 8], [12, 8], [12, 9.6], [4, 9.6]]), main, () => 0.8);
    fill(c, polygon([[5, 8.6], [11, 8.6], [11, 9.2], [5, 9.2]]), itemRamp(SOIL), () => 0.3);
  },
  berry_bush(c, { main, second, stage, seed }) {
    const size = [3.6, 5, 6.2, 6.8][stage];
    const bush = union(ellipse(8, 16 - size * 0.8, size, size * 0.8), ellipse(5, 15.5 - size * 0.5, size * 0.6, size * 0.6), ellipse(11, 15.5 - size * 0.5, size * 0.6, size * 0.6));
    fill(c, bush, main, (x, y) => (hash(x, y, seed + 11) > 0.82 ? 0.2 : null));
    if (stage >= 2) {
      const berries = stage === 3 ? 7 : 3;
      for (let k = 0; k < berries; k++) {
        const bx = 3 + hash(k, 12, seed) * 10, by = 16 - size * 1.3 + hash(k, 13, seed) * size;
        fill(c, (x, y) => bush(x, y) && Math.abs(x + 0.5 - bx) < 0.9 && Math.abs(y + 0.5 - by) < 0.9, second, (x, y) => (x + y) % 2 ? 0.8 : 0.5);
      }
    }
  },
  torch(c, { main, second }) {
    fill(c, polygon([[7, 6], [9, 6], [9, 16], [7, 16]]), itemRamp('#7a5430'), (x) => (x === 7 ? 0.7 : 0.4));
    fill(c, polygon([[7, 4], [9, 4], [9, 6], [7, 6]]), second, () => 0.6);
    fill(c, (x, y) => (x === 7 || x === 8) && y === 3, main, () => 0.95);
  },
  lantern(c, { main, second }) {
    fill(c, polygon([[7, 1], [9, 1], [9, 3], [7, 3]]), itemRamp('#5a5a62'), () => 0.4);
    fill(c, polygon([[5, 3], [11, 3], [11, 13], [5, 13]]), itemRamp('#3e3e46'), (x, y) => (y === 3 || y === 12 ? 0.7 : 0.35));
    fill(c, polygon([[6, 5], [10, 5], [10, 11], [6, 11]]), main, (x, y) => (x === 7 && y <= 8 ? 0.98 : 0.7));
    fill(c, polygon([[6, 4], [10, 4], [10, 5], [6, 5]]), second, () => 0.5);
  },
  chain(c, { main }) {
    // Alternating links facing and edge-on, running off both edges so it stacks.
    for (let k = 0; k < 4; k++) {
      const y0 = k * 4;
      if (k % 2 === 0) fill(c, minus(ellipse(8, y0 + 2, 1.9, 2.6), ellipse(8, y0 + 2, 0.7, 1.3)), main, (x) => (x < 8 ? 0.8 : 0.45));
      else fill(c, polygon([[7.4, y0 - 0.6], [8.6, y0 - 0.6], [8.6, y0 + 4.6], [7.4, y0 + 4.6]]), main, () => 0.55);
    }
  },
  candle(c, { main, second }) {
    fill(c, polygon([[6.5, 8], [9.5, 8], [9.5, 16], [6.5, 16]]), main, (x) => (x === 6 ? 0.8 : x === 9 ? 0.4 : 0.6));
    fill(c, stroke([8, 8], [8, 6.6], 0.4), itemRamp('#3a3a3a'), () => 0.2);
    fill(c, ellipse(8, 5.2, 0.9, 1.4), second, (x, y) => (y >= 5 ? 0.6 : 0.95));
  },
};

export const PLANT_KINDS = [
  { id: 'sapling', colour: '#4f9a3a' },
  { id: 'crop', colour: '#6aa83a', second: '#e0c040', stages: 4 },
  { id: 'strand', colour: '#4a8a3a' },
  { id: 'stalk', colour: '#7ab04a' },
  { id: 'lichen', colour: '#7a9a6a', second: '#c8d0a0' },
  { id: 'dripleaf', colour: '#5aa040' },
  { id: 'pot', colour: '#a8603e' },
  { id: 'berry_bush', colour: '#3e7a3a', second: '#c0303a', stages: 4 },
  { id: 'torch', colour: '#fff0a0', second: '#f0a030' },
  { id: 'lantern', colour: '#f0c060', second: '#5a5a62' },
  { id: 'chain', colour: '#6a6a78' },
  { id: 'candle', colour: '#e8dcc0', second: '#f0b040' },
];
const PLANT_BY_ID = new Map(PLANT_KINDS.map((kind) => [kind.id, kind]));

/* 'crop_stage2' -> ['crop', 2]; 'berry_bush_age_3' -> ['berry_bush', 3]. */
function splitPlantStage(id, stage) {
  const match = /^(.*?)(?:_stage|_age_?)(\d)$/.exec(id);
  const base = match ? match[1] : id;
  const raw = match ? Number(match[2]) : Number(stage);
  const kind = PLANT_BY_ID.get(base) || PLANT_KINDS[0];
  const stages = kind.stages || 1;
  return [kind, stages > 1 ? Math.max(0, Math.min(stages - 1, Number.isFinite(raw) ? Math.round(raw) : stages - 1)) : null];
}

/**
 * Draw a cut-out plant or fixture sprite (16 x 16; 32 and 64 are whole-pixel scales). No outline:
 * these sit in the world. Shapes that stack (strand, stalk, chain) run off the top and bottom.
 */
export function generatePlantSprite(options = {}) {
  const [kind, stage] = splitPlantStage(String(options.kind ?? options.shape ?? ''), options.stage);
  const colour = normalizeHex(options.colour ?? options.color) || kind.colour;
  const secondColour = normalizeHex(options.secondColor ?? options.secondColour) || kind.second || darker(colour);
  const palette = Array.isArray(options.palette) && options.palette.length >= 2 && options.palette.length <= 8
    && options.palette.every((hex) => normalizeHex(hex)) ? options.palette.map((hex) => normalizeHex(hex)) : null;
  const seed = Math.max(1, Math.min(999999999, Math.round(Number(options.seed) || 1)));
  const requested = Math.round(Number(options.size) || 16);
  const size = requested <= 16 ? 16 : requested <= 32 ? 32 : 64;
  const canvas = createCanvas();
  PLANTS[kind.id](canvas, {
    main: palette ? palette.map(hexToRgb) : itemRamp(colour),
    second: itemRamp(secondColour),
    stage: stage ?? 0,
    seed,
  });
  const native = render(canvas, seed, { outline: false });
  const scale = size / N;
  const rgba = new Uint8ClampedArray(size * size * 4);
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const from = (Math.floor(y / scale) * N + Math.floor(x / scale)) * 4;
    rgba.set(native.subarray(from, from + 4), (y * size + x) * 4);
  }
  return {
    width: size,
    height: size,
    rgba,
    recipe: { kind: 'plant', shape: kind.id, stage, colour: palette ? null : colour, secondColor: secondColour, palette, seed, size, engineVersion: ITEM_ART_ENGINE_VERSION },
    version: ITEM_ART_ENGINE_VERSION,
  };
}
