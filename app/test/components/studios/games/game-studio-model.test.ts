/**
 * B732: the Game and Kit Studios' pure parts: the words of the Lifesteal set-up, recipes in and
 * out of the grid, what a game is made of, a kit as a player holds it, and the live round played
 * headless on a game's real lowered files (an edit to the hearts per kill changes the round's
 * lines).
 */
import type { Element } from '@msm/core';
import { builtInTargets } from '@msm/targets';
import { describe, expect, it } from 'vitest';
import {
  atZeroLabels,
  durationUnitOf,
  durationWords,
  gameTypeWords,
  madeOf,
  madeOfWords,
  mechanicsOf,
  missingMechanics,
  modPartsOf,
  recipeCells,
  recipeFromCells,
  recipeWords,
} from '../../../../src/renderer/src/studios/games/game-sections/game-model';
import { HEART_RECIPE } from '../../../../src/renderer/src/studios/games/game-sections/HeartsSection';
import {
  DOT_RADIUS,
  isRoundPlay,
  lowerRoundFiles,
  playRound,
  roundElements,
  sceneMarks,
} from '../../../../src/renderer/src/studios/games/game-sections/round-play';
import { kitWords } from '../../../../src/renderer/src/studios/games/KitStudio';
import { kitView, slotPlace, slotWords } from '../../../../src/renderer/src/studios/games/kit-view';
import { LIFESTEAL, SPLEEF } from '../../gamehub/round-support';

const bundle = builtInTargets[0] as (typeof builtInTargets)[number];

const projectOf = (elements: readonly Element[]) => ({
  formatVersion: 1 as const,
  name: 'Demo',
  targets: [],
  plugins: [],
  settings: {},
  namespaces: [{ name: 'demo', elements: [...elements], assets: [] }],
});

describe('the Game Studio words', () => {
  it('words the Lifesteal set-up as the mock-up does', () => {
    expect(gameTypeWords('lifesteal').sentence).toBe(
      'Hearts move from the loser to the winner of every fight.',
    );
    expect(atZeroLabels(3)).toEqual({
      spectate: 'Watch as a spectator until the next round',
      kept_out: 'Are kept out for a time',
      start_again: 'Start again with 3 hearts',
    });
    expect(recipeWords(HEART_RECIPE)).toBe('4 diamond blocks, 4 netherite scraps and a totem');
    expect(durationWords(3600)).toBe('1 hour');
    expect(durationWords(5400)).toBe('90 minutes');
    expect(durationUnitOf(172_800)).toBe('days');
  });

  it('turns a recipe into its grid and back', () => {
    const cells = recipeCells(HEART_RECIPE);
    expect(cells[4]).toBe('minecraft:totem_of_undying');
    expect(recipeFromCells(cells)).toEqual({
      pattern: ['ABA', 'BCB', 'ABA'],
      key: {
        A: 'minecraft:diamond_block',
        B: 'minecraft:netherite_scrap',
        C: 'minecraft:totem_of_undying',
      },
    });
    // Empty edge rows and columns are cut.
    const small = ['', '', '', '', 'minecraft:stick', '', '', 'minecraft:stick', ''];
    expect(recipeFromCells(small)).toEqual({ pattern: ['A', 'A'], key: { A: 'minecraft:stick' } });
    expect(recipeFromCells(Array(9).fill(''))).toBeUndefined();
  });

  it('lists the mechanics in order and those still to add', () => {
    const game = (LIFESTEAL[0] as Element).data;
    expect(mechanicsOf(game).map((one) => one.type)).toEqual(['hearts']);
    expect(missingMechanics(game)).not.toContain('hearts');
    expect(missingMechanics(game)).toContain('border');
  });

  it('says what a game is made of', () => {
    const made = madeOf(
      [
        {
          path: 'data/demo/function/game/tick.mcfunction',
          layer: 'datapack',
          text: 'scoreboard objectives add demo.hearts dummy',
        },
        { path: 'data/demo/function/game/load.mcfunction', layer: 'datapack' },
        { path: 'data/demo/recipe/heart.json', layer: 'datapack' },
      ],
      1,
    );
    expect(madeOfWords(made)).toBe(
      'Plays without mods: a data pack with 2 functions, 1 recipe, a scoreboard and a timer.',
    );
    const needs = madeOf([{ path: 'data/demo/function/a.mcfunction', layer: 'mod' }], 0);
    expect(madeOfWords(needs)).toMatch(/^Needs MSM’s mod: /);
  });
});

describe('a kit on a player', () => {
  it('reads slot names', () => {
    expect(slotPlace('hotbar.3')).toEqual({ at: 'place', index: 3 });
    expect(slotPlace('inventory.0')).toEqual({ at: 'place', index: 9 });
    expect(slotPlace('weapon.mainhand')).toEqual({ at: 'place', index: 0 });
    expect(slotPlace('weapon.offhand')).toEqual({ at: 'off_hand' });
    expect(slotPlace('armor.chest')).toEqual({ at: 'armour', piece: 'chest' });
    expect(slotPlace('enderchest.0')).toEqual({ at: 'elsewhere' });
    expect(slotWords('inventory.10')).toBe('Inventory row 2, place 2');
    expect(slotWords('hotbar.0')).toBe('Hotbar 1');
  });

  it('fills places as give does: slots first named, then stacks, then the first free place', () => {
    const view = kitView({
      name: 'Fighter',
      clear_first: true,
      items: [
        { item: 'minecraft:iron_sword', count: 1, slot: 'hotbar.0' },
        { item: 'minecraft:bread', count: 40 },
        { item: 'minecraft:bread', count: 40 },
        { item: 'minecraft:arrow', count: 5, slot: 'enderchest.0' },
      ],
      armour: { head: { item: 'minecraft:iron_helmet' } },
      off_hand: { item: 'minecraft:shield' },
      effects: [{ effect: 'minecraft:speed', seconds: 30, amplifier: 1 }],
    });
    expect(view.hotbar[0]).toEqual({ item: 'minecraft:iron_sword', count: 1, from: 0 });
    expect(view.hotbar[1]).toEqual({ item: 'minecraft:bread', count: 64, from: 1 });
    expect(view.hotbar[2]).toEqual({ item: 'minecraft:bread', count: 16, from: 2 });
    expect(view.armour.head?.item).toBe('minecraft:iron_helmet');
    expect(view.offHand?.item).toBe('minecraft:shield');
    expect(view.elsewhere).toEqual([{ slot: 'enderchest.0', item: 'minecraft:arrow' }]);
    expect(view.effects).toEqual([
      { effect: 'minecraft:speed', seconds: 30, level: 2, hideParticles: false },
    ]);
    expect(kitWords(view)).toBe('81 items, 2 things worn or held and 1 effect');
  });

  it('counts what does not fit', () => {
    const items = Array.from({ length: 36 }, () => ({ item: 'minecraft:dirt', count: 64 }));
    items.push({ item: 'minecraft:stone', count: 3 });
    expect(kitView({ items }).left).toBe(3);
  });
});

describe('the live round', () => {
  const play = async (elements: readonly Element[], perKill?: number) => {
    const game = elements.find((one) => one.kind === 'msm:game') as Element;
    const edited =
      perKill === undefined
        ? game
        : ({
            ...game,
            data: {
              ...(game.data as object),
              mechanics: [
                {
                  ...((game.data as { mechanics: object[] }).mechanics[0] as object),
                  per_kill: perKill,
                },
              ],
            },
          } as Element);
    const project = projectOf(elements.map((one) => (one.id === game.id ? edited : one)));
    const round = roundElements(project, edited);
    const files = await lowerRoundFiles(round, bundle.target);
    return playRound({ files, elements: round, gameId: game.id, target: bundle.target });
  };

  it('plays Lifesteal and follows an edit to the hearts per kill', async () => {
    const one = await play(LIFESTEAL);
    if (!isRoundPlay(one)) throw new Error(JSON.stringify(one));
    expect(one.won).toBe(true);
    expect(one.lines).toContain('Alex took a heart from Sam.');
    expect(one.frames.length).toBeGreaterThan(2);
    expect(one.frames[0]?.players.map((player) => player.name)).toEqual(['Alex', 'Sam', 'Kai']);
    expect(one.strip.map((part) => part.state)).toContain('playing');
    const two = await play(LIFESTEAL, 2);
    if (!isRoundPlay(two)) throw new Error(JSON.stringify(two));
    expect(two.lines).toContain('Alex took 2 hearts from Sam.');
    expect(two.lines).not.toContain('Alex took a heart from Sam.');
  });

  it('B890: the last picture of a Lifesteal round shows the hearts as the round ended them', async () => {
    const one = await play(LIFESTEAL);
    if (!isRoundPlay(one)) throw new Error(JSON.stringify(one));
    const last = one.frames.at(-1);
    expect(last?.state).not.toBe('playing');
    // The hand-back puts the most health back as the round ends; the picture keeps the result.
    const hearts = Object.fromEntries(last?.players.map((p) => [p.name, p.hearts]) ?? []);
    expect(hearts.Alex).toBeGreaterThan(10);
    expect(hearts.Sam).toBeLessThan(10);
    expect(hearts.Kai).toBeLessThan(10);
    const lastPlaying = one.frames.filter((frame) => frame.state === 'playing').at(-1);
    expect(last?.players.map((p) => p.hearts)).toEqual(lastPlaying?.players.map((p) => p.hearts));
  });

  it('B890: players standing together are spread, and no name covers another', () => {
    const names = ['Alex', 'Sam', 'Kai', 'Robin', 'Jo', 'Ann', 'Bea'];
    const marks = sceneMarks(names.map((name, i) => ({ name, x: 24 + (i % 2) * 0.5, y: 24 })));
    for (const [i, a] of marks.entries()) {
      for (const b of marks.slice(i + 1)) {
        expect(Math.hypot(a.x - b.x, a.y - b.y)).toBeGreaterThanOrEqual(DOT_RADIUS * 2);
        const wide = (m: typeof a) => m.name.length * 1.25;
        const apart =
          a.labelX + wide(a) <= b.labelX ||
          b.labelX + wide(b) <= a.labelX ||
          Math.abs(a.labelY - b.labelY) >= 2.2;
        expect(apart, `${a.name} and ${b.name}`).toBe(true);
      }
    }
    // A player alone keeps the spot.
    expect(sceneMarks([{ name: 'Alex', x: 10, y: 12 }])[0]).toMatchObject({ x: 10, y: 12 });
    expect(sceneMarks(names.map((name) => ({ name, x: 5, y: 5 })))).toEqual(
      sceneMarks(names.map((name) => ({ name, x: 5, y: 5 }))),
    );
  });

  it('lowers the floor with its area copied in and plays Spleef', async () => {
    const [area, game] = SPLEEF as [Element, Element];
    const bare = {
      ...game,
      data: {
        ...(game.data as object),
        mechanics: (game.data as { mechanics: { [key: string]: unknown }[] }).mechanics.map(
          ({ from: _from, to: _to, ...rest }) => rest,
        ),
      },
    } as Element;
    const round = roundElements(projectOf([area, bare]), bare);
    expect(round.map((one) => one.id)).toEqual(['demo:floor', 'demo:spleef']);
    const floor = ((round[1] as Element).data as { mechanics: { from?: unknown }[] }).mechanics[0];
    expect(floor?.from).toEqual([0, 64, 0]);
    const played = await play(SPLEEF);
    expect(isRoundPlay(played) && played.won).toBe(true);
  });

  it('says when a type has no round to show', async () => {
    const custom = {
      ...(LIFESTEAL[0] as Element),
      data: { ...((LIFESTEAL[0] as Element).data as object), type: 'custom' },
    } as Element;
    const round = roundElements(projectOf([custom]), custom);
    const files = await lowerRoundFiles(round, bundle.target);
    const result = playRound({ files, elements: round, gameId: custom.id, target: bundle.target });
    expect(result).toEqual({ reason: 'no-script', type: 'custom' });
  });
});

describe('What it is made of counts the mod parts naming the game (B892)', () => {
  const files = [
    {
      path: 'data/jail/function/msm_games/game/yard/sell.mcfunction',
      layer: 'datapack',
      text: 'scoreboard objectives add jail.yard.money dummy',
    },
  ];
  const sell = {
    id: 'jail:sell',
    kind: 'msm:command',
    data: { function: 'jail:msm_games/game/yard/sell' },
  };
  const hud = {
    id: 'jail:money',
    kind: 'msm:hud',
    data: { value: { objective: 'jail.yard.money' } },
  };
  const other = { id: 'jail:home', kind: 'msm:command', data: { function: 'jail:go_home' } };
  it('a command or HUD line naming its function or score makes it need the mod', () => {
    expect(modPartsOf(files, new Set(), [sell, hud, other])).toBe(2);
    expect(madeOfWords(madeOf(files, 0, 2))).toMatch(/^Needs MSM’s mod: /);
  });
  it('none naming it, or data pack kinds, leave it playing without mods', () => {
    const recipe = {
      id: 'jail:r',
      kind: 'minecraft:recipe',
      data: { f: 'jail:msm_games/game/yard/sell' },
    };
    expect(modPartsOf(files, new Set(), [other, recipe])).toBe(0);
    expect(madeOfWords(madeOf(files, 0, 0))).toMatch(/^Plays without mods: /);
  });
});
