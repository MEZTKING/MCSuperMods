/**
 * The facts for converting a world (ADR 0146 D4 as amended by A2 and A9, plugin API
 * `ConversionFacts`), loaded on first use through `Target.loadConversionFacts` so they stay
 * out of every start-up bundle.
 *
 * `shared.ts` holds what both built-in targets share and is the same file in each; this
 * module adds this target's own. The pinned Chunker has no format for this target: its worlds
 * are read as the format before it, after the host has pruned the unfinished chunks in its
 * copy and mapped the blocks that format lacks, and a result is written as that format and
 * then opened once by this target's game (B1138 WQ2).
 *
 * Minecraft 26.4, the release: the handover facts (`save`) read again by B1215 on 2026-12-10,
 * the block tables (`tables/`) written again by `tools/measure-bedrock-blocks` from the 26.3
 * measurement (the same bytes), and `fixtures/world-converter-parity`'s 26.4 routes run on the
 * release's server.
 */
import type { ConversionBlockStandIn, ConversionFacts } from '@msm/plugin-api';
import {
  BIOMES_WITHOUT_ID,
  bedrockFacts,
  CHUNKER,
  CHUNKER_DATA_VERSION,
  FORMATS,
  LEFT_OUT,
  RUN,
  UNKNOWN_BLOCK,
  UNKNOWN_ITEM,
} from './shared';

// The 25 blocks this target has and the format's release lacks, each with a block of that
// release, chosen by hand: the same shape first (so the states pass through by name), then the
// nearest look. `snow_bricks` to `quartz_bricks` is the pair the spike ran. No release before
// this target has an ice or snow slab, stairs or wall, so those take a pale stone set that has
// the shape. An icicle's `attached` has no counterpart and is dropped. A line is the block,
// its stand-in and the properties that pass through by name (or a shape's), in a text because
// the facts have a size budget (ADR 0146 A10).
const SHAPES: Readonly<Record<string, string>> = {
  SLAB: 'type,waterlogged',
  STAIRS: 'facing,half,shape,waterlogged',
  WALL: 'east,north,south,up,waterlogged,west',
};
const STAND_INS = `brittle_ice frosted_ice age
calcite_pillar quartz_pillar axis
calcite_slab diorite_slab SLAB
calcite_stairs diorite_stairs STAIRS
calcite_wall diorite_wall WALL
chiseled_packed_ice packed_ice
chiseled_soulshale soul_soil
ice_crystal amethyst_cluster facing,waterlogged
icicle pointed_dripstone thickness,vertical_direction,waterlogged
packed_ice_brick_slab prismarine_slab SLAB
packed_ice_brick_stairs prismarine_stairs STAIRS
packed_ice_brick_wall prismarine_wall WALL
packed_ice_bricks packed_ice
polished_calcite polished_diorite
polished_calcite_brick_slab quartz_slab SLAB
polished_calcite_brick_stairs quartz_stairs STAIRS
polished_calcite_brick_wall diorite_wall WALL
polished_calcite_bricks quartz_bricks
polished_calcite_slab polished_diorite_slab SLAB
polished_calcite_stairs polished_diorite_stairs STAIRS
polished_calcite_wall diorite_wall WALL
snow_brick_slab quartz_slab SLAB
snow_brick_stairs quartz_stairs STAIRS
snow_brick_wall diorite_wall WALL
snow_bricks quartz_bricks`;

const blocks: Record<string, ConversionBlockStandIn> = {};
for (const line of STAND_INS.split('\n')) {
  const [from, to, states = ''] = line.split(' ') as [string, string, string?];
  blocks[`minecraft:${from}`] = {
    to: `minecraft:${to}`,
    states: (SHAPES[states] ?? states).split(',').filter((key) => key !== ''),
  };
}

const FACTS: ConversionFacts = {
  chunker: CHUNKER,
  formats: {
    ...FORMATS,
    javaIsOwn: false,
    copyFixes: ['prune_unfinished_chunks', 'stand_in_blocks'],
    upgradeAfterWrite: true,
  },
  run: RUN,
  // This target writes a chunk's status under a key Chunker does not read and a section's
  // biomes one entry a block, which Chunker reads as cells (biome borders come out
  // approximate). Its game rewrites every older chunk and makes the biomes again from the
  // seed when it next loads the chunk, with or without a forced upgrade (B1138 WQ2). Read
  // again on the 26.4 release by B1215 (2026-12-10): the release's server saves the status
  // under `status` (tools/measure-building-facts) and its saves and client say data version
  // 5136 (5127 on snapshot-7); the pinned Chunker 1.21.0 is still the newest release and has
  // no 26.4 format (its main branch has one at data version 5128, not released).
  save: {
    statusKey: 'status',
    biomeStorage: 'blocks',
    remakesOlderBiomes: true,
    chunkerDataVersion: CHUNKER_DATA_VERSION,
    dataVersion: 5136,
  },
  standIns: { blocks, unknownBlock: UNKNOWN_BLOCK, unknownItem: UNKNOWN_ITEM },
  // `ice_caves` is this target's own biome: the format's release does not know it, so it has
  // no Bedrock biome either. Not run by the spikes (verify at implementation).
  bedrock: bedrockFacts([...BIOMES_WITHOUT_ID, 'minecraft:ice_caves'].sort(), () =>
    import('./tables/index').then((module) => module.loadBlockTables()),
  ),
  leftOut: LEFT_OUT,
};

// The facts; every call resolves to the same object.
export async function loadConversionFacts(): Promise<ConversionFacts> {
  return FACTS;
}
