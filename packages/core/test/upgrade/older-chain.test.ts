/**
 * The chain both ways with an older target (ADR 0158 A6, B1381): a stand-in older target `mc-o`
 * (`support: 'older'`) that `mc-a` follows. A hop up from it runs its `migrateTo` before the
 * newer end's `migrateFrom`; a hop down to it runs its `migrateFrom` unless the move reverses a
 * saved move up; a change set kept as vendored data is loaded before the chain runs. No real
 * version is named.
 */
import type {
  Json,
  MigrationReport,
  Project,
  Target,
  TargetChangeSet,
  TargetChangeSetFile,
} from '@msm/plugin-api';
import { describe, expect, it } from 'vitest';
import {
  applyMigration,
  findElement,
  invert,
  loadChainChanges,
  migrationChain,
  moveDirection,
  runChain,
} from '../../src/index';
import { changeSetB, fixtureProject, targetA, targetB, targetC } from './stand-ins';

type JsonObject = { [key: string]: Json };
const isObject = (value: Json | undefined): value is JsonObject =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

const OLD_FIELD = 'older_amount';
const NEW_FIELD = 'amount';

/** `mc-o` writes a recipe's count as `older_amount`; the newer formats call it `amount`. */
function migrateToNewer(_next: Target, project: Project): MigrationReport {
  const changes: MigrationReport['changes'] = [];
  for (const element of project.namespaces.flatMap((namespace) => namespace.elements)) {
    const data = element.data;
    if (!isObject(data) || !(OLD_FIELD in data)) continue;
    const { [OLD_FIELD]: value, ...rest } = data;
    const next = { ...rest, [NEW_FIELD]: value as Json };
    changes.push({
      elementId: element.id,
      kind: 'update',
      description: 'Wrote this in the newer format.',
      data: next,
      details: [
        { op: 'set', path: `/${NEW_FIELD}`, after: value as Json, changeId: 'older:amount' },
        { op: 'drop', path: `/${OLD_FIELD}`, before: value as Json, changeId: 'older:amount' },
      ],
    });
  }
  return { changes, problems: [] };
}

/** A move down to `mc-o`: nothing changes; a thing it lacks cannot come. */
function migrateDown(_newer: Target, project: Project): MigrationReport {
  const problems: MigrationReport['problems'] = [];
  for (const element of project.namespaces.flatMap((namespace) => namespace.elements)) {
    if (element.kind === 'minecraft:villager_trade') {
      problems.push({
        severity: 'error',
        code: 'older-target.refused',
        message: 'A villager trade cannot come.',
        elementId: element.id,
      });
    }
  }
  return { changes: [], problems };
}

const targetOlder: Target = {
  ...targetA,
  id: 'mc-o',
  mcVersion: 'o',
  support: 'older',
  migrateFrom: migrateDown,
  migrateTo: migrateToNewer,
};

/** `mc-a` as it follows the older target, with its change set kept as vendored data. */
const changeSetFromOlder: TargetChangeSet = {
  ...changeSetB,
  from: 'mc-o',
  to: 'mc-a',
  changes: [],
};
let loadedA: TargetChangeSet | undefined;
const targetAAfterOlder: Target = {
  ...targetA,
  previous: 'mc-o',
  loadChanges: async (read) => {
    loadedA = (await read('generated')) as TargetChangeSet;
    return loadedA;
  },
  migrateFrom: (previous, project) => {
    if (loadedA === undefined) {
      return {
        changes: [],
        problems: [{ severity: 'error', code: 'target.changes-not-loaded', message: 'Not read.' }],
      };
    }
    void previous;
    void project;
    return { changes: [], problems: [] };
  },
};

const targets: readonly Target[] = [targetC, targetB, targetAAfterOlder, targetOlder];

function steps(from: string, to: string) {
  const chain = migrationChain(targets, from, to);
  if (!chain.ok) throw new Error(`no chain: ${chain.reason}`);
  return chain.steps;
}

function olderProject(): Project {
  const project = fixtureProject();
  project.targets = ['mc-o'];
  const namespace = project.namespaces[0];
  if (namespace === undefined) throw new Error('no namespace');
  namespace.elements.push({
    id: 'fx:cake' as never,
    kind: 'minecraft:recipe',
    data: { result: 'minecraft:cake', [OLD_FIELD]: 2 },
    formatVersion: 1,
    meta: { createdAt: '2026-12-16T00:00:00.000Z' },
  });
  return project;
}

describe('moveDirection', () => {
  it('names a move to an older target a move down, and back up a move up', () => {
    expect(moveDirection(targets, 'mc-c', 'mc-o')).toBe('down');
    expect(moveDirection(targets, 'mc-o', 'mc-c')).toBe('up');
    expect(moveDirection(targets, 'mc-a', 'mc-a')).toBe('same');
    expect(moveDirection(targets, 'mc-a', 'mc-none')).toBeUndefined();
  });
});

describe('loadChainChanges', () => {
  it("loads each vendored set through the host's reader, and gives the others as they are", async () => {
    const asked: [string, TargetChangeSetFile][] = [];
    const sets = await loadChainChanges(steps('mc-o', 'mc-c'), async (targetId, file) => {
      asked.push([targetId, file]);
      return changeSetFromOlder;
    });
    expect(asked).toEqual([['mc-a', 'generated']]);
    expect(sets.get('mc-a')).toEqual(changeSetFromOlder);
    expect(sets.get('mc-b')).toBe(targetB.changes);
    expect(sets.get('mc-o')).toBeUndefined();
  });

  it('rejects when a file cannot be read', async () => {
    await expect(
      loadChainChanges(steps('mc-o', 'mc-a'), async () => {
        throw new Error('gone');
      }),
    ).rejects.toThrow('gone');
  });
});

describe('runChain with an older target', () => {
  it("runs the older target's migrateTo before the newer target's migrateFrom on a move up", async () => {
    await loadChainChanges(steps('mc-o', 'mc-c'), async () => changeSetFromOlder);
    const run = runChain(olderProject(), steps('mc-o', 'mc-c'));
    expect(run.project.targets).toEqual(['mc-c']);
    expect(findElement(run.project, 'fx:cake' as never)?.data).toEqual({
      result: 'minecraft:cake',
      amount: 2,
    });
    const first = run.hops[0];
    expect(first?.from).toBe('mc-o');
    expect(first?.report.changes.map((change) => change.elementId)).toEqual(['fx:cake']);
    expect(first?.report.problems).toEqual([]);
    // The dropped field is kept so a move back can put it again.
    expect(run.report.reverses?.some((reverse) => reverse.path === `/${OLD_FIELD}`)).toBe(true);
  });

  it("runs the older target's migrateFrom on a move down, listing what cannot come", () => {
    const project = fixtureProject();
    project.targets = ['mc-c'];
    project.namespaces[0]?.elements.push({
      id: 'fx:trade' as never,
      kind: 'minecraft:villager_trade',
      data: {},
      formatVersion: 1,
      meta: { createdAt: '2026-12-16T00:00:00.000Z' },
    });
    const run = runChain(project, steps('mc-c', 'mc-o'));
    expect(run.project.targets).toEqual(['mc-o']);
    expect(run.report.changes).toEqual([]);
    expect(run.report.problems.map((problem) => problem.elementId)).toEqual(['fx:trade']);
    // Only the last hop, down to the older target, runs anything.
    expect(run.hops.map((hop) => hop.report.problems.length)).toEqual([0, 0, 1]);
  });

  it('runs nothing down when the move reverses a saved move up', () => {
    const run = runChain(fixtureProject(), steps('mc-c', 'mc-o'), { reversing: true });
    expect(run.report).toEqual({ changes: [], problems: [] });
  });

  it('moves back down to the older formats from the saved report of the move up', async () => {
    await loadChainChanges(steps('mc-o', 'mc-a'), async () => changeSetFromOlder);
    const before = olderProject();
    const up = runChain(before, steps('mc-o', 'mc-a'));
    const down = runChain(up.project, steps('mc-a', 'mc-o'), { reversing: true });
    const back = invert(down.report, up.report, up.project);
    expect(back.notRestored).toEqual([]);
    const restored = applyMigration(up.project, back.report, 'mc-o');
    expect(findElement(restored, 'fx:cake' as never)?.data).toEqual({
      result: 'minecraft:cake',
      [OLD_FIELD]: 2,
    });
  });
});
