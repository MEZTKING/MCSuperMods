/**
 * B890: Prison plays in Try it. `gamesProjectOf` gives each mine its area's corners, as the
 * plugin's project expander and the Studio's `round-play.ts` do, and adds the mines' ore
 * templates as the lowering writes them, so **Watch a round** (`play-request.ts`) reads the mines
 * from the project as it is saved (no corners typed) and the mines fill up in the test area.
 */
import type { Element, Json } from '@msm/core';
import { LocalWorldSource } from '@msm/sim';
import { builtInTargets } from '@msm/targets';
import { describe, expect, it } from 'vitest';
import {
  minesOf,
  playRoundHeadless,
  roundFactsOf,
  roundScriptFor,
} from '../../../src/renderer/src/gamehub/rounds';
import { gamesProjectOf } from '../../../src/renderer/src/tryit/grounds';
import { toSimFiles } from '../../../src/renderer/src/tryit/session-source';
import { loweredProject, starterProject } from '../studios/games/run-rounds';

const mineCorners = (elements: readonly { kind: string; data: Json }[]) =>
  elements
    .filter((one) => one.kind === 'msm:game')
    .flatMap((one) => ((one.data as { mechanics?: Json[] }).mechanics ?? []) as Json[])
    .flatMap((mechanic) => {
      const mines = (mechanic as { type?: string; mines?: Json[] }).mines;
      return (mechanic as { type?: string }).type === 'mines' && Array.isArray(mines) ? mines : [];
    })
    .map((mine) => (mine as { from?: Json; to?: Json }).from !== undefined);

describe.each(builtInTargets.map((one) => [one.target.id, one.target] as const))(
  'Prison in Try it on %s',
  (_id, target) => {
    it('gives the mines their corners and templates, and the round plays to the last rank', () => {
      const project = starterProject('prison', target);
      const saved = (project.namespaces[0]?.elements ?? []) as Element[];
      // The starter's mines name their areas and have no corners of their own.
      expect(mineCorners(saved).length).toBeGreaterThan(0);
      expect(mineCorners(saved).every((has) => !has)).toBe(true);

      const games = gamesProjectOf(project);
      expect(mineCorners(games.elements).every((has) => has)).toBe(true);
      const facts = roundFactsOf(games.elements);
      if (facts === undefined) throw new Error('no game');
      expect(minesOf(facts).length).toBe(mineCorners(saved).length);
      const ores = [...games.templates.keys()].filter((id) => id.includes('/mines/'));
      expect(ores.length).toBeGreaterThan(0);
      // The saved project is not changed.
      expect(mineCorners(saved).every((has) => !has)).toBe(true);

      const script = roundScriptFor(facts.type);
      if (script === undefined) throw new Error('no round');
      const source = new LocalWorldSource({
        files: toSimFiles(loweredProject(project, target).files),
        target: target as never,
        seed: 7,
        logLimit: 100_000,
        games,
      });
      const run = playRoundHeadless(source, script, facts, { maxTicks: 20 * 120 });
      expect(run.lines, run.lines.join('\n')).toContain('Alex is now Free.');
      expect(run.lines).toContain('Mine A has filled up again.');
    });
  },
);
