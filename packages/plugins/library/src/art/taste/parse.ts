/**
 * Reading a style file (ADR 0140 D4): `my-style.json` or a shared `.msmstyle.json`. A file
 * that is not a style, is from a newer major version or holds bad values is refused with plain
 * sentences; a file of a newer minor version is read and the fields this code does not know are
 * kept, so writing it back loses nothing. The palette lean is worked out again from the picks.
 *
 * @packageDocumentation
 */

import type { ArtDetail } from '../info';
import { BLOCKLOOM_MODIFIER_IDS, withLean } from './learn';
import { isPaletteColour } from './palette';
import {
  ART_FAMILIES,
  ART_FAMILY_LABELS,
  ART_STYLE_MINOR,
  ART_STYLE_SCHEMA,
  ART_STYLE_VERSION,
  type ArtFamily,
  type ArtKnobs,
  type ArtPalette,
  type ArtPick,
  type ArtPin,
  type ArtStyle,
  BLOCKLOOM_FINISHES,
  type BlockloomFinish,
  CLASSIC_DETAILS,
  MAX_KEPT_PALETTES,
  MAX_PALETTE_COLOURS,
  MAX_PICKS_PER_FAMILY,
} from './types';

/** What reading a style file gives: the style, or the problems in plain sentences. */
export type ArtStyleRead =
  | { readonly ok: true; readonly style: ArtStyle }
  | { readonly ok: false; readonly problems: readonly string[] };

/** At most this many problems are listed; the rest are counted. */
const MAX_PROBLEMS = 6;

type Json = Record<string, unknown>;

const isObject = (value: unknown): value is Json =>
  value !== null && typeof value === 'object' && !Array.isArray(value);

const isWhole = (value: unknown): value is number =>
  typeof value === 'number' && Number.isInteger(value);

const quote = (value: unknown): string => {
  const text = typeof value === 'string' ? value : JSON.stringify(value);
  return `"${(text ?? String(value)).slice(0, 40)}"`;
};

const BLOCKLOOM_KNOB_FIELDS = [
  'engine',
  'seed',
  'finish',
  'grain',
  'contrast',
  'hue',
  'modifiers',
  'accent',
];
const CLASSIC_KNOB_FIELDS = ['engine', 'seed', 'detail', 'hueShift'];
const PICK_FIELDS = ['recipe', 'knobs', 'palette'];
const PIN_FIELDS = ['knobs', 'palette'];
const STYLE_FIELDS = ['schema', 'version', 'minor', 'picks', 'pinned', 'lean', 'palettes'];

/** Reads one file; `newer` keeps the fields this code does not know. */
class Reader {
  readonly problems: string[] = [];
  readonly newer: boolean;

  constructor(newer: boolean) {
    this.newer = newer;
  }

  problem(text: string): void {
    this.problems.push(text);
  }

  /** The unknown fields of `raw` when the file is newer, else nothing. */
  extra(raw: Json, known: readonly string[]): Json {
    if (!this.newer) return {};
    const out: Json = {};
    for (const key of Object.keys(raw)) if (!known.includes(key)) out[key] = raw[key];
    return out;
  }

  palette(raw: unknown, where: string): ArtPalette | undefined | null {
    if (raw === undefined) return undefined;
    if (!Array.isArray(raw) || raw.length === 0 || raw.length > MAX_PALETTE_COLOURS) {
      this.problem(`${where} has a palette that is not a list of one to eight colours.`);
      return null;
    }
    const colours = raw.map((item) => (typeof item === 'string' ? item.toLowerCase() : item));
    const bad = colours.find((item) => !isPaletteColour(item));
    if (bad !== undefined) {
      this.problem(`${where} has a palette colour ${quote(bad)} that is not like #a1b2c3.`);
      return null;
    }
    return Object.freeze(colours as string[]);
  }

  knobs(raw: unknown, where: string): ArtKnobs | null {
    if (!isObject(raw)) {
      this.problem(`${where} has no knobs.`);
      return null;
    }
    const before = this.problems.length;
    const seed = raw.seed;
    if (!isWhole(seed) || seed < 0) this.problem(`${where} has a seed that is not a whole number.`);
    if (raw.engine === 'classic') {
      const detail = raw.detail;
      const hueShift = raw.hueShift;
      if (!CLASSIC_DETAILS.includes(detail as ArtDetail)) {
        this.problem(`${where} has a detail ${quote(detail)} MSM does not know.`);
      }
      if (!isWhole(hueShift) || hueShift < 8 || hueShift > 16) {
        this.problem(`${where} has a hue shift that is not a whole number from 8 to 16.`);
      }
      if (this.problems.length > before) return null;
      return Object.freeze({
        ...this.extra(raw, CLASSIC_KNOB_FIELDS),
        engine: 'classic',
        seed: seed as number,
        detail: detail as ArtDetail,
        hueShift: hueShift as number,
      });
    }
    if (raw.engine !== 'blockloom') {
      this.problem(`${where} is for a picture style ${quote(raw.engine)} MSM does not know.`);
      return null;
    }
    const { finish, grain, contrast, hue, modifiers, accent } = raw;
    if (!BLOCKLOOM_FINISHES.includes(finish as BlockloomFinish)) {
      this.problem(`${where} has a finish ${quote(finish)} MSM does not know.`);
    }
    for (const [name, value] of [
      ['grain', grain],
      ['contrast', contrast],
    ] as const) {
      if (!isWhole(value) || value < 0 || value > 100) {
        this.problem(`${where} has a ${name} that is not a whole number from 0 to 100.`);
      }
    }
    if (!isWhole(hue) || hue < -180 || hue > 180) {
      this.problem(`${where} has a hue that is not a whole number from -180 to 180.`);
    }
    if (!Array.isArray(modifiers)) {
      this.problem(`${where} has no list of effects.`);
    } else {
      const bad = modifiers.find((id) => !BLOCKLOOM_MODIFIER_IDS.includes(id as string));
      if (bad !== undefined)
        this.problem(`${where} has an effect ${quote(bad)} MSM does not know.`);
    }
    const colour = typeof accent === 'string' ? accent.toLowerCase() : accent;
    if (colour !== undefined && !isPaletteColour(colour)) {
      this.problem(`${where} has an effect colour ${quote(accent)} that is not like #a1b2c3.`);
    }
    if (this.problems.length > before) return null;
    return Object.freeze({
      ...this.extra(raw, BLOCKLOOM_KNOB_FIELDS),
      engine: 'blockloom',
      seed: seed as number,
      finish: finish as BlockloomFinish,
      grain: grain as number,
      contrast: contrast as number,
      hue: hue as number,
      modifiers: Object.freeze([...(modifiers as string[])]),
      ...(colour === undefined ? {} : { accent: colour as string }),
    });
  }

  /** A pick, `null` when it is bad, or the raw value kept from a newer file's new engine. */
  pick(raw: unknown, where: string): ArtPick | null {
    if (!isObject(raw)) {
      this.problem(`${where} is not a pick.`);
      return null;
    }
    if (
      this.newer &&
      isObject(raw.knobs) &&
      !['blockloom', 'classic'].includes(raw.knobs.engine as string)
    ) {
      return raw as unknown as ArtPick;
    }
    const recipe = raw.recipe;
    if (typeof recipe !== 'string' || recipe === '') this.problem(`${where} names no recipe.`);
    const knobs = this.knobs(raw.knobs, where);
    const palette = this.palette(raw.palette, where);
    if (typeof recipe !== 'string' || recipe === '' || knobs === null || palette === null)
      return null;
    return Object.freeze({
      ...this.extra(raw, PICK_FIELDS),
      recipe,
      knobs,
      ...(palette === undefined ? {} : { palette }),
    });
  }

  picks(raw: unknown): ArtStyle['picks'] | null {
    if (raw === undefined) raw = {};
    if (!isObject(raw)) {
      this.problem('Its picks are not grouped by family.');
      return null;
    }
    const out: Record<string, unknown> = this.extra(raw, ART_FAMILIES);
    for (const family of ART_FAMILIES) {
      const list = raw[family] ?? [];
      const label = ART_FAMILY_LABELS[family as ArtFamily];
      if (!Array.isArray(list)) {
        this.problem(`Its ${label} picks are not a list.`);
        continue;
      }
      const picks: ArtPick[] = [];
      list.forEach((item, index) => {
        const pick = this.pick(item, `Pick ${index + 1} of ${label}`);
        if (pick !== null) picks.push(pick);
      });
      out[family] = Object.freeze(picks.slice(Math.max(0, picks.length - MAX_PICKS_PER_FAMILY)));
    }
    return Object.freeze(out) as ArtStyle['picks'];
  }

  pinned(raw: unknown): ArtStyle['pinned'] | null {
    if (raw === undefined) return Object.freeze({});
    if (!isObject(raw)) {
      this.problem('Its pinned looks are not listed by recipe.');
      return null;
    }
    const out: Record<string, ArtPin> = {};
    for (const recipe of Object.keys(raw).sort()) {
      const item = raw[recipe];
      const where = `The pinned look of ${quote(recipe)}`;
      if (!isObject(item)) {
        this.problem(`${where} is not a look.`);
        continue;
      }
      const knobs = this.knobs(item.knobs, where);
      const palette = this.palette(item.palette, where);
      if (knobs === null || palette === null) continue;
      out[recipe] = Object.freeze({
        ...this.extra(item, PIN_FIELDS),
        knobs,
        ...(palette === undefined ? {} : { palette }),
      });
    }
    return Object.freeze(out);
  }

  palettes(raw: unknown): ArtStyle['palettes'] | null {
    if (raw === undefined) return Object.freeze([]);
    if (!Array.isArray(raw)) {
      this.problem('Its kept colours are not a list.');
      return null;
    }
    const out: ArtPalette[] = [];
    raw.forEach((item, index) => {
      const palette = this.palette(item, `Kept colours ${index + 1}`);
      if (palette !== undefined && palette !== null) out.push(palette);
    });
    return Object.freeze(out.slice(Math.max(0, out.length - MAX_KEPT_PALETTES)));
  }
}

const refuse = (problems: readonly string[]): ArtStyleRead => {
  const shown = problems.slice(0, MAX_PROBLEMS);
  const more = problems.length - shown.length;
  return Object.freeze({
    ok: false,
    problems: Object.freeze(
      more > 0
        ? [...shown, `There ${more === 1 ? 'is 1 more problem' : `are ${more} more problems`}.`]
        : shown,
    ),
  });
};

/**
 * A style read from the text of a style file (ADR 0140 D4), or the problems that refuse it,
 * each a plain sentence: not JSON, not a style file, from a newer MSM, or a bad pick, pinned
 * look or palette (at most six listed). A file of a newer minor version keeps every field this
 * code does not know; one of this minor version drops them. More than 200 picks in a family
 * keep the newest 200.
 */
export function parseArtStyle(text: string): ArtStyleRead {
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch {
    return refuse(['This file is not a style file: it is not JSON.']);
  }
  if (!isObject(raw) || raw.schema !== ART_STYLE_SCHEMA) {
    return refuse([`This file is not an MSM style file: it does not say "${ART_STYLE_SCHEMA}".`]);
  }
  const version = raw.version;
  if (!isWhole(version) || version < 1) {
    return refuse(['This style file has no version MSM knows.']);
  }
  if (version > ART_STYLE_VERSION) {
    return refuse([
      `This style file was saved by a newer MSM (style version ${version}); update MSM to use it.`,
    ]);
  }
  const minor = raw.minor ?? 0;
  if (!isWhole(minor) || minor < 0) {
    return refuse(['This style file has a minor version that is not a whole number.']);
  }
  const reader = new Reader(minor > ART_STYLE_MINOR);
  const picks = reader.picks(raw.picks);
  const pinned = reader.pinned(raw.pinned);
  const palettes = reader.palettes(raw.palettes);
  if (reader.problems.length > 0 || picks === null || pinned === null || palettes === null) {
    return refuse(reader.problems);
  }
  const style = {
    ...reader.extra(raw, STYLE_FIELDS),
    schema: ART_STYLE_SCHEMA,
    version: ART_STYLE_VERSION,
    minor: Math.max(minor, ART_STYLE_MINOR),
    picks,
    pinned,
    lean: Object.freeze({}),
    palettes,
  } as ArtStyle;
  return Object.freeze({ ok: true, style: withLean(style) });
}
