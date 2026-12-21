/**
 * The add-on facts of this target's paired Bedrock version (ADR 0155 D2 and D5, plugin API
 * `BedrockAddonFacts`), loaded on first use through `Target.loadBedrockAddonFacts` so they stay
 * out of every start-up bundle.
 *
 * `shared.ts`, `commands.ts`, `components.ts` and `cooked-by-minecraft.json` hold what both
 * built-in targets share and are the same files in each; this module adds this target's own: the
 * 23 blocks and 24 items of this target that Bedrock has by the same name only from 1.26.70
 * (`@minecraft/vanilla-data`, B1300's `counts.json`), left out by name while the add-on is for the
 * paired version (ADR 0155 A2, EL17). Convert a world stands in for them (ADR 0146 A4); the add-on
 * never does. Moving the pair to 1.26.70 empties the lists.
 */
import type { BedrockAddonFacts } from '@msm/plugin-api';
import { COMMANDS } from './commands';
import { COMPONENTS } from './components';
import COOKED from './cooked-by-minecraft.json' with { type: 'json' };
import { SHARED } from './shared';

/** The blocks of the calcite, ice and snow sets; their items, and the new music disc. */
const BLOCKS = [
  'brittle_ice',
  'calcite_pillar',
  'calcite_slab',
  'calcite_stairs',
  'calcite_wall',
  'chiseled_packed_ice',
  'chiseled_soulshale',
  'packed_ice_brick_slab',
  'packed_ice_brick_stairs',
  'packed_ice_brick_wall',
  'packed_ice_bricks',
  'polished_calcite',
  'polished_calcite_brick_slab',
  'polished_calcite_brick_stairs',
  'polished_calcite_brick_wall',
  'polished_calcite_bricks',
  'polished_calcite_slab',
  'polished_calcite_stairs',
  'polished_calcite_wall',
  'snow_brick_slab',
  'snow_brick_stairs',
  'snow_brick_wall',
  'snow_bricks',
].map((name) => `minecraft:${name}`);

const ITEMS = [...BLOCKS, 'minecraft:music_disc_flurry'].sort();

const FACTS: BedrockAddonFacts = {
  ...SHARED,
  commands: COMMANDS,
  components: COMPONENTS,
  // Minecraft's own furnace recipes on Bedrock, measured by `tools/measure-bedrock-recipes` on a
  // Bedrock Dedicated Server (the file says which; ADR 0160 F22, FX15).
  recipes: { ...SHARED.recipes, cookedByMinecraft: COOKED.stations },
  notInPairedVersion: { version: '1.26.70', blocks: BLOCKS, items: ITEMS },
};

// The facts; every call resolves to the same object.
export async function loadBedrockAddonFacts(): Promise<BedrockAddonFacts> {
  return FACTS;
}
