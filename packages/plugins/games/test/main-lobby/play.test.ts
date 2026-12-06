/**
 * The main lobby played in Try it's function engine (B886) from the real lowered files: three of
 * the built games (Spleef, TNT run, Sky battles) behind one main lobby in one namespace, four
 * practice players, for each of the four ways to choose: the chosen game plays its round while
 * the others' scores, tags and countdowns stay as they were, and everyone comes back.
 */
import type { Element } from '@msm/plugin-api';
import { beforeAll, describe, expect, it } from 'vitest';
import { GAME_STATES } from '../../src/lowering/game/names';
import { type Play, warmUp } from '../game/mechanics/sim-support';
import {
  atSpawn,
  gameHolder,
  gameIds,
  LOBBY_OBJECTIVE,
  lobbyHolder,
  NS,
  nightOf,
  PLAYERS,
  padMiddle,
  playMainLobby,
  playNight,
  runFunction,
} from './support';

const THREE = ['spleef', 'tnt-run', 'sky-battles'] as const;

beforeAll(async () => {
  await warmUp();
}, 120_000);

const chosen = (world: Play): number => world.score(lobbyHolder('chosen'), LOBBY_OBJECTIVE) ?? 0;
const gameState = (world: Play, gameId: string): number =>
  world.score(gameHolder(gameId, 'state'), LOBBY_OBJECTIVE) ?? 0;
const gameChosen = (world: Play, gameId: string): number =>
  world.score(gameHolder(gameId, 'chosen'), LOBBY_OBJECTIVE) ?? 0;

/**
 * Everything of the games other than `playing`: their holders and players' scores on the
 * namespace's dummy objectives (the shared `deathCount` and statistics move with any game) and
 * the players' tags of those games.
 */
function othersOf(world: Play, games: readonly string[], playing: string): string[] {
  const paths = games
    .filter((one) => one !== playing)
    .map((one) => one.slice(one.indexOf(':') + 1).replaceAll('/', '.'));
  const state = world.source.functions.state as unknown as {
    objectives: Map<string, { name: string; criterion: string; scores: Map<string, number> }>;
    tags: ReadonlyMap<string, ReadonlySet<string>>;
  };
  const out: string[] = [];
  for (const objective of state.objectives.values()) {
    if (objective.criterion !== 'dummy' || !objective.name.startsWith(`${NS}.`)) continue;
    const own = paths.some((path) => objective.name === `${NS}.msm_round.${path}`);
    for (const [holder, score] of objective.scores) {
      if (own || paths.some((path) => holder.startsWith(`#${path}.`))) {
        out.push(`${objective.name} ${holder} ${score}`);
      }
    }
  }
  for (const [holder, tags] of state.tags) {
    for (const tag of tags) {
      if (paths.some((path) => tag.startsWith(`${NS}.game.${path}.`))) out.push(`${holder} ${tag}`);
    }
  }
  return out.sort();
}

/** Plays one way to choose and checks what every way shares. */
async function playWay(
  elements: readonly Element[],
  game: number,
  way: 'walk' | 'menu' | 'vote' | 'in_order',
): Promise<Play> {
  const games = gameIds(elements);
  const { world, steps } = await playMainLobby(elements, game, way, (step, played) => {
    if (step === 'chosen') {
      const id = games[game - 1] as string;
      // The others stay held while it plays.
      for (const other of games.filter((one) => one !== id)) {
        expect(gameChosen(played, other), other).toBe(0);
        expect(gameState(played, other), other).toBe(GAME_STATES.waiting);
      }
      // The menu item is not taken into the round: `choose` clears it after it is given back
      // that tick (B891's parity found it handed straight back).
      if (way === 'menu') {
        for (const one of played.source.practice.all()) {
          expect(one.inventory.slots[8]?.id, one.name).not.toBe('minecraft:carrot_on_a_stick');
        }
      }
      const before = othersOf(played, games, id);
      expect(before.length).toBeGreaterThan(0);
      return () => expect(othersOf(played, games, id)).toEqual(before);
    }
    return undefined;
  });
  const byLabel = new Map(steps.map((step) => [step.label, step]));
  expect(byLabel.get('arrived')?.chosen).toBe(0);
  for (const who of PLAYERS) {
    const pos = byLabel.get('arrived')?.players[who];
    expect(pos?.y, who).toBe(110);
  }
  expect(byLabel.get('chosen')?.chosen).toBe(game);
  expect(byLabel.get('playing')?.chosen).toBe(game);
  expect(byLabel.get('playing')?.state).toBe(GAME_STATES.playing);
  // The round is over: the game is held again and everyone is back.
  expect(byLabel.get('back')?.chosen).toBe(0);
  const id = games[game - 1] as string;
  expect(gameChosen(world, id)).toBe(0);
  expect(gameState(world, id)).toBe(GAME_STATES.waiting);
  for (const who of PLAYERS) expect(atSpawn(world, who), who).toBe(true);
  expect(world.score(lobbyHolder('visit'), LOBBY_OBJECTIVE)).toBe(1);
  expect(byLabel.get('back')?.said).toContain('Back in Game night.');
  return world;
}

describe('the main lobby played (B886)', () => {
  it('walk: the pad with the most players chooses; its round; everyone back', async () => {
    const { elements } = nightOf(THREE);
    expect(gameIds(elements)).toHaveLength(3);
    await playWay(elements, 2, 'walk');
  }, 120_000);

  it('walk: a tie keeps the first game in the list', async () => {
    const { elements } = nightOf(THREE);
    const world = await playNight(elements);
    PLAYERS.forEach((who, i) => {
      world.act({ do: 'walk', who, to: { pos: padMiddle(i < 2 ? 3 : 2) } });
    });
    world.ticks(12 * 20);
    expect(chosen(world)).toBe(2);
  }, 120_000);

  it('menu: the item is kept in the last hotbar slot and the first pick chooses', async () => {
    const { elements } = nightOf(THREE, { choose: 'menu' });
    const world = await playWay(elements, 3, 'menu');
    // Back in the lobby, each player has the menu item in hotbar slot 8 again.
    world.ticks(2);
    for (const one of world.source.practice.all()) {
      expect(one.inventory.slots[8]?.id, one.name).toBe('minecraft:carrot_on_a_stick');
    }
  }, 120_000);

  it('vote: counted when the seconds run out', async () => {
    const { elements } = nightOf(THREE, { choose: 'vote', vote_seconds: 5 });
    await playWay(elements, 3, 'vote');
  }, 120_000);

  it('vote: with no vote the first game is chosen', async () => {
    const { elements } = nightOf(THREE, { choose: 'vote', vote_seconds: 5 });
    const world = await playNight(elements);
    world.ticks(8 * 20);
    expect(chosen(world)).toBe(1);
  }, 120_000);

  it('in order: the games take turns', async () => {
    const { elements } = nightOf(THREE, { choose: 'in_order' });
    const world = await playWay(elements, 1, 'in_order');
    for (let t = 0; t < 15 * 20 && chosen(world) === 0; t += 1) world.ticks(1);
    expect(chosen(world)).toBe(2);
  }, 120_000);

  it('after a round, straight into the next game in order', async () => {
    const { elements } = nightOf(THREE, { after_round: 'next_in_order' });
    const games = gameIds(elements);
    const world = await playNight(elements);
    for (const who of PLAYERS) world.act({ do: 'walk', who, to: { pos: padMiddle(3) } });
    world.ticks(12 * 20);
    expect(chosen(world)).toBe(3);
    for (let t = 0; t < 30 * 20 && gameState(world, games[2] as string) !== 2; t += 1)
      world.ticks(1);
    runFunction(world, `${(games[2] as string).replace(':', ':msm_games/game/')}/end`);
    world.ticks(7 * 20);
    // Game 3 was the last: the next is the first.
    expect(chosen(world)).toBe(1);
    expect(gameChosen(world, games[0] as string)).toBe(1);
  }, 120_000);
});
