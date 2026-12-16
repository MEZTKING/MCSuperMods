/**
 * Held games and the series' hooks (ADR 0132 D10 and D11, E3; B883, the B880 spike's K37, K44 and
 * K45), played in Try it's function engine with practice players on the built Sky battles
 * (`fixtures/sample-community-games/sky-battles`):
 *
 * - a game with `behind` starts held: with four players in its lobby and `start` run it does
 *   nothing for 200 ticks; once `choose` runs it plays a round; `release` holds it again;
 * - a game played after `next_round` runs its `between_rounds` hook before the next countdown, and
 *   the match ends (the lobby) once the hook sets `#<path>.match_over` to 1;
 * - the players carrying the queue tag `<ns>.game.<path>.next` are the ones who play, when any do;
 * - a player who arrives while a round is played watches it in spectator (K45).
 */
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import type { Element, Json, JsonObject, OutputFile } from '@msm/plugin-api';
import { defaultFunctionUri } from '@msm/schemas/mcfunction';
import { builtInTargets } from '@msm/targets';
import { beforeAll, describe, expect, it } from 'vitest';
import { GAMES_KIND_IDS, gamesGeneratedIds, gamesKinds } from '../../src/index';
import { ENDING_SECONDS, GAME_STATES } from '../../src/lowering/game/names';
import { lowerOn } from '../on-target';
import { projectIdsOf, textOf, toolsFor } from '../pieces-support';
import { type Play, play, warmUp } from './mechanics/sim-support';

const REPO_ROOT = fileURLToPath(new URL('../../../../../', import.meta.url));
const FOLDER = join(REPO_ROOT, 'fixtures', 'sample-community-games', 'sky-battles', 'content');

function jsonFiles(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) return jsonFiles(path);
    return name.endsWith('.json') ? [path] : [];
  });
}

const KINDS = new Set<string>(GAMES_KIND_IDS);
/** The project's own loot tables (its chests'), which the game's lines name. */
const LOOT_TABLES: readonly string[] = jsonFiles(FOLDER)
  .map((path) => JSON.parse(readFileSync(path, 'utf8')) as Element)
  .filter((one) => one.kind === 'minecraft:loot_table')
  .map((one) => one.id);
const ELEMENTS: readonly Element[] = jsonFiles(FOLDER)
  .map((path) => JSON.parse(readFileSync(path, 'utf8')) as Element)
  .filter((one) => KINDS.has(one.kind));
const GAME = ELEMENTS.find((one) => one.kind === 'msm:game') as Element;
const NS = GAME.id.slice(0, GAME.id.indexOf(':'));
const PATH = GAME.id.slice(GAME.id.indexOf(':') + 1);
const FN = `${NS}:msm_games/game/${PATH}`;
const OBJECTIVE = `${NS}.msm_game`;
const ROUND_OBJECTIVE = `${NS}.msm_round.${PATH}`;
const tag = (name: string): string => `${NS}.game.${PATH}.${name}`;

const dataOf = (one: Element): JsonObject => one.data as JsonObject;
const withData = (extra: Record<string, Json>): Element => ({
  ...GAME,
  data: { ...dataOf(GAME), ...extra },
});

const PLAYERS = ['Alex', 'Sam', 'Kim', 'Lee'] as const;
const CORNER = { x: -24, y: 90, z: -24 };
const COUNTDOWN = ((dataOf(GAME).round as JsonObject).countdown as number | undefined) ?? 10;

/** Loads `game` (with `extra` files) and joins the four players at its lobby. */
async function ready(
  game: Element,
  extra: readonly (readonly [string, string])[] = [],
): Promise<Play> {
  const elements = ELEMENTS.map((one) => (one.id === game.id ? game : one));
  const world = await play(elements, CORNER, extra);
  world.source.practice.setUserAway(true);
  world.ticks(2);
  const [x, y, z] = (dataOf(game).lobby as JsonObject).spawn as number[];
  PLAYERS.forEach((who, i) => {
    world.act({ do: 'join', who, at: { pos: [(x as number) + i, y as number, z as number] } });
  });
  world.ticks(30);
  return world;
}

const run = (world: Play, name: string): void => {
  world.source.chat(`/function ${FN}/${name}`);
};
const state = (world: Play): number | undefined => world.score(`#${PATH}.state`, OBJECTIVE);
const inRound = (world: Play): string[] =>
  PLAYERS.filter((who) => world.tags(who).has(tag('player')));

beforeAll(async () => {
  await warmUp();
}, 120_000);

describe('held games (B883, K44)', () => {
  it('a game behind a main lobby does nothing for 200 ticks, plays once chosen and is held again', async () => {
    const held = withData({ behind: 'demo:night' });
    const world = await ready(held);
    run(world, 'start');
    world.ticks(200);
    expect(state(world) ?? 0).toBe(GAME_STATES.waiting);
    expect(inRound(world)).toEqual([]);
    expect(PLAYERS.map((who) => world.score(who, ROUND_OBJECTIVE))).toEqual(
      PLAYERS.map(() => undefined),
    );
    expect(world.score(`#${PATH}.chosen`, OBJECTIVE)).toBe(0);

    run(world, 'choose');
    world.ticks(COUNTDOWN * 20 + 60);
    expect(world.score(`#${PATH}.chosen`, OBJECTIVE)).toBe(1);
    expect(state(world)).toBe(GAME_STATES.playing);
    expect(inRound(world)).toHaveLength(PLAYERS.length);

    run(world, 'release');
    world.ticks(2);
    expect(world.score(`#${PATH}.chosen`, OBJECTIVE)).toBe(0);
    expect(state(world)).toBe(GAME_STATES.waiting);
    run(world, 'start');
    world.ticks(200);
    expect(state(world)).toBe(GAME_STATES.waiting);
    expect(inRound(world)).toEqual([]);
  }, 60_000);

  it('a game with no behind plays as before (not held)', async () => {
    const world = await ready(GAME);
    world.ticks(COUNTDOWN * 20 + 60);
    expect(state(world)).toBe(GAME_STATES.playing);
    expect(world.score(`#${PATH}.chosen`, OBJECTIVE)).toBeUndefined();
  }, 60_000);
});

describe('the series hooks (B883, K37)', () => {
  const series = withData({
    // Started by command, so the match's end is not followed by a countdown of its own.
    round: { ...(dataOf(GAME).round as JsonObject), after: 'next_round', start: 'command' },
  });
  /** A `between_rounds` hook that counts the rounds and ends the match after the second. */
  const HOOK: readonly (readonly [string, string])[] = [
    [
      `data/${NS}/tags/function/msm_games/game/${PATH}/between_rounds.json`,
      JSON.stringify({ values: ['demo:series'] }),
    ],
    [
      'data/demo/function/series.mcfunction',
      [
        `scoreboard players add #${PATH}.played ${OBJECTIVE} 1`,
        `execute if score #${PATH}.played ${OBJECTIVE} matches 2.. run scoreboard players set #${PATH}.match_over ${OBJECTIVE} 1`,
      ].join('\n'),
    ],
  ];

  it('between_rounds runs before the next round, and match_over ends the match', async () => {
    const world = await ready(series, HOOK);
    run(world, 'start');
    world.ticks(COUNTDOWN * 20 + 60);
    expect(state(world)).toBe(GAME_STATES.playing);
    run(world, 'end');
    world.ticks((ENDING_SECONDS + 1) * 20);
    expect(world.score(`#${PATH}.played`, OBJECTIVE)).toBe(1);
    expect(world.score(`#${PATH}.match_over`, OBJECTIVE)).toBe(0);
    // The next round's countdown began.
    expect(state(world)).toBe(GAME_STATES.countdown);
    world.ticks(COUNTDOWN * 20 + 60);
    expect(state(world)).toBe(GAME_STATES.playing);
    run(world, 'end');
    world.ticks((ENDING_SECONDS + 1) * 20);
    expect(world.score(`#${PATH}.played`, OBJECTIVE)).toBe(2);
    expect(world.score(`#${PATH}.match_over`, OBJECTIVE)).toBe(1);
    expect(state(world)).toBe(GAME_STATES.waiting);
    world.ticks(COUNTDOWN * 20 + 60);
    expect(state(world)).toBe(GAME_STATES.waiting);
  }, 60_000);

  it('the players carrying the queue tag are the ones who play', async () => {
    const world = await ready(GAME);
    for (const who of ['Kim', 'Lee']) world.source.chat(`/tag ${who} add ${tag('next')}`);
    world.ticks(COUNTDOWN * 20 + 60);
    expect(state(world)).toBe(GAME_STATES.playing);
    expect(inRound(world).sort()).toEqual(['Kim', 'Lee']);
    expect(world.source.functions.state.games.gameMode('Alex')).toBe('spectator');
  }, 60_000);

  it('a player who arrives during a round watches it (K45)', async () => {
    const world = await ready(GAME);
    world.ticks(COUNTDOWN * 20 + 60);
    expect(state(world)).toBe(GAME_STATES.playing);
    const [x, y, z] = (dataOf(GAME).lobby as JsonObject).spawn as number[];
    world.act({ do: 'join', who: 'Ray', at: { pos: [x as number, y as number, z as number] } });
    world.ticks(40);
    expect(world.tags('Ray').has(tag('player'))).toBe(false);
    expect(world.source.functions.state.games.gameMode('Ray')).toBe('spectator');
  }, 60_000);
});

describe('the lines of a held game in a series (B883)', () => {
  const game = withData({
    behind: 'demo:night',
    round: { ...(dataOf(GAME).round as JsonObject), after: 'next_round' },
  });

  it.each(builtInTargets.map((bundle, index) => [bundle.target.id, index] as const))(
    'every function line passes the checker on %s',
    async (_id, index) => {
      const bundle = builtInTargets[index];
      if (bundle === undefined) throw new Error('no target');
      // Every element of the built game (its kit's functions are named by the game's lines).
      const files: OutputFile[] = [];
      for (const one of ELEMENTS.map((each) => (each.id === game.id ? game : each))) {
        const kind = gamesKinds.find((entry) => entry.id === one.kind);
        if (kind === undefined) throw new Error(`no kind ${one.kind}`);
        files.push(...(await lowerOn(bundle.target, kind.lower(one, bundle.target))));
      }
      const paths = files.map((file) => file.path);
      for (const name of ['choose', 'release', 'match_over']) {
        expect(paths).toContain(`data/${NS}/function/msm_games/game/${PATH}/${name}.mcfunction`);
      }
      const tools = await toolsFor(bundle);
      const folders = bundle.target.folders.data;
      const extra: Record<string, string[]> = {};
      for (const [category, ids] of Object.entries(gamesGeneratedIds(game))) {
        extra[category] = [...ids];
      }
      // The project's loot tables are its own elements, not lowered here; the checker on an older
      // target looks up the ones the lines name.
      extra.loot_table = [...LOOT_TABLES];
      const projectIds = projectIdsOf(files, folders, extra);
      const found: string[] = [];
      let lines = 0;
      for (const file of files) {
        // The game's own functions; the islands' structures are the project's own elements, not
        // lowered here.
        if (file.language !== 'mcfunction' || !file.path.includes(`/msm_games/game/${PATH}/`)) {
          continue;
        }
        if (file.path.includes('/start_spots/')) continue;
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
    },
    120_000,
  );
});
