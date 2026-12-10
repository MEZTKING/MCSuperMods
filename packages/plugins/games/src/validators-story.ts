/**
 * `games.story.*` project validators of `msm:story` (ADR 0132 D4; B742). Pure. Dialogs,
 * buildings, functions, loot tables, items and mobs are the schema's (`schema.unknown-id`), not
 * repeated here. Codes:
 *
 * - `games.story.unknown-reference` (error): an area, kit or timer the project does not have.
 * - `games.story.unknown-person` (error): a step that talks to a person the story does not have.
 * - `games.story.unknown-step` (error): a step that comes after, or waits for, a step the story
 *   does not have; it can never be finished.
 * - `games.story.duplicate-id` (error): two steps, or two people, with the same id.
 * - `games.story.cycle` (error): steps that come after each other in a ring; none of them can be
 *   finished.
 * - `games.story.two-first-steps` (warning): more than one step with no step before it; players
 *   can do them in any order, each its own branch of the tab.
 * - `games.story.nobody-talks` (warning): a person no step asks players to talk to (their lines
 *   still show when someone does).
 * - `games.story.announce-in-secret` (warning): a step told to everyone in the chat in a project
 *   whose game keeps roles secret, so the chat gives players away (GL16).
 * - `games.story.mob-without-type` (warning): a person who looks like a mob but names none; a
 *   villager stands there.
 * - `games.story.give-nothing` (warning): a gift with neither a kit nor an item.
 */
import type { Element, Problem, ProjectValidator } from '@msm/plugin-api';
import { storyKind } from './kinds/story';
import { dataOf, isRecord } from './lowering/shared-functions';
import { readStory, type StoryModel } from './lowering/story/model';

/** Every code the story validator reports. */
export const STORY_PROBLEM_CODES = Object.freeze([
  'games.story.unknown-reference',
  'games.story.unknown-person',
  'games.story.unknown-step',
  'games.story.duplicate-id',
  'games.story.cycle',
  'games.story.two-first-steps',
  'games.story.nobody-talks',
  'games.story.announce-in-secret',
  'games.story.mob-without-type',
  'games.story.give-nothing',
] as const);

type StoryCode = (typeof STORY_PROBLEM_CODES)[number];

/** The project kinds a story names by id, with the word a message uses for each. */
const REFERENCE_WORDS: Readonly<Record<string, string>> = Object.freeze({
  'msm:area': 'area',
  'msm:kit': 'kit',
  'msm:timer': 'timer',
});

/** Whether a game of the project keeps its roles secret (the `secret_roles` mechanic). */
function hasSecretGame(elements: readonly Element[]): boolean {
  return elements.some((element) => {
    if (element.kind !== 'msm:game') return false;
    const mechanics = dataOf(element.data).mechanics;
    return (
      Array.isArray(mechanics) &&
      mechanics.some((mechanic) => isRecord(mechanic) && mechanic.type === 'secret_roles')
    );
  });
}

/** The ids of the steps in a ring of `after` links. */
export function stepsInCycles(model: StoryModel): Set<string> {
  const after = new Map<string, string | undefined>();
  for (const step of model.steps) if (!after.has(step.id)) after.set(step.id, step.after);
  const out = new Set<string>();
  for (const start of after.keys()) {
    const seen: string[] = [];
    let current: string | undefined = start;
    while (current !== undefined && after.has(current) && !seen.includes(current)) {
      seen.push(current);
      current = after.get(current);
    }
    if (current !== undefined && seen.includes(current)) {
      for (const id of seen.slice(seen.indexOf(current))) out.add(id);
    }
  }
  return out;
}

function checkStory(story: Element, elements: readonly Element[], secret: boolean): Problem[] {
  const problems: Problem[] = [];
  const report = (
    severity: Problem['severity'],
    code: StoryCode,
    path: string,
    message: string,
  ): void => {
    problems.push({ severity, code, elementId: story.id, elementKind: story.kind, path, message });
  };
  const model = readStory(story.data);
  const ids = new Map<string, Set<string>>();
  for (const element of elements) {
    if (REFERENCE_WORDS[element.kind] === undefined) continue;
    const set = ids.get(element.kind) ?? new Set<string>();
    set.add(element.id);
    ids.set(element.kind, set);
  }
  const reference = (value: string | undefined, kind: string, path: string): void => {
    if (value === undefined || value === '' || ids.get(kind)?.has(value) === true) return;
    const word = REFERENCE_WORDS[kind] as string;
    report(
      'error',
      'games.story.unknown-reference',
      path,
      `The ${word} ${JSON.stringify(value)} is not one of your project's ${word}s. Pick one, or make it first.`,
    );
  };

  // People.
  const people = new Set<string>();
  const talkedTo = new Set<string>();
  for (const step of model.steps) {
    if (step.when.type === 'talks_to') talkedTo.add(step.when.person);
  }
  model.people.forEach((person, i) => {
    const path = `/people/${i}`;
    if (people.has(person.id)) {
      report(
        'error',
        'games.story.duplicate-id',
        `${path}/id`,
        `Two people have the id ${JSON.stringify(person.id)}. Give each person their own id.`,
      );
    }
    people.add(person.id);
    if (!talkedTo.has(person.id)) {
      report(
        'warning',
        'games.story.nobody-talks',
        path,
        `No step asks players to talk to ${person.name}. Their lines still show when someone talks to them.`,
      );
    }
    if (person.look === 'mob' && person.mob === undefined) {
      report(
        'warning',
        'games.story.mob-without-type',
        `${path}/mob`,
        `${person.name} looks like a mob but names none, so a villager stands there. Pick a mob.`,
      );
    }
  });

  // Steps.
  const stepIds = new Set<string>();
  const cycles = stepsInCycles(model);
  let firsts = 0;
  model.steps.forEach((step, i) => {
    const path = `/steps/${i}`;
    if (stepIds.has(step.id)) {
      report(
        'error',
        'games.story.duplicate-id',
        `${path}/id`,
        `Two steps have the id ${JSON.stringify(step.id)}. Give each step its own id.`,
      );
    }
    stepIds.add(step.id);
    if (step.after === undefined) firsts += 1;
  });
  model.steps.forEach((step, i) => {
    const path = `/steps/${i}`;
    if (step.after !== undefined && !stepIds.has(step.after)) {
      report(
        'error',
        'games.story.unknown-step',
        `${path}/after`,
        `"${step.title}" comes after a step this story does not have, so it can never be finished. Pick the step it comes after.`,
      );
    } else if (cycles.has(step.id)) {
      report(
        'error',
        'games.story.cycle',
        `${path}/after`,
        `"${step.title}" comes after a step that comes after it, so none of them can be finished. Pick a step that comes earlier.`,
      );
    }
    switch (step.when.type) {
      case 'enters_area':
        reference(step.when.area, 'msm:area', `${path}/when/area`);
        break;
      case 'talks_to':
        if (!people.has(step.when.person)) {
          report(
            'error',
            'games.story.unknown-person',
            `${path}/when/person`,
            `"${step.title}" asks players to talk to someone this story does not have. Pick one of its people, or add them.`,
          );
        }
        break;
      case 'finishes_step':
        if (!stepIds.has(step.when.step)) {
          report(
            'error',
            'games.story.unknown-step',
            `${path}/when/step`,
            `"${step.title}" waits for a step this story does not have, so it can never be finished. Pick a step.`,
          );
        }
        break;
      default:
        break;
    }
    step.does.forEach((does, j) => {
      const at = `${path}/does/${j}`;
      if (does.type === 'give') {
        if (does.kit !== undefined) reference(does.kit, 'msm:kit', `${at}/kit`);
        else if (does.item === undefined) {
          report(
            'warning',
            'games.story.give-nothing',
            at,
            `A gift of "${step.title}" names neither a kit nor an item, so nothing is given.`,
          );
        }
      }
      if (does.type === 'start_timer') reference(does.timer, 'msm:timer', `${at}/timer`);
    });
    if (step.announce && secret) {
      report(
        'warning',
        'games.story.announce-in-secret',
        `${path}/announce`,
        `"${step.title}" is told to everyone in the chat, and your game keeps roles secret: the chat can give a player away. Turn off telling everyone.`,
      );
    }
  });
  if (firsts > 1) {
    report(
      'warning',
      'games.story.two-first-steps',
      '/steps',
      `${firsts} steps have no step before them, so players can do them in any order. Pick the step each comes after if they should be done one by one.`,
    );
  }
  return problems;
}

/** The story validator: each story's checks. */
export const storyValidator: ProjectValidator = {
  id: 'msm.games.story',
  kinds: [storyKind.id, 'msm:area', 'msm:kit', 'msm:timer', 'msm:game'],
  validate: (input) => {
    const secret = hasSecretGame(input.elements);
    return input.elements
      .filter((element) => element.kind === storyKind.id)
      .flatMap((story) => checkStory(story, input.elements, secret));
  },
};
