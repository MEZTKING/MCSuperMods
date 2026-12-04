/**
 * A story's data read once (ADR 0132 D4; B742): `msm:story` as the lowering, the checks and the
 * app's Story Studio read it, every field with its default. Pure.
 */
import type { Json, JsonObject } from '@msm/plugin-api';
import { blockPos, bool, dataOf, isRecord, num, str } from '../shared-functions';

/** When a story starts (`start`). */
export type StoryStartKind = 'first_join' | 'game_start' | 'command';

/** What finishes a step (`when.type`). */
export type StoryWhenKind =
  | 'enters_area'
  | 'talks_to'
  | 'has_item'
  | 'defeats'
  | 'finishes_step'
  | 'given';

/** The six kinds of `when`, in the schema's order. */
export const STORY_WHEN_KINDS: readonly StoryWhenKind[] = Object.freeze([
  'enters_area',
  'talks_to',
  'has_item',
  'defeats',
  'finishes_step',
  'given',
]);

/** What happens when a step is finished (`does[].type`). */
export type StoryDoesKind =
  | 'say'
  | 'dialog'
  | 'give'
  | 'teleport'
  | 'start_timer'
  | 'place_building'
  | 'run_function'
  | 'experience'
  | 'loot';

/** The nine kinds of `does`, in the schema's order. */
export const STORY_DOES_KINDS: readonly StoryDoesKind[] = Object.freeze([
  'say',
  'dialog',
  'give',
  'teleport',
  'start_timer',
  'place_building',
  'run_function',
  'experience',
  'loot',
]);

/** A person of the story. */
export interface StoryPersonModel {
  readonly id: string;
  readonly name: string;
  readonly look: 'villager' | 'mob' | 'none';
  readonly mob: string | undefined;
  readonly at: readonly [number, number, number];
  readonly lines: readonly string[];
}

/** What finishes a step, with its settings. */
export type StoryWhenModel =
  | { readonly type: 'enters_area'; readonly area: string }
  | { readonly type: 'talks_to'; readonly person: string }
  | { readonly type: 'has_item'; readonly item: string; readonly customData: string | undefined }
  | { readonly type: 'defeats'; readonly entityType: string; readonly count: number }
  | { readonly type: 'finishes_step'; readonly step: string }
  | { readonly type: 'given' };

/** One thing a finished step does. */
export type StoryDoesModel =
  | { readonly type: 'say'; readonly lines: readonly string[] }
  | { readonly type: 'dialog'; readonly dialog: string }
  | {
      readonly type: 'give';
      readonly kit: string | undefined;
      readonly item: string | undefined;
      readonly count: number;
    }
  | { readonly type: 'teleport'; readonly at: readonly [number, number, number] }
  | { readonly type: 'start_timer'; readonly timer: string }
  | {
      readonly type: 'place_building';
      readonly structure: string;
      readonly at: readonly [number, number, number];
    }
  | { readonly type: 'run_function'; readonly function: string }
  | { readonly type: 'experience'; readonly amount: number }
  | { readonly type: 'loot'; readonly lootTable: string };

/** One step of a story. */
export interface StoryStepModel {
  readonly id: string;
  readonly title: string;
  readonly description: string;
  readonly hidden: boolean;
  /** The step it comes after, or `undefined` for a first step. */
  readonly after: string | undefined;
  readonly when: StoryWhenModel;
  readonly does: readonly StoryDoesModel[];
  readonly toast: boolean;
  readonly announce: boolean;
}

/** A story's data with its defaults. */
export interface StoryModel {
  readonly name: string;
  readonly tab: {
    readonly title: string;
    readonly description: string;
    readonly icon: string;
    readonly background: string | undefined;
  };
  readonly start: StoryStartKind;
  readonly people: readonly StoryPersonModel[];
  readonly steps: readonly StoryStepModel[];
  readonly repeatable: boolean;
}

/** The icon of a story's tab when it names none. */
export const STORY_DEFAULT_ICON = 'minecraft:writable_book';

const STARTS: readonly StoryStartKind[] = ['first_join', 'game_start', 'command'];

const listOf = (value: Json | undefined): JsonObject[] =>
  Array.isArray(value) ? value.filter(isRecord) : [];

const optionalText = (value: Json | undefined): string | undefined =>
  typeof value === 'string' && value !== '' ? value : undefined;

const strings = (value: Json | undefined): string[] =>
  Array.isArray(value) ? value.filter((line): line is string => typeof line === 'string') : [];

/** A whole number from `from` to `to`, or `fallback`. */
const whole = (value: Json | undefined, fallback: number, from: number, to: number): number =>
  Math.min(to, Math.max(from, Math.trunc(num(value, fallback))));

function readWhen(value: Json | undefined): StoryWhenModel {
  const when = isRecord(value) ? value : {};
  switch (when.type) {
    case 'enters_area':
      return { type: 'enters_area', area: str(when.area, '') };
    case 'talks_to':
      return { type: 'talks_to', person: str(when.person, '') };
    case 'has_item':
      return {
        type: 'has_item',
        item: str(when.item, ''),
        customData: optionalText(when.custom_data),
      };
    case 'defeats':
      return {
        type: 'defeats',
        entityType: str(when.entity_type, ''),
        count: whole(when.count, 1, 1, 1000),
      };
    case 'finishes_step':
      return { type: 'finishes_step', step: str(when.step, '') };
    default:
      return { type: 'given' };
  }
}

function readDoes(value: JsonObject): StoryDoesModel | undefined {
  switch (value.type) {
    case 'say':
      return { type: 'say', lines: strings(value.lines) };
    case 'dialog':
      return { type: 'dialog', dialog: str(value.dialog, '') };
    case 'give':
      return {
        type: 'give',
        kit: optionalText(value.kit),
        item: optionalText(value.item),
        count: whole(value.count, 1, 1, 99),
      };
    case 'teleport':
      return { type: 'teleport', at: blockPos(value.at) };
    case 'start_timer':
      return { type: 'start_timer', timer: str(value.timer, '') };
    case 'place_building':
      return {
        type: 'place_building',
        structure: str(value.structure, ''),
        at: blockPos(value.at),
      };
    case 'run_function':
      return { type: 'run_function', function: str(value.function, '') };
    case 'experience':
      return { type: 'experience', amount: whole(value.amount, 0, 0, 100_000) };
    case 'loot':
      return { type: 'loot', lootTable: str(value.loot_table, '') };
    default:
      return undefined;
  }
}

/** Reads a story's data; anything missing takes its default. */
export function readStory(data: Json): StoryModel {
  const story = dataOf(data);
  const tab = isRecord(story.tab) ? story.tab : {};
  const name = str(story.name, 'Story');
  return {
    name,
    tab: {
      title: str(tab.title, name),
      description: str(tab.description, ''),
      icon: optionalText(tab.icon) ?? STORY_DEFAULT_ICON,
      background: optionalText(tab.background),
    },
    start: STARTS.find((one) => one === story.start) ?? 'command',
    people: listOf(story.people).map((person) => {
      const look = person.look === 'mob' || person.look === 'none' ? person.look : 'villager';
      return {
        id: str(person.id, ''),
        name: str(person.name, str(person.id, '')),
        look,
        mob: optionalText(person.mob),
        at: blockPos(person.at),
        lines: strings(person.lines),
      };
    }),
    steps: listOf(story.steps).map((step) => ({
      id: str(step.id, ''),
      title: str(step.title, str(step.id, '')),
      description: str(step.description, ''),
      hidden: bool(step.hidden, false),
      after: optionalText(step.after),
      when: readWhen(step.when),
      does: listOf(step.does)
        .map(readDoes)
        .filter((one): one is StoryDoesModel => one !== undefined),
      toast: bool(step.toast, true),
      announce: bool(step.announce, false),
    })),
    repeatable: bool(story.repeatable, false),
  };
}

/** Each step's id to its step, the first of each id kept. */
export function stepsById(model: StoryModel): Map<string, StoryStepModel> {
  const out = new Map<string, StoryStepModel>();
  for (const step of model.steps) if (!out.has(step.id)) out.set(step.id, step);
  return out;
}

/**
 * The steps in the order a player can finish them: each step after the one it comes after, the
 * first steps (and steps after a step the story lacks) in the story's order. A step in a cycle is
 * left out.
 */
export function playOrder(model: StoryModel): StoryStepModel[] {
  const byId = stepsById(model);
  const out: StoryStepModel[] = [];
  const placed = new Set<string>();
  const visit = (step: StoryStepModel): void => {
    if (placed.has(step.id)) return;
    placed.add(step.id);
    out.push(step);
    for (const child of model.steps) {
      if (child.after === step.id && byId.get(child.id) === child) visit(child);
    }
  };
  for (const step of model.steps) {
    if (byId.get(step.id) !== step) continue;
    if (step.after === undefined || !byId.has(step.after)) visit(step);
  }
  return out;
}
