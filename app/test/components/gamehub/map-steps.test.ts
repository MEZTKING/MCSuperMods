/**
 * The Map tab's checklist and the Test and share tab's rows (B734), read from four example mods
 * (the Adventure map and Skyblock starters, the Blossom isles example and a Bed Wars-style game),
 * a Spleef game and an empty mod: each step done or not from the mod itself, the buttons that
 * open what exists, and every word plain.
 */
import type { Project } from '@msm/core';
import { describe, expect, it } from 'vitest';
import { forbiddenIn } from '../../../src/renderer/src/components/ai/ai-words';
import {
  hasFilledContainer,
  type MapStep,
  type MapStepId,
  mapProgress,
  mapSteps,
  shareRows,
  visibleButtons,
} from '../../../src/renderer/src/gamehub/map-steps';
import type { HubActions } from '../../../src/renderer/src/gamehub/tabs/shared/hub-context';
import { exampleProject } from '../plain-sweep';
import { BED_BATTLE, EMPTY, HUNT, SPLEEF } from './hub-fixtures';

const ADVENTURE = exampleProject('starters/adventure-map');
const SKYBLOCK = exampleProject('starters/skyblock');
const BLOSSOM = exampleProject('games/blossom_isles');

const step = (project: Project, id: MapStepId): MapStep => {
  const found = mapSteps(project).find((entry) => entry.id === id);
  if (found === undefined) throw new Error(`no step ${id}`);
  return found;
};
const states = (project: Project) => mapSteps(project).map((entry) => entry.state);
const part = (project: Project, id: string) =>
  step(project, 'start').parts.find((entry) => entry.id === id);

const ALL: HubActions = {
  onTryIt: () => {},
  onWatchRound: () => {},
  onPlayMyGame: () => {},
  onPlayWithFriends: () => {},
  onExportDataPack: () => {},
  onExportMap: () => {},
  onAddToModpack: () => {},
  onExportPaperPlugin: () => {},
  onBringBuilds: () => {},
  onChests: () => {},
};

describe('the six steps', () => {
  it('are in the mock-up’s order, numbered 1 to 6', () => {
    const steps = mapSteps(EMPTY);
    expect(steps.map((entry) => [entry.number, entry.title])).toEqual([
      [1, 'The world'],
      [2, 'Buildings'],
      [3, 'Where players start and what they may break'],
      [4, 'The story'],
      [5, 'Try it and Play my game'],
      [6, 'Export as a map'],
    ]);
  });

  it('the Adventure map starter: a world in adventure mode with goals, nothing built yet', () => {
    expect(states(ADVENTURE)).toEqual(['done', 'to-do', 'to-do', 'done', 'ready', 'ready']);
    expect(step(ADVENTURE, 'world').stateWords).toBe('Set up: a normal Minecraft world.');
    expect(step(ADVENTURE, 'world').buttons[0]?.open).toEqual({
      type: 'open',
      elementId: 'msm_starter:lost_temple',
      pointer: null,
    });
    expect(step(ADVENTURE, 'buildings').stateWords).toBe('No buildings yet.');
    expect(part(ADVENTURE, 'adventure')?.state).toBe(
      'On (set by the world): players break only what their tools allow.',
    );
    expect(part(ADVENTURE, 'adventure')?.buttons[0]?.open).toEqual({
      type: 'open',
      elementId: 'msm_starter:lost_temple',
      pointer: '/game_mode',
    });
    expect(step(ADVENTURE, 'story').stateWords).toBe('4 goals and no dialogs.');
    expect(mapProgress(mapSteps(ADVENTURE))).toEqual({ done: 2, of: 4 });
  });

  it('the Skyblock starter: every making step done', () => {
    expect(states(SKYBLOCK)).toEqual(['done', 'done', 'done', 'done', 'ready', 'ready']);
    expect(step(SKYBLOCK, 'world').stateWords).toBe('Set up: an empty sky.');
    expect(step(SKYBLOCK, 'buildings').stateWords).toBe('1 building; 1 with chests filled.');
    expect(step(SKYBLOCK, 'start').stateWords).toBe('1 of 3 parts set.');
    expect(part(SKYBLOCK, 'spawn')?.state).toBe(
      'Players start on the starting building, at x 5, y 3, z 3 from its corner.',
    );
    expect(part(SKYBLOCK, 'adventure')?.done).toBe(false);
    expect(mapProgress(mapSteps(SKYBLOCK))).toEqual({ done: 4, of: 4 });
  });

  it('the Blossom isles example: no story yet; Chests and containers opens the island', () => {
    expect(states(BLOSSOM)).toEqual(['done', 'done', 'done', 'to-do', 'ready', 'ready']);
    expect(step(BLOSSOM, 'world').stateWords).toBe('Set up: sky islands.');
    const chests = step(BLOSSOM, 'buildings').buttons.find((button) => button.id === 'chests');
    expect(chests?.open).toEqual({
      type: 'open',
      elementId: 'msm_examples:blossom_isles/island',
      pointer: null,
    });
    expect(step(BLOSSOM, 'story').stateWords).toBe('No stories, goals or dialogs yet.');
  });

  it('a Bed Wars-style game: the lobby sets the start and adventure mode', () => {
    expect(states(BED_BATTLE)).toEqual(['to-do', 'to-do', 'done', 'to-do', 'ready', 'ready']);
    expect(step(BED_BATTLE, 'start').stateWords).toBe('2 of 3 parts set.');
    expect(part(BED_BATTLE, 'spawn')?.state).toBe('Players wait in the lobby at x 4, y 121, z 4.');
    expect(part(BED_BATTLE, 'spawn')?.buttons[0]?.open).toEqual({
      type: 'open',
      elementId: 'demo:beds',
      pointer: '/lobby/spawn',
    });
    expect(part(BED_BATTLE, 'adventure')?.state).toMatch(/^On \(set by the lobby\)/);
    expect(part(BED_BATTLE, 'adventure')?.buttons).toEqual([]);
    expect(part(BED_BATTLE, 'can-break')?.done).toBe(false);
    expect(part(BED_BATTLE, 'can-break')?.buttons[0]?.open).toEqual({
      type: 'open',
      elementId: 'demo:base_kit',
      pointer: null,
    });
    expect(step(BED_BATTLE, 'world').buttons[0]?.open).toEqual({
      type: 'make',
      kind: 'msm:world_setup',
    });
  });

  it('a Spleef game: the floor gives the tool that breaks only the floor', () => {
    expect(part(SPLEEF, 'can-break')?.state).toBe(
      '1 thing gives a tool that breaks only chosen blocks.',
    );
    expect(part(SPLEEF, 'adventure')?.state).toMatch(/^On \(set by the floor\)/);
    expect(part(SPLEEF, 'spawn')?.buttons[0]?.label).toBe('Add a lobby');
    expect(part(SPLEEF, 'spawn')?.buttons[0]?.open).toEqual({
      type: 'open',
      elementId: 'demo:spleef',
      pointer: '/lobby',
    });
    expect(step(SPLEEF, 'story').stateWords).toBe('1 goal and 1 dialog.');
  });

  it('an empty mod: nothing done, nothing to play yet', () => {
    expect(states(EMPTY)).toEqual(['to-do', 'to-do', 'to-do', 'to-do', 'not-ready', 'not-ready']);
    expect(mapProgress(mapSteps(EMPTY))).toEqual({ done: 0, of: 4 });
    expect(part(EMPTY, 'can-break')?.buttons[0]?.open).toEqual({ type: 'make', kind: 'msm:kit' });
  });

  it('counts a kit item with can_break', () => {
    const kit = (BED_BATTLE.namespaces[0]?.elements ?? []).find(
      (one) => one.id === 'demo:base_kit',
    );
    if (kit === undefined) throw new Error('no kit');
    const withBreak = {
      ...BED_BATTLE,
      namespaces: [
        {
          ...(BED_BATTLE.namespaces[0] as Project['namespaces'][number]),
          elements: [
            ...(BED_BATTLE.namespaces[0]?.elements ?? []).filter((one) => one !== kit),
            {
              ...kit,
              data: {
                name: 'Pick',
                clear_first: true,
                items: [
                  {
                    item: 'minecraft:iron_pickaxe',
                    count: 1,
                    components: { 'minecraft:can_break': { blocks: 'minecraft:white_wool' } },
                  },
                ],
              },
            },
          ],
        },
      ],
    } as Project;
    expect(part(withBreak, 'can-break')?.done).toBe(true);
  });

  it('a building’s chest counts as filled with items or a loot table only', () => {
    const template = (nbt: string) =>
      ({
        id: 'demo:b',
        kind: 'minecraft:structure_template',
        data: { block_entities: [{ nbt, pos: [0, 0, 0] }] },
      }) as unknown as Parameters<typeof hasFilledContainer>[0];
    expect(hasFilledContainer(template('{id:"minecraft:chest"}'))).toBe(false);
    expect(hasFilledContainer(template('{Items:[],id:"minecraft:chest"}'))).toBe(true);
    expect(hasFilledContainer(template('{LootTable:"a:b",id:"minecraft:barrel"}'))).toBe(true);
  });

  it('hides the buttons whose handler the host lacks', () => {
    const buttons = step(BED_BATTLE, 'buildings').buttons;
    expect(visibleButtons(buttons, {}).map((button) => button.id)).toEqual([]);
    expect(visibleButtons(buttons, { onBringBuilds: () => {} }).map((b) => b.id)).toEqual([
      'bring-builds',
    ]);
    // A mod with buildings opens Chests and containers on one of them, with or without a handler.
    expect(visibleButtons(step(SKYBLOCK, 'buildings').buttons, {}).map((b) => b.id)).toEqual([
      'chests',
    ]);
    expect(visibleButtons(step(EMPTY, 'story').buttons, {}).length).toBe(3);
  });

  it('every word is plain', () => {
    for (const project of [ADVENTURE, SKYBLOCK, BLOSSOM, BED_BATTLE, SPLEEF, HUNT, EMPTY]) {
      for (const entry of mapSteps(project)) {
        const words = [
          entry.title,
          entry.why,
          entry.stateWords,
          ...entry.buttons.map((button) => button.label),
          ...entry.parts.flatMap((one) => [
            one.label,
            one.state,
            ...one.buttons.map((button) => button.label),
          ]),
        ];
        for (const text of words) expect(forbiddenIn(text), text).toEqual([]);
      }
      for (const row of shareRows(project, ALL)) {
        for (const text of [row.label, row.sentence, row.state]) {
          expect(forbiddenIn(text), text).toEqual([]);
        }
      }
    }
  });
});

describe('the Test and share rows', () => {
  it('lists every way in order when the host provides every handler', () => {
    expect(shareRows(BED_BATTLE, ALL).map((row) => row.label)).toEqual([
      'Try it',
      'Watch a round',
      'Play my game',
      'Play with friends',
      'Export as a data pack',
      'Export as a map',
      'Add to a modpack',
      'Export as a Paper plugin',
    ]);
  });

  it('shows only the rows whose handler is present', () => {
    expect(shareRows(BED_BATTLE, {})).toEqual([]);
    expect(
      shareRows(BED_BATTLE, { onTryIt: () => {}, onExportMap: () => {} }).map((row) => row.id),
    ).toEqual(['try-it', 'export-map']);
  });

  it('says what needs a game', () => {
    const watch = shareRows(EMPTY, ALL).find((row) => row.id === 'watch-round');
    expect(watch?.ready).toBe(false);
    expect(watch?.state).toBe('Needs a game: pick a game type on the Game tab.');
    const ready = shareRows(BED_BATTLE, ALL).find((row) => row.id === 'watch-round');
    expect(ready?.ready).toBe(true);
    expect(ready?.state).toBe('Ready to play a round of Bed battle.');
  });
});
