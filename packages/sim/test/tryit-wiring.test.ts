/**
 * Wave T2 wired into the source (B1165b): vanilla blocks open working screens (a crafting table
 * by vanilla's recipes, a furnace cooking with the measured fuel), a machine's `on_start` and
 * `on_finish` fire as triggers, a bag's working screen follows the bag screen with its held slot
 * locked, the sprint key reaches the player, and a script's `block.place` names the position
 * the block really goes to when the clicked block is replaced (B1161's placing).
 */
import type { PreviewFacts, Target } from '@msm/plugin-api';
import { beforeAll, describe, expect, it } from 'vitest';
import { containerItems, LocalWorldSource, type SimFiles } from '../src/index.js';
import { builtInTargets, lowerFixture } from './lower-fixture.js';
import { scriptedArea, scriptFiles } from './script/helpers.js';

const UP = { x: 0.5, y: 1, z: 0.5 };

let target: Target;
let facts: PreviewFacts;
let machines: SimFiles;

beforeAll(async () => {
  target = (await builtInTargets())[0] as Target;
  facts = await (target.loadPreviewFacts?.() as Promise<PreviewFacts>);
  machines = (await lowerFixture('sample-machines', target)).files;
}, 120_000);

function area(files: SimFiles = new Map()): LocalWorldSource {
  const source = new LocalWorldSource({ files, target, seed: 5, chance: 'always' });
  source.setStateFacts(facts);
  return source;
}

const OAK_PLANKS = {
  type: 'minecraft:crafting_shapeless',
  category: 'building',
  group: 'planks',
  ingredients: ['minecraft:oak_log'],
  result: { count: 4, id: 'minecraft:oak_planks' },
};

describe('wave T2 in the source (B1165b)', () => {
  it("opens a vanilla crafting table's working grid and crafts by vanilla's recipes", () => {
    const s = area();
    const pos = { x: 6, y: 0, z: 6 };
    s.world.set(pos, { name: 'minecraft:crafting_table', properties: {} });
    s.screenItems.setVanillaRecipes({ 'minecraft:oak_planks': OAK_PLANKS });
    s.act({ type: 'use', pos, face: 'up', hit: UP });
    expect(s.screen?.block).toBe('minecraft:crafting_table');
    expect(s.screenItems.view()?.kind).toBe('crafting');
    s.inventory.give('minecraft:oak_log', 2);
    s.act({ type: 'screen', click: { where: 'hotbar', slot: 0, button: 'left', shift: false } });
    s.act({ type: 'screen', click: { where: 'screen', slot: 0, button: 'left', shift: false } });
    expect(s.screenItems.view()?.result).toEqual({ id: 'minecraft:oak_planks', count: 4 });
    s.act({
      type: 'screen',
      click: { where: 'screen', slot: 'result', button: 'left', shift: true },
    });
    expect(s.inventory.slots.find((one) => one?.id === 'minecraft:oak_planks')?.count).toBe(8);
    // The mock-up's line is not said for a screen that works.
    expect(s.lines.some((line) => line.text.includes('mock-up'))).toBe(false);
    s.closeScreen();
    expect(s.screenItems.open).toBeNull();
  });

  it('cooks in a vanilla furnace opened by hand, with the measured fuel', () => {
    const s = area();
    const pos = { x: 8, y: 0, z: 8 };
    s.world.set(pos, { name: 'minecraft:furnace', properties: { facing: 'north', lit: 'false' } });
    s.screenItems.setVanillaRecipes({
      'minecraft:iron_ingot_from_smelting_raw_iron': {
        type: 'minecraft:smelting',
        cookingtime: 200,
        experience: 0.7,
        ingredient: 'minecraft:raw_iron',
        result: { id: 'minecraft:iron_ingot' },
      },
    });
    s.act({ type: 'use', pos, face: 'up', hit: UP });
    expect(s.screenItems.view()?.kind).toBe('cooker');
    s.inventory.give('minecraft:raw_iron', 1);
    s.inventory.give('minecraft:coal', 1);
    s.act({ type: 'screen', click: { where: 'hotbar', slot: 0, button: 'left', shift: false } });
    s.act({ type: 'screen', click: { where: 'screen', slot: 0, button: 'left', shift: false } });
    s.act({ type: 'screen', click: { where: 'hotbar', slot: 1, button: 'left', shift: false } });
    s.act({ type: 'screen', click: { where: 'screen', slot: 1, button: 'left', shift: false } });
    for (let i = 0; i < 205; i += 1) s.tick();
    const output = containerItems(s.world.blockEntity(pos)).find((one) => one.slot === 2);
    expect(output?.stack).toEqual({ id: 'minecraft:iron_ingot', count: 1 });
  });

  it("fires a machine's on_start and on_finish as its triggers", () => {
    const s = area(machines);
    const pos = { x: 4, y: 0, z: 4 };
    s.world.set(pos, {
      name: 'msm_sample_machines:grinder',
      properties: { facing: 'north', lit: 'false' },
    });
    s.world.setBlockEntity(pos, {
      Items: [
        { Slot: 0, id: 'minecraft:gravel', count: 1 },
        { Slot: 1, id: 'minecraft:coal', count: 1 },
      ],
    });
    for (let i = 0; i < 25; i += 1) s.tick();
    const texts = s.trace.map((entry) => entry.text);
    expect(texts).toContain(
      'Sample Grinder started a recipe, so its event "msm_sample_machines:grinder_started" ran.',
    );
    expect(texts).toContain(
      'Sample Grinder made an output, so its event "msm_sample_machines:grinder_finished" ran.',
    );
    expect(s.lines.some((line) => line.text.includes('the machine starts a recipe'))).toBe(false);
  });

  it('passes the sprint key on to the player', () => {
    const s = area();
    const move = {
      type: 'move',
      forward: 1,
      strafe: 0,
      jump: false,
      sneak: false,
      toggleFly: false,
      yaw: 0,
      pitch: 0,
    } as const;
    for (let i = 0; i < 5; i += 1) s.tick();
    s.act(move);
    s.tick();
    expect(s.player.sprinting).toBe(false);
    s.act({ ...move, sprint: true });
    s.tick();
    expect(s.player.sprinting).toBe(true);
  });

  it("tells a script's block.place where the block goes when the clicked one is replaced", () => {
    const files = scriptFiles({
      where: `import { msm } from "msm:runtime";
msm.events.on("block.place", (e) => {
  e.player.sendMessage("Placing at " + e.pos);
});`,
    });
    const { source, texts } = scriptedArea(files, target);
    source.setStateFacts(facts);
    const grass = { x: 5, y: 0, z: 5 };
    source.world.set(grass, { name: 'minecraft:short_grass', properties: {} });
    source.act({ type: 'place', pos: grass, face: 'up', hit: UP, block: 'minecraft:stone' });
    expect(source.world.get(grass)?.name).toBe('minecraft:stone');
    expect(texts()).toContain('The script t:where says to you: "Placing at 5, 0, 5"');
    source.act({ type: 'place', pos: grass, face: 'up', hit: UP, block: 'minecraft:stone' });
    expect(texts()).toContain('The script t:where says to you: "Placing at 5, 1, 5"');
  });
});

describe('a bag in the hand (B1165b)', () => {
  it('opens and closes its working screen with the bag screen, its held slot locked', async () => {
    const lowered = (await lowerFixture('sample-vanilla-blocks', target)).files;
    const s = new LocalWorldSource({ files: lowered, target, seed: 3, chance: 'always' });
    // The seed pouch: a hopper's five slots, opened by a plain use.
    const item = 'msm_sample_vanilla_blocks:seed_pouch';
    s.setHeldSlot(4);
    s.useItem(item);
    expect(s.parity2.bag?.item).toBe(item);
    expect(s.screenItems.view()?.kind).toBe('bag');
    s.inventory.give('minecraft:stone', 3);
    s.inventory.set(4, { id: 'minecraft:dirt', count: 1 });
    // The bag's own slot takes no click while it is open.
    s.act({ type: 'screen', click: { where: 'hotbar', slot: 4, button: 'left', shift: false } });
    expect(s.screenItems.carried).toBeNull();
    s.act({ type: 'screen', click: { where: 'hotbar', slot: 0, button: 'left', shift: false } });
    s.act({ type: 'screen', click: { where: 'screen', slot: 2, button: 'left', shift: false } });
    expect(s.screenItems.view()?.slots[2]).toEqual({ id: 'minecraft:stone', count: 3 });
    s.closeBag();
    expect(s.parity2.bag).toBeNull();
    expect(s.screenItems.view()).toBeNull();
    // Opened again, the bag keeps what was put in it.
    s.useItem(item);
    expect(s.screenItems.view()?.slots[2]).toEqual({ id: 'minecraft:stone', count: 3 });
  });
});
