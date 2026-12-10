/**
 * The dispense behaviour Studio's model (ADR 0149 D4; B1212), pure: a behaviour's steps (the list
 * the dispenser tries in order), the behaviours an item can name (vanilla's from the target's
 * facts, the project's own), the project's items that name one, and what a dispenser does with it
 * before a few things in front, by the same decision Try it plays (`@msm/sim` `decideDispense`).
 *
 * @packageDocumentation
 */

import type { DispenseBehaviourFacts, Element, Json, JsonObject, Project } from '@msm/plugin-api';
import {
  type DispenseEntry,
  type DispenseFront,
  decideDispense,
  dispenseEntries,
  dispenseTypeWords,
  PLAYED_DISPENSE_TYPES,
} from '@msm/sim';

/** The kind of a dispense behaviour (`@msm/plugin-datapack`). */
export const DISPENSE_KIND = 'minecraft:dispense_behavior';

/** The `msm:components` key an item names its behaviour under. */
export const dispenseComponentKey = (facts: DispenseBehaviourFacts | undefined): string =>
  `minecraft:${facts?.component ?? 'dispense_behavior'}`;

/** A behaviour's steps, in the order the dispenser tries them. */
export function stepsOf(data: Json): DispenseEntry[] {
  return dispenseEntries(data);
}

/** The data of `steps`, as the game reads it (`[{ type, ...settings }]`). */
export function dataOf(steps: readonly DispenseEntry[]): Json {
  return steps.map((step) => ({ type: `minecraft:${step.type}`, ...step.settings }));
}

/** The default settings of a new step of `type` (what the game needs). */
export function newStep(type: string): DispenseEntry {
  if (type === 'shoot_projectile') {
    return {
      type,
      settings: { scale: 0.7, offset: [0, 0.1, 0], uncertainty: 6, power: 1.1 },
    };
  }
  if (type === 'transform_block') {
    return { type, settings: { transformer: 'minecraft:honeycomb' } };
  }
  return { type, settings: {} };
}

/** "Scoops up the water or lava in front, or else drops the item." */
export function stepsWords(steps: readonly DispenseEntry[]): string {
  if (steps.length === 0) return 'Does nothing.';
  const words = steps.map((step) => dispenseTypeWords(step.type));
  const first = words[0] as string;
  const text = [first.charAt(0).toUpperCase() + first.slice(1), ...words.slice(1)].join(
    ', or else ',
  );
  return `${text}.`;
}

/** A behaviour an item can name. */
export interface BehaviourChoice {
  readonly id: string;
  /** Its name and what it does, in words. */
  readonly words: string;
  readonly own: boolean;
}

const nameWords = (id: string): string => {
  const bare = id.slice(id.indexOf(':') + 1).replace(/[_/]+/g, ' ');
  return bare.charAt(0).toUpperCase() + bare.slice(1);
};

/** Every element of `kind`, in project order. */
function elementsOf(project: Project, kind: string): Element[] {
  return project.namespaces.flatMap((namespace) =>
    namespace.elements.filter((element) => element.kind === kind),
  );
}

/** The behaviours an item can name: the project's first, then vanilla's (but the dropper's). */
export function behaviourChoices(
  project: Project,
  facts: DispenseBehaviourFacts | undefined,
): BehaviourChoice[] {
  const own = elementsOf(project, DISPENSE_KIND).map((element) => ({
    id: element.id as string,
    words: `${nameWords(element.id)}: ${stepsWords(stepsOf(element.data)).toLowerCase()}`,
    own: true,
  }));
  const ownIds = new Set(own.map((choice) => choice.id));
  const vanilla = (facts?.vanilla ?? [])
    .filter((one) => one.id !== facts?.dropper && !ownIds.has(`minecraft:${one.id}`))
    .map((one) => ({
      id: `minecraft:${one.id}`,
      words: `As ${nameWords(one.id).toLowerCase()} items do: ${stepsWords(
        one.types.map((type) => ({ type, settings: {} })),
      ).toLowerCase()}`,
      own: false,
    }));
  return [...own, ...vanilla];
}

const isRecord = (value: Json | undefined): value is JsonObject =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

/** The `dispense_behavior` setting of an item's data, or `undefined`. */
export function itemSetting(data: Json, key: string): Json | undefined {
  const components = isRecord(data) ? data.components : undefined;
  const passthrough = isRecord(components) ? components['msm:components'] : undefined;
  if (!isRecord(passthrough)) return undefined;
  return passthrough[key] ?? passthrough[key.slice(key.indexOf(':') + 1)];
}

/** The project's items that name the behaviour `id`, sorted. */
export function itemsUsing(project: Project, id: string, key: string): string[] {
  return elementsOf(project, 'msm:item')
    .filter((element) => itemSetting(element.data, key) === id)
    .map((element) => element.id as string)
    .sort();
}

/** A sample vanilla item for the first step the preview plays, so the outcomes read naturally. */
const SAMPLE_ITEMS: Readonly<Record<string, string>> = {
  fill_bucket: 'minecraft:bucket',
  empty_bucket: 'minecraft:water_bucket',
  fill_bottle: 'minecraft:glass_bottle',
  ignite: 'minecraft:flint_and_steel',
  spawn_tnt: 'minecraft:tnt',
  shoot_projectile: 'minecraft:arrow',
  place_block: 'minecraft:stone',
};

/** The item the preview puts in the dispenser: the first played step's sample, else stone. */
export function sampleItem(steps: readonly DispenseEntry[]): string {
  for (const step of steps) {
    const sample = SAMPLE_ITEMS[step.type];
    if (sample !== undefined) return sample;
  }
  return 'minecraft:stone';
}

/** One thing that can stand in front of the dispenser in the preview. */
export interface Situation {
  readonly key: string;
  readonly words: string;
  readonly front: DispenseFront;
}

const AIR: DispenseFront = { block: undefined, properties: {}, container: false, mob: false };

/** What the preview puts in front of the dispenser, one at a time. */
export const SITUATIONS: readonly Situation[] = [
  { key: 'air', words: 'Nothing in front', front: AIR },
  {
    key: 'water',
    words: 'Water in front',
    front: { ...AIR, block: 'minecraft:water', properties: { level: '0' } },
  },
  {
    key: 'lava',
    words: 'Lava in front',
    front: { ...AIR, block: 'minecraft:lava', properties: { level: '0' } },
  },
  {
    key: 'chest',
    words: 'A chest in front',
    front: { ...AIR, block: 'minecraft:chest', container: true },
  },
  { key: 'tnt', words: 'TNT in front', front: { ...AIR, block: 'minecraft:tnt' } },
  { key: 'mob', words: 'A mob in front', front: { ...AIR, mob: true } },
  { key: 'stone', words: 'A block in front', front: { ...AIR, block: 'minecraft:stone' } },
];

/** What happens in one situation. */
export interface Outcome {
  readonly situation: Situation;
  /** The words of what the dispenser does. */
  readonly words: string;
  /** Which step does it (0-based), or `undefined` when none can. */
  readonly step?: number;
  /** Whether Try it plays it (`false`: it happens only in Minecraft, and Try it says so). */
  readonly played: boolean;
}

/** What the dispenser does with `item` in each situation. */
export function outcomes(steps: readonly DispenseEntry[], item: string): Outcome[] {
  const behaviour = { own: true, entries: steps };
  return SITUATIONS.map((situation) => {
    const decision = decideDispense(behaviour, item, situation.front);
    if (decision.kind === 'nothing') {
      return { situation, words: 'Nothing happens: it clicks.', played: true };
    }
    const words = dispenseTypeWords(decision.entry.type);
    return {
      situation,
      words: `${words.charAt(0).toUpperCase()}${words.slice(1)}.`,
      step: decision.index,
      played: decision.kind === 'act',
    };
  });
}

/** Whether Try it plays a step of this type (the rest it says). */
export const playedInTryIt = (type: string): boolean => PLAYED_DISPENSE_TYPES.includes(type);
