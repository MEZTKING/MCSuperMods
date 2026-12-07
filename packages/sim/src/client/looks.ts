/**
 * What the client batch adds to how a project's mobs and items look (ADR 0142 D6 to D8), read
 * from the lowered runtime definitions as the runtime reads them, for Try it and the Studios'
 * previews:
 *
 * - a mob's variants with their own model, animations and size (`msm:variants`, ADR 0142 D7),
 *   picked when it spawns by weight ({@link pickVariant}); `choose: "biome"` picks among the
 *   variants without `biomes` (the preview's area has no biome) and says so;
 * - its hand bones (`msm:animated_model.hands`) and the items it holds at spawn
 *   (`msm:held_items`, ADR 0142 D6);
 * - the particles it gives off (`msm:particles`, ADR 0142 D8), anchored to a bone or the body's
 *   centre;
 * - an item's particles while held (`msm:held_particles`) and a throwable's `trail`.
 */
import type { Json, JsonObject } from '@msm/plugin-api';
import { readJsonFile } from '../blocks/catalogue.js';
import { mixSeed, SimRandom } from '../entities/wander.js';
import type { SimFiles } from '../types.js';
import { type EmitterSpec, readEmitter, readEmitters } from './emitters.js';

const isRecord = (value: Json | undefined): value is JsonObject =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

const nonEmpty = (value: Json | undefined): string | undefined =>
  typeof value === 'string' && value !== '' ? value : undefined;

/** One variant of a mob, with the defaults resolved (ADR 0071 D4, ADR 0142 D7). */
export interface VariantLook {
  readonly id: string;
  readonly texture?: string;
  /** Its own geometry (a geo model id); absent: the mob's. */
  readonly model?: string;
  /** Its own animation set; absent: the mob's. */
  readonly animations?: string;
  /** Its size, 0.25 to 4 (1 without one). */
  readonly scale: number;
  readonly weight: number;
  /** Whether it lists biomes (picked only there by `choose: "biome"`). */
  readonly inBiomes: boolean;
}

/** A variant's size range in the format. */
export const VARIANT_SCALE_MIN = 0.25;
export const VARIANT_SCALE_MAX = 4;

/** The hand bones of a mob's model (ADR 0142 D6). */
export interface HandBones {
  readonly right?: string;
  readonly left?: string;
}

/** What the client batch adds to a mob's look. */
export interface EntityClientLook {
  readonly variants: readonly VariantLook[];
  /** `choose: "biome"`. */
  readonly byBiome: boolean;
  readonly hands: HandBones;
  /** The items held at spawn, by id. */
  readonly held: { readonly main?: string; readonly off?: string };
  /** The particles it gives off. */
  readonly emitters: readonly EmitterSpec[];
  /** The bone the emitters are anchored to; absent: the body's centre. */
  readonly emitterBone?: string;
}

/** An item stack template's item id (`{ id }` or a bare id). */
function stackId(value: Json | undefined): string | undefined {
  if (typeof value === 'string') return nonEmpty(value);
  return isRecord(value) ? nonEmpty(value.id) : undefined;
}

function readVariants(value: Json | undefined): VariantLook[] {
  const list = isRecord(value) && Array.isArray(value.variants) ? value.variants : [];
  return list.flatMap((entry): VariantLook[] => {
    if (!isRecord(entry)) return [];
    const id = nonEmpty(entry.id);
    if (id === undefined) return [];
    const scale =
      typeof entry.scale === 'number' && Number.isFinite(entry.scale)
        ? Math.min(VARIANT_SCALE_MAX, Math.max(VARIANT_SCALE_MIN, entry.scale))
        : 1;
    const weight =
      typeof entry.weight === 'number' && Number.isInteger(entry.weight) && entry.weight > 0
        ? entry.weight
        : 1;
    const texture = nonEmpty(entry.texture);
    const model = nonEmpty(entry.geometry);
    const animations = nonEmpty(entry.animations);
    return [
      Object.freeze({
        id,
        ...(texture === undefined ? {} : { texture }),
        ...(model === undefined ? {} : { model }),
        ...(animations === undefined ? {} : { animations }),
        scale,
        weight,
        inBiomes: Array.isArray(entry.biomes) && entry.biomes.length > 0,
      }),
    ];
  });
}

/**
 * The client look of a mob's definition (its `components`); `undefined` when it has none of the
 * client batch's parts and no variants.
 */
export function readEntityClientLook(definition: Json | undefined): EntityClientLook | undefined {
  const components =
    isRecord(definition) && isRecord(definition.components) ? definition.components : {};
  const animated = isRecord(components['msm:animated_model'])
    ? components['msm:animated_model']
    : {};
  const handsRaw = isRecord(animated.hands) ? animated.hands : {};
  const right = nonEmpty(handsRaw.right);
  const left = nonEmpty(handsRaw.left);
  const heldRaw = isRecord(components['msm:held_items']) ? components['msm:held_items'] : {};
  const main = stackId(heldRaw.main_hand);
  const off = stackId(heldRaw.off_hand);
  const particles = isRecord(components['msm:particles']) ? components['msm:particles'] : {};
  const emitters = readEmitters(particles.emitters);
  const emitterBone = nonEmpty(particles.bone);
  const variantsComponent = components['msm:variants'];
  const variants = readVariants(variantsComponent);
  if (
    variants.length === 0 &&
    right === undefined &&
    left === undefined &&
    main === undefined &&
    off === undefined &&
    emitters.length === 0
  ) {
    return undefined;
  }
  return Object.freeze({
    variants,
    byBiome: isRecord(variantsComponent) && variantsComponent.choose === 'biome',
    hands: Object.freeze({
      ...(right === undefined ? {} : { right }),
      ...(left === undefined ? {} : { left }),
    }),
    held: Object.freeze({
      ...(main === undefined ? {} : { main }),
      ...(off === undefined ? {} : { off }),
    }),
    emitters,
    ...(emitterBone === undefined ? {} : { emitterBone }),
  });
}

/**
 * The variant a mob gets when it spawns: a weighted pick, with its own seeded draw (`seed` is
 * the mob's), so the walk the mob takes is not changed by it. With `choose: "biome"` the pick is
 * among the variants that list no biomes (the preview's area has no biome), else among all.
 */
export function pickVariant(look: EntityClientLook, seed: number): VariantLook | undefined {
  const pool =
    look.byBiome && look.variants.some((variant) => !variant.inBiomes)
      ? look.variants.filter((variant) => !variant.inBiomes)
      : look.variants;
  const total = pool.reduce((sum, variant) => sum + variant.weight, 0);
  if (total <= 0) return pool[0];
  let roll = new SimRandom(mixSeed(seed, 0x7a71)).next() * total;
  for (const variant of pool) {
    roll -= variant.weight;
    if (roll < 0) return variant;
  }
  return pool[pool.length - 1];
}

/** Where a held item's particles show (the format's `HeldHand`). */
export type HeldHand = 'main' | 'off' | 'either';

/** What the client batch adds to an item's look. */
export interface ItemClientLook {
  readonly held?: { readonly emitters: readonly EmitterSpec[]; readonly hand: HeldHand };
  readonly trail?: EmitterSpec;
}

const ITEM_PATH = /^msm\/([a-z0-9_.-]+)\/item\/([a-z0-9_./-]+)\.json$/;

/** The client look of an item definition, or `undefined` when it has none. */
export function readItemClientLook(definition: Json | undefined): ItemClientLook | undefined {
  const components =
    isRecord(definition) && isRecord(definition.components) ? definition.components : {};
  const heldRaw = components['msm:held_particles'];
  const emitters = isRecord(heldRaw) ? readEmitters(heldRaw.emitters) : [];
  const hand: HeldHand =
    isRecord(heldRaw) && (heldRaw.hand === 'main' || heldRaw.hand === 'off')
      ? heldRaw.hand
      : 'either';
  const throwable = components['msm:throwable'];
  const trail = isRecord(throwable) ? readEmitter(throwable.trail) : undefined;
  if (emitters.length === 0 && trail === undefined) return undefined;
  return Object.freeze({
    ...(emitters.length === 0 ? {} : { held: Object.freeze({ emitters, hand }) }),
    ...(trail === undefined ? {} : { trail }),
  });
}

/** Every project item with a client look, by item id. */
export function readItemClientLooks(files: SimFiles): Map<string, ItemClientLook> {
  const out = new Map<string, ItemClientLook>();
  for (const path of [...files.keys()].sort()) {
    const match = ITEM_PATH.exec(path);
    if (match === null) continue;
    const look = readItemClientLook(readJsonFile(files, path));
    if (look !== undefined) out.set(`${match[1]}:${match[2]}`, look);
  }
  return out;
}

/** Whether a held item's particles show in `hand` (`either` shows in both). */
export function heldParticlesShowIn(look: ItemClientLook, hand: 'main' | 'off'): boolean {
  const wanted = look.held?.hand ?? 'either';
  return look.held !== undefined && (wanted === 'either' || wanted === hand);
}
