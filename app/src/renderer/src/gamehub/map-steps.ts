/**
 * The Game and map Studio's **Map** tab and **Test and share** tab, as data (ADR 0132; plan
 * `docs/PLAN-game-studio.md` B734). The Map tab is the map maker as one checklist; every step
 * opens the part of the mod that exists for it and says whether it is done, read from the mod
 * itself (nothing is stored about the checklist):
 *
 * 1. The world: the mod's world setup (`msm:world_setup`).
 * 2. Buildings: its structure templates, and the chests and containers inside them.
 * 3. Where players start and what they may break: the start place (the world setup's start, the
 *    game's lobby or its team bases), adventure mode and tools that break only chosen blocks.
 * 4. The story: stories (`msm:story`, B889), goals (advancements) and dialogs.
 * 5. Try it and Play my game.
 * 6. Export as a map.
 *
 * Steps 1 to 4 are done or not; steps 5 and 6 are things to do, ready or not. The Test and share
 * tab's rows are worked out here too: one per handler the host provides, each with one sentence
 * and its state.
 *
 * Pure: no React, no session. A button that calls a handler is shown only when the host
 * provides it ({@link visibleButtons}).
 *
 * @packageDocumentation
 */

import type { Element, Json, Project } from '@msm/core';
import { displayNameOf } from '../session/plain-problems';
import { gameOf, HUB_KINDS, type HubTabId, placeWords } from './hub-model';
import type { HubActions } from './tabs/shared/hub-context';

/** The kinds the Map tab reads, beyond the hub's own. */
export const MAP_KINDS = Object.freeze({
  worldSetup: 'msm:world_setup',
  structure: 'minecraft:structure_template',
  kit: HUB_KINDS.kit,
  advancement: HUB_KINDS.advancement,
  dialog: HUB_KINDS.dialog,
  story: HUB_KINDS.story,
} as const);

/** A handler of the host that takes no argument (a button of the two tabs). */
export type HubActionName = Exclude<
  keyof HubActions,
  'onMakeGameType' | 'onTryGameType' | 'onWatchMainLobby'
>;

/** What a step's button does. */
export type MapOpen =
  /** Shows a thing of the mod in its Studio, at a field when given. */
  | { readonly type: 'open'; readonly elementId: string; readonly pointer: string | null }
  /** Opens the new-thing dialog on a kind. */
  | { readonly type: 'make'; readonly kind: string }
  /** Goes to another tab of the hub. */
  | { readonly type: 'tab'; readonly tab: HubTabId }
  /** Calls a handler of the host; the button is hidden when the host lacks it. */
  | { readonly type: 'action'; readonly action: HubActionName };

/** One button of a step. */
export interface MapButton {
  /** Unique within the step (its test id). */
  readonly id: string;
  readonly label: string;
  readonly open: MapOpen;
}

/** One part of a step (step 3 has three), with its own state. */
export interface MapPart {
  readonly id: string;
  readonly label: string;
  /** Its state, in one plain sentence. */
  readonly state: string;
  readonly done: boolean;
  readonly buttons: readonly MapButton[];
}

/** The id of a step. */
export type MapStepId = 'world' | 'buildings' | 'start' | 'story' | 'play' | 'export';

/** One step of the checklist. */
export interface MapStep {
  readonly id: MapStepId;
  /** 1 to 6. */
  readonly number: number;
  readonly title: string;
  /** What the step is for, in one line. */
  readonly why: string;
  /**
   * `done` or `to-do` for the steps that make something (1 to 4); `ready` or `not-ready` for
   * the steps that are things to do (5 and 6).
   */
  readonly state: 'done' | 'to-do' | 'ready' | 'not-ready';
  /** The state, in one plain sentence read from the mod. */
  readonly stateWords: string;
  readonly buttons: readonly MapButton[];
  /** The step's parts, each with its own state (step 3), or none. */
  readonly parts: readonly MapPart[];
}

type JsonObject = { readonly [key: string]: Json };

const asObject = (value: Json | undefined): JsonObject | undefined =>
  typeof value === 'object' && value !== null && !Array.isArray(value) ? value : undefined;

const asArray = (value: Json | undefined): readonly Json[] => (Array.isArray(value) ? value : []);

/** Every thing of the mod, in its namespaces' order. */
function elementsOf(project: Project | null): readonly Element[] {
  return project === null ? [] : project.namespaces.flatMap((namespace) => namespace.elements);
}

/** The mod's things of `kind`, by name. */
function ofKind(project: Project | null, kind: string): Element[] {
  return elementsOf(project)
    .filter((element) => element.kind === kind)
    .sort(
      (a, b) =>
        displayNameOf(a).localeCompare(displayNameOf(b), 'en') || a.id.localeCompare(b.id, 'en'),
    );
}

const count = (n: number, one: string, many: string): string =>
  n === 0 ? `no ${many}` : n === 1 ? `1 ${one}` : `${n} ${many}`;

/** The world types in plain words. */
const WORLD_WORDS: Readonly<Record<string, string>> = Object.freeze({
  vanilla: 'a normal Minecraft world',
  void: 'an empty sky',
  flat: 'a flat world',
  sky_islands: 'sky islands',
  preset: 'a world type of your own',
});

/** Whether a structure template has a chest or other container with something in it. */
export function hasFilledContainer(template: Element): boolean {
  return asArray(asObject(template.data)?.block_entities).some((entry) => {
    const nbt = asObject(entry)?.nbt;
    return typeof nbt === 'string' && /(?:^|[{,\s])(?:Items|LootTable)\s*:/.test(nbt);
  });
}

/** Whether `value` has a `can_break` component anywhere inside it. */
function hasCanBreak(value: Json | undefined): boolean {
  if (Array.isArray(value)) return value.some(hasCanBreak);
  const object = asObject(value);
  if (object === undefined) return false;
  return Object.entries(object).some(
    ([key, inner]) => key === 'minecraft:can_break' || key === 'can_break' || hasCanBreak(inner),
  );
}

/** The game's mechanics of `type`. */
function mechanicsOf(game: Element | null, type: string): JsonObject[] {
  return asArray(asObject(game?.data)?.mechanics)
    .map(asObject)
    .filter((mechanic): mechanic is JsonObject => mechanic?.type === type);
}

/** Where players start, as the mod says it, or `undefined` when nothing sets it. */
function startWords(worldSetup: Element | undefined, game: Element | null): string | undefined {
  const lobby = placeWords(asObject(asObject(game?.data)?.lobby)?.spawn);
  if (lobby !== undefined) return `Players wait in the lobby at ${lobby}.`;
  const bases = mechanicsOf(game, 'team_base').flatMap((mechanic) => asArray(mechanic.bases));
  if (bases.length > 0)
    return `Players start at their team’s base (${count(bases.length, 'base', 'bases')}).`;
  const start = asObject(asObject(worldSetup?.data)?.start);
  const spawn = placeWords(start?.spawn);
  if (spawn !== undefined)
    return `Players start on the starting building, at ${spawn} from its corner.`;
  return undefined;
}

/**
 * The checklist for a mod; see the module comment. Its game is `game` (B889: the game chosen in
 * the hub's row of games), by default the mod's first.
 */
export function mapSteps(
  project: Project | null,
  game: Element | null = gameOf(project),
): readonly MapStep[] {
  const worldSetup = ofKind(project, MAP_KINDS.worldSetup)[0];
  const setup = asObject(worldSetup?.data);
  const buildings = ofKind(project, MAP_KINDS.structure);
  const withChests = buildings.filter(hasFilledContainer);
  const kits = ofKind(project, MAP_KINDS.kit);
  const goals = ofKind(project, MAP_KINDS.advancement);
  const dialogs = ofKind(project, MAP_KINDS.dialog);
  const stories = ofKind(project, MAP_KINDS.story);

  // 1 The world.
  const worldType = asObject(setup?.world)?.type;
  const world: MapStep = {
    id: 'world',
    number: 1,
    title: 'The world',
    why: 'The land your map is played in and how it starts.',
    state: worldSetup === undefined ? 'to-do' : 'done',
    stateWords:
      worldSetup === undefined
        ? 'Not set up yet: players get a normal Minecraft world.'
        : `Set up: ${WORLD_WORDS[typeof worldType === 'string' ? worldType : 'vanilla'] ?? WORLD_WORDS.vanilla}.`,
    buttons: [
      worldSetup === undefined
        ? {
            id: 'make-world',
            label: 'Set up the world',
            open: { type: 'make', kind: MAP_KINDS.worldSetup },
          }
        : {
            id: 'open-world',
            label: 'Change the world',
            open: { type: 'open', elementId: worldSetup.id, pointer: null },
          },
    ],
    parts: [],
  };

  // 2 Buildings.
  const chestBuilding = withChests[0] ?? buildings[0];
  const buildingsStep: MapStep = {
    id: 'buildings',
    number: 2,
    title: 'Buildings',
    why: 'Build in Minecraft, bring the builds here and fill their chests.',
    state: buildings.length === 0 ? 'to-do' : 'done',
    stateWords:
      buildings.length === 0
        ? 'No buildings yet.'
        : `${count(buildings.length, 'building', 'buildings')}; ${
            withChests.length === 0
              ? 'no chests filled yet'
              : `${withChests.length} with chests filled`
          }.`,
    buttons: [
      {
        id: 'bring-builds',
        label: 'Bring builds from my test worlds',
        open: { type: 'action', action: 'onBringBuilds' },
      },
      chestBuilding === undefined
        ? {
            id: 'chests',
            label: 'Chests and containers',
            open: { type: 'action', action: 'onChests' },
          }
        : {
            id: 'chests',
            label: 'Chests and containers',
            open: { type: 'open', elementId: chestBuilding.id, pointer: null },
          },
    ],
    parts: [],
  };

  // 3 Where players start and what they may break.
  const start = startWords(worldSetup, game);
  const lobby = asObject(asObject(game?.data)?.lobby);
  const startButton: MapButton =
    game !== null
      ? {
          id: 'open-start',
          label: lobby === undefined ? 'Add a lobby' : 'Change the lobby',
          open: {
            type: 'open',
            elementId: game.id,
            pointer: lobby === undefined ? '/lobby' : '/lobby/spawn',
          },
        }
      : worldSetup !== undefined
        ? {
            id: 'open-start',
            label: 'Change the start',
            open: { type: 'open', elementId: worldSetup.id, pointer: null },
          }
        : {
            id: 'open-start',
            label: 'Set up the world',
            open: { type: 'make', kind: MAP_KINDS.worldSetup },
          };
  const adventureBy: string[] = [];
  if (setup?.game_mode === 'adventure') adventureBy.push('the world');
  if (lobby !== undefined) adventureBy.push('the lobby');
  if (mechanicsOf(game, 'floor').length > 0) adventureBy.push('the floor');
  const breakers =
    elementsOf(project).filter((element) => hasCanBreak(element.data)).length +
    mechanicsOf(game, 'floor').length;
  const kitWithBreak = kits.find((kit) => hasCanBreak(kit.data)) ?? kits[0];
  const startDraft: MapStep = {
    id: 'start',
    number: 3,
    title: 'Where players start and what they may break',
    why: 'A map usually keeps players from breaking it: adventure mode, with tools for what they may break.',
    state: start === undefined ? 'to-do' : 'done',
    stateWords: '',
    buttons: [],
    parts: [
      {
        id: 'spawn',
        label: 'Where players start',
        state: start ?? 'Where Minecraft puts them.',
        done: start !== undefined,
        buttons: [startButton],
      },
      {
        id: 'adventure',
        label: 'Adventure mode',
        state:
          adventureBy.length === 0
            ? 'Off: players can break and place anything.'
            : `On (set by ${adventureBy.join(' and ')}): players break only what their tools allow.`,
        done: adventureBy.length > 0,
        buttons:
          worldSetup === undefined
            ? []
            : [
                {
                  id: 'open-game-mode',
                  label: 'Change the game mode',
                  open: { type: 'open', elementId: worldSetup.id, pointer: '/game_mode' },
                },
              ],
      },
      {
        id: 'can-break',
        label: 'Can break',
        state:
          breakers === 0
            ? 'No tool breaks only chosen blocks yet.'
            : `${count(breakers, 'thing gives', 'things give')} a tool that breaks only chosen blocks.`,
        done: breakers > 0,
        buttons: [
          kitWithBreak === undefined
            ? { id: 'make-kit', label: 'Make a kit', open: { type: 'make', kind: MAP_KINDS.kit } }
            : {
                id: 'open-kit',
                label: 'Change a kit',
                open: { type: 'open', elementId: kitWithBreak.id, pointer: null },
              },
        ],
      },
    ],
  };

  const partsSet = startDraft.parts.filter((one) => one.done).length;
  const startStep: MapStep = {
    ...startDraft,
    stateWords:
      start === undefined
        ? 'Not set yet: players start where Minecraft puts them.'
        : `${partsSet} of ${startDraft.parts.length} parts set.`,
  };

  // 4 The story (B889: stories count too).
  const storyCount = stories.length + goals.length + dialogs.length;
  const storyParts = [
    ...(stories.length === 0 ? [] : [count(stories.length, 'story', 'stories')]),
    count(goals.length, 'goal', 'goals'),
    count(dialogs.length, 'dialog', 'dialogs'),
  ];
  const story: MapStep = {
    id: 'story',
    number: 4,
    title: 'The story',
    why: 'Stories, goals in the advancements screen and dialogs with buttons tell players what to do.',
    state: storyCount === 0 ? 'to-do' : 'done',
    stateWords:
      storyCount === 0
        ? 'No stories, goals or dialogs yet.'
        : `${storyParts.slice(0, -1).join(', ')} and ${storyParts.at(-1)}.`,
    buttons: [
      { id: 'story-tab', label: 'Open the Story tab', open: { type: 'tab', tab: 'story' } },
      {
        id: 'make-goal',
        label: 'Make a goal',
        open: { type: 'make', kind: MAP_KINDS.advancement },
      },
      { id: 'make-dialog', label: 'Make a dialog', open: { type: 'make', kind: MAP_KINDS.dialog } },
    ],
    parts: [],
  };

  // 5 Try it and Play my game.
  const playable = game !== null || worldSetup !== undefined;
  const play: MapStep = {
    id: 'play',
    number: 5,
    title: 'Try it and Play my game',
    why: 'Try it plays your map here at once; Play my game opens it in Minecraft.',
    state: playable ? 'ready' : 'not-ready',
    stateWords: playable
      ? 'Ready to play.'
      : 'Set up the world first; until then both play a normal Minecraft world.',
    buttons: [
      { id: 'try-it', label: 'Try it', open: { type: 'action', action: 'onTryIt' } },
      {
        id: 'play-my-game',
        label: 'Play my game',
        open: { type: 'action', action: 'onPlayMyGame' },
      },
    ],
    parts: [],
  };

  // 6 Export as a map.
  const exportStep: MapStep = {
    id: 'export',
    number: 6,
    title: 'Export as a map',
    why: 'Saves a world you played as a file others can open in Minecraft.',
    state: playable ? 'ready' : 'not-ready',
    stateWords: playable
      ? 'Ready once you have played it with Play my game.'
      : 'Set up the world and play it with Play my game first.',
    buttons: [
      {
        id: 'export-map',
        label: 'Export as a map',
        open: { type: 'action', action: 'onExportMap' },
      },
    ],
    parts: [],
  };

  return [world, buildingsStep, startStep, story, play, exportStep];
}

/** How many of the steps that make something (1 to 4) are done, of how many. */
export function mapProgress(steps: readonly MapStep[]): { done: number; of: number } {
  const making = steps.filter((step) => step.state === 'done' || step.state === 'to-do');
  return { done: making.filter((step) => step.state === 'done').length, of: making.length };
}

/** The buttons the host can carry out: an `action` button needs its handler. */
export function visibleButtons(
  buttons: readonly MapButton[],
  actions: HubActions,
): readonly MapButton[] {
  return buttons.filter(
    (button) => button.open.type !== 'action' || actions[button.open.action] !== undefined,
  );
}

/** One row of the Test and share tab. */
export interface ShareRow {
  readonly action: HubActionName;
  /** Its test id's tail. */
  readonly id: string;
  readonly label: string;
  /** What it does, in one sentence. */
  readonly sentence: string;
  /** Its state, in one sentence read from the mod. */
  readonly state: string;
  /** Whether it can be used now (a round needs a game). */
  readonly ready: boolean;
}

/**
 * The Test and share tab's rows, in order, for the handlers the host provides: Try it, Watch a
 * round, Play my game, Play with friends (Plan B), Export as a data pack (the host provides it
 * only when the game plays without mods), Export as a map, Add to a modpack and Export as a Paper
 * plugin (Plan C).
 */
export function shareRows(
  project: Project | null,
  actions: HubActions,
  game: Element | null = gameOf(project),
): readonly ShareRow[] {
  const worldSetup = ofKind(project, MAP_KINDS.worldSetup)[0];
  const name = game === null ? null : displayNameOf(game);
  const playable = game !== null || worldSetup !== undefined;
  const rows: ShareRow[] = [
    {
      action: 'onTryIt',
      id: 'try-it',
      label: 'Try it',
      sentence: 'Plays your mod here in the app at once, with nothing to install.',
      state: 'Ready.',
      ready: true,
    },
    {
      action: 'onWatchRound',
      id: 'watch-round',
      label: 'Watch a round',
      sentence: 'Practice players play a round of your game while you watch.',
      state:
        name === null
          ? 'Needs a game: pick a game type on the Game tab.'
          : `Ready to play a round of ${name}.`,
      ready: game !== null,
    },
    {
      action: 'onPlayMyGame',
      id: 'play-my-game',
      label: 'Play my game',
      sentence: 'Opens your game in Minecraft, in a world made for it.',
      state: playable
        ? 'Ready.'
        : 'Ready; without a world set up it opens a normal Minecraft world.',
      ready: true,
    },
    {
      action: 'onPlayWithFriends',
      id: 'play-with-friends',
      label: 'Play with friends',
      sentence: 'Starts a server on this computer that your friends can join.',
      state: 'Ready.',
      ready: true,
    },
    {
      action: 'onExportDataPack',
      id: 'export-data-pack',
      label: 'Export as a data pack',
      sentence: 'Saves your game as a data pack anyone can add to a world, with no mods.',
      state: 'Ready: your game plays without mods.',
      ready: true,
    },
    {
      action: 'onExportMap',
      id: 'export-map',
      label: 'Export as a map',
      sentence: 'Saves a world you played as a file others can open in Minecraft.',
      state: playable
        ? 'Ready once you have played it with Play my game.'
        : 'Set up the world on the Map tab and play it with Play my game first.',
      ready: true,
    },
    {
      action: 'onAddToModpack',
      id: 'add-to-modpack',
      label: 'Add to a modpack',
      sentence: 'Puts your mod into a modpack with other mods.',
      state: 'Ready.',
      ready: true,
    },
    {
      action: 'onExportPaperPlugin',
      id: 'export-paper-plugin',
      label: 'Export as a Paper plugin',
      sentence: 'Turns your game into a plugin for a Paper server.',
      state: name === null ? 'Needs a game: pick a game type on the Game tab.' : 'Ready.',
      ready: game !== null,
    },
  ];
  return rows.filter((row) => actions[row.action] !== undefined);
}
