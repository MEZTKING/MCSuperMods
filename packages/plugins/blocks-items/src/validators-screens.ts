/**
 * `blocks-items.*` project validators of screens of a project's own and machines with more slots
 * (ADR 0142 D2, D3). They read the element data, the target's client facts (`target.client`,
 * plugin API 1.39.0; the player inventory's place is skipped without them) and nothing else.
 * A slot's problem is reported on the screen at the slot (`/slots/<n>`), so the Screen Studio
 * shows it beside the slot; a problem of the choice of screen on the block's `screen` field.
 *
 * - `blocks-items.screen-unknown` (error): a container's or machine's `screen` names no
 *   `msm:screen` of the project; the runtime opens nothing of its own.
 * - `blocks-items.screen-on-holder` (error): `screen` on a container of the `none` layout, which
 *   has no screen to replace.
 * - `blocks-items.machine-slots-need-screen` (error): a machine with more than one input or
 *   output and no `screen`; the furnace screen has three slots.
 * - `blocks-items.screen-outside` (warning): a slot's 16 by 16 item area, a bar's, a label's or
 *   the title's place, or the player's inventory, lies outside the background.
 * - `blocks-items.screen-slot-duplicate` (error): two slots of one screen on one index.
 * - `blocks-items.screen-slot-past-block` (error): a slot index past the slots of a block that
 *   names the screen (a container's rows of nine, a hopper's five, a machine's inputs, fuel and
 *   outputs).
 * - `blocks-items.screen-fuel-without-fuel` (error): a `fuel` slot or bar on a screen a
 *   container, or a machine that burns no fuel, names.
 * - `blocks-items.screen-output-on-container` (error): an `output` slot on a screen a container
 *   names; nothing could be put in it.
 * - `blocks-items.screen-slot-role-mismatch` (warning): on a machine's screen, a slot whose role
 *   is not what its index is in the machine (inputs first, then fuel, then outputs), so it takes
 *   items it should not, or none.
 * - `blocks-items.screen-bar-on-container` (warning): a bar on a screen a container names; a
 *   container has no progress or fuel to show.
 * - `blocks-items.screen-unused` (warning): a screen no container or machine names.
 * - `blocks-items.machine-recipe-too-many-inputs` (error): a machine recipe with more
 *   `ingredients` than the machine has inputs, so it can never be made.
 * - `blocks-items.machine-recipe-more-results-than-outputs` (info): a machine recipe with more
 *   `results` than the machine has outputs; a byproduct that does not fit is lost.
 *
 * A missing background or bar picture is the schema's `schema.unknown-id` (both are texture
 * ids) and is not reported again. The vanilla pack export adds `blocks-items.screen-needs-jar`
 * through {@link screenNeedsJarProblems}.
 */
import type {
  Element,
  Json,
  JsonObject,
  Problem,
  ProjectValidator,
  TargetFacts,
} from '@msm/plugin-api';
import { BLOCK_KIND } from './kinds';
import { SCREEN_KIND } from './kinds/screen';
import { machineRecipeEntries } from './lowering/machine-recipes';
import { isRecord } from './lowering/paths';
import {
  blockSlotCount,
  DEFAULT_INVENTORY_ABOVE_BOTTOM,
  DEFAULT_INVENTORY_LEFT,
  DEFAULT_SCREEN_SIZE,
  DEFAULT_SCREEN_TITLE,
  machineSlotRoles,
  SCREEN_ITEM_AREA,
} from './lowering/screen';
import { CONTAINER_COMPONENT, containerOf, MACHINE_COMPONENT, machineOf } from './lowering/types';

/** Every code the screen validators report. */
export const SCREEN_PROBLEM_CODES = Object.freeze([
  'blocks-items.screen-unknown',
  'blocks-items.screen-on-holder',
  'blocks-items.machine-slots-need-screen',
  'blocks-items.screen-outside',
  'blocks-items.screen-slot-duplicate',
  'blocks-items.screen-slot-past-block',
  'blocks-items.screen-fuel-without-fuel',
  'blocks-items.screen-output-on-container',
  'blocks-items.screen-slot-role-mismatch',
  'blocks-items.screen-bar-on-container',
  'blocks-items.screen-unused',
  'blocks-items.machine-recipe-too-many-inputs',
  'blocks-items.machine-recipe-more-results-than-outputs',
] as const);

/** The code of the vanilla pack export's note about screens (ADR 0142 D2). */
export const SCREEN_NEEDS_JAR_CODE = 'blocks-items.screen-needs-jar';

const token = (key: string): string => key.replaceAll('~', '~0').replaceAll('/', '~1');
const pointer = (...keys: (string | number)[]): string =>
  keys.map((key) => `/${token(String(key))}`).join('');
const dataOf = (element: Element): JsonObject => (isRecord(element.data) ? element.data : {});
const record = (value: Json | undefined): JsonObject | undefined =>
  isRecord(value) ? value : undefined;
const int = (value: Json | undefined): number | undefined =>
  typeof value === 'number' && Number.isInteger(value) ? value : undefined;

/** A block that names a screen, with the component it names it from. */
interface ScreenUser {
  element: Element;
  data: JsonObject;
  componentId: typeof CONTAINER_COMPONENT | typeof MACHINE_COMPONENT;
  component: JsonObject;
  screen: string;
}

/** The blocks whose container or machine has a `screen` (a machine wins, as in the runtime). */
function screenUsers(elements: readonly Element[]): ScreenUser[] {
  return elements.flatMap((element): ScreenUser[] => {
    if (element.kind !== BLOCK_KIND) return [];
    const data = dataOf(element);
    const machine = machineOf(data);
    const container = containerOf(data);
    const componentId = machine !== undefined ? MACHINE_COMPONENT : CONTAINER_COMPONENT;
    const component = machine ?? container;
    const screen = component?.screen;
    if (component === undefined || typeof screen !== 'string' || screen.length === 0) return [];
    return [{ element, data, componentId, component, screen }];
  });
}

/** One slot of a screen with its place in the list. */
interface Slot {
  index: number;
  at: number;
  role: string | undefined;
  x: number | undefined;
  y: number | undefined;
}

const listOf = (data: JsonObject, field: string): { value: JsonObject; at: number }[] => {
  const list = data[field];
  if (!Array.isArray(list)) return [];
  return list.flatMap((value, at) => (isRecord(value) ? [{ value, at }] : []));
};

function slotsOf(data: JsonObject): Slot[] {
  return listOf(data, 'slots').flatMap(({ value, at }): Slot[] => {
    const index = int(value.index);
    if (index === undefined) return [];
    return [
      {
        index,
        at,
        role: typeof value.role === 'string' ? value.role : undefined,
        x: int(value.x),
        y: int(value.y),
      },
    ];
  });
}

/** The background's size: `size`, else 176 by 166. */
function sizeOf(data: JsonObject): { width: number; height: number } {
  const size = record(data.size);
  return {
    width: int(size?.width) ?? DEFAULT_SCREEN_SIZE.width,
    height: int(size?.height) ?? DEFAULT_SCREEN_SIZE.height,
  };
}

const blockName = (element: Element): string => {
  const name = dataOf(element).display_name;
  return typeof name === 'string' && name.length > 0 ? name : element.id;
};

// ---------------------------------------------------------------------------------------------
// The blocks' side (ADR 0142 D2, D3)

function blockChecks(users: readonly ScreenUser[], screenIds: ReadonlySet<string>): Problem[] {
  const problems: Problem[] = [];
  for (const { element, componentId, component, screen } of users) {
    const path = pointer('components', componentId, 'screen');
    if (componentId === CONTAINER_COMPONENT && component.layout === 'none') {
      problems.push({
        severity: 'error',
        code: 'blocks-items.screen-on-holder',
        elementId: element.id,
        elementKind: element.kind,
        path,
        message:
          'This container has no screen (its layout is "none"), so it cannot use a screen of its own. Pick another layout, or remove the screen.',
      });
      continue;
    }
    if (screenIds.has(screen)) continue;
    problems.push({
      severity: 'error',
      code: 'blocks-items.screen-unknown',
      elementId: element.id,
      elementKind: element.kind,
      path,
      message: `Screen "${screen}" is not in the project, so the block has no screen to open. Make the screen, or pick an existing one.`,
    });
  }
  return problems;
}

function machineSlotsNeedScreen(elements: readonly Element[]): Problem[] {
  const problems: Problem[] = [];
  for (const element of elements) {
    if (element.kind !== BLOCK_KIND) continue;
    const machine = machineOf(dataOf(element));
    const slots = record(machine?.slots);
    if (machine === undefined || slots === undefined) continue;
    if (typeof machine.screen === 'string' && machine.screen.length > 0) continue;
    const inputs = int(slots.inputs) ?? 1;
    const outputs = int(slots.outputs) ?? 1;
    if (inputs <= 1 && outputs <= 1) continue;
    problems.push({
      severity: 'error',
      code: 'blocks-items.machine-slots-need-screen',
      elementId: element.id,
      elementKind: element.kind,
      path: pointer('components', MACHINE_COMPONENT, 'slots'),
      message: `This machine has ${String(inputs)} input${inputs === 1 ? '' : 's'} and ${String(outputs)} output${outputs === 1 ? '' : 's'}, but the furnace screen shows only one of each. Give it a screen of its own, or keep one input and one output.`,
    });
  }
  return problems;
}

function recipeSlots(elements: readonly Element[]): Problem[] {
  const problems: Problem[] = [];
  for (const element of elements) {
    if (element.kind !== BLOCK_KIND) continue;
    const data = dataOf(element);
    const machine = machineOf(data);
    if (machine === undefined) continue;
    const roles = machineSlotRoles(machine);
    const inputs = roles.filter((role) => role === 'input').length;
    const outputs = roles.filter((role) => role === 'output').length;
    machineRecipeEntries(data).forEach((entry, index) => {
      const ingredients = Array.isArray(entry.ingredients) ? entry.ingredients.length : 0;
      if (ingredients > inputs) {
        problems.push({
          severity: 'error',
          code: 'blocks-items.machine-recipe-too-many-inputs',
          elementId: element.id,
          elementKind: element.kind,
          path: pointer('recipes', index, 'ingredients'),
          message: `This recipe needs ${String(ingredients)} different inputs, but the machine has ${String(inputs)} input slot${inputs === 1 ? '' : 's'}, so it can never be made. Give the machine more inputs, or need fewer things.`,
        });
      }
      const results = Array.isArray(entry.results) ? entry.results.length : 0;
      if (results > outputs) {
        problems.push({
          severity: 'info',
          code: 'blocks-items.machine-recipe-more-results-than-outputs',
          elementId: element.id,
          elementKind: element.kind,
          path: pointer('recipes', index, 'results'),
          message: `This recipe makes ${String(results)} things, but the machine has ${String(outputs)} output slot${outputs === 1 ? '' : 's'}; an extra thing that does not fit is lost. Give the machine more outputs to keep them all.`,
        });
      }
    });
  }
  return problems;
}

// ---------------------------------------------------------------------------------------------
// The screen's own layout (ADR 0142 D2)

/** The size of the player's inventory with the hotbar, from the target's client facts. */
function inventoryExtent(target: TargetFacts): { width: number; height: number } | undefined {
  const facts = target.client?.screens;
  if (facts === undefined) return undefined;
  const grid = facts.playerInventory;
  const below = facts.hotbar.y - grid.y;
  return {
    width: (Math.max(grid.columns, facts.hotbar.columns) - 1) * facts.slotSize + SCREEN_ITEM_AREA,
    height: below + (facts.hotbar.rows - 1) * facts.slotSize + SCREEN_ITEM_AREA,
  };
}

function outside(screen: Element, target: TargetFacts): Problem[] {
  const data = dataOf(screen);
  const { width, height } = sizeOf(data);
  const problems: Problem[] = [];
  const report = (path: string, what: string) =>
    problems.push({
      severity: 'warning',
      code: 'blocks-items.screen-outside',
      elementId: screen.id,
      elementKind: screen.kind,
      path,
      message: `${what} lies outside the ${String(width)} by ${String(height)} background, so it is drawn off the picture. Move it inside, or make the background larger.`,
    });
  for (const slot of slotsOf(data)) {
    if (slot.x === undefined || slot.y === undefined) continue;
    if (slot.x + SCREEN_ITEM_AREA > width || slot.y + SCREEN_ITEM_AREA > height) {
      report(pointer('slots', slot.at), `Slot ${String(slot.index)}`);
    }
  }
  const pointWithin = (value: JsonObject) => {
    const x = int(value.x);
    const y = int(value.y);
    return x === undefined || y === undefined || (x < width && y < height);
  };
  for (const { value, at } of listOf(data, 'bars')) {
    if (!pointWithin(value)) report(pointer('bars', at), `Bar ${String(at + 1)}`);
  }
  for (const { value, at } of listOf(data, 'labels')) {
    if (!pointWithin(value)) report(pointer('labels', at), `Label ${String(at + 1)}`);
  }
  const title = record(data.title) ?? { ...DEFAULT_SCREEN_TITLE };
  if (!pointWithin(title)) report(pointer('title'), 'The title');
  const extent = inventoryExtent(target);
  if (extent !== undefined && data.player_inventory !== false) {
    const place = record(data.player_inventory);
    const x = place === undefined ? DEFAULT_INVENTORY_LEFT : int(place.x);
    const y = place === undefined ? height - DEFAULT_INVENTORY_ABOVE_BOTTOM : int(place.y);
    if (
      x !== undefined &&
      y !== undefined &&
      (x < 0 || y < 0 || x + extent.width > width || y + extent.height > height)
    ) {
      report(pointer('player_inventory'), "The player's inventory");
    }
  }
  return problems;
}

function duplicateSlots(screen: Element): Problem[] {
  const seen = new Set<number>();
  const problems: Problem[] = [];
  for (const slot of slotsOf(dataOf(screen))) {
    if (seen.has(slot.index)) {
      problems.push({
        severity: 'error',
        code: 'blocks-items.screen-slot-duplicate',
        elementId: screen.id,
        elementKind: screen.kind,
        path: pointer('slots', slot.at, 'index'),
        message: `Two slots show the block's slot ${String(slot.index)}. Each slot of the block goes in one place; give this one another number.`,
      });
    }
    seen.add(slot.index);
  }
  return problems;
}

/** The checks of one screen against one block that names it. */
function againstBlock(screen: Element, user: ScreenUser): Problem[] {
  const data = dataOf(screen);
  const name = blockName(user.element);
  const machine = user.componentId === MACHINE_COMPONENT;
  const roles = machine ? machineSlotRoles(user.component) : undefined;
  const slotCount = blockSlotCount(user.data) ?? 0;
  const hasFuel = roles?.includes('fuel') === true;
  const problems: Problem[] = [];
  const push = (severity: Problem['severity'], code: string, path: string, message: string) =>
    problems.push({
      severity,
      code: `blocks-items.${code}`,
      elementId: screen.id,
      elementKind: screen.kind,
      path,
      message,
    });
  for (const slot of slotsOf(data)) {
    const path = pointer('slots', slot.at);
    if (slot.index >= slotCount) {
      push(
        'error',
        'screen-slot-past-block',
        `${path}/index`,
        `Slot ${String(slot.index)} is past the slots of "${name}", which has ${String(slotCount)} (0 to ${String(slotCount - 1)}). Pick a slot the block has.`,
      );
      continue;
    }
    if (slot.role === 'fuel' && !hasFuel) {
      push(
        'error',
        'screen-fuel-without-fuel',
        `${path}/role`,
        `"${name}" burns no fuel, so a fuel slot would never be used. Make it ${machine ? 'an input or output slot' : 'a storage slot'}, or power the machine with fuel.`,
      );
      continue;
    }
    if (!machine && slot.role === 'output') {
      push(
        'error',
        'screen-output-on-container',
        `${path}/role`,
        `"${name}" is a container, so nothing would ever come out of an output slot. Make it a storage slot.`,
      );
      continue;
    }
    const expected = roles?.[slot.index];
    if (expected !== undefined && slot.role !== undefined && slot.role !== expected) {
      push(
        'warning',
        'screen-slot-role-mismatch',
        `${path}/role`,
        `Slot ${String(slot.index)} of the machine "${name}" is its ${expected} slot, but this screen shows it as ${slot.role === 'input' || slot.role === 'output' ? 'an' : 'a'} ${slot.role} slot. Make the role ${expected}.`,
      );
    }
  }
  for (const { value, at } of listOf(data, 'bars')) {
    if (!machine) {
      push(
        'warning',
        'screen-bar-on-container',
        pointer('bars', at),
        `"${name}" is a container, which has no progress or fuel to show, so this bar stays empty. Remove the bar, or use the screen for a machine.`,
      );
    } else if (value.source === 'fuel' && !hasFuel) {
      push(
        'error',
        'screen-fuel-without-fuel',
        pointer('bars', at, 'source'),
        `"${name}" burns no fuel, so a fuel bar stays empty. Show its progress instead, or power the machine with fuel.`,
      );
    }
  }
  return problems;
}

function screenChecks(
  elements: readonly Element[],
  users: readonly ScreenUser[],
  target: TargetFacts,
): Problem[] {
  const problems: Problem[] = [];
  const seen = new Set<string>();
  for (const screen of elements) {
    if (screen.kind !== SCREEN_KIND) continue;
    problems.push(...outside(screen, target), ...duplicateSlots(screen));
    const named = users.filter((user) => user.screen === screen.id);
    if (named.length === 0) {
      problems.push({
        severity: 'warning',
        code: 'blocks-items.screen-unused',
        elementId: screen.id,
        elementKind: screen.kind,
        message:
          'No container or machine uses this screen, so players never see it. Pick it as the screen of a container or machine block.',
      });
    }
    for (const user of named) {
      if (user.componentId === CONTAINER_COMPONENT && user.component.layout === 'none') continue;
      for (const problem of againstBlock(screen, user)) {
        const key = `${problem.code}|${problem.path ?? ''}|${problem.message}`;
        if (seen.has(key)) continue;
        seen.add(key);
        problems.push(problem);
      }
    }
  }
  return problems;
}

// ---------------------------------------------------------------------------------------------

/**
 * The notes of a vanilla pack export of a project with screens (ADR 0142 D2): one
 * `blocks-items.screen-needs-jar` info per `msm:screen`. A vanilla pack cannot add a screen, so
 * the packs leave its layout out and its blocks open their vanilla screen; the background and
 * bar pictures stay in the resource pack. Pure; the elements' order is kept.
 *
 * @param elements - The project's elements.
 */
export function screenNeedsJarProblems(elements: readonly Element[]): Problem[] {
  return elements
    .filter((element) => element.kind === SCREEN_KIND)
    .map((element) => ({
      severity: 'info' as const,
      code: SCREEN_NEEDS_JAR_CODE,
      elementId: element.id,
      elementKind: element.kind,
      message: `The screen ${element.id} works only in the Fabric mod jar: a vanilla pack cannot add a screen, so the vanilla packs leave it out and its blocks open their vanilla screen.`,
    }));
}

export const screenValidators: readonly ProjectValidator[] = Object.freeze([
  {
    id: 'msm.blocks-items.screens',
    kinds: [SCREEN_KIND, BLOCK_KIND],
    validate: ({ elements, target }) => {
      const users = screenUsers(elements);
      const screenIds = new Set(
        elements.filter((element) => element.kind === SCREEN_KIND).map((element) => element.id),
      );
      return [
        ...blockChecks(users, screenIds),
        ...machineSlotsNeedScreen(elements),
        ...recipeSlots(elements),
        ...screenChecks(elements, users, target),
      ];
    },
  },
] satisfies ProjectValidator[]);
