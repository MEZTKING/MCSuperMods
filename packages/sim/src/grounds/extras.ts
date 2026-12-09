/**
 * What a ground brings besides its blocks (ADR 0147 D10): the block entities of a save's area
 * (chests' items, signs' text, banners, command blocks' commands), its item frames and the
 * project's own mobs in it. `LocalWorldSource.loadGround(kind, ground, extras)` (B1160's seam)
 * hands the frames to the redstone engine as a ground's own frames are handed, and the rest to
 * {@link applyGroundExtras} (B1170), which keeps each block entity's data at its block (so a
 * chest's items open in its screen and a command block runs its command) and spawns the mobs the
 * project has. Minecraft's own mobs, armour stands and paintings are counted in one line each
 * (limit TL10).
 */
import type { JsonObject } from '@msm/plugin-api';
import type { RedstoneItemFrame } from '../redstone/types.js';
import type { BlockPos, SimLog, Vec3 } from '../types.js';

/** One mob of a save's area. */
export interface GroundMob {
  /** The entity type id. */
  readonly type: string;
  /** Where its feet are, in the area's blocks. */
  readonly position: Vec3;
  readonly yaw?: number;
  /** Its saved data, as read. */
  readonly data?: JsonObject;
}

/** What a ground brings besides its blocks. */
export interface GroundExtras {
  /** Block entities by position in the area, with their saved data. */
  readonly blockEntities: readonly { readonly pos: BlockPos; readonly data: JsonObject }[];
  /** Item frames, for the redstone engine's things. */
  readonly frames: readonly RedstoneItemFrame[];
  /** Mobs in the area. */
  readonly mobs: readonly GroundMob[];
  /**
   * Things of the area the preview reads but does not place (armour stands, paintings), by
   * entity id with how many; said in one line.
   */
  readonly counted?: Readonly<Record<string, number>>;
}

/** No extras. */
export const NO_GROUND_EXTRAS: GroundExtras = Object.freeze({
  blockEntities: Object.freeze([]),
  frames: Object.freeze([]),
  mobs: Object.freeze([]),
});

/** What {@link applyGroundExtras} works on. */
export interface GroundExtrasHost {
  readonly log: SimLog;
  /** Keeps a block entity's data at a position; false when the cell holds no block. */
  setBlockEntity(pos: BlockPos, data: JsonObject): boolean;
  /** Spawns a project mob at a position; false when the project has no such mob or no room. */
  spawnMob(mob: GroundMob): boolean;
}

/** What came in. */
export interface GroundExtrasResult {
  /** Block entities kept at their blocks. */
  readonly blockEntities: number;
  /** Project mobs spawned. */
  readonly mobs: number;
  /** Mobs counted and left out: Minecraft's own, another mod's, and project mobs with no room. */
  readonly mobsLeft: number;
}

/** Block entity ids whose look the preview does not draw from their data, and the words for them. */
const UNDRAWN: readonly { readonly test: RegExp; readonly words: string }[] = [
  { test: /(^|:)(hanging_)?sign$/, words: "signs' text" },
  { test: /(^|:)banner$/, words: "banners' patterns" },
];

/** The id of a block entity's data (`minecraft:chest`), or `''`. */
function idOf(data: JsonObject): string {
  return typeof data.id === 'string' ? data.id : '';
}

/** A Minecraft id in words: `minecraft:glow_squid` to "glow squid". */
function words(id: string): string {
  return id.replace(/^minecraft:/, '').replace(/[_/:]+/g, ' ');
}

/** "3 zombies and 1 cow" from counts by id (plurals with an s; MSM's mob words are plain). */
function countWords(counts: ReadonlyMap<string, number>): string {
  const parts = [...counts]
    .sort((a, b) => b[1] - a[1] || (a[0] < b[0] ? -1 : a[0] > b[0] ? 1 : 0))
    .map(([id, count]) => `${count} ${words(id)}${count === 1 ? '' : 's'}`);
  if (parts.length <= 1) return parts.join('');
  return `${parts.slice(0, -1).join(', ')} and ${parts.at(-1)}`;
}

/**
 * Brings a ground's block entities and mobs in (B1170, ADR 0147 D10). Each block entity's data
 * is kept at its block: containers' items open in their screens (D3), a command block runs its
 * command as command blocks run in Try it, signs and banners keep their data (their text and
 * patterns are not drawn, said once). A mob of the project is spawned where it stood; Minecraft's
 * own mobs are not placed and are counted in one line (TL10), as are armour stands and paintings.
 */
export function applyGroundExtras(
  host: GroundExtrasHost,
  extras: GroundExtras,
): GroundExtrasResult {
  let blockEntities = 0;
  let homeless = 0;
  const undrawn = new Set<string>();
  for (const one of extras.blockEntities) {
    if (host.setBlockEntity(one.pos, one.data)) {
      blockEntities += 1;
      const id = idOf(one.data);
      for (const kind of UNDRAWN) if (kind.test.test(id)) undrawn.add(kind.words);
    } else {
      homeless += 1;
    }
  }
  if (undrawn.size > 0) {
    host.log.onlyInMinecraft(
      `your world's ${[...undrawn].join(' and ')} (kept with the blocks, not drawn in the preview)`,
    );
  }
  if (homeless > 0) {
    host.log.info(
      `${homeless} block entit${homeless === 1 ? 'y' : 'ies'} of your world had no block to go with (another mod's block was left out).`,
    );
  }

  let mobs = 0;
  // Minecraft's own mobs are not tried; another mod's, or a project mob with no room, is refused.
  const others = new Map<string, number>();
  for (const mob of extras.mobs) {
    if (!mob.type.startsWith('minecraft:') && host.spawnMob(mob)) mobs += 1;
    else others.set(mob.type, (others.get(mob.type) ?? 0) + 1);
  }
  if (others.size > 0) {
    host.log.onlyInMinecraft(
      `your world's other mobs here (${countWords(others)}): only your project's mobs come into the preview`,
    );
  }
  const counted = new Map(Object.entries(extras.counted ?? {}).filter(([, count]) => count > 0));
  if (counted.size > 0) {
    host.log.onlyInMinecraft(`your world's ${countWords(counted)} (counted, not placed)`);
  }
  if (blockEntities > 0 || mobs > 0) {
    const parts = [
      ...(blockEntities > 0
        ? [
            `${blockEntities} block entit${blockEntities === 1 ? 'y' : 'ies'} (chests, signs and the like)`,
          ]
        : []),
      ...(mobs > 0 ? [`${mobs} of your project's mob${mobs === 1 ? '' : 's'}`] : []),
    ];
    host.log.info(`Brought in from your world: ${parts.join(' and ')}.`);
  }
  let mobsLeft = 0;
  for (const count of others.values()) mobsLeft += count;
  return { blockEntities, mobs, mobsLeft };
}
