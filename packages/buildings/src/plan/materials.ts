/**
 * Which blocks a plan's materials become (ADR 0145 D6, A13): walls from every full building block,
 * a block of a family with stairs and slabs preferred when it is close in colour; roofs only from
 * families with stairs and slabs; doors, floors and porches of the wall's wood.
 *
 * Nothing here holds a list of blocks. Families and woods are found in the target's own block
 * states by the ends of their names; colours come from the table made from the user's jar.
 */
import type { BuildingBlockFacts } from '@msm/plugin-api';
import { createBlockMatcher } from '../colours/match';
import { type BlockColourTable, blockColour } from '../colours/table';
import { formatState } from '../model/blocks';
import type { TargetBlockStates } from '../model/replace';
import type { PlanMaterial } from './types';

/**
 * How close in colour (CIELAB) a block of a family with stairs and slabs must be to the asked
 * colour to be taken for a wall before a nearer block without them (A13).
 */
export const WALL_FAMILY_DISTANCE = 6;

/** The colour of a chimney whose plan gives none: brick. */
export const CHIMNEY_COLOUR = '#96614f';
/** The colour of a sail's cloth. */
export const SAIL_COLOUR = '#e9ecec';

/** A full block with the stairs and the slab of its family. */
export interface BlockFamily {
  full: string;
  stairs: string;
  slab: string;
}

/** A wood: its planks and what is made of them. */
export interface Wood {
  planks: string;
  door: string;
  stairs?: string;
  slab?: string;
  log?: string;
}

/** What a roof is built of: full blocks, and stairs and slabs when its block has a family. */
export interface RoofBlocks {
  full: string;
  stairs?: string;
  slab?: string;
}

/** The target as the generator needs it, worked out once for a set of states, colours and blocks. */
export interface PlanTarget {
  /** A block's state string with every property the target's block has, the given ones set. */
  state(name: string, properties?: Readonly<Record<string, string>>): string;
  /** True when the target has the block. */
  has(name: string): boolean;
  /** The wall block of a material. */
  wall(material: PlanMaterial): string;
  /** The roof blocks of a material. */
  roof(material: PlanMaterial): RoofBlocks;
  /** The wood nearest a material's colour, or `undefined` when the target has no wood. */
  wood(material: PlanMaterial): Wood | undefined;
}

const MINECRAFT = 'minecraft:';

const keyOf = (name: string): string =>
  name.startsWith(MINECRAFT) ? name.slice(MINECRAFT.length) : name;
const nameOf = (key: string): string => (key.includes(':') ? key : `${MINECRAFT}${key}`);

/** `#rrggbb` as bytes; black for text that is no colour. */
export function colourBytes(hex: string): [number, number, number] {
  const value = /^#[0-9a-fA-F]{6}$/.test(hex) ? Number.parseInt(hex.slice(1), 16) : 0;
  return [(value >> 16) & 255, (value >> 8) & 255, value & 255];
}

/**
 * The families with stairs and slabs among a target's blocks, found by name: `<stem>_stairs` and
 * `<stem>_slab` with the full block `<stem>_planks`, `<stem>`, `<stem>s` or `<stem>_block`.
 *
 * @param states - The target's block states.
 * @returns The families sorted by their full block's name.
 */
export function blockFamilies(states: TargetBlockStates): BlockFamily[] {
  const families: BlockFamily[] = [];
  for (const key of Object.keys(states)) {
    if (!key.endsWith('_stairs')) continue;
    const stem = key.slice(0, -'_stairs'.length);
    if (!Object.hasOwn(states, `${stem}_slab`)) continue;
    // Planks first: `bamboo` is the plant, `bamboo_planks` the block its stairs are made of.
    const full = [`${stem}_planks`, stem, `${stem}s`, `${stem}_block`].find((candidate) =>
      Object.hasOwn(states, candidate),
    );
    if (full === undefined) continue;
    families.push({ full: nameOf(full), stairs: nameOf(key), slab: nameOf(`${stem}_slab`) });
  }
  return families.sort((a, b) => (a.full < b.full ? -1 : a.full > b.full ? 1 : 0));
}

/**
 * The woods among a target's blocks, found by name: `<stem>_planks` with `<stem>_door`.
 *
 * @param states - The target's block states.
 * @returns The woods sorted by their planks' name.
 */
export function woodsOf(states: TargetBlockStates): Wood[] {
  const woods: Wood[] = [];
  for (const key of Object.keys(states)) {
    if (!key.endsWith('_planks')) continue;
    const stem = key.slice(0, -'_planks'.length);
    if (!Object.hasOwn(states, `${stem}_door`)) continue;
    const wood: Wood = { planks: nameOf(key), door: nameOf(`${stem}_door`) };
    if (Object.hasOwn(states, `${stem}_stairs`)) wood.stairs = nameOf(`${stem}_stairs`);
    if (Object.hasOwn(states, `${stem}_slab`)) wood.slab = nameOf(`${stem}_slab`);
    const log = [`${stem}_log`, `${stem}_stem`].find((candidate) =>
      Object.hasOwn(states, candidate),
    );
    if (log !== undefined) wood.log = nameOf(log);
    woods.push(wood);
  }
  return woods.sort((a, b) => (a.planks < b.planks ? -1 : a.planks > b.planks ? 1 : 0));
}

/**
 * Works a target out for the generator.
 *
 * @param states - The target's block states (the vendored `[properties, defaults]` table).
 * @param colours - The block colour table; an empty one when Minecraft's files are not there, and
 *   every colour then gives the first block by name.
 * @param buildingBlocks - The full blocks a building may be made of (`BuildingFacts.buildingBlocks`).
 */
export function planTarget(
  states: TargetBlockStates,
  colours: BlockColourTable,
  buildingBlocks: Pick<BuildingBlockFacts, 'blocks'>,
): PlanTarget {
  const has = (name: string): boolean => Object.hasOwn(states, keyOf(name));
  const stateCache = new Map<string, string>();
  const state = (name: string, properties?: Readonly<Record<string, string>>): string => {
    const entry = states[keyOf(name)];
    if (entry === undefined || !Object.hasOwn(states, keyOf(name))) return name;
    const [allowed, defaults] = entry;
    if (properties === undefined) {
      let plain = stateCache.get(name);
      if (plain === undefined) {
        plain = formatState(name, defaults);
        stateCache.set(name, plain);
      }
      return plain;
    }
    const set: Record<string, string> = { ...defaults };
    for (const [key, value] of Object.entries(properties)) {
      if (allowed[key]?.includes(value) === true) set[key] = value;
    }
    return formatState(name, set);
  };

  const allowedBlocks = buildingBlocks.blocks.filter(has);
  const building = new Set(allowedBlocks);
  const families = blockFamilies(states).filter((family) => building.has(family.full));
  const familyByMember = new Map<string, BlockFamily>();
  for (const family of blockFamilies(states)) {
    for (const member of [family.full, family.stairs, family.slab]) {
      if (!familyByMember.has(member)) familyByMember.set(member, family);
    }
  }
  const woods = woodsOf(states);

  const walls = createBlockMatcher(colours, allowedBlocks, 'side');
  const familyWalls = createBlockMatcher(
    colours,
    families.map((family) => family.full),
    'side',
  );
  const roofs = createBlockMatcher(
    colours,
    families.map((family) => family.full),
    'both',
  );
  const planks = createBlockMatcher(
    colours,
    woods.map((wood) => wood.planks),
    'side',
  );
  const woodByPlanks = new Map(woods.map((wood) => [wood.planks, wood]));

  /** The first block by name of what the target offers, when no colour can choose. */
  const anyBlock = (): string =>
    families[0]?.full ??
    [...allowedBlocks].sort()[0] ??
    Object.keys(states).sort().map(nameOf)[0] ??
    'minecraft:stone';

  const wallOfColour = (hex: string): string => {
    const [r, g, b] = colourBytes(hex);
    const family = familyWalls.nearestIndex(r, g, b);
    if (family >= 0 && familyWalls.distance(r, g, b, family) <= WALL_FAMILY_DISTANCE) {
      return familyWalls.blocks[family] as string;
    }
    return (
      walls.nearest(r, g, b) ?? (familyWalls.blocks[family] as string | undefined) ?? anyBlock()
    );
  };

  const colourOf = (material: PlanMaterial): [number, number, number] | undefined => {
    if (material.colour !== undefined) return colourBytes(material.colour);
    return material.block === undefined ? undefined : blockColour(colours, material.block)?.side;
  };

  return {
    has,
    state,
    wall: (material) =>
      material.block !== undefined ? material.block : wallOfColour(material.colour ?? '#000000'),
    roof: (material) => {
      if (material.block !== undefined) {
        const family = familyByMember.get(material.block);
        return family === undefined ? { full: material.block } : { ...family };
      }
      const [r, g, b] = colourBytes(material.colour ?? '#000000');
      const full = roofs.nearest(r, g, b);
      const family = full === undefined ? families[0] : familyByMember.get(full);
      return family === undefined ? { full: anyBlock() } : { ...family };
    },
    wood: (material) => {
      const colour = colourOf(material);
      const nearest = colour === undefined ? undefined : planks.nearest(...colour);
      return (nearest === undefined ? undefined : woodByPlanks.get(nearest)) ?? woods[0];
    },
  };
}

const TARGETS = new WeakMap<
  BlockColourTable,
  { states: TargetBlockStates; blocks: Pick<BuildingBlockFacts, 'blocks'>; target: PlanTarget }
>();

/** {@link planTarget}, kept for the last states and building blocks a colour table was used with. */
export function cachedPlanTarget(
  states: TargetBlockStates,
  colours: BlockColourTable,
  buildingBlocks: Pick<BuildingBlockFacts, 'blocks'>,
): PlanTarget {
  const known = TARGETS.get(colours);
  if (known !== undefined && known.states === states && known.blocks === buildingBlocks) {
    return known.target;
  }
  const target = planTarget(states, colours, buildingBlocks);
  TARGETS.set(colours, { states, blocks: buildingBlocks, target });
  return target;
}
