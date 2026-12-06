/**
 * B889: **Watch a round** in Try it plays a whole Duels match (`RoundPlayer`'s match mode, as
 * B885's `playDuelMatch` plays it), and the main lobby's visit (`MainLobbyRun`) played headless on
 * the real lowered files of a mod of three games, each of the four ways of choosing.
 */
import type { Element, Project } from '@msm/core';
import type { Target } from '@msm/plugin-api';
import { LocalWorldSource } from '@msm/sim';
import { builtInTargets } from '@msm/targets';
import { beforeAll, describe, expect, it } from 'vitest';
import {
  cornerFor,
  focusOf,
  RoundPlayer,
  roundFactsOf,
} from '../../../src/renderer/src/gamehub/rounds';
import { DUELS_ROUND } from '../../../src/renderer/src/gamehub/rounds/duels';
import { MAIN_LOBBY_PLAYERS } from '../../../src/renderer/src/gamehub/rounds/main-lobby';
import {
  isLobbyPlay,
  playLobbyOf,
} from '../../../src/renderer/src/studios/games/main-lobby/lobby-play';
import { gamesProjectOf } from '../../../src/renderer/src/tryit/grounds';
import { toSimFiles } from '../../../src/renderer/src/tryit/session-source';
import { loweredProject, starterProject } from '../studios/games/sky-rounds';
import { elementsOfProject, modOf } from './add-game-support';

const target = builtInTargets[0]?.target as unknown as Target;

describe('Watch a round plays a whole Duels match (B885, B889)', () => {
  it('plays round after round until the match has a winner', () => {
    const project = starterProject('duels', target);
    const lowered = loweredProject(project, target);
    const facts = roundFactsOf(project.namespaces[0]?.elements ?? []);
    if (facts === undefined) throw new Error('no game');
    const source = new LocalWorldSource({
      files: toSimFiles(lowered.files),
      target: target as never,
      seed: 7,
      logLimit: 100_000,
      games: gamesProjectOf(project),
    });
    source.functions.state.corner = cornerFor(focusOf(DUELS_ROUND, facts));
    source.tick();
    const player = new RoundPlayer(source, DUELS_ROUND, facts, undefined, { match: true });
    player.begin();
    for (let i = 0; i < 20 * 600 && !player.done; i += 1) {
      source.tick();
      player.afterTick();
    }
    expect(player.done).toBe(true);
    expect(player.matchRound).toBe(3);
    expect(player.result().lines.some((line) => / won the match of .+!$/.test(line))).toBe(true);
  }, 60_000);

  it('plays one round without the match mode', () => {
    const project = starterProject('duels', target);
    const lowered = loweredProject(project, target);
    const facts = roundFactsOf(project.namespaces[0]?.elements ?? []);
    if (facts === undefined) throw new Error('no game');
    const source = new LocalWorldSource({
      files: toSimFiles(lowered.files),
      target: target as never,
      seed: 7,
      logLimit: 100_000,
      games: gamesProjectOf(project),
    });
    source.functions.state.corner = cornerFor(focusOf(DUELS_ROUND, facts));
    source.tick();
    const player = new RoundPlayer(source, DUELS_ROUND, facts);
    player.begin();
    for (let i = 0; i < 20 * 600 && !player.done; i += 1) {
      source.tick();
      player.afterTick();
    }
    expect(player.matchRound).toBe(1);
  }, 60_000);
});

describe('the main lobby’s visit, headless', () => {
  let THREE: Project;
  let lobby: Element;
  beforeAll(async () => {
    THREE = await modOf(['spleef', 'tnt-run', 'lifesteal'], target);
    lobby = elementsOfProject(THREE).find((one) => one.kind === 'msm:main_lobby') as Element;
  }, 60_000);

  const withWay = (way: string): { project: Project; lobby: Element } => {
    const changed = { ...lobby, data: { ...(lobby.data as object), choose: way } } as Element;
    return {
      lobby: changed,
      project: {
        ...THREE,
        namespaces: THREE.namespaces.map((one) => ({
          ...one,
          elements: one.elements.map((each) => (each.id === lobby.id ? changed : each)),
        })),
      },
    };
  };

  for (const [way, pick, chosen] of [
    ['walk', 2, 2],
    ['menu', 1, 1],
    ['vote', 2, 2],
    ['in_order', 2, 1],
  ] as const) {
    it(`${way}: the game is chosen, its round played and everyone is back`, async () => {
      const visit = await playLobbyOf({ ...withWay(way), target, pick });
      if (!isLobbyPlay(visit)) throw new Error(visit.message);
      expect(visit.chosen).toBe(chosen);
      expect(visit.back).toBe(true);
      expect(visit.frames.map((one) => one.phase)).toEqual(
        expect.arrayContaining(['arrived', 'choosing', 'chosen', 'playing', 'played', 'back']),
      );
      const last = visit.frames.at(-1);
      expect(last?.players.map((one) => one.name)).toEqual([...MAIN_LOBBY_PLAYERS]);
      expect(visit.lines, visit.lines.join('\n')).toContain('Back in Main lobby.');
      expect(visit.round?.frames.length).toBeGreaterThan(0);
    }, 30_000);
  }

  it('Lifesteal starts its next round at once, so the players are kept, until it sends them back', async () => {
    const kept = await playLobbyOf({ ...withWay('menu'), target, pick: 3 });
    if (!isLobbyPlay(kept)) throw new Error(kept.message);
    expect(kept.chosen).toBe(3);
    expect(kept.back).toBe(false);
    expect(kept.frames.at(-1)?.phase).toBe('played');
    // With its round followed by the lobby, the main lobby has everyone back.
    const { project, lobby: changed } = withWay('menu');
    const lifesteal = elementsOfProject(project).find((one) => one.id === 'demo:lifesteal');
    if (lifesteal === undefined) throw new Error('no Lifesteal');
    const data = lifesteal.data as { round: Record<string, unknown> };
    const sent: Element = {
      ...lifesteal,
      data: { ...data, round: { ...data.round, after: 'lobby' } } as never,
    };
    const back = await playLobbyOf({
      project: {
        ...project,
        namespaces: project.namespaces.map((one) => ({
          ...one,
          elements: one.elements.map((each) => (each.id === sent.id ? sent : each)),
        })),
      },
      lobby: changed,
      target,
      pick: 3,
    });
    if (!isLobbyPlay(back)) throw new Error(back.message);
    expect(back.back).toBe(true);
  }, 30_000);

  it('says when there are too few games or no spawn', async () => {
    const one = {
      ...lobby,
      data: {
        ...(lobby.data as { games: unknown[] }),
        games: (lobby.data as { games: unknown[] }).games.slice(0, 1),
      },
    } as Element;
    const visit = await playLobbyOf({ project: THREE, lobby: one, target });
    expect(isLobbyPlay(visit)).toBe(false);
  });
});
