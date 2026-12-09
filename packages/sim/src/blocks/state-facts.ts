/**
 * Minecraft's measured block state facts in Try it (B1160, ADR 0147 D2, D16 and A18): the
 * adapter over plugin API 1.47.0's `PreviewFacts` that every later brief asks, so none of them
 * reads the packed tables itself. The facts are an argument (the package's rule): the app loads
 * them lazily with `Target.loadPreviewFacts` and hands them to `LocalWorldSource.setStateFacts`.
 *
 * B1161 (ADR 0147 D2, A1, A5) fills the shapes' side: offset plants move by a hash of MSM's own
 * over the game's sixteen steps (TL17: the game's formula cannot be seen from outside), and
 * scaffolding holds only what stands on it, or a bottom piece what is above its floor.
 * {@link NO_STATE_FACTS} gives the answers of a preview without facts (nothing measured).
 */
import type {
  BlockStateRows,
  PlantOffsetFacts,
  PreviewFacts,
  SoundTypeFacts,
  StateField,
  SurfaceFacts,
} from '@msm/plugin-api';
import type { BlockPos, BlockState, Box, Face, Vec3 } from '../types.js';

// The facts' types are plugin API 1.47.0's (B1158); the names stay exported here for the
// package's callers.
export type {
  BlockStateRows,
  BlockStateTable,
  FuelFacts,
  ItemCombatFacts,
  LightFacts,
  MobLifeFacts,
  PlantOffsetFacts,
  PreviewFacts,
  ShapeBox,
  SoundTypeFacts,
  StateField,
  SurfaceFacts,
} from '@msm/plugin-api';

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

/**
 * Who collides with a block whose collision depends on it (scaffolding, A1): `above` stands on
 * its top, `sneakingAbove` is above its floor without standing on the top (sneaking down from
 * it, or inside a bottom piece above its two-pixel floor), `belowOrInside` the rest.
 */
export type CollisionBy = 'above' | 'sneakingAbove' | 'belowOrInside';

/** How a block is being replaced by a placing (A5). */
export type ReplaceHow = 'plain' | 'clicked' | 'beside';

/** The fluid a state holds (`BlockStateRows.fluid`): its id and amount, 1 to 8. */
export interface FluidInState {
  /** `minecraft:water`, `minecraft:flowing_water`, `minecraft:lava` or `minecraft:flowing_lava`. */
  readonly id: string;
  readonly amount: number;
}

const FACES: readonly Face[] = ['down', 'up', 'north', 'south', 'west', 'east'];

/**
 * What Try it knows of a vanilla state. `undefined` (or `false` from {@link has}) means "not
 * measured": the caller keeps its own answer, as before the facts. The members B1161 added are
 * optional, so a caller's own double of this interface needs none of them.
 */
export interface VanillaStateFacts {
  /** The whole facts, for the members no method covers (mob life, fuel, light); absent in the stub. */
  readonly facts: PreviewFacts | undefined;
  /** Whether the block has a measured row. */
  has(blockId: string): boolean;
  /**
   * The collision boxes in blocks, unmoved for an offset plant; `who` matters only for
   * scaffolding (A1), whose bottom piece holds what is above its floor.
   */
  collision(state: BlockState, who?: CollisionBy): readonly Box[] | undefined;
  /** The outline boxes in blocks, unmoved for an offset plant. */
  outline(state: BlockState): readonly Box[] | undefined;
  /**
   * An offset plant's offset at a position, in blocks: one of the game's sixteen steps on each
   * axis, picked by MSM's own hash of x and z (TL17), the same every time for a position; zero
   * for any other block.
   */
  offset(state: BlockState, pos: BlockPos): Vec3;
  /** Whether an offset plant's outline and collision move with it (B1158's `PlantOffsetFacts`). */
  plantOffset?(blockId: string): PlantOffsetFacts | undefined;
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
  /** The fluid the state holds; `null` for none, `undefined` when not measured. */
  fluid?(state: BlockState): FluidInState | null | undefined;
  /** A block's properties and default state as the game has them (B1179); `undefined` unmeasured. */
  properties?(blockId: string): StatePropertyRows | undefined;
}

/** A block's properties, each with its values in the game's order, and the default state's values. */
export interface StatePropertyRows {
  readonly properties: Readonly<Record<string, readonly string[]>>;
  readonly defaults: Readonly<Record<string, string>>;
}

/** The properties and defaults of a measured row (B1179). */
export function rowProperties(rows: BlockStateRows): StatePropertyRows {
  const defaults = valueIndices(rows, rows.defaultState);
  const properties: Record<string, readonly string[]> = {};
  const values: Record<string, string> = {};
  rows.properties.forEach(([name, list], i) => {
    properties[name] = list;
    values[name] = list[defaults[i] as number] as string;
  });
  return Object.freeze({ properties: Object.freeze(properties), defaults: Object.freeze(values) });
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
  plantOffset: () => undefined,
  lightEmission: () => undefined,
  lightBlock: () => undefined,
  faceOcclusion: () => undefined,
  skyPassesDown: () => undefined,
  sturdyTop: () => undefined,
  sounds: () => undefined,
  surface: () => PLAIN_SURFACE,
  replaceable: () => undefined,
  fluid: () => undefined,
  properties: () => undefined,
});

/**
 * MSM's own hash of a column (TL17): a 32-bit mix of x and z, the same on every call. Not the
 * game's formula, which cannot be observed from outside (A1).
 */
export function columnHash(x: number, z: number): number {
  let h = Math.imul(x | 0, 0x1b873593) ^ Math.imul(z | 0, 0x5bd1e995) ^ 0x9e3779b9;
  h ^= h >>> 15;
  h = Math.imul(h, 0x85ebca6b);
  h ^= h >>> 13;
  h = Math.imul(h, 0xc2b2ae35);
  h ^= h >>> 16;
  return h >>> 0;
}

/** The game's steps an axis for an offset plant (A1: sixteen, from the sweep's grid). */
export const PLANT_OFFSET_STEPS = 16;

/**
 * An offset plant's offset at a column: x and z within plus or minus `xz` and y from `-y` to 0,
 * each one of {@link PLANT_OFFSET_STEPS} even steps chosen by {@link columnHash}.
 */
export function plantOffsetAt(offset: PlantOffsetFacts, x: number, z: number): Vec3 {
  const h = columnHash(x, z);
  const last = PLANT_OFFSET_STEPS - 1;
  const across = (step: number, low: number, high: number): number =>
    low + ((high - low) * step) / last;
  const y = offset.y ?? 0;
  return Object.freeze({
    x: across(h & last, -offset.xz, offset.xz),
    y: y === 0 ? 0 : across((h >>> 8) & last, -y, 0),
    z: across((h >>> 4) & last, -offset.xz, offset.xz),
  });
}

/** A bottom scaffolding piece's floor, two pixels high (A1), in blocks. */
export const SCAFFOLDING_FLOOR: readonly Box[] = Object.freeze([
  Object.freeze([0, 0, 0, 1, 2 / 16, 1]) as unknown as Box,
]);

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
export function fromPreviewFacts(facts: PreviewFacts): VanillaStateFacts {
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
  const propertyRows = new Map<string, StatePropertyRows>();
  return Object.freeze({
    facts,
    has: (id: string) => table.blocks[id] !== undefined,
    properties(id: string) {
      const rows = table.blocks[id];
      if (rows === undefined) return undefined;
      let out = propertyRows.get(id);
      if (out === undefined) {
        out = rowProperties(rows);
        propertyRows.set(id, out);
      }
      return out;
    },
    collision(state: BlockState, who: CollisionBy = 'above') {
      const rows = table.blocks[state.name];
      // Scaffolding holds what stands on it by its top, and a bottom piece what is above its
      // floor by the floor; nothing else (A1).
      if (rows?.collisionByEntity === true && who !== 'above') {
        return who === 'sneakingAbove' && state.properties.bottom === 'true'
          ? SCAFFOLDING_FLOOR
          : shape(0);
      }
      const index = read(state, (r) => r.collision);
      return index === undefined ? undefined : shape(index);
    },
    outline(state: BlockState) {
      const index = read(state, (r) => r.outline);
      return index === undefined ? undefined : shape(index);
    },
    offset(state: BlockState, pos: BlockPos) {
      const offset = facts.offsets[state.name];
      return offset === undefined ? ZERO : plantOffsetAt(offset, pos.x, pos.z);
    },
    plantOffset: (id: string) => facts.offsets[id],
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
    fluid(state: BlockState) {
      if (table.blocks[state.name] === undefined) return undefined;
      const value = read(state, (r) => r.fluid);
      if (value === undefined || value === null) return null;
      const hash = value.indexOf('#');
      return hash < 0
        ? { id: value, amount: 8 }
        : { id: value.slice(0, hash), amount: Number(value.slice(hash + 1)) };
    },
  });
}
