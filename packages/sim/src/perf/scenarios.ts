/**
 * The worlds a measuring run plays in (ADR 0154 D4, B1290): **An empty world** (the area's floor
 * and the player), **A busy world** ({@link PERF_BUSY_MOBS} mobs of the mod's own and
 * Minecraft's kinds around the player, vetoable default 5) and **My Try it area as it is** (its
 * blocks and mobs, as the app hands them over).
 *
 * The preview holds at most {@link ENTITY_CAP} of the project's own mobs (they walk); the rest of
 * a busy world are Minecraft's kinds, kept as things (`summon` keeps them so: selectors, `nbt=`
 * and `data get entity` see them, they do not walk). Places are worked out here, pure and seeded
 * by nothing: the same mod gives the same world.
 */

import { ENTITY_CAP } from '../entities/constants.js';
import type { GroundMob } from '../grounds/extras.js';
import type { GroundBlocks } from '../grounds/ground.js';
import type { Vec3 } from '../types.js';

/** How many mobs a busy world has (ADR 0154 D4, vetoable default 5). */
export const PERF_BUSY_MOBS = 40;

/**
 * Minecraft's kinds a busy world mixes in, in turn: common mobs of every new world, the kinds a
 * data pack's selectors most often name. Ids the game has had in every version MSM targets.
 */
export const PERF_BUSY_MINECRAFT_KINDS: readonly string[] = Object.freeze([
  'minecraft:zombie',
  'minecraft:skeleton',
  'minecraft:cow',
  'minecraft:sheep',
  'minecraft:pig',
  'minecraft:chicken',
  'minecraft:creeper',
  'minecraft:spider',
]);

/** The farthest a busy world's mob stands from the player, in blocks. */
export const PERF_BUSY_REACH = 8;

/** The scenario kinds, in the page's order. */
export const PERF_SCENARIO_KINDS = Object.freeze(['empty', 'busy', 'area'] as const);

/** One of {@link PERF_SCENARIO_KINDS}. */
export type PerfScenarioKind = (typeof PERF_SCENARIO_KINDS)[number];

/** The world a measuring run plays in. */
export type PerfScenario =
  | { readonly kind: 'empty' }
  | {
      readonly kind: 'busy';
      /** How many mobs; {@link PERF_BUSY_MOBS} by default. */
      readonly mobs?: number;
      /** Minecraft's kinds to mix in; {@link PERF_BUSY_MINECRAFT_KINDS} by default. */
      readonly minecraftKinds?: readonly string[];
    }
  | {
      readonly kind: 'area';
      /** The area's blocks. */
      readonly ground: GroundBlocks;
      /** The mobs and things in it (the project's mobs walk; the rest are kept as things). */
      readonly mobs?: readonly GroundMob[];
      /** Where the player stands; the middle of the area by default. */
      readonly player?: Vec3;
    };

/** One mob of a busy world: its kind, where it stands, and whether it is the project's. */
export interface PerfPlacedMob {
  readonly type: string;
  readonly position: Vec3;
  readonly project: boolean;
}

/** The golden angle, so mobs spread round the player without lining up. */
const TURN = Math.PI * (3 - Math.sqrt(5));

/**
 * A busy world's mobs around `centre` inside an area of `size`: half the project's kinds in turn
 * (at most {@link ENTITY_CAP}), the rest Minecraft's; all of Minecraft's when the project has no
 * mobs. Each stands 2 to {@link PERF_BUSY_REACH} blocks from the player on the floor (y of the
 * centre), inside the area.
 */
export function busyWorldMobs(
  projectKinds: readonly string[],
  centre: Vec3,
  size: { readonly x: number; readonly z: number },
  options: { readonly mobs?: number; readonly minecraftKinds?: readonly string[] } = {},
): PerfPlacedMob[] {
  const count = Math.max(0, Math.floor(options.mobs ?? PERF_BUSY_MOBS));
  const minecraft = options.minecraftKinds ?? PERF_BUSY_MINECRAFT_KINDS;
  const own = [...projectKinds].sort();
  const ownCount = own.length === 0 ? 0 : Math.min(ENTITY_CAP, Math.ceil(count / 2));
  const out: PerfPlacedMob[] = [];
  for (let i = 0; i < count; i += 1) {
    const project = i < ownCount;
    const type = project
      ? (own[i % own.length] as string)
      : (minecraft[(i - ownCount) % Math.max(1, minecraft.length)] ?? 'minecraft:pig');
    const radius = 2 + (i % (PERF_BUSY_REACH - 1));
    const angle = i * TURN;
    const x = Math.min(size.x - 1.5, Math.max(1.5, centre.x + Math.cos(angle) * radius));
    const z = Math.min(size.z - 1.5, Math.max(1.5, centre.z + Math.sin(angle) * radius));
    out.push({
      type,
      position: { x: Math.floor(x) + 0.5, y: centre.y, z: Math.floor(z) + 0.5 },
      project,
    });
  }
  return out;
}
