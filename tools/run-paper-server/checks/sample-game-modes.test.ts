import { describe, expect, it } from 'vitest';
import { Commands, matchesLine, type ServerConsole } from '../server.ts';
import {
  BOSSBAR,
  clearCount,
  dataOf,
  numbersOf,
  Probes,
  passed,
  scoreOf,
  signals,
  storedText,
} from './sample-game-modes.ts';

// The answers below are the vanilla command feedback a Paper server logged in the B787 runs.

describe('reading the answers of vanilla commands', () => {
  it('reads execute if', () => {
    expect(passed('Test passed')).toBe(true);
    expect(passed('Test passed, count: 2')).toBe(true);
    expect(passed('Test failed')).toBe(false);
    expect(passed('Unknown block type')).toBeUndefined();
    expect(passed(undefined)).toBeUndefined();
  });

  it('reads scores, set or not', () => {
    expect(scoreOf('#arena.round has 300 [msm_sample_game_modes.msm_timers]')).toBe('300');
    expect(scoreOf('#x has -2 [Defeats]')).toBe('-2');
    expect(scoreOf("Can't get value of msm.points for msmwinner; none is set")).toBe('unset');
    expect(scoreOf(undefined)).toBe('?');
  });

  it('counts items with clear ... 0', () => {
    expect(clearCount('Found 3 matching item(s) on player msmskyfirst')).toBe(3);
    expect(clearCount('No items were found on player msmskyfirst')).toBe(0);
    expect(clearCount(undefined)).toBe(-1);
  });

  it('reads data get answers', () => {
    expect(
      dataOf('Storage ns:games has the following contents: {start: 1b, world_setup: 1b}'),
    ).toBe('{start: 1b, world_setup: 1b}');
    expect(numbersOf(dataOf('msmarena has the following entity data: 20.0f'))).toEqual([20]);
    expect(numbersOf(dataOf('Marker has the following entity data: [5.0d, 67.0d, 3.0d]'))).toEqual([
      5, 67, 3,
    ]);
    expect(dataOf('7, 67, 3 has the following block data: "ns:sky_survival/start_chest"')).toBe(
      '"ns:sky_survival/start_chest"',
    );
    expect(dataOf('Found no elements matching LootTable')).toBeUndefined();
  });

  it('reads boss bars', () => {
    expect(BOSSBAR.exec('Custom bossbar [Round] has a maximum of 300')?.[1]).toBe('300');
    expect(BOSSBAR.exec('Custom bossbar [Round] has a value of 295')?.[2]).toBe('295');
    expect(BOSSBAR.exec('Custom bossbar [Round] is currently visible')?.[3]).toBe('visible');
    expect(BOSSBAR.exec('Custom bossbar [Round] is currently hidden')?.[3]).toBe('hidden');
  });

  it("counts the bridge's signal lines and their executors", () => {
    const lines = [
      'signal #1 msm_signal_msm_sample_game_modes enter+msm_sample_game_modes+arena+arena executor=msmarena',
      'signal #2 msm_signal_msm_sample_game_modes end+msm_sample_game_modes+arena+round executor=none',
      'unrelated',
    ];
    expect(signals(lines, 'enter+msm_sample_game_modes+arena+arena')).toEqual({
      n: 1,
      executors: ['msmarena'],
    });
    expect(signals(lines, 'break2+x').n).toBe(0);
  });

  it("reads the runtime's own signal lines (B783), closing bracket and all", () => {
    // Lines as the Paper runtime logged them in the B787 part 2 runs.
    const lines = [
      '[12:56:56 INFO]: [msm_sample_game_modes] [msm_paper] msm_sample_game_modes signal #14 msm_signal_msm_sample_game_modes enter+msm_sample_game_modes+arena+arena (sender=CONSOLE executor=msmarena)',
      '[12:56:53 INFO]: [msm_sample_game_modes] [msm_paper] msm_sample_game_modes signal #11 msm_signal_msm_sample_game_modes end+msm_sample_game_modes+arena+round (sender=CONSOLE executor=none)',
    ];
    expect(signals(lines, 'enter+msm_sample_game_modes+arena+arena')).toEqual({
      n: 1,
      executors: ['msmarena'],
    });
    expect(signals(lines, 'end+msm_sample_game_modes+arena+round').executors).toEqual(['none']);
  });

  it('reads a string kept in storage', () => {
    const answer = (value: string) =>
      `Storage msm_sample_game_modes:paper_check has the following contents: ${value}`;
    expect(storedText(answer('"msmcmdone msmcmdtwo"'))).toBe('msmcmdone msmcmdtwo');
    expect(storedText(answer("'it''s'"))).toBe("it''s");
    expect(storedText(answer('3b'))).toBe('3b');
    expect(storedText('Found no elements matching who')).toBe('? Found no elements matching who');
    expect(storedText(undefined)).toBe('? no answer');
  });
});

/** A console that answers from a table of command prefixes. */
function answering(table: [string, string][]): ServerConsole {
  const lines: string[] = [];
  return {
    lines,
    exited: Promise.resolve(0),
    kill: () => {},
    send(command) {
      const answer = table.find(([prefix]) => command.startsWith(prefix))?.[1];
      if (answer !== undefined) lines.push(`[12:00:00 INFO]: System chat: ${answer}`);
    },
    async waitFor(pattern, from) {
      return lines.slice(from).find((line) => matchesLine(pattern, line));
    },
  };
}

describe('Probes', () => {
  it("reads a player's state through vanilla commands, all asked at once", async () => {
    const probes = new Probes(
      new Commands(
        answering([
          ['execute if entity @a[name=msmskyfirst,advancements=', 'Test passed, count: 1'],
          ['clear msmskyfirst minecraft:bread 0', 'Found 3 matching item(s) on player msmskyfirst'],
          ['execute if entity @a[name=msmskyfirst,nbt=', 'Test passed, count: 1'],
          ['execute if entity @a[name=msmskyfirst,gamemode=survival]', 'Test passed, count: 1'],
          [
            'data get entity msmskyfirst Health',
            'msmskyfirst has the following entity data: 20.0f',
          ],
          ['execute if entity @a[name=msmskyfirst,team=]', 'Test passed, count: 1'],
          [
            'scoreboard players get msmskyfirst',
            "Can't get value of x for msmskyfirst; none is set",
          ],
        ]),
        0.05,
      ),
    );
    const state = await probes.player('msmskyfirst');
    expect(state).toMatchObject({
      joined: true,
      bread: 3,
      slowFalling: true,
      survival: true,
      health: 20,
      noTeam: true,
      points: 'unset',
    });
  });

  it('finds which block of a list stands at a place', async () => {
    const probes = new Probes(
      new Commands(
        answering([
          ['execute if block 12 66 4 minecraft:stone', 'Test passed'],
          ['execute if block', 'Test failed'],
        ]),
        0.05,
      ),
    );
    expect(
      await probes.blockOf(12, 66, 4, ['minecraft:air', 'minecraft:dirt', 'minecraft:stone']),
    ).toBe('minecraft:stone');
    expect(await probes.blockOf(12, 66, 4, ['minecraft:air'])).toBe('other');
  });

  it('reads a boss bar and the world spawn', async () => {
    const probes = new Probes(
      new Commands(
        answering([
          ['bossbar get b visible', 'Custom bossbar [Round] is currently visible'],
          ['bossbar get b value', 'Custom bossbar [Round] has a value of 300'],
          ['bossbar get b max', 'Custom bossbar [Round] has a maximum of 300'],
          ['execute summon minecraft:marker', "Added tag 'msm_paper_spawn_probe' to Marker"],
          [
            'data get entity @e[type=minecraft:marker',
            'Marker has the following entity data: [5.0d, 67.0d, 3.0d]',
          ],
          ['kill', 'Killed Marker'],
        ]),
        0.05,
      ),
    );
    expect(await probes.bossbar('b')).toEqual({ visible: true, value: 300, max: 300 });
    expect(await probes.worldSpawn()).toEqual([5, 67, 3]);
  });
});
