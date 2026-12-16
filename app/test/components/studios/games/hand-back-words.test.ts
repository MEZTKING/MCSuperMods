/**
 * What a round puts back, in plain words (B883): read from the built games' lowered `hand_back`
 * functions (`fixtures/sample-community-games`), the line **What it is made of** shows.
 */
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import type { Element, ElementKind } from '@msm/plugin-api';
import gamesPlugin from '@msm/plugin-games';
import { builtInTargets } from '@msm/targets';
import { describe, expect, it } from 'vitest';
import {
  handBackParts,
  handBackWords,
} from '../../../../src/renderer/src/studios/games/game-sections/hand-back-words';
import {
  changedSince,
  isRoundPlay,
  lowerRoundFiles,
  playRound,
  roundElements,
} from '../../../../src/renderer/src/studios/games/game-sections/round-play';
import { targetsWith } from '../../../helpers/target-with';
import { gameOf, SKY_STARTERS, starterProject } from './sky-rounds';

const REPO_ROOT = fileURLToPath(new URL('../../../../../', import.meta.url));
const FIXTURES = join(REPO_ROOT, 'fixtures', 'sample-community-games');
const KINDS: ElementKind[] = [...(gamesPlugin.contributes.elementKinds ?? [])];
const decoder = new TextDecoder();

function jsonFiles(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) return jsonFiles(path);
    return name.endsWith('.json') ? [path] : [];
  });
}

/** The lowered functions of a built game's `msm:game`, as **What it is made of** reads them. */
async function functionsOf(folder: string): Promise<{ path: string; text?: string }[]> {
  const game = jsonFiles(join(FIXTURES, folder, 'content'))
    .map((path) => JSON.parse(readFileSync(path, 'utf8')) as Element)
    .find((one) => one.kind === 'msm:game');
  const kind = KINDS.find((one) => one.id === 'msm:game');
  const target = builtInTargets[0]?.target;
  if (game === undefined || kind === undefined || target === undefined) throw new Error('setup');
  const files = await kind.lower(game, target);
  return files.map((file) => ({
    path: file.path,
    ...(file.contents instanceof Uint8Array ? { text: decoder.decode(file.contents) } : {}),
  }));
}

describe('what a round puts back (B883)', () => {
  it('UHC puts back the border, its game rules and health under names', async () => {
    const words = handBackWords(await functionsOf('uhc'), false);
    expect(words).toMatch(/^When a round ends it puts back: the border, \d game rules?, /);
    expect(words).toContain('health under names');
    expect(words).toMatch(/\.$/);
  });

  it('Bed wars puts back spawn points and the things it made', async () => {
    const parts = handBackParts(await functionsOf('bed-wars'));
    expect(parts).toContain('spawn points');
    expect(parts).toContain('the things it made');
  });

  it('an endless game says it puts back when stopped; nothing to put back says nothing', () => {
    const files = [
      {
        path: 'data/demo/function/msm_games/game/a/hand_back.mcfunction',
        text: 'gamerule pvp true\n',
      },
    ];
    expect(handBackWords(files, true)).toBe('When it is stopped it puts back: 1 game rule.');
    expect(
      handBackWords([{ path: 'data/demo/function/a/tick.mcfunction', text: 'kill @e' }], false),
    ).toBeNull();
  });

  it('the round view’s last picture: the sky starters hand the world back as it was', async () => {
    const target = builtInTargets[0]?.target;
    if (target === undefined) throw new Error('no target');
    for (const id of SKY_STARTERS) {
      const project = starterProject(id, target);
      const game = gameOf(project);
      const elements = roundElements(project, game);
      const play = playRound({
        files: await lowerRoundFiles(elements, target),
        elements,
        gameId: game.id,
        target,
      });
      if (!isRoundPlay(play)) throw new Error(JSON.stringify(play));
      expect(play.won, id).toBe(true);
      expect(play.leftChanged, id).toEqual([]);
    }
  }, 60_000);

  it('B890: the floor’s and the checkpoints’ rules go back as found, with no rule set first', async () => {
    const target = builtInTargets[0]?.target;
    if (target === undefined) throw new Error('no target');
    for (const id of ['spleef', 'tnt-run', 'parkour']) {
      const project = starterProject(id, target);
      const game = gameOf(project);
      const elements = roundElements(project, game);
      const files = await lowerRoundFiles(elements, target);
      const play = playRound({ files, elements, gameId: game.id, target });
      if (!isRoundPlay(play)) throw new Error(JSON.stringify(play));
      expect(play.won, id).toBe(true);
      expect(play.leftChanged, id).toEqual([]);
    }
  }, 60_000);

  it("B903: a rule never set counts at the target's value on a new world (GameRuleFacts.defaults)", () => {
    // Each game rule's value on a new world is a fact of the target (`gameRules.defaults`; none on
    // an older target, ADR 0158 D9).
    for (const bundle of targetsWith((target) => target.gameRules?.defaults)) {
      const defaults = bundle.target.gameRules?.defaults;
      if (defaults === undefined) throw new Error(`${bundle.target.id}: no game rule defaults`);
      const world = (rules: [string, boolean | number][]) => ({
        border: 'world',
        rules: new Map(rules),
      });
      // Set by the round to the value a new world has: unchanged.
      expect(changedSince(world([]), world([['random_tick_speed', 3]]), defaults)).toEqual([]);
      expect(changedSince(world([]), world([['pvp', true]]), defaults)).toEqual([]);
      // Left turned: changed.
      expect(changedSince(world([]), world([['pvp', false]]), defaults)).toEqual(['game rules']);
      // Without the defaults, a rule set only after counts as changed.
      expect(changedSince(world([]), world([['pvp', true]]), {})).toEqual(['game rules']);
    }
  });
});
