/**
 * Try it over the project's changes to Minecraft itself (ADR 0150 D7, B1228): a crafting table
 * crafts by the project's change of one of Minecraft's recipes (spike S11), a recipe the pack
 * settings take out of the game is gone from it, at once when the filter changes (S6), and a
 * vanilla thing takes its name from the project's change of Minecraft's words. MSM's own stand-in
 * recipes and words only.
 */
import type { Json, OutputFile } from '@msm/plugin-api';
import { describe, expect, it } from 'vitest';
import type { VanillaDataReader } from '../../../src/renderer/src/liveviews/vanilla-data';
import { propThing } from '../../../src/renderer/src/tryit/hotbar';
import {
  changedMinecraftName,
  packFilterRules,
  withChangedName,
  withoutTakenOut,
} from '../../../src/renderer/src/tryit/minecraft-changes';
import { TryItArea, toSimFiles } from '../../../src/renderer/src/tryit/session-source';
import { demoOutputs, TARGET } from './tryit-fixture';

const UP = { x: 0.5, y: 1, z: 0.5 };
const RECIPES = TARGET.folders.data.recipe;
const LANG = TARGET.folders.resource.lang;

const OAK_PLANKS = {
  type: 'minecraft:crafting_shapeless',
  ingredients: ['minecraft:oak_log'],
  result: { count: 4, id: 'minecraft:oak_planks' },
};

const file = (path: string, contents: Json, layer: 'datapack' | 'resourcepack' = 'datapack') =>
  ({ path, contents, layer }) as OutputFile;

/** The pack settings' `pack.mcmeta` taking `paths` out, in the take-out step's form. */
const filtered = (...paths: string[]) =>
  file('pack.mcmeta', {
    pack: { description: 'Demo' },
    filter: {
      block: paths.map((path) => ({
        namespace: 'minecraft',
        path: `${path.replaceAll('.', '\\.')}(\\.json)?`,
      })),
    },
  });

function reader(): VanillaDataReader {
  return {
    mcVersion: TARGET.mcVersion,
    folders: async () => ({ status: 'not_set_up' }),
    folder: async (folder) =>
      folder === RECIPES
        ? {
            status: 'ready',
            version: TARGET.mcVersion,
            files: { 'minecraft:oak_planks': OAK_PLANKS },
          }
        : { status: 'not_set_up' },
    file: async () => ({ status: 'not_set_up' }),
    lookup: async () => ({ status: 'not_set_up' }),
    forget: () => {},
  };
}

const settle = async (): Promise<void> => {
  for (let i = 0; i < 4; i += 1) await Promise.resolve();
};

/** Crafts one oak log at a crafting table and answers the result slot. */
function craft(area: TryItArea) {
  const pos = { x: 6, y: 0, z: 6 };
  area.source.world.set(pos, { name: 'minecraft:crafting_table', properties: {} });
  area.act({ type: 'use', pos, face: 'up', hit: UP });
  area.source.inventory.give('minecraft:oak_log', 1);
  area.act({ type: 'screen', click: { where: 'hotbar', slot: 0, button: 'left', shift: false } });
  area.act({ type: 'screen', click: { where: 'screen', slot: 4, button: 'left', shift: false } });
  const result = area.source.screenItems.view()?.result ?? null;
  area.source.closeScreen();
  return result;
}

describe('Try it over changes to Minecraft (ADR 0150 D7)', () => {
  it('crafts by the project’s change of one of Minecraft’s recipes (S11)', async () => {
    const changed = { ...OAK_PLANKS, result: { count: 8, id: 'minecraft:oak_planks' } };
    const area = new TryItArea({
      files: toSimFiles([
        ...demoOutputs(),
        file(`data/minecraft/${RECIPES}/oak_planks.json`, changed),
      ]),
      target: TARGET,
      vanillaData: reader(),
    });
    await settle();
    expect(craft(area)).toEqual({ id: 'minecraft:oak_planks', count: 8 });
    area.dispose();
  });

  it('leaves out a recipe the pack takes out of the game, at once when the filter changes (S6)', async () => {
    const area = new TryItArea({
      files: toSimFiles(demoOutputs()),
      target: TARGET,
      vanillaData: reader(),
    });
    await settle();
    expect(craft(area)).toEqual({ id: 'minecraft:oak_planks', count: 4 });
    area.setFiles(toSimFiles([...demoOutputs(), filtered(`${RECIPES}/oak_planks`)]));
    expect(craft(area)).toBeNull();
    area.setFiles(toSimFiles(demoOutputs()));
    expect(craft(area)).toEqual({ id: 'minecraft:oak_planks', count: 4 });
    area.dispose();
  });

  it('reads the filter as the game does: patterns over namespace and path', () => {
    const files = toSimFiles([filtered(`${RECIPES}/oak_planks`)]);
    expect(packFilterRules(files)).toHaveLength(1);
    const recipes = { 'minecraft:oak_planks': OAK_PLANKS, 'minecraft:stick': OAK_PLANKS };
    expect(Object.keys(withoutTakenOut(recipes, files, RECIPES))).toEqual(['minecraft:stick']);
    // No filter: the same object.
    expect(withoutTakenOut(recipes, toSimFiles([]), RECIPES)).toBe(recipes);
    // A pattern that cannot be read takes nothing out.
    const odd = toSimFiles([
      file('pack.mcmeta', { filter: { block: [{ namespace: 'minecraft', path: '(' }] } }),
    ]);
    expect(withoutTakenOut(recipes, odd, RECIPES)).toBe(recipes);
  });

  it('names a vanilla thing by the project’s change of Minecraft’s words', () => {
    const files = toSimFiles([
      file(
        `assets/minecraft/${LANG}/en_us.json`,
        { 'block.minecraft.stone': 'Rock', 'item.minecraft.diamond': 'Shiny' },
        'resourcepack',
      ),
    ]);
    expect(changedMinecraftName(files, LANG, 'minecraft:stone')).toBe('Rock');
    expect(changedMinecraftName(files, LANG, 'minecraft:diamond')).toBe('Shiny');
    expect(changedMinecraftName(files, LANG, 'minecraft:dirt')).toBeUndefined();
    expect(changedMinecraftName(files, LANG, 'demo:stone')).toBeUndefined();
    expect(withChangedName(propThing('minecraft:stone'), files, LANG).name).toBe('Rock');
    const dirt = propThing('minecraft:dirt');
    expect(withChangedName(dirt, files, LANG)).toBe(dirt);
  });
});
