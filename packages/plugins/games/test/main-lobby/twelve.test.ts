/**
 * Twelve games behind one main lobby (B886): the twelve built games of batches 1 and 2 in one
 * namespace lower and load in Try it's function engine, every game stays held while four players
 * wait in the main lobby (the commands a tick reported: each held game's `tick` runs its guard and
 * returns), and a game is still chosen by walking onto its pad.
 */
import type { Element, Problem, ValidationInput } from '@msm/plugin-api';
import { builtInTargets } from '@msm/targets';
import { beforeAll, describe, expect, it } from 'vitest';
import { mainLobbyValidator } from '../../src/index';
import { GAME_STATES } from '../../src/lowering/game/names';
import { lowered, warmUp } from '../game/mechanics/sim-support';
import {
  gameHolder,
  gameIds,
  LOBBY_OBJECTIVE,
  lobbyHolder,
  nightOf,
  PLAYERS,
  padMiddle,
  playNight,
  TWELVE,
} from './support';

beforeAll(async () => {
  await warmUp();
}, 120_000);

const [bundle] = builtInTargets;
const input = (elements: readonly Element[]): ValidationInput =>
  ({ elements, target: bundle?.target, registry: {} }) as unknown as ValidationInput;

describe('twelve games behind one main lobby (B886)', () => {
  it('lower, load and stay held; a pad still chooses', async () => {
    const { elements } = nightOf(TWELVE);
    const games = gameIds(elements);
    expect(games).toHaveLength(12);
    expect(
      (mainLobbyValidator.validate(input(elements)) as Problem[]).filter(
        (one) => one.severity === 'error',
      ),
    ).toEqual([]);
    const files = await lowered(elements);
    for (let n = 1; n <= 12; n += 1) {
      expect(
        files.has(`data/night/function/msm_games/main_lobby/lobby/game/${n}/choose.mcfunction`),
      ).toBe(true);
    }
    const world = await playNight(elements);
    // Nothing chosen yet (the pads are empty): every game held, waiting.
    const counts: number[] = [];
    for (let t = 0; t < 100; t += 1) {
      world.ticks(1);
      counts.push(world.source.functions.commandsThisTick);
    }
    for (const id of games) {
      expect(world.score(gameHolder(id, 'chosen'), LOBBY_OBJECTIVE), id).toBe(0);
      expect(world.score(gameHolder(id, 'state'), LOBBY_OBJECTIVE) ?? 0, id).toBe(
        GAME_STATES.waiting,
      );
    }
    const mean = counts.reduce((sum, one) => sum + one, 0) / counts.length;
    const most = Math.max(...counts);
    process.stderr.write(
      `B886 twelve games held, four players in the main lobby: ${mean.toFixed(1)} commands a tick on average, ${most} at most (${files.size} files)\n`,
    );
    expect(most).toBeLessThan(2_000);
    for (const who of PLAYERS) world.act({ do: 'walk', who, to: { pos: padMiddle(3) } });
    for (
      let t = 0;
      t < 15 * 20 && (world.score(lobbyHolder('chosen'), LOBBY_OBJECTIVE) ?? 0) === 0;
      t += 1
    ) {
      world.ticks(1);
    }
    expect(world.score(lobbyHolder('chosen'), LOBBY_OBJECTIVE)).toBe(3);
    expect(world.score(gameHolder(games[2] as string, 'chosen'), LOBBY_OBJECTIVE)).toBe(1);
    for (const id of games.filter((_one, i) => i !== 2)) {
      expect(world.score(gameHolder(id, 'chosen'), LOBBY_OBJECTIVE), id).toBe(0);
    }
  }, 300_000);
});
