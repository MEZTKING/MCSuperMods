/**
 * The Story Studio's live play-through (B742, ADR 0132 D4): the story and the pieces it names
 * (areas, kits, timers) lowered by their own kinds, then played by `@msm/sim` headless, a step at
 * a time in the order a player can finish them: the story is started, and for each step the
 * player does what its `when` asks (talks to the person's interaction, walks into the area, gets
 * the item, defeats the mobs, or the step is given), then a tick passes. Each step keeps a
 * picture: whether it was granted, the steps done so far and the lines heard. A step that is not
 * granted stops the play-through there, with why.
 *
 * Headless means no renderer and no clock: a story of a few steps takes a few milliseconds, so it
 * runs after a short pause in the edits (`use-story-play.ts`).
 *
 * @packageDocumentation
 */

import type { Element, Json, Project } from '@msm/core';
import type { OutputFile, Target } from '@msm/plugin-api';
import {
  playOrder,
  readStory,
  type StoryModel,
  type StoryStepModel,
  storyNames,
} from '@msm/plugin-games';
import { LocalWorldSource, PLAYER, type WorldEvent } from '@msm/sim';
import { lowerRoundFiles } from '../game-sections/round-play';
import { elementsOf, objectOf } from '../games-model';

/** The kinds a story names by id, lowered with it. */
const STORY_PIECE_KINDS: readonly string[] = ['msm:area', 'msm:kit', 'msm:timer'];

/** Ticks passed after each step's action (the tick functions run, the area tags a player). */
const TICKS_PER_STEP = 2;

/** Lines of the function engine's own book-keeping, left out of what the player sees. */
const QUIET = [/^Ran \d+ commands? from function /, /^Granted /, /^Revoked /, /^Summoned /];

/** One step as the play-through played it. */
export interface StoryFrame {
  /** The step played. */
  readonly stepId: string;
  /** Whether it was granted. */
  readonly granted: boolean;
  /** Why not, in plain words, when it was not. */
  readonly why: string | undefined;
  /** The advancements done after it (the root and the steps), by id. */
  readonly done: readonly string[];
  /** The lines heard while it played (chat lines, titles), in order. */
  readonly lines: readonly string[];
}

/** A story played through. */
export interface StoryPlay {
  /** The story started (its root granted). */
  readonly started: boolean;
  readonly frames: readonly StoryFrame[];
  /** The lowered files (the advancements the tab is drawn from). */
  readonly files: ReadonlyMap<string, string | Uint8Array>;
  /** Lines Try it could not play, said once each. */
  readonly onlyInMinecraft: readonly string[];
}

/** The elements lowered with a story: the story and the areas, kits and timers it names. */
export function storyElements(project: Project, story: Element): Element[] {
  const named = JSON.stringify(story.data);
  const pieces = STORY_PIECE_KINDS.flatMap((kind) => elementsOf(project, kind)).filter((one) =>
    named.includes(JSON.stringify(one.id)),
  );
  return [...pieces, story];
}

/** The lowered files as the simulation reads them: JSON as text, bytes as bytes. */
function simFiles(files: readonly OutputFile[]): Map<string, string | Uint8Array> {
  const out = new Map<string, string | Uint8Array>();
  for (const file of files) {
    out.set(
      file.path,
      file.contents instanceof Uint8Array ? file.contents : JSON.stringify(file.contents),
    );
  }
  return out;
}

/** The ids of a story's root and steps, done by the player now. */
function doneIds(source: LocalWorldSource, ids: readonly string[]): string[] {
  const all = source.functions.projectAdvancements();
  return ids.filter((id) => {
    const one = all.find((advancement) => advancement.id === id);
    return one !== undefined && source.functions.state.advancementDone('Player', one);
  });
}

/** The interaction standing in front of a person, by the person's tag. */
function personThing(source: LocalWorldSource, tag: string): number | undefined {
  for (const thing of source.functions.state.games.things.values()) {
    const tags = thing.data.Tags;
    if (thing.type === 'minecraft:interaction' && Array.isArray(tags) && tags.includes(tag)) {
      return thing.id;
    }
  }
  return undefined;
}

/** The centre of an area's box, or `undefined`. */
function areaCentre(
  elements: readonly Element[],
  id: string,
): [number, number, number] | undefined {
  const area = elements.find((one) => one.kind === 'msm:area' && one.id === id);
  if (area === undefined) return undefined;
  const data = objectOf(area.data);
  const from = data.from;
  const to = data.to;
  if (!Array.isArray(from) || !Array.isArray(to)) return undefined;
  const at = (i: number): number => {
    const a = Number(from[i]);
    const b = Number(to[i]);
    return Math.floor((Math.min(a, b) + Math.max(a, b)) / 2);
  };
  return [at(0), at(1), at(2)];
}

/** Does what a step's `when` asks, as the player; the words when it cannot be done here. */
function doWhen(
  source: LocalWorldSource,
  story: Element,
  step: StoryStepModel,
  elements: readonly Element[],
): string | undefined {
  const names = storyNames(story.id);
  const when = step.when;
  switch (when.type) {
    case 'talks_to': {
      const thing = personThing(source, names.personTag(when.person));
      if (thing === undefined) return 'The person to talk to is not there.';
      source.useThing(thing);
      return undefined;
    }
    case 'given':
      source.functions.runLine(`function ${names.fn(`step/${step.id}/give`)}`, { quiet: true });
      return undefined;
    case 'defeats':
      for (let i = 0; i < when.count; i += 1) source.storyCriteria.killed(PLAYER, when.entityType);
      return undefined;
    case 'enters_area': {
      const at = areaCentre(elements, when.area);
      if (at === undefined) return 'The area has no place set.';
      source.functions.runLine(`tp @s ${at[0] + 0.5} ${at[1]} ${at[2] + 0.5}`, { quiet: true });
      return undefined;
    }
    case 'has_item': {
      if (when.item === '') return 'No item is set.';
      const data =
        when.customData === undefined ? '' : `[minecraft:custom_data=${when.customData}]`;
      source.functions.runLine(`give @s ${when.item}${data}`, { quiet: true });
      return undefined;
    }
    case 'finishes_step':
      return undefined;
  }
}

/**
 * Plays `story` on `files` headless; see the module comment. `undefined` when the story cannot be
 * played (no files).
 */
export function playStory(input: {
  readonly files: readonly OutputFile[];
  readonly elements: readonly Element[];
  readonly story: Element;
  readonly target: Target;
}): StoryPlay {
  const files = simFiles(input.files);
  const source = new LocalWorldSource({
    files,
    target: input.target as never,
    seed: 7,
    logLimit: 20_000,
  });
  const heard: string[] = [];
  const only = new Set<string>();
  source.subscribe((event: WorldEvent) => {
    if (event.type !== 'log') return;
    if (event.line.onlyInMinecraft) {
      only.add(event.line.text);
      return;
    }
    if (QUIET.some((pattern) => pattern.test(event.line.text))) return;
    heard.push(event.line.text);
  });
  source.tick();
  const model: StoryModel = readStory(input.story.data as Json);
  const names = storyNames(input.story.id);
  const ids = [names.root, ...model.steps.map((step) => names.step(step.id))];
  source.functions.runLine(`function ${names.fn('start')}`, { quiet: true });
  source.tick();
  const started = doneIds(source, [names.root]).length === 1;
  const frames: StoryFrame[] = [];
  if (started) {
    for (const step of playOrder(model)) {
      const from = heard.length;
      const why = doWhen(source, input.story, step, input.elements);
      for (let i = 0; i < TICKS_PER_STEP; i += 1) source.tick();
      const done = doneIds(source, ids);
      const granted = done.includes(names.step(step.id));
      frames.push({
        stepId: step.id,
        granted,
        why: granted ? undefined : (why ?? notGrantedWhy(step)),
        done,
        lines: heard.slice(from),
      });
      if (!granted) break;
    }
  }
  source.dispose();
  return { started, frames, files, onlyInMinecraft: [...only] };
}

/** Why a step was not granted although its action was done. */
function notGrantedWhy(step: StoryStepModel): string {
  if (step.when.type === 'finishes_step') return 'The step it waits for was not finished first.';
  return 'Doing it here did not finish it; it may need something only Minecraft has.';
}

/** Lowers the story and its pieces, then plays it. */
export async function lowerAndPlay(
  project: Project,
  story: Element,
  target: Target,
): Promise<StoryPlay> {
  const elements = storyElements(project, story);
  const files = await lowerRoundFiles(elements, target);
  return playStory({ files, elements, story, target });
}
