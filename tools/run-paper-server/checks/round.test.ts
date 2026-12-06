import { gzipSync } from 'node:zlib';
import { describe, expect, it } from 'vitest';
import {
  borderOf,
  close,
  describeShape,
  ENDLESS_MILESTONES,
  Game,
  isCommandError,
  MILESTONES,
  readNbtFile,
  ruleValue,
  sameShape,
  scoreNumber,
  slotsOf,
  testCount,
  type WorldShape,
} from './round.ts';

/** A named NBT tag: its type, its name and its payload. */
function tag(type: number, name: string, payload: Buffer): Buffer {
  const n = Buffer.from(name, 'utf8');
  const length = Buffer.alloc(2);
  length.writeUInt16BE(n.length);
  return Buffer.concat([Buffer.from([type]), length, n, payload]);
}
const double = (v: number) => {
  const b = Buffer.alloc(8);
  b.writeDoubleBE(v);
  return b;
};
const int = (v: number) => {
  const b = Buffer.alloc(4);
  b.writeInt32BE(v);
  return b;
};
const string = (s: string) => {
  const b = Buffer.from(s, 'utf8');
  const length = Buffer.alloc(2);
  length.writeUInt16BE(b.length);
  return Buffer.concat([length, b]);
};
const compound = (...tags: Buffer[]) => Buffer.concat([...tags, Buffer.from([0])]);
/** A saved file: a gzip root compound named "" holding `data`. */
const file = (...data: Buffer[]) =>
  gzipSync(tag(10, '', compound(tag(10, 'data', compound(...data)))));

describe('a game of the fixture', () => {
  it('names its objective, tags, functions and holders as the games plugin lowers them', () => {
    const game = new Game('msm_sample_skyblock', 'sky_survival/game');
    expect(game.objective).toBe('msm_sample_skyblock.msm_game');
    expect(game.tag('in')).toBe('msm_sample_skyblock.game.sky_survival.game.in');
    expect(game.fn('start')).toBe('msm_sample_skyblock:msm_games/game/sky_survival/game/start');
    expect(game.holder('islands')).toBe('#sky_survival.game.islands');
    expect(game.mechanic('hearts')).toBe('msm_sample_skyblock.msm_hearts');
  });

  it('reports the four milestones first, and no win condition for an endless game', () => {
    expect(MILESTONES).toEqual([
      'the game loads',
      'a round starts with its players',
      'the win condition ends it',
      'the world is handed back',
    ]);
    expect(ENDLESS_MILESTONES).toEqual([
      'the game loads',
      'a round starts with its players',
      'the world is handed back',
    ]);
  });
});

describe('the console answers', () => {
  it('reads scores, tests and game rules', () => {
    expect(scoreNumber('amy has 12 [msm.hearts]')).toBe(12);
    expect(scoreNumber('#x has -3 [o]')).toBe(-3);
    expect(scoreNumber('[Red] kh_ben has 0 [Hill points]')).toBe(0);
    expect(scoreNumber('[Red] kh_ben has the following entity data: 20.0f')).toBeUndefined();
    expect(scoreNumber("Can't get value of o for amy; none is set")).toBeUndefined();
    expect(scoreNumber(undefined)).toBeUndefined();
    expect(testCount('Test passed. Count: 3')).toBe(3);
    expect(testCount('Test passed')).toBe(1);
    expect(testCount('Test failed')).toBe(0);
    expect(testCount(undefined)).toBe(-1);
    expect(ruleValue('Game rule pvp is currently set to: true')).toBe(1);
    expect(ruleValue('Game rule pvp is currently set to: false')).toBe(0);
    expect(ruleValue('Game rule max_entity_cramming is currently set to: 24')).toBe(24);
    expect(ruleValue('Unknown game rule')).toBeUndefined();
  });

  it("tells a refused command's error from a game's line", () => {
    expect(isCommandError('commands.trigger.failed.unprimed')).toBe(true);
    expect(isCommandError('command.unknown.command')).toBe(true);
    expect(isCommandError('permissions.requires.player')).toBe(true);
    expect(isCommandError('You will play with the Bow kit.')).toBe(false);
  });

  it('finds a player within half a block, as the Java test does', () => {
    expect(close([0.5, 101, 44.5], [0.5, 101, 44.5])).toBe(true);
    expect(close([0.8, 101, 44.8], [0.5, 101, 44.5])).toBe(true);
    expect(close([0.9, 101, 44.9], [0.5, 101, 44.5])).toBe(false);
    expect(close([0.5, 101, 45.5], [0.5, 101, 44.5], 1.5)).toBe(true);
    expect(close([], [0, 0, 0])).toBe(false);
  });
});

describe("the world's shape", () => {
  it("reads the saved border and fills a vanilla border's defaults", () => {
    const border = borderOf(
      readNbtFile(
        file(
          tag(6, 'size', double(42)),
          tag(6, 'center_x', double(0.5)),
          tag(3, 'warning_blocks', int(3)),
        ),
      ),
    );
    expect(border).toEqual({
      size: 42,
      centreX: 0.5,
      centreZ: 0,
      damage: 0.2,
      buffer: 5,
      warningBlocks: 3,
      warningTime: 15,
    });
  });

  it('reads the objectives shown in the round slots', () => {
    const slots = slotsOf(
      readNbtFile(file(tag(10, 'DisplaySlots', compound(tag(8, 'sidebar', string('ns.best')))))),
    );
    expect(slots).toEqual(['', '', 'ns.best']);
  });

  it('compares two shapes, the numbers to a millionth', () => {
    const shape: WorldShape = {
      size: 59_999_968,
      centreX: 0,
      centreZ: 0,
      damage: 0.2,
      buffer: 5,
      warningBlocks: 5,
      warningTime: 300,
      rules: [1, 1, 0, 1, 1, 1, 0, 1],
      slots: ['', '', ''],
    };
    expect(sameShape(shape, { ...shape, damage: 0.20000000298023224 })).toBe(true);
    expect(sameShape(shape, { ...shape, size: 42 })).toBe(false);
    expect(sameShape(shape, { ...shape, rules: [0, 1, 0, 1, 1, 1, 0, 1] })).toBe(false);
    expect(sameShape(shape, { ...shape, slots: ['', '', 'ns.best'] })).toBe(false);
    expect(describeShape(shape)).toContain('rules pvp=1 natural_health_regeneration=1');
    expect(describeShape(shape)).toContain('slots list=- below_name=- sidebar=-');
  });
});
