/**
 * The eight variants of a block picture (ADR 0140 D2, D5): one **as described**, four **near my
 * style** and three **something different**, each a seed, a set of knobs and perhaps a palette.
 * Per family the style's picks give each knob a weighted centre and spread (newer picks count a
 * little more, the look's own knobs count as one pick); near variants are sampled inside that
 * spread, different ones outside it, so the style cannot narrow to one look. No two variants of
 * a page are closer than {@link MIN_VARIANT_DISTANCE} in knob distance. Simple statistics, not a
 * model; a pure function of the look, the page and the style.
 *
 * @packageDocumentation
 */

import type { Rgb } from '../../assets/png';
import {
  type BlockPictureStyle,
  blockloomDraws,
  blockloomOptions,
  blockPictureStyle,
  parseBlockDescription,
} from '../blockloom/style';
import { hueDelta } from '../colour';
import type { ArtDetail } from '../info';
import { ART_HUE_SHIFT } from '../materials';
import { hashSeed, rng } from '../noise';
import { cleanKnobs, familyOf, pickWeight } from './learn';
import { hexOfRgb } from './palette';
import {
  type ArtEngine,
  type ArtKnobs,
  type ArtPalette,
  type ArtPick,
  type ArtStyle,
  type ArtVariant,
  type ArtVariantRole,
  BLOCKLOOM_FINISHES,
  type BlockloomFinish,
  type BlockloomKnobs,
  CLASSIC_DETAILS,
  type ClassicKnobs,
} from './types';

/** Variants a page of block pictures shows (ADR 0140 D2). */
export const VARIANTS_PER_PAGE = 8;

/** Of them, near my style. */
export const NEAR_VARIANTS = 4;

/** Of them, something different. */
export const DIFFERENT_VARIANTS = 3;

/**
 * No two variants of a page are closer than this in {@link knobDistance} (about eight points of
 * grain or contrast together, or one degree of a Classic hue shift is 0.125).
 */
export const MIN_VARIANT_DISTANCE = 0.06;

/** The core's own grain and contrast when none is asked (`@blockloom/core` 1.1.0). */
const BLOCKLOOM_GRAIN = 58;
const BLOCKLOOM_CONTRAST = 55;

/** A look as the variants take it: a Draw dialog look, perhaps with knobs and a palette. */
export interface TasteLook {
  readonly recipe: string;
  readonly colour: Rgb;
  readonly detail?: ArtDetail | undefined;
  /** One of the recipe's finishes; Blockloom draws a storage block only as gem or metal. */
  readonly finish?: string | undefined;
  readonly seed?: number | undefined;
  readonly style?: BlockPictureStyle | undefined;
  readonly description?: string | undefined;
  /** Knobs the look was drawn with (from a picture's note); they replace the look's own. */
  readonly knobs?: ArtKnobs | undefined;
  /** The palette of Match my picture: every variant keeps it. */
  readonly palette?: ArtPalette | undefined;
}

/** Which generator draws `look`: its style (or the library's) where Blockloom draws its recipe. */
export function engineOf(look: TasteLook): ArtEngine {
  const style = look.style ?? blockPictureStyle();
  return style === 'blockloom' && blockloomDraws(look.recipe, look.finish)
    ? 'blockloom'
    : 'classic';
}

/**
 * The look's own knobs: the knobs it carries for its engine, or the ones it is drawn with
 * today (Blockloom: the finish its detail gives, the recipe's grain and contrast (the core's 58
 * and 55 unless the recipe sets its own), hue 0, the effects of its words; Classic: its detail
 * and the hue shift 12), with its seed.
 */
export function lookKnobs(look: TasteLook): ArtKnobs {
  const engine = engineOf(look);
  if (look.knobs !== undefined && look.knobs.engine === engine) return cleanKnobs(look.knobs);
  const seed = Math.max(0, Math.trunc(look.seed ?? 0));
  if (engine === 'classic') {
    return cleanKnobs({
      engine: 'classic',
      seed,
      detail: look.detail ?? 'normal',
      hueShift: ART_HUE_SHIFT,
    });
  }
  const options = blockloomOptions({ ...look, seed });
  // MSM's adapter passes the recipe as an object of fields (never a material row).
  const recipe =
    typeof options?.recipe === 'object'
      ? (options.recipe as { modifiers?: string[]; accent?: string })
      : undefined;
  const words = look.description?.trim() ?? '';
  const modifiers =
    recipe?.modifiers ?? (words === '' ? [] : parseBlockDescription(words).modifiers);
  return cleanKnobs({
    engine: 'blockloom',
    seed,
    finish: (options?.finish ?? 'balanced') as BlockloomFinish,
    // A recipe may draw with its own grain and contrast (the bark, the grass top; B945).
    grain: options?.grain ?? BLOCKLOOM_GRAIN,
    contrast: options?.contrast ?? BLOCKLOOM_CONTRAST,
    hue: 0,
    modifiers,
    accent: recipe?.accent,
  });
}

const symmetricDifference = (a: readonly string[], b: readonly string[]): number =>
  a.filter((id) => !b.includes(id)).length + b.filter((id) => !a.includes(id)).length;

/**
 * How far apart two sets of knobs are, the seed left out (it is noise, ADR 0140 D5): each knob
 * scaled to 0 to 1 (one finish or detail step is 0.5, a Classic hue-shift degree 0.125, each
 * effect on in one only 0.25, a different effect colour 0.25), then the straight-line length.
 * Knobs of the two engines are 1 apart.
 */
export function knobDistance(a: ArtKnobs, b: ArtKnobs): number {
  if (a.engine === 'classic' || b.engine === 'classic') {
    if (a.engine !== 'classic' || b.engine !== 'classic') return 1;
    return Math.hypot(
      Math.abs(CLASSIC_DETAILS.indexOf(a.detail) - CLASSIC_DETAILS.indexOf(b.detail)) * 0.5,
      (a.hueShift - b.hueShift) / 8,
    );
  }
  return Math.hypot(
    Math.abs(BLOCKLOOM_FINISHES.indexOf(a.finish) - BLOCKLOOM_FINISHES.indexOf(b.finish)) * 0.5,
    (a.grain - b.grain) / 100,
    (a.contrast - b.contrast) / 100,
    hueDelta(a.hue, b.hue) / 180,
    Math.min(1, symmetricDifference(a.modifiers, b.modifiers) * 0.25),
    (a.accent ?? '') === (b.accent ?? '') ? 0 : 0.25,
  );
}

/** A knob's centre and spread. */
interface Spread {
  readonly mean: number;
  readonly sd: number;
}

/** How a whole-number knob is sampled: its range and the bounds of its spread. */
interface NumberKnob {
  readonly lo: number;
  readonly hi: number;
  /** The look's own spread when nothing is learned. */
  readonly prior: number;
  readonly floor: number;
  readonly cap: number;
  /** The least a different variant moves from the centre. */
  readonly away: number;
  /** The most a different variant moves from the centre. */
  readonly far: number;
  /** Whether the knob turns round (a hue). */
  readonly wraps?: true;
}

const GRAIN: NumberKnob = { lo: 0, hi: 100, prior: 12, floor: 8, cap: 25, away: 22, far: 60 };
const CONTRAST: NumberKnob = GRAIN;
const HUE: NumberKnob = {
  lo: -180,
  hi: 180,
  prior: 8,
  floor: 6,
  cap: 30,
  away: 30,
  far: 60,
  wraps: true,
};
const HUE_SHIFT: NumberKnob = { lo: 8, hi: 16, prior: 1.5, floor: 1, cap: 3, away: 3, far: 4 };

/** The weight the look's own knobs carry beside the picks (one pick's worth). */
const PRIOR_WEIGHT = 1;

/** The style's picks for this engine and family with their weights, oldest first. */
interface Weighted<K extends ArtKnobs> {
  readonly knobs: K;
  readonly palette: ArtPalette | undefined;
  readonly weight: number;
}

function weightedPicks<K extends ArtKnobs>(
  picks: readonly ArtPick[],
  engine: ArtEngine,
): Weighted<K>[] {
  const mine = picks.filter((pick) => pick.knobs?.engine === engine);
  return mine.map((pick, index) => ({
    knobs: pick.knobs as K,
    palette: pick.palette,
    weight: pickWeight(index, mine.length),
  }));
}

/** A whole-number knob's centre and spread: the picks' and the look's own, weighted. */
function spreadOf(
  values: readonly { value: number; weight: number }[],
  own: number,
  knob: NumberKnob,
): Spread {
  const at = (value: number): number => (knob.wraps ? own + hueDelta(own, value) : value);
  let sum = own * PRIOR_WEIGHT;
  let weights = PRIOR_WEIGHT;
  for (const { value, weight } of values) {
    sum += at(value) * weight;
    weights += weight;
  }
  const mean = sum / weights;
  let variance = PRIOR_WEIGHT * (knob.prior ** 2 + (own - mean) ** 2);
  for (const { value, weight } of values) variance += weight * (at(value) - mean) ** 2;
  const sd = Math.min(knob.cap, Math.max(knob.floor, Math.sqrt(variance / weights)));
  return { mean, sd };
}

/**
 * The look's own prior over the finishes (or details): 0.6 on its own, the rest shared by its
 * neighbours, none further away.
 */
function priorShares<T extends string>(order: readonly T[], own: T): Map<T, number> {
  const at = order.indexOf(own);
  const shares = new Map<T, number>();
  order.forEach((item, index) => {
    const steps = Math.abs(index - at);
    const neighbours = order.filter((_, i) => Math.abs(i - at) === 1).length;
    shares.set(item, steps === 0 ? 0.6 : steps === 1 ? 0.4 / neighbours : 0);
  });
  return shares;
}

/** Each category's share: the picks' weights and the look's own prior, out of the whole. */
function sharesOf<T extends string>(
  order: readonly T[],
  own: T,
  values: readonly { value: T; weight: number }[],
): Map<T, number> {
  const prior = priorShares(order, own);
  const total = values.reduce((sum, item) => sum + item.weight, 0) + PRIOR_WEIGHT;
  const shares = new Map<T, number>();
  for (const item of order) {
    const picked = values
      .filter((entry) => entry.value === item)
      .reduce((sum, entry) => sum + entry.weight, 0);
    shares.set(item, (picked + PRIOR_WEIGHT * (prior.get(item) ?? 0)) / total);
  }
  return shares;
}

/** `count` categories by largest remainder of `shares` (ties in `order`), then shuffled. */
function allot<T extends string>(
  order: readonly T[],
  shares: Map<T, number>,
  count: number,
  random: () => number,
): T[] {
  const exact = order.map((item) => ({ item, value: (shares.get(item) ?? 0) * count }));
  const out: T[] = [];
  for (const { item, value } of exact)
    for (let i = 0; i < Math.floor(value); i += 1) out.push(item);
  const rest = [...exact].sort(
    (a, b) => (b.value % 1) - (a.value % 1) || order.indexOf(a.item) - order.indexOf(b.item),
  );
  for (const { item } of rest) if (out.length < count) out.push(item);
  return shuffle(out.slice(0, count), random);
}

/** The categories a different variant takes, the least liked first, never the most liked. */
function unlike<T extends string>(order: readonly T[], shares: Map<T, number>, count: number): T[] {
  const top = Math.max(...order.map((item) => shares.get(item) ?? 0));
  const rare = order
    .filter((item) => (shares.get(item) ?? 0) < top)
    .sort(
      (a, b) => (shares.get(a) ?? 0) - (shares.get(b) ?? 0) || order.indexOf(a) - order.indexOf(b),
    );
  const pool = rare.length > 0 ? rare : [...order];
  return Array.from({ length: count }, (_, index) => pool[index % pool.length] as T);
}

function shuffle<T>(items: T[], random: () => number): T[] {
  for (let i = items.length - 1; i > 0; i -= 1) {
    const j = Math.floor(random() * (i + 1));
    [items[i], items[j]] = [items[j] as T, items[i] as T];
  }
  return items;
}

const clampKnob = (value: number, knob: NumberKnob): number => {
  if (knob.wraps) {
    const turned = ((((Math.round(value) + 180) % 360) + 360) % 360) - 180;
    return turned;
  }
  return Math.min(knob.hi, Math.max(knob.lo, Math.round(value)));
};

/** A near value: `z` spreads from the centre (sign kept as the attempts grow). */
const nearValue = (spread: Spread, knob: NumberKnob, z: number, push: number): number =>
  clampKnob(spread.mean + Math.sign(z) * (Math.abs(z) + push) * spread.sd, knob);

/** A different value: at least `away` from the centre, towards the side with room. */
function differentValue(
  spread: Spread,
  knob: NumberKnob,
  magnitude: number,
  push: number,
  random: () => number,
): number {
  const offset = Math.min(knob.far, Math.max(knob.away, (magnitude + push) * spread.sd));
  if (knob.wraps) return clampKnob(spread.mean + (random() < 0.5 ? -offset : offset), knob);
  const fitsUp = spread.mean + offset <= knob.hi;
  const fitsDown = spread.mean - offset >= knob.lo;
  let sign = random() < 0.5 ? -1 : 1;
  if (fitsUp !== fitsDown) sign = fitsUp ? 1 : -1;
  else if (!fitsUp) sign = knob.hi - spread.mean >= spread.mean - knob.lo ? 1 : -1;
  return clampKnob(spread.mean + sign * offset, knob);
}

/** The numbers each near and different slot is sampled at (a shuffled spread per knob). */
const NEAR_Z = [-1.5, -0.5, 0.5, 1.5];
const FAR_Z = [2, 2.5, 3];

/** Up to this many tries per slot to keep {@link MIN_VARIANT_DISTANCE} from the others. */
const ATTEMPTS = 24;

/** Picks the first try that keeps its distance from `chosen`, or the farthest of all tries. */
function place(chosen: readonly ArtKnobs[], propose: (attempt: number) => ArtKnobs): ArtKnobs {
  let best: ArtKnobs | undefined;
  let bestDistance = -1;
  for (let attempt = 0; attempt < ATTEMPTS; attempt += 1) {
    const candidate = propose(attempt);
    const nearest = Math.min(...chosen.map((other) => knobDistance(candidate, other)));
    if (nearest >= MIN_VARIANT_DISTANCE) return candidate;
    if (nearest > bestDistance) {
      best = candidate;
      bestDistance = nearest;
    }
  }
  return best as ArtKnobs;
}

/** What the style says about one family and engine, for the knobs a slot is sampled from. */
interface Sampler {
  near(slot: number, seed: number, attempt: number): ArtKnobs;
  different(slot: number, seed: number, attempt: number): ArtKnobs;
}

function blockloomSampler(
  own: BlockloomKnobs,
  picks: readonly Weighted<BlockloomKnobs>[],
  random: () => number,
): Sampler {
  const grain = spreadOf(
    picks.map((p) => ({ value: p.knobs.grain, weight: p.weight })),
    own.grain,
    GRAIN,
  );
  const contrast = spreadOf(
    picks.map((p) => ({ value: p.knobs.contrast, weight: p.weight })),
    own.contrast,
    CONTRAST,
  );
  const hue = spreadOf(
    picks.map((p) => ({ value: p.knobs.hue, weight: p.weight })),
    own.hue,
    HUE,
  );
  const finishes = sharesOf(
    BLOCKLOOM_FINISHES,
    own.finish,
    picks.map((p) => ({ value: p.knobs.finish, weight: p.weight })),
  );
  const nearFinish = allot(BLOCKLOOM_FINISHES, finishes, NEAR_VARIANTS, random);
  const farFinish = unlike(BLOCKLOOM_FINISHES, finishes, DIFFERENT_VARIANTS);
  const total = picks.reduce((sum, p) => sum + p.weight, 0) + PRIOR_WEIGHT;
  // Effects the picks like beyond the look's own: the two most liked, each on in its share of
  // the near slots; different slots may take one effect the picks seldom use.
  const liked = new Map<string, number>();
  for (const p of picks) {
    for (const id of p.knobs.modifiers) {
      if (!own.modifiers.includes(id)) liked.set(id, (liked.get(id) ?? 0) + p.weight / total);
    }
  }
  const nearExtra: string[][] = Array.from({ length: NEAR_VARIANTS }, () => []);
  [...liked.entries()]
    .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
    .slice(0, 2)
    .forEach(([id, share]) => {
      const slots = shuffle([0, 1, 2, 3], random).slice(0, Math.round(share * NEAR_VARIANTS));
      for (const slot of slots) nearExtra[slot]?.push(id);
    });
  const seldom = BLOCKLOOM_MODIFIER_POOL.filter(
    (id) => !own.modifiers.includes(id) && (liked.get(id) ?? 0) < 0.25,
  );
  const farExtra = Array.from({ length: DIFFERENT_VARIANTS }, () =>
    random() < 0.5 && seldom.length > 0
      ? [seldom[Math.floor(random() * seldom.length)] as string]
      : [],
  );
  // The effect colour: the look's own; else, near my style, the one the picks like when at
  // least half of them carry one.
  let accent = own.accent;
  if (accent === undefined) {
    const accents = new Map<string, number>();
    for (const p of picks)
      if (p.knobs.accent !== undefined)
        accents.set(p.knobs.accent, (accents.get(p.knobs.accent) ?? 0) + p.weight);
    const carried = [...accents.values()].reduce((sum, weight) => sum + weight, 0);
    if (carried / total >= 0.5) {
      accent = [...accents.entries()].sort(
        (a, b) => b[1] - a[1] || a[0].localeCompare(b[0]),
      )[0]?.[0];
    }
  }
  const z = {
    grain: shuffle([...NEAR_Z], random),
    contrast: shuffle([...NEAR_Z], random),
    hue: shuffle([...NEAR_Z], random),
  };
  const far = {
    grain: shuffle([...FAR_Z], random),
    contrast: shuffle([...FAR_Z], random),
    hue: shuffle([...FAR_Z], random),
  };
  const knobs = (seed: number, fields: Omit<BlockloomKnobs, 'engine' | 'seed'>): ArtKnobs =>
    cleanKnobs({ engine: 'blockloom', seed, ...fields });
  return {
    near(slot, seed, attempt) {
      const push = attempt === 0 ? 0 : random() * 0.2 * attempt;
      const flip = attempt >= ATTEMPTS / 2 && random() < 0.5 ? -1 : 1;
      return knobs(seed, {
        finish: nearFinish[slot] as BlockloomFinish,
        grain: nearValue(grain, GRAIN, flip * (z.grain[slot] as number), push),
        contrast: nearValue(contrast, CONTRAST, z.contrast[slot] as number, push),
        hue: nearValue(
          hue,
          HUE,
          z.hue[slot] as number,
          attempt === 0 ? 0 : random() * 0.2 * attempt,
        ),
        modifiers: [...own.modifiers, ...(nearExtra[slot] ?? [])],
        accent: own.accent ?? accent,
      });
    },
    different(slot, seed, attempt) {
      const push = attempt === 0 ? 0 : random() * 0.3 * attempt;
      return knobs(seed, {
        finish: farFinish[slot] as BlockloomFinish,
        grain: differentValue(grain, GRAIN, far.grain[slot] as number, push, random),
        contrast: differentValue(contrast, CONTRAST, far.contrast[slot] as number, push, random),
        hue: differentValue(hue, HUE, far.hue[slot] as number, push, random),
        modifiers: [...own.modifiers, ...(farExtra[slot] ?? [])],
        accent: own.accent,
      });
    },
  };
}

/** The effects a different variant may take (not the colour-only ones Blockloom adds itself). */
const BLOCKLOOM_MODIFIER_POOL: readonly string[] = Object.freeze([
  'ancient',
  'burned',
  'cracked',
  'crystal',
  'flecked',
  'flowery',
  'frosted',
  'gilded',
  'glowing',
  'mossy',
  'wet',
]);

function classicSampler(
  own: ClassicKnobs,
  picks: readonly Weighted<ClassicKnobs>[],
  random: () => number,
): Sampler {
  const hueShift = spreadOf(
    picks.map((p) => ({ value: p.knobs.hueShift, weight: p.weight })),
    own.hueShift,
    HUE_SHIFT,
  );
  const details = sharesOf(
    CLASSIC_DETAILS,
    own.detail,
    picks.map((p) => ({ value: p.knobs.detail, weight: p.weight })),
  );
  const nearDetail = allot(CLASSIC_DETAILS, details, NEAR_VARIANTS, random);
  const farDetail = unlike(CLASSIC_DETAILS, details, DIFFERENT_VARIANTS);
  const z = shuffle([...NEAR_Z], random);
  const far = shuffle([...FAR_Z], random);
  return {
    near(slot, seed, attempt) {
      const push = attempt === 0 ? 0 : random() * 0.3 * attempt;
      const flip = attempt >= ATTEMPTS / 2 && random() < 0.5 ? -1 : 1;
      return cleanKnobs({
        engine: 'classic',
        seed,
        detail: (attempt >= ATTEMPTS / 2
          ? CLASSIC_DETAILS[Math.floor(random() * 3)]
          : nearDetail[slot]) as ArtDetail,
        hueShift: nearValue(hueShift, HUE_SHIFT, flip * (z[slot] as number), push),
      });
    },
    different(slot, seed, attempt) {
      const push = attempt === 0 ? 0 : random() * 0.5 * attempt;
      return cleanKnobs({
        engine: 'classic',
        seed,
        detail: (attempt >= ATTEMPTS / 2
          ? CLASSIC_DETAILS[Math.floor(random() * 3)]
          : farDetail[slot]) as ArtDetail,
        hueShift: differentValue(hueShift, HUE_SHIFT, far[slot] as number, push, random),
      });
    },
  };
}

const sameKnobs = (a: ArtKnobs, b: ArtKnobs): boolean => JSON.stringify(a) === JSON.stringify(b);

/** A hash of what the style says for this family, engine and recipe (its part of the seed). */
function styleKey(style: ArtStyle, family: string, engine: ArtEngine, recipe: string): number {
  const picks = (style.picks[family as keyof ArtStyle['picks']] ?? []).filter(
    (pick) => pick.knobs?.engine === engine,
  );
  return hashSeed(JSON.stringify([picks, style.pinned[recipe] ?? null, style.palettes]));
}

/** The palette each near slot carries: the liked palettes in their share, the newest kept last. */
function nearPalettes(
  picks: readonly Weighted<ArtKnobs>[],
  style: ArtStyle,
  random: () => number,
): (ArtPalette | undefined)[] {
  const out: (ArtPalette | undefined)[] = Array.from({ length: NEAR_VARIANTS }, () => undefined);
  const coloured = picks.filter((p) => p.palette !== undefined && p.palette.length > 0);
  const total = picks.reduce((sum, p) => sum + p.weight, 0) + PRIOR_WEIGHT;
  const colouredWeight = coloured.reduce((sum, p) => sum + p.weight, 0);
  const count = Math.round((colouredWeight / total) * NEAR_VARIANTS);
  for (const slot of shuffle([0, 1, 2, 3], random).slice(0, count)) {
    let roll = random() * colouredWeight;
    let chosen = coloured[coloured.length - 1];
    for (const p of coloured) {
      roll -= p.weight;
      if (roll < 0) {
        chosen = p;
        break;
      }
    }
    out[slot] = chosen?.palette;
  }
  const kept = style.palettes[style.palettes.length - 1];
  if (kept !== undefined) out[NEAR_VARIANTS - 1] = kept;
  return out;
}

/**
 * The eight variants of `look` on `page` with `style` (ADR 0140 D2), in this order: the look as
 * described (its own knobs), four near my style, three something different. Variant `i` of page
 * `p` has seed `s + 8p + i` (`s` the look's seed), so with My style off the first page's seeds
 * are today's first six and two more. A pinned look of the recipe takes the first near place.
 * A look with a palette (Match my picture) gives it to every variant; otherwise near variants
 * carry the family's liked palettes in their share and the last near one the newest kept
 * palette. The same look, page and style always give the same eight.
 */
export function drawVariants(
  look: TasteLook,
  style: ArtStyle,
  page: number,
): readonly ArtVariant[] {
  const engine = engineOf(look);
  const own = lookKnobs(look);
  const family = familyOf(look.recipe);
  const pageIndex = Math.max(0, Math.trunc(page));
  const base = own.seed + pageIndex * VARIANTS_PER_PAGE;
  const random = rng(
    hashSeed(
      'msm.art-taste',
      engine,
      look.recipe,
      hexOfRgb(look.colour),
      look.detail ?? '',
      look.description?.trim() ?? '',
      own.seed,
      pageIndex,
      styleKey(style, family, engine, look.recipe),
    ),
  );
  const picks = style.picks[family] ?? [];
  const sampler =
    engine === 'blockloom'
      ? blockloomSampler(
          own as BlockloomKnobs,
          weightedPicks<BlockloomKnobs>(picks, engine),
          random,
        )
      : classicSampler(own as ClassicKnobs, weightedPicks<ClassicKnobs>(picks, engine), random);
  const palettes = nearPalettes(weightedPicks(picks, engine), style, random);
  const described: ArtKnobs = { ...own, seed: base };
  const variants: ArtVariant[] = [{ role: 'described', knobs: described }];
  const chosen: ArtKnobs[] = [described];
  const pin = style.pinned[look.recipe];
  const usePin =
    pin !== undefined &&
    pin.knobs.engine === engine &&
    !sameKnobs(cleanKnobs(pin.knobs), described);
  for (let slot = 0; slot < NEAR_VARIANTS; slot += 1) {
    const seed = base + 1 + slot;
    if (slot === 0 && usePin) {
      const knobs = cleanKnobs(pin.knobs);
      chosen.push(knobs);
      variants.push({ role: 'near', knobs, palette: pin.palette ?? palettes[slot] });
      continue;
    }
    const knobs = place(chosen, (attempt) => sampler.near(slot, seed, attempt));
    chosen.push(knobs);
    variants.push({ role: 'near', knobs, palette: palettes[slot] });
  }
  for (let slot = 0; slot < DIFFERENT_VARIANTS; slot += 1) {
    const seed = base + 1 + NEAR_VARIANTS + slot;
    const knobs = place(chosen, (attempt) => sampler.different(slot, seed, attempt));
    chosen.push(knobs);
    variants.push({ role: 'different', knobs });
  }
  return Object.freeze(
    variants.map((variant) => {
      const palette =
        look.palette !== undefined && look.palette.length > 0 ? look.palette : variant.palette;
      return Object.freeze({
        role: variant.role as ArtVariantRole,
        knobs: variant.knobs,
        ...(palette === undefined ? {} : { palette }),
      });
    }),
  );
}
