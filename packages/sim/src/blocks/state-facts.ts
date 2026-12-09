/**
 * Minecraft's measured block state facts in Try it (B1160, ADR 0147 D2, D16 and A18): the
 * adapter over plugin API 1.47.0's `PreviewFacts` that every later brief asks, so none of them
 * reads the packed tables itself. The facts are an argument (the package's rule): the app loads
 * them lazily with `Target.loadPreviewFacts` and hands them to `LocalWorldSource.setStateFacts`.
 *
 * The shape below is `PreviewFacts` as the plan's B1158 gives it, written out here because that
 * brief adds it to `@msm/plugin-api` in the same wave; once it has merged, these types are
 * replaced by the import (structurally they are the same, so the target's answer fits either).
 *
 * The scaffold only adapts: {@link NO_STATE_FACTS} gives today's answers (nothing known, so the
 * catalogue keeps its own shapes), and nothing in the simulation acts on the facts yet; B1161
 * (shapes, surfaces, placing), B1162 (light) and B1164 (sounds) do.
 */
import type { BlockPos, BlockState, Box, Face, Vec3 } from '../types.js';

/** A box in pixels (sixteenths of a block) `[x1, y1, z1, x2, y2, z2]`. */
export type ShapeBox = readonly [number, number, number, number, number, number];

/**
 * One field over a block's states: one value for all, or a table over only the properties it
 * depends on (by index into `properties`, the last fastest).
 */
export type StateField<T> = T | { readonly by: readonly number[]; readonly values: readonly T[] };

/** The shape table and the rows of every block (`PreviewFacts.blockStates`). */
export interface BlockStateTable {
  /** Shapes, de-duplicated; index 0 is empty, 1 the full cube. */
  readonly shapes: readonly (readonly ShapeBox[])[];
  readonly blocks: Readonly<Record<string, BlockStateRows>>;
}

/** One block's fields over its states. */
export interface BlockStateRows {
  readonly properties: readonly (readonly [string, readonly string[]])[];
  /** The default state's index (the last property fastest, as the game counts states). */
  readonly defaultState: number;
  readonly collision: StateField<number>;
  readonly outline: StateField<number>;
  readonly lightEmission: StateField<number>;
  /** 0, 1 or 15; a state with `faceOcclusion` blocks by its face shapes instead. */
  readonly lightBlock: StateField<number>;
  /** Shape indices of the six faces (down, up, north, south, west, east). */
  readonly faceOcclusion?: StateField<
    readonly [number, number, number, number, number, number] | null
  >;
  /** Bits, low first: see {@link STATE_FLAG}. */
  readonly flags: StateField<number>;
  /** A sound type or set name; null for none. */
  readonly soundType: StateField<string | null>;
  readonly fluid?: StateField<string | null>;
  /** Only scaffolding: its collision depends on who collides (A1). */
  readonly collisionByEntity?: true;
  readonly blockEntity?: true;
}

export interface SurfaceFacts {
  readonly friction?: number;
  readonly speedFactor?: number;
  readonly jumpFactor?: number;
}

/** Offsets in blocks, in 16 steps an axis: x and z within plus or minus `xz`, y from `-y` to 0. */
export interface PlantOffsetFacts {
  readonly xz: number;
  readonly y?: number;
  readonly collision?: true;
}

export interface SoundTypeFacts {
  readonly break?: string;
  readonly step?: string;
  readonly place?: string;
  readonly hit?: string;
  readonly fall?: string;
  readonly volume: number;
  readonly pitch: number;
}

export interface ItemCombatFacts {
  readonly damage: number;
  readonly attackSpeed: number;
}

export interface MobLifeFacts {
  readonly hand: ItemCombatFacts;
  readonly hurtTicks: number;
  readonly removeAfterDeathTicks: number;
  readonly cooldownFloor: number;
  readonly items: Readonly<Record<string, ItemCombatFacts>>;
}

export interface FuelFacts {
  readonly ticks: number;
  readonly remainder?: string;
}

export interface LightFacts {
  readonly max: number;
  readonly skyFull: number;
}

/** Plugin API 1.47.0's `PreviewFacts` (B1158), as this package reads it. */
export interface PreviewFactsShape {
  readonly blockStates: BlockStateTable;
  readonly surfaces: Readonly<Record<string, SurfaceFacts>>;
  readonly offsets: Readonly<Record<string, PlantOffsetFacts>>;
  readonly soundTypes: Readonly<Record<string, SoundTypeFacts>>;
  readonly mobLife: MobLifeFacts;
  readonly fuel: Readonly<Record<string, FuelFacts>>;
  readonly light: LightFacts;
}

/** The bits of `BlockStateRows.flags`, low first. */
export const STATE_FLAG = Object.freeze({
  skyPassesDown: 1,
  canOcclude: 2,
  solidRender: 4,
  replaceable: 8,
  replaceableClicked: 16,
  replaceableBeside: 32,
  sturdyTop: 64,
  air: 128,
});

/** Who collides with a block whose collision depends on it (scaffolding, A1). */
export type CollisionBy = 'above' | 'sneakingAbove' | 'belowOrInside';

/** How a block is being replaced by a placing (A5). */
export type ReplaceHow = 'plain' | 'clicked' | 'beside';

const FACES: readonly Face[] = ['down', 'up', 'north', 'south', 'west', 'east'];

/**
 * What Try it knows of a vanilla state. `undefined` (or `false` from {@link has}) means "not
 * measured": the caller keeps its own answer, as before the facts.
 */
export interface VanillaStateFacts {
  /** The whole facts, for the members no method covers (mob life, fuel, light); absent in the stub. */
  readonly facts: PreviewFactsShape | undefined;
  /** Whether the block has a measured row. */
  has(blockId: string): boolean;
  /** The collision boxes in blocks; `who` matters only for scaffolding. */
  collision(state: BlockState, who?: CollisionBy): readonly Box[] | undefined;
  outline(state: BlockState): readonly Box[] | undefined;
  /** An offset plant's offset at a position, in blocks (zero until B1161). */
  offset(state: BlockState, pos: BlockPos): Vec3;
  lightEmission(state: BlockState): number | undefined;
  lightBlock(state: BlockState): number | undefined;
  /** The face's occlusion shape, for a state that blocks light by shape. */
  faceOcclusion(state: BlockState, face: Face): readonly Box[] | undefined;
  skyPassesDown(state: BlockState): boolean | undefined;
  sturdyTop(state: BlockState): boolean | undefined;
  sounds(state: BlockState): SoundTypeFacts | undefined;
  /** Friction, speed and jump factor of the block (per block, A5); the game's 0.6, 1 and 1 by default. */
  surface(blockId: string): Required<SurfaceFacts>;
  replaceable(state: BlockState, how: ReplaceHow): boolean | undefined;
}

const ZERO: Vec3 = Object.freeze({ x: 0, y: 0, z: 0 });
const PLAIN_SURFACE: Required<SurfaceFacts> = Object.freeze({
  friction: 0.6,
  speedFactor: 1,
  jumpFactor: 1,
});

/** No facts: every answer is "not measured", so Try it behaves as before B1158. */
export const NO_STATE_FACTS: VanillaStateFacts = Object.freeze({
  facts: undefined,
  has: () => false,
  collision: () => undefined,
  outline: () => undefined,
  offset: () => ZERO,
  lightEmission: () => undefined,
  lightBlock: () => undefined,
  faceOcclusion: () => undefined,
  skyPassesDown: () => undefined,
  sturdyTop: () => undefined,
  sounds: () => undefined,
  surface: () => PLAIN_SURFACE,
  replaceable: () => undefined,
});

/**
 * The index of a state among its block's states (the last property fastest, as the game counts
 * them); a missing or unknown value takes the default state's. `-1` for an unmeasured block.
 */
export function stateIndex(rows: BlockStateRows, state: BlockState): number {
  const defaults = valueIndices(rows, rows.defaultState);
  let index = 0;
  rows.properties.forEach(([name, values], i) => {
    const at = values.indexOf(state.properties[name] ?? '');
    index = index * values.length + (at < 0 ? (defaults[i] as number) : at);
  });
  return index;
}

/** Each property's value index in the state of `index`. */
function valueIndices(rows: BlockStateRows, index: number): number[] {
  const out: number[] = [];
  for (let i = rows.properties.length - 1; i >= 0; i -= 1) {
    const size = (rows.properties[i] as readonly [string, readonly string[]])[1].length;
    out[i] = index % size;
    index = Math.floor(index / size);
  }
  return out;
}

/** A field's value for the state of `index` (`StateField`'s rule). */
export function fieldAt<T>(rows: BlockStateRows, field: StateField<T>, index: number): T {
  if (typeof field !== 'object' || field === null || !('by' in field)) return field as T;
  const values = valueIndices(rows, index);
  let at = 0;
  for (const property of field.by) {
    const size = (rows.properties[property] as readonly [string, readonly string[]])[1].length;
    at = at * size + (values[property] as number);
  }
  return field.values[at] as T;
}

/** The adapter over measured facts (ADR 0147 A18). */
export function fromPreviewFacts(facts: PreviewFactsShape): VanillaStateFacts {
  const table = facts.blockStates;
  const boxes = new Map<number, readonly Box[]>();
  const shape = (index: number): readonly Box[] => {
    let out = boxes.get(index);
    if (out === undefined) {
      out = Object.freeze(
        (table.shapes[index] ?? []).map(
          (b) => Object.freeze(b.map((n) => n / 16)) as unknown as Box,
        ),
      );
      boxes.set(index, out);
    }
    return out;
  };
  const read = <T>(
    state: BlockState,
    pick: (rows: BlockStateRows) => StateField<T> | undefined,
  ): T | undefined => {
    const rows = table.blocks[state.name];
    const field = rows === undefined ? undefined : pick(rows);
    return rows === undefined || field === undefined
      ? undefined
      : fieldAt(rows, field, stateIndex(rows, state));
  };
  const flag = (state: BlockState, bit: number): boolean | undefined => {
    const flags = read(state, (rows) => rows.flags);
    return flags === undefined ? undefined : (flags & bit) !== 0;
  };
  return Object.freeze({
    facts,
    has: (id: string) => table.blocks[id] !== undefined,
    collision(state: BlockState, who: CollisionBy = 'above') {
      const rows = table.blocks[state.name];
      // Scaffolding holds only what stands on it (A1); B1161 adds the bottom piece's floor.
      if (rows?.collisionByEntity === true && who !== 'above') return shape(0);
      const index = read(state, (r) => r.collision);
      return index === undefined ? undefined : shape(index);
    },
    outline(state: BlockState) {
      const index = read(state, (r) => r.outline);
      return index === undefined ? undefined : shape(index);
    },
    offset: () => ZERO,
    lightEmission: (state: BlockState) => read(state, (r) => r.lightEmission),
    lightBlock: (state: BlockState) => read(state, (r) => r.lightBlock),
    faceOcclusion(state: BlockState, face: Face) {
      const six = read(state, (r) => r.faceOcclusion);
      return six === undefined || six === null ? undefined : shape(six[FACES.indexOf(face)] ?? 0);
    },
    skyPassesDown: (state: BlockState) => flag(state, STATE_FLAG.skyPassesDown),
    sturdyTop: (state: BlockState) => flag(state, STATE_FLAG.sturdyTop),
    sounds(state: BlockState) {
      const name = read(state, (r) => r.soundType);
      return name === undefined || name === null ? undefined : facts.soundTypes[name];
    },
    surface: (id: string) => ({ ...PLAIN_SURFACE, ...facts.surfaces[id] }),
    replaceable: (state: BlockState, how: ReplaceHow) =>
      flag(
        state,
        how === 'clicked'
          ? STATE_FLAG.replaceableClicked
          : how === 'beside'
            ? STATE_FLAG.replaceableBeside
            : STATE_FLAG.replaceable,
      ),
  });
}
