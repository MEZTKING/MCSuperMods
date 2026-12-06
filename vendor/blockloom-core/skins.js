/* Blockloom skins — a coat painted onto box-UV model layouts (U9). DOM-free and deterministic.
 *
 * Each box { u, v, w, h, d } unfolds on the sheet in the usual box-UV way:
 *
 *   row v:      .  top(w x d)   bottom(w x d)
 *   row v + d:  east(d x h)  front(w x h)  west(d x h)  back(w x h)
 *
 * starting at column u. Every face pixel is mapped to a point on the box's surface in 3D and
 * the coat is drawn from that point, so the edges of neighbouring faces agree when the box is
 * folded. Pixels outside every face stay see-through. Clean-room: no game's skins are used.
 */
export const SKIN_ENGINE_VERSION = '1.0.0';

const clamp = (v, min = 0, max = 1) => Math.min(max, Math.max(min, v));

function hash3(x, y, z, seed) {
  let h = Math.imul((x | 0) + 0x9e3779b9, 0x85ebca6b);
  h ^= Math.imul((y | 0) + 0x7f4a7c15, 0xc2b2ae35);
  h ^= Math.imul((z | 0) + 0x165667b1, 0x27d4eb2f);
  h ^= Math.imul((seed | 0) + 0x2c1b3c6d, 0x297a2d39);
  h = Math.imul(h ^ (h >>> 15), 0x2c1b3c6d);
  h = Math.imul(h ^ (h >>> 12), 0x297a2d39);
  h ^= h >>> 15;
  return (h >>> 0) / 4294967295;
}

const smooth = (t) => t * t * (3 - 2 * t);

/* Value noise in 3D on the box surface: continuous across face edges. */
function noise3(x, y, z, scale, seed) {
  const X = x / scale, Y = y / scale, Z = z / scale;
  const xi = Math.floor(X), yi = Math.floor(Y), zi = Math.floor(Z);
  const tx = smooth(X - xi), ty = smooth(Y - yi), tz = smooth(Z - zi);
  const lerp = (a, b, t) => a + (b - a) * t;
  const c = (dx, dy, dz) => hash3(xi + dx, yi + dy, zi + dz, seed);
  return lerp(
    lerp(lerp(c(0, 0, 0), c(1, 0, 0), tx), lerp(c(0, 1, 0), c(1, 1, 0), tx), ty),
    lerp(lerp(c(0, 0, 1), c(1, 0, 1), tx), lerp(c(0, 1, 1), c(1, 1, 1), tx), ty),
    tz,
  );
}

/* ---------- colour ---------- */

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

/* A five-step ramp around a colour, holding its hue. */
function skinRamp(hex, steps = 5) {
  const [L, a, b] = rgbToOklab(hexToRgb(hex));
  const C = Math.hypot(a, b);
  const h = Math.atan2(b, a);
  const low = clamp(L - 0.2, 0.1, 0.82);
  const high = clamp(L + 0.16, low + 0.22, 0.96);
  return Array.from({ length: steps }, (_, i) => {
    const t = i / (steps - 1);
    const Li = low + (high - low) * t;
    return oklchToRgb(Li, C * clamp(1 - Math.abs(Li - L) * 0.9, 0.35, 1.1), h + (t - 0.5) * 0.1);
  });
}

function darker(hex) {
  const [L, a, b] = rgbToOklab(hexToRgb(hex));
  return oklchToRgb(Math.max(0.12, L * 0.7), Math.hypot(a, b), Math.atan2(b, a));
}

const normalizeHex = (value) => {
  const hex = String(value || '').trim();
  return /^#[0-9a-f]{6}$/i.test(hex) ? hex.toLowerCase() : null;
};

/* ---------- layouts ---------- */

/** Box layouts for the usual model shapes (sheet size and boxes). */
export const SKIN_LAYOUTS = {
  humanoid: {
    width: 64,
    height: 64,
    boxes: [
      { name: 'head', u: 0, v: 0, w: 8, h: 8, d: 8 },
      { name: 'body', u: 16, v: 16, w: 8, h: 12, d: 4 },
      { name: 'right_arm', u: 40, v: 16, w: 4, h: 12, d: 4 },
      { name: 'right_leg', u: 0, v: 16, w: 4, h: 12, d: 4 },
      { name: 'left_arm', u: 32, v: 48, w: 4, h: 12, d: 4 },
      { name: 'left_leg', u: 16, v: 48, w: 4, h: 12, d: 4 },
    ],
  },
  quadruped: {
    width: 64,
    height: 32,
    boxes: [
      { name: 'head', u: 0, v: 0, w: 8, h: 8, d: 8 },
      { name: 'body', u: 28, v: 8, w: 10, h: 16, d: 8 },
      { name: 'leg', u: 0, v: 16, w: 4, h: 6, d: 4 },
    ],
  },
  /* U10 worn layers: the humanoid armour sheets (layer 1: helmet, chest, arms, boots; layer 2:
   * the leggings' waist and legs) and the horse and wolf armour sheets. */
  armor_layer_1: {
    width: 64,
    height: 32,
    coat: 'metal',
    boxes: [
      { name: 'head', u: 0, v: 0, w: 8, h: 8, d: 8 },
      { name: 'body', u: 16, v: 16, w: 8, h: 12, d: 4 },
      { name: 'arm', u: 40, v: 16, w: 4, h: 12, d: 4 },
      { name: 'boot', u: 0, v: 16, w: 4, h: 12, d: 4 },
    ],
  },
  armor_layer_2: {
    width: 64,
    height: 32,
    coat: 'metal',
    boxes: [
      { name: 'waist', u: 16, v: 16, w: 8, h: 12, d: 4 },
      { name: 'leg', u: 0, v: 16, w: 4, h: 12, d: 4 },
    ],
  },
  horse_armor_layer: {
    width: 64,
    height: 64,
    coat: 'metal',
    boxes: [
      { name: 'body', u: 0, v: 32, w: 10, h: 10, d: 22 },
      { name: 'neck', u: 0, v: 35, w: 4, h: 12, d: 7 },
      { name: 'head', u: 0, v: 13, w: 6, h: 5, d: 7 },
      { name: 'muzzle', u: 0, v: 25, w: 4, h: 5, d: 5 },
      { name: 'ear', u: 19, v: 16, w: 2, h: 3, d: 1 },
      { name: 'leg', u: 48, v: 21, w: 4, h: 11, d: 4 },
    ],
  },
  wolf_armor_layer: {
    width: 64,
    height: 32,
    coat: 'metal',
    boxes: [
      { name: 'head', u: 0, v: 0, w: 6, h: 6, d: 4 },
      { name: 'body', u: 21, v: 0, w: 8, h: 6, d: 7 },
      { name: 'upper_body', u: 18, v: 14, w: 6, h: 9, d: 6 },
      { name: 'leg', u: 0, v: 18, w: 2, h: 8, d: 2 },
    ],
  },
  /* U12: villager clothes over the villager layout (body and coat), and the boat sheets, which
   * are wood all over, so they take an even coat of boards. */
  villager_robe: {
    width: 64,
    height: 64,
    coat: 'cloth',
    boxes: [
      { name: 'body', u: 16, v: 20, w: 8, h: 12, d: 6 },
      { name: 'coat', u: 0, v: 38, w: 8, h: 20, d: 6 },
    ],
  },
  boat_layer: { width: 128, height: 64, coat: 'planks', boxes: [] },
  chest_boat_layer: { width: 128, height: 128, coat: 'planks', boxes: [] },
};

export const SKIN_COATS = ['fur', 'scales', 'smooth', 'stone', 'slime', 'metal', 'cloth', 'planks'];

/* The faces of a box: where each sits on the sheet, its size, and how a face pixel (i, j)
 * maps to a point (x, y, z) on the box (x across, y down, z front to back). */
function boxFaces({ u, v, w, h, d }) {
  return [
    { face: 'top', x0: u + d, y0: v, fw: w, fh: d, at: (i, j) => [i + 0.5, 0, d - j - 0.5] },
    { face: 'bottom', x0: u + d + w, y0: v, fw: w, fh: d, at: (i, j) => [i + 0.5, h, d - j - 0.5] },
    { face: 'east', x0: u, y0: v + d, fw: d, fh: h, at: (i, j) => [0, j + 0.5, d - i - 0.5] },
    { face: 'front', x0: u + d, y0: v + d, fw: w, fh: h, at: (i, j) => [i + 0.5, j + 0.5, 0] },
    { face: 'west', x0: u + d + w, y0: v + d, fw: d, fh: h, at: (i, j) => [w, j + 0.5, i + 0.5] },
    { face: 'back', x0: u + 2 * d + w, y0: v + d, fw: w, fh: h, at: (i, j) => [w - i - 0.5, j + 0.5, d] },
  ];
}

/* ---------- coats ---------- */

/* A coat gives a lightness 0..1 and whether the accent shows at a surface point. */
const COATS = {
  fur(p, ctx) {
    const [x, y, z] = p;
    const strands = noise3(x * 2.2, y * 0.45, z * 2.2, 1.6, ctx.seed + 3);
    const clump = noise3(x, y, z, 3.5, ctx.seed + 5);
    return { t: 0.2 + strands * 0.45 + clump * 0.3, accent: ctx.belly(p) };
  },
  scales(p, ctx) {
    const [x, y, z] = p;
    // Rows of overlapping scales around the box, a half scale offset every other row.
    const around = x + z;
    const row = Math.floor(y / 2);
    const col = Math.floor((around + (row % 2) * 1.5) / 3);
    const inScale = ((around + (row % 2) * 1.5) % 3) / 3;
    const tone = hash3(col, row, 7, ctx.seed);
    return { t: 0.3 + tone * 0.25 + (1 - inScale) * 0.3 - (y % 2 > 1.4 ? 0.2 : 0), accent: ctx.spots(p) };
  },
  smooth(p, ctx) {
    const [x, y, z] = p;
    return { t: 0.45 + (noise3(x, y, z, 4, ctx.seed + 11) - 0.5) * 0.35, accent: ctx.belly(p) };
  },
  stone(p, ctx) {
    const [x, y, z] = p;
    const blotch = noise3(x, y, z, 3, ctx.seed + 13);
    const crack = Math.abs(noise3(x, y, z, 2.2, ctx.seed + 17) - 0.5) < 0.04;
    return { t: crack ? 0.05 : 0.25 + blotch * 0.6, accent: ctx.spots(p) };
  },
  metal(p, ctx) {
    // Armour plate: broad smooth panels, a lit rim along each panel's top and rivets.
    const [x, y, z] = p;
    // Panels run down the sides and front to back across the top and bottom.
    const along = ctx.face === 'top' || ctx.face === 'bottom' ? z : y;
    const panel = Math.floor(along / 4);
    const inPanel = along - panel * 4;
    const rivet = inPanel > 1.5 && inPanel < 2.5 && Math.round(x + z) % 4 === 1;
    const sheen = noise3(x, y, z, 6, ctx.seed + 31);
    return { t: rivet ? 0.95 : inPanel < 1 ? 0.8 : inPanel > 3 ? 0.2 : 0.4 + sheen * 0.25, accent: ctx.trim(p) };
  },
  cloth(p, ctx) {
    // Woven cloth: a fine weave, soft folds running down and a trim band at the hem.
    const [x, y, z] = p;
    const weave = (Math.floor(x + z) + Math.floor(y)) % 2 === 0 ? 0.06 : -0.06;
    const fold = noise3(x * 1.6, y * 0.3, z * 1.6, 2.4, ctx.seed + 37);
    return { t: 0.35 + fold * 0.4 + weave, accent: ctx.hem(p) };
  },
  planks(p, ctx) {
    // Boards four pixels high with dark joints, staggered ends and a little grain.
    const [x, y] = p;
    const row = Math.floor(y / 4);
    const offset = (row % 2) * 8;
    const joint = y - row * 4 > 3 || (Math.floor(x + offset) % 16 === 0);
    const grain = noise3(x * 0.25, y * 2, row, 1.5, ctx.seed + 41);
    return { t: joint ? 0.05 : 0.35 + grain * 0.45 + (hash3(Math.floor((x + offset) / 16), row, 3, ctx.seed) - 0.5) * 0.2, accent: false };
  },
  slime(p, ctx) {
    const [x, y, z] = p;
    const gel = noise3(x, y, z, 5, ctx.seed + 19);
    const bubble = hash3(Math.floor(x), Math.floor(y), Math.floor(z), ctx.seed + 23) > 0.93;
    return { t: bubble ? 0.98 : 0.4 + gel * 0.35, accent: false, alpha: bubble ? 255 : 215 };
  },
};

/**
 * Paint a coat onto box-UV faces.
 * @param {object} [options]
 * @param {Array<{u:number,v:number,w:number,h:number,d:number,name?:string}>} [options.boxes]
 *   The boxes; leave out (with no `layout`) for an even coat over the whole sheet.
 * @param {string} [options.layout] 'humanoid' or 'quadruped': boxes and sheet size from SKIN_LAYOUTS.
 * @param {number} [options.width=64] @param {number} [options.height=64]
 * @param {string} [options.coat='fur'] One of SKIN_COATS.
 * @param {string} [options.colour] Main #rrggbb. @param {string} [options.accent] Belly or spots.
 * @param {number} [options.seed=1]
 */
export function generateSkin(options = {}) {
  const layout = SKIN_LAYOUTS[options.layout] || null;
  const width = Math.max(1, Math.min(512, Math.round(Number(options.width ?? layout?.width) || 64)));
  const height = Math.max(1, Math.min(512, Math.round(Number(options.height ?? layout?.height) || 64)));
  const coat = SKIN_COATS.includes(options.coat) ? options.coat : layout?.coat || 'fur';
  const colour = normalizeHex(options.colour ?? options.color) || '#8a6a4a';
  const accentHex = normalizeHex(options.accent) || null;
  const seed = Math.max(1, Math.min(999999999, Math.round(Number(options.seed) || 1)));
  const given = Array.isArray(options.boxes) ? options.boxes : layout?.boxes;
  const boxes = (given || []).map((box) => ({
    name: box.name || null,
    u: Math.round(Number(box.u) || 0),
    v: Math.round(Number(box.v) || 0),
    w: Math.max(1, Math.round(Number(box.w) || 1)),
    h: Math.max(1, Math.round(Number(box.h) || 1)),
    d: Math.max(1, Math.round(Number(box.d) || 1)),
  }));
  const main = skinRamp(colour);
  const accent = skinRamp(accentHex || `#${darker(colour).map((c) => c.toString(16).padStart(2, '0')).join('')}`);
  const rgba = new Uint8ClampedArray(width * height * 4);

  const paint = (px, py, point, face, box, index) => {
    if (px < 0 || py < 0 || px >= width || py >= height) return;
    const ctx = {
      face,
      seed: seed + index * 977,
      belly: ([, y, z]) => face === 'bottom' || (face === 'front' && box && y > box.h * 0.55 && box.h >= box.w),
      spots: ([x, y, z]) => noise3(x + 40, y, z, 2.2, seed + index * 977 + 29) > 0.8,
      // Armour trim on the bottom edge of each box; a robe's hem on its lowest rows.
      trim: ([, y]) => Boolean(box) && y > box.h - 1.2,
      hem: ([, y]) => Boolean(box) && y > box.h - 2.2,
    };
    const { t, accent: useAccent, alpha = 255 } = COATS[coat](point, ctx);
    // Light from above: tops lighter, bottoms darker.
    const lit = face === 'top' ? 0.12 : face === 'bottom' ? -0.14 : 0;
    const ramp = useAccent ? accent : main;
    const idx = clamp(Math.floor(clamp(t + lit) * ramp.length), 0, ramp.length - 1);
    rgba.set([...ramp[idx], alpha], (py * width + px) * 4);
  };

  if (!boxes.length) {
    // An even coat over the whole sheet (vanilla variants): a flat surface at depth 0.
    for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) paint(x, y, [x + 0.5, y + 0.5, 0], 'front', null, 0);
  } else {
    boxes.forEach((box, index) => {
      for (const { face, x0, y0, fw, fh, at } of boxFaces(box)) {
        for (let j = 0; j < fh; j++) for (let i = 0; i < fw; i++) paint(x0 + i, y0 + j, at(i, j), face, box, index);
      }
    });
  }

  /* An optional face on the head box's front: eyes, and a mouth or a snout. Off by default. */
  let face = null;
  if (options.face && boxes.length) {
    face = options.face === 'mouth' || options.face === 'snout'
      ? options.face
      : options.layout === 'quadruped' || options.layout === 'horse_armor_layer' || options.layout === 'wolf_armor_layer' ? 'snout' : 'mouth';
    const head = boxes.find((box) => box.name === 'head') || boxes[0];
    const front = boxFaces(head).find((f) => f.face === 'front');
    drawFace(rgba, width, height, front, face, {
      eye: normalizeHex(options.eyeColour ?? options.eyeColor) || '#2a2a34',
      main,
      accent,
    });
  }

  return {
    width,
    height,
    rgba,
    recipe: { layout: layout ? options.layout : null, boxes, coat, colour, accent: accentHex, face, eyeColour: face ? normalizeHex(options.eyeColour ?? options.eyeColor) || '#2a2a34' : null, seed, width, height, engineVersion: SKIN_ENGINE_VERSION },
    version: SKIN_ENGINE_VERSION,
  };
}

/* Eyes two-thirds up the face, each a white and a pupil looking inwards; a mouth one row
 * below the middle, or a snout of the accent across the lower face with two nostrils. Sizes
 * follow the face, so a 6-wide head and an 8-wide head both get a face that fits. */
function drawFace(rgba, width, height, front, kind, { eye, main, accent }) {
  const set = (x, y, rgb) => {
    const px = front.x0 + x, py = front.y0 + y;
    if (px < 0 || py < 0 || px >= width || py >= height || x < 0 || y < 0 || x >= front.fw || y >= front.fh) return;
    rgba.set([...rgb, 255], (py * width + px) * 4);
  };
  const w = front.fw, h = front.fh;
  const eyeRow = kind === 'snout' ? Math.max(1, Math.round(h * 0.3)) : Math.max(1, Math.round(h * 0.5) - 1);
  const inset = Math.max(1, Math.round(w * 0.15));
  const white = [236, 236, 228];
  const pupil = hexToRgb(eye);
  if (w >= 4) {
    set(inset, eyeRow, white);
    set(inset + 1, eyeRow, pupil);
    set(w - 1 - inset - 1, eyeRow, pupil);
    set(w - 1 - inset, eyeRow, white);
  } else {
    set(0, eyeRow, pupil);
    set(w - 1, eyeRow, pupil);
  }
  if (kind === 'snout') {
    const top = Math.min(h - 2, eyeRow + 2);
    const left = Math.max(0, Math.round(w * 0.25));
    const right = Math.min(w - 1, w - 1 - Math.round(w * 0.25));
    for (let y = top; y < h; y++) for (let x = left; x <= right; x++) set(x, y, accent[y === top ? 3 : 2]);
    set(left + 1, top + 1, accent[0]);
    set(right - 1, top + 1, accent[0]);
  } else {
    const row = Math.min(h - 1, eyeRow + Math.max(2, Math.round(h * 0.3)));
    const half = Math.max(1, Math.round(w * 0.15));
    for (let x = Math.floor(w / 2) - half; x < Math.ceil(w / 2) + half; x++) set(x, row, main[0]);
  }
}

/** Where each face of a box sits on the sheet: { face, x, y, w, h }[] (top, bottom, east, front, west, back). */
export function skinFaces(box) {
  return boxFaces(box).map(({ face, x0, y0, fw, fh }) => ({ face, x: x0, y: y0, w: fw, h: fh }));
}
