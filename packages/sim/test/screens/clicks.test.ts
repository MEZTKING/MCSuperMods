/**
 * Clicks in the working screens (B1165, ADR 0147 A7), as the B1156 spike drove the game's own
 * menus (`menus.json`), mapped onto the slots Try it has (the hotbar's nine, no main inventory):
 * a chest's shift-click into the hotbar from its last slot and only what fits, the hotbar's into
 * the chest's first empty slot, right-click halves and single items, a furnace's shift-click
 * sending ore to the input and coal to the fuel, the crafting result one craft a click and all on
 * shift-click; a comparator following an item put in by hand; the mock-up without the area.
 */
import type { RedstoneFacts, Target } from '@msm/plugin-api';
import { beforeAll, describe, expect, it } from 'vitest';
import type { BlockPos, ScreenClick } from '../../src/index.js';
import { containerItems, RedstoneEngineImpl, ScreenInventories } from '../../src/index.js';
import { previewFactsOf, targetsWith } from '../targets-with.js';
import { screenArea, shown } from './helpers.js';

let targets: readonly Target[] = [];
beforeAll(async () => {
  targets = await targetsWith(previewFactsOf);
});

const left = (slot: number | 'result', where: 'screen' | 'hotbar' = 'screen'): ScreenClick => ({
  where,
  slot,
  button: 'left',
  shift: false,
});
const right = (slot: number, where: 'screen' | 'hotbar' = 'screen'): ScreenClick => ({
  where,
  slot,
  button: 'right',
  shift: false,
});
const shift = (slot: number | 'result', where: 'screen' | 'hotbar' = 'screen'): ScreenClick => ({
  where,
  slot,
  button: 'left',
  shift: true,
});

const POS: BlockPos = { x: 4, y: 1, z: 4 };

/** The block's items by slot as `slotN: 64 stone`. */
function itemsOf(area: Awaited<ReturnType<typeof screenArea>>, pos = POS): Record<string, string> {
  const out: Record<string, string> = {};
  for (const { slot, stack } of containerItems(area.world.blockEntity(pos))) {
    out[`slot${slot}`] = shown(stack);
  }
  return out;
}

function hotbarOf(area: Awaited<ReturnType<typeof screenArea>>): Record<string, string> {
  const out: Record<string, string> = {};
  area.inventory.slots.forEach((stack, i) => {
    if (stack !== null) out[`inv${i}`] = shown(stack);
  });
  return out;
}

describe('clicks in a chest (B1156 menus.json)', () => {
  it('moves, halves and places items as the game does', async () => {
    for (const target of targets) {
      const area = await screenArea(target);
      area.world.set(POS, { name: 'minecraft:chest', properties: { facing: 'north' } });
      area.world.setBlockEntity(POS, {
        Items: [
          { Slot: 0, id: 'minecraft:stone', count: 64 },
          { Slot: 1, id: 'minecraft:dirt', count: 7 },
        ],
      });
      area.screens.opened({ pos: POS, block: 'minecraft:chest' });
      // 1: shift-click 64 stone into an empty hotbar: its last slot.
      expect(area.screens.act(shift(0))).toBe(true);
      expect(hotbarOf(area)).toEqual({ inv8: '64 stone' });
      expect(itemsOf(area)).toEqual({ slot1: '7 dirt' });
      // 2: right-click 7 dirt takes 4 and leaves 3.
      area.screens.act(right(1));
      expect(shown(area.screens.carried)).toBe('4 dirt');
      expect(itemsOf(area).slot1).toBe('3 dirt');
      // 3: right-click an empty slot puts one down.
      area.screens.act(right(5));
      expect(shown(area.screens.carried)).toBe('3 dirt');
      expect(itemsOf(area).slot5).toBe('1 dirt');
      // 4: left-click onto the same item adds the rest.
      area.screens.act(left(5));
      expect(area.screens.carried).toBeNull();
      expect(itemsOf(area).slot5).toBe('4 dirt');
      // 5 and 6: take it all, drop it on the 3 dirt.
      area.screens.act(left(5));
      area.screens.act(left(1));
      expect(itemsOf(area)).toEqual({ slot1: '7 dirt' });
      expect(area.changed.length).toBeGreaterThan(0);
    }
  });

  it('moves only what fits, and the hotbar into the first empty slot', async () => {
    const area = await screenArea(targets[0] as Target);
    area.world.set(POS, { name: 'minecraft:chest', properties: { facing: 'north' } });
    area.world.setBlockEntity(POS, {
      Items: [
        { Slot: 1, id: 'minecraft:dirt', count: 7 },
        { Slot: 2, id: 'minecraft:stone', count: 64 },
      ],
    });
    area.inventory.set(0, { id: 'minecraft:stone', count: 60 });
    for (let i = 1; i < 9; i += 1) area.inventory.set(i, { id: 'minecraft:dirt', count: 64 });
    area.screens.opened({ pos: POS, block: 'minecraft:chest' });
    // 7: room for 4 only.
    area.screens.act(shift(2));
    expect(itemsOf(area).slot2).toBe('60 stone');
    expect(hotbarOf(area).inv0).toBe('64 stone');
    // 8: the hotbar's cobblestone into the chest's first empty slot.
    area.inventory.set(0, { id: 'minecraft:cobblestone', count: 64 });
    area.screens.act(shift(0, 'hotbar'));
    expect(itemsOf(area)).toEqual({ slot0: '64 cobblestone', slot1: '7 dirt', slot2: '60 stone' });
    expect(hotbarOf(area).inv0).toBeUndefined();
  });
});

describe('clicks in a furnace and a crafting table', () => {
  it('sends ore to the input and coal to the fuel, and leaves what has no free slot', async () => {
    const area = await screenArea(targets[0] as Target);
    if (area.jar === undefined) return;
    area.world.set(POS, {
      name: 'minecraft:furnace',
      properties: { facing: 'north', lit: 'false' },
    });
    area.screens.opened({ pos: POS, block: 'minecraft:furnace' });
    area.inventory.set(0, { id: 'minecraft:cobblestone', count: 2 });
    area.inventory.set(1, { id: 'minecraft:raw_iron', count: 5 });
    area.inventory.set(2, { id: 'minecraft:coal', count: 3 });
    area.inventory.set(3, { id: 'minecraft:oak_planks', count: 4 });
    area.inventory.set(4, { id: 'minecraft:dirt', count: 2 });
    for (const slot of [1, 2, 3, 4, 0]) area.screens.act(shift(slot, 'hotbar'));
    expect(itemsOf(area)).toEqual({ slot0: '5 raw_iron', slot1: '3 coal' });
    expect(hotbarOf(area)).toEqual({ inv0: '2 cobblestone', inv3: '4 oak_planks', inv4: '2 dirt' });
    // The output takes nothing by hand.
    area.screens.act(left(0, 'hotbar'));
    area.screens.act(left(2));
    expect(itemsOf(area).slot2).toBeUndefined();
    expect(area.screens.view()?.kind).toBe('cooker');
  });

  it('crafts one a click, all on shift-click, fires item.crafted, and gives the grid back on close', async () => {
    const area = await screenArea(targets[0] as Target);
    if (area.jar === undefined) return;
    area.world.set(POS, { name: 'minecraft:crafting_table', properties: {} });
    area.screens.opened({ pos: POS, block: 'minecraft:crafting_table' });
    area.screens.supply('minecraft:oak_planks');
    for (const slot of [0, 1, 3, 4]) {
      if (area.screens.carried === null) area.screens.supply('minecraft:oak_planks');
      area.screens.act(left(slot));
    }
    expect(area.screens.view()?.result).toEqual({ id: 'minecraft:crafting_table', count: 1 });
    area.screens.act(left('result'));
    expect(shown(area.screens.carried)).toBe('1 crafting_table');
    area.screens.act(left('result'));
    expect(shown(area.screens.carried)).toBe('2 crafting_table');
    expect(shown(area.screens.view()?.slots[0])).toBe('62 oak_planks');
    area.screens.act(shift('result'));
    expect(hotbarOf(area)).toEqual({ inv8: '62 crafting_table' });
    expect(area.screens.view()?.slots.every((stack) => stack === null)).toBe(true);
    expect(area.events.map((event) => event.name)).toEqual([
      'item.crafted',
      'item.crafted',
      'item.crafted',
    ]);
    expect(area.lines).toContain('You crafted 62 minecraft:crafting_table.');
    // Closing gives back what the cursor holds, onto the same item first.
    area.screens.closed();
    expect(hotbarOf(area)).toEqual({ inv8: '64 crafting_table' });
  });

  it('says a special recipe by name and waits for vanilla recipes in one line', async () => {
    const target = targets[0] as Target;
    const area = await screenArea(target, new Map(), { vanilla: false });
    area.world.set(POS, { name: 'minecraft:crafting_table', properties: {} });
    area.screens.opened({ pos: POS, block: 'minecraft:crafting_table' });
    expect(area.screens.view()?.note).toContain("Reading Minecraft's recipes");
    area.screens.setVanillaRecipes('none');
    expect(area.screens.view()?.note).toContain('Set up the Minecraft folder');
    area.screens.setVanillaRecipes({
      'minecraft:firework_rocket': {
        type: 'minecraft:crafting_special_firework_rocket',
        fuel: 'minecraft:gunpowder',
        shell: 'minecraft:paper',
        star: 'minecraft:firework_star',
        result: { id: 'minecraft:firework_rocket', count: 3 },
      },
    });
    area.screens.supply('minecraft:paper');
    area.screens.act(right(0));
    area.screens.closed();
    area.screens.opened({ pos: POS, block: 'minecraft:crafting_table' });
    area.screens.supply('minecraft:paper');
    area.screens.act(right(0));
    area.screens.supply('minecraft:gunpowder');
    area.screens.act(right(1));
    expect(area.screens.view()?.result).toBeNull();
    expect(area.screens.view()?.note).toContain("Minecraft's own code");
    expect(area.said.filter((line) => line.includes('minecraft:firework_rocket'))).toHaveLength(1);
  });
});

describe('a comparator and the mock-up', () => {
  it('follows an item put into a chest by hand', async () => {
    for (const target of targets) {
      const facts = target.redstone as RedstoneFacts;
      const area = await screenArea(target);
      const engine = new RedstoneEngineImpl({
        facts,
        world: area.world,
        log: { info() {}, onlyInMinecraft() {} },
      });
      const put = (pos: BlockPos, name: string, properties: Record<string, string> = {}) => {
        const before = area.world.get(pos);
        const state = { name, properties };
        area.world.set(pos, state);
        engine.onBlockChanged(pos, before ?? undefined, state);
      };
      for (let x = 0; x < 12; x += 1) {
        for (let z = 0; z < 12; z += 1) put({ x, y: 0, z }, 'minecraft:stone');
      }
      const comparator = { x: 5, y: 1, z: 4 };
      put(POS, 'minecraft:chest', { facing: 'north', type: 'single', waterlogged: 'false' });
      put(comparator, 'minecraft:comparator', {
        facing: 'west',
        mode: 'compare',
        powered: 'false',
      });
      const run = (n: number) => {
        for (let i = 0; i < n; i += 1) for (const phase of facts.phases) engine.tick(phase);
      };
      run(4);
      expect(engine.strengthOf(comparator), target.mcVersion).toBe(0);
      const screens = new ScreenInventories({
        ...area.host,
        dataChanged: (pos) => engine.dataChanged(pos),
      });
      screens.opened({ pos: POS, block: 'minecraft:chest' });
      screens.supply('minecraft:stone');
      screens.act(left(0));
      run(4);
      expect(engine.strengthOf(comparator), target.mcVersion).toBeGreaterThan(0);
    }
  });

  it('stays a mock-up without the area: a click is said and nothing moves', () => {
    const said: string[] = [];
    const screens = new ScreenInventories({
      log: { info() {}, onlyInMinecraft: (what) => said.push(what) },
      now: () => 0,
    });
    expect(screens.works).toBe(false);
    screens.opened({ pos: POS, block: 'demo:crate' });
    expect(screens.act(left(0))).toBe(false);
    expect(screens.view()).toBeNull();
    expect(screens.supply('minecraft:stone')).toBe(false);
    expect(said).toHaveLength(1);
  });

  it('moves items in a bag and keeps them for that bag', async () => {
    const area = await screenArea(targets[0] as Target);
    const bag = {
      kind: 'bag',
      layout: 'hopper',
      screen: 'hopper',
      rows: 1,
      columns: 5,
      open: 'use',
    } as const;
    area.screens.openedBag('demo:pouch', bag);
    area.screens.supply('minecraft:stone');
    area.screens.act(left(2));
    expect(shown(area.screens.view()?.slots[2])).toBe('64 stone');
    area.screens.closed();
    area.screens.openedBag('demo:pouch', bag);
    expect(shown(area.screens.view()?.slots[2])).toBe('64 stone');
    expect(area.screens.view()?.kind).toBe('bag');
    area.screens.closed();
  });

  it("locks the bag's own hotbar slot and keeps a bag out of itself", async () => {
    const area = await screenArea(targets[0] as Target);
    const bag = {
      kind: 'bag',
      layout: 'hopper',
      screen: 'hopper',
      rows: 1,
      columns: 5,
      open: 'use',
    } as const;
    area.inventory.set(8, { id: 'demo:pouch', count: 1 });
    area.screens.openedBag('demo:pouch', bag, 8);
    const hotbarClick = { where: 'hotbar', slot: 8, button: 'left', shift: false } as const;
    expect(area.screens.act(hotbarClick)).toBe(false);
    expect(area.screens.act({ ...hotbarClick, shift: true })).toBe(false);
    expect(area.screens.carried).toBeNull();
    // Another pouch does not go in, by hand or shifted; a stone shifted out skips the held slot.
    area.inventory.set(0, { id: 'demo:pouch', count: 1 });
    expect(area.screens.act(shift(0, 'hotbar'))).toBe(false);
    expect(area.screens.act(left(0, 'hotbar'))).toBe(true);
    expect(area.screens.act(left(0))).toBe(false);
    expect(area.screens.act(left(0, 'hotbar'))).toBe(true);
    area.inventory.set(0, null);
    area.inventory.set(1, null);
    area.screens.supply('minecraft:stone');
    area.screens.act(left(0));
    area.screens.act(shift(0));
    expect(hotbarOf(area)).toEqual({ inv7: '64 stone', inv8: '1 demo:pouch' });
  });
});
