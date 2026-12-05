/**
 * The mechanics of B888 (ADR 0132 D12; plan `docs/PLAN-game-studio.md` B888): `mines`, `selling`
 * and `ranks`, on every built-in target. Every function line of a sample Prison through
 * `@msm/schemas/mcfunction` with no error and no warning (the macro lines of the ores, GL42, are
 * read by hand); the lines the B880 spike chose (K39 the refill by `fill` and `place template`
 * with an integrity and a seed each, the count by `fill ... cave_air replace air`; K40 the sale by
 * `clear`; K41 the rank by a fixed number format under names); the mine templates read back with
 * node's own gunzip; the generated ids against the files; the expander's patches; one case per
 * problem code; and play-throughs in Try it's function engine: a 16 by 16 by 16 mine filled with
 * each block within 5 percentage points of its weight, a sale of 64 adding 64 times the price, a
 * rank-up refused below its price and bought at it, a mine closed to a lower rank.
 */
import { join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { gunzipSync } from 'node:zlib';
import type {
  Element,
  Json,
  JsonObject,
  OutputFile,
  Problem,
  ValidationInput,
} from '@msm/plugin-api';
import { defaultFunctionUri } from '@msm/schemas/mcfunction';
import { builtInTargets, type TargetBundle } from '@msm/targets';
import { beforeAll, describe, expect, it } from 'vitest';
import { gamesGeneratedIds, gamesKinds, gameValidator } from '../../../src/index';
import { lowerMechanic } from '../../../src/lowering/game/mechanics/index';
import { generatedIdsOf } from '../../../src/lowering/game/mechanics/kill-pair';
import {
  ID_PALETTE_DATA_VERSION,
  mineTemplateBlocks,
  mineTemplateFile,
  mineTemplateNbt,
} from '../../../src/lowering/game/mechanics/mine-template';
import {
  integrityText,
  mineIntegrities,
  minesAreaExpander,
  minesAreaPatches,
  readMine,
  withMineBoxes,
} from '../../../src/lowering/game/mechanics/mines';
import { MINES_PROBLEM_CODES } from '../../../src/validators-mechanics/mines';
import { RANKS_PROBLEM_CODES } from '../../../src/validators-mechanics/ranks';
import { SELLING_PROBLEM_CODES } from '../../../src/validators-mechanics/selling';
import { element, projectIdsOf, textOf, toolsFor } from '../../pieces-support';
import { lowered, warmUp } from './sim-support';

const area = (id: string, from: [number, number, number], to: [number, number, number]) =>
  element('msm:area', id, { name: id, dimension: 'minecraft:overworld', from, to });

/** Mine A: 16 by 16 by 16 (4,096 blocks); mine B: rank B and up. */
const MINE_A = area('demo:prison/mine_a', [0, 60, 0], [15, 75, 15]);
const MINE_B = area('demo:prison/mine_b', [20, 60, 0], [23, 63, 3]);
const SELL = area('demo:prison/sell', [30, 58, 30], [33, 60, 33]);
const MONEY = element('msm:objective', 'demo:prison/money', {
  criterion: 'dummy',
  name: 'Money',
  display: 'none',
  render: 'integer',
});
const PICK = element('msm:kit', 'demo:pick', {
  name: 'Pickaxe',
  clear_first: false,
  items: [{ item: 'minecraft:iron_pickaxe', count: 1 }],
});

const MINES: JsonObject = {
  type: 'mines',
  mines: [
    {
      name: 'Mine A',
      area: 'demo:prison/mine_a',
      blocks: [
        { block: 'minecraft:stone', weight: 70 },
        { block: 'minecraft:coal_ore', weight: 20 },
        { block: 'minecraft:iron_ore', weight: 10 },
      ],
      refill_seconds: 60,
      refill_share: 50,
      exit: [8, 76, 18],
    },
    {
      name: 'Mine B',
      area: 'demo:prison/mine_b',
      blocks: [
        { block: 'minecraft:stone', weight: 50 },
        { block: 'minecraft:gold_ore', weight: 50 },
      ],
      refill_seconds: 120,
      exit: [21, 64, 6],
      least_rank: 'b',
    },
  ],
};
const SELLING: JsonObject = {
  type: 'selling',
  prices: [
    { item: 'minecraft:stone', price: 1 },
    { item: 'minecraft:coal_ore', price: 4 },
    { item: 'minecraft:iron_ore', price: 8 },
    { item: 'minecraft:gold_ore', price: 12 },
  ],
  money: 'demo:prison/money',
  ways: ['trigger', 'area'],
  area: 'demo:prison/sell',
  shows: ['sidebar', 'action_bar'],
};
const RANKS: JsonObject = {
  type: 'ranks',
  ranks: [
    { id: 'a', name: 'A', price: 0, colour: 'gray' },
    { id: 'b', name: 'B', price: 100, colour: 'aqua', kit: 'demo:pick' },
    { id: 'free', name: 'Free', price: 500, colour: 'gold' },
  ],
  last: 'free',
  free_at: [40, 70, 40],
};
const PRISON_DATA: JsonObject = {
  type: 'prison',
  name: 'Prison',
  players: { min: 1, max: 50 },
  round: { kind: 'endless', start: 'world_start', countdown: 0, win: [], after: 'stay' },
  roles: [{ id: 'player', name: 'Player', count: 'rest' }],
  mechanics: [MINES, SELLING, RANKS],
};
const RAW = element('msm:game', 'demo:prison', PRISON_DATA);
const PIECES = [MINE_A, MINE_B, SELL, MONEY, PICK];
/** The game as the export lowers it: the expander has copied each mine's corners. */
const PRISON = withMineBoxes(RAW, PIECES);

const mechanicsOf = (one: Element): JsonObject[] =>
  ((one.data as JsonObject).mechanics as JsonObject[]) ?? [];

async function allFiles(bundle: TargetBundle): Promise<OutputFile[]> {
  const out: OutputFile[] = [];
  for (const one of [PRISON, ...PIECES]) {
    const kind = gamesKinds.find((entry) => entry.id === one.kind);
    if (kind === undefined) throw new Error(`no kind ${one.kind}`);
    out.push(...(await kind.lower(one, bundle.target)));
  }
  return out;
}

/** Every function file of the game's mechanics of `type`, by its path in the game's folder. */
function filesOf(
  type: string,
  bundle: TargetBundle,
  game: Element = PRISON,
): Map<string, string[]> {
  const context = { element: game, namespace: 'demo', target: bundle.target };
  const prefix = 'data/demo/function/msm_games/game/prison/';
  return new Map(
    mechanicsOf(game)
      .filter((mechanic) => mechanic.type === type)
      .flatMap((mechanic) => lowerMechanic(mechanic, context))
      .filter((file) => file.language === 'mcfunction')
      .map((file) => [
        file.path.slice(prefix.length, -'.mcfunction'.length),
        textOf(file).trimEnd().split('\n'),
      ]),
  );
}

describe('the mines’ corners', () => {
  it('the expander copies each mine’s area corners, once, and the copy reads them', () => {
    expect(minesAreaExpander.kinds).toEqual(expect.arrayContaining(['msm:game', 'msm:area']));
    const patches = minesAreaPatches([RAW, ...PIECES]);
    expect(patches).toHaveLength(4);
    expect(patches[0]).toMatchObject({
      elementId: 'demo:prison',
      path: ['mechanics', 0, 'mines', 0, 'from'],
      value: [0, 60, 0],
    });
    const mine = readMine(((mechanicsOf(PRISON)[0]?.mines ?? []) as JsonObject[])[0] ?? {}, 0);
    expect(mine.box).toEqual({ min: [0, 60, 0], max: [15, 75, 15] });
    // Already copied: nothing more to patch.
    expect(minesAreaPatches([PRISON, ...PIECES])).toEqual([]);
  });

  it('the integrities give each block its share of the box', () => {
    const integrities = mineIntegrities([
      { block: 'a', weight: 70 },
      { block: 'b', weight: 20 },
      { block: 'c', weight: 10 },
    ]);
    // c: 0.1 of the box; b: 0.2 of what c leaves (0.9); the base is what is left.
    expect(integrities[2]).toBeCloseTo(0.1, 6);
    expect(integrities[1]).toBeCloseTo(0.2 / 0.9, 6);
    expect(integrityText(0.2 / 0.9)).toBe('0.2222');
    expect(integrityText(0.000001)).toBe('0.0001');
  });

  it('a mine template reads back with gunzip: its size, palette and every block', () => {
    for (const bundle of builtInTargets) {
      const bytes = mineTemplateFile([2, 3, 4], 'minecraft:coal_ore', bundle.target.dataVersion);
      const raw = gunzipSync(bytes);
      expect(Buffer.from(raw)).toEqual(
        Buffer.from(mineTemplateNbt([2, 3, 4], 'minecraft:coal_ore', bundle.target.dataVersion)),
      );
      // The root compound with an empty name, then `size` first.
      expect(raw[0]).toBe(10);
      const text = raw.toString('latin1');
      expect(text).toContain('minecraft:coal_ore');
      expect(text).toContain(bundle.target.dataVersion >= ID_PALETTE_DATA_VERSION ? 'id' : 'Name');
      // 24 blocks, each a `pos` and a `state`.
      expect(text.split('pos').length - 1).toBe(24);
      expect(text).toContain('DataVersion');
    }
    expect(mineTemplateBlocks([2, 2, 2], 'minecraft:stone').blocks).toHaveLength(8);
  });
});

describe.each(builtInTargets.map((bundle) => [bundle.target.id, bundle] as const))(
  'the mechanics of B888 lowered for %s',
  (_targetId, bundle) => {
    beforeAll(async () => {
      await toolsFor(bundle);
    });

    it('every function line passes the mcfunction checker with no error and no warning', async () => {
      const tools = await toolsFor(bundle);
      const all = await allFiles(bundle);
      const folders = bundle.target.folders.data;
      const extra: Record<string, string[]> = {};
      for (const [category, ids] of Object.entries(gamesGeneratedIds(PRISON))) {
        extra[category] = [...(extra[category] ?? []), ...ids];
      }
      const projectIds = projectIdsOf(all, folders, extra);
      const found: string[] = [];
      let lines = 0;
      for (const file of all.filter((entry) => entry.language === 'mcfunction')) {
        const match = /^data\/([^/]+)\/[^/]+\/(.+)\.mcfunction$/.exec(file.path);
        const [, namespace, path] = match as unknown as [string, string, string];
        const text = textOf(file);
        lines += text.split('\n').filter((line) => line.trim() !== '').length;
        const problems = await tools.mcfunction.check(text, {
          uri: defaultFunctionUri(namespace, path, folders.function),
          projectIds,
        });
        for (const problem of problems) {
          if (problem.severity !== 'error' && problem.severity !== 'warning') continue;
          found.push(`${file.path}:${problem.line + 1} ${problem.severity} ${problem.message}`);
        }
      }
      expect(found).toEqual([]);
      expect(lines).toBeGreaterThan(100);
    }, 240_000);

    it('a macro line of the ores, with its seed filled in, passes the checker', async () => {
      const tools = await toolsFor(bundle);
      const ores = filesOf('mines', bundle).get('mines/0/ores') ?? [];
      expect(ores).toHaveLength(2);
      const all = await allFiles(bundle);
      const projectIds = projectIdsOf(all, bundle.target.folders.data, gamesGeneratedIds(PRISON));
      const text = ores.map((line) => line.slice(1).replace(/\$\(s\d\)/, '12345')).join('\n');
      const problems = (
        await tools.mcfunction.check(text, {
          uri: defaultFunctionUri('demo', 'check', bundle.target.folders.data.function),
          projectIds,
        })
      ).filter((problem) => problem.severity === 'error' || problem.severity === 'warning');
      expect(problems).toEqual([]);
    });

    it('K39: out, fill, a seed each, the ores placed, the count and the clock', () => {
      const files = filesOf('mines', bundle);
      expect(files.get('mines/0/refill')).toEqual([
        'execute in minecraft:overworld run tp @a[x=0,y=60,z=0,dx=15,dy=15,dz=15] 8.5 76 18.5',
        'execute in minecraft:overworld run fill 0 60 0 15 75 15 minecraft:stone',
        'execute store result storage demo:msm_games/game/prison/mines s1 int 1 run random value 1..2000000000',
        'execute store result storage demo:msm_games/game/prison/mines s2 int 1 run random value 1..2000000000',
        'function demo:msm_games/game/prison/mines/0/ores with storage demo:msm_games/game/prison/mines',
        'scoreboard players set #prison.mine0 demo.msm_mined 0',
        'scoreboard players set #prison.mine0.clock demo.msm_mined 0',
        'tellraw @a[tag=demo.game.prison.in] {"text":"Mine A has filled up again."}',
      ]);
      expect(files.get('mines/0/ores')).toEqual([
        '$execute in minecraft:overworld run place template demo:msm_games/game/prison/mines/0_1 0 60 0 none none 0.2222 $(s1)',
        '$execute in minecraft:overworld run place template demo:msm_games/game/prison/mines/0_2 0 60 0 none none 0.1 $(s2)',
      ]);
      const second = files.get('mines/second') ?? [];
      expect(second).toContain(
        'execute in minecraft:overworld run execute store result score #prison.mined demo.msm_mined run fill 0 60 0 15 75 15 minecraft:cave_air replace minecraft:air',
      );
      // Half of 4,096 mined, or the clock.
      expect(second).toContain(
        'execute if score #prison.mine0 demo.msm_mined matches 2048.. run function demo:msm_games/game/prison/mines/0/refill',
      );
      expect(second).toContain(
        'execute if score #prison.mine0.clock demo.msm_mined matches 60.. run function demo:msm_games/game/prison/mines/0/refill',
      );
      expect(files.get('mines/start')?.[0]).toBe(
        'execute in minecraft:overworld run forceload add 0 0 15 15',
      );
      expect(files.get('mines/stop')?.[0]).toBe(
        'execute in minecraft:overworld run forceload remove 0 0 15 15',
      );
      // Mine B is for rank B (index 1) and up.
      expect(files.get('mines/tick')).toEqual([
        'execute in minecraft:overworld run execute as @a[x=20,y=60,z=0,dx=3,dy=3,dz=3,scores={demo.msm_rank=..0}] run function demo:msm_games/game/prison/mines/1/closed',
      ]);
    });

    it('K39: each ore’s template is the mechanic’s own file, a box of that block', async () => {
      const all = await allFiles(bundle);
      const folder = bundle.target.folders.data.structure;
      const templates = all.filter((file) => file.path.endsWith('.nbt'));
      expect(templates.map((file) => file.path).sort()).toEqual(
        ['0_1', '0_2', '1_1'].map(
          (name) => `data/demo/${folder}/msm_games/game/prison/mines/${name}.nbt`,
        ),
      );
      const text = gunzipSync(templates[0]?.contents as Uint8Array).toString('latin1');
      expect(text).toContain('minecraft:coal_ore');
      expect(text.split('pos').length - 1).toBe(4096);
    });

    it('K40: a sale clears each priced item, times its price, into the money', () => {
      const files = filesOf('selling', bundle);
      const sell = files.get('selling/sell') ?? [];
      expect(sell).toContain(
        'execute store result score #prison.sold demo.msm_game run clear @s minecraft:coal_ore',
      );
      expect(sell).toContain(
        'scoreboard players operation #prison.sold demo.msm_game *= #prison.price1 demo.msm_game',
      );
      expect(sell).toContain(
        'scoreboard players operation @s demo.prison.money += #prison.got demo.msm_game',
      );
      expect(files.get('selling/load')).toContain(
        'scoreboard objectives add demo.msm_sell trigger',
      );
      expect(files.get('selling/second')?.join('\n')).toContain('@a[tag=demo.area.prison.sell]');
    });

    it('K41: the rank under names by a fixed number format; bought at its price', () => {
      const files = filesOf('ranks', bundle);
      expect(files.get('ranks/show')).toContain(
        'execute if score @s demo.msm_rank matches 1 run scoreboard players display numberformat @s demo.msm_rank fixed {"text":"B","color":"aqua"}',
      );
      expect(files.get('ranks/start')).toEqual([
        'scoreboard objectives setdisplay below_name demo.msm_rank',
      ]);
      expect(files.get('ranks/up')?.[0]).toBe(
        'execute if score @s demo.msm_rank matches 0 if score @s demo.prison.money matches 100.. run return run function demo:msm_games/game/prison/ranks/to/1',
      );
      const to = files.get('ranks/to/2') ?? [];
      expect(to[0]).toBe('scoreboard players remove @s demo.prison.money 500');
      expect(to).toContain('execute in minecraft:overworld run tp @s 40.5 70 40.5');
      expect(files.get('ranks/to/1')).toContain('function demo:msm_games/kit/pick/give');
    });

    it('each mechanic’s generated ids are its files', () => {
      const context = { element: PRISON, namespace: 'demo', target: bundle.target };
      const ids = gamesGeneratedIds(PRISON);
      for (const mechanic of mechanicsOf(PRISON)) {
        const files = lowerMechanic(mechanic, context);
        for (const [category, list] of Object.entries(generatedIdsOf(files, bundle.target))) {
          for (const id of list) expect(ids[category] ?? [], category).toContain(id);
        }
      }
      expect(ids.structure).toContain('demo:msm_games/game/prison/mines/0_1');
    });
  },
);

describe('the problems of B888’s mechanics', () => {
  const [bundle] = builtInTargets;
  if (bundle === undefined) throw new Error('no built-in target');

  function problemsOf(game: Element, pieces: readonly Element[] = PIECES): Problem[] {
    const input = {
      elements: [game, ...pieces],
      target: bundle?.target,
      registry: {},
    } as unknown as ValidationInput;
    return gameValidator.validate(input) as Problem[];
  }
  const codesOf = (game: Element, pieces?: readonly Element[]): string[] =>
    problemsOf(game, pieces).map((problem) => problem.code);

  const withMechanics = (mechanics: Json[]) =>
    element('msm:game', 'demo:prison', { ...PRISON_DATA, mechanics });
  const mineWith = (patch: Record<string, Json>, second: Record<string, Json> = {}) => {
    const [a, b] = MINES.mines as JsonObject[];
    return withMechanics([
      {
        ...MINES,
        mines: [
          { ...a, ...patch },
          { ...b, ...second },
        ],
      },
      SELLING,
      RANKS,
    ]);
  };
  const sellingWith = (patch: Record<string, Json>) =>
    withMechanics([MINES, { ...SELLING, ...patch }, RANKS]);
  const ranksWith = (patch: Record<string, Json>) =>
    withMechanics([MINES, SELLING, { ...RANKS, ...patch }]);

  it('the sample has no problem above info, and none of the mines, selling or ranks', () => {
    const problems = problemsOf(RAW);
    expect(problems.filter((one) => one.severity !== 'info')).toEqual([]);
    expect(problems.map((one) => one.code)).not.toContain('games.not-ready');
  });

  it.each<[string, () => string[]]>([
    ['games.mines.unknown-area', () => codesOf(mineWith({ area: 'demo:nowhere' }))],
    [
      'games.mines.too-big',
      () =>
        codesOf(RAW, [
          ...PIECES.filter((one) => one.id !== MINE_A.id),
          area('demo:prison/mine_a', [0, 0, 0], [32, 31, 31]),
        ]),
    ],
    ['games.mines.unknown-rank', () => codesOf(mineWith({}, { least_rank: 'z' }))],
    ['games.mines.unknown-rank', () => codesOf(withMechanics([MINES, SELLING]))],
    [
      'games.mines.other-dimension',
      () =>
        codesOf(RAW, [
          ...PIECES.filter((one) => one.id !== MINE_A.id),
          element('msm:area', 'demo:prison/mine_a', {
            name: 'A',
            dimension: 'minecraft:the_nether',
            from: [0, 60, 0],
            to: [15, 75, 15],
          }),
        ]),
    ],
    ['games.mines.exit-inside', () => codesOf(mineWith({ exit: [4, 64, 4] }))],
    ['games.mines.overlap', () => codesOf(mineWith({}, { area: 'demo:prison/mine_a' }))],
    ['games.selling.unknown-money', () => codesOf(sellingWith({ money: 'demo:cash' }))],
    ['games.selling.no-area', () => codesOf(sellingWith({ area: undefined as never }))],
    ['games.selling.no-area', () => codesOf(sellingWith({ area: 'demo:nowhere' }))],
    ['games.selling.no-person', () => codesOf(sellingWith({ ways: ['person'] }))],
    [
      'games.selling.twice',
      () =>
        codesOf(
          sellingWith({
            prices: [
              { item: 'minecraft:stone', price: 1 },
              { item: 'minecraft:stone', price: 2 },
            ],
          }),
        ),
    ],
    ['games.selling.area-cost', () => codesOf(RAW)],
    ['games.ranks.no-selling', () => codesOf(withMechanics([MINES, RANKS]))],
    [
      'games.ranks.none',
      () => codesOf(ranksWith({ ranks: [{ id: 'a', name: 'A', price: 0, colour: 'gray' }] })),
    ],
    [
      'games.ranks.bad-id',
      () =>
        codesOf(
          ranksWith({
            ranks: [
              { id: 'a', name: 'A', price: 0, colour: 'gray' },
              { id: 'B!', name: 'B', price: 10, colour: 'gray' },
            ],
          }),
        ),
    ],
    [
      'games.ranks.unknown-kit',
      () =>
        codesOf(
          RAW,
          PIECES.filter((one) => one.id !== PICK.id),
        ),
    ],
    ['games.ranks.no-free-place', () => codesOf(ranksWith({ free_at: undefined as never }))],
    [
      'games.ranks.cheaper',
      () =>
        codesOf(
          ranksWith({
            ranks: [
              { id: 'a', name: 'A', price: 0, colour: 'gray' },
              { id: 'b', name: 'B', price: 100, colour: 'gray' },
              { id: 'c', name: 'C', price: 50, colour: 'gray' },
            ],
            last: 'nothing',
          }),
        ),
    ],
    ['games.ranks.under-names', () => codesOf(sellingWith({ shows: ['below_name'] }))],
  ])('%s', (code, codes) => {
    expect(codes()).toContain(code);
  });

  it('lists every code it reports', () => {
    expect(MINES_PROBLEM_CODES).toHaveLength(6);
    expect(SELLING_PROBLEM_CODES).toHaveLength(5);
    expect(RANKS_PROBLEM_CODES).toHaveLength(7);
  });
});

/** The parts of `@msm/sim`'s `LocalWorldSource` the Prison play-throughs read. */
interface PrisonSource {
  tick(): void;
  chat(line: string): { result: string; answer: readonly string[] };
  readonly lines: readonly { readonly text: string; readonly onlyInMinecraft?: boolean }[];
  readonly world: { get(pos: { x: number; y: number; z: number }): { name: string } | null };
  readonly functions: {
    readonly state: {
      corner: { x: number; y: number; z: number };
      score(holder: string, objective: string): number | undefined;
    };
  };
  readonly practice: {
    act(action: JsonObject): { ok: boolean; said: string };
    setUserAway(away: boolean): void;
    all(): readonly {
      readonly name: string;
      readonly pos: { x: number; y: number; z: number };
      readonly inventory: { count(id: string): number };
    }[];
  };
}

const REPO_ROOT = fileURLToPath(new URL('../../../../../../', import.meta.url));
/** The test area's corner: mine A's block 0, 60, 0 lands at the area's 2, 2, 2. */
const CORNER = { x: -2, y: 58, z: -2 };

/**
 * Prison in Try it: the lowered files, and the mines' own templates as the app hands them over
 * (`games.templates`: Try it does not read `.nbt` files).
 */
async function playPrison() {
  const sim = (await import(pathToFileURL(join(REPO_ROOT, 'packages/sim/src/index.ts')).href)) as {
    LocalWorldSource: new (options: Record<string, unknown>) => PrisonSource;
  };
  const [bundle] = builtInTargets;
  const templates = new Map<string, ReturnType<typeof mineTemplateBlocks>>();
  const copied = (mechanicsOf(PRISON)[0]?.mines ?? []) as JsonObject[];
  (MINES.mines as JsonObject[]).forEach((mine, i) => {
    const box = readMine(copied[i] ?? {}, i).box;
    if (box === undefined) throw new Error('no box');
    const size: [number, number, number] = [0, 1, 2].map(
      (k) => (box.max[k] as number) - (box.min[k] as number) + 1,
    ) as [number, number, number];
    (mine.blocks as JsonObject[]).forEach((one, k) => {
      if (k === 0) return;
      templates.set(
        `demo:msm_games/game/prison/mines/${i}_${k}`,
        mineTemplateBlocks(size, String(one.block)),
      );
    });
  });
  const source = new sim.LocalWorldSource({
    files: await lowered([PRISON, ...PIECES]),
    target: bundle?.target,
    seed: 1,
    logLimit: 100_000,
    games: { elements: [], templates },
  });
  source.functions.state.corner = CORNER;
  source.practice.setUserAway(true);
  const ticks = (n: number) => {
    for (let i = 0; i < n; i += 1) source.tick();
  };
  const said = () => source.lines.filter((line) => !line.onlyInMinecraft).map((line) => line.text);
  const block = (x: number, y: number, z: number) =>
    source.world.get({ x: x - CORNER.x, y: y - CORNER.y, z: z - CORNER.z })?.name ??
    'minecraft:air';
  return { source, ticks, said, block };
}

describe('B888’s mechanics in Try it', () => {
  beforeAll(warmUp, 60_000);

  it('a 16 by 16 by 16 mine fills with each block within 5 points of its weight', async () => {
    const { source, ticks, block } = await playPrison();
    source.practice.act({ do: 'join', who: 'Sam', at: { pos: [8.5, 76, 18.5] } });
    ticks(25);
    const counts = new Map<string, number>();
    for (let y = 60; y <= 75; y += 1) {
      for (let z = 0; z <= 15; z += 1) {
        for (let x = 0; x <= 15; x += 1) {
          const name = block(x, y, z);
          counts.set(name, (counts.get(name) ?? 0) + 1);
        }
      }
    }
    const share = (name: string) => ((counts.get(name) ?? 0) / 4096) * 100;
    expect(share('minecraft:stone')).toBeGreaterThan(65);
    expect(share('minecraft:stone')).toBeLessThan(75);
    expect(Math.abs(share('minecraft:coal_ore') - 20)).toBeLessThan(5);
    expect(Math.abs(share('minecraft:iron_ore') - 10)).toBeLessThan(5);
    expect(counts.get('minecraft:air') ?? 0).toBe(0);
  });

  it('a sale of 64 adds 64 times the price; a rank-up below the price is refused, at it bought', async () => {
    const { source, ticks, said } = await playPrison();
    const act = (action: JsonObject) => source.practice.act(action);
    act({ do: 'join', who: 'Sam', at: { pos: [8.5, 76, 18.5] } });
    ticks(25);
    const money = () => source.functions.state.score('Sam', 'demo.prison.money');
    const rank = () => source.functions.state.score('Sam', 'demo.msm_rank');
    expect(money()).toBe(0);
    expect(rank()).toBe(0);
    source.chat('/give Sam minecraft:coal_ore 64');
    expect(act({ do: 'trigger', who: 'Sam', objective: 'demo.msm_sell' }).ok).toBe(true);
    ticks(2);
    expect(money()).toBe(64 * 4);
    expect(said()).toContain('Sold for 256.');
    // B costs 100: bought; Free costs 500 and Sam has 156: refused.
    expect(act({ do: 'trigger', who: 'Sam', objective: 'demo.msm_rankup' }).ok).toBe(true);
    ticks(2);
    expect(rank()).toBe(1);
    expect(money()).toBe(156);
    expect(said()).toContain('Sam is now rank B.');
    // Rank B's kit: the pickaxe.
    const sam = () => source.practice.all().find((one) => one.name === 'Sam');
    expect(sam()?.inventory.count('minecraft:iron_pickaxe')).toBe(1);
    expect(act({ do: 'trigger', who: 'Sam', objective: 'demo.msm_rankup' }).ok).toBe(true);
    ticks(2);
    expect(rank()).toBe(1);
    expect(money()).toBe(156);
    expect(said()).toContain('Rank Free costs 500: sell more to rank up.');
  });

  it('the sell area sells within a second; half of mine A mined fills it up again', async () => {
    const { source, ticks, said, block } = await playPrison();
    const act = (action: JsonObject) => source.practice.act(action);
    act({ do: 'join', who: 'Sam', at: { pos: [8.5, 76, 18.5] } });
    ticks(25);
    source.chat('/give Sam minecraft:stone 10');
    act({ do: 'join', who: 'Sam', at: { pos: [31.5, 58, 31.5] } });
    ticks(25);
    expect(source.functions.state.score('Sam', 'demo.prison.money')).toBe(10);
    // Half the box (8 of 16 layers) mined: filled up again within the next second.
    source.chat('/fill 0 60 0 15 67 15 minecraft:air');
    expect(block(4, 62, 4)).toBe('minecraft:air');
    ticks(25);
    expect(said()).toContain('Mine A has filled up again.');
    expect(block(4, 62, 4)).not.toBe('minecraft:air');
    expect(block(4, 62, 4)).not.toBe('minecraft:cave_air');
  });

  it('mine B is closed to rank A: a player inside is moved to its exit', async () => {
    const { source, ticks, said } = await playPrison();
    source.practice.act({ do: 'join', who: 'Kim', at: { pos: [8.5, 76, 18.5] } });
    ticks(25);
    source.practice.act({ do: 'join', who: 'Kim', at: { pos: [21.5, 61, 1.5] } });
    ticks(2);
    const at = source.practice.all().find((one) => one.name === 'Kim')?.pos;
    expect(at && [at.x + CORNER.x, at.z + CORNER.z]).toEqual([21.5, 6.5]);
    expect(said()).toContain('Mine B is for rank B and up: rank up to mine here.');
  });
});
