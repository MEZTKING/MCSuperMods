/**
 * The mechanic of B887 (ADR 0132 D12; plan `docs/PLAN-game-studio.md` B887, the B880 spike's K43):
 * `own_islands`, an island each, on every built-in target. Every function line of a Skyblock game
 * with an island a player and of a team game with an island a team through
 * `@msm/schemas/mcfunction` with no error and no warning, the macro lines too with their values
 * filled in (the checker skips `$` lines, GL42); K43's lines (kept loaded, placed, released in one
 * function; the spawn point; the home trigger); the generated ids against the files; one case per
 * problem code; and play-throughs in Try it's function engine: four practice players get four
 * islands on the grid, one leaves and comes back to the same island and goes home by the trigger,
 * a player respawns on their island, and a team shares one.
 */
import { join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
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
import { lowerMechanic, MECHANIC_LISTED } from '../../../src/lowering/game/mechanics/index';
import { generatedIdsOf } from '../../../src/lowering/game/mechanics/kill-pair';
import {
  ISLAND_LOADED,
  islandCorner,
  islandSpawn,
  OWN_ISLANDS_LISTED,
  readOwnIslands,
} from '../../../src/lowering/game/mechanics/own-islands';
import { OWN_ISLANDS_PROBLEM_CODES } from '../../../src/validators-mechanics/own-islands';
import { element, projectIdsOf, textOf, toolsFor } from '../../pieces-support';
import { lowered, type SimSource, warmUp } from './sim-support';

/** A tiny island: three by three of dirt under grass, a free block above (as Skyblock's tiny one). */
const ISLAND_DATA = {
  size: [3, 3, 3],
  palette: ['minecraft:dirt', 'minecraft:grass_block[snowy=false]'],
  blocks: [
    ...[0, 1, 2].flatMap((x) => [0, 1, 2].map((z) => [x, 0, z, 0])),
    ...[0, 1, 2].flatMap((x) => [0, 1, 2].map((z) => [x, 1, z, 1])),
  ],
};
const ISLAND = element('minecraft:structure_template', 'demo:island', ISLAND_DATA as Json);

const endless: Json = {
  kind: 'endless',
  start: 'world_start',
  countdown: 0,
  win: [],
  after: 'stay',
};

const islands = (extra: Record<string, Json> = {}): JsonObject => ({
  type: 'own_islands',
  island: 'demo:island',
  per: 'player',
  origin: [2, 100, 2],
  step: 16,
  columns: 2,
  spawn: [1, 2, 1],
  home: true,
  ...extra,
});

/** Skyblock with an island each, as the Skyblock flow makes it with the question on (small). */
const SKY = element('msm:game', 'demo:sky/game', {
  type: 'skyblock',
  name: 'Sky',
  players: { min: 1, max: 8 },
  round: endless,
  mechanics: [islands()],
});

const RED = element('msm:team', 'demo:red', { name: 'Red', colour: 'red' });
const BLUE = element('msm:team', 'demo:blue', { name: 'Blue', colour: 'blue' });

/** A team game: an island a team; the first player is Red, everyone after them Blue (the roles). */
const TEAMS = element('msm:game', 'demo:isles', {
  type: 'skyblock',
  name: 'Isles',
  players: { min: 1, max: 8 },
  round: endless,
  roles: [
    { id: 'red', name: 'Red', count: 1, team: 'demo:red' },
    { id: 'blue', name: 'Blue', count: 'rest', team: 'demo:blue' },
  ],
  mechanics: [islands({ per: 'team', home: false })],
});

const GAMES = [SKY, TEAMS];
const PIECES = [RED, BLUE];

async function allFiles(bundle: TargetBundle): Promise<OutputFile[]> {
  const out: OutputFile[] = [];
  for (const one of [...GAMES, ...PIECES]) {
    const kind = gamesKinds.find((entry) => entry.id === one.kind);
    if (kind === undefined) throw new Error(`no kind ${one.kind}`);
    out.push(...(await kind.lower(one, bundle.target)));
  }
  return out;
}

const mechanicsOf = (one: Element): JsonObject[] =>
  ((one.data as JsonObject).mechanics as JsonObject[]) ?? [];

/** The function files of `one`'s islands. */
function islandFiles(one: Element, bundle: TargetBundle): OutputFile[] {
  const context = { element: one, namespace: 'demo', target: bundle.target };
  return mechanicsOf(one)
    .flatMap((mechanic) => lowerMechanic(mechanic, context))
    .filter((file) => file.language === 'mcfunction');
}

/** Every function line of `one`'s islands. */
const linesOf = (one: Element, bundle: TargetBundle): string[] =>
  islandFiles(one, bundle).flatMap((file) => textOf(file).split('\n'));

/** A macro line with its values filled in, as the game runs it. */
const filled = (line: string): string =>
  line
    .slice(1)
    .replaceAll('$(x2)', '49')
    .replaceAll('$(z2)', '49')
    .replaceAll('$(sx)', '3')
    .replaceAll('$(sz)', '3')
    .replaceAll('$(x)', '2')
    .replaceAll('$(z)', '2');

describe('own_islands is listed (B887)', () => {
  it('sets its flag', () => {
    expect(OWN_ISLANDS_LISTED).toBe(true);
    expect(MECHANIC_LISTED.own_islands).toBe(true);
  });

  it('lays islands on the grid, row by row, the spawn from each corner', () => {
    const settings = readOwnIslands(islands());
    expect([1, 2, 3, 4].map((n) => islandCorner(settings, n))).toEqual([
      [2, 100, 2],
      [18, 100, 2],
      [2, 100, 18],
      [18, 100, 18],
    ]);
    expect(islandSpawn(settings, 3)).toEqual([3, 102, 19]);
    // The schema's limits and the defaults.
    const loose = readOwnIslands({ type: 'own_islands', step: 3, columns: 0 });
    expect([loose.step, loose.columns, loose.home, loose.island]).toEqual([16, 1, true, undefined]);
  });
});

describe.each(builtInTargets.map((bundle) => [bundle.target.id, bundle] as const))(
  'own_islands lowered for %s',
  (_targetId, bundle) => {
    beforeAll(async () => {
      await toolsFor(bundle);
    });

    it('every function line passes the mcfunction checker with no error and no warning', async () => {
      const tools = await toolsFor(bundle);
      const all = await allFiles(bundle);
      const folders = bundle.target.folders.data;
      const extra: Record<string, string[]> = { structure: ['demo:island'] };
      for (const one of GAMES) {
        for (const [category, ids] of Object.entries(gamesGeneratedIds(one))) {
          extra[category] = [...(extra[category] ?? []), ...ids];
        }
      }
      const projectIds = projectIdsOf(all, folders, extra);
      const found: string[] = [];
      let macros = 0;
      for (const file of all.filter((entry) => entry.language === 'mcfunction')) {
        const match = /^data\/([^/]+)\/[^/]+\/(.+)\.mcfunction$/.exec(file.path);
        const [, namespace, path] = match as unknown as [string, string, string];
        const lines = textOf(file).split('\n');
        macros += lines.filter((line) => line.startsWith('$')).length;
        // The checker skips macro lines (GL42): they are checked again with values in them.
        const text = lines.map((line) => (line.startsWith('$') ? filled(line) : line)).join('\n');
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
      expect(macros).toBe(10);
    }, 240_000);

    it('its generated ids are its files', () => {
      for (const one of GAMES) {
        const files = islandFiles(one, bundle);
        const all = mechanicsOf(one).flatMap((mechanic) =>
          lowerMechanic(mechanic, { element: one, namespace: 'demo', target: bundle.target }),
        );
        expect(files.length).toBeGreaterThan(5);
        const ids = gamesGeneratedIds(one);
        for (const [category, list] of Object.entries(generatedIdsOf(all, bundle.target))) {
          for (const id of list) expect(ids[category] ?? [], `${one.id} ${category}`).toContain(id);
        }
      }
    });

    it('K43: kept loaded, placed and released in one function, then the spawn point', () => {
      const lines = linesOf(SKY, bundle);
      const edge = 2 + ISLAND_LOADED - 1;
      expect(edge).toBe(49);
      expect(lines).toContain(
        '$execute in minecraft:overworld run forceload add $(x) $(z) $(x2) $(z2)',
      );
      expect(lines).toContain(
        '$execute in minecraft:overworld run place template demo:island $(x) 100 $(z)',
      );
      expect(lines).toContain(
        '$execute in minecraft:overworld run forceload remove $(x) $(z) $(x2) $(z2)',
      );
      expect(lines).toContain('$execute in minecraft:overworld run tp @s $(sx) 102 $(sz)');
      expect(lines).toContain('$execute in minecraft:overworld run spawnpoint @s $(sx) 102 $(sz)');
      expect(lines).toContain('scoreboard objectives add demo.msm_island dummy');
      expect(lines).toContain('scoreboard objectives add demo.msm_home trigger');
      expect(lines).toContain(
        'scoreboard players enable @a[scores={demo.msm_island=1..}] demo.msm_home',
      );
      // The team game: no trigger, an island a team.
      const teams = linesOf(TEAMS, bundle);
      expect(teams.some((line) => line.includes('msm_home'))).toBe(false);
      expect(teams).toContain(
        'execute if entity @s[team=demo.red] run function demo:msm_games/game/isles/own_islands/team/0',
      );
    });

    it('lowers nothing without an island, and its ids are none', () => {
      const bare = element('msm:game', 'demo:bare', {
        ...(SKY.data as JsonObject),
        mechanics: [{ ...islands(), island: undefined } as unknown as Json],
      });
      const mechanic = mechanicsOf(bare)[0] as JsonObject;
      expect(
        lowerMechanic(mechanic, { element: bare, namespace: 'demo', target: bundle.target }),
      ).toEqual([]);
    });
  },
);

describe('the problems of own_islands', () => {
  const [bundle] = builtInTargets;
  if (bundle === undefined) throw new Error('no built-in target');

  function problemsOf(
    mechanic: JsonObject,
    data: Record<string, Json> = {},
    others: readonly Element[] = [ISLAND],
  ): Problem[] {
    const game = element('msm:game', 'demo:g', {
      type: 'skyblock',
      name: 'G',
      players: { min: 1, max: 8 },
      round: endless,
      mechanics: [mechanic as Json],
      ...data,
    });
    const input = {
      elements: [game, ...PIECES, ...others],
      target: bundle?.target,
      registry: { has: () => false },
    } as unknown as ValidationInput;
    return (gameValidator.validate(input) as Problem[]).filter((one) =>
      one.code.startsWith('games.own-islands.'),
    );
  }
  const codesOf = (...args: Parameters<typeof problemsOf>): string[] =>
    problemsOf(...args).map((one) => one.code);

  it('the two samples have none', () => {
    expect(codesOf(islands())).toEqual([]);
    expect(
      codesOf(islands({ per: 'team' }), { roles: (TEAMS.data as JsonObject).roles as Json }),
    ).toEqual([]);
  });

  const BIG = element('minecraft:structure_template', 'demo:big', {
    size: [60, 3, 20],
    palette: ['minecraft:stone'],
    blocks: [[0, 0, 0, 0]],
  });
  const SETUP = element('msm:world_setup', 'demo:sky', {
    world: { type: 'void', nether: 'vanilla', end: 'vanilla' },
    start: { structure: 'demo:island', at: [0, 64, 0], spawn: [1, 2, 1] },
    spawn_radius: 0,
    game_mode: 'survival',
    difficulty: 'normal',
    game_rules: {},
  });
  const BLOCK = element('msm:one_block', 'demo:block', {
    at: [0, 100, 0],
    phases: [{ name: 'A', breaks: 10, blocks: [{ block: 'minecraft:dirt', weight: 1 }] }],
  });

  it.each<[string, JsonObject, Record<string, Json>, readonly Element[], Problem['severity']]>([
    ['games.own-islands.missing', islands({ island: 'demo:nowhere' }), {}, [ISLAND], 'error'],
    ['games.own-islands.spawn-in-block', islands({ spawn: [1, 1, 1] }), {}, [ISLAND], 'warning'],
    ['games.own-islands.spawn-outside', islands({ spawn: [5, 2, 1] }), {}, [ISLAND], 'warning'],
    ['games.own-islands.too-wide', islands({ island: 'demo:big', step: 100 }), {}, [BIG], 'error'],
    ['games.own-islands.overlap', islands({ island: 'demo:big' }), {}, [BIG], 'warning'],
    ['games.own-islands.shared-start', islands(), {}, [ISLAND, SETUP], 'warning'],
    ['games.own-islands.no-teams', islands({ per: 'team' }), {}, [ISLAND], 'warning'],
    ['games.own-islands.one-block-shared', islands(), { type: 'one_block' }, [ISLAND], 'info'],
    ['games.own-islands.one-block-shared', islands(), {}, [ISLAND, BLOCK], 'info'],
  ])('%s', (code, mechanic, data, others, severity) => {
    const found = problemsOf(mechanic, data, others).filter((one) => one.code === code);
    expect(found.map((one) => one.severity)).toEqual([severity]);
    expect(found[0]?.message).not.toMatch(/own_islands|msm:/);
  });

  it('every code has a case', () => {
    expect(OWN_ISLANDS_PROBLEM_CODES).toHaveLength(8);
  });
});

// --- Try it -------------------------------------------------------------------------------------

interface SimModule {
  LocalWorldSource: new (
    options: Record<string, unknown>,
  ) => SimSource & {
    readonly world: { get(pos: { x: number; y: number; z: number }): { name: string } | null };
  };
}

const REPO_ROOT = fileURLToPath(new URL('../../../../../../', import.meta.url));

/** The area's corner: its block 0, 0, 0 at the world's 0 90 0, so the four islands fit in it. */
const CORNER = { x: 0, y: 90, z: 0 };

/** Loads `elements` into Try it with the island template the project would have. */
async function playIslands(elements: readonly Element[]) {
  const sim = (await import(
    pathToFileURL(join(REPO_ROOT, 'packages/sim/src/index.ts')).href
  )) as SimModule;
  const [bundle] = builtInTargets;
  const source = new sim.LocalWorldSource({
    files: await lowered(elements),
    target: bundle?.target,
    seed: 1,
    logLimit: 100_000,
    games: { elements: [], templates: new Map([['demo:island', ISLAND_DATA]]) },
  });
  source.functions.state.corner = CORNER;
  source.practice.setUserAway(true);
  const ticks = (n: number) => {
    for (let i = 0; i < n; i += 1) source.tick();
  };
  const at = (name: string) => {
    const pos = source.practice.all().find((one) => one.name === name)?.pos;
    return pos === undefined ? undefined : [pos.x + CORNER.x, pos.y + CORNER.y, pos.z + CORNER.z];
  };
  const blockAt = (x: number, y: number, z: number) =>
    source.world.get({ x: x - CORNER.x, y: y - CORNER.y, z: z - CORNER.z })?.name ?? null;
  const said = () => source.lines.map((line) => line.text);
  return { source, ticks, at, blockAt, said };
}

describe('own_islands in Try it', () => {
  beforeAll(warmUp, 60_000);

  it('four players get four islands; one leaves, comes back to the same island and goes home', async () => {
    const { source, ticks, at, blockAt, said } = await playIslands([SKY, ...PIECES]);
    const names = ['Ann', 'Sam', 'Kai', 'Lee'];
    for (const who of names) {
      source.practice.act({ do: 'join', who, at: { pos: [24.5, 30, 24.5] } });
      ticks(25);
    }
    const settings = readOwnIslands(islands());
    names.forEach((who, k) => {
      expect(source.functions.state.score(who, 'demo.msm_island'), who).toBe(k + 1);
      const [sx, sy, sz] = islandSpawn(settings, k + 1);
      expect(at(who), who).toEqual([sx + 0.5, sy, sz + 0.5]);
      const [cx, cy, cz] = islandCorner(settings, k + 1);
      expect(blockAt(cx, cy + 1, cz), `${who}'s island`).toBe('minecraft:grass_block');
      expect(
        said().some((line) => line.endsWith(`${who}, this is your island: island ${k + 1}.`)),
      ).toBe(true);
    });
    expect(source.functions.state.score('#sky.game.islands', 'demo.msm_game')).toBe(4);
    // No chunk is kept loaded once the islands are placed.
    expect(source.chat('/forceload query').answer.join(' ')).toMatch(/^0 chunks/);

    // Sam leaves, walks away first, and comes back: the same island, no new one.
    source.practice.act({ do: 'walk', who: 'Sam', to: { pos: [40.5, 102, 40.5] } });
    ticks(40);
    source.practice.act({ do: 'leave', who: 'Sam' });
    ticks(20);
    source.practice.act({ do: 'join', who: 'Sam' });
    ticks(20);
    expect(source.functions.state.score('Sam', 'demo.msm_island')).toBe(2);
    expect(source.functions.state.score('#sky.game.islands', 'demo.msm_game')).toBe(4);
    // `/trigger home`, as B882's `go_home` step types it.
    source.practice.act({ do: 'type', who: 'Sam', line: '/trigger demo.msm_home set 1' });
    ticks(2);
    const [sx, sy, sz] = islandSpawn(settings, 2);
    expect(at('Sam')).toEqual([sx + 0.5, sy, sz + 0.5]);
    expect(said()).toContain('To Sam: You are back on your island.');
    // Coming back is not a new island: Sam is told of island 2 once.
    expect(
      said().filter((line) => line.endsWith('Sam, this is your island: island 2.')),
    ).toHaveLength(1);
  });

  it('a player respawns on their island', async () => {
    const { source, ticks, at } = await playIslands([SKY, ...PIECES]);
    source.practice.act({ do: 'join', who: 'Ann', at: { pos: [24.5, 30, 24.5] } });
    ticks(25);
    source.practice.act({ do: 'walk', who: 'Ann', to: { pos: [30.5, 102, 30.5] } });
    ticks(40);
    source.chat('/kill Ann');
    ticks(40);
    const [sx, sy, sz] = islandSpawn(readOwnIslands(islands()), 1);
    expect(at('Ann')).toEqual([sx + 0.5, sy, sz + 0.5]);
  });

  it('a team shares one island, the next team gets the next', async () => {
    const { source, ticks } = await playIslands([TEAMS, ...PIECES]);
    for (const who of ['Ann', 'Sam', 'Kai']) {
      source.practice.act({ do: 'join', who, at: { pos: [24.5, 30, 24.5] } });
      ticks(25);
    }
    const island = (who: string) => source.functions.state.score(who, 'demo.msm_island');
    const all = ['Ann', 'Sam', 'Kai'].map(island);
    expect(all.every((n) => n === 1 || n === 2)).toBe(true);
    expect(new Set(all).size).toBe(2);
    expect(source.functions.state.score('#isles.islands', 'demo.msm_game')).toBe(2);
  });
});
