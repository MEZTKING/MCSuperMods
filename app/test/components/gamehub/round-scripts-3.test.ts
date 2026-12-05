/**
 * Round scripts 3 (B882, ADR 0132 D10, practice players 3): batch 3's steps, each driven from a
 * script and from Try it's panel (carry a flag home, hold a hill, mine, sell, rank up, choose a
 * kit, go home, choose a game on the main lobby), their words, the mechanics' readers as
 * `games.mcdoc` has them, and the round's marks with What happened's lines ("Ann took the red
 * flag.", "Sam sold 64 stone for 128.") on both targets.
 *
 * Batch 3's mechanics lower to nothing until their briefs (B884 to B888), so the games here are
 * played on small stand-in data packs written in this file the way the B880 spike built them
 * (K35, K36, K39 to K41, K45): a banner put on the head and set back at home, a hill read from
 * who stands on it, `clear` counted into money, a rank score raised by `/trigger`. The batch 1
 * and 2 scripts' own tests (`round-scripts.test.ts`, `round-scripts-2.test.ts`) still play them.
 */
import type { Element, Json, Target } from '@msm/plugin-api';
import { LocalWorldSource } from '@msm/sim';
import { builtInTargets } from '@msm/targets';
import { describe, expect, it } from 'vitest';
import {
  flagsOf,
  GameActions,
  hasHome,
  hillsOf,
  kitChoicesOf,
  mainLobbyOf,
  marksLines,
  minesOf,
  playRoundHeadless,
  RoundPlayer,
  type RoundScript,
  ranksOf,
  roundFactsOf,
  roundMarks,
  SCRIPT_ACTIONS,
  sellingOf,
  stepWords,
} from '../../../src/renderer/src/gamehub/rounds';
import { gameChoicesFor } from '../../../src/renderer/src/tryit/games/PracticePlayers';
import { element } from './round-support';

const area = (id: string, name: string, from: Json, to: Json): Element =>
  element('msm:area', id, { name, dimension: 'minecraft:overworld', from, to });

/** A batch 3 game as `games.mcdoc` has it (B881): every new mechanic at once. */
const GAME: Element[] = [
  element('msm:team', 'demo:red', { name: 'Red', colour: 'red' }),
  element('msm:team', 'demo:blue', { name: 'Blue', colour: 'blue' }),
  element('msm:kit', 'demo:archer', { name: 'Archer', items: [] }),
  element('msm:kit', 'demo:knight', { name: 'Knight', items: [] }),
  area('demo:red_base', 'Red base', [0, 64, 0], [2, 66, 2]),
  area('demo:blue_base', 'Blue base', [12, 64, 0], [14, 66, 2]),
  area('demo:hill', 'Hill', [6, 64, 8], [8, 66, 10]),
  area('demo:mine_a', 'Mine area', [2, 64, 14], [5, 65, 17]),
  area('demo:sell', 'Sell area', [10, 64, 14], [11, 65, 15]),
  element('msm:game', 'demo:ctf', {
    type: 'capture_the_flag',
    name: 'Flags',
    players: { min: 2, max: 8 },
    round: { kind: 'rounds', start: 'command', countdown: 0, win: [], after: 'stay' },
    mechanics: [
      {
        type: 'flag',
        flags: [
          { team: 'demo:red', at: [1, 64, 1], base: 'demo:red_base' },
          { team: 'demo:blue', at: [13, 64, 1], base: 'demo:blue_base' },
        ],
        worn: true,
        glows: true,
        home_after_seconds: 15,
        teammate_returns: true,
        needs_own_flag_home: true,
        captures: 'demo:captures',
      },
      {
        type: 'hill',
        hills: ['demo:hill'],
        points: 'demo:points',
        points_per_second: 1,
        contested: 'nobody',
        by: 'teams',
      },
      {
        type: 'mines',
        mines: [
          {
            name: 'Mine A',
            area: 'demo:mine_a',
            blocks: [{ block: 'minecraft:stone', weight: 1 }],
            refill_seconds: 300,
            exit: [6, 64, 16],
          },
        ],
      },
      {
        type: 'selling',
        prices: [{ item: 'minecraft:stone', price: 2 }],
        money: 'demo:money',
        ways: ['trigger', 'area'],
        area: 'demo:sell',
        shows: ['sidebar'],
      },
      {
        type: 'ranks',
        ranks: [
          { id: 'a', name: 'A', price: 0, colour: 'gray' },
          { id: 'b', name: 'B', price: 100, colour: 'green' },
        ],
        last: 'nothing',
      },
      {
        type: 'kit_choice',
        kits: [
          { kit: 'demo:archer', icon: 'minecraft:bow' },
          { kit: 'demo:knight', name: 'Sword', icon: 'minecraft:iron_sword' },
        ],
        when: 'lobby',
        default_kit: 'demo:archer',
        choose_seconds: 20,
      },
      {
        type: 'own_islands',
        island: 'demo:island',
        per: 'player',
        origin: [0, 64, 0],
        step: 100,
        columns: 4,
        spawn: [2, 3, 2],
        home: true,
      },
    ],
  }),
  element('msm:game', 'demo:spleef', { type: 'spleef', name: 'Spleef', mechanics: [] }),
  area('demo:pad_flags', 'Flags pad', [-6, 64, 0], [-4, 64, 2]),
  area('demo:pad_spleef', 'Spleef pad', [-6, 64, 6], [-4, 64, 8]),
  element('msm:main_lobby', 'hub:lobby', {
    name: 'Hub',
    spawn: [-5, 65, 4],
    choose: 'walk',
    after_round: 'back_here',
    games: [
      { game: 'demo:ctf', icon: 'minecraft:white_banner', pad: 'demo:pad_flags' },
      {
        game: 'demo:spleef',
        name: 'Snow fight',
        icon: 'minecraft:snowball',
        pad: 'demo:pad_spleef',
      },
    ],
  }),
];

/** Fills the boxes a stand-in game needs: the floor, the flags at home, the mine. */
const SETUP = [
  'fill -8 63 -2 18 63 20 minecraft:smooth_stone',
  'setblock 1 64 1 minecraft:red_banner',
  'setblock 13 64 1 minecraft:blue_banner',
  'fill 2 64 14 5 65 17 minecraft:stone',
];

/** The stand-in data pack: K35's flag, K40's selling, K41's ranks and the triggers. */
const LOAD = [
  'team add demo.red "Red"',
  'team modify demo.red color red',
  'team add demo.blue "Blue"',
  'team modify demo.blue color blue',
  'scoreboard objectives add demo.captures dummy',
  'scoreboard objectives add demo.money dummy',
  'scoreboard objectives add demo.sold dummy',
  'scoreboard objectives add demo.msm_rank dummy',
  'scoreboard objectives add demo.msm_sell trigger',
  'scoreboard objectives add demo.msm_rankup trigger',
  'scoreboard objectives add demo.msm_kit trigger',
  'scoreboard objectives add demo.msm_home trigger',
  'scoreboard objectives add hub.msm_pick trigger',
  'scoreboard objectives add hub.msm_game_vote trigger',
];
const TICK = [
  'scoreboard players enable @a demo.msm_sell',
  'scoreboard players enable @a demo.msm_rankup',
  'scoreboard players enable @a demo.msm_kit',
  'scoreboard players enable @a demo.msm_home',
  'scoreboard players enable @a hub.msm_pick',
  'execute as @a[team=demo.blue,tag=!demo.carry] if entity @s[x=0,y=64,z=0,dx=2,dy=2,dz=2] if block 1 64 1 minecraft:red_banner run function demo:test/take_red',
  'execute as @a[team=demo.blue,tag=demo.carry] if entity @s[x=12,y=64,z=0,dx=2,dy=2,dz=2] run function demo:test/capture_red',
  'execute as @a[scores={demo.msm_sell=1..}] run function demo:test/sell',
  'execute as @a[x=10,y=64,z=14,dx=1,dy=1,dz=1] if items entity @s container.* minecraft:stone run function demo:test/sell',
  'execute as @a[scores={demo.msm_rankup=1..}] run function demo:test/rank_up',
];
const FUNCTIONS: Record<string, readonly string[]> = {
  load: LOAD,
  tick: TICK,
  take_red: [
    'setblock 1 64 1 minecraft:air',
    'item replace entity @s armor.head with minecraft:red_banner[minecraft:enchantments={"minecraft:vanishing_curse":1}]',
    'effect give @s minecraft:glowing infinite 0 true',
    'tag @s add demo.carry',
  ],
  capture_red: [
    'item replace entity @s armor.head with minecraft:air',
    'effect clear @s minecraft:glowing',
    'setblock 1 64 1 minecraft:red_banner',
    'tag @s remove demo.carry',
    'scoreboard players add #blue demo.captures 1',
  ],
  sell: [
    'execute store result score @s demo.sold run clear @s minecraft:stone',
    'scoreboard players operation @s demo.money += @s demo.sold',
    'scoreboard players operation @s demo.money += @s demo.sold',
    'scoreboard players set @s demo.msm_sell 0',
  ],
  rank_up: [
    'execute if score @s demo.money matches 100.. run scoreboard players add @s demo.msm_rank 1',
    'execute if score @s demo.money matches 100.. run scoreboard players remove @s demo.money 100',
    'scoreboard players set @s demo.msm_rankup 0',
  ],
};

function files(): Map<string, string> {
  const out = new Map<string, string>();
  for (const [name, lines] of Object.entries(FUNCTIONS)) {
    out.set(`data/demo/function/test/${name}.mcfunction`, lines.join('\n'));
  }
  out.set('data/minecraft/tags/function/load.json', JSON.stringify({ values: ['demo:test/load'] }));
  out.set('data/minecraft/tags/function/tick.json', JSON.stringify({ values: ['demo:test/tick'] }));
  return out;
}

const FACTS = roundFactsOf(GAME, 'demo:ctf');
const LOBBY = mainLobbyOf(GAME);

function sourceOf(target: Target): LocalWorldSource {
  const source = new LocalWorldSource({
    files: files(),
    target: target as never,
    seed: 7,
    logLimit: 100_000,
  });
  return source;
}

/** A script of `steps` for the stand-in game, its places all in the test area. */
function scriptOf(players: readonly string[], steps: RoundScript['steps']): RoundScript {
  return {
    type: 'capture_the_flag',
    starter: 'capture-the-flag',
    players,
    steps,
    focus: () => [
      [-8, 64, -2],
      [18, 66, 20],
    ],
  };
}

/** Plays a script headless after the setup lines, and returns its lines. */
function play(target: Target, script: RoundScript, maxTicks = 1200): string[] {
  if (FACTS === undefined) throw new Error('no game');
  const source = sourceOf(target);
  // The setup runs once the corner is set: the first scripted step at 0 does it.
  const withSetup: RoundScript = {
    ...script,
    steps: (facts) => script.steps(facts),
  };
  const original = source.tick.bind(source);
  let first = true;
  source.tick = () => {
    original();
    if (first) {
      first = false;
      for (const line of SETUP) source.functions.runLine(line, { as: null, quiet: true });
    }
  };
  return [...playRoundHeadless(source, withSetup, FACTS, { maxTicks }).lines];
}

const TARGETS: readonly Target[] = builtInTargets.map((bundle) => bundle.target);

describe('round script steps 3', () => {
  it('names every action, batch 3 included', () => {
    expect(SCRIPT_ACTIONS).toEqual(
      expect.arrayContaining([
        'carry',
        'hold',
        'mine',
        'sell',
        'rank_up',
        'choose_kit',
        'go_home',
        'choose_game',
      ]),
    );
  });

  it('says each new step in plain words', () => {
    const name = (ref: unknown) => (typeof ref === 'string' ? ref : 'Bob');
    expect(
      stepWords(
        { do: 'carry', who: 'Ann', from: { flagOf: 'demo:red' }, to: { baseOf: 'demo:blue' } },
        name,
      ),
    ).toBe('Ann goes for the flag.');
    expect(stepWords({ do: 'hold', who: 'Ann', at: { hill: 0 }, seconds: 5 }, name)).toBe(
      'Ann stands on the hill for 5 seconds.',
    );
    expect(stepWords({ do: 'mine', who: 'Sam', at: { mine: 'Mine A' } }, name)).toBe('Sam mines.');
    expect(stepWords({ do: 'sell', who: 'Sam' }, name)).toBe('Sam sells.');
    expect(stepWords({ do: 'sell', who: 'Sam', by: 'area' }, name)).toBe('Sam walks in to sell.');
    expect(stepWords({ do: 'rank_up', who: 'Sam' }, name)).toBe('Sam ranks up.');
    expect(stepWords({ do: 'choose_kit', who: 'Ann', kit: 'demo:knight' }, name, FACTS)).toBe(
      'Ann chose the Sword kit.',
    );
    expect(stepWords({ do: 'go_home', who: 'Ann' }, name)).toBe('Ann goes home.');
    expect(
      stepWords({ do: 'choose_game', who: 'Ann', game: 'demo:spleef' }, name, FACTS, LOBBY),
    ).toBe('Ann chose Snow fight.');
    expect(
      stepWords(
        { do: 'choose_game', who: 'Ann', game: 'demo:ctf', by: 'vote' },
        name,
        FACTS,
        LOBBY,
      ),
    ).toBe('Ann voted for Flags.');
  });

  it('reads the mechanics as games.mcdoc has them', () => {
    if (FACTS === undefined) throw new Error('no game');
    expect(flagsOf(FACTS).map((one) => [one.team, one.at, one.baseId])).toEqual([
      ['demo.red', [1, 64, 1], 'demo:red_base'],
      ['demo.blue', [13, 64, 1], 'demo:blue_base'],
    ]);
    expect(hillsOf(FACTS)).toEqual([
      { id: 'demo:hill', name: 'Hill', box: { from: [6, 64, 8], to: [8, 66, 10] } },
    ]);
    expect(minesOf(FACTS).map((one) => [one.name, one.areaId, one.exit])).toEqual([
      ['Mine A', 'demo:mine_a', [6, 64, 16]],
    ]);
    expect(sellingOf(FACTS)).toMatchObject({
      money: 'demo.money',
      prices: [{ item: 'minecraft:stone', price: 2 }],
      ways: ['trigger', 'area'],
    });
    expect(ranksOf(FACTS).map((one) => one.name)).toEqual(['A', 'B']);
    expect(kitChoicesOf(FACTS).map((one) => one.name)).toEqual(['Archer', 'Sword']);
    expect(hasHome(FACTS)).toBe(true);
    expect(LOBBY).toMatchObject({
      namespace: 'hub',
      choose: 'walk',
      games: [
        { game: 'demo:ctf', name: 'Flags', padId: 'demo:pad_flags' },
        { game: 'demo:spleef', name: 'Snow fight', padId: 'demo:pad_spleef' },
      ],
    });
  });

  it('offers each step in the panel, from the game itself', () => {
    if (FACTS === undefined) throw new Error('no game');
    const view = {
      name: 'Ann',
      online: true,
      dead: false,
      health: 20,
      most: 20,
      team: 'demo.blue',
      colour: 'blue',
      gameMode: 'survival',
      pos: [0, 64, 0] as const,
      walking: false,
    };
    const labels = gameChoicesFor(view, FACTS, LOBBY).map((one) => one.label);
    expect(labels).toEqual([
      'Takes the red flag home',
      'Holds Hill for 10 seconds',
      'Mines in Mine A',
      'Sells (/trigger)',
      'Walks into the sell area',
      'Ranks up',
      'Chooses the Archer kit',
      'Chooses the Sword kit',
      'Goes home',
      'Walks onto Flags’s pad',
      'Walks onto Snow fight’s pad',
    ]);
    expect(gameChoicesFor({ ...view, online: false }, FACTS, LOBBY)).toEqual([]);
  });

  it('says the marks as they change', () => {
    if (FACTS === undefined) throw new Error('no game');
    const before = {
      flags: [{ team: 'demo.red', words: 'Red', colour: 'red', home: true, carrier: null }],
      hills: [{ id: 'demo:hill', name: 'Hill', on: [], holder: null, colour: null }],
      mines: [{ name: 'Mine A', left: 32, size: 32 }],
    };
    const after = {
      flags: [{ team: 'demo.red', words: 'Red', colour: 'red', home: false, carrier: 'Ann' }],
      hills: [{ id: 'demo:hill', name: 'Hill', on: ['demo.blue'], holder: 'Blue', colour: 'blue' }],
      mines: [{ name: 'Mine A', left: 16, size: 32 }],
    };
    const none = () => undefined;
    expect(marksLines(undefined, after, FACTS, none, none)).toEqual([]);
    expect(marksLines(before, after, FACTS, none, none)).toEqual([
      'Ann took the red flag.',
      'Blue holds Hill.',
      'Mine A is 50 % full.',
    ]);
    expect(marksLines(after, before, FACTS, none, none)).toEqual([
      'The red flag is home.',
      'Nobody holds Hill.',
      'Mine A filled up again.',
    ]);
  });

  for (const target of TARGETS) {
    describe(`on ${target.id}`, () => {
      it('carries the red flag home: taken, worn, captured', () => {
        const lines = play(
          target,
          scriptOf(['Ann'], () => [
            {
              at: 0,
              action: { do: 'join', who: 'Ann', team: 'demo.blue', at: { pos: [13, 64, 4] } },
            },
            {
              at: 20,
              action: {
                do: 'carry',
                who: 'Ann',
                from: { flagOf: 'demo:red' },
                to: { baseOf: { of: 'Ann' } },
                thing: 'the red flag',
              },
            },
            { at: 400, action: { do: 'stop', who: 'Ann' } },
          ]),
        );
        const took = lines.indexOf('Ann took the red flag.');
        const captured = lines.indexOf('Ann captured the red flag.');
        expect(took, lines.join('\n')).toBeGreaterThanOrEqual(0);
        expect(captured).toBeGreaterThan(took);
      });

      it('holds the hill, contested, then nobody', () => {
        const lines = play(
          target,
          scriptOf(['Ann', 'Sam'], () => [
            {
              at: 0,
              action: { do: 'join', who: 'Ann', team: 'demo.blue', at: { pos: [7, 64, 4] } },
            },
            {
              at: 0,
              action: { do: 'join', who: 'Sam', team: 'demo.red', at: { pos: [7, 64, 14] } },
            },
            { at: 10, action: { do: 'hold', who: 'Ann', at: { hill: 0 }, seconds: 4 } },
            { at: 50, action: { do: 'hold', who: 'Sam', at: { hill: 0 }, seconds: 1 } },
            { at: 300, action: { do: 'stop', who: 'Ann' } },
          ]),
        );
        const held = lines.indexOf('Blue holds Hill.');
        const contested = lines.indexOf('Hill is contested.');
        expect(held, lines.join('\n')).toBeGreaterThanOrEqual(0);
        expect(contested).toBeGreaterThan(held);
        expect(lines.indexOf('Nobody holds Hill.')).toBeGreaterThan(contested);
      });

      it('mines, sells by trigger and by the area, and ranks up', () => {
        const lines = play(
          target,
          scriptOf(['Sam'], () => [
            { at: 0, action: { do: 'join', who: 'Sam', at: { pos: [6, 64, 16] } } },
            { at: 5, action: { do: 'type', who: 'Sam', line: '/gamemode survival' } },
            { at: 10, action: { do: 'mine', who: 'Sam', at: { mine: 'Mine A' }, count: 8 } },
            { at: 20, action: { do: 'sell', who: 'Sam' } },
            { at: 60, action: { do: 'mine', who: 'Sam', at: { mine: 'Mine A' }, count: 8 } },
            { at: 70, action: { do: 'sell', who: 'Sam', by: 'area' } },
            { at: 200, action: { do: 'rank_up', who: 'Sam' } },
            { at: 260, action: { do: 'stop', who: 'Sam' } },
          ]),
        );
        expect(lines, lines.join('\n')).toContain('Sam mined 8 Stone.');
        expect(lines).toContain('Mine A is 75 % full.');
        expect(lines).toContain('Sam sold 8 stone for 16.');
        expect(lines).toContain('Mine A is 50 % full.');
        expect(lines.filter((one) => one === 'Sam sold 8 stone for 16.')).toHaveLength(2);
        expect(lines).not.toContain('Sam is now B.');
      });

      it('sells 64 stone for 128 and ranks up to B', () => {
        if (FACTS === undefined) throw new Error('no game');
        const source = sourceOf(target);
        source.functions.state.corner = { x: -8, y: 52, z: -2 };
        source.tick();
        for (const line of SETUP) source.functions.runLine(line, { as: null, quiet: true });
        const heard: string[] = [];
        source.subscribe((event) => {
          if (event.type === 'log' && !event.line.onlyInMinecraft) heard.push(event.line.text);
        });
        source.practice.act({ do: 'join', who: 'Sam', at: { pos: [6, 64, 4] } });
        source.functions.runLine('give Sam minecraft:stone 64', { as: null, quiet: true });
        const actions = new GameActions(source, FACTS, LOBBY);
        actions.act({ do: 'sell', who: 'Sam' });
        for (let i = 0; i < 20; i += 1) {
          source.tick();
          actions.afterTick();
        }
        expect(heard, heard.join('\n')).toContain('Sam sold 64 stone for 128.');
        actions.act({ do: 'rank_up', who: 'Sam' });
        for (let i = 0; i < 20; i += 1) {
          source.tick();
          actions.afterTick();
        }
        expect(heard).toContain('Sam is now B.');
        expect(source.functions.state.score('Sam', 'demo.money')).toBe(28);
      });

      it('chooses a kit, goes home and chooses a game by pad, menu and vote', () => {
        if (FACTS === undefined || LOBBY === undefined) throw new Error('no game');
        const source = sourceOf(target);
        source.functions.state.corner = { x: -8, y: 52, z: -2 };
        source.tick();
        for (const line of SETUP) source.functions.runLine(line, { as: null, quiet: true });
        source.practice.act({ do: 'join', who: 'Ann', at: { pos: [-5, 64, 4] } });
        const actions = new GameActions(source, FACTS, LOBBY);
        const run = (ticks: number) => {
          for (let i = 0; i < ticks; i += 1) {
            source.tick();
            actions.afterTick();
          }
        };
        const score = (objective: string) => source.functions.state.score('Ann', objective);
        actions.act({ do: 'choose_kit', who: 'Ann', kit: 'demo:knight' });
        run(2);
        expect(score('demo.msm_kit')).toBe(2);
        actions.act({ do: 'go_home', who: 'Ann' });
        run(2);
        expect(score('demo.msm_home')).toBe(1);
        actions.act({ do: 'choose_game', who: 'Ann', game: 'demo:spleef', by: 'menu' });
        run(2);
        expect(score('hub.msm_pick')).toBe(2);
        // A vote's trigger the game has not enabled is tried again, then said.
        actions.act({ do: 'choose_game', who: 'Ann', game: 'Flags', by: 'vote' });
        source.functions.runLine('scoreboard players enable Ann hub.msm_game_vote', {
          as: null,
          quiet: true,
        });
        run(2);
        expect(score('hub.msm_game_vote')).toBe(1);
        actions.act({ do: 'choose_game', who: 'Ann', game: 'demo:spleef' });
        run(100);
        const ann = source.practice.views().find((one) => one.name === 'Ann');
        expect(ann?.pos[2]).toBeGreaterThanOrEqual(6);
        expect(ann?.pos[2]).toBeLessThan(9);
      });

      it('reads the marks the panel and the hub draw', () => {
        if (FACTS === undefined) throw new Error('no game');
        const source = sourceOf(target);
        source.functions.state.corner = { x: -8, y: 52, z: -2 };
        source.tick();
        for (const line of SETUP) source.functions.runLine(line, { as: null, quiet: true });
        source.practice.act({ do: 'join', who: 'Ann', team: 'demo.blue', at: { pos: [7, 64, 9] } });
        source.functions.runLine('item replace entity Ann armor.head with minecraft:red_banner', {
          as: null,
          quiet: true,
        });
        source.functions.runLine('setblock 1 64 1 minecraft:air', { as: null, quiet: true });
        const marks = roundMarks(source, FACTS);
        expect(marks.flags).toEqual([
          { team: 'demo.red', words: 'Red', colour: 'red', home: false, carrier: 'Ann' },
          { team: 'demo.blue', words: 'Blue', colour: 'blue', home: true, carrier: null },
        ]);
        expect(marks.hills).toEqual([
          { id: 'demo:hill', name: 'Hill', on: ['demo.blue'], holder: 'Blue', colour: 'blue' },
        ]);
        expect(marks.mines).toEqual([{ name: 'Mine A', left: 32, size: 32 }]);
        // A round player reads the same marks.
        const round = new RoundPlayer(
          source,
          scriptOf(['Ann'], () => []),
          FACTS,
          LOBBY,
        );
        round.begin();
        expect(round.marks()).toEqual(marks);
        round.stop();
      });
    });
  }
});
