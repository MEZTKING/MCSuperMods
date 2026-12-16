/**
 * Moving a mod between the older version and the current ones in the session (ADR 0158 D7, A6;
 * B1396), on the built-in targets: the older target is loaded before its dry run when it was not
 * yet, the move down lists what cannot come with no warning about a missing record, the move up
 * reads the change set kept as vendored data before the chain runs, the round trip gives the mod
 * back as it was, a starter made on the older target is made as on the default and moved down,
 * and a change set that cannot be read is said in words.
 */

import { readdir, readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createMemoryFileSystem } from '@msm/core';
import type { Json, Project } from '@msm/plugin-api';
import { libraryStarters } from '@msm/plugin-library';
import { builtInTargets, defaultTargetId, targetById } from '@msm/targets';
import { describe, expect, it } from 'vitest';
import { madeDown } from '../src/renderer/src/session/upgrade/dry-run';
import { onTarget } from './helpers/upgrade-pair';
import { newSession } from './session-fixture';

const repoRoot = fileURLToPath(new URL('../../', import.meta.url));
const OLDER = builtInTargets.find((bundle) => bundle.target.support === 'older')?.target;
if (OLDER === undefined) throw new Error('An older built-in target is needed.');
const NEWEST = defaultTargetId;
const CAT = 'msm_sample_data:striped';

async function readFolder(folder: string, prefix = ''): Promise<Record<string, Uint8Array>> {
  const out: Record<string, Uint8Array> = {};
  for (const entry of await readdir(join(folder, prefix), { withFileTypes: true })) {
    const path = prefix === '' ? entry.name : `${prefix}/${entry.name}`;
    if (entry.isDirectory()) Object.assign(out, await readFolder(folder, path));
    else out[path] = new Uint8Array(await readFile(join(folder, path)));
  }
  return out;
}

/** A session that knows the older target only by its identity, as the window does at start. */
async function openOnNewest(readFails = false) {
  const files = onTarget(await readFolder(join(repoRoot, 'fixtures', 'sample-datapack')), NEWEST);
  const loads: string[] = [];
  const opened = newSession(
    createMemoryFileSystem(files),
    {},
    {
      validationDelay: 0,
      targets: builtInTargets.filter((bundle) => bundle.target.support !== 'older'),
      targetChoices: builtInTargets.map(({ target }) => ({
        id: target.id,
        mcVersion: target.mcVersion,
        channel: target.channel,
        ...(target.support === undefined ? {} : { support: target.support }),
      })),
      loadTarget: async (id) => {
        loads.push(id);
        return targetById(id);
      },
    },
  );
  if (readFails) {
    const read = opened.platform.targets.readVendored;
    opened.platform.targets.readVendored = (targetId, key) =>
      key.startsWith('changes') ? Promise.reject(new Error('gone')) : read(targetId, key);
  }
  expect(await opened.session.loadSnapshot('/fixtures/sample-datapack')).toEqual({ ok: true });
  // A cat look with a baby look, which the older version has not got.
  opened.session.addElement({ id: CAT, kind: 'minecraft:cat_variant' });
  await opened.session.flushValidation();
  return { ...opened, loads };
}

describe('moving to and from the older version in the session', () => {
  it('loads the older version, moves down listing what cannot come, and back up as it was', async () => {
    const { session, loads, calls } = await openOnNewest();
    const original = structuredClone(session.snapshot.project) as Project;
    expect(session.availableTargets.map((target) => target.id)).not.toContain(OLDER.id);

    const down = await session.upgradeReport(OLDER.id);
    // Loaded for the session, and for the scratch session that checks the moved copy.
    expect([...new Set(loads)]).toEqual([OLDER.id]);
    expect(down.direction).toBe('down');
    expect(down.migration.changes).toEqual([]);
    const codes = down.migration.problems.map((problem) => problem.code);
    expect(codes).not.toContain('upgrade.no-saved-report');
    expect(down.migration.problems).toContainEqual(
      expect.objectContaining({
        code: 'older-target.dropped',
        elementId: CAT,
        message: expect.stringContaining('not on this older version of Minecraft'),
      }),
    );
    expect(down.inverted?.segments.every((segment) => !segment.noRecord)).toBe(true);
    expect(down.inverted?.segments.at(-1)?.to).toBe(OLDER.id);
    expect(down.inverted?.unrecorded).toEqual([]);
    // The moved copy is checked on the older version itself, loaded in the scratch session too.
    expect(down.problemsAfter.map((problem) => problem.code)).not.toContain(
      'project.unknown-target',
    );
    await session.upgradeTarget(OLDER.id, down.migration);
    expect(session.snapshot.project?.targets).toEqual([OLDER.id]);

    const up = await session.upgradeReport(NEWEST);
    expect(up.direction).toBe('up');
    expect(calls.vendoredReads).toEqual(
      expect.arrayContaining(['mc-26.3:changesGenerated', 'mc-26.3:changesVanillaFiles']),
    );
    expect(up.migration.problems.map((problem) => problem.code)).not.toContain(
      'target.changes-not-loaded',
    );
    await session.upgradeTarget(NEWEST, up.migration);
    expect(session.snapshot.project?.targets).toEqual([NEWEST]);
    expect(session.snapshot.project?.namespaces).toEqual(original.namespaces);
    session.dispose();
  }, 120_000);

  it("checks the moved copy's elements with the version they are converted from (B1377c)", async () => {
    const { session } = await openOnNewest();
    // A cat look with its baby look, as the Snow coat example writes it.
    const element = session.snapshot.project?.namespaces
      .flatMap((namespace) => namespace.elements)
      .find((one) => one.id === CAT);
    session.setElementData(CAT, {
      ...(element?.data as Record<string, Json>),
      asset_id: 'msm_sample_data:entity/cat/striped',
      baby_asset_id: 'msm_sample_data:entity/cat/striped_baby',
    });
    await session.flushValidation();
    const down = await session.upgradeReport(OLDER.id);
    // The cat look keeps its baby look in the element (the current formats, ADR 0158 A5); the
    // older version leaves it out of the lowered file in words, never as an unknown setting.
    const schemaOf = (problems: readonly { elementId?: string; code: string; message: string }[]) =>
      problems
        .filter((problem) => problem.elementId === CAT && problem.code.startsWith('schema.'))
        .map((problem) => `${problem.code} ${problem.message}`);
    // The same schema problems as on the version it comes from (its pictures are not drawn).
    expect(schemaOf(down.problemsAfter)).toEqual(schemaOf(down.problemsBefore));
    session.dispose();
  }, 120_000);

  it('says in words when what changed between the versions cannot be read', async () => {
    const { session } = await openOnNewest(true);
    await expect(session.upgradeReport(OLDER.id)).rejects.toThrow(
      `MCSuperMods could not read what changed between Minecraft ${targetById(NEWEST)?.target.mcVersion} and ${OLDER.mcVersion}: gone`,
    );
    session.dispose();
  }, 120_000);
});

describe('a starter made on the older version', () => {
  it('is made as on the default version and moved down, the move listing what cannot come', () => {
    const project: Project = {
      formatVersion: 1,
      name: 'Made',
      namespaces: [
        {
          name: 'demo',
          assets: [],
          elements: [
            {
              id: 'demo:striped',
              kind: 'minecraft:cat_variant',
              formatVersion: 1,
              data: {
                asset_id: 'minecraft:entity/cat/cat_tabby',
                baby_asset_id: 'minecraft:entity/cat/cat_tabby_baby',
                spawn_conditions: [],
              },
              meta: { createdAt: '2026-12-16T00:00:00.000Z' },
            },
          ],
        },
      ],
      targets: [OLDER.id],
      plugins: [],
      settings: {},
    };
    const targets = builtInTargets.map((bundle) => bundle.target);
    const made = madeDown(project, targets, NEWEST, OLDER.id);
    expect(made.project).toEqual(project);
    expect(made.problems.map((problem) => [problem.code, problem.elementId])).toEqual([
      ['older-target.dropped', 'demo:striped'],
    ]);
    // A project on a current target is left as it is.
    expect(madeDown({ ...project, targets: [NEWEST] }, targets, NEWEST, NEWEST).problems).toEqual(
      [],
    );
  });

  it('opens on the older version through New project with a starter', async () => {
    const starter = libraryStarters.find((entry) => entry.id === 'blank') ?? libraryStarters[0];
    const { session } = newSession(createMemoryFileSystem(), { directory: '/projects/old' });
    expect(
      await session.newProject({ starterId: starter?.id ?? null, targetId: OLDER.id }),
    ).toEqual({ ok: true });
    expect(session.snapshot.project?.targets).toEqual([OLDER.id]);
    session.dispose();
  });
});
