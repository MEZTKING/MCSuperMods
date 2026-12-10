/**
 * Shared stand-ins for the Change something in Minecraft tests (ADR 0150): the built-in kinds'
 * places on each built-in target, a listing of made-up paths at Minecraft's own places and names
 * in MSM's own words. No Minecraft file, or part of one, is used.
 */

import type { ElementKind, TargetFacts } from '@msm/plugin-api';
import { builtInTargets } from '@msm/targets';
import {
  type MinecraftListing,
  type MinecraftPlaces,
  minecraftPlaces,
} from '../../src/renderer/src/minecraft-files/catalogue';
import { builtInPlugins } from '../../src/renderer/src/plugins/built-in';
import type { VanillaNames } from '../../src/shared/platform';

/** Every built-in kind. */
export const KINDS: readonly ElementKind[] = builtInPlugins.flatMap(
  (plugin) => plugin.contributes.elementKinds ?? [],
);

/** The facts of each built-in target, newest first. */
export const TARGETS: readonly TargetFacts[] = builtInTargets.map((bundle) => bundle.target);

const held = new Map<string, Promise<MinecraftPlaces>>();

/** The built-in kinds' places on `target` (worked out once a test run). */
export function placesFor(target: TargetFacts = TARGETS[TARGETS.length - 1] as TargetFacts) {
  let found = held.get(target.id);
  if (found === undefined) {
    found = minecraftPlaces(KINDS, target);
    held.set(target.id, found);
  }
  return found;
}

/** Names in MSM's own words for a few things. */
export const NAMES: VanillaNames = {
  version: 'test',
  blocks: { 'minecraft:stone': 'Test stone', 'minecraft:stone_bricks': 'Test bricks' },
  items: { 'minecraft:stone_bricks': 'Test bricks item', 'minecraft:test_sword': 'Test sword' },
  entityTypes: { 'minecraft:cow': 'Test cow' },
  biomes: { 'minecraft:plains': 'Test plains' },
  effects: { 'minecraft:speed': 'Test speed' },
  enchantments: { 'minecraft:sharpness': 'Test sharpness' },
  potions: {},
  subtitles: { 'entity.cow.ambient': 'Test cow says hello' },
};

/** A listing of made-up files at Minecraft's own paths. */
export const LISTING: MinecraftListing = {
  version: 'test',
  jar: [
    { path: 'assets/minecraft/textures/block/stone.png', size: 100 },
    { path: 'assets/minecraft/textures/block/lava_still.png', size: 300 },
    { path: 'assets/minecraft/textures/block/lava_still.png.mcmeta', size: 20 },
    { path: 'assets/minecraft/textures/entity/cow/brown_mooshroom.png', size: 90 },
    { path: 'assets/minecraft/textures/environment/sun.png', size: 50 },
    { path: 'assets/minecraft/textures/mob_effect/speed.png', size: 40 },
    { path: 'assets/minecraft/models/block/stone.json', size: 70 },
    { path: 'assets/minecraft/blockstates/stone.json', size: 60 },
    { path: 'assets/minecraft/lang/en_us.json', size: 5000 },
    { path: 'assets/minecraft/lang/deprecated.json', size: 50 },
    { path: 'assets/minecraft/texts/splashes.txt', size: 900 },
    { path: 'assets/minecraft/font/default.json', size: 40 },
    { path: 'assets/minecraft/font/unifont.zip', size: 4000 },
    { path: 'assets/minecraft/shaders/core/blit_screen.fsh', size: 30 },
    { path: 'assets/minecraft/particles/flame.json', size: 30 },
    { path: 'assets/minecraft/gpu_warnlist.json', size: 30 },
    { path: 'data/minecraft/recipe/stone_bricks.json', size: 80 },
    { path: 'data/minecraft/loot_table/entities/cow.json', size: 80 },
    { path: 'data/minecraft/tags/block/mineable/pickaxe.json', size: 80 },
    { path: 'data/minecraft/worldgen/biome/plains.json', size: 80 },
    { path: 'data/minecraft/enchantment/sharpness.json', size: 80 },
    { path: 'data/minecraft/structure/village/house.nbt', size: 800 },
    { path: 'data/minecraft/datapacks/trade_rebalance/pack.mcmeta', size: 10 },
  ],
  store: [
    { key: 'minecraft/sounds.json', size: 600 },
    { key: 'minecraft/sounds/mob/cow/say1.ogg', size: 7000 },
    { key: 'minecraft/lang/de_de.json', size: 5000 },
    { key: 'minecraft/lang/en_us.json', size: 5000 },
    { key: 'minecraft/textures/gui/title/background/panorama_0.png', size: 7000 },
  ],
};
