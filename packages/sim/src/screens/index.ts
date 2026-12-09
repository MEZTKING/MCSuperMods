/**
 * Screens that work (B1165, ADR 0147 D3 as amended by A7). The source opens and closes the screen
 * of a container, a machine, a furnace or a crafting table through {@link ScreenInventories},
 * routes the `screen` action's clicks to {@link ScreenInventories.act} and ticks it once a tick:
 *
 * - **Items move** between the screen and the hotbar (the area's nine slots of "Your items",
 *   `SimInventory`) by click, right-click and shift-click as B1156 measured them through the
 *   game's menus (`slots.ts`), and stay in the block's data (`Items`), the data comparators and
 *   hoppers read; every change tells the redstone engine (`dataChanged`), so a comparator follows.
 *   The picker's things are a creative-like supply ({@link ScreenInventories.supply}): taking one
 *   never empties them. Try it has no main inventory: a shift-click the game would send there
 *   leaves the stack where it is.
 * - **Furnaces, smokers, blast furnaces and machines** cook over time (`cooking.ts`) with fuel
 *   from `PreviewFacts.fuel`.
 * - **A crafting table** crafts by the project's recipes before vanilla's (`crafting.ts`,
 *   `recipes.ts`); the result gives one craft a click and crafts until the ingredients run out on
 *   shift-click; each craft fires the script event `item.crafted`, which the Rules crafting
 *   trigger listens to. Special recipes are said by name.
 * - **Bags** move items too, kept per bag item for the preview's session (about right: the game
 *   keeps them in the item's own `minecraft:container`).
 *
 * Without a {@link ScreenHost.world} the screens stay the mock-ups they were (B1160's stub): a
 * click is said once and nothing moves.
 */
import type { Json, JsonObject, TargetFacts } from '@msm/plugin-api';
import { readJsonFile } from '../blocks/catalogue.js';
import { screenOf } from '../blocks/screens.js';
import type { VanillaStateFacts } from '../blocks/state-facts.js';
import { containerItems, containerSize, writeItems } from '../commands/containers.js';
import type { ItemStack, SimInventory } from '../events/actions.js';
import { INVENTORY_SLOTS } from '../events/actions.js';
import type { BagScreen } from '../items/bags.js';
import { bagSlots } from '../items/bags.js';
import type { EncodedValue } from '../script/protocol.js';
import type { DataLookup } from '../tags/api.js';
import { filesLookup, layeredLookup } from '../tags/lookup.js';
import { createTagResolver } from '../tags/resolve.js';
import type { BlockPos, ScreenClick, SimFiles, SimLog } from '../types.js';
import type { SimWorld } from '../world/sim-world.js';
import {
  COOK_KEYS,
  type Cooker,
  cookingRecipeFor,
  cookTick,
  dataNumber,
  machineCooker,
  vanillaCooker,
} from './cooking.js';
import { type CraftMatch, matchCrafting, remainderByRule, specialFor } from './crafting.js';
import type { ItemTagMembers } from './ingredients.js';
import { buildRecipeBook, type RecipeBook, SPECIAL_WORDS } from './recipes.js';
import {
  firstFirst,
  lastFirst,
  leftClick,
  moveInto,
  rightClick,
  type SlotRow,
  type SlotRules,
  sameKind,
} from './slots.js';

export * from './cooking.js';
export * from './crafting.js';
export * from './ingredients.js';
export * from './recipes.js';
export * from './slots.js';

/** The screen a block opened. */
export interface ScreenBlock {
  readonly pos: BlockPos;
  readonly block: string;
  /** The container's slots when the source knows them (a double chest's 54); else by the block. */
  readonly size?: number;
  /**
   * The blocks whose items the screen shows one after the other, an equal share each (B1179: a
   * vanilla double chest's two halves, each keeping its own 27 items); else `pos` alone.
   */
  readonly halves?: readonly BlockPos[];
}

/** What the screens work on. Everything but `log` and `now` is B1165's, and optional. */
export interface ScreenHost {
  readonly log: SimLog;
  /** The current tick. */
  now(): number;
  /** The area: without it the screens are mock-ups and nothing moves. */
  readonly world?: SimWorld;
  /** The hotbar's items ("Your items"). */
  inventory?(): SimInventory;
  /** The project's lowered files (its recipes, machines and tags). */
  files?(): SimFiles;
  /** The area's target (its tags folder and dye colours). */
  target?(): Pick<TargetFacts, 'folders' | 'dyes'>;
  /** Vanilla's data files for tags, when Try it has read them. */
  vanillaData?(): DataLookup | undefined;
  /** The measured facts (fuel). */
  stateFacts?(): VanillaStateFacts;
  /** The most of an item a stack holds (64 for what the project does not say). */
  stackSize?(item: string): number;
  /** An item's name in plain words. */
  itemName?(item: string): string;
  /** A block's data changed (the redstone engine's `dataChanged`, so comparators follow). */
  dataChanged?(pos: BlockPos): void;
  /** Whether a block is powered by redstone (machines with `power` `redstone`). */
  powered?(pos: BlockPos): boolean;
  /** Sends a script event (`item.crafted`) to the area's scripts. */
  scriptEvent?(name: string, payload: Readonly<Record<string, EncodedValue>>): void;
  /** A machine started or finished a recipe (its `on_start` and `on_finish`). */
  machineEvent?(pos: BlockPos, block: string, event: 'on_start' | 'on_finish'): void;
}

/** What the open screen shows, for the view. */
export interface ScreenView {
  readonly kind: 'container' | 'cooker' | 'crafting' | 'bag';
  /** A container's or bag's slots; a cooker's input, fuel and output; a crafting grid's nine. */
  readonly slots: readonly (ItemStack | null)[];
  /** The crafting result, when the grid matches a recipe. */
  readonly result?: ItemStack | null;
  /** The hotbar's nine slots. */
  readonly hotbar: readonly (ItemStack | null)[];
  /** The stack on the cursor. */
  readonly carried: ItemStack | null;
  /** A cooker's flame and arrow, 0 to 1, and whether it is lit. */
  readonly lit?: boolean;
  readonly burn?: number;
  readonly cook?: number;
  /** One line about the screen (waiting for recipes, a recipe said), or absent. */
  readonly note?: string;
}

/** How the vanilla recipes stand: not asked yet, arrived, or not available (no Minecraft folder). */
export type VanillaRecipes = Readonly<Record<string, Json>> | 'waiting' | 'none';

/** What the crafting grid's and cooker's notes say while vanilla's recipes are on their way. */
export const WAITING_WORDS =
  "Reading Minecraft's recipes from your game (once for this version); your project's recipes work now.";
/** Said when the Minecraft folder is not set up. */
export const NO_VANILLA_WORDS =
  "Set up the Minecraft folder to use Minecraft's own recipes here; your project's recipes work.";

const AIR_STACK_SIZE = 64;

/** A vanilla crafting table. */
export const CRAFTING_TABLE = 'minecraft:crafting_table';

/** The open working screen. */
type Working =
  | {
      readonly kind: 'container';
      readonly pos: BlockPos;
      readonly size: number;
      /** The blocks holding the slots, an equal share each in order (a double chest's halves). */
      readonly halves?: readonly BlockPos[];
    }
  | { readonly kind: 'cooker'; readonly pos: BlockPos; readonly cooker: Cooker }
  | { readonly kind: 'crafting'; readonly pos: BlockPos }
  | {
      readonly kind: 'bag';
      readonly item: string;
      readonly size: number;
      /** The hotbar slot the bag is held in: locked while open (B450). */
      readonly held: number | undefined;
    };

const isRecord = (value: Json | undefined): value is JsonObject =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

/** The working screens of the area. */
export class ScreenInventories {
  private readonly host: ScreenHost;
  private openNow: ScreenBlock | null = null;
  private working: Working | null = null;
  private carriedNow: ItemStack | null = null;
  private readonly grid: SlotRow = new Array(9).fill(null);
  private readonly bags = new Map<string, SlotRow>();
  private vanilla: VanillaRecipes = 'waiting';
  private bookNow: { files: SimFiles; vanilla: VanillaRecipes; book: RecipeBook } | null = null;
  private membersNow: {
    files: SimFiles;
    data: DataLookup | undefined;
    members: ItemTagMembers;
  } | null = null;
  private machinesNow: { files: SimFiles; machines: Map<string, Cooker> } | null = null;
  private readonly said = new Set<string>();
  private noteNow: string | undefined;

  constructor(host: ScreenHost) {
    this.host = host;
  }

  /** The block whose screen is open, or `null`. */
  get open(): ScreenBlock | null {
    return this.openNow;
  }

  /** Whether items move (the host gave the area); false for the mock-ups. */
  get works(): boolean {
    return this.host.world !== undefined;
  }

  /** The stack on the cursor. */
  get carried(): ItemStack | null {
    return this.carriedNow;
  }

  /**
   * Vanilla's recipe files (id to JSON) read from the user's jar for the area's version, or
   * `'none'` when the Minecraft folder is not set up. Until then `'waiting'`.
   */
  setVanillaRecipes(recipes: VanillaRecipes): void {
    this.vanilla = recipes;
  }

  /** The recipes in use now: the project's over vanilla's. */
  get book(): RecipeBook {
    const files = this.host.files?.() ?? new Map();
    const known = this.bookNow;
    if (known !== null && known.files === files && known.vanilla === this.vanilla)
      return known.book;
    const book = buildRecipeBook(
      files,
      typeof this.vanilla === 'string' ? undefined : this.vanilla,
    );
    this.bookNow = { files, vanilla: this.vanilla, book };
    return book;
  }

  /** A screen opened on a block. */
  opened(screen: ScreenBlock): void {
    this.openNow = screen;
    this.working = null;
    this.noteNow = undefined;
    if (!this.works) return;
    const cooker = this.cookerOf(screen.block);
    if (screen.block === CRAFTING_TABLE) {
      this.working = { kind: 'crafting', pos: screen.pos };
    } else if (cooker !== undefined) {
      if (cooker.said !== undefined) {
        this.sayOnce(`${cooker.said}: its screen moves items only in Minecraft`);
        return;
      }
      this.working = { kind: 'cooker', pos: screen.pos, cooker };
    } else {
      this.working = {
        kind: 'container',
        pos: screen.pos,
        size: screen.size ?? this.containerSlots(screen.block),
        ...(screen.halves === undefined || screen.halves.length < 2
          ? {}
          : { halves: screen.halves }),
      };
    }
  }

  /**
   * A bag opened from the hand (`item`, the bag's item id; `heldSlot`, the hotbar slot it is held
   * in, which takes no click while the bag is open, B450).
   */
  openedBag(item: string, spec: BagScreen, heldSlot?: number): void {
    this.openNow = null;
    this.noteNow = undefined;
    this.working = this.works ? { kind: 'bag', item, size: bagSlots(spec), held: heldSlot } : null;
  }

  /**
   * The open screen closed: what the cursor holds and the crafting grid's items go back to the
   * hotbar (what does not fit is said, as the game drops it at your feet).
   */
  closed(): void {
    if (this.works) {
      const back: ItemStack[] = [];
      if (this.carriedNow !== null) back.push(this.carriedNow);
      if (this.working?.kind === 'crafting') {
        for (let i = 0; i < this.grid.length; i += 1) {
          const stack = this.grid[i];
          if (stack !== null && stack !== undefined) back.push(stack);
          this.grid[i] = null;
        }
      }
      this.carriedNow = null;
      for (const stack of back) this.giveBack(stack);
    }
    this.openNow = null;
    this.working = null;
    this.noteNow = undefined;
  }

  /** Puts a full stack of a picker thing on the cursor; the picker keeps it (creative-like). */
  supply(item: string): boolean {
    if (this.working === null) return false;
    this.carriedNow = { id: item, count: this.maxStack(item) };
    return true;
  }

  /** A click in the open screen; true when something moved. */
  act(click: ScreenClick): boolean {
    if (this.openNow === null && this.working === null) return false;
    if (!this.works) {
      this.host.log.onlyInMinecraft(
        "moving items in a block's screen (in the preview its screen is a mock-up)",
      );
      return false;
    }
    const working = this.working;
    if (working === null) return false;
    if (working.kind === 'bag' && click.where === 'hotbar' && click.slot === working.held) {
      return false;
    }
    const before = JSON.stringify([this.carriedNow, this.rowOf(working), this.hotbar()]);
    if (click.where === 'screen' && click.slot === 'result') {
      if (working.kind === 'crafting') this.takeResult(click.shift);
    } else if (typeof click.slot === 'number') {
      if (click.shift) this.quickMove(working, click.where, click.slot);
      else this.click(working, click.where, click.slot, click.button);
    }
    const after = JSON.stringify([this.carriedNow, this.rowOf(working), this.hotbar()]);
    return before !== after;
  }

  /** One tick: furnaces and machines cook. */
  tick(): void {
    const world = this.host.world;
    if (world === undefined) return;
    for (const { pos, data } of world.blockEntities()) {
      const state = world.get(pos);
      if (state === null) continue;
      const cooker = this.cookerOf(state.name);
      if (cooker === undefined || cooker.said !== undefined) continue;
      this.cook(pos, cooker, data);
    }
  }

  /** Forgets everything ("Clear the area", a new ground). */
  clear(): void {
    this.openNow = null;
    this.working = null;
    this.carriedNow = null;
    this.grid.fill(null);
    this.bags.clear();
    this.noteNow = undefined;
  }

  /** What the open screen shows, or `null` for none (or a mock-up). */
  view(): ScreenView | null {
    const working = this.working;
    if (working === null) return null;
    const hotbar = this.hotbar();
    const base = {
      hotbar,
      carried: this.carriedNow,
      ...(this.noteNow === undefined ? {} : { note: this.noteNow }),
    };
    switch (working.kind) {
      case 'crafting': {
        const match = this.match();
        const note = this.craftNote(match);
        return {
          kind: 'crafting',
          slots: [...this.grid],
          result: match?.result ?? null,
          ...base,
          ...(note === undefined ? {} : { note }),
        };
      }
      case 'cooker': {
        const data = this.host.world?.blockEntity(working.pos);
        const burnTotal = dataNumber(data, COOK_KEYS.burnTotal);
        const total = dataNumber(data, COOK_KEYS.total);
        const burn = dataNumber(data, COOK_KEYS.burn);
        const note = this.cookNote(working.cooker);
        return {
          kind: 'cooker',
          slots: this.rowOf(working),
          lit: burn > 0 || this.isLit(working.pos),
          burn: burnTotal > 0 ? burn / burnTotal : 0,
          cook: total > 0 ? Math.min(1, dataNumber(data, COOK_KEYS.progress) / total) : 0,
          ...base,
          ...(note === undefined ? {} : { note }),
        };
      }
      default:
        return { kind: working.kind, slots: this.rowOf(working), ...base };
    }
  }

  // --- rows -------------------------------------------------------------------------------

  private hotbar(): SlotRow {
    const inventory = this.host.inventory?.();
    const out: SlotRow = new Array(INVENTORY_SLOTS).fill(null);
    inventory?.slots.forEach((stack, i) => {
      out[i] = stack;
    });
    return out;
  }

  private setHotbar(row: SlotRow): void {
    const inventory = this.host.inventory?.();
    if (inventory === undefined) return;
    row.forEach((stack, i) => {
      const was = inventory.slots[i] ?? null;
      if (JSON.stringify(was) !== JSON.stringify(stack)) inventory.set(i, stack);
    });
  }

  private rowOf(working: Working): SlotRow {
    switch (working.kind) {
      case 'crafting':
        return [...this.grid];
      case 'bag':
        return [...(this.bags.get(working.item) ?? new Array(working.size).fill(null))];
      default: {
        const size = working.kind === 'cooker' ? 3 : working.size;
        const row: SlotRow = new Array(size).fill(null);
        const parts =
          working.kind === 'container' ? (working.halves ?? [working.pos]) : [working.pos];
        const share = Math.floor(size / parts.length);
        parts.forEach((pos, part) => {
          for (const { slot, stack } of containerItems(this.host.world?.blockEntity(pos))) {
            if (slot >= 0 && slot < share) row[part * share + slot] = stack;
          }
        });
        return row;
      }
    }
  }

  private setRow(working: Working, row: SlotRow): void {
    switch (working.kind) {
      case 'crafting':
        row.forEach((stack, i) => {
          this.grid[i] = stack;
        });
        return;
      case 'bag':
        this.bags.set(working.item, [...row]);
        return;
      default: {
        const parts =
          working.kind === 'container' ? (working.halves ?? [working.pos]) : [working.pos];
        const share = Math.floor(row.length / parts.length);
        parts.forEach((pos, part) => {
          this.writeBlock(
            pos,
            parts.length === 1 ? row : row.slice(part * share, (part + 1) * share),
          );
        });
      }
    }
  }

  private writeBlock(pos: BlockPos, row: SlotRow): void {
    const world = this.host.world;
    if (world === undefined) return;
    const data: JsonObject = { ...(world.blockEntity(pos) ?? {}) };
    const before = JSON.stringify(containerItems(data));
    writeItems(
      data,
      row.flatMap((stack, slot) => (stack === null ? [] : [{ slot, stack }])),
    );
    if (JSON.stringify(containerItems(data)) === before) return;
    world.setBlockEntity(pos, data);
    this.host.dataChanged?.(pos);
  }

  private rules(working: Working): SlotRules {
    const maxStack = (item: string): number => this.maxStack(item);
    if (working.kind === 'cooker') {
      // A cooker's output takes nothing by hand.
      return { maxStack, accepts: (slot) => slot !== 2 };
    }
    if (working.kind === 'bag') {
      // A bag never goes into itself.
      return { maxStack, accepts: (_slot, stack) => stack.id !== working.item };
    }
    return { maxStack, accepts: () => true };
  }

  private readonly hotbarRules: SlotRules = {
    maxStack: (item) => this.maxStack(item),
    accepts: () => true,
  };

  private maxStack(item: string): number {
    return Math.max(1, this.host.stackSize?.(item) ?? AIR_STACK_SIZE);
  }

  // --- clicks -----------------------------------------------------------------------------

  private click(
    working: Working,
    where: 'screen' | 'hotbar',
    slot: number,
    button: 'left' | 'right',
  ): void {
    const onScreen = where === 'screen';
    const row = onScreen ? this.rowOf(working) : this.hotbar();
    if (slot < 0 || slot >= row.length) return;
    const rules = onScreen ? this.rules(working) : this.hotbarRules;
    this.carriedNow =
      button === 'left'
        ? leftClick(row, slot, this.carriedNow, rules)
        : rightClick(row, slot, this.carriedNow, rules);
    if (onScreen) this.setRow(working, row);
    else this.setHotbar(row);
  }

  private quickMove(working: Working, where: 'screen' | 'hotbar', slot: number): void {
    const row = this.rowOf(working);
    const hotbar = this.hotbar();
    if (where === 'screen') {
      const stack = row[slot] ?? null;
      if (stack === null) return;
      const held = working.kind === 'bag' ? working.held : undefined;
      const order = lastFirst(hotbar.length).filter((index) => index !== held);
      row[slot] = moveInto(stack, hotbar, order, this.hotbarRules);
      this.setHotbar(hotbar);
      this.setRow(working, row);
      return;
    }
    const stack = hotbar[slot] ?? null;
    if (stack === null) return;
    let order: number[];
    if (working.kind === 'crafting') {
      // The game sends the hotbar's items to the main inventory, which Try it does not have.
      return;
    }
    if (working.kind === 'cooker') {
      const cooks =
        cookingRecipeFor(working.cooker, stack, this.book, this.members()) !== undefined;
      const burns = working.cooker.power === 'fuel' && this.fuelOf(stack.id) !== undefined;
      order = cooks ? [0] : burns ? [1] : [];
    } else {
      order = firstFirst(row.length);
    }
    if (order.length === 0) return;
    hotbar[slot] = moveInto(stack, row, order, this.rules(working));
    this.setRow(working, row);
    this.setHotbar(hotbar);
  }

  private giveBack(stack: ItemStack): void {
    const inventory = this.host.inventory?.();
    const left = inventory?.give(stack.id, stack.count, stack.components) ?? stack.count;
    if (left > 0) {
      this.host.log.onlyInMinecraft(
        `${left} ${this.name(stack.id)} that did not fit in your hotbar dropping at your feet`,
      );
    }
  }

  private name(item: string): string {
    return this.host.itemName?.(item) ?? item;
  }

  private sayOnce(what: string): void {
    if (this.said.has(what)) return;
    this.said.add(what);
    this.host.log.onlyInMinecraft(what);
  }

  // --- crafting ---------------------------------------------------------------------------

  private members(): ItemTagMembers {
    const files = this.host.files?.() ?? new Map();
    const data = this.host.vanillaData?.();
    const known = this.membersNow;
    if (known !== null && known.files === files && known.data === data) return known.members;
    const project = filesLookup(files);
    const lookup = data === undefined ? project : layeredLookup(project, data);
    const tagsFolder = this.host.target?.().folders.data.tags ?? 'tags';
    const resolve = createTagResolver(lookup, { tagsFolder });
    const cache = new Map<string, ReadonlySet<string>>();
    const members: ItemTagMembers = (tag) => {
      let set = cache.get(tag);
      if (set === undefined) {
        set = new Set(resolve('item', tag).members.map((member) => member.id));
        cache.set(tag, set);
      }
      return set;
    };
    this.membersNow = { files, data, members };
    return members;
  }

  private match(): CraftMatch | undefined {
    const target = this.host.target?.();
    const fuel = this.host.stateFacts?.().facts?.fuel;
    return matchCrafting({ width: 3, height: 3, cells: this.grid }, this.book, {
      members: this.members(),
      dyeColour: (item) => {
        const match = /^minecraft:(.+)_dye$/.exec(item);
        const hex = match === null ? undefined : target?.dyes?.[match[1] as string];
        return hex === undefined ? undefined : Number.parseInt(hex.slice(1), 16);
      },
      remainderOf: (item) => remainderByRule(item, fuel),
    });
  }

  private craftNote(match: CraftMatch | undefined): string | undefined {
    if (match !== undefined) return undefined;
    if (this.grid.every((stack) => stack === null)) {
      return this.vanilla === 'waiting'
        ? WAITING_WORDS
        : this.vanilla === 'none'
          ? NO_VANILLA_WORDS
          : undefined;
    }
    const special = specialFor(
      { width: 3, height: 3, cells: this.grid },
      this.book,
      this.members(),
    );
    if (special !== undefined) {
      const words = `${SPECIAL_WORDS} (${special.id})`;
      this.sayOnce(`crafting ${special.id}: made in Minecraft's own code`);
      return words;
    }
    return this.vanilla === 'waiting' ? WAITING_WORDS : undefined;
  }

  private takeResult(shift: boolean): void {
    let crafted = 0;
    let made: ItemStack | null = null;
    for (let guard = 0; guard < 64 * 9; guard += 1) {
      const match = this.match();
      if (match === undefined) break;
      const result = match.result;
      if (shift) {
        const hotbar = this.hotbar();
        const left = moveInto(result, hotbar, lastFirst(hotbar.length), this.hotbarRules);
        if (left !== null) break;
        this.setHotbar(hotbar);
      } else {
        const carried = this.carriedNow;
        if (carried !== null) {
          if (!sameKind(carried, result)) break;
          if (carried.count + result.count > this.maxStack(result.id)) break;
        }
        this.carriedNow =
          carried === null ? result : { ...carried, count: carried.count + result.count };
      }
      this.consume(match);
      crafted += result.count;
      made = result;
      if (!shift) break;
    }
    if (made === null || crafted === 0) return;
    this.host.log.info(`You crafted ${crafted} ${this.name(made.id)}.`);
    this.host.scriptEvent?.('item.crafted', {
      player: { $entity: { kind: 'player' } },
      item: { $item: { id: made.id, count: crafted } },
    });
  }

  private consume(match: CraftMatch): void {
    for (let i = 0; i < this.grid.length; i += 1) {
      const stack = this.grid[i];
      if (stack === null || stack === undefined) continue;
      const left = stack.count - 1;
      this.grid[i] = left > 0 ? { ...stack, count: left } : null;
      const remainder = match.remainders[i] ?? null;
      if (remainder === null) continue;
      if (this.grid[i] === null) this.grid[i] = remainder;
      else this.giveBack(remainder);
    }
  }

  // --- cooking ----------------------------------------------------------------------------

  private machines(): Map<string, Cooker> {
    const files = this.host.files?.() ?? new Map();
    if (this.machinesNow?.files === files) return this.machinesNow.machines;
    const machines = new Map<string, Cooker>();
    for (const path of files.keys()) {
      const match = /^msm\/([a-z0-9_.-]+)\/block\/(.+)\.json$/.exec(path);
      if (match === null) continue;
      const definition = readJsonFile(files, path);
      const components =
        isRecord(definition) && isRecord(definition.components) ? definition.components : {};
      const machine = components['msm:machine'];
      if (!isRecord(machine)) continue;
      const id = `${match[1]}:${match[2]}`;
      machines.set(id, machineCooker(id, machine));
    }
    this.machinesNow = { files, machines };
    return machines;
  }

  private cookerOf(block: string): Cooker | undefined {
    return vanillaCooker(block) ?? this.machines().get(block);
  }

  private containerSlots(block: string): number {
    const files = this.host.files?.() ?? new Map();
    const colon = block.indexOf(':');
    const spec = screenOf(
      readJsonFile(files, `msm/${block.slice(0, colon)}/block/${block.slice(colon + 1)}.json`),
    );
    if (spec?.kind === 'container') return spec.rows * spec.columns;
    return containerSize(block);
  }

  private fuelOf(
    item: string,
  ): { readonly ticks: number; readonly remainder?: string } | undefined {
    const fuel = this.host.stateFacts?.().facts?.fuel;
    if (fuel === undefined) {
      this.sayOnce(
        'burning fuel in a furnace or machine (the fuel facts for this version are not loaded)',
      );
      return undefined;
    }
    return fuel[item];
  }

  private cookNote(cooker: Cooker): string | undefined {
    const vanillaTypes = cooker.types.some((type) => type.startsWith('minecraft:'));
    if (!vanillaTypes) return undefined;
    return this.vanilla === 'waiting'
      ? WAITING_WORDS
      : this.vanilla === 'none'
        ? NO_VANILLA_WORDS
        : undefined;
  }

  private isLit(pos: BlockPos): boolean {
    return this.host.world?.get(pos)?.properties.lit === 'true';
  }

  private cook(pos: BlockPos, cooker: Cooker, data: JsonObject): void {
    const world = this.host.world;
    if (world === undefined) return;
    const items = containerItems(data);
    const at = (slot: number): ItemStack | null =>
      items.find((one) => one.slot === slot)?.stack ?? null;
    const state = {
      input: at(0),
      fuel: at(1),
      output: at(2),
      burn: dataNumber(data, COOK_KEYS.burn),
      burnTotal: dataNumber(data, COOK_KEYS.burnTotal),
      progress: dataNumber(data, COOK_KEYS.progress),
      total: dataNumber(data, COOK_KEYS.total),
    };
    if (state.input === null && state.burn === 0 && state.progress === 0) return;
    const step = cookTick(cooker, state, {
      book: this.book,
      members: this.members(),
      fuelOf: (item) => this.fuelOf(item),
      maxStack: (item) => this.maxStack(item),
      powered: cooker.power === 'redstone' ? (this.host.powered?.(pos) ?? false) : false,
    });
    const next = step.state;
    const counters: JsonObject = {
      [COOK_KEYS.burn]: next.burn,
      [COOK_KEYS.burnTotal]: next.burnTotal,
      [COOK_KEYS.progress]: next.progress,
      [COOK_KEYS.total]: next.total,
    };
    const updated: JsonObject = { ...data, ...counters };
    writeItems(
      updated,
      [next.input, next.fuel, next.output].flatMap((stack, slot) =>
        stack === null ? [] : [{ slot, stack }],
      ),
    );
    const itemsChanged =
      JSON.stringify(containerItems(updated)) !== JSON.stringify(containerItems(data));
    if (JSON.stringify(updated) !== JSON.stringify(data)) world.setBlockEntity(pos, updated);
    if (itemsChanged) this.host.dataChanged?.(pos);
    const block = world.get(pos);
    const lit = step.lit ? 'true' : 'false';
    if (block !== null && block.properties.lit !== undefined && block.properties.lit !== lit) {
      world.set(pos, { name: block.name, properties: { ...block.properties, lit } });
    }
    if (cooker.machine) {
      if (step.started) this.host.machineEvent?.(pos, cooker.block, 'on_start');
      if (step.made !== null) this.host.machineEvent?.(pos, cooker.block, 'on_finish');
    }
  }
}
