/**
 * Batch 3's lines in Try it (B882; B880's K35 to K45 and GL27 to GL44): `clear`'s count stored,
 * the head slot, `effect ... infinite`, `place template` turned and partly placed by a seed (one
 * seed nests the ores), `place feature` of an ore feature, `place jigsaw` with its processor list,
 * `fill ... cave_air replace air` counting what was mined since, `execute if blocks`, `forceload`
 * at most 256 chunks, a spawn point inside a block cleared at the respawn, `ride` refusing a
 * player, the macro over storage the islands use, `leave_game` counted at a practice player's
 * leaving, and a practice player mining a box.
 */
import { describe, expect, it } from 'vitest';
import {
  type CatalogueTarget,
  type GamesProject,
  LocalWorldSource,
  PRACTICE_MINE_COUNT,
  placeDraw,
  type StructureTemplateBlocks,
  turned,
} from '../../src/index.js';
import { FAKE_TARGET, testFiles } from '../blocks/helpers.js';

const TARGET = {
  ...FAKE_TARGET,
  folders: {
    ...FAKE_TARGET.folders,
    data: {
      tags: 'tags',
      function: 'function',
      predicate: 'predicate',
      advancement: 'advancement',
      worldgen: 'worldgen',
    },
  },
  gameRules: { vanillaNames: ['keep_inventory', 'pvp'] },
} as unknown as CatalogueTarget;

/** A box of one block, `size` across, as B880's mine templates are. */
function boxOf(block: string, size: number): StructureTemplateBlocks {
  const blocks: [number, number, number, number][] = [];
  for (let y = 0; y < size; y += 1) {
    for (let z = 0; z < size; z += 1) {
      for (let x = 0; x < size; x += 1) blocks.push([x, y, z, 0]);
    }
  }
  return { size: [size, size, size], palette: [block], blocks };
}

const TEMPLATES: Readonly<Record<string, StructureTemplateBlocks>> = {
  'fx:stone8': boxOf('minecraft:stone', 8),
  'fx:coal8': boxOf('minecraft:coal_ore', 8),
  'fx:iron8': boxOf('minecraft:iron_ore', 8),
  'fx:arm': {
    size: [3, 1, 1],
    palette: ['minecraft:stone', 'minecraft:gold_block'],
    blocks: [
      [0, 0, 0, 0],
      [1, 0, 0, 0],
      [2, 0, 0, 1],
    ],
  },
};

const json = (path: string, data: object): [string, string] => [path, JSON.stringify(data)];

const WORLDGEN: readonly [string, string][] = [
  json('data/fx/worldgen/feature/coal_vein.json', {
    type: 'minecraft:ore',
    size: 9,
    discard_chance_on_air_exposure: 0,
    targets: [
      {
        state: 'minecraft:coal_ore',
        target: { predicate_type: 'minecraft:block_match', block: 'minecraft:stone' },
      },
    ],
  }),
  json('data/fx/worldgen/processor_list/mix.json', {
    processors: [
      {
        processor_type: 'minecraft:rule',
        rules: [
          {
            input_predicate: {
              predicate_type: 'minecraft:random_block_match',
              block: 'minecraft:stone',
              probability: 0.25,
            },
            location_predicate: { predicate_type: 'minecraft:always_true' },
            output_state: 'minecraft:coal_ore',
          },
        ],
      },
    ],
  }),
  json('data/fx/worldgen/template_pool/mine.json', {
    fallback: 'minecraft:empty',
    elements: [
      {
        weight: 1,
        element: {
          element_type: 'minecraft:single_pool_element',
          location: 'fx:stone8',
          processors: 'fx:mix',
          projection: 'rigid',
        },
      },
    ],
  }),
];

function area(extra: readonly [string, string][] = []) {
  const files = new Map<string, string>([...testFiles(), ...WORLDGEN, ...extra]);
  const games: GamesProject = { elements: [], templates: new Map(Object.entries(TEMPLATES)) };
  const source = new LocalWorldSource({ files, target: TARGET, seed: 7, logLimit: 100_000, games });
  source.tick();
  const count = (name: string, from: readonly number[], size: number): number => {
    let n = 0;
    for (let y = 0; y < size; y += 1) {
      for (let z = 0; z < size; z += 1) {
        for (let x = 0; x < size; x += 1) {
          const at = { x: (from[0] ?? 0) + x, y: (from[1] ?? 0) + y, z: (from[2] ?? 0) + z };
          if (source.world.get(at)?.name === name) n += 1;
        }
      }
    }
    return n;
  };
  return {
    source,
    run: (line: string) => source.chat(line),
    line: (line: string) => source.functions.runLine(line, { as: null, quiet: true }),
    score: (holder: string, objective: string) => source.functions.state.score(holder, objective),
    count,
    only: () => source.lines.filter((one) => one.onlyInMinecraft).map((one) => one.text),
    said: () => source.lines.filter((one) => !one.onlyInMinecraft).map((one) => one.text),
  };
}

describe('clear, the head slot and glowing (the flag and selling)', () => {
  it('stores how many items clear took from a player (K40)', () => {
    const { run, score } = area();
    run('/scoreboard objectives add fx.n dummy');
    run('/give @s minecraft:stone 64');
    run('/give @s minecraft:stone 80');
    run('/give @s minecraft:dirt 3');
    expect(run('/execute store result score #n fx.n run clear @s minecraft:stone').result).toBe(
      'ran',
    );
    expect(score('#n', 'fx.n')).toBe(144);
    // Nothing left: the command fails and the stored count is 0.
    run('/execute store result score #n fx.n run clear @s minecraft:stone');
    expect(score('#n', 'fx.n')).toBe(0);
  });

  it('puts a banner on the head and finds it there (K35)', () => {
    const { run, score } = area();
    run('/scoreboard objectives add fx.n dummy');
    expect(
      run(
        '/item replace entity @s armor.head with minecraft:red_banner[minecraft:enchantments={"minecraft:vanishing_curse":1}]',
      ).result,
    ).toBe('ran');
    run(
      '/execute store success score #head fx.n if items entity @s armor.head minecraft:red_banner',
    );
    expect(score('#head', 'fx.n')).toBe(1);
    run('/item replace entity @s armor.head with minecraft:air');
    run(
      '/execute store success score #head fx.n if items entity @s armor.head minecraft:red_banner',
    );
    expect(score('#head', 'fx.n')).toBe(0);
  });

  it('gives glowing for good with infinite', () => {
    const { run, source } = area();
    expect(run('/effect give @s minecraft:glowing infinite 0 true').result).toBe('ran');
    for (let i = 0; i < 400; i += 1) source.tick();
    const effects = source.functions.state.effects.get('Player');
    expect(effects?.has('minecraft:glowing')).toBe(true);
  });
});

describe('place template turned and partly placed (K39, K43, GL30)', () => {
  it('turns and mirrors about the corner', () => {
    expect(turned({ x: 2, y: 0, z: 0 }, 'clockwise_90')).toEqual({ x: -0, y: 0, z: 2 });
    expect(turned({ x: 2, y: 0, z: 0 }, 'counterclockwise_90')).toEqual({ x: 0, y: 0, z: -2 });
    expect(turned({ x: 2, y: 0, z: 1 }, '180')).toEqual({ x: -2, y: 0, z: -1 });
    expect(turned({ x: 2, y: 0, z: 1 }, 'none', 'left_right')).toEqual({ x: 2, y: 0, z: -1 });
    expect(turned({ x: 2, y: 0, z: 1 }, 'none', 'front_back')).toEqual({ x: -2, y: 0, z: 1 });
    const { line, source } = area();
    expect(line('place template fx:arm 10 0 10 clockwise_90').result).toBe('ran');
    expect(source.world.get({ x: 10, y: 0, z: 12 })?.name).toBe('minecraft:gold_block');
    expect(source.world.get({ x: 10, y: 0, z: 11 })?.name).toBe('minecraft:stone');
  });

  it('places about the integrity’s share, and one seed nests the smaller share in the larger', () => {
    const { line, count } = area();
    line('place template fx:stone8 0 0 0');
    expect(count('minecraft:stone', [0, 0, 0], 8)).toBe(512);
    line('place template fx:coal8 0 0 0 none none 0.25 11');
    const coal = count('minecraft:coal_ore', [0, 0, 0], 8);
    expect(coal).toBeGreaterThan(512 * 0.15);
    expect(coal).toBeLessThan(512 * 0.35);
    line('place template fx:iron8 0 0 0 none none 0.1 11');
    const iron = count('minecraft:iron_ore', [0, 0, 0], 8);
    // Every iron block took a coal block's place: the coal left is the coal less the iron.
    expect(count('minecraft:coal_ore', [0, 0, 0], 8)).toBe(coal - iron);
    expect(iron).toBeGreaterThan(0);
  });

  it('draws the same for the same seed and place, and differs by seed', () => {
    const at = { x: 3, y: 1, z: 2 };
    expect(placeDraw(5, at)).toBe(placeDraw(5, at));
    expect(placeDraw(5, at)).not.toBe(placeDraw(6, at));
  });

  it('refuses a wrong rotation or an integrity over 1', () => {
    const { line } = area();
    expect(line('place template fx:arm 0 0 0 sideways').result).not.toBe('ran');
    expect(line('place template fx:arm 0 0 0 none none 1.5').result).not.toBe('ran');
  });
});

describe('place feature and place jigsaw (GL29, GL38)', () => {
  it('places a seeded clump of an ore feature in stone only, and says the vein is the game’s', () => {
    const { line, count, only } = area();
    line('fill 0 0 0 7 7 7 minecraft:stone');
    expect(line('place feature fx:coal_vein 3 3 3').result).toBe('ran');
    const coal = count('minecraft:coal_ore', [0, 0, 0], 8);
    expect(coal).toBeGreaterThan(3);
    expect(coal).toBeLessThanOrEqual(9);
    expect(only().some((text) => text.startsWith('the shape of ore veins'))).toBe(true);
    // In the air nothing is placed.
    line('place feature fx:coal_vein 30 20 30');
    expect(count('minecraft:coal_ore', [27, 17, 27], 7)).toBe(0);
  });

  it('places a pool’s piece with its rule processor, and says the jigsaw’s turn is the game’s', () => {
    const { line, count, only } = area();
    expect(line('place jigsaw fx:mine minecraft:start 1 0 0 0').result).toBe('ran');
    const coal = count('minecraft:coal_ore', [0, 0, 0], 8);
    const stone = count('minecraft:stone', [0, 0, 0], 8);
    expect(coal + stone).toBe(512);
    expect(coal).toBeGreaterThan(512 * 0.15);
    expect(coal).toBeLessThan(512 * 0.35);
    expect(only().some((text) => text.startsWith('a jigsaw’s random turn'))).toBe(true);
  });

  it('fails for a feature or pool no file has', () => {
    const { line } = area();
    expect(line('place feature fx:none 0 0 0').result).not.toBe('ran');
    expect(line('place jigsaw fx:none minecraft:start 1 0 0 0').result).not.toBe('ran');
  });
});

describe('fill counts and execute if blocks (K39, GL34)', () => {
  it('counts what was mined since the last count with cave air', () => {
    const { line, run, score, source } = area();
    run('/scoreboard objectives add fx.m dummy');
    line('fill 0 0 0 3 3 3 minecraft:stone');
    line('setblock 1 3 1 minecraft:air');
    line('setblock 2 3 2 minecraft:air');
    line(
      'execute store result score #mined fx.m run fill 0 0 0 3 3 3 minecraft:cave_air replace minecraft:air',
    );
    expect(score('#mined', 'fx.m')).toBe(2);
    expect(source.world.airName({ x: 1, y: 3, z: 1 })).toBe('minecraft:cave_air');
    // One more block mined: only it counts now.
    line('setblock 0 3 0 minecraft:air');
    line(
      'execute store result score #mined fx.m run fill 0 0 0 3 3 3 minecraft:cave_air replace minecraft:air',
    );
    expect(score('#mined', 'fx.m')).toBe(1);
    // A block put where cave air was makes it plain air again when it goes.
    line('setblock 1 3 1 minecraft:stone');
    line('setblock 1 3 1 minecraft:air');
    expect(source.world.airName({ x: 1, y: 3, z: 1 })).toBe('minecraft:air');
    expect(line('execute if block 2 3 2 minecraft:cave_air').result).toBe('ran');
  });

  it('compares two boxes all or masked, all or nothing', () => {
    const { line, run, score } = area();
    run('/scoreboard objectives add fx.b dummy');
    line('fill 0 0 0 1 0 1 minecraft:stone');
    line('setblock 0 0 0 minecraft:dirt');
    line('fill 5 0 0 6 0 1 minecraft:stone');
    line('setblock 5 0 0 minecraft:dirt');
    line('execute store result score #same fx.b if blocks 0 0 0 1 0 1 5 0 0 all');
    expect(score('#same', 'fx.b')).toBe(4);
    line('setblock 6 0 1 minecraft:dirt');
    line('execute store result score #same fx.b if blocks 0 0 0 1 0 1 5 0 0 all');
    expect(score('#same', 'fx.b')).toBe(0);
    // Masked skips the source's air.
    line('setblock 1 0 1 minecraft:air');
    line('execute store result score #masked fx.b if blocks 0 0 0 1 0 1 5 0 0 masked');
    expect(score('#masked', 'fx.b')).toBe(3);
    line('execute store result score #all fx.b if blocks 0 0 0 1 0 1 5 0 0 all');
    expect(score('#all', 'fx.b')).toBe(0);
  });
});

describe('forceload, spawn points and ride (GL28, GL32, GL42)', () => {
  it('keeps the chunks marked, and refuses more than 256 at once', () => {
    const { line, source } = area();
    expect(line('forceload add 1000 1000').result).toBe('ran');
    expect(source.functions.state.games.forced.has('62,62')).toBe(true);
    expect(line('forceload add -48 -16 191 143').result).toBe('ran');
    const many = line('forceload add 0 0 400 400');
    expect(many.result).not.toBe('ran');
    expect(many.answer.join(' ')).toContain('maximum 256, specified 676');
    expect(line('forceload remove 1000 1000').result).toBe('ran');
    expect(source.functions.state.games.forced.has('62,62')).toBe(false);
  });

  it('drops a spawn point inside a block at the respawn', () => {
    const { source, line, said } = area();
    source.practice.add('Sam', { at: { pos: [10.5, 0, 10.5] } });
    line('spawnpoint Sam 20 0 20');
    line('setblock 20 0 20 minecraft:stone');
    line('kill Sam');
    for (let i = 0; i < 40; i += 1) source.tick();
    expect(source.functions.state.spawnPoints.has('Sam')).toBe(false);
    expect(said().some((text) => text.startsWith('Sam’s spawn point is inside a block'))).toBe(
      true,
    );
    // A free point is kept and used.
    line('spawnpoint Sam 30 0 30');
    line('kill Sam');
    for (let i = 0; i < 40; i += 1) source.tick();
    expect(source.functions.state.spawnPoints.has('Sam')).toBe(true);
    expect(source.practice.views().find((one) => one.name === 'Sam')?.pos).toEqual([30.5, 0, 30.5]);
  });

  it('refuses a player as a vehicle', () => {
    const { source, line } = area();
    source.practice.add('Ann');
    const ridden = line('ride Ann mount @p');
    expect(ridden.result).not.toBe('ran');
    expect(ridden.answer.join(' ')).toContain("Players can't be ridden");
  });
});

describe('the islands’ macro over storage (K43)', () => {
  it('stores a score into storage and calls a macro with it, then removes it', () => {
    const fn = (path: string, lines: readonly string[]): [string, string] => [
      `data/fx/function/${path}.mcfunction`,
      `${lines.join('\n')}\n`,
    ];
    const { source, line } = area([
      fn('at', ['$setblock $(x) 0 $(z) minecraft:gold_block']),
      fn('go', [
        'scoreboard objectives add fx.i dummy',
        'scoreboard players set #c fx.i 12',
        'execute store result storage fx:isl x int 1 run scoreboard players get #c fx.i',
        'execute store result storage fx:isl z int 1 run scoreboard players add #c fx.i 3',
        'function fx:at with storage fx:isl',
        'data remove storage fx:isl x',
        'execute unless data storage fx:isl x run return 0',
        'setblock 0 0 0 minecraft:stone',
      ]),
    ]);
    source.functions.runFunction('fx:go', { as: null, quiet: true });
    expect(source.world.get({ x: 12, y: 0, z: 15 })?.name).toBe('minecraft:gold_block');
    // `return 0` ended the function before its last line.
    expect(source.world.get({ x: 0, y: 0, z: 0 })).toBeNull();
    expect(line('execute if data storage fx:isl z').result).toBe('ran');
  });
});

describe('practice players 3', () => {
  it('reads @s[x=..,dx=..] in its own box without at @s (a flag base, K35)', () => {
    const { source, line, run, score } = area();
    run('/scoreboard objectives add fx.n dummy');
    source.practice.add('Ann', { at: { pos: [1.5, 0, 1.5] } });
    line(
      'execute as @a[name=Ann] if entity @s[x=0,y=0,z=0,dx=2,dy=2,dz=2] run scoreboard players set #in fx.n 1',
    );
    expect(score('#in', 'fx.n')).toBe(1);
    line(
      'execute as @a[name=Ann] if entity @s[x=10,y=0,z=10,dx=2,dy=2,dz=2] run scoreboard players set #out fx.n 1',
    );
    expect(score('#out', 'fx.n')).toBeUndefined();
  });

  it('counts leave_game when a practice player leaves', () => {
    const { source, run, score } = area();
    run('/scoreboard objectives add fx.left minecraft.custom:minecraft.leave_game');
    source.practice.add('Ann');
    source.practice.act({ do: 'leave', who: 'Ann' });
    expect(score('Ann', 'fx.left')).toBe(1);
    source.practice.act({ do: 'join', who: 'Ann' });
    expect(score('Ann', 'fx.left')).toBe(1);
  });

  it('mines a box top layer first, picking the blocks up in survival', () => {
    const { source, line, run, score, count } = area();
    run('/scoreboard objectives add fx.dug minecraft.mined:minecraft.stone');
    line('fill 0 0 0 3 3 3 minecraft:stone');
    source.practice.add('Sam', { at: { pos: [6.5, 0, 6.5] } });
    line('gamemode survival Sam');
    const outcome = source.practice.act({
      do: 'mine',
      who: 'Sam',
      box: { from: [0, 0, 0], to: [3, 3, 3] },
    });
    expect(outcome).toEqual({ ok: true, said: `Sam mined ${PRACTICE_MINE_COUNT} Stone.` });
    expect(count('minecraft:stone', [0, 3, 0], 4)).toBe(16 - PRACTICE_MINE_COUNT);
    expect(score('Sam', 'fx.dug')).toBe(PRACTICE_MINE_COUNT);
    run('/scoreboard objectives add fx.n dummy');
    line('execute store result score #n fx.n run clear Sam minecraft:stone');
    expect(score('#n', 'fx.n')).toBe(PRACTICE_MINE_COUNT);
    // In adventure mode nothing breaks.
    line('gamemode adventure Sam');
    expect(
      source.practice.act({ do: 'mine', who: 'Sam', box: { from: [0, 0, 0], to: [3, 3, 3] } }).ok,
    ).toBe(false);
  });
});
