/* Blockloom learning — models of a picture family learned from example pictures, and pictures
 * drawn from those models. Statistics and templates, no neural network: deterministic, small,
 * DOM-free and offline. The trainer (scripts/train.mjs) reads the person's pictures and writes
 * the models to core/trained/; generate() draws from them.
 *
 * A model of a 16 x 16 item shape holds:
 *  - silhouette: how often each pixel is part of the item once the examples are centred (0..1);
 *  - parts: which pixels are the recoloured main part and which a second part that keeps its own
 *    colours (a wooden handle, a cork), found by splitting the colours in two;
 *  - shading: how many shades, their lightness steps, the hue turn from shade to light, where
 *    the light comes from, how much noise, and where highlights sit;
 *  - outline: whether the pictures have a dark outline and how dark it is against the shading.
 */
export const LEARN_FORMAT = 1;

const N = 16;
const clamp = (v, min = 0, max = 1) => Math.min(max, Math.max(min, v));
const round = (v, digits = 4) => Math.round(v * 10 ** digits) / 10 ** digits;

function hash(x, y, seed) {
  let h = Math.imul((x | 0) + 0x9e3779b9, 0x85ebca6b);
  h ^= Math.imul((y | 0) + 0x7f4a7c15, 0xc2b2ae35);
  h ^= Math.imul((seed | 0) + 0x27d4eb2f, 0x165667b1);
  h = Math.imul(h ^ (h >>> 15), 0x2c1b3c6d);
  h = Math.imul(h ^ (h >>> 12), 0x297a2d39);
  h ^= h >>> 15;
  return (h >>> 0) / 4294967295;
}

/* ---------- OKLab ---------- */

const toLinear = (c) => { const v = c / 255; return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; };
const toSrgb = (v) => { const c = v <= 0.0031308 ? v * 12.92 : 1.055 * v ** (1 / 2.4) - 0.055; return Math.round(clamp(c) * 255); };

export function rgbToOklab([r8, g8, b8]) {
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
  let chroma = Math.max(0, C);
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
  const grey = toSrgb(clamp(L) ** 3);
  return [grey, grey, grey];
}

const hexToRgb = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
const rgbToHex = (rgb) => `#${rgb.map((v) => v.toString(16).padStart(2, '0')).join('')}`;
const turn = (a, b) => { let d = b - a; while (d > Math.PI) d -= 2 * Math.PI; while (d < -Math.PI) d += 2 * Math.PI; return d; };

/* ---------- reading examples ---------- */

/* An example centred on its centre of mass: the seen pixels' colours in OKLab, and its rim. */
function centred(image) {
  let sx = 0, sy = 0, n = 0;
  for (let i = 0; i < N * N; i++) {
    if (image.rgba[i * 4 + 3] > 0) { sx += i % N; sy += Math.floor(i / N); n += 1; }
  }
  const dx = n ? Math.round(7.5 - sx / n) : 0;
  const dy = n ? Math.round(7.5 - sy / n) : 0;
  const seen = new Uint8Array(N * N);
  const lab = new Array(N * N).fill(null);
  const rgb = new Array(N * N).fill(null);
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const i = (y * N + x) * 4;
    if (image.rgba[i + 3] === 0) continue;
    const X = x + dx, Y = y + dy;
    if (X < 0 || Y < 0 || X >= N || Y >= N) continue;
    const j = Y * N + X;
    seen[j] = 1;
    rgb[j] = [image.rgba[i], image.rgba[i + 1], image.rgba[i + 2]];
    lab[j] = rgbToOklab(rgb[j]);
  }
  const rim = new Uint8Array(N * N);
  const at = (x, y) => (x < 0 || y < 0 || x >= N || y >= N ? 0 : seen[y * N + x]);
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    if (seen[y * N + x] && (!at(x - 1, y) || !at(x + 1, y) || !at(x, y - 1) || !at(x, y + 1))) rim[y * N + x] = 1;
  }
  return { seen, lab, rgb, rim };
}

/* Two colour groups by k-means on OKLab (lightness counted a fifth: parts differ by colour more
 * than by shade), started from the two most
 * different colours so the result does not depend on order. */
function twoGroups(colours) {
  if (colours.length < 2) return { centres: colours.length ? [colours[0], colours[0]] : [], labels: colours.map(() => 0) };
  const key = (c) => [c[0] * 0.2, c[1], c[2]];
  const d2 = (a, b) => { const p = key(a), q = key(b); return (p[0] - q[0]) ** 2 + (p[1] - q[1]) ** 2 + (p[2] - q[2]) ** 2; };
  let a = colours[0];
  for (const c of colours) if (d2(c, colours[0]) > d2(a, colours[0])) a = c;
  let b = a;
  for (const c of colours) if (d2(c, a) > d2(b, a)) b = c;
  let centres = [a, b];
  let labels = [];
  for (let step = 0; step < 12; step++) {
    labels = colours.map((c) => (d2(c, centres[0]) <= d2(c, centres[1]) ? 0 : 1));
    centres = [0, 1].map((k) => {
      const group = colours.filter((_, i) => labels[i] === k);
      if (!group.length) return centres[k];
      return [0, 1, 2].map((ch) => group.reduce((s, c) => s + c[ch], 0) / group.length);
    });
  }
  return { centres, labels };
}

function quantile(sorted, q) {
  if (!sorted.length) return 0;
  const at = clamp(q) * (sorted.length - 1);
  const lo = Math.floor(at), hi = Math.ceil(at);
  return sorted[lo] + (sorted[hi] - sorted[lo]) * (at - lo);
}

/* ---------- learning ---------- */

/**
 * Learn a model from example pictures of one shape: 16 x 16 RGBA ({ width, height, rgba }),
 * see-through ground. Pure and deterministic: the same pictures in any order give the same model.
 */
export function learnItemModel(images, { shape = 'item' } = {}) {
  const examples = images
    .filter((image) => image.width === N && image.height === N)
    .map(centred)
    .sort((p, q) => (p.lab.join() < q.lab.join() ? -1 : 1));
  if (!examples.length) throw new Error('no 16 x 16 pictures to learn from');
  const count = examples.length;

  // Silhouette: how often each pixel is seen.
  const silhouette = new Array(N * N).fill(0);
  for (const e of examples) for (let i = 0; i < N * N; i++) silhouette[i] += e.seen[i] / count;

  // Outline: is the rim darker than what it encloses?
  let rimL = 0, rimN = 0, innerL = 0, innerN = 0;
  for (const e of examples) for (let i = 0; i < N * N; i++) {
    if (!e.seen[i]) continue;
    if (e.rim[i]) { rimL += e.lab[i][0]; rimN += 1; } else { innerL += e.lab[i][0]; innerN += 1; }
  }
  const outlineRatio = rimN && innerN ? (rimL / rimN) / (innerL / innerN) : 1;
  const outline = outlineRatio < 0.8;

  // Parts: split the inner colours in two; the larger group is the recoloured main part.
  const inner = [];
  for (const e of examples) for (let i = 0; i < N * N; i++) if (e.seen[i] && (!outline || !e.rim[i])) inner.push(e.lab[i]);
  const { centres, labels } = twoGroups(inner);
  const separation = centres.length === 2 ? Math.hypot(centres[0][0] - centres[1][0], centres[0][1] - centres[1][1], centres[0][2] - centres[1][2]) : 0;
  const twoParts = separation > 0.12;
  const sizes = [0, 1].map((k) => labels.filter((l) => l === k).length);
  const mainLabel = sizes[0] >= sizes[1] ? 0 : 1;
  const votes = Array.from({ length: N * N }, () => [0, 0]);
  let k = 0;
  for (const e of examples) for (let i = 0; i < N * N; i++) {
    if (!e.seen[i] || (outline && e.rim[i])) continue;
    votes[i][labels[k] === mainLabel ? 0 : 1] += 1;
    k += 1;
  }
  const parts = votes.map(([main, second]) => (main + second === 0 ? -1 : !twoParts || main >= second ? 0 : 1));

  // Shading of the main part: shades, steps, hue turn, light direction, noise, highlights.
  const shadeCounts = [];
  const offsets = [];
  const hueTurns = [];
  let gx = 0, gy = 0, noise = 0;
  const highlight = new Array(N * N).fill(0);
  const mainLab = [];
  for (const e of examples) {
    const pts = [];
    for (let i = 0; i < N * N; i++) {
      if (e.seen[i] && parts[i] === 0 && !(outline && e.rim[i])) pts.push({ i, x: i % N, y: Math.floor(i / N), lab: e.lab[i] });
    }
    if (pts.length < 3) continue;
    pts.forEach((p) => mainLab.push(p.lab));
    const meanL = pts.reduce((s, p) => s + p.lab[0], 0) / pts.length;
    shadeCounts.push(new Set(pts.map((p) => Math.round(p.lab[0] / 0.02))).size);
    pts.forEach((p) => offsets.push(p.lab[0] - meanL));
    const sorted = [...pts].sort((p, q) => p.lab[0] - q.lab[0]);
    const third = Math.max(1, Math.floor(sorted.length / 3));
    // The hue turn from shade to light, learned only where both ends have a real colour: the
    // hue of a near-grey is noise.
    const meanAB = (list) => [1, 2].map((ch) => list.reduce((s, p) => s + p.lab[ch], 0) / list.length);
    const dark = meanAB(sorted.slice(0, third));
    const lit = meanAB(sorted.slice(-third));
    if (Math.hypot(...dark) > 0.03 && Math.hypot(...lit) > 0.03) {
      hueTurns.push(clamp(turn(Math.atan2(dark[1], dark[0]), Math.atan2(lit[1], lit[0])), -0.35, 0.35));
    }
    // Light: a least-squares plane of lightness over x and y.
    const mx = pts.reduce((s, p) => s + p.x, 0) / pts.length;
    const my = pts.reduce((s, p) => s + p.y, 0) / pts.length;
    let sxx = 0, syy = 0, sxy = 0, sxl = 0, syl = 0;
    for (const p of pts) {
      const X = p.x - mx, Y = p.y - my, Lc = p.lab[0] - meanL;
      sxx += X * X; syy += Y * Y; sxy += X * Y; sxl += X * Lc; syl += Y * Lc;
    }
    // A little ridge keeps the plane steady when the pixels lie along a line (a blade, a
    // handle), where x and y move together; the slope is bounded to a sensible light.
    const ridge = pts.length * 0.5;
    const det = (sxx + ridge) * (syy + ridge) - sxy * sxy || 1;
    const a = clamp(((sxl * (syy + ridge)) - syl * sxy) / det, -0.06, 0.06);
    const b = clamp(((syl * (sxx + ridge)) - sxl * sxy) / det, -0.06, 0.06);
    gx += a / count; gy += b / count;
    let residual = 0;
    for (const p of pts) residual += (p.lab[0] - meanL - a * (p.x - mx) - b * (p.y - my)) ** 2;
    noise += Math.sqrt(residual / pts.length) / count;
    const top = sorted[Math.floor(sorted.length * 0.9)].lab[0];
    for (const p of pts) if (p.lab[0] >= top) highlight[p.i] += 1 / count;
  }
  const shades = clamp(Math.round(quantile([...shadeCounts].sort((p, q) => p - q), 0.5) || 4), 2, 8);
  const sortedOffsets = [...offsets].sort((p, q) => p - q);
  const steps = Array.from({ length: shades }, (_, s) => round(quantile(sortedOffsets, (s + 0.5) / shades)));
  const hueTurn = hueTurns.length ? hueTurns.reduce((s, v) => s + v, 0) / hueTurns.length : 0;
  const mainMean = mainLab.length ? [0, 1, 2].map((ch) => mainLab.reduce((s, c) => s + c[ch], 0) / mainLab.length) : [0.6, 0, 0];

  // The second part keeps its own colours: a short ramp from its pixels' lightness quantiles.
  let second = null;
  if (twoParts) {
    const list = [];
    for (const e of examples) for (let i = 0; i < N * N; i++) if (e.seen[i] && parts[i] === 1 && !(outline && e.rim[i])) list.push(e.lab[i]);
    if (list.length) {
      const byL = [...list].sort((p, q) => p[0] - q[0]);
      second = [0.15, 0.5, 0.85].map((q) => {
        const c = byL[Math.round(q * (byL.length - 1))];
        return rgbToHex(oklchToRgb(c[0], Math.hypot(c[1], c[2]), Math.atan2(c[2], c[1])));
      });
    }
  }

  // Each example's own silhouette, centred, as 16 row bitmasks: drawn shapes start from these,
  // so they keep the crisp edges of real pictures.
  const exemplars = examples.map((e) => Array.from({ length: N }, (_, y) => {
    let bits = 0;
    for (let x = 0; x < N; x++) if (e.seen[y * N + x]) bits |= 1 << x;
    return bits;
  }));

  return {
    format: LEARN_FORMAT,
    family: 'item',
    shape,
    examples: count,
    exemplars,
    silhouette: silhouette.map((v) => round(v, 3)),
    parts,
    outline: { on: outline, ratio: round(clamp(outlineRatio, 0.2, 1), 3) },
    shading: {
      shades,
      steps,
      hueTurn: round(hueTurn),
      light: [round(gx), round(gy)],
      noise: round(noise),
      highlight: highlight.map((v) => round(v, 3)),
    },
    colour: rgbToHex(oklchToRgb(mainMean[0], Math.hypot(mainMean[1], mainMean[2]), Math.atan2(mainMean[2], mainMean[1]))),
    second,
  };
}

/* ---------- drawing ---------- */

/** A short, stable fingerprint of a model, recorded in a picture's recipe. */
export function modelHash(model) {
  const text = JSON.stringify(model);
  let h = 2166136261;
  for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 16777619);
  return (h >>> 0).toString(16).padStart(8, '0');
}

/**
 * Draw a 16 x 16 picture from a model in `colour` (#rrggbb, or the model's own). The seed picks
 * the silhouette: seeds 1 to n take the n examples' own silhouettes in turn, later seeds the
 * learned map at a threshold with the pixels along its edge varied. Returns RGBA.
 */
export function drawFromModel(model, { colour, seed = 1 } = {}) {
  const shape = new Uint8Array(N * N);
  const exemplars = model.exemplars || [];
  if (seed >= 1 && seed <= exemplars.length) {
    const rows = exemplars[seed - 1];
    for (let i = 0; i < N * N; i++) shape[i] = (rows[Math.floor(i / N)] >> (i % N)) & 1;
  } else {
    const thresholds = [0.5, 0.42, 0.58, 0.46, 0.54, 0.5];
    const tau = thresholds[(seed - 1) % thresholds.length];
    for (let i = 0; i < N * N; i++) {
      const x = i % N, y = Math.floor(i / N);
      const p = model.silhouette[i];
      const edge = Math.abs(p - tau) < 0.12;
      shape[i] = edge ? (p + (hash(x, y, seed) - 0.5) * 0.24 >= tau ? 1 : 0) : p >= tau ? 1 : 0;
    }
  }
  for (let i = 0; i < N; i++) shape[i] = shape[N * (N - 1) + i] = shape[i * N] = shape[i * N + N - 1] = 0; // a clear border
  const at = (x, y) => (x < 0 || y < 0 || x >= N || y >= N ? 0 : shape[y * N + x]);
  const rim = (i) => { const x = i % N, y = Math.floor(i / N); return !at(x - 1, y) || !at(x + 1, y) || !at(x, y - 1) || !at(x, y + 1); };

  const [L0, a0, b0] = rgbToOklab(hexToRgb(colour || model.colour));
  const C0 = Math.hypot(a0, b0);
  const h0 = Math.atan2(b0, a0);
  const { shades, steps, hueTurn, light, noise, highlight } = model.shading;
  const mainRamp = steps.map((step, s) => oklchToRgb(
    clamp(L0 + step, 0.08, 0.97),
    C0,
    h0 + hueTurn * (shades > 1 ? s / (shades - 1) - 0.5 : 0),
  ));
  const secondRamp = (model.second || []).map(hexToRgb);
  const darkest = Math.min(...mainRamp.map((rgb) => rgbToOklab(rgb)[0]), ...secondRamp.map((rgb) => rgbToOklab(rgb)[0]));
  const ink = oklchToRgb(Math.max(0.06, darkest * model.outline.ratio), C0 * 0.6, h0);

  // The value of a pixel: the learned light plane, highlights, and a little learned noise.
  const span = Math.max(0.02, steps[steps.length - 1] - steps[0]);
  const rgba = new Uint8ClampedArray(N * N * 4);
  for (let i = 0; i < N * N; i++) {
    if (!shape[i]) continue;
    const x = i % N, y = Math.floor(i / N);
    if (model.outline.on && rim(i)) { rgba.set([...ink, 255], i * 4); continue; }
    let v = (light[0] * (x - 7.5) + light[1] * (y - 7.5)) / span + 0.5;
    if (highlight[i] >= 0.5) v = 1;
    v += (hash(x, y, seed + 7) - 0.5) * (noise / span);
    const part = model.parts[i] === 1 && secondRamp.length ? secondRamp : mainRamp;
    const index = clamp(Math.floor(clamp(v) * part.length), 0, part.length - 1);
    rgba.set([...part[index], 255], i * 4);
  }
  return rgba;
}

/* ---------- judging ---------- */

/**
 * How close a model's pictures come to the examples: silhouette overlap (best intersection over
 * union of each example against eight drawn variants), palette distance (each example colour to
 * the nearest drawn colour, OKLab), and whether every drawn variant keeps a clear border and,
 * when the model has an outline, a closed one.
 */
export function scoreModel(model, images) {
  const examples = images.filter((image) => image.width === N && image.height === N).map(centred);
  const variants = Array.from({ length: 8 }, (_, k) => drawFromModel(model, { seed: k + 1 }));
  let overlap = 0;
  for (const e of examples) {
    let best = 0;
    for (const rgba of variants) {
      let both = 0, either = 0;
      for (let i = 0; i < N * N; i++) {
        const a = e.seen[i], b = rgba[i * 4 + 3] > 0;
        if (a && b) both += 1;
        if (a || b) either += 1;
      }
      best = Math.max(best, either ? both / either : 0);
    }
    overlap += best / Math.max(1, examples.length);
  }
  const drawn = [];
  for (const rgba of variants) for (let i = 0; i < N * N; i++) if (rgba[i * 4 + 3]) drawn.push(rgbToOklab([rgba[i * 4], rgba[i * 4 + 1], rgba[i * 4 + 2]]));
  let distance = 0, n = 0;
  for (const e of examples) for (let i = 0; i < N * N; i++) {
    if (!e.seen[i]) continue;
    let best = Infinity;
    for (const c of drawn) best = Math.min(best, Math.hypot(c[0] - e.lab[i][0], c[1] - e.lab[i][1], c[2] - e.lab[i][2]));
    distance += best; n += 1;
  }
  let border = true, closed = true;
  for (const rgba of variants) {
    const seen = (x, y) => (x < 0 || y < 0 || x >= N || y >= N ? 0 : rgba[(y * N + x) * 4 + 3]);
    const rims = new Set();
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
      if (!seen(x, y)) continue;
      if (x === 0 || y === 0 || x === N - 1 || y === N - 1) border = false;
      if (!seen(x - 1, y) || !seen(x + 1, y) || !seen(x, y - 1) || !seen(x, y + 1)) rims.add(`${rgba[(y * N + x) * 4]},${rgba[(y * N + x) * 4 + 1]},${rgba[(y * N + x) * 4 + 2]}`);
    }
    if (model.outline.on && rims.size > 1) closed = false;
  }
  return { overlap: round(overlap, 3), paletteDistance: round(n ? distance / n : 0, 3), border, closed: model.outline.on ? closed : null };
}
