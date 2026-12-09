/**
 * Wave T2 wired into Try it (B1165b): the area hands vanilla's recipes to the working screens once
 * for its version (a crafting table then crafts by them), says none without a Minecraft folder,
 * and the held R key sprints.
 */
import { NO_VANILLA_WORDS } from '@msm/sim';
import { describe, expect, it } from 'vitest';
import type { VanillaDataReader } from '../../../src/renderer/src/liveviews/vanilla-data';
import {
  inputFromHeld,
  MOVEMENT_CODES,
  SPRINT_CODE,
  TRYIT_KEYS,
} from '../../../src/renderer/src/tryit/input';
import { TryItArea, toSimFiles } from '../../../src/renderer/src/tryit/session-source';
import { demoOutputs, TARGET } from './tryit-fixture';

const UP = { x: 0.5, y: 1, z: 0.5 };

const OAK_PLANKS = {
  type: 'minecraft:crafting_shapeless',
  category: 'building',
  ingredients: ['minecraft:oak_log'],
  result: { count: 4, id: 'minecraft:oak_planks' },
};

function readerOf(asked: string[]): VanillaDataReader {
  return {
    mcVersion: TARGET.mcVersion,
    folders: async () => ({ status: 'not_set_up' }),
    folder: async (folder) => {
      asked.push(folder);
      return folder === 'recipe'
        ? {
            status: 'ready',
            version: TARGET.mcVersion,
            files: { 'minecraft:oak_planks': OAK_PLANKS },
          }
        : { status: 'not_set_up' };
    },
    file: async () => ({ status: 'not_set_up' }),
    lookup: async () => ({ status: 'not_set_up' }),
    forget: () => {},
  };
}

const settle = async (): Promise<void> => {
  for (let i = 0; i < 4; i += 1) await Promise.resolve();
};

describe("vanilla's recipes in Try it (B1165b)", () => {
  it('reads them once for the version and crafts by them at a crafting table', async () => {
    const asked: string[] = [];
    const area = new TryItArea({
      files: toSimFiles(demoOutputs()),
      target: TARGET,
      vanillaData: readerOf(asked),
    });
    await settle();
    expect(asked).toEqual(['recipe']);
    // New files of the same target read nothing again.
    area.setFiles(toSimFiles(demoOutputs()));
    await settle();
    expect(asked).toEqual(['recipe']);
    const pos = { x: 6, y: 0, z: 6 };
    area.source.world.set(pos, { name: 'minecraft:crafting_table', properties: {} });
    area.act({ type: 'use', pos, face: 'up', hit: UP });
    expect(area.source.screenItems.view()?.kind).toBe('crafting');
    area.source.inventory.give('minecraft:oak_log', 1);
    area.act({ type: 'screen', click: { where: 'hotbar', slot: 0, button: 'left', shift: false } });
    area.act({ type: 'screen', click: { where: 'screen', slot: 4, button: 'left', shift: false } });
    expect(area.source.screenItems.view()?.result).toEqual({
      id: 'minecraft:oak_planks',
      count: 4,
    });
    area.dispose();
  });

  it('says the Minecraft folder is needed without a reader', () => {
    const area = new TryItArea({
      files: toSimFiles(demoOutputs()),
      target: TARGET,
      vanillaData: null,
    });
    const pos = { x: 6, y: 0, z: 6 };
    area.source.world.set(pos, { name: 'minecraft:crafting_table', properties: {} });
    area.act({ type: 'use', pos, face: 'up', hit: UP });
    expect(area.source.screenItems.view()?.note).toBe(NO_VANILLA_WORDS);
    area.dispose();
  });
});

describe('the sprint key (B1161, B1165b)', () => {
  it('sprints while R is held, and lists it', () => {
    expect(MOVEMENT_CODES.has(SPRINT_CODE)).toBe(true);
    const look = { yaw: 0, pitch: 0 };
    expect(inputFromHeld(new Set(['KeyW']), look).sprint).toBeUndefined();
    expect(inputFromHeld(new Set(['KeyW', SPRINT_CODE]), look).sprint).toBe(true);
    expect(TRYIT_KEYS.find((entry) => entry.does === 'Sprint')?.keys).toContain('R');
  });
});
