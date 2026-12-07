/**
 * **Run it** of the Screen Studio (ADR 0142 D14): sample items in the screen's slots, moved on a
 * shift-click and worked by the machine as the runtime does. Pure: the Studio keeps the state and
 * calls these functions, and `app/test/components/screen/run-it.test.ts` checks them against
 * B1000's CS5 table.
 *
 * Written to mirror the runtime's pure classes of B1003, not vanilla's code:
 *
 * - **The menu** (`ScreenLayout.slots`): the screen's slots in the order written, then, unless the
 *   player's inventory is hidden, its 27 slots in rows of nine and the nine of the hotbar.
 * - **Shift-click** (`QuickMoveOrder.targets`): from an output or a storage slot to the hotbar from
 *   its last slot, then the inventory from its last slot; from an input or a fuel slot to the
 *   inventory from its first slot, then the hotbar; from the player's slots to every storage and
 *   input slot in order when the block takes the item there (a machine's recipes take it, a
 *   container takes anything), then to the fuel slots when it burns; an item no slot takes moves
 *   between the inventory and the hotbar. The mover tops up stacks of the same item along the
 *   order, then fills the first empty slot.
 * - **The machine** (`MsmMachineBlockEntity.serverTick`, ADR 0142 D3): a recipe matches when
 *   each of its inputs is in a different input slot (any order); it runs only when its main
 *   result fits (the first output slot holding it with room, else the first empty one); with
 *   `power` `fuel` a fuel item burns when the fire is out and a recipe can run; progress grows a
 *   tick at a time and falls back two a tick while the fire is out; at the end each result is made
 *   with its chance, a byproduct that does not fit is lost, and the inputs are used.
 *
 * @packageDocumentation
 */

import type { Json, JsonObject } from '@msm/plugin-api';
import {
  inventoryPlaceOf,
  type ScreenGeometry,
  type ScreenSlotRole,
  screenSlotsOf,
} from './screen-layout';

/** What a slot of the menu is for: the block's four roles, then the player's two. */
export type MenuRole = ScreenSlotRole | 'inventory' | 'hotbar';

/** One slot of the menu. */
export interface MenuSlot {
  role: MenuRole;
  /** Where its stack is kept: `block:<index>`, `inventory:<n>` or `hotbar:<n>`. */
  key: string;
  /** The block's slot for a block slot; the place in the inventory or hotbar for the player's. */
  index: number;
  /** The place in the screen's `slots` list, for a block slot. */
  at?: number;
}

/** The key of a block slot's stack. */
export const blockKey = (index: number): string => `block:${String(index)}`;

/** The menu's slots of screen `data` (see the module comment). */
export function menuSlotsOf(data: Json | undefined, geometry?: ScreenGeometry): MenuSlot[] {
  const out: MenuSlot[] = screenSlotsOf(data).map((slot) => ({
    role: slot.role,
    key: blockKey(slot.index),
    index: slot.index,
    at: slot.at,
  }));
  if (inventoryPlaceOf(data, geometry) === null) return out;
  const inventory = geometry?.inventory ?? { columns: 9, rows: 3 };
  for (let n = 0; n < inventory.columns * inventory.rows; n += 1) {
    out.push({ role: 'inventory', key: `inventory:${String(n)}`, index: n });
  }
  const hotbar = geometry?.hotbar.columns ?? 9;
  for (let n = 0; n < hotbar; n += 1) {
    out.push({ role: 'hotbar', key: `hotbar:${String(n)}`, index: n });
  }
  return out;
}

/**
 * The menu slots, in the order to try, for a shift-click on menu slot `from` (B1003's
 * `QuickMoveOrder.targets`).
 *
 * @param takenByInput - Whether the block's storage and input slots take the item (ignored for a
 *   click on a block slot).
 * @param burns - Whether the item is a fuel (ignored for a click on a block slot).
 */
export function quickMoveTargets(
  roles: readonly MenuRole[],
  from: number,
  takenByInput: boolean,
  burns: boolean,
): number[] {
  const indicesOf = (role: MenuRole): number[] =>
    roles.flatMap((entry, index) => (entry === role ? [index] : []));
  const inventory = indicesOf('inventory');
  const hotbar = indicesOf('hotbar');
  switch (roles[from]) {
    case 'output':
    case 'storage':
      return [...hotbar.reverse(), ...inventory.reverse()];
    case 'input':
    case 'fuel':
      return [...inventory, ...hotbar];
    case 'inventory':
    case 'hotbar': {
      const out: number[] = [];
      if (takenByInput) {
        roles.forEach((role, index) => {
          if (role === 'storage' || role === 'input') out.push(index);
        });
      }
      if (burns) out.push(...indicesOf('fuel'));
      if (out.length === 0) return roles[from] === 'inventory' ? hotbar : inventory;
      return out;
    }
    default:
      return [];
  }
}

/** A sample item of Run it. */
export interface SampleItem {
  /** The item's id (or an item tag's, `#`-prefixed, for a recipe that names a tag). */
  id: string;
  /** Whether one of the machine's recipes needs it (always true for a container's samples). */
  works: boolean;
  /** Ticks one item burns for; 0 when it is no fuel. */
  burnTicks: number;
}

/** A stack in a slot. */
export interface Stack {
  item: SampleItem;
  count: number;
}

/** The stacks by slot key. */
export type Stacks = Readonly<Record<string, Stack>>;

/** The most items of one kind a slot holds in Run it. */
export const MAX_STACK = 64;

/** Whether the block is a container or a machine (Run it's two kinds of block). */
export type RunKind = 'container' | 'machine';

/**
 * The stacks after a shift-click on menu slot `from`: tops up stacks of the same item along
 * {@link quickMoveTargets}, then fills the first empty slot; what does not fit stays.
 */
export function quickMove(
  stacks: Stacks,
  menu: readonly MenuSlot[],
  from: number,
  kind: RunKind,
): Stacks {
  const source = menu[from];
  const stack = source === undefined ? undefined : stacks[source.key];
  if (source === undefined || stack === undefined) return stacks;
  const takenByInput = kind === 'container' || stack.item.works;
  const targets = quickMoveTargets(
    menu.map((slot) => slot.role),
    from,
    takenByInput,
    stack.item.burnTicks > 0,
  ).filter((index) => menu[index]?.key !== source.key);
  const next: Record<string, Stack> = { ...stacks };
  let left = stack.count;
  for (const index of targets) {
    if (left === 0) break;
    const key = (menu[index] as MenuSlot).key;
    const there = next[key];
    if (there === undefined || there.item.id !== stack.item.id) continue;
    const moved = Math.min(left, MAX_STACK - there.count);
    if (moved <= 0) continue;
    next[key] = { item: there.item, count: there.count + moved };
    left -= moved;
  }
  if (left > 0) {
    for (const index of targets) {
      const key = (menu[index] as MenuSlot).key;
      if (next[key] !== undefined) continue;
      next[key] = { item: stack.item, count: left };
      left = 0;
      break;
    }
  }
  if (left === stack.count) return stacks;
  if (left === 0) delete next[source.key];
  else next[source.key] = { item: stack.item, count: left };
  return next;
}

/** One input of a recipe: the ids it accepts and how many it uses. */
export interface RunNeed {
  accepts: readonly string[];
  count: number;
}

/** One result of a recipe. */
export interface RunResult {
  item: SampleItem;
  count: number;
  chance: number;
}

/** A machine recipe as Run it reads it. */
export interface RunRecipe {
  needs: readonly RunNeed[];
  /** The main result first. */
  results: readonly RunResult[];
  /** Ticks at speed 1; the machine's default without it. */
  time?: number;
}

/** A machine as Run it works it. */
export interface RunMachine {
  power: 'fuel' | 'redstone' | 'always';
  speed: number;
  defaultTime: number;
  /** What each of the block's slots is for, by index (inputs, then fuel, then outputs). */
  roles: readonly ScreenSlotRole[];
  recipes: readonly RunRecipe[];
}

/** The machine's state between ticks. */
export interface RunState {
  progress: number;
  total: number;
  litTime: number;
  litDuration: number;
  working: boolean;
  /** The chance rolls' seed. */
  seed: number;
  /** How many times a recipe finished, and byproducts lost for want of room. */
  made: number;
  lost: number;
}

/** A machine at rest. */
export function idleState(seed = 1): RunState {
  return {
    progress: 0,
    total: 0,
    litTime: 0,
    litDuration: 0,
    working: false,
    seed,
    made: 0,
    lost: 0,
  };
}

/** The bars' values, 0 to 1. */
export function barValues(state: RunState): { progress: number; fuel: number } {
  return {
    progress: state.total > 0 ? state.progress / state.total : 0,
    fuel: state.litDuration > 0 ? state.litTime / state.litDuration : 0,
  };
}

/** A float 0 to 1 and the next seed (a small linear congruential generator: Run it's own). */
function roll(seed: number): [number, number] {
  const next = (Math.imul(seed, 1103515245) + 12345) >>> 0;
  return [(next >>> 8) / 0x1000000, next];
}

const slotsWith = (roles: readonly ScreenSlotRole[], role: ScreenSlotRole): number[] =>
  roles.flatMap((entry, index) => (entry === role ? [index] : []));

/** Assigns each need to a different input slot holding enough of it (any order). */
function assign(
  needs: readonly RunNeed[],
  inputs: readonly number[],
  stacks: Stacks,
): number[] | null {
  const chosen: number[] = [];
  const used = new Set<number>();
  const place = (need: number): boolean => {
    if (need === needs.length) return true;
    const wanted = needs[need] as RunNeed;
    for (const slot of inputs) {
      if (used.has(slot)) continue;
      const stack = stacks[blockKey(slot)];
      if (
        stack === undefined ||
        !wanted.accepts.includes(stack.item.id) ||
        stack.count < wanted.count
      ) {
        continue;
      }
      used.add(slot);
      chosen[need] = slot;
      if (place(need + 1)) return true;
      used.delete(slot);
    }
    return false;
  };
  return place(0) ? chosen : null;
}

/** The output slot a result goes into whole: the first holding it with room, else the first empty. */
function outputFor(
  result: RunResult,
  outputs: readonly number[],
  stacks: Stacks,
): number | undefined {
  for (const slot of outputs) {
    const there = stacks[blockKey(slot)];
    if (
      there !== undefined &&
      there.item.id === result.item.id &&
      there.count + result.count <= MAX_STACK
    ) {
      return slot;
    }
  }
  return outputs.find((slot) => stacks[blockKey(slot)] === undefined);
}

/** The first recipe the inputs match, with its slots. */
function matchRecipe(
  machine: RunMachine,
  stacks: Stacks,
): { recipe: RunRecipe; slots: number[] } | undefined {
  const inputs = slotsWith(machine.roles, 'input');
  for (const recipe of machine.recipes) {
    if (recipe.needs.length === 0) continue;
    const slots = assign(recipe.needs, inputs, stacks);
    if (slots !== null) return { recipe, slots };
  }
  return undefined;
}

/** One tick of the machine (see the module comment). */
export function machineTick(
  machine: RunMachine,
  stacks: Stacks,
  state: RunState,
): { stacks: Stacks; state: RunState } {
  const next: Record<string, Stack> = { ...stacks };
  let { progress, total, litTime, litDuration, seed, made, lost } = state;
  if (litTime > 0) litTime -= 1;
  const outputs = slotsWith(machine.roles, 'output');
  const match = matchRecipe(machine, next);
  const main = match?.recipe.results[0];
  const canRun =
    match !== undefined && main !== undefined && outputFor(main, outputs, next) !== undefined;
  let powered = true;
  if (machine.power === 'fuel') {
    if (litTime <= 0 && canRun) {
      const fuelSlot = slotsWith(machine.roles, 'fuel')[0];
      const key = fuelSlot === undefined ? undefined : blockKey(fuelSlot);
      const fuel = key === undefined ? undefined : next[key];
      if (key !== undefined && fuel !== undefined && fuel.item.burnTicks > 0) {
        litTime = fuel.item.burnTicks;
        litDuration = fuel.item.burnTicks;
        if (fuel.count > 1) next[key] = { item: fuel.item, count: fuel.count - 1 };
        else delete next[key];
      }
    }
    powered = litTime > 0;
  }
  const working = powered && canRun;
  if (working && match !== undefined) {
    const time = match.recipe.time ?? machine.defaultTime;
    const want = Math.max(1, Math.ceil(time / (machine.speed > 0 ? machine.speed : 1)));
    if (want !== total) {
      if (progress > 0 && total > 0)
        progress = Math.min(want - 1, Math.ceil((progress / total) * want));
      total = want;
    }
    progress += 1;
    if (progress >= total) {
      progress = 0;
      made += 1;
      for (const result of match.recipe.results) {
        let makes = true;
        if (result.chance < 1) {
          const [value, after] = roll(seed);
          seed = after;
          makes = value < result.chance;
        }
        if (!makes) continue;
        const slot = outputFor(result, outputs, next);
        if (slot === undefined) {
          lost += 1;
          continue;
        }
        const key = blockKey(slot);
        const there = next[key];
        next[key] = { item: result.item, count: (there?.count ?? 0) + result.count };
      }
      match.recipe.needs.forEach((need, index) => {
        const key = blockKey(match.slots[index] as number);
        const there = next[key] as Stack;
        if (there.count > need.count)
          next[key] = { item: there.item, count: there.count - need.count };
        else delete next[key];
      });
    }
  } else if (!canRun) {
    progress = 0;
  } else if (progress > 0) {
    progress = Math.max(0, progress - 2);
  }
  return {
    stacks: next,
    state: { progress, total, litTime, litDuration, working, seed, made, lost },
  };
}

/** Ticks one item of a few well-known fuels burns for (Run it's samples; the game reads the item). */
export const SAMPLE_FUELS: Readonly<Record<string, number>> = Object.freeze({
  'minecraft:coal': 1600,
  'minecraft:charcoal': 1600,
  'minecraft:coal_block': 16000,
  'minecraft:blaze_rod': 2400,
  'minecraft:lava_bucket': 20000,
  'minecraft:oak_log': 300,
  'minecraft:oak_planks': 300,
  'minecraft:stick': 100,
});

const isRecord = (value: Json | undefined): value is JsonObject =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

/** The ids an ingredient accepts: an item id, a tag (kept as it is) or a list of ids. */
export function ingredientIds(value: Json | undefined): string[] {
  if (typeof value === 'string') return value === '' ? [] : [value];
  if (Array.isArray(value))
    return value.filter((entry): entry is string => typeof entry === 'string' && entry !== '');
  return [];
}

const resultId = (value: Json | undefined): string | undefined => {
  if (typeof value === 'string') return value === '' ? undefined : value;
  if (isRecord(value) && typeof value.id === 'string' && value.id !== '') return value.id;
  return undefined;
};

const resultCount = (value: Json | undefined): number =>
  isRecord(value) && typeof value.count === 'number' && value.count > 0
    ? Math.trunc(value.count)
    : 1;

/** A sample of `id`: whether a recipe needs it and how long it burns. */
function sampleOf(id: string, needed: ReadonlySet<string>): SampleItem {
  return { id, works: needed.has(id), burnTicks: SAMPLE_FUELS[id] ?? 0 };
}

/** A sample recipe for a machine without recipes of its own: raw iron to an iron ingot. */
export const SAMPLE_RECIPE = Object.freeze({
  input: 'minecraft:raw_iron',
  result: 'minecraft:iron_ingot',
});

/**
 * The machine of block component `machine` with the recipes of block data `recipes` (the
 * editor's `recipes` list, ADR 0075 D8, ADR 0142 D3), and whether its recipes are a sample.
 */
export function runMachineOf(
  machine: JsonObject,
  recipes: readonly JsonObject[],
  roles: readonly ScreenSlotRole[],
): { machine: RunMachine; sample: boolean } {
  const power = machine.power === 'redstone' || machine.power === 'always' ? machine.power : 'fuel';
  const speed = typeof machine.speed === 'number' && machine.speed > 0 ? machine.speed : 1;
  const defaultTime =
    typeof machine.default_time === 'number' && machine.default_time > 0
      ? Math.trunc(machine.default_time)
      : 200;
  const entries = recipes.flatMap(
    (
      entry,
    ): {
      needs: RunNeed[];
      results: { id: string; count: number; chance: number }[];
      time?: number;
    }[] => {
      const needs: RunNeed[] = Array.isArray(entry.ingredients)
        ? entry.ingredients.flatMap((input): RunNeed[] => {
            if (!isRecord(input)) return [];
            const accepts = ingredientIds(input.ingredient);
            return accepts.length === 0
              ? []
              : [
                  {
                    accepts,
                    count:
                      typeof input.count === 'number' ? Math.max(1, Math.trunc(input.count)) : 1,
                  },
                ];
          })
        : (() => {
            const accepts = ingredientIds(entry.ingredient);
            return accepts.length === 0
              ? []
              : [
                  {
                    accepts,
                    count:
                      typeof entry.count === 'number' ? Math.max(1, Math.trunc(entry.count)) : 1,
                  },
                ];
          })();
      const results: { id: string; count: number; chance: number }[] = [];
      if (entry.result !== undefined) {
        const id = resultId(entry.result);
        if (id !== undefined) results.push({ id, count: resultCount(entry.result), chance: 1 });
      } else if (Array.isArray(entry.results)) {
        for (const output of entry.results) {
          if (!isRecord(output)) continue;
          const id = resultId(output.item);
          if (id === undefined) continue;
          const chance =
            typeof output.chance === 'number' ? Math.min(1, Math.max(0, output.chance)) : 1;
          results.push({ id, count: resultCount(output.item), chance });
        }
      }
      if (needs.length === 0 || results.length === 0) return [];
      return [
        {
          needs,
          results,
          ...(typeof entry.time === 'number' && entry.time > 0
            ? { time: Math.trunc(entry.time) }
            : {}),
        },
      ];
    },
  );
  const sample = entries.length === 0;
  const used = sample
    ? [
        {
          needs: [{ accepts: [SAMPLE_RECIPE.input], count: 1 }],
          results: [{ id: SAMPLE_RECIPE.result, count: 1, chance: 1 }],
        },
      ]
    : entries;
  const needed = new Set(used.flatMap((entry) => entry.needs.flatMap((need) => need.accepts)));
  return {
    sample,
    machine: {
      power,
      speed,
      defaultTime,
      roles,
      recipes: used.map((entry) => ({
        needs: entry.needs,
        results: entry.results.map((result) => ({
          item: sampleOf(result.id, needed),
          count: result.count,
          chance: result.chance,
        })),
        ...('time' in entry && entry.time !== undefined ? { time: entry.time } : {}),
      })),
    },
  };
}

/** Something no machine takes and that does not burn: dirt. */
export const SAMPLE_OTHER = 'minecraft:dirt';
/** The fuel of the samples: coal. */
export const SAMPLE_FUEL = 'minecraft:coal';
/** A container's samples. */
export const CONTAINER_SAMPLES: readonly (readonly [string, number])[] = Object.freeze([
  ['minecraft:oak_log', 32],
  ['minecraft:cobblestone', 64],
  ['minecraft:iron_ingot', 9],
  ['minecraft:dirt', 20],
] as const);

/** The sample stacks Run it starts from: what the machine works on, its fuel and something else. */
export function sampleStacks(kind: RunKind, machine: RunMachine | undefined): Stack[] {
  if (kind === 'container' || machine === undefined) {
    return CONTAINER_SAMPLES.map(([id, count]) => ({
      item: { id, works: true, burnTicks: SAMPLE_FUELS[id] ?? 0 },
      count,
    }));
  }
  const needed = new Set(
    machine.recipes.flatMap((recipe) => recipe.needs.flatMap((need) => need.accepts)),
  );
  const out: Stack[] = [];
  const seen = new Set<string>();
  for (const recipe of machine.recipes.slice(0, 3)) {
    for (const need of recipe.needs) {
      const id = need.accepts[0] as string;
      if (seen.has(id)) continue;
      seen.add(id);
      out.push({ item: sampleOf(id, needed), count: Math.min(MAX_STACK, need.count * 8) });
    }
  }
  if (machine.power === 'fuel' && !seen.has(SAMPLE_FUEL)) {
    out.push({ item: sampleOf(SAMPLE_FUEL, needed), count: 8 });
  }
  if (!needed.has(SAMPLE_OTHER)) out.push({ item: sampleOf(SAMPLE_OTHER, needed), count: 16 });
  return out;
}

/**
 * The stacks of a fresh Run it: the samples in the player's inventory from its first slot, or,
 * with the inventory hidden, in the block's own slots that take them.
 */
export function fillWithSamples(
  menu: readonly MenuSlot[],
  samples: readonly Stack[],
  kind: RunKind,
): Stacks {
  const out: Record<string, Stack> = {};
  const inventory = menu.filter((slot) => slot.role === 'inventory');
  if (inventory.length > 0) {
    samples.forEach((stack, index) => {
      const slot = inventory[index];
      if (slot !== undefined) out[slot.key] = stack;
    });
    return out;
  }
  for (const stack of samples) {
    const home = menu.find((slot) => {
      if (out[slot.key] !== undefined) return false;
      if (slot.role === 'storage') return true;
      if (slot.role === 'input') return kind === 'container' || stack.item.works;
      if (slot.role === 'fuel') return stack.item.burnTicks > 0 && !stack.item.works;
      return false;
    });
    if (home !== undefined) out[home.key] = stack;
  }
  return out;
}
