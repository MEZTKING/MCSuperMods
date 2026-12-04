/**
 * A story in plain words (B742): each step's sentence ("Talk to Anna", "Defeat 3 pillagers"),
 * what happens then, when the story starts, and the chart's layout (each step in its row, its
 * column the number of steps before it, an arrow from the step it comes after). No ids: a person,
 * an area, a kit or a timer by its name, a Minecraft thing by words made from its id. Pure.
 *
 * @packageDocumentation
 */

import type { Project } from '@msm/core';
import {
  playOrder,
  type StoryDoesModel,
  type StoryModel,
  type StoryStepModel,
  stepsById,
} from '@msm/plugin-games';
import { elementsOf, objectOf, textOf } from '../games-model';

/** Words made from an id's last part: `minecraft:tripwire_hook` gives "tripwire hook". */
export function idWords(id: string): string {
  const path = id.includes(':') ? id.slice(id.indexOf(':') + 1) : id;
  return path.slice(path.lastIndexOf('/') + 1).replaceAll('_', ' ');
}

/** The name of one of the project's things of `kind`, else words of its id. */
export function ownName(project: Project, kind: string, id: string): string {
  const element = elementsOf(project, kind).find((one) => one.id === id);
  const name = element === undefined ? '' : textOf(objectOf(element.data).name);
  return name !== '' ? name : idWords(id);
}

/** "a" or "an" before `words`. */
const article = (words: string): string => (/^[aeiou]/i.test(words) ? `an ${words}` : `a ${words}`);

const plural = (count: number, one: string): string =>
  count === 1 ? `1 ${one}` : `${count} ${one.endsWith('s') ? one : `${one}s`}`;

/** A step's sentence: what finishes it. */
export function whenWords(step: StoryStepModel, model: StoryModel, project: Project): string {
  const when = step.when;
  switch (when.type) {
    case 'talks_to': {
      const person = model.people.find((one) => one.id === when.person);
      return `Talk to ${person?.name ?? 'someone'}`;
    }
    case 'enters_area':
      return when.area === ''
        ? 'Walk into an area'
        : `Walk into ${ownName(project, 'msm:area', when.area)}`;
    case 'has_item':
      return when.item === '' ? 'Have an item' : `Have ${article(idWords(when.item))}`;
    case 'defeats':
      return when.entityType === ''
        ? 'Defeat mobs'
        : `Defeat ${plural(when.count, idWords(when.entityType))}`;
    case 'finishes_step': {
      const other = stepsById(model).get(when.step);
      return `Finish “${other?.title ?? 'another step'}”`;
    }
    case 'given':
      return 'Given by a function, a Rules step or a button';
  }
}

/** One thing a finished step does, in words. */
export function doesWords(does: StoryDoesModel, project: Project): string {
  switch (does.type) {
    case 'say':
      return does.lines.length === 0
        ? 'Says nothing yet'
        : `Says “${does.lines[0]}”${does.lines.length > 1 ? ' and more' : ''}`;
    case 'dialog':
      return does.dialog === '' ? 'Opens a dialog' : `Opens the dialog ${idWords(does.dialog)}`;
    case 'give':
      if (does.kit !== undefined) return `Gives the kit ${ownName(project, 'msm:kit', does.kit)}`;
      return does.item === undefined
        ? 'Gives nothing yet'
        : `Gives ${plural(does.count, idWords(does.item))}`;
    case 'teleport':
      return `Moves the player to ${does.at.join(', ')}`;
    case 'start_timer':
      return does.timer === ''
        ? 'Starts a timer'
        : `Starts the timer ${ownName(project, 'msm:timer', does.timer)}`;
    case 'place_building':
      return does.structure === ''
        ? 'Places a building'
        : `Places the building ${idWords(does.structure)}`;
    case 'run_function':
      return does.function === '' ? 'Runs a function' : `Runs ${idWords(does.function)}`;
    case 'experience':
      return `Gives ${plural(does.amount, 'experience point')}`;
    case 'loot':
      return does.lootTable === '' ? 'Gives loot' : `Gives loot from ${idWords(does.lootTable)}`;
  }
}

/** When the story starts, in words. */
export const START_WORDS: Readonly<Record<StoryModel['start'], string>> = Object.freeze({
  first_join: 'When a player joins the world for the first time',
  game_start: 'When the game starts a round',
  command: 'When a function, a Rules step or a button starts it',
});

/** What finishes a step, as the choice shows it. */
export const WHEN_LABELS: Readonly<Record<string, string>> = Object.freeze({
  talks_to: 'Talks to someone',
  enters_area: 'Walks into an area',
  has_item: 'Has an item',
  defeats: 'Defeats mobs',
  finishes_step: 'Finishes another step',
  given: 'Is given it (a function, a Rules step or a button)',
});

/** What happens then, as the choice shows it. */
export const DOES_LABELS: Readonly<Record<string, string>> = Object.freeze({
  say: 'Show lines in the chat',
  dialog: 'Open a dialog',
  give: 'Give a kit or an item',
  teleport: 'Move the player',
  start_timer: 'Start a timer',
  place_building: 'Place a building',
  run_function: 'Run a function',
  experience: 'Give experience',
  loot: 'Give loot',
});

/** What a person looks like, as the choice shows it. */
export const LOOK_LABELS: Readonly<Record<string, string>> = Object.freeze({
  villager: 'A villager standing still',
  mob: 'A mob standing still',
  none: 'Nothing: only a place to talk to',
});

/** One step placed in the chart. */
export interface ChartStep {
  readonly id: string;
  /** Its index in the story's steps (for editing). */
  readonly index: number;
  readonly title: string;
  readonly sentence: string;
  readonly hidden: boolean;
  /** The number of steps before it. */
  readonly column: number;
  readonly row: number;
  /** The step it comes after, when the story has it. */
  readonly after: string | undefined;
  /** Whether it is in a ring of steps that come after each other (never finished). */
  readonly inCycle: boolean;
}

/** The steps of a story placed in rows (play order) and columns (steps before). */
export function chartOf(model: StoryModel, project: Project): ChartStep[] {
  const byId = stepsById(model);
  const order = playOrder(model);
  const placed = new Set(order.map((step) => step.id));
  const rest = model.steps.filter((step) => byId.get(step.id) === step && !placed.has(step.id));
  const depth = (step: StoryStepModel): number => {
    let count = 0;
    const seen = new Set<string>([step.id]);
    let at = step.after === undefined ? undefined : byId.get(step.after);
    while (at !== undefined && !seen.has(at.id)) {
      seen.add(at.id);
      count += 1;
      at = at.after === undefined ? undefined : byId.get(at.after);
    }
    return count;
  };
  return [...order, ...rest].map((step, row) => ({
    id: step.id,
    index: model.steps.indexOf(step),
    title: step.title,
    sentence: whenWords(step, model, project),
    hidden: step.hidden,
    column: placed.has(step.id) ? depth(step) : 0,
    row,
    after: step.after !== undefined && byId.has(step.after) ? step.after : undefined,
    inCycle: !placed.has(step.id),
  }));
}

/** The steps before `stepId` along its "after" chain, first step first (not the step itself). */
export function stepsBefore(model: StoryModel, stepId: string): StoryStepModel[] {
  const byId = stepsById(model);
  const out: StoryStepModel[] = [];
  const seen = new Set<string>([stepId]);
  let at = byId.get(stepId);
  while (at?.after !== undefined) {
    const parent = byId.get(at.after);
    if (parent === undefined || seen.has(parent.id)) break;
    seen.add(parent.id);
    out.unshift(parent);
    at = parent;
  }
  return out;
}
