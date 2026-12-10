/**
 * `blocks-items.*` validators of item settings that name a data pack's entries (ADR 0149 D4, and
 * B1211's finding on repair tags). They read the element data, the target's facts and the
 * registry ids:
 *
 * - `blocks-items.dispense-not-in-version` (error): an item (or a block's item) whose
 *   `msm:components` sets `dispense_behavior` (**When a dispenser uses it**) on a target whose game
 *   has no dispense behaviours (`items.dispenseBehaviours` absent): the game does not know the
 *   component and the runtime leaves it out.
 * - `blocks-items.dispense-behavior-unknown` (error): the setting names a dispense behaviour that
 *   neither vanilla nor the project has, or lists an entry of a type the target does not have; the
 *   game would stop loading the item's data.
 * - `blocks-items.repair-tag-unknown` (error): a custom tool or armour material's `repair_items`
 *   names an item tag that neither vanilla nor the project has. Since Minecraft resolves a repair
 *   tag when the data packs load, a tag that is not there stops the world from loading on a target
 *   that does so (B1211). Skipped when the registry has no item tags.
 */
import type {
  Element,
  Json,
  JsonObject,
  Problem,
  ProjectValidator,
  TargetFacts,
  ValidationRegistry,
} from '@msm/plugin-api';
import { BLOCK_KIND, ITEM_KIND } from './kinds';
import { isRecord } from './lowering/paths';

/** Every code these validators report. */
export const ITEM_DATA_PROBLEM_CODES: readonly string[] = Object.freeze([
  'blocks-items.dispense-not-in-version',
  'blocks-items.dispense-behavior-unknown',
  'blocks-items.repair-tag-unknown',
]);

/** The kind of a project's dispense behaviours (`@msm/plugin-datapack`). */
const DISPENSE_KIND = 'minecraft:dispense_behavior';

const token = (key: string): string => key.replaceAll('~', '~0').replaceAll('/', '~1');
const pointer = (...keys: (string | number)[]): string =>
  keys.map((key) => `/${token(String(key))}`).join('');
const record = (value: Json | undefined): JsonObject | undefined =>
  isRecord(value) ? value : undefined;
const namespaced = (id: string): string => (id.includes(':') ? id : `minecraft:${id}`);

/** An element's item settings: an item's own, or a block's `item`, with the pointer to them. */
function itemSettings(element: Element): { at: string[]; data: JsonObject } | undefined {
  const data = record(element.data as Json);
  if (data === undefined) return undefined;
  if (element.kind === ITEM_KIND) return { at: [], data };
  const item = element.kind === BLOCK_KIND ? record(data.item) : undefined;
  return item === undefined ? undefined : { at: ['item'], data: item };
}

/** The `msm:components` key that sets the dispense behaviour component, if any. */
function dispenseKey(passthrough: JsonObject, component: string): string | undefined {
  return [`minecraft:${component}`, component].find((key) => passthrough[key] !== undefined);
}

function dispenseProblems(
  elements: readonly Element[],
  target: TargetFacts,
  registry: ValidationRegistry,
): Problem[] {
  const facts = target.items?.dispenseBehaviours;
  const component = facts?.component ?? 'dispense_behavior';
  const projectBehaviours = new Set(
    elements.filter((element) => element.kind === DISPENSE_KIND).map((element) => element.id),
  );
  const vanilla = new Set(facts?.vanilla.map((one) => `minecraft:${one.id}`));
  const types = new Set(facts?.types.map((type) => `minecraft:${type.id}`));
  const known = (id: string): boolean =>
    projectBehaviours.has(id as Element['id']) ||
    vanilla.has(id) ||
    registry.has('dispense_behavior', id);
  const problems: Problem[] = [];
  for (const element of elements) {
    const settings = itemSettings(element);
    const passthrough = record(record(settings?.data.components)?.['msm:components']);
    if (settings === undefined || passthrough === undefined) continue;
    const key = dispenseKey(passthrough, component);
    if (key === undefined) continue;
    const path = pointer(...settings.at, 'components', 'msm:components', key);
    if (facts === undefined) {
      problems.push({
        severity: 'error',
        code: 'blocks-items.dispense-not-in-version',
        elementId: element.id,
        elementKind: element.kind,
        path,
        message: `Minecraft ${target.mcVersion} has no dispense behaviours, so "When a dispenser uses it" does nothing here and the item is made without it. Move your mod to a newer Minecraft with File, Move to another Minecraft version… to use it, or remove the setting.`,
      });
      continue;
    }
    const value = passthrough[key];
    if (typeof value === 'string') {
      const id = namespaced(value);
      if (!known(id)) {
        problems.push({
          severity: 'error',
          code: 'blocks-items.dispense-behavior-unknown',
          elementId: element.id,
          elementKind: element.kind,
          path,
          message: `There is no dispense behaviour "${value}", in Minecraft or in this project, so Minecraft would not load the item. Pick one that exists, or make it (Add, Dispensers).`,
        });
      }
      continue;
    }
    if (!Array.isArray(value)) continue;
    value.forEach((entry, index) => {
      const type = record(entry)?.type;
      if (typeof type !== 'string' || types.has(namespaced(type))) return;
      problems.push({
        severity: 'error',
        code: 'blocks-items.dispense-behavior-unknown',
        elementId: element.id,
        elementKind: element.kind,
        path: pointer(...settings.at, 'components', 'msm:components', key, index, 'type'),
        message: `A dispenser cannot do "${type}" in Minecraft ${target.mcVersion}, so Minecraft would not load the item. Pick one of the things a dispenser does.`,
      });
    });
  }
  return problems;
}

/** Where a custom material's `repair_items` sits: the tool's tier and the armour's material. */
const MATERIAL_PLACES: readonly (readonly [string, string])[] = [
  ['msm:tool', 'tier'],
  ['msm:armor', 'material'],
];

function repairTagProblems(elements: readonly Element[], registry: ValidationRegistry): Problem[] {
  if (registry.ids('tag/item').length === 0) return [];
  const problems: Problem[] = [];
  for (const element of elements) {
    if (element.kind !== ITEM_KIND) continue;
    const components = record(record(element.data as Json)?.components);
    for (const [component, field] of MATERIAL_PLACES) {
      const material = record(record(components?.[component])?.[field]);
      const tag = material?.repair_items;
      if (typeof tag !== 'string' || !tag.startsWith('#')) continue;
      if (registry.has('tag/item', namespaced(tag.slice(1)))) continue;
      problems.push({
        severity: 'error',
        code: 'blocks-items.repair-tag-unknown',
        elementId: element.id,
        elementKind: element.kind,
        path: pointer('components', component, field, 'repair_items'),
        message: `No pack has the item tag "${tag}", so nothing repairs this on an anvil, and newer versions of Minecraft refuse to load the world. Make the tag (Add, Item tag) or name one that exists.`,
      });
    }
  }
  return problems;
}

export const itemDataValidators: readonly ProjectValidator[] = Object.freeze([
  {
    id: 'msm.blocks-items.dispense-behaviour',
    kinds: [ITEM_KIND, BLOCK_KIND, DISPENSE_KIND],
    validate: ({ elements, target, registry }) => dispenseProblems(elements, target, registry),
  },
  {
    id: 'msm.blocks-items.repair-tag',
    kinds: [ITEM_KIND, 'minecraft:tag/item'],
    validate: ({ elements, registry }) => repairTagProblems(elements, registry),
  },
]);
