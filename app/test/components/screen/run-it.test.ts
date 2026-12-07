/**
 * Run it's rules (B1010, ADR 0142 D3, D14): a shift-click moves an item by B1000 CS5's table (the
 * order of B1003's `QuickMoveOrder`), and the machine's tick fills the bars, burns fuel, makes its
 * results, stalls while the main result has no room and loses a byproduct for want of room.
 */
import type { Json, JsonObject } from '@msm/core';
import { describe, expect, it } from 'vitest';
import {
  barValues,
  blockKey,
  fillWithSamples,
  idleState,
  type MenuSlot,
  machineTick,
  menuSlotsOf,
  quickMove,
  quickMoveTargets,
  type RunMachine,
  type RunState,
  runMachineOf,
  type SampleItem,
  type Stacks,
  sampleStacks,
} from '../../../src/renderer/src/studios/screen/run-it';

/** A furnace's screen: input 0, fuel 1, result 2 (B1000 CS5's live `FurnaceMenu`). */
const furnaceScreen: Json = {
  slots: [
    { role: 'input', index: 0, x: 56, y: 17 },
    { role: 'fuel', index: 1, x: 56, y: 53 },
    { role: 'output', index: 2, x: 116, y: 35 },
  ],
};
const menu = menuSlotsOf(furnaceScreen);
const at = (key: string): number => menu.findIndex((slot) => slot.key === key);

/** A furnace that smelts raw iron and oak logs, burning coal and oak logs. */
const furnace = runMachineOf(
  {},
  [
    { ingredient: 'minecraft:raw_iron', result: 'minecraft:iron_ingot' },
    { ingredient: 'minecraft:oak_log', result: 'minecraft:charcoal' },
  ],
  ['input', 'fuel', 'output'],
).machine;

const item = (id: string): SampleItem => {
  const works = furnace.recipes.some((recipe) =>
    recipe.needs.some((need) => need.accepts.includes(id)),
  );
  const burns: Record<string, number> = { 'minecraft:coal': 1600, 'minecraft:oak_log': 300 };
  return { id, works, burnTicks: burns[id] ?? 0 };
};
const one = (key: string, id: string, count = 1): Stacks => ({ [key]: { item: item(id), count } });
const whereIs = (stacks: Stacks): string[] => Object.keys(stacks);

describe('Run it’s shift-click', () => {
  it('lays the menu out as the runtime does: the screen’s slots, the inventory, the hotbar', () => {
    expect(menu).toHaveLength(3 + 27 + 9);
    expect(menu.slice(0, 3).map((slot) => slot.role)).toEqual(['input', 'fuel', 'output']);
    expect(menu[3]).toEqual({ role: 'inventory', key: 'inventory:0', index: 0 });
    expect(menu[30]).toEqual({ role: 'hotbar', key: 'hotbar:0', index: 0 });
    expect(menuSlotsOf({ ...furnaceScreen, player_inventory: false })).toHaveLength(3);
  });

  // B1000 CS5's table, row for row.
  it.each([
    ['raw iron (smeltable)', 'inventory:0', 'minecraft:raw_iron', blockKey(0)],
    ['coal (fuel)', 'inventory:0', 'minecraft:coal', blockKey(1)],
    ['oak log (smeltable and fuel)', 'inventory:0', 'minecraft:oak_log', blockKey(0)],
    ['dirt (neither)', 'inventory:0', 'minecraft:dirt', 'hotbar:0'],
    ['dirt (neither) from the hotbar', 'hotbar:0', 'minecraft:dirt', 'inventory:0'],
    ['raw iron from the hotbar', 'hotbar:0', 'minecraft:raw_iron', blockKey(0)],
    ['iron ingot from the result', blockKey(2), 'minecraft:iron_ingot', 'hotbar:8'],
    ['raw iron from the input', blockKey(0), 'minecraft:raw_iron', 'inventory:0'],
    ['coal from the fuel', blockKey(1), 'minecraft:coal', 'inventory:0'],
  ])('moves %s to the right place', (_name, from, id, to) => {
    const after = quickMove(one(from, id, 4), menu, at(from), 'machine');
    expect(whereIs(after)).toEqual([to]);
    expect(after[to]?.count).toBe(4);
  });

  it('tops up a stack of the same item before an empty slot, and keeps what does not fit', () => {
    const stacks: Stacks = {
      'inventory:0': { item: item('minecraft:raw_iron'), count: 10 },
      [blockKey(0)]: { item: item('minecraft:raw_iron'), count: 60 },
    };
    const after = quickMove(stacks, menu, at('inventory:0'), 'machine');
    expect(after[blockKey(0)]?.count).toBe(64);
    expect(after['inventory:0']?.count).toBe(6);
    const full: Stacks = { ...after, [blockKey(0)]: { item: item('minecraft:coal'), count: 64 } };
    // The input holds something else: raw iron cannot move there and stays where it is.
    expect(quickMove(full, menu, at('inventory:0'), 'machine')).toBe(full);
  });

  it('moves a container’s items into its storage in order, and back to the hotbar from its end', () => {
    const chest = menuSlotsOf({
      slots: [0, 1, 2].map((index) => ({ role: 'storage', index, x: 8 + index * 18, y: 18 })),
    });
    const into = quickMove(one('inventory:4', 'minecraft:dirt', 20), chest, 3 + 4, 'container');
    expect(whereIs(into)).toEqual([blockKey(0)]);
    const out = quickMove(into, chest, 0, 'container');
    expect(whereIs(out)).toEqual(['hotbar:8']);
  });

  it('gives the targets of a click as B1003’s order', () => {
    const roles = menu.map((slot) => slot.role);
    const hotbarFromEnd = [38, 37, 36, 35, 34, 33, 32, 31, 30];
    expect(quickMoveTargets(roles, 2, false, false).slice(0, 9)).toEqual(hotbarFromEnd);
    expect(quickMoveTargets(roles, 0, false, false)[0]).toBe(3);
    expect(quickMoveTargets(roles, 3, true, true)).toEqual([0, 1]);
    expect(quickMoveTargets(roles, 3, false, false)).toEqual([30, 31, 32, 33, 34, 35, 36, 37, 38]);
  });
});

/** Runs `ticks` ticks. */
function run(machine: RunMachine, stacks: Stacks, ticks: number, state: RunState = idleState()) {
  let current = { stacks, state };
  for (let tick = 0; tick < ticks; tick += 1)
    current = machineTick(machine, current.stacks, current.state);
  return current;
}

describe('Run it’s machine', () => {
  it('burns fuel, fills the bars and makes its result in the recipe’s time', () => {
    const stacks: Stacks = {
      [blockKey(0)]: { item: item('minecraft:raw_iron'), count: 2 },
      [blockKey(1)]: { item: item('minecraft:coal'), count: 1 },
    };
    const half = run(furnace, stacks, 100);
    expect(half.state.working).toBe(true);
    expect(half.stacks[blockKey(1)]).toBeUndefined();
    expect(barValues(half.state).progress).toBeCloseTo(0.5);
    expect(barValues(half.state).fuel).toBeCloseTo(1501 / 1600);
    const done = run(furnace, half.stacks, 100, half.state);
    expect(done.state.made).toBe(1);
    expect(done.stacks[blockKey(2)]).toMatchObject({
      count: 1,
      item: { id: 'minecraft:iron_ingot' },
    });
    expect(done.stacks[blockKey(0)]?.count).toBe(1);
  });

  it('waits without fuel, and stalls while the main result has no room', () => {
    const noFuel = run(furnace, one(blockKey(0), 'minecraft:raw_iron', 1), 50);
    expect(noFuel.state).toMatchObject({ working: false, progress: 0, made: 0 });
    const blocked: Stacks = {
      [blockKey(0)]: { item: item('minecraft:raw_iron'), count: 1 },
      [blockKey(1)]: { item: item('minecraft:coal'), count: 1 },
      [blockKey(2)]: { item: item('minecraft:dirt'), count: 1 },
    };
    const after = run(furnace, blocked, 50);
    expect(after.state).toMatchObject({ working: false, made: 0 });
    // No fuel burns while nothing can be made.
    expect(after.stacks[blockKey(1)]?.count).toBe(1);
  });

  it('runs a powered machine without fuel, and loses a byproduct that has no room', () => {
    const roles = ['input', 'output', 'output'] as const;
    const recipes: JsonObject[] = [
      {
        ingredient: 'minecraft:gravel',
        time: 20,
        results: [
          { item: 'minecraft:flint' },
          { item: { id: 'minecraft:iron_nugget', count: 2 }, chance: 1 },
        ],
      },
    ];
    const { machine, sample } = runMachineOf({ power: 'always' }, recipes, [...roles]);
    expect(sample).toBe(false);
    const gravel: SampleItem = { id: 'minecraft:gravel', works: true, burnTicks: 0 };
    const stacks: Stacks = {
      [blockKey(0)]: { item: gravel, count: 3 },
      [blockKey(2)]: { item: { id: 'minecraft:dirt', works: false, burnTicks: 0 }, count: 1 },
    };
    const after = run(machine, stacks, 20);
    expect(after.state.made).toBe(1);
    expect(after.state.lost).toBe(1);
    expect(after.stacks[blockKey(1)]).toMatchObject({ count: 1, item: { id: 'minecraft:flint' } });
    expect(after.stacks[blockKey(0)]?.count).toBe(2);
  });

  it('uses a sample recipe for a machine without recipes, and fills the inventory with samples', () => {
    const { machine, sample } = runMachineOf({}, [], ['input', 'fuel', 'output']);
    expect(sample).toBe(true);
    const samples = sampleStacks('machine', machine);
    expect(samples.map((stack) => stack.item.id)).toEqual([
      'minecraft:raw_iron',
      'minecraft:coal',
      'minecraft:dirt',
    ]);
    const filled = fillWithSamples(menu, samples, 'machine');
    expect(whereIs(filled)).toEqual(['inventory:0', 'inventory:1', 'inventory:2']);
    const hidden: MenuSlot[] = menu.slice(0, 3);
    expect(whereIs(fillWithSamples(hidden, samples, 'machine')).sort()).toEqual([
      blockKey(0),
      blockKey(1),
    ]);
  });
});
