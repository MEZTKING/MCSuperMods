/**
 * Batch 1 follow-up (B747): a game's `floor` names only its `area`; the floor's expander copies the
 * area's corners onto the game's copy that is lowered, so the game writes `floor/rebuild`. The
 * export's checks read the expanded game too (`withExpandedRuleBooks`), so the data pack exports
 * with no "Unknown function id .../floor/rebuild" and nothing else above info.
 */
import { createMemoryFileSystem, type Json, type Problem } from '@msm/core';
import { unzipSync } from 'fflate';
import { beforeAll, describe, expect, it } from 'vitest';
import type { McfunctionChecker } from '../src/renderer/src/session/mcfunction-problems';
import { dataRegistryIds, withExpandedRuleBooks } from '../src/renderer/src/session/schema-context';
import { newSession, nodeMcfunctionChecker } from './session-fixture';

let checker: McfunctionChecker;

beforeAll(async () => {
  checker = await nodeMcfunctionChecker();
});

const REBUILD = 'demo:msm_games/game/spleef/floor/rebuild';

const aboveInfo = (problems: readonly Problem[]) =>
  problems
    .filter((problem) => problem.severity !== 'info')
    .map((problem) => `${problem.file ?? problem.elementId}: ${problem.code} ${problem.message}`);

/** A Spleef game whose floor names only its area, and the area. */
async function floorSession() {
  const fs = createMemoryFileSystem();
  const { session, calls } = newSession(fs, {}, { mcfunction: checker, validationDelay: 0 });
  await session.newProject();
  session.addElement({
    id: 'demo:snow_floor',
    kind: 'msm:area',
    data: {
      dimension: 'minecraft:overworld',
      from: [0, 64, 0],
      name: 'Snow floor',
      to: [15, 64, 15],
    },
  });
  const game: Json = {
    mechanics: [
      {
        area: 'demo:snow_floor',
        block: 'minecraft:snow_block',
        drops: false,
        tool: 'minecraft:diamond_shovel',
        type: 'floor',
      },
      { action: 'out', below_y: 60, type: 'fall_out' },
    ],
    name: 'Spleef',
    players: { max: 8, min: 2 },
    round: {
      after: 'stay',
      countdown: 0,
      kind: 'rounds',
      start: 'command',
      win: [{ by: 'players', type: 'last_standing' }],
    },
    type: 'spleef',
  };
  session.addElement({ id: 'demo:spleef', kind: 'msm:game', data: game });
  await session.flushValidation();
  return { session, calls };
}

describe('ProjectSession: a floor with only an area (B747, batch 1 follow-up)', () => {
  it('knows the rebuild function from the expanded game, not the saved one', async () => {
    const { session } = await floorSession();
    const project = session.snapshot.project;
    if (project === null) throw new Error('no project');
    expect(dataRegistryIds(project).function ?? []).not.toContain(REBUILD);
    const expanded = {
      ...project,
      namespaces: project.namespaces.map((ns) => ({
        ...ns,
        elements: ns.elements.map((element) => {
          if (element.kind !== 'msm:game') return element;
          const data = element.data as { mechanics: Record<string, Json>[] };
          return {
            ...element,
            data: {
              ...data,
              mechanics: data.mechanics.map((one) =>
                one.type === 'floor' ? { ...one, from: [0, 64, 0], to: [15, 64, 15] } : one,
              ),
            } as Json,
          };
        }),
      })),
    };
    const known = withExpandedRuleBooks(project, expanded);
    expect(known).not.toBe(project);
    expect(dataRegistryIds(known).function).toContain(REBUILD);
    // Only rule books and games are swapped: the area stays the project's own.
    const area = (one: typeof project) =>
      one.namespaces.flatMap((ns) => ns.elements).find((element) => element.kind === 'msm:area');
    expect(area(known)).toBe(area(project));
  });

  it('exports the data pack with no problem above info, the floor rebuilt', async () => {
    const { session, calls } = await floorSession();
    const result = await session.exportPack('data', 'zip');
    expect(aboveInfo(result.problems)).toEqual([]);
    expect(result.problems.map((problem) => problem.message).join('\n')).not.toMatch(
      /Unknown function id/,
    );
    expect(result.ok).toBe(true);
    const saved = calls.saved.at(-1);
    if (saved === undefined) throw new Error('nothing saved');
    const entries = unzipSync(saved.data);
    const rebuild = entries['data/demo/function/msm_games/game/spleef/floor/rebuild.mcfunction'];
    expect(rebuild).toBeDefined();
    expect(new TextDecoder().decode(rebuild)).toContain(
      'fill 0 64 0 15 64 15 minecraft:snow_block',
    );
  }, 120_000);
});
