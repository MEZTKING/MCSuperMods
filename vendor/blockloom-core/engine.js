/* Blockloom core texture engine — deterministic, tileable, pixel-first, no DOM. */
export const ENGINE_VERSION = '2.0.0';

const TAU = Math.PI * 2;
const clamp = (v, min = 0, max = 1) => Math.min(max, Math.max(min, v));
const lerp = (a, b, t) => a + (b - a) * t;
const mod = (n, m) => ((n % m) + m) % m;

function hash2(x, y, seed = 0) {
  let h = Math.imul((x | 0) + 0x9e3779b9, 0x85ebca6b);
  h ^= Math.imul((y | 0) + 0x7f4a7c15, 0xc2b2ae35);
  h ^= Math.imul((seed | 0) + 0x27d4eb2f, 0x165667b1);
  h = Math.imul(h ^ (h >>> 15), 0x2c1b3c6d);
  h = Math.imul(h ^ (h >>> 12), 0x297a2d39);
  h ^= h >>> 15;
  return (h >>> 0) / 4294967295;
}

function mulberry32(a) {
  return function () {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const smooth = (t) => t * t * (3 - 2 * t);

/* Periodic value noise. Lattice wraps, so the finished texture tiles. */
function vnoise(x, y, cx, cy, seed) {
  const X = x * cx;
  const Y = y * cy;
  const xi = Math.floor(X);
  const yi = Math.floor(Y);
  const tx = smooth(X - xi);
  const ty = smooth(Y - yi);
  const x0 = mod(xi, cx);
  const y0 = mod(yi, cy);
  const x1 = mod(xi + 1, cx);
  const y1 = mod(yi + 1, cy);
  const a = hash2(x0, y0, seed);
  const b = hash2(x1, y0, seed);
  const c = hash2(x0, y1, seed);
  const d = hash2(x1, y1, seed);
  return lerp(lerp(a, b, tx), lerp(c, d, tx), ty);
}

function fbm(x, y, cx, cy, seed, octaves = 4, persistence = 0.5) {
  let total = 0;
  let amp = 1;
  let norm = 0;
  for (let i = 0; i < octaves; i++) {
    total += vnoise(x, y, cx * 2 ** i, cy * 2 ** i, seed + i * 101) * amp;
    norm += amp;
    amp *= persistence;
  }
  return total / norm;
}

function worley(x, y, cells, seed) {
  // Half a cell of phase, as in cellAt(): the tile's edge crosses cells rather than their rims.
  const X = x * cells + 0.5;
  const Y = y * cells + 0.5;
  const xi = Math.floor(X);
  const yi = Math.floor(Y);
  let d1 = 999;
  let d2 = 999;
  let id = 0;
  let cx0 = 0;
  let cy0 = 0;
  for (let oy = -1; oy <= 1; oy++) {
    for (let ox = -1; ox <= 1; ox++) {
      const cx = xi + ox;
      const cy = yi + oy;
      const wx = mod(cx, cells);
      const wy = mod(cy, cells);
      const px = cx + 0.18 + hash2(wx, wy, seed + 11) * 0.64;
      const py = cy + 0.18 + hash2(wx, wy, seed + 29) * 0.64;
      const dx = X - px;
      const dy = Y - py;
      const dist = dx * dx + dy * dy;
      if (dist < d1) {
        d2 = d1;
        d1 = dist;
        id = wx + wy * cells;
        cx0 = cx;
        cy0 = cy;
      } else if (dist < d2) {
        d2 = dist;
      }
    }
  }
  return {
    d1: Math.sqrt(d1) / cells,
    edge: (Math.sqrt(d2) - Math.sqrt(d1)) / cells,
    id,
    cellX: mod(cx0, cells),
    cellY: mod(cy0, cells),
  };
}

/* Jittered cells on a wrapping n x n grid, with the offset from the nearest point (in cell
 * units), so a renderer can light a pebble or a clump from the top left. Tiles like worley(). */
function cellAt(u, v, n, seed, jitter = 0.6) {
  // Half a cell of phase: the tile's edge runs through the middle of cells, not along a border.
  const X = u * n + 0.5;
  const Y = v * n + 0.5;
  const xi = Math.floor(X);
  const yi = Math.floor(Y);
  let d1 = 9;
  let d2 = 9;
  let dx = 0;
  let dy = 0;
  let id = 0;
  for (let oy = -1; oy <= 1; oy++) {
    for (let ox = -1; ox <= 1; ox++) {
      const cx = xi + ox;
      const cy = yi + oy;
      const wx = mod(cx, n);
      const wy = mod(cy, n);
      const px = cx + 0.5 + (hash2(wx, wy, seed + 11) - 0.5) * jitter;
      const py = cy + 0.5 + (hash2(wx, wy, seed + 29) - 0.5) * jitter;
      const ex = X - px;
      const ey = Y - py;
      const d = Math.sqrt(ex * ex + ey * ey);
      if (d < d1) {
        d2 = d1;
        d1 = d;
        dx = ex;
        dy = ey;
        id = wx + wy * n;
      } else if (d < d2) {
        d2 = d;
      }
    }
  }
  return { d1, d2, dx, dy, id, edge: d2 - d1 };
}

/* Cells per tile for a feature about `pixels` wide at 16 px, keeping the count whole so it tiles. */
function cellCount(size, pixels) {
  return Math.max(2, Math.round(16 / pixels) * Math.max(1, Math.round(size / 16)));
}

const BAYER = [
  [0, 8, 2, 10],
  [12, 4, 14, 6],
  [3, 11, 1, 9],
  [15, 7, 13, 5],
];

function bayer(x, y) {
  return BAYER[y & 3][x & 3] / 16 - 0.46875;
}

/* Colour helpers */
function hexToRgb(hex) {
  const h = hex.replace('#', '');
  return [
    parseInt(h.slice(0, 2), 16),
    parseInt(h.slice(2, 4), 16),
    parseInt(h.slice(4, 6), 16),
  ];
}

function rgbToHsl([r, g, b]) {
  r /= 255;
  g /= 255;
  b /= 255;
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  let h = 0;
  let s = 0;
  const l = (max + min) / 2;
  if (max !== min) {
    const d = max - min;
    s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
    if (max === r) h = (g - b) / d + (g < b ? 6 : 0);
    else if (max === g) h = (b - r) / d + 2;
    else h = (r - g) / d + 4;
    h /= 6;
  }
  return { h: h * 360, s, l };
}

function hslToRgb(h, s, l) {
  h = mod(h, 360) / 360;
  s = clamp(s);
  l = clamp(l);
  if (s === 0) {
    const v = Math.round(l * 255);
    return [v, v, v];
  }
  const q = l < 0.5 ? l * (1 + s) : l + s - l * s;
  const p = 2 * l - q;
  const hue = (t) => {
    t = mod(t, 1);
    if (t < 1 / 6) return p + (q - p) * 6 * t;
    if (t < 1 / 2) return q;
    if (t < 2 / 3) return p + (q - p) * (2 / 3 - t) * 6;
    return p;
  };
  return [
    Math.round(hue(h + 1 / 3) * 255),
    Math.round(hue(h) * 255),
    Math.round(hue(h - 1 / 3) * 255),
  ];
}

/* OKLab, used to hold a tinted ramp on the tint's perceived hue. */
function linearOf(c) {
  const v = c / 255;
  return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
}

function srgbOf(v) {
  const c = v <= 0.0031308 ? v * 12.92 : 1.055 * v ** (1 / 2.4) - 0.055;
  return c * 255;
}

function rgbToOklab([r8, g8, b8]) {
  const r = linearOf(r8);
  const g = linearOf(g8);
  const b = linearOf(b8);
  const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b);
  const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b);
  const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
  return [
    0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s,
    1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s,
    0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s,
  ];
}

function oklabToLinear([L, a, b]) {
  const l = (L + 0.3963377774 * a + 0.2158037573 * b) ** 3;
  const m = (L - 0.1055613458 * a - 0.0638541728 * b) ** 3;
  const s = (L - 0.0894841775 * a - 1.291485548 * b) ** 3;
  return [
    4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s,
    -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s,
    -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s,
  ];
}

/* The colour at OKLab lightness L, chroma C and hue h, with the chroma lowered until it fits. */
function oklchToRgb(L, C, h) {
  let chroma = C;
  for (let step = 0; step < 24; step++) {
    const lin = oklabToLinear([L, chroma * Math.cos(h), chroma * Math.sin(h)]);
    if (lin.every((v) => v >= -1e-6 && v <= 1 + 1e-6) || chroma < 1e-4) {
      return lin.map((v) => clamp(Math.round(srgbOf(clamp(v))), 0, 255));
    }
    chroma *= 0.88;
  }
  const lin = oklabToLinear([L, 0, 0]);
  return lin.map((v) => clamp(Math.round(srgbOf(clamp(v))), 0, 255));
}

/* Each step keeps its lightness and chroma but turns to the hue of the ramp's middle colour
 * (with a slight turn from shade to light), so a tint reads as the colour asked at every step. */
function holdHue(ramp, H, S, mid, anchor = null) {
  const [, ma, mb] = rgbToOklab(hslToRgb(H, S, mid));
  const hue = anchor == null ? Math.atan2(mb, ma) : anchor;
  return ramp.map((rgb, i) => {
    const [L, a, b] = rgbToOklab(rgb);
    const t = ramp.length > 1 ? i / (ramp.length - 1) : 0.5;
    return oklchToRgb(L, Math.hypot(a, b), hue + (t - 0.5) * 0.06);
  });
}

/* The colour a fraction t of the way from a to b, in OKLab. */
function mixOklab(a, b, t) {
  const A = rgbToOklab(a);
  const B = rgbToOklab(b);
  const lin = oklabToLinear([0, 1, 2].map((k) => A[k] + (B[k] - A[k]) * t));
  return lin.map((v) => clamp(Math.round(srgbOf(clamp(v))), 0, 255));
}

function hexToHsl(hex) {
  return rgbToHsl(hexToRgb(hex));
}

function buildPalette(baseHex, opts = {}) {
  const base = hexToHsl(baseHex);
  const {
    hue = 0,
    hueTarget = null,
    satTarget = null,
    light = 0,
    count = 8,
    spread = 0.38,
    satBoost = 0,
    keepChroma = false,
  } = opts;
  const H = hueTarget == null ? base.h + hue : hueTarget + hue;
  const L = clamp(base.l + light);
  const S = clamp(Math.max(base.s, satTarget == null ? base.s : satTarget) + satBoost);
  /* Keep every step of the ramp distinct: a ramp that would run past black or white is
   * squeezed into the range that is left, and moved inwards when too little is left, instead
   * of clipping several steps onto one colour (which flattened light tints). */
  const lowLimit = 0.035;
  const highLimit = 0.97;
  const minimum = Math.min(spread * 0.7, highLimit - lowLimit);
  let low = Math.max(lowLimit, L - spread / 2);
  let high = Math.min(highLimit, L + spread / 2);
  if (high - low < minimum) {
    if (low <= lowLimit) high = low + minimum;
    else low = high - minimum;
  }
  const anchorHue = opts.anchor == null ? null : opts.anchor;
  const ramp = Array.from({ length: count }, (_, i) => {
    const t = i / (count - 1);
    return hslToRgb(
      H + (t - 0.5) * 13,
      clamp(S + (t - 0.5) * 0.07),
      lerp(low, high, t),
    );
  });
  if (keepChroma && light !== 0) {
    /* A grey tint moves the lightness only: no step may be more colourful (OKLab chroma) than
     * the same step of the material's own ramp. */
    const own = buildPalette(baseHex, { ...opts, light: 0, keepChroma: false });
    return ramp.map((rgb, i) => {
      const [Lk, a, b] = rgbToOklab(rgb);
      const [, oa, ob] = rgbToOklab(own[i]);
      const chroma = Math.hypot(a, b);
      const limit = Math.hypot(oa, ob);
      return chroma <= limit ? rgb : oklchToRgb(Lk, limit, Math.atan2(b, a));
    });
  }
  return hueTarget == null ? ramp : holdHue(ramp, H, S, (low + high) / 2, anchorHue);
}

const COPPER_PATINA = '#4f9a80';

function copperPalettes(material, tint) {
  const stage = Number(material.stage) || 0;
  const metalBase = stage >= 2 ? '#a5735a' : material.base;
  /* At most seven colours: five metal steps when fresh, four and three patina steps once it
   * weathers, three and four when oxidised. Steps stay close enough that a lone pixel one step
   * off does not read as a speckle. */
  const metalSteps = stage === 0 ? 5 : stage >= 3 ? 3 : 4;
  const patinaSteps = stage >= 3 ? 4 : 3;
  const metal = buildPalette(metalBase, { ...tint, count: metalSteps, spread: 0.11 * (metalSteps - 1) });
  const patina = buildPalette(stage >= 3 ? material.base : COPPER_PATINA, {
    ...tint,
    satTarget: tint.satTarget == null ? null : tint.satTarget * 0.8,
    light: (tint.light || 0) + (tint.hueTarget == null ? 0 : 0.06),
    count: patinaSteps,
    spread: 0.14 * (patinaSteps - 1),
  });
  return { metal, patina };
}

function shiftRgb([r, g, b], amount) {
  return [
    clamp(Math.round(r + amount), 0, 255),
    clamp(Math.round(g + amount), 0, 255),
    clamp(Math.round(b + amount), 0, 255),
  ];
}

function mixRgb(a, b, t) {
  return [
    Math.round(lerp(a[0], b[0], t)),
    Math.round(lerp(a[1], b[1], t)),
    Math.round(lerp(a[2], b[2], t)),
  ];
}

import { generateItemPicture, generatePlantSprite } from './itemart.js';
import { generateIcon, generateParticle } from './icons.js';
import { generatePainting } from './paintings.js';
import {
  COLOR_WORDS,
  FINISHES,
  FINISH_CONFIG,
  MATERIALS,
  MATERIAL_GROUPS,
  MATERIAL_WORDS,
  MODIFIER_WORDS,
  THEME_WORDS,
  getMaterial,
} from './data.js';

/* Prompt vocabulary helpers */
function wordInText(word, text) {
  return new RegExp(`(^|[^a-z])${word.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}([^a-z]|$)`, 'i').test(text);
}

export function parsePrompt(raw) {
  const text = ` ${String(raw || '').toLowerCase().replace(/[_-]/g, ' ')} `;
  let best = null;
  for (const candidate of MATERIAL_WORDS) {
    if (wordInText(candidate.word, text)) {
      const score = candidate.word.length * 10 + candidate.priority;
      if (!best || score > best.score) best = { id: candidate.id, score };
    }
  }

  let theme = null;
  for (const item of THEME_WORDS) {
    if (item.words.some((word) => wordInText(word, text))) theme = item.id;
  }
  if (theme === 'celestial' && !best) best = { id: 'marble', score: 0 };

  const mods = [];
  for (const mod of MODIFIER_WORDS) {
    if (mod.words.some((word) => wordInText(word, text))) mods.push(mod.id);
  }

  let color = null;
  let colorAsAccent = false;
  for (const c of COLOR_WORDS) {
    const hit = c.words.find((word) => wordInText(word, text));
    if (hit && (!color || hit.length > color.matched.length)) {
      color = { ...c, matched: hit };
      const at = text.indexOf(` ${hit}`);
      const before = text.slice(Math.max(0, at - 34), at);
      const after = text.slice(at + hit.length, at + hit.length + 34);
      const context = `${before} ${after}`;
      colorAsAccent = /(crystal|gem|ore|vein|shard|flake|fleck|glow|accent|tip|speck)/.test(context);
    }
  }

  const accentColor = theme && color?.name !== 'Blue' ? COLOR_WORDS.find((c) => c.name === 'Blue') : null;
  return {
    materialId: best?.id || null,
    theme,
    accent: accentColor ? accentColor.hex : null,
    modifiers: mods,
    color: color ? { name: color.name, hex: color.hex, hue: color.hue, sat: color.sat, light: color.light || 0 } : null,
    colorAsAccent,
    matchedColor: color?.name || null,
  };
}

export const MODIFIERS = MODIFIER_WORDS;

const NATURAL_GREEN = '#68893e';
export const GREY_TINT_SATURATION = 0.12;
const NATURAL_DARK = '#4c6732';

function put(buf, size, x, y, rgb, alpha = 255) {
  const i = (y * size + x) * 4;
  buf[i] = rgb[0];
  buf[i + 1] = rgb[1];
  buf[i + 2] = rgb[2];
  buf[i + 3] = alpha;
}

function getPx(buf, size, x, y) {
  const i = (y * size + x) * 4;
  return [buf[i], buf[i + 1], buf[i + 2], buf[i + 3]];
}

function tune(ctx, t) {
  return clamp(0.5 + (t - 0.5) * ctx.depth + (hash2(ctx.x, ctx.y, ctx.seed + 991) - 0.5) * ctx.grain * 0.13);
}

/* tune() without its per-pixel grain: for short ramps, where one grain flip is a whole step
 * and reads as salt and pepper. */
function tuneClean(ctx, t) {
  return clamp(0.5 + (t - 0.5) * ctx.depth);
}

function pick(ctx, palette, value, dither = true) {
  let v = clamp(value);
  if (dither) v += bayer(ctx.x, ctx.y) * 0.065 * ctx.dither;
  const idx = clamp(Math.floor(v * palette.length), 0, palette.length - 1);
  return palette[idx];
}

function topBorder(y, size) {
  return y < Math.max(1, Math.round(size * 0.12));
}

/* Stone-family renderers */
function renderStone(ctx) {
  /* Blotchy stone with short chiselled dashes: a dark stroke two to three pixels long with a
   * lit pixel under it. Dashes run along rows and wrap, so the face tiles. */
  const broad = fbm(ctx.u, ctx.v, 3, 3, ctx.seed + 1, 3, 0.55);
  const medium = fbm(ctx.u, ctx.v, 6, 6, ctx.seed + 8, 2, 0.5);
  const grain = hash2(ctx.x, ctx.y, ctx.seed + 80) - 0.5;
  let t = 0.52 + (broad - 0.5) * 0.85 + (medium - 0.5) * 0.3 + grain * 0.08 * ctx.grain;
  const dash = stoneDash(ctx, ctx.x, ctx.y);
  if (dash) t -= 0.24;
  else if (stoneDash(ctx, ctx.x, mod(ctx.y - 1, ctx.size))) t += 0.12;
  return pick(ctx, ctx.palette, tune(ctx, t));
}

function stoneDash(ctx, x, y) {
  const unit = Math.max(1, Math.round(ctx.size / 16));
  const length = 4 * unit;
  const shift = Math.floor(hash2(y, 5, ctx.seed + 61) * length);
  const along = mod(x + shift, ctx.size);
  const segment = Math.floor(along / length);
  const inside = along % length;
  const span = 2 + Math.floor(hash2(segment, y, ctx.seed + 63) * 2) * unit;
  return inside < span && hash2(segment, y, ctx.seed + 62) < 0.1 * ctx.clutter;
}

function celestialOverlay(buf, ctx, accent) {
  for (let y = 0; y < ctx.size; y++) {
    for (let x = 0; x < ctx.size; x++) {
      const i = (y * ctx.size + x) * 4;
      if (buf[i + 3] === 0) continue;
      const v = fbm(x / ctx.size, y / ctx.size, 3, 3, ctx.seed + 311, 4, 0.55);
      const d = fbm(x / ctx.size, y / ctx.size, 8, 8, ctx.seed + 377, 2, 0.5);
      if (v > 0.6 && d > 0.43 && hash2(x, y, ctx.seed + 404) > 0.42) {
        const base = [buf[i], buf[i + 1], buf[i + 2]];
        const mixed = mixRgb(base, accent[2] || [120, 170, 220], 0.36);
        buf[i] = mixed[0]; buf[i + 1] = mixed[1]; buf[i + 2] = mixed[2];
      }
    }
  }
}

function renderCobble(ctx) {
  const cells = ctx.size <= 16 ? 3 : ctx.size <= 32 ? 4 : 5;
  const w = worley(ctx.u, ctx.v, cells, ctx.seed + 5);
  const stone = hash2(w.id, 17, ctx.seed) - 0.5;
  const grain = hash2(ctx.x, ctx.y, ctx.seed + 61) - 0.5;
  let t = 0.5 + stone * 0.42 + (fbm(ctx.u, ctx.v, cells * 2, cells * 2, ctx.seed + 33, 3) - 0.5) * 0.32;
  t += grain * 0.15 * ctx.grain;
  const rim = w.edge;
  if (rim < 0.065) {
    const base = ctx.palette[0];
    return shiftRgb(base, -36 + grain * 14);
  }
  if (rim < 0.12) t -= 0.1;
  t += (0.1 - w.d1 * 0.16);
  return pick(ctx, ctx.palette, tune(ctx, t));
}

function renderBricks(ctx) {
  const size = ctx.size;
  const rowH = Math.max(3, Math.round(size / 4));
  const brickW = rowH * 2;
  // Phase: the tile's edges run through the middle of bricks, not along the mortar.
  const y = mod(ctx.y + Math.floor(rowH / 2), size);
  const x = mod(ctx.x + Math.floor(brickW / 4), size);
  const row = Math.floor(y / rowH);
  const offset = (row & 1) * Math.floor(brickW / 2);
  const lx = mod(x + offset, brickW);
  const ly = y % rowH;
  const mortar = ly === 0 || lx === 0;
  const brickId = row * 31 + Math.floor(mod(x + offset, size) / brickW);
  let t;
  if (mortar) {
    const n = 0.24 + (hash2(ctx.x, ctx.y, ctx.seed + 11) - 0.5) * 0.11;
    const v = Math.round(clamp(n) * 255);
    return [v, Math.round(v * 0.96), Math.round(v * 0.88)];
  }
  t = 0.53 + (hash2(brickId, row, ctx.seed + 4) - 0.5) * 0.31;
  t += (fbm(ctx.u, ctx.v, brickW, rowH, ctx.seed + 30, 3) - 0.5) * 0.3;
  t += (hash2(ctx.x, ctx.y, ctx.seed + 81) - 0.5) * 0.09 * ctx.grain;
  if (ly === rowH - 1) t -= 0.07;
  if (lx === brickW - 1) t -= 0.05;
  return pick(ctx, ctx.palette, tune(ctx, t));
}

function renderDeepslate(ctx) {
  const layers = fbm(ctx.u, ctx.v, 2, 8, ctx.seed + 6, 3, 0.56);
  const detail = fbm(ctx.u, ctx.v, 5, 5, ctx.seed + 17, 3, 0.5);
  let t = 0.43 + (layers - 0.5) * 0.7 + (detail - 0.5) * 0.3;
  if (hash2(ctx.x, ctx.y, ctx.seed + 42) < 0.035) t += 0.15;
  return pick(ctx, ctx.palette, tune(ctx, t));
}

function renderGravel(ctx) {
  /* Rounded pebbles, each lit from the top left, with dark gaps between them. */
  const cell = cellAt(ctx.u, ctx.v, cellCount(ctx.size, 4), ctx.seed + 22, 0.7);
  const tone = hash2(cell.id, 3, ctx.seed) - 0.5;
  if (cell.edge < 0.12) return pick(ctx, ctx.palette, tune(ctx, 0.06), false);
  let t = 0.54 + tone * 0.42 - (cell.dx + cell.dy) * 0.42;
  if (cell.edge < 0.24) t -= 0.12;
  t += (hash2(ctx.x, ctx.y, ctx.seed + 72) - 0.5) * 0.08 * ctx.grain;
  return pick(ctx, ctx.palette, tune(ctx, t));
}

function renderObsidian(ctx) {
  const n = fbm(ctx.u, ctx.v, 3, 4, ctx.seed + 2, 4, 0.55);
  const fleck = hash2(ctx.x, ctx.y, ctx.seed + 41);
  let t = 0.31 + (n - 0.5) * 0.7;
  if (fleck > 0.955) t = 0.72;
  if (fleck < 0.05) t = 0.08;
  return pick(ctx, ctx.palette, tune(ctx, t));
}

/* Earth-family renderers */
function renderDirt(ctx) {
  /* Crumbly soil: small clods lit from the top left, fine mottling, light crumbs and dark pits. */
  const cell = cellAt(ctx.u, ctx.v, cellCount(ctx.size, 3), ctx.seed + 13, 0.8);
  const mottle = fbm(ctx.u, ctx.v, 4, 4, ctx.seed + 90, 3, 0.55);
  let t = 0.46 + (mottle - 0.5) * 0.55 + (hash2(cell.id, 9, ctx.seed) - 0.5) * 0.2 - (cell.dx + cell.dy) * 0.16;
  if (cell.edge < 0.1) t -= 0.12;
  // Crumbs and pits come in pairs of pixels, so they read as grains rather than speckle.
  const crumb = hash2(Math.floor(ctx.x / 2), ctx.y, ctx.seed + 7);
  if (crumb > 1 - 0.05 * ctx.clutter) t += 0.2;
  else if (crumb < 0.05 * ctx.clutter) t -= 0.22;
  return pick(ctx, ctx.palette, tune(ctx, t));
}

function grassTop(ctx, palette = ctx.palette, origin = 0) {
  /* Grass seen from above: short upright blade strokes, light and dark, over a soft field. */
  const n = fbm(ctx.u, ctx.v, 4, 4, ctx.seed + 15 + origin, 3, 0.55);
  let t = 0.5 + (n - 0.5) * 0.45;
  const unit = Math.max(1, Math.round(ctx.size / 16));
  const length = 3 * unit;
  const column = Math.floor(ctx.x / unit);
  const shift = Math.floor(hash2(column, 1, ctx.seed + 23 + origin) * length);
  const along = mod(ctx.y + shift, ctx.size);
  const stroke = Math.floor(along / length);
  const blade = hash2(column, stroke, ctx.seed + 25 + origin);
  const tip = along % length < unit;
  if (blade > 1 - 0.26 * ctx.clutter) t += tip ? 0.24 : 0.14;
  else if (blade < 0.22 * ctx.clutter) t -= tip ? 0.1 : 0.2;
  return pick(ctx, palette, tune(ctx, t));
}

function renderGrassSide(ctx) {
  const size = ctx.size;
  const edgeBase = Math.max(2, Math.round(size * 0.23));
  const step = Math.max(1, Math.round(size / 16));
  const edge = edgeBase + Math.floor(hash2(ctx.x, 0, ctx.seed + 71) * edgeBase);
  const fringe = hash2(ctx.x, 1, ctx.seed + 33) > 0.8 ? step : 0;
  const greenZone = ctx.y < edge + fringe;
  if (greenZone) {
    const t = grassTop(ctx, ctx.palette, 3);
    return t;
  }
  if (ctx.y < edge + fringe + step) {
    return pick(ctx, ctx.dirtPalette, tune(ctx, 0.43 + (hash2(ctx.x, ctx.y, ctx.seed + 9) - 0.5) * 0.16));
  }
  const n = fbm(ctx.u, ctx.v, 4, 4, ctx.seed + 14, 4, 0.55);
  let t = 0.44 + (n - 0.5) * 0.62;
  if (hash2(ctx.x, ctx.y, ctx.seed + 4) < 0.05 * ctx.clutter) t -= 0.18;
  return pick(ctx, ctx.dirtPalette, tune(ctx, t));
}

function renderSand(ctx) {
  /* Fine, pale and low in contrast: soft diagonal ripples and single bright or dark grains. */
  const fine = hash2(ctx.x, ctx.y, ctx.seed + 92);
  const ripple = Math.sin((ctx.u * 2 + ctx.v * 3) * TAU + hash2(1, 2, ctx.seed + 18) * TAU);
  const n = fbm(ctx.u, ctx.v, 4, 4, ctx.seed + 18, 2);
  let t = 0.6 + (n - 0.5) * 0.18 + (ripple > 0.55 ? 0.09 : ripple < -0.6 ? -0.07 : 0);
  t += (fine - 0.5) * 0.06 * ctx.grain;
  if (fine > 1 - 0.06 * ctx.clutter) t += 0.16;
  else if (fine < 0.04 * ctx.clutter) t -= 0.16;
  return pick(ctx, ctx.palette, tune(ctx, t));
}

function renderSnow(ctx) {
  const n = fbm(ctx.u, ctx.v, 3, 3, ctx.seed + 21, 4);
  let t = 0.67 + (n - 0.5) * 0.2;
  const sparkle = hash2(ctx.x, ctx.y, ctx.seed + 5);
  if (sparkle > 0.94) t = 0.98;
  if (sparkle < 0.025) t -= 0.12;
  return pick(ctx, ctx.palette, tune(ctx, t));
}

function renderIce(ctx) {
  const w = worley(ctx.u, ctx.v, 2, ctx.seed + 51);
  const n = fbm(ctx.u, ctx.v, 3, 4, ctx.seed + 14, 4);
  let t = 0.5 + (n - 0.5) * 0.42;
  if (w.edge < 0.035) t -= 0.22;
  if (hash2(ctx.x, ctx.y, ctx.seed + 81) > 0.965) t += 0.2;
  return pick(ctx, ctx.palette, tune(ctx, t));
}

function renderMoss(ctx) {
  const n = fbm(ctx.u, ctx.v, 5, 5, ctx.seed + 12, 4, 0.58);
  let t = 0.47 + (n - 0.5) * 0.6;
  const clump = hash2(ctx.x, ctx.y, ctx.seed + 32);
  if (clump > 0.9) t += 0.1;
  return pick(ctx, ctx.palette, tune(ctx, t));
}

/* Wood-family renderers */
function renderPlanks(ctx) {
  const size = ctx.size;
  const boardH = Math.max(3, Math.round(size / 4));
  // Phase: the tile's top and bottom edges run through a board, not along a joint.
  const y = mod(ctx.y + Math.floor(boardH / 2), size);
  const row = Math.floor(y / boardH);
  const ly = y % boardH;
  const boardTone = hash2(row, 3, ctx.seed + 18) - 0.5;
  const grain = fbm(ctx.u, ctx.v, 1, 9, ctx.seed + 8, 4, 0.6);
  const knot = hash2(Math.floor(ctx.x / Math.max(2, size / 8)), row, ctx.seed + 71);
  const joint = Math.floor(hash2(row, 11, ctx.seed + 33) * size);
  let t = 0.5 + boardTone * 0.24 + (grain - 0.5) * 0.62;
  t += (hash2(ctx.x, ctx.y, ctx.seed + 4) - 0.5) * 0.08 * ctx.grain;
  if (ly === 0) {
    const seam = ctx.palette[0];
    return shiftRgb(seam, -10);
  }
  if (ctx.x === joint && ly > 0) {
    const seam = ctx.palette[0];
    return shiftRgb(seam, -7);
  }
  if (ly === 1) t += 0.075;
  if (ly === boardH - 1) t -= 0.08;
  if (knot > 0.94 && ly > 0 && ly < boardH - 1) t -= 0.2;
  return pick(ctx, ctx.palette, tune(ctx, t));
}

function renderLogSide(ctx) {
  /* Bark: vertical ridges that wander a little, dark crevices between them and a lit left
   * edge on each ridge. Ridges and wander are periodic, so the side tiles. */
  const ridgeAt = (x) => {
    const u = (x + 0.5) / ctx.size;
    const wander = (vnoise(u, ctx.v, 2, 2, ctx.seed + 3) - 0.5) * 0.12;
    return fbm(u + wander, ctx.v, 8, 1, ctx.seed + 2, 2, 0.4);
  };
  const ridge = ridgeAt(ctx.x);
  const left = ridgeAt(mod(ctx.x - 1, ctx.size));
  let t = 0.12 + ridge * 0.8;
  if (ridge < 0.36) t = 0.08 + ridge * 0.2;
  else if (ridge - left > 0.08) t += 0.14;
  t += (fbm(ctx.u, ctx.v, 4, 8, ctx.seed + 44, 2) - 0.5) * 0.16;
  t += (hash2(ctx.x, ctx.y, ctx.seed + 3) - 0.5) * 0.08 * ctx.grain;
  return pick(ctx, ctx.palette, tune(ctx, t));
}

function renderLogTop(ctx) {
  const size = ctx.size;
  const dx = (ctx.x + 0.5) / size - 0.5;
  const dy = (ctx.y + 0.5) / size - 0.5;
  const dist = Math.sqrt(dx * dx + dy * dy) * 2;
  const angle = Math.atan2(dy, dx) / TAU + 0.5;
  const wobble = fbm(ctx.u, ctx.v, 3, 3, ctx.seed + 5, 2) * 0.14;
  const rings = Math.sin((dist * 4.4 + wobble) * TAU) * 0.5 + 0.5;
  let t = 0.46 + rings * 0.23 - dist * 0.25;
  const border = Math.max(Math.abs(dx), Math.abs(dy));
  if (border > 0.39) t = 0.25 + rings * 0.06;
  if (dist < 0.08) t = 0.3;
  const crack = hash2(Math.floor(angle * 12), Math.floor(dist * 8), ctx.seed + 90) > 0.93 && dist > 0.12 && dist < 0.38;
  if (crack) t -= 0.19;
  return pick(ctx, ctx.palette, tune(ctx, t));
}

function renderLeaves(ctx) {
  const clump = fbm(ctx.u, ctx.v, 5, 5, ctx.seed + 9, 4, 0.55);
  const dark = fbm(ctx.u, ctx.v, 3, 3, ctx.seed + 51, 3);
  let t = 0.53 + (clump - 0.5) * 0.75 + (dark - 0.5) * 0.3;
  const cut = hash2(ctx.x, ctx.y, ctx.seed + 33);
  if (cut < 0.07 * ctx.clutter) t -= 0.3;
  if (cut > 0.95) t += 0.12;
  return pick(ctx, ctx.palette, tune(ctx, t));
}

/* Other-family renderers */
function renderNetherrack(ctx) {
  const strands = fbm(ctx.u, ctx.v, 6, 3, ctx.seed + 4, 4, 0.6);
  const n = fbm(ctx.u, ctx.v, 3, 3, ctx.seed + 21, 3);
  let t = 0.42 + (n - 0.5) * 0.45 + (strands - 0.5) * 0.55;
  if (hash2(ctx.x, ctx.y, ctx.seed + 66) > 0.93) t += 0.2;
  return pick(ctx, ctx.palette, tune(ctx, t));
}

function renderEndStone(ctx) {
  const w = worley(ctx.u, ctx.v, 4, ctx.seed + 77);
  const n = fbm(ctx.u, ctx.v, 3, 3, ctx.seed + 8, 3);
  let t = 0.58 + (n - 0.5) * 0.3 - w.d1 * 0.12;
  if (w.edge < 0.045) t -= 0.13;
  if (hash2(ctx.x, ctx.y, ctx.seed + 20) < 0.035) t += 0.15;
  return pick(ctx, ctx.palette, tune(ctx, t));
}

function renderPrismarine(ctx) {
  const tile = 4;
  // Phase: the tile's edges run through the middle of the small slabs, not along their joints.
  const x = mod(ctx.x + tile / 2, ctx.size);
  const y = mod(ctx.y + tile / 2, ctx.size);
  const gx = Math.floor(x / tile);
  const gy = Math.floor(y / tile);
  const lx = x % tile;
  const ly = y % tile;
  const tone = hash2(gx, gy, ctx.seed + 31) - 0.5;
  const n = fbm(ctx.u, ctx.v, 4, 4, ctx.seed + 9, 3);
  let t = 0.5 + tone * 0.18 + (n - 0.5) * 0.35;
  if (lx === 0 || ly === 0) t -= 0.15;
  if (ly === 1) t += 0.07;
  return pick(ctx, ctx.palette, tune(ctx, t));
}

function renderTerracotta(ctx) {
  const n = fbm(ctx.u, ctx.v, 4, 4, ctx.seed + 6, 4);
  const fine = fbm(ctx.u, ctx.v, 2, 9, ctx.seed + 19, 2);
  let t = 0.52 + (n - 0.5) * 0.34 + (fine - 0.5) * 0.12;
  if (hash2(ctx.x, ctx.y, ctx.seed + 5) < 0.04) t -= 0.1;
  return pick(ctx, ctx.palette, tune(ctx, t));
}

function renderWool(ctx) {
  const weaveX = (ctx.x + Math.floor(ctx.y / 2)) % 2 === 0 ? 0.035 : -0.035;
  const weaveY = (ctx.y + Math.floor(ctx.x / 2)) % 2 === 0 ? 0.025 : -0.025;
  const n = fbm(ctx.u, ctx.v, 3, 4, ctx.seed + 11, 4);
  let t = 0.58 + (n - 0.5) * 0.2 + weaveX + weaveY;
  return pick(ctx, ctx.palette, tune(ctx, t));
}

/* Ore overlays */
const ORE_STYLE = {
  gold: { count: 4, radius: 0.108, shape: 'nugget', rim: true },
  diamond: { count: 4, radius: 0.105, shape: 'diamond', rim: true },
  redstone: { count: 7, radius: 0.058, shape: 'speck', rim: false },
  emerald: { count: 4, radius: 0.095, shape: 'shard', rim: true },
  copper: { count: 5, radius: 0.085, shape: 'nugget', rim: true },
  lapis: { count: 5, radius: 0.08, shape: 'cluster', rim: true },
};

/* Whether offset (ax, ay) lies in a vein of radius r, grown by `grow` pixels for its rim. */
function oreInside(style, ax, ay, r, grow = 0) {
  const R = r + grow;
  if (style.shape === 'diamond') return ax + ay <= R + 0.4;
  if (style.shape === 'shard') return ax + ay * 0.6 <= R + 0.6;
  if (style.shape === 'speck') return ax <= 1 + grow && ay <= 1 + grow && ax + ay <= 1 + grow;
  return ax * ax + ay * ay <= R * R + 0.4;
}

/* Moves any accent step whose OKLab lightness is within `gap` of the host's middle shade away
 * from it (lighter or darker, whichever is nearer), keeping its hue and chroma, so a vein
 * always reads against its rock. */
function contrastAccent(accent, host, gap = 0.17) {
  const [hostL] = rgbToOklab(host);
  return accent.map((rgb) => {
    const [L, a, b] = rgbToOklab(rgb);
    if (Math.abs(L - hostL) >= gap) return rgb;
    const up = hostL + gap <= 0.96;
    const down = hostL - gap >= 0.12;
    const target = (L >= hostL && up) || !down ? hostL + gap : hostL - gap;
    return oklchToRgb(clamp(target, 0.05, 0.97), Math.hypot(a, b), Math.atan2(b, a));
  });
}

function paintOre(buf, ctx, oreAccent) {
  const size = ctx.size;
  const accent = contrastAccent(oreAccent, ctx.palette[Math.floor(ctx.palette.length / 2)]);
  const style = ORE_STYLE[ctx.material.ore] || ORE_STYLE.gold;
  const random = mulberry32(ctx.seed + 800);
  const blobs = [];
  for (let i = 0; i < style.count; i++) {
    const cx = Math.floor(random() * size);
    const cy = Math.floor(random() * size);
    const r = Math.max(1, Math.round(size * style.radius * (0.7 + random() * 0.6)));
    blobs.push({ cx, cy, r, seed: Math.floor(random() * 1e6) });
  }
  /* A vein of radius two or more casts an unbroken one-pixel shadow along its lower right, in
   * a darkened shade of the host, so it stays visible however light or cold the rock is
   * tinted. The shadow goes down first and the veins over it. */
  const rim = mixRgb(ctx.palette[0], [22, 20, 26], 0.45);
  for (const { cx, cy, r } of blobs) {
    if (r < 2) continue;
    for (let oy = -r - 1; oy <= r + 1; oy++) {
      for (let ox = -r - 1; ox <= r + 1; ox++) {
        if (ox + oy < 1) continue;
        if (!oreInside(style, Math.abs(ox), Math.abs(oy), r, 1)) continue;
        if (oreInside(style, Math.abs(ox), Math.abs(oy), r)) continue;
        put(buf, size, mod(cx + ox, size), mod(cy + oy, size), rim);
      }
    }
  }
  for (const blob of blobs) {
    const { cx, cy, r } = blob;
    for (let oy = -r; oy <= r; oy++) {
      for (let ox = -r; ox <= r; ox++) {
        const ax = Math.abs(ox);
        const ay = Math.abs(oy);
        if (!oreInside(style, ax, ay, r)) continue;
        const x = mod(cx + ox, size);
        const y = mod(cy + oy, size);
        /* Lit from the top left in zones (light, middle, shade) rather than a per-pixel
         * checker, so a vein reads as one lump instead of speckle. */
        const lean = ox + oy;
        const top = accent.length - 1;
        const color = lean <= -1 ? accent[top] : lean <= 0 ? accent[top - 1] : lean <= 1 ? accent[top - 2] : accent[1];
        put(buf, size, x, y, color);
      }
    }
    if (style.rim && r > 2) {
      const glintX = mod(cx - 1, size);
      const glintY = mod(cy - 1, size);
      put(buf, size, glintX, glintY, [255, 255, 244]);
    }
  }
}

/* Recolours a pixel unlike all four neighbours (wrapping, so tiling holds) to the colour most of
 * them share (the nearest one on a tie): short ramps then read as surfaces, not salt and pepper. */
function despeckle(buf, size) {
  const source = buf.slice();
  const key = (x, y) => {
    const i = (mod(y, size) * size + mod(x, size)) * 4;
    return (source[i] << 16) | (source[i + 1] << 8) | source[i + 2];
  };
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const own = key(x, y);
      const around = [key(x + 1, y), key(x - 1, y), key(x, y + 1), key(x, y - 1)];
      if (around.includes(own)) continue;
      const counts = new Map();
      for (const k of around) counts.set(k, (counts.get(k) || 0) + 1);
      const distance = (k) => Math.abs(((k >> 16) & 255) - ((own >> 16) & 255))
        + Math.abs(((k >> 8) & 255) - ((own >> 8) & 255)) + Math.abs((k & 255) - (own & 255));
      let best = null;
      for (const [k, n] of counts) {
        if (best === null || n > counts.get(best) || (n === counts.get(best) && distance(k) < distance(best))) best = k;
      }
      const i = (y * size + x) * 4;
      buf[i] = (best >> 16) & 255;
      buf[i + 1] = (best >> 8) & 255;
      buf[i + 2] = best & 255;
    }
  }
}

/* Modifier overlays */
function drawCracks(buf, ctx, intensity = 1) {
  const size = ctx.size;
  const cells = size <= 16 ? 3 : 4;
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const u = (x + 0.5) / size;
      const v = (y + 0.5) / size;
      const w = worley(u, v, cells, ctx.seed + 313);
      if (w.edge < 0.018 * intensity) {
        const p = getPx(buf, size, x, y);
        put(buf, size, x, y, shiftRgb(p, -46 * intensity));
      }
    }
  }
}

function mossOverlay(buf, ctx, intensity = 1, greenPalette, darkPalette) {
  const size = ctx.size;
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const u = (x + 0.5) / size;
      const v = (y + 0.5) / size;
      const n = fbm(u, v, 4, 4, ctx.seed + 777, 4, 0.56);
      const sideBias = ctx.face === 'side' && y < size * 0.42 ? 0.06 : 0;
      if (n > 0.62 - intensity * 0.03 - sideBias) {
        const fine = hash2(x, y, ctx.seed + 41);
        const idx = clamp(Math.floor((n - 0.5) * 7 + fine * 0.8), 1, greenPalette.length - 1);
        const base = getPx(buf, size, x, y);
        const moss = greenPalette[idx];
        const alpha = 0.56 + fine * 0.34;
        put(buf, size, x, y, mixRgb(base, moss, alpha));
        if (fine < 0.13) {
          const yy = mod(y + 1, size);
          put(buf, size, x, yy, mixRgb(getPx(buf, size, x, yy), darkPalette[1], 0.35));
        }
      }
    }
  }
}

function fleckOverlay(buf, ctx, accent) {
  const size = ctx.size;
  const random = mulberry32(ctx.seed + 909);
  const count = Math.max(5, Math.round(size * 0.68));
  /* A fleck takes the accent step that stands out from the rock under it (dark steps on light
   * or cold-tinted rock, light steps on dark rock), so flecks stay visible in any tint. */
  const lum = (rgb) => rgb[0] * 0.3 + rgb[1] * 0.59 + rgb[2] * 0.11;
  for (let i = 0; i < count; i++) {
    const x = Math.floor(random() * size);
    const y = Math.floor(random() * size);
    const step = Math.floor(random() * 3);
    const base = getPx(buf, size, x, y);
    const color = lum(base) > lum(accent[3]) - 10 ? accent[step] : accent[3 + step];
    put(buf, size, x, y, mixRgb(base, color, 0.86));
    if (random() > 0.58) {
      const x2 = mod(x + (random() > 0.5 ? 1 : -1), size);
      const base2 = getPx(buf, size, x2, y);
      put(buf, size, x2, y, mixRgb(base2, color, 0.56));
    }
    if (random() > 0.8) {
      const y2 = mod(y + 1, size);
      const base3 = getPx(buf, size, x, y2);
      put(buf, size, x, y2, mixRgb(base3, accent[2], 0.4));
    }
  }
}

function glowOverlay(buf, ctx, accent) {
  const size = ctx.size;
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const h = hash2(x, y, ctx.seed + 515);
      if (h > 0.965) {
        const base = getPx(buf, size, x, y);
        put(buf, size, x, y, mixRgb(base, accent[accent.length - 1], 0.82));
        if (h > 0.988) {
          put(buf, size, x, mod(y + 1, size), mixRgb(getPx(buf, size, x, mod(y + 1, size)), accent[2], 0.28));
        }
      }
    }
  }
}

function frostOverlay(buf, ctx) {
  const size = ctx.size;
  const frost = [208, 236, 242];
  const bright = [245, 253, 255];
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const n = fbm((x + 0.5) / size, (y + 0.5) / size, 3, 4, ctx.seed + 606, 3);
      const h = hash2(x, y, ctx.seed + 87);
      if (n > 0.57) {
        const base = getPx(buf, size, x, y);
        put(buf, size, x, y, mixRgb(base, frost, 0.22 + (n - 0.57) * 0.9));
      }
      if (h > 0.976) put(buf, size, x, y, bright);
    }
  }
}

function ancientOverlay(buf, ctx) {
  const size = ctx.size;
  const patina = [95, 116, 83];
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const base = getPx(buf, size, x, y);
      const l = (base[0] + base[1] + base[2]) / 3;
      const n = fbm((x + 0.5) / size, (y + 0.5) / size, 3, 3, ctx.seed + 404, 3);
      let next = mixRgb(base, [l, l, l], 0.2);
      if (n > 0.6) next = mixRgb(next, patina, 0.14);
      if (hash2(x, y, ctx.seed + 44) < 0.03) next = shiftRgb(next, -35);
      put(buf, size, x, y, next);
    }
  }
}

function burnedOverlay(buf, ctx) {
  const size = ctx.size;
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const n = fbm((x + 0.5) / size, (y + 0.5) / size, 3, 4, ctx.seed + 121, 4);
      if (n > 0.53) {
        const base = getPx(buf, size, x, y);
        const amount = 0.2 + (n - 0.53) * 0.9;
        put(buf, size, x, y, mixRgb(base, [31, 27, 24], amount));
      }
      if (hash2(x, y, ctx.seed + 9) > 0.982) {
        put(buf, size, x, y, [223, 113, 50]);
      }
    }
  }
}

function gildedOverlay(buf, ctx, gold) {
  const size = ctx.size;
  const random = mulberry32(ctx.seed + 2024);
  const flecks = Math.max(4, Math.round(size * 0.45));
  for (let i = 0; i < flecks; i++) {
    const x = Math.floor(random() * size);
    const y = Math.floor(random() * size);
    const color = gold[Math.floor(random() * (gold.length - 2)) + 2];
    put(buf, size, x, y, color);
    if (random() > 0.5) put(buf, size, mod(x + 1, size), y, gold[gold.length - 1]);
    if (random() > 0.6) put(buf, size, x, mod(y + 1, size), gold[2]);
  }
}

function crystalOverlay(buf, ctx, accent) {
  const size = ctx.size;
  const random = mulberry32(ctx.seed + 6060);
  const count = Math.max(3, Math.round(size * 0.18));
  for (let i = 0; i < count; i++) {
    const cx = Math.floor(random() * size);
    const cy = Math.floor(random() * size);
    const r = ctx.size <= 16 ? 1 : 2;
    for (let oy = -r; oy <= r; oy++) {
      for (let ox = -r; ox <= r; ox++) {
        if (Math.abs(ox) + Math.abs(oy) > r + 0.5) continue;
        const x = mod(cx + ox, size);
        const y = mod(cy + oy, size);
        const isCore = ox === 0 && oy === 0;
        const color = isCore ? [240, 255, 251] : ox + oy < 0 ? accent[accent.length - 1] : accent[Math.max(1, accent.length - 3)];
        const base = getPx(buf, size, x, y);
        put(buf, size, x, y, mixRgb(base, color, isCore ? 0.9 : 0.76));
      }
    }
  }
}

function wetOverlay(buf, ctx) {
  const size = ctx.size;
  for (let y = 0; y < size; y++) {
    const depth = y / Math.max(1, size - 1);
    for (let x = 0; x < size; x++) {
      let base = getPx(buf, size, x, y);
      if (depth > 0.55 && hash2(x, y, ctx.seed + 70) > 0.5) {
        base = shiftRgb(base, -8 - depth * 12);
      }
      if (hash2(x, y, ctx.seed + 81) > 0.986) base = mixRgb(base, [220, 245, 239], 0.4);
      put(buf, size, x, y, base);
    }
  }
}

function flowerOverlay(buf, ctx) {
  const size = ctx.size;
  if (ctx.face === 'bottom') return;
  const random = mulberry32(ctx.seed + 505);
  const count = Math.max(2, Math.round(size / 8));
  const petals = [[242, 241, 218], [238, 213, 91], [220, 105, 128], [157, 194, 233]];
  for (let i = 0; i < count; i++) {
    const x = Math.floor(random() * size);
    const y = Math.floor(random() * (size * 0.55));
    const color = petals[Math.floor(random() * petals.length)];
    put(buf, size, x, y, color);
    if (random() > 0.45) put(buf, size, mod(x + 1, size), y, shiftRgb(color, -22));
    put(buf, size, x, mod(y + 1, size), [78, 127, 54]);
  }
}

/* Family renderers */
function renderGlass(ctx) {
  const size = ctx.size;
  const edge = Math.min(ctx.x, ctx.y, size - 1 - ctx.x, size - 1 - ctx.y);
  const edgeBand = Math.max(1, Math.round(size * 0.08));
  if (edge < edgeBand) {
    ctx.alpha = edge === 0 ? 235 : 190;
    const shine = hash2(ctx.x, ctx.y, ctx.seed + 13) > 0.6 ? 1 : 0;
    return pick(ctx, ctx.palette, 0.74 + shine * 0.08);
  }
  ctx.alpha = 0;
  return [220, 240, 240];
}

function renderStainedGlass(ctx) {
  const size = ctx.size;
  const edge = Math.min(ctx.x, ctx.y, size - 1 - ctx.x, size - 1 - ctx.y);
  const edgeBand = Math.max(1, Math.round(size * 0.09));
  const n = fbm(ctx.u, ctx.v, 3, 3, ctx.seed + 71, 3);
  if (edge < edgeBand) {
    ctx.alpha = edge === 0 ? 235 : 180;
    return pick(ctx, ctx.palette, 0.72 + (n - 0.5) * 0.18);
  }
  ctx.alpha = 118 + Math.round(n * 34);
  if (hash2(ctx.x, ctx.y, ctx.seed + 5) > 0.972) ctx.alpha = 210;
  return pick(ctx, ctx.palette, 0.58 + (n - 0.5) * 0.22);
}

function renderConcrete(ctx) {
  const n = fbm(ctx.u, ctx.v, 3, 3, ctx.seed + 17, 4);
  const fine = fbm(ctx.u, ctx.v, 8, 8, ctx.seed + 31, 2);
  const t = 0.56 + (n - 0.5) * 0.12 + (fine - 0.5) * 0.05;
  return pick(ctx, ctx.palette, tune(ctx, t));
}

function renderMetal(ctx) {
  const size = ctx.size;
  const panel = Math.max(4, Math.round(size / 4));
  const x = ctx.x;
  const y = ctx.y;
  const border = x % panel === 0 || y % panel === 0 || x === size - 1 || y === size - 1;
  const highlight = x % panel === 1 || y % panel === 1;
  const n = fbm(ctx.u, ctx.v, 5, 5, ctx.seed + 33, 4);
  let t = 0.58 + (n - 0.5) * 0.16;
  if (border) t = 0.31;
  else if (highlight) t = 0.78;
  if (hash2(x, y, ctx.seed + 9) > 0.982) t = 0.9;
  const rgb = pick(ctx, ctx.palette, tune(ctx, t));
  if (border) return shiftRgb(rgb, -18);
  return rgb;
}

function renderCopper(ctx) {
  /* Copper sheet on a small ramp: a broad diagonal sheen and small hammer marks lit from the
   * top left. Patina gathers in the marks' creases and spreads with each ageing stage; it is drawn from its own small
   * ramp, which follows the tint like the metal does. No blending, so the colours stay few. */
  const stage = Number(ctx.material.stage) || 0;
  const cell = cellAt(ctx.u, ctx.v, cellCount(ctx.size, 3), ctx.seed + 41, 0.6);
  const sheen = Math.sin((ctx.u + ctx.v) * TAU + hash2(2, 3, ctx.seed + 40) * TAU);
  let t = 0.55 + sheen * 0.2 - (cell.dx + cell.dy) * 0.26;
  if (cell.edge < 0.08 && hash2(cell.id, 5, ctx.seed) < 0.5) t -= 0.12;
  if (stage > 0) {
    const field = fbm(ctx.u, ctx.v, 3, 3, ctx.seed + 77, 3, 0.55) + (cell.edge < 0.2 ? 0.1 : 0);
    const threshold = [1, 0.68, 0.52, 0.34][Math.min(3, stage)];
    if (field > threshold) return pick(ctx, ctx.patinaPalette, tuneClean(ctx, t + (field - threshold) * 0.4), false);
  }
  return pick(ctx, ctx.metalPalette, tuneClean(ctx, t), false);
}

function renderLeavesCutout(ctx) {
  /* A cut-out canopy: overlapping clumps of leaves, each lit from the top left and darker at
   * its rim, with see-through gaps where the clumps do not meet. */
  const cell = cellAt(ctx.u, ctx.v, cellCount(ctx.size, 4), ctx.seed + 9, 0.75);
  const reach = 0.56 + (vnoise(ctx.u, ctx.v, 4, 4, ctx.seed + 121) - 0.5) * 0.3;
  const hole = hash2(ctx.x, ctx.y, ctx.seed + 33) < 0.03 * ctx.clutter;
  if (cell.d1 > reach || hole) {
    ctx.alpha = 0;
    return ctx.palette[1];
  }
  let t = 0.56 + (hash2(cell.id, 7, ctx.seed) - 0.5) * 0.24 - (cell.dx + cell.dy) * 0.28;
  if (cell.d1 > reach - 0.14) t -= 0.12;
  return pick(ctx, ctx.palette, tuneClean(ctx, t), false);
}

/* ---------- U14: shaped faces drawn from the material's own (tinted) ramp ---------- */

export const FACE_VARIANTS = [
  'polished', 'pillar_side', 'pillar_top', 'stripped_side', 'stripped_top',
  'door_top', 'door_bottom', 'trapdoor', 'block_front', 'block_front_lit', 'portal', 'portal_frame',
  'bed_top', 'bed_side', 'bed_foot', 'cake_top', 'cake_side', 'cake_inner', 'cake_bottom',
  'sign_board', 'sign_post', 'worktable_front', 'barrel_front',
];

/* The wood a bed frame or a sign post is made of when the material is not wood itself. */
const FRAME_WOOD = '#a87b4d';

/* Pixel position on a 16-unit grid, whatever the size, so shapes scale with the face. */
const grid = (ctx) => [Math.floor((ctx.x * 16) / ctx.size), Math.floor((ctx.y * 16) / ctx.size)];

function renderPolished(ctx) {
  const [gx, gy] = grid(ctx);
  let t = 0.56 + (fbm(ctx.u, ctx.v, 3, 3, ctx.seed + 5, 2) - 0.5) * 0.12;
  if (gx === 0 || gy === 0) t = 0.8;
  else if (gx === 15 || gy === 15) t = 0.24;
  else if (gx === 1 || gy === 1) t = 0.66;
  return pick(ctx, ctx.palette, tuneClean(ctx, t), false);
}

function renderPillarSide(ctx) {
  const [gx, gy] = grid(ctx);
  if (gy <= 1 || gy >= 14) return pick(ctx, ctx.palette, tuneClean(ctx, gy === 0 || gy === 14 ? 0.78 : 0.3), false);
  const flute = gx % 4;
  const t = flute === 0 ? 0.25 : flute === 1 ? 0.75 : flute === 2 ? 0.58 : 0.45;
  return pick(ctx, ctx.palette, tuneClean(ctx, t + (hash2(gx, gy, ctx.seed + 3) - 0.5) * 0.06), false);
}

function renderPillarTop(ctx) {
  const [gx, gy] = grid(ctx);
  const ring = Math.min(gx, gy, 15 - gx, 15 - gy);
  const t = ring === 0 ? 0.3 : ring === 1 ? 0.78 : ring === 3 ? 0.32 : ring >= 5 ? 0.62 + (hash2(gx, gy, ctx.seed) - 0.5) * 0.08 : 0.55;
  return pick(ctx, ctx.palette, tuneClean(ctx, t), false);
}

function renderStrippedSide(ctx) {
  // Bare wood: long, fine grain lines running up the face, no bark.
  const grainLine = fbm(ctx.u, ctx.v, 6, 1, ctx.seed + 9, 3, 0.5);
  const t = 0.5 + (grainLine - 0.5) * 0.7 + (hash2(ctx.x, ctx.y, ctx.seed + 2) - 0.5) * 0.05;
  return pick(ctx, ctx.palette, tuneClean(ctx, t), false);
}

function renderStrippedTop(ctx) {
  const dx = (ctx.x + 0.5) / ctx.size - 0.5;
  const dy = (ctx.y + 0.5) / ctx.size - 0.5;
  const dist = Math.sqrt(dx * dx + dy * dy) * 2;
  const rings = Math.sin((dist * 4.4 + fbm(ctx.u, ctx.v, 3, 3, ctx.seed + 5, 2) * 0.14) * TAU) * 0.5 + 0.5;
  const edge = Math.max(Math.abs(dx), Math.abs(dy)) > 0.44;
  return pick(ctx, ctx.palette, tuneClean(ctx, edge ? 0.62 : 0.45 + rings * 0.25), false);
}

function renderDoor(ctx, part) {
  const [gx, gy] = grid(ctx);
  const frame = gx <= 1 || gx >= 14 || (part === 'top' ? gy <= 1 : gy >= 14);
  if (frame) return pick(ctx, ctx.palette, tuneClean(ctx, gx <= 1 || gy <= 1 ? 0.62 : 0.3), false);
  if (part === 'top' && gy >= 3 && gy <= 10 && gx >= 3 && gx <= 12 && gx !== 7 && gx !== 8 && gy !== 6) {
    ctx.alpha = 0; // window panes
    return ctx.palette[0];
  }
  if (part === 'bottom' && gx === 3 && (gy === 4 || gy === 10)) return pick(ctx, ctx.palette, 0.05, false); // hinge pins
  const board = Math.floor((gx - 2) / 4);
  const t = (gx - 2) % 4 === 3 ? 0.3 : 0.52 + (hash2(board, part === 'top' ? 1 : 2, ctx.seed) - 0.5) * 0.12;
  return pick(ctx, ctx.palette, tuneClean(ctx, t), false);
}

function renderTrapdoor(ctx) {
  const [gx, gy] = grid(ctx);
  if (gx <= 1 || gy <= 1 || gx >= 14 || gy >= 14) return pick(ctx, ctx.palette, tuneClean(ctx, gx <= 1 || gy <= 1 ? 0.65 : 0.3), false);
  const hole = (gx - 2) % 4 >= 1 && (gx - 2) % 4 <= 2 && (gy - 2) % 4 >= 1 && (gy - 2) % 4 <= 2;
  if (hole) {
    ctx.alpha = 0;
    return ctx.palette[0];
  }
  return pick(ctx, ctx.palette, tuneClean(ctx, (gy - 2) % 4 === 0 ? 0.62 : 0.45), false);
}

function renderBlockFront(ctx, lit) {
  // A furnace-like front: a lit top band, a face of the material, a dark mouth low in the middle.
  const [gx, gy] = grid(ctx);
  if (gy <= 2) return pick(ctx, ctx.palette, tuneClean(ctx, gy === 0 ? 0.85 : 0.65), false);
  const mouth = gx >= 4 && gx <= 11 && gy >= 8 && gy <= 13;
  if (mouth) {
    if (gy === 8) return pick(ctx, ctx.palette, 0.08, false);
    if (!lit) return pick(ctx, ctx.palette, gy >= 12 ? 0.12 : 0, false);
    const glow = 1 - Math.abs(gx - 7.5) / 5 - (13 - gy) / 10;
    return pick(ctx, ctx.glow, clamp(0.3 + glow * 0.7), false);
  }
  if (gx >= 3 && gx <= 12 && gy >= 7 && gy <= 14) return pick(ctx, ctx.palette, tuneClean(ctx, gy === 14 ? 0.3 : 0.75), false);
  return renderPolished(ctx);
}

function renderPortal(ctx) {
  // A swirl that turns with ctx.frame and tiles; partly see-through.
  const turn = (ctx.frame || 0) / Math.max(1, ctx.frames || 1);
  const a = fbm(ctx.u + turn, ctx.v, 3, 3, ctx.seed + 11, 3, 0.55);
  const b = fbm(ctx.u, ctx.v - turn, 4, 4, ctx.seed + 13, 2, 0.5);
  const swirl = Math.sin((a * 2 + b + turn) * TAU) * 0.5 + 0.5;
  ctx.alpha = 170 + Math.round(swirl * 60);
  return pick(ctx, ctx.palette, clamp(0.2 + swirl * 0.75), false);
}

function renderPortalFrame(ctx) {
  const [gx, gy] = grid(ctx);
  const inset = Math.abs(gx - 7.5) + Math.abs(gy - 7.5) <= 4;
  if (inset) return pick(ctx, ctx.glow, clamp(0.4 + (7.5 - gx + 7.5 - gy) * 0.06), false);
  return renderPolished(ctx);
}

/* ---------- U14 parity faces: bed, cake, sign and job-site fronts ---------- */

function woodRamp(ctx) {
  return ctx.material.group === 'Wood' ? ctx.palette : ctx.frameWood;
}

function renderBed(ctx, part) {
  const [gx, gy] = grid(ctx);
  if (part === 'top') {
    // The head half from above: a pale pillow across the top, the blanket below with a fold.
    if (gy >= 1 && gy <= 5 && gx >= 2 && gx <= 13) return pick(ctx, ctx.pale, clamp(0.6 + (gy === 1 ? 0.3 : gy === 5 ? -0.3 : 0) + (gx === 2 ? 0.2 : 0)), false);
    const fold = gy === 7 || gy === 8;
    return pick(ctx, ctx.palette, tuneClean(ctx, fold ? (gy === 7 ? 0.8 : 0.3) : 0.55 + (gx % 5 === 0 ? -0.08 : 0)), false);
  }
  if (part === 'foot') {
    // The foot half from above: blanket with its edge turned down at the foot.
    if (gy >= 13) return pick(ctx, ctx.palette, tuneClean(ctx, gy === 13 ? 0.78 : 0.32), false);
    return pick(ctx, ctx.palette, tuneClean(ctx, 0.55 + (gx % 5 === 0 ? -0.08 : 0) + (gy % 6 === 0 ? 0.06 : 0)), false);
  }
  // Side: nine pixels high, blanket over a wooden frame on two legs; the rest see-through.
  if (gy < 7) { ctx.alpha = 0; return ctx.palette[0]; }
  if (gy <= 9) return pick(ctx, ctx.palette, tuneClean(ctx, gy === 7 ? 0.78 : 0.5), false);
  const wood = woodRamp(ctx);
  if (gy <= 12) return pick(ctx, wood, gy === 10 ? 0.7 : 0.45, false);
  if (gx <= 2 || gx >= 13) return pick(ctx, wood, gx === 0 || gx === 13 ? 0.6 : 0.35, false);
  ctx.alpha = 0;
  return ctx.palette[0];
}

function renderCake(ctx, part) {
  const [gx, gy] = grid(ctx);
  const berry = (x, y) => (x * 7 + y * 5 + ctx.seed) % 11 === 0;
  if (part === 'top') {
    // Frosting from above with berries; the rim one shade darker.
    const rim = gx <= 1 || gy <= 1 || gx >= 14 || gy >= 14;
    if (!rim && berry(gx, gy)) return pick(ctx, ctx.glow, 0.6, false);
    return pick(ctx, ctx.pale, rim ? 0.55 : 0.85, false);
  }
  if (part === 'bottom') return pick(ctx, ctx.palette, tuneClean(ctx, 0.3 + (hash2(gx, gy, ctx.seed) - 0.5) * 0.1), false);
  // Side and inner: eight pixels high. Side: a frosting band with drips over the sponge;
  // inner: the cut face, sponge with a layer of filling.
  if (gy < 8) { ctx.alpha = 0; return ctx.palette[0]; }
  if (part === 'side') {
    const drip = gy === 10 && (gx * 3 + ctx.seed) % 5 === 0;
    if (gy <= 9 || drip) return pick(ctx, ctx.pale, gy === 8 ? 0.95 : 0.75, false);
  }
  if (gy === 12) return pick(ctx, ctx.glow, 0.5, false);
  return pick(ctx, ctx.palette, tuneClean(ctx, 0.6 + (hash2(gx, gy, ctx.seed + 3) > 0.8 ? 0.15 : 0)), false);
}

function renderSign(ctx, part) {
  const [gx, gy] = grid(ctx);
  const wood = woodRamp(ctx);
  if (part === 'post') {
    // A square post two pixels wide down the middle; the rest see-through.
    if (gx === 7 || gx === 8) return pick(ctx, wood, gx === 7 ? 0.65 : 0.4, false);
    ctx.alpha = 0;
    return wood[0];
  }
  // A board: a frame round planks laid across, with a lit top edge.
  if (gy === 0 || gx === 0) return pick(ctx, wood, 0.8, false);
  if (gy === 15 || gx === 15) return pick(ctx, wood, 0.2, false);
  return pick(ctx, wood, (gy - 1) % 5 === 4 ? 0.35 : 0.55 + (hash2(Math.floor(gx / 4), gy, ctx.seed) - 0.5) * 0.1, false);
}

function renderWorktable(ctx) {
  // A work table's front: a thick top, a body of boards and two dark cubbies with tools.
  const [gx, gy] = grid(ctx);
  const wood = woodRamp(ctx);
  if (gy <= 2) return pick(ctx, wood, gy === 0 ? 0.85 : 0.6, false);
  if (gy >= 5 && gy <= 10 && ((gx >= 2 && gx <= 6) || (gx >= 9 && gx <= 13))) {
    if (gy === 5) return pick(ctx, wood, 0.2, false);
    const tool = (gx === 4 && gy >= 6 && gy <= 9) || (gx === 11 && gy >= 7) || (gx === 10 && gy === 7);
    return tool ? pick(ctx, ctx.frameWood, 0.75, false) : pick(ctx, wood, 0.05, false);
  }
  return pick(ctx, wood, (gx % 4 === 3 ? 0.35 : 0.55), false);
}

function renderBarrel(ctx) {
  // A barrel's front: vertical staves bound by two iron hoops.
  const [gx, gy] = grid(ctx);
  const wood = woodRamp(ctx);
  if (gy === 3 || gy === 12) return pick(ctx, ctx.iron, gy === 3 ? 0.7 : 0.55, false);
  if (gy === 4 || gy === 13) return pick(ctx, ctx.iron, 0.3, false);
  return pick(ctx, wood, gx % 4 === 3 ? 0.3 : gx % 4 === 0 ? 0.65 : 0.5, false);
}

/* Main generator */
export function renderTextureBuffer(params = {}) {
  const material = getMaterial(params.materialId);
  const size = params.size || 16;
  const seed = Number(params.seed) || 1;
  const finish = FINISH_CONFIG[params.finish] || FINISH_CONFIG.balanced;
  const face = params.face || 'side';
  const mods = new Set(params.modifiers || []);
  const promptColor = params.promptColor || null;
  const accentHex = params.accent || material.accent || '#b8e264';
  const theme = params.theme || null;

  /* A grey tint (saturation under GREY_TINT_SATURATION) only darkens or lightens: the material
   * keeps its own hue and saturation instead of being lifted into a colour (U5). */
  const colouredTint = promptColor && Number(promptColor.sat) >= GREY_TINT_SATURATION;
  const hueTarget = colouredTint ? promptColor.hue : null;
  const satTarget = colouredTint ? Math.max(promptColor.sat, 0.24) : null;
  const lightShift = promptColor ? Number(promptColor.light) || 0 : 0;
  /* The OKLab hue of the colour asked (the tint at its own lightness): every tinted ramp holds it. */
  let anchor = null;
  if (colouredTint) {
    const [, aa, ab] = rgbToOklab(hslToRgb(hueTarget + (params.hue || 0), promptColor.sat, clamp(hexToHsl(material.base).l + lightShift)));
    anchor = Math.atan2(ab, aa);
  }

  const ownRamp = Array.isArray(params.palette) && params.palette.length >= 2
    ? params.palette.map((hex) => hexToRgb(hex))
    : null;
  /* U21: tintStrength (0..1) blends each tinted step back towards the material's own step in
   * OKLab, so a mild tint keeps what makes the material itself. 1 (the default) is the full tint. */
  const strength = Number.isFinite(params.tintStrength) ? clamp(params.tintStrength) : 1;
  const soften = (tinted, own) => (strength >= 1 || !promptColor
    ? tinted
    : tinted.map((rgb, i) => mixOklab(own[i] || own[own.length - 1], rgb, strength)));
  const mainOptions = {
    hue: params.hue || 0,
    count: size <= 16 ? 8 : size <= 32 ? 10 : 12,
    spread: 0.4,
  };
  const palette = ownRamp || soften(buildPalette(material.base, {
    ...mainOptions,
    hueTarget,
    satTarget,
    light: lightShift,
    anchor,
    keepChroma: Boolean(promptColor) && !colouredTint,
  }), buildPalette(material.base, mainOptions));

  const accent = buildPalette(accentHex, {
    hue: params.accentHue || 0,
    count: 6,
    spread: 0.46,
    satBoost: 0.06,
  });

  const overlayBase = params.overlayAccent || (mods.has('gilded')
    ? '#e9c253'
    : mods.has('crystal')
      ? '#5ee8df'
      : mods.has('glowing')
        ? '#b9ee6a'
        : mods.has('flecked')
          ? '#e5bf58'
          : material.accent || '#b8e264');
  const overlayAccent = buildPalette(overlayBase, {
    hue: params.overlayAccentHue || params.accentHue || 0,
    count: 6,
    spread: 0.48,
    satBoost: 0.07,
  });

  const greenPalette = buildPalette(face === 'top' && material.type === 'grass' ? material.base : NATURAL_GREEN, {
    hue: params.hue || 0,
    count: 8,
    spread: 0.43,
    satBoost: 0.08,
  });
  const darkPalette = buildPalette(NATURAL_DARK, { hue: params.hue || 0, count: 5, spread: 0.34 });
  /* The soil under a grass side stays soil: a tint colours the grass, not the dirt. */
  const dirtBase = material.dirt || '#79573d';
  const dirtPalette = buildPalette(dirtBase, {
    hue: params.hue || 0,
    count: 8,
    spread: 0.38,
  });

  /* Copper: a short metal ramp and a shorter patina ramp; a tint moves both to its hue. */
  let copperRamps = material.type !== 'copper' ? null : ownRamp ? { metal: ownRamp, patina: ownRamp } : copperPalettes(material, {
    hue: params.hue || 0,
    hueTarget,
    satTarget,
    light: lightShift,
    anchor,
    keepChroma: Boolean(promptColor) && !colouredTint,
  });
  if (copperRamps && !ownRamp && strength < 1 && promptColor) {
    const own = copperPalettes(material, { hue: params.hue || 0 });
    copperRamps = { metal: soften(copperRamps.metal, own.metal), patina: soften(copperRamps.patina, own.patina) };
  }

  /* A finish part given on its own (U4) replaces that part of the finish. */
  const part = (name) => (Number.isFinite(params[name]) ? clamp(params[name], 0, 3) : finish[name]);

  const ctx = {
    size,
    seed,
    face,
    material,
    palette,
    metalPalette: copperRamps?.metal,
    patinaPalette: copperRamps?.patina,
    accent,
    greenPalette,
    dirtPalette,
    depth: (0.55 + (params.contrast ?? 55) / 100 * 1.05) * part('depth'),
    grain: ((params.grain ?? 55) / 100) * finish.grain,
    dither: part('dither'),
    clutter: part('clutter'),
    x: 0,
    y: 0,
    u: 0,
    v: 0,
    /* Shaped faces glow in the accent asked for, else orange for a lit front, else the material's. */
    glow: buildPalette(params.overlayAccent || (params.variant === 'block_front_lit' ? '#f0a030' : material.accent || '#b8e264'), { count: 6, spread: 0.46, satBoost: 0.06 }),
    /* Parity faces: a pale ramp (pillow, frosting), frame wood and iron for hoops. */
    pale: buildPalette('#ece6da', { count: 5, spread: 0.3 }),
    frameWood: buildPalette(FRAME_WOOD, { count: 6, spread: 0.4 }),
    iron: buildPalette('#8a8a90', { count: 5, spread: 0.4 }),
    frame: Number(params.frame) || 0,
    frames: Number(params.frames) || 1,
  };

  const buf = new Uint8ClampedArray(size * size * 4);
  let mode = material.type;
  if (material.type === 'grass') mode = face === 'top' ? 'grassTop' : face === 'bottom' ? 'dirt' : 'grassSide';
  if (material.type === 'log') mode = face === 'side' ? 'logSide' : 'logTop';
  if (params.variant && FACE_VARIANTS.includes(params.variant)) mode = `variant:${params.variant}`;

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      ctx.x = x;
      ctx.y = y;
      ctx.u = (x + 0.5) / size;
      ctx.v = (y + 0.5) / size;
      ctx.alpha = 255;
      let rgb;
      switch (mode) {
        case 'stone': rgb = renderStone(ctx); break;
        case 'cobble': rgb = renderCobble(ctx); break;
        case 'bricks': rgb = renderBricks(ctx); break;
        case 'deepslate': rgb = renderDeepslate(ctx); break;
        case 'gravel': rgb = renderGravel(ctx); break;
        case 'obsidian': rgb = renderObsidian(ctx); break;
        case 'dirt': rgb = renderDirt(ctx); break;
        case 'grassTop': rgb = grassTop(ctx); break;
        case 'grassSide': rgb = renderGrassSide(ctx); break;
        case 'sand': rgb = renderSand(ctx); break;
        case 'snow': rgb = renderSnow(ctx); break;
        case 'ice': rgb = renderIce(ctx); break;
        case 'moss': rgb = renderMoss(ctx); break;
        case 'planks': rgb = renderPlanks(ctx); break;
        case 'logSide': rgb = renderLogSide(ctx); break;
        case 'logTop': rgb = renderLogTop(ctx); break;
        case 'leaves': rgb = renderLeaves(ctx); break;
        case 'netherrack': rgb = renderNetherrack(ctx); break;
        case 'endstone': rgb = renderEndStone(ctx); break;
        case 'prismarine': rgb = renderPrismarine(ctx); break;
        case 'terracotta': rgb = renderTerracotta(ctx); break;
        case 'wool': rgb = renderWool(ctx); break;
        case 'glass': rgb = renderGlass(ctx); break;
        case 'stained_glass': rgb = renderStainedGlass(ctx); break;
        case 'concrete': rgb = renderConcrete(ctx); break;
        case 'metal': rgb = renderMetal(ctx); break;
        case 'copper': rgb = renderCopper(ctx); break;
        case 'leaves_cutout': rgb = renderLeavesCutout(ctx); break;
        case 'variant:polished': rgb = renderPolished(ctx); break;
        case 'variant:pillar_side': rgb = renderPillarSide(ctx); break;
        case 'variant:pillar_top': rgb = renderPillarTop(ctx); break;
        case 'variant:stripped_side': rgb = renderStrippedSide(ctx); break;
        case 'variant:stripped_top': rgb = renderStrippedTop(ctx); break;
        case 'variant:door_top': rgb = renderDoor(ctx, 'top'); break;
        case 'variant:door_bottom': rgb = renderDoor(ctx, 'bottom'); break;
        case 'variant:trapdoor': rgb = renderTrapdoor(ctx); break;
        case 'variant:block_front': rgb = renderBlockFront(ctx, false); break;
        case 'variant:block_front_lit': rgb = renderBlockFront(ctx, true); break;
        case 'variant:portal': rgb = renderPortal(ctx); break;
        case 'variant:portal_frame': rgb = renderPortalFrame(ctx); break;
        case 'variant:bed_top': rgb = renderBed(ctx, 'top'); break;
        case 'variant:bed_side': rgb = renderBed(ctx, 'side'); break;
        case 'variant:bed_foot': rgb = renderBed(ctx, 'foot'); break;
        case 'variant:cake_top': rgb = renderCake(ctx, 'top'); break;
        case 'variant:cake_side': rgb = renderCake(ctx, 'side'); break;
        case 'variant:cake_inner': rgb = renderCake(ctx, 'inner'); break;
        case 'variant:cake_bottom': rgb = renderCake(ctx, 'bottom'); break;
        case 'variant:sign_board': rgb = renderSign(ctx, 'board'); break;
        case 'variant:sign_post': rgb = renderSign(ctx, 'post'); break;
        case 'variant:worktable_front': rgb = renderWorktable(ctx); break;
        case 'variant:barrel_front': rgb = renderBarrel(ctx); break;
        case 'ore': {
          rgb = material.host === 'deepslate' ? renderDeepslate(ctx) : renderStone(ctx);
          break;
        }
        default: rgb = renderStone(ctx);
      }
      put(buf, size, x, y, rgb, ctx.alpha);
    }
  }

  if (mode === 'copper') despeckle(buf, size);
  if (mode === 'ore') paintOre(buf, ctx, accent);

  if (mods.has('mossy')) mossOverlay(buf, ctx, 1, greenPalette, darkPalette);
  if (mods.has('cracked')) drawCracks(buf, ctx, 1);
  if (mods.has('glowing')) glowOverlay(buf, ctx, overlayAccent);
  if (mods.has('frosted')) frostOverlay(buf, ctx);
  if (mods.has('ancient')) ancientOverlay(buf, ctx);
  if (mods.has('burned')) burnedOverlay(buf, ctx);
  if (mods.has('gilded')) gildedOverlay(buf, ctx, overlayAccent);
  if (mods.has('flecked')) fleckOverlay(buf, ctx, overlayAccent);
  if (mods.has('crystal')) crystalOverlay(buf, ctx, overlayAccent);
  if (theme === 'celestial') celestialOverlay(buf, ctx, accent);
  if (mods.has('wet')) wetOverlay(buf, ctx);
  if (mods.has('flowery')) flowerOverlay(buf, ctx);

  const colorSet = [...new Set(palette.slice(1, 7).map((rgb) => rgb.join(',')))]
    .map((s) => s.split(',').map(Number));

  return {
    buffer: buf,
    size,
    face,
    material,
    palette,
    swatches: colorSet.map((rgb) => `#${rgb.map((v) => v.toString(16).padStart(2, '0')).join('')}`),
    accentSwatches: accent.slice(2, 5).map((rgb) => `#${rgb.map((v) => v.toString(16).padStart(2, '0')).join('')}`),
    overlayAccentSwatches: overlayAccent.slice(2, 5).map((rgb) => `#${rgb.map((v) => v.toString(16).padStart(2, '0')).join('')}`),
    modifiers: [...mods],
  };
}


/* Title helpers */
const MODIFIER_LABELS = Object.fromEntries(MODIFIER_WORDS.map((modifier) => [modifier.id, modifier.label]));
const NAME_ORDER = ['ancient', 'burned', 'cracked', 'frosted', 'gilded', 'mossy', 'glowing', 'flecked', 'wet', 'flowery'];

export function textureTitle(materialId, modifiers = []) {
  const material = getMaterial(materialId);
  const pre = NAME_ORDER.filter((modifier) => modifiers.includes(modifier))
    .slice(0, 2)
    .map((modifier) => MODIFIER_LABELS[modifier]);
  return [...pre, material.name].join(' ');
}

export function modifierLabel(id) {
  return MODIFIER_LABELS[id] || id;
}

function normalizeHex(value) {
  if (!value) return null;
  const hex = String(value).trim();
  return /^#[0-9a-f]{6}$/i.test(hex) ? hex.toLowerCase() : null;
}

function cleanPrompt(value) {
  return String(value || '')
    .replace(/[\u0000-\u001f\u007f]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 360);
}

function clampInt(value, min, max, fallback) {
  const number = Number(value);
  if (!Number.isFinite(number)) return fallback;
  return Math.max(min, Math.min(max, Math.round(number)));
}

function normalizeModifiers(value) {
  const list = Array.isArray(value)
    ? value
    : String(value || '').split(',').map((item) => item.trim()).filter(Boolean);
  return [...new Set(list.filter((item) => MODIFIER_LABELS[item]))];
}

/* A tint is an absolute colour; the palette reads a hue, a saturation and a lightness offset
 * from the material's own base, so the ramp centres on the tint's lightness. */
function tintToPromptColor(hex, material) {
  const own = hexToHsl(hex);
  const base = hexToHsl(material.base);
  return { hue: own.h, sat: own.s, light: own.l - base.l, tint: hex };
}

function normalizePromptColor(value) {
  const hue = Number(value.hue ?? value.h);
  const sat = Number(value.sat ?? value.s);
  const light = Number(value.light ?? 0);
  return {
    ...value,
    hue: Number.isFinite(hue) ? hue : 0,
    sat: Number.isFinite(sat) ? clamp(sat) : 0,
    light: Number.isFinite(light) ? clamp(light, -1, 1) : 0,
  };
}

function resolveRecipe(options = {}) {
  const prompt = cleanPrompt(options.prompt);
  const parsed = parsePrompt(prompt);
  const supplied = options.recipe && typeof options.recipe === 'object' ? options.recipe : {};
  const rawMaterial = supplied.materialId || supplied.id || options.materialId || options.material
    || (typeof options.recipe === 'string' ? options.recipe : '') || parsed.materialId || 'stone';
  const materialId = getMaterial(rawMaterial).id;
  const material = getMaterial(materialId);
  const explicitModifiers = supplied.modifiers ?? options.modifiers;
  const modifiers = explicitModifiers === undefined || explicitModifiers === null
    ? parsed.modifiers
    : normalizeModifiers(explicitModifiers);
  const size = clampInt(supplied.size ?? options.size, 1, 512, 16);
  const seed = clampInt(supplied.seed ?? options.seed, 1, 999999999, 1);
  const face = ['side', 'top', 'bottom'].includes(supplied.face ?? options.face)
    ? supplied.face ?? options.face
    : 'side';
  const finish = FINISHES.some((item) => item.id === (supplied.finish ?? options.finish))
    ? supplied.finish ?? options.finish
    : 'balanced';
  const grain = clampInt(supplied.grain ?? options.grain, 0, 100, 58);
  const contrast = clampInt(supplied.contrast ?? options.contrast, 0, 100, 55);
  const hue = clampInt(supplied.hue ?? options.hue, -180, 180, 0);

  const palette = normalizePalette(supplied.palette ?? options.palette);
  const variantRaw = supplied.variant ?? options.variant;
  const variant = FACE_VARIANTS.includes(variantRaw) ? variantRaw : null;
  const frames = variant === 'portal' ? clampInt(supplied.frames ?? options.frames, 1, 32, 1) : 1;
  const depth = finishPart(supplied.depth ?? options.depth);
  const dither = finishPart(supplied.dither ?? options.dither);
  const clutter = finishPart(supplied.clutter ?? options.clutter);
  const rawStrength = supplied.tintStrength ?? options.tintStrength;
  const tintStrength = rawStrength === undefined || rawStrength === null || rawStrength === '' || !Number.isFinite(Number(rawStrength))
    ? null
    : clamp(Number(rawStrength));
  const tint = normalizeHex(supplied.tint ?? options.tint);
  let promptColor = supplied.promptColor && typeof supplied.promptColor === 'object'
    ? normalizePromptColor(supplied.promptColor)
    : tint ? tintToPromptColor(tint, material) : null;
  let accent = normalizeHex(supplied.accent ?? options.accent ?? parsed.accent);
  if (parsed.color) {
    if (parsed.colorAsAccent) accent ||= parsed.color.hex;
    else if (!promptColor) {
      promptColor = {
        name: parsed.color.name,
        hue: parsed.color.hue,
        sat: parsed.color.sat,
        light: parsed.color.light || 0,
      };
    }
  }
  if (!accent) {
    if (modifiers.includes('gilded')) accent = '#e9c253';
    else if (modifiers.includes('crystal')) accent = '#5ee8df';
    else if (modifiers.includes('glowing')) accent = '#b9ee6a';
    else if (modifiers.includes('flecked')) accent = '#e5bf58';
    else if (material.accent) accent = material.accent;
  }

  return {
    prompt,
    theme: parsed.theme || supplied.theme || options.theme || null,
    materialId,
    materialName: material.name,
    modifiers,
    accent,
    promptColor,
    seed,
    size,
    face,
    finish,
    grain,
    contrast,
    hue,
    palette,
    depth,
    dither,
    clutter,
    tintStrength,
    variant,
    frames,
  };
}

/* A person's own ramp (U2): two to eight #rrggbb colours, darkest first. Anything else is null. */
function normalizePalette(value) {
  if (!Array.isArray(value)) return null;
  const colours = value.map(normalizeHex);
  if (colours.length < 2 || colours.length > 8 || colours.some((hex) => !hex)) return null;
  return colours;
}

/* A finish part (U4): a multiplier from 0 to 3 that replaces the finish's own, or null. */
function finishPart(value) {
  if (value === undefined || value === null || value === '') return null;
  const number = Number(value);
  return Number.isFinite(number) ? clamp(number, 0, 3) : null;
}

/** The promptColor a tint resolves to for a material: what generate({ tint }) uses. */
export function promptColorFromTint(hex, materialId) {
  const tint = normalizeHex(hex);
  return tint ? tintToPromptColor(tint, getMaterial(materialId)) : null;
}

/**
 * Generate one deterministic texture face.
 * @param {object} [options]
 * @param {string} [options.prompt]
 * @param {object|string} [options.recipe] Material recipe object or material id.
 * @param {number} [options.seed=1]
 * @param {number} [options.size=16]
 * @param {'side'|'top'|'bottom'} [options.face='side']
 * @param {'rugged'|'balanced'|'smooth'} [options.finish='balanced']
 * @param {number} [options.grain=58]
 * @param {number} [options.contrast=55]
 * @param {number} [options.hue=0]
 * @returns {{width:number,height:number,rgba:Uint8ClampedArray,recipe:object,version:string}}
 */
export function generate(options = {}) {
  if (options.kind === 'item') return generateItemShape(options);
  if (options.kind === 'plant') return generatePlantShape(options);
  if (options.kind === 'painting') {
    return generatePainting({ width: options.width, height: options.height, scene: options.scene, palette: normalizePalette(options.palette), seed: options.seed });
  }
  if (options.kind === 'icon' || options.kind === 'particle') {
    const colour = normalizeHex(options.tint) || normalizeHex(options.colour ?? options.color);
    const draw = options.kind === 'icon' ? generateIcon : generateParticle;
    return draw({ shape: options.shape, colour, frames: options.frames, seed: options.seed });
  }
  const recipe = resolveRecipe(options);
  if (recipe.frames > 1) return generateFrames(recipe);
  const texture = renderTextureBuffer({
    materialId: recipe.materialId,
    seed: recipe.seed,
    size: recipe.size,
    face: recipe.face,
    finish: recipe.finish,
    grain: recipe.grain,
    contrast: recipe.contrast,
    hue: recipe.hue,
    modifiers: recipe.modifiers,
    promptColor: recipe.promptColor,
    overlayAccent: recipe.accent,
    theme: recipe.theme,
    palette: recipe.palette,
    depth: recipe.depth,
    dither: recipe.dither,
    clutter: recipe.clutter,
    tintStrength: recipe.tintStrength,
    variant: recipe.variant,
  });
  return {
    width: texture.size,
    height: texture.size,
    rgba: texture.buffer,
    recipe: { ...recipe, engineVersion: ENGINE_VERSION },
    version: ENGINE_VERSION,
  };
}

/* An animated face (a portal) as a vertical strip of `frames` frames, the way packs animate. */
function generateFrames(recipe) {
  const size = recipe.size;
  const rgba = new Uint8ClampedArray(size * size * 4 * recipe.frames);
  for (let frame = 0; frame < recipe.frames; frame++) {
    const texture = renderTextureBuffer({
      materialId: recipe.materialId, seed: recipe.seed, size, face: recipe.face, finish: recipe.finish,
      grain: recipe.grain, contrast: recipe.contrast, hue: recipe.hue, modifiers: recipe.modifiers,
      promptColor: recipe.promptColor, overlayAccent: recipe.accent, theme: recipe.theme, palette: recipe.palette,
      depth: recipe.depth, dither: recipe.dither, clutter: recipe.clutter, tintStrength: recipe.tintStrength,
      variant: recipe.variant, frame, frames: recipe.frames,
    });
    rgba.set(texture.buffer, frame * size * size * 4);
  }
  return { width: size, height: size * recipe.frames, rgba, recipe: { ...recipe, engineVersion: ENGINE_VERSION }, version: ENGINE_VERSION };
}

/* U7: generate({ kind: 'item', shape, tint | promptColor | colour | palette, secondColor, seed, size }).
 * A promptColor's `light` is an offset from mid lightness (0.5): an item has no material base. */
function generateItemShape(options) {
  const supplied = options.recipe && typeof options.recipe === 'object' ? options.recipe : {};
  const pick = (key) => supplied[key] ?? options[key];
  let colour = normalizeHex(pick('tint')) || normalizeHex(pick('colour') ?? pick('color'));
  const promptColor = pick('promptColor');
  if (!colour && promptColor && typeof promptColor === 'object') {
    const pc = normalizePromptColor(promptColor);
    const rgb = hslToRgb(pc.hue, pc.sat, clamp(0.5 + pc.light));
    colour = `#${rgb.map((v) => v.toString(16).padStart(2, '0')).join('')}`;
  }
  const second = pick('secondColor');
  let secondColor = normalizeHex(typeof second === 'string' ? second : null);
  if (!secondColor && second && typeof second === 'object') {
    const pc = normalizePromptColor(second);
    secondColor = `#${hslToRgb(pc.hue, pc.sat, clamp(0.5 + pc.light)).map((v) => v.toString(16).padStart(2, '0')).join('')}`;
  }
  const shape = pick('shape') || 'sword';
  const picture = generateItemPicture({
    kind: shape,
    material: pick('material'),
    colour,
    secondColor,
    palette: normalizePalette(pick('palette')),
    state: pick('state'),
    trained: pick('trained'),
    model: pick('model'),
    seed: pick('seed'),
    size: pick('size'),
  });
  return { ...picture, recipe: { ...picture.recipe, kind: 'item', shape: picture.recipe.kind } };
}

/* U13: generate({ kind: 'plant', shape, stage, tint | promptColor | colour | palette, secondColor }). */
function generatePlantShape(options) {
  const supplied = options.recipe && typeof options.recipe === 'object' ? options.recipe : {};
  const pick = (key) => supplied[key] ?? options[key];
  const hexOf = (value) => {
    if (typeof value === 'string') return normalizeHex(value);
    if (!value || typeof value !== 'object') return null;
    const pc = normalizePromptColor(value);
    return `#${hslToRgb(pc.hue, pc.sat, clamp(0.5 + pc.light)).map((v) => v.toString(16).padStart(2, '0')).join('')}`;
  };
  return generatePlantSprite({
    shape: pick('shape'),
    stage: pick('stage'),
    colour: hexOf(pick('tint')) || hexOf(pick('colour') ?? pick('color')) || hexOf(pick('promptColor')),
    secondColor: hexOf(pick('secondColor')),
    palette: normalizePalette(pick('palette')),
    seed: pick('seed'),
    size: pick('size'),
  });
}

export function generateSet(options = {}) {
  const recipe = resolveRecipe({ ...options, face: 'side' });
  const faces = {};
  for (const face of ['side', 'top', 'bottom']) {
    const texture = renderTextureBuffer({
      materialId: recipe.materialId,
      seed: recipe.seed,
      size: recipe.size,
      face,
      finish: recipe.finish,
      grain: recipe.grain,
      contrast: recipe.contrast,
      hue: recipe.hue,
      modifiers: recipe.modifiers,
      promptColor: recipe.promptColor,
      overlayAccent: recipe.accent,
      theme: recipe.theme,
      palette: recipe.palette,
      depth: recipe.depth,
      dither: recipe.dither,
      clutter: recipe.clutter,
      tintStrength: recipe.tintStrength,
    });
    faces[face] = {
      width: texture.size,
      height: texture.size,
      rgba: texture.buffer,
    };
  }
  return {
    width: recipe.size,
    height: recipe.size,
    version: ENGINE_VERSION,
    recipe: { ...recipe, engineVersion: ENGINE_VERSION },
    faces,
  };
}

export function listMaterials() {
  return MATERIALS.map((material) => ({ ...material, keywords: [...material.keywords] }));
}

export function listModifiers() {
  return MODIFIER_WORDS.map(({ id, label, words }) => ({ id, label, words: [...words] }));
}

export { ENGINE_VERSION as version };
