/**
 * The packed form of the preview facts (ADR 0147 D16 as amended by A18, plugin API
 * `PreviewFacts`) and its unpacking, shared by the built-in targets.
 *
 * A target may not import another target, so this file is kept **byte for byte the same** in
 * every target's `preview-facts/` folder (`packages/targets/all/test/preview-facts.test.ts`
 * compares them): change them all. What differs between the targets is in each folder's
 * `index.ts` and its generated files, written by `node tools/measure-block-states/index.ts` from
 * the target's `measured.jsonl` (what `BlockStateSweepParityTest` read on the target's game).
 */
import type {
  BlockStateRows,
  FuelFacts,
  ItemCombatFacts,
  MobLifeFacts,
  PlantOffsetFacts,
  PreviewFacts,
  ShapeBox,
  SoundTypeFacts,
  StateField,
  SurfaceFacts,
} from '@msm/plugin-api';

// Comments below the header are line comments on purpose: a bundle that is not minified keeps
// block comments, and these facts have a size budget (ADR 0147 A18).

// One field over a block's states, packed: one value, or the properties it depends on (`b`)
// and the values over them (`v`), the last property fastest.
export type PackedField<T> = T | { b: number[]; v: T[] };

// A block's row: its properties, default state, collision, outline, light emission, light
// blocking, flags and sound type; then, where any state has one, its face occlusion, fluid
// (`<bare fluid id>#<amount>`), 1 when its collision depends on who collides, and 1 when it has a
// block entity (null for a member left out before a later one).
export type PackedRow = [
  properties: [string, string[]][],
  defaultState: number,
  collision: PackedField<number>,
  outline: PackedField<number>,
  lightEmission: PackedField<number>,
  lightBlock: PackedField<number>,
  flags: PackedField<number>,
  soundType: PackedField<string | null>,
  faceOcclusion?: PackedField<number[] | null> | null,
  fluid?: PackedField<string | null> | null,
  collisionByEntity?: 1 | null,
  blockEntity?: 1 | null,
];

// What one target's sweep packs to. Ids are without `minecraft:` (block, item, fluid and sound
// event ids alike); every record is sorted by key.
export interface PackedPreviewFacts {
  shapes: number[][][];
  blocks: Record<string, PackedRow>;
  surfaces: Record<string, SurfaceFacts>;
  offsets: Record<string, PlantOffsetFacts>;
  // Left out for a target whose blocks name sound sets: its loader builds them from its sets.
  soundTypes?: Record<string, SoundTypeFacts>;
  hand: [damage: number, attackSpeed: number];
  items: Record<string, [damage: number, attackSpeed: number]>;
  // An item's burn ticks, or its ticks and the item it leaves in the fuel slot.
  fuel: Record<string, number | [ticks: number, remainder: string]>;
}

// A target's facts as differences from the previous target's packed facts: the shapes it adds
// (numbered after the previous target's), the sound names it renames in every row, and the
// blocks, surfaces, offsets, items and fuel it adds or changes (null: removed).
export interface PackedPreviewDifferences {
  shapes: number[][][];
  soundRenames: Record<string, string>;
  blocks: Record<string, PackedRow | null>;
  surfaces: Record<string, SurfaceFacts | null>;
  offsets: Record<string, PlantOffsetFacts | null>;
  hand?: [damage: number, attackSpeed: number];
  items: Record<string, [damage: number, attackSpeed: number] | null>;
  fuel: Record<string, number | [ticks: number, remainder: string] | null>;
}

// Measured by the B1156 spike on both built-in targets (ADR 0147 A6): the hurt window, the
// delay from 0 health to removal and the attack cooldown's floor. The light range is the game's.
const MOB_LIFE = { hurtTicks: 10, removeAfterDeathTicks: 20, cooldownFloor: 0.2 } as const;
const LIGHT = { max: 15, skyFull: 15 } as const;

// An id with its namespace.
const id = (name: string): string => (name.includes(':') ? name : `minecraft:${name}`);

// The JSON inside a deflated base64 text.
export async function inflateJson(base64: string): Promise<unknown> {
  const bytes = Uint8Array.from(atob(base64), (character) => character.charCodeAt(0));
  const text = new Blob([bytes]).stream().pipeThrough(new DecompressionStream('deflate-raw'));
  return JSON.parse(await new Response(text).text());
}

// A packed field's values, each changed by `change`.
function mapField<T, U>(field: PackedField<T>, change: (value: T) => U): PackedField<U> {
  if (field !== null && typeof field === 'object' && 'b' in field && 'v' in field) {
    return { b: field.b, v: field.v.map(change) };
  }
  return change(field as T);
}

// A record with the differences applied (null removes), sorted by key.
function merge<T>(base: Record<string, T>, changes: Record<string, T | null>): Record<string, T> {
  const merged: Record<string, T> = { ...base };
  for (const [key, value] of Object.entries(changes)) {
    if (value === null) delete merged[key];
    else merged[key] = value;
  }
  return Object.fromEntries(Object.entries(merged).sort(([a], [b]) => (a < b ? -1 : 1)));
}

// A row with its sound names renamed.
function renameSounds(row: PackedRow, renames: Record<string, string>): PackedRow {
  const renamed = [...row] as PackedRow;
  renamed[7] = mapField(row[7], (name) => (name === null ? null : (renames[name] ?? name)));
  return renamed;
}

/** The packed facts of a target from the previous target's and its differences. */
export function applyDifferences(
  base: PackedPreviewFacts,
  differences: PackedPreviewDifferences,
): PackedPreviewFacts {
  const blocks: Record<string, PackedRow> = {};
  for (const [name, row] of Object.entries(base.blocks)) {
    blocks[name] = renameSounds(row, differences.soundRenames);
  }
  return {
    shapes: [...base.shapes, ...differences.shapes],
    blocks: merge(blocks, differences.blocks),
    surfaces: merge(base.surfaces, differences.surfaces),
    offsets: merge(base.offsets, differences.offsets),
    hand: differences.hand ?? base.hand,
    items: merge(base.items, differences.items),
    fuel: merge(base.fuel, differences.fuel),
  };
}

// A packed field as the API's.
function field<T, U = T>(packed: PackedField<T>, change?: (value: T) => U): StateField<U> {
  const each = change ?? ((value: T) => value as unknown as U);
  if (packed !== null && typeof packed === 'object' && 'b' in packed && 'v' in packed) {
    return { by: packed.b, values: packed.v.map(each) };
  }
  return each(packed as T);
}

// One block's rows.
function rows(row: PackedRow): BlockStateRows {
  const [properties, defaultState, collision, outline, lightEmission, lightBlock, flags, sound] =
    row;
  const [, , , , , , , , faceOcclusion, fluid, collisionByEntity, blockEntity] = row;
  return {
    properties: properties.map(([name, values]) => [name, values] as const),
    defaultState,
    collision: field(collision),
    outline: field(outline),
    lightEmission: field(lightEmission),
    lightBlock: field(lightBlock),
    ...(faceOcclusion === undefined || faceOcclusion === null
      ? {}
      : {
          faceOcclusion: field(
            faceOcclusion,
            (faces) =>
              faces as unknown as readonly [number, number, number, number, number, number],
          ),
        }),
    flags: field(flags),
    soundType: field(sound),
    ...(fluid === undefined || fluid === null
      ? {}
      : { fluid: field(fluid, (value) => (value === null ? null : id(value))) }),
    ...(collisionByEntity === 1 ? { collisionByEntity: true as const } : {}),
    ...(blockEntity === 1 ? { blockEntity: true as const } : {}),
  };
}

// A sound type with its events' namespaces.
function soundType(packed: SoundTypeFacts): SoundTypeFacts {
  const facts: SoundTypeFacts = { volume: packed.volume, pitch: packed.pitch };
  for (const event of ['break', 'step', 'place', 'hit', 'fall'] as const) {
    const sound = packed[event];
    if (sound !== undefined) facts[event] = id(sound);
  }
  return facts;
}

/**
 * The facts of packed facts. `soundTypes` are the target's own when it names sound sets, else
 * the packed ones are read.
 */
export function unpackPreviewFacts(
  packed: PackedPreviewFacts,
  soundTypes?: Readonly<Record<string, SoundTypeFacts>>,
): PreviewFacts {
  const keyed = <T, U>(record: Record<string, T>, change: (value: T) => U): Record<string, U> =>
    Object.fromEntries(Object.entries(record).map(([key, value]) => [id(key), change(value)]));
  const items: Record<string, ItemCombatFacts> = keyed(packed.items, ([damage, attackSpeed]) => ({
    damage,
    attackSpeed,
  }));
  const mobLife: MobLifeFacts = {
    hand: { damage: packed.hand[0], attackSpeed: packed.hand[1] },
    ...MOB_LIFE,
    items,
  };
  const fuel: Record<string, FuelFacts> = keyed(packed.fuel, (value) =>
    typeof value === 'number' ? { ticks: value } : { ticks: value[0], remainder: id(value[1]) },
  );
  const sounds =
    soundTypes ??
    Object.fromEntries(
      Object.entries(packed.soundTypes ?? {}).map(([name, facts]) => [name, soundType(facts)]),
    );
  return {
    blockStates: {
      shapes: packed.shapes as unknown as readonly (readonly ShapeBox[])[],
      blocks: keyed(packed.blocks, rows),
    },
    surfaces: keyed(packed.surfaces, (value) => value),
    offsets: keyed(packed.offsets, (value) => value),
    soundTypes: sounds,
    mobLife,
    fuel,
    light: { ...LIGHT },
  };
}
