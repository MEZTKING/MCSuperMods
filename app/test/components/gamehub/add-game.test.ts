/**
 * B889 (ADR 0132 D10, E5, GL44): **Add it to this mod** as a plan of change items. Each of the
 * eighteen game types added to a mod holding each other one (306 pairs) uses no id twice, lists
 * both games behind one main lobby with a pad each, and places the new game apart from the first
 * (whole chunks past it, the main lobby past both). Function lines are moved with their games;
 * **Make a main lobby** and **Turn this into a game** make what they say.
 */
import type { Element, Json, Project } from '@msm/core';
import type { ContentBundle, Target } from '@msm/plugin-api';
import { builtInTargets } from '@msm/targets';
import { beforeAll, describe, expect, it } from 'vitest';
import {
  ADD_GAME_KINDS,
  AddGameError,
  addGamePlan,
  GAME_TYPE_ICONS,
  gameIcon,
  mainLobbyPlan,
  placedBox,
  shiftData,
  shiftLine,
  turnIntoGame,
} from '../../../src/renderer/src/gamehub/add-game';
import { element } from '../fixtures';
import {
  applyItems,
  elementsOfProject,
  emptyMod,
  firstGame,
  starterBundle,
} from './add-game-support';

const target = builtInTargets[0]?.target as unknown as Target;

/** The eighteen game types' starters (the catalogue's). */
const TYPES = Object.keys(GAME_TYPE_ICONS).map((type) => type.replaceAll('_', '-'));

const bundles = new Map<string, ContentBundle>();
const firsts = new Map<string, Project>();
beforeAll(async () => {
  for (const id of TYPES) {
    bundles.set(id, await starterBundle(id, target));
    firsts.set(id, await firstGame(id, target));
  }
}, 120_000);

const gamesIn = (project: Project) =>
  elementsOfProject(project).filter((one) => one.kind === ADD_GAME_KINDS.game);

/** The x and z one game places things over: the game and everything it names. */
function gameBox(project: Project, game: Element) {
  const named = JSON.stringify(game.data);
  const all = elementsOfProject(project);
  const own = all.filter(
    (one) =>
      one.id === game.id ||
      (one.kind !== ADD_GAME_KINDS.mainLobby &&
        !one.id.includes(':main_lobby/') &&
        named.includes(JSON.stringify(one.id))),
  );
  // The structures the game's places name are measured from the whole mod.
  const structures = all.filter((one) => one.kind === ADD_GAME_KINDS.structure);
  return placedBox([...own, ...structures].map((one) => ({ ...one, id: one.id as string })));
}

const apart = (
  a: { minX: number; maxX: number; minZ: number; maxZ: number } | null,
  b: { minX: number; maxX: number; minZ: number; maxZ: number } | null,
) =>
  a === null ||
  b === null ||
  a.maxX < b.minX ||
  b.maxX < a.minX ||
  a.maxZ < b.minZ ||
  b.maxZ < a.minZ;

describe('each type added to a mod holding each other one (306 pairs)', () => {
  it('has eighteen types', () => {
    expect(TYPES).toHaveLength(18);
  });

  it('uses no id twice, lists both games behind one main lobby and keeps them apart', () => {
    let pairs = 0;
    let measured = 0;
    const problems: string[] = [];
    for (const first of TYPES) {
      for (const added of TYPES) {
        if (first === added) continue;
        pairs += 1;
        const mod = firsts.get(first) as Project;
        const bundle = structuredClone(bundles.get(added)) as ContentBundle;
        let project: Project;
        let plan: ReturnType<typeof addGamePlan>;
        try {
          plan = addGamePlan(mod, bundle, 'demo');
          project = applyItems(mod, plan.items);
        } catch (error) {
          problems.push(`${first} + ${added}: ${(error as Error).message}`);
          continue;
        }
        const ids = elementsOfProject(project).map((one) => one.id);
        const twice = ids.filter((id, at) => ids.indexOf(id) !== at);
        if (twice.length > 0) problems.push(`${first} + ${added}: ${twice.join(', ')} twice`);
        const games = gamesIn(project);
        if (games.length !== 2) problems.push(`${first} + ${added}: ${games.length} games`);
        const lobbies = elementsOfProject(project).filter(
          (one) => one.kind === ADD_GAME_KINDS.mainLobby,
        );
        const lobby = lobbies[0];
        if (lobbies.length !== 1 || lobby === undefined) {
          problems.push(`${first} + ${added}: ${lobbies.length} main lobbies`);
          continue;
        }
        const listed = (lobby.data as { games: { game: string; pad: string }[] }).games;
        if (listed.map((one) => one.game).join() !== games.map((one) => one.id).join()) {
          problems.push(
            `${first} + ${added}: the main lobby lists ${listed.map((one) => one.game)}`,
          );
        }
        for (const one of listed) {
          if (!ids.includes(one.pad as never))
            problems.push(`${first} + ${added}: no pad ${one.pad}`);
        }
        const [a, b] = games;
        if (a !== undefined && b !== undefined && gameBox(project, a) && gameBox(project, b)) {
          measured += 1;
        }
        if (
          a !== undefined &&
          b !== undefined &&
          !apart(gameBox(project, a), gameBox(project, b))
        ) {
          problems.push(`${first} + ${added}: the games overlap`);
        }
      }
    }
    expect(problems).toEqual([]);
    expect(pairs).toBe(306);
    // Both games place things in 156 pairs; the types played on the whole world (Lifesteal,
    // Manhunt, UHC...) place nothing and are not measured.
    expect(measured).toBe(156);
  }, 120_000);

  it('takes its ids from the game’s name', async () => {
    const plan = addGamePlan(
      firsts.get('spleef') as Project,
      await starterBundle('tnt-run', target, 'Lava run'),
      'demo',
    );
    expect(plan.gameId).toBe('demo:lava_run');
    const made = plan.items.flatMap((item) => (item.op === 'create' ? [item.elementId] : []));
    expect(made.filter((id) => !String(id).startsWith('demo:main_lobby'))).toEqual(
      expect.arrayContaining(['demo:lava_run']),
    );
  });

  it('adds a third game to the main lobby with a pad of its own', async () => {
    const two = applyItems(
      firsts.get('spleef') as Project,
      addGamePlan(
        firsts.get('spleef') as Project,
        structuredClone(bundles.get('tnt-run')) as ContentBundle,
        'demo',
      ).items,
    );
    const plan = addGamePlan(
      two,
      structuredClone(bundles.get('lifesteal')) as ContentBundle,
      'demo',
    );
    expect(plan.madeMainLobby).toBe(false);
    const three = applyItems(two, plan.items);
    const lobby = elementsOfProject(three).find((one) => one.kind === ADD_GAME_KINDS.mainLobby);
    const listed = (
      (lobby as Element).data as { games: { game: string; pad: string; icon: string }[] }
    ).games;
    expect(listed.map((one) => one.game)).toEqual([
      'demo:spleef',
      'demo:tnt_run',
      'demo:lifesteal',
    ]);
    expect(new Set(listed.map((one) => one.pad)).size).toBe(3);
    expect(listed[2]?.icon).toBe('minecraft:red_dye');
    const games = gamesIn(three);
    for (const [x, y] of [
      [0, 1],
      [0, 2],
      [1, 2],
    ] as const) {
      expect(apart(gameBox(three, games[x] as Element), gameBox(three, games[y] as Element))).toBe(
        true,
      );
    }
  });

  it('refuses a thirteenth game', async () => {
    const lobbyGames: Json[] = Array.from({ length: 12 }, (_unused, n) => ({
      game: `demo:g${n}`,
      icon: 'minecraft:compass',
    }));
    const project = {
      ...emptyMod(target),
      namespaces: [
        {
          name: 'demo',
          elements: [
            ...Array.from({ length: 12 }, (_unused, n) =>
              element(`demo:g${n}` as never, 'msm:game', { name: `G${n}`, type: 'custom' }),
            ),
            element('demo:main_lobby' as never, 'msm:main_lobby', {
              name: 'Main lobby',
              spawn: [0, 64, 0],
              games: lobbyGames,
              choose: 'in_order',
              after_round: 'back_here',
            }),
          ],
          assets: [],
        },
      ],
    } as Project;
    expect(() =>
      addGamePlan(project, structuredClone(bundles.get('spleef')) as ContentBundle, 'demo'),
    ).toThrow(AddGameError);
  });
});

describe('the world’s start, when a mod gets a main lobby (B891)', () => {
  it('becomes the first game’s lobby building, so the first player stays in the main lobby', () => {
    const kept: string[] = [];
    let handed = 0;
    for (const first of TYPES) {
      const mod = firsts.get(first) as Project;
      const setup = elementsOfProject(mod).find((one) => one.kind === ADD_GAME_KINDS.worldSetup);
      const start = (setup?.data as { start?: { structure: string } } | undefined)?.start;
      if (start === undefined) continue;
      const added = TYPES.find((one) => one !== first) as string;
      const plan = addGamePlan(mod, structuredClone(bundles.get(added)) as ContentBundle, 'demo');
      const project = applyItems(mod, plan.items);
      const after = elementsOfProject(project).find((one) => one.id === setup?.id);
      if ((after?.data as { start?: unknown } | undefined)?.start !== undefined) {
        kept.push(first);
        continue;
      }
      handed += 1;
      const game = gamesIn(project)[0];
      const lobby = (game?.data as { lobby?: { building?: { structure: string } } } | undefined)
        ?.lobby;
      expect(lobby?.building?.structure, first).toBe(start.structure);
    }
    // Skyblock and One block have no lobby: their start island is where they are played.
    expect({ handed, kept }).toEqual({ handed: 13, kept: ['skyblock', 'one-block'] });
  });
});

describe('moving things (GL44)', () => {
  it('moves positions, a border’s centre and nothing else', () => {
    expect(
      shiftData({ at: [1, 64, 2], centre: [5, 6], size: 3, name: 'x', list: [[0, 1, 2]] }, 32, -16),
    ).toEqual({ at: [33, 64, -14], centre: [37, -10], size: 3, name: 'x', list: [[32, 1, -14]] });
  });

  it('moves the places of function lines, leaving relative ones', () => {
    expect(shiftLine('fill 0 64 0 10 70 10 minecraft:air', 32, 16)).toBe(
      'fill 32 64 16 42 70 26 minecraft:air',
    );
    expect(shiftLine('setblock ~ ~1 ~ minecraft:stone', 32, 16)).toBe(
      'setblock ~ ~1 ~ minecraft:stone',
    );
    expect(shiftLine('tp @a[x=0,z=5,distance=..3] 1.5 64 2.5', 32, 16)).toBe(
      'tp @a[x=32,z=21,distance=..3] 33.5 64 18.5',
    );
    expect(shiftLine('execute positioned 0 64 0 run summon minecraft:zombie 1 64 1', 32, 0)).toBe(
      'execute positioned 32 64 0 run summon minecraft:zombie 33 64 1',
    );
    expect(shiftLine('place template demo:arena 0 60 0', 16, 16)).toBe(
      'place template demo:arena 16 60 16',
    );
    expect(shiftLine('spreadplayers 0 0 5 20 false @a', 16, 32)).toBe(
      'spreadplayers 16 32 5 20 false @a',
    );
    expect(shiftLine('# fill 0 0 0 1 1 1 stone', 16, 16)).toBe('# fill 0 0 0 1 1 1 stone');
  });
});

describe('Make a main lobby', () => {
  it('lists every game with a pad each, past the games', async () => {
    const mod = firsts.get('spleef') as Project;
    const two = applyItems(
      mod,
      addGamePlan(mod, structuredClone(bundles.get('parkour')) as ContentBundle, 'demo').items,
    );
    const without: Project = {
      ...two,
      namespaces: two.namespaces.map((one) => ({
        ...one,
        elements: one.elements.filter(
          (each) => each.kind !== ADD_GAME_KINDS.mainLobby && !each.id.includes(':main_lobby/'),
        ),
      })),
    };
    const plan = mainLobbyPlan(without, 'demo');
    expect(plan).not.toBeNull();
    const made = applyItems(without, plan?.items ?? []);
    const lobby = elementsOfProject(made).find((one) => one.kind === ADD_GAME_KINDS.mainLobby);
    expect(lobby?.id).toBe('demo:main_lobby');
    expect(lobby?.data).toMatchObject({ games: [{}, {}] });
    expect(mainLobbyPlan(made, 'demo')).toBeNull();
    expect(mainLobbyPlan(mod, 'demo')).toBeNull();
  });
});

describe('Turn this into a game (E6)', () => {
  it('turns a magic block, an empty sky or a world setup into an endless game', () => {
    const with_ = (elements: Element[]): Project => ({
      ...emptyMod(target),
      namespaces: [{ name: 'demo', elements, assets: [] }],
    });
    const block = turnIntoGame(
      with_([element('demo:block' as never, 'msm:one_block', { name: 'Block' })]),
    );
    expect(block?.id).toBe('demo:block/game');
    expect(block?.data).toMatchObject({ type: 'one_block' });
    const sky = turnIntoGame(
      with_([element('demo:sky' as never, 'msm:world_setup', { world: { type: 'void' } })]),
    );
    expect(sky?.data).toMatchObject({ type: 'skyblock', round: { kind: 'endless' } });
    expect(turnIntoGame(with_([]))).toBeNull();
    expect(turnIntoGame(firsts.get('spleef') as Project)).toBeNull();
  });

  it('gives each type its icon', () => {
    expect(gameIcon(element('demo:x' as never, 'msm:game', { type: 'tnt_run' }))).toBe(
      'minecraft:tnt',
    );
    expect(gameIcon(element('demo:x' as never, 'msm:game', { type: 'custom' }))).toBe(
      'minecraft:compass',
    );
  });
});
