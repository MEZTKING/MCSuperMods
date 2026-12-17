/**
 * The chain across the three built-in lines (ADR 0158 A6, B1381): `@msm/core`'s chain over the
 * real targets, mc-1.21.11, mc-26.3 and mc-26.4. Up from a mod made on 1.21.11, down from one
 * made on 26.x, back after a move, each one report applied as one undo step; and every example
 * of the `examples/` mirror moved from 26.4 down to 1.21.11 and back up, counted. It lives here,
 * beside `check-project`'s own test, because `@msm/targets` may not depend on `@msm/core`
 * (`tools/check-deps`), and `@msm/tools` has both.
 */
import { readdir, readFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  applyMigration,
  type ChainStep,
  invert,
  loadChainChanges,
  migrationChain,
  moveDirection,
  runChain,
} from '@msm/core';
import type { Element, Json, Project, ResourceLocation, Target } from '@msm/plugin-api';
import {
  builtInTargets,
  CHANGE_SET_VENDORED_KEYS,
  readVendoredJson,
  targetById,
} from '@msm/targets';
import { beforeAll, describe, expect, it } from 'vitest';

const here = dirname(fileURLToPath(import.meta.url));
const examples = join(here, '..', '..', 'examples');

const OLDER = 'mc-1.21.11';
const NEWEST = 'mc-26.4';
const targets: readonly Target[] = builtInTargets.map((bundle) => bundle.target);

/** Reads a target's change set files from disk, as main's `readVendored` does in development. */
async function readChangeSet(targetId: string, file: 'generated' | 'curated' | 'vanillaFiles') {
  const bundle = targetById(targetId);
  if (bundle === undefined) throw new Error(targetId);
  return readVendoredJson(bundle, CHANGE_SET_VENDORED_KEYS[file], async (url) =>
    readFile(fileURLToPath(url)),
  );
}

function steps(from: string, to: string): ChainStep[] {
  const chain = migrationChain(targets, from, to);
  if (!chain.ok) throw new Error(`no chain from ${from} to ${to}: ${chain.reason}`);
  return chain.steps;
}

function element(id: string, kind: string, data: Json): Element {
  return {
    id: id as ResourceLocation,
    kind,
    data,
    formatVersion: 1,
    meta: { createdAt: '2026-12-16T00:00:00.000Z' },
  };
}

function project(elements: Element[], on: string): Project {
  return {
    formatVersion: 1,
    name: 'Made up',
    namespaces: [{ name: 'demo', elements, assets: [] }],
    targets: [on],
    plugins: [],
    settings: {},
  };
}

const dataOf = (moved: Project, id: string): Json | undefined =>
  moved.namespaces.flatMap((namespace) => namespace.elements).find((one) => one.id === id)?.data;

/** A loot table as 1.21.11 writes it, and the same in the current formats. */
const OLDER_LOOT: Json = {
  type: 'minecraft:block',
  pools: [
    {
      rolls: 1,
      entries: [
        {
          type: 'minecraft:item',
          name: 'demo:ruby',
          functions: [{ function: 'minecraft:set_count', count: 2 }],
        },
      ],
    },
  ],
};
const CURRENT_LOOT: Json = {
  type: 'minecraft:block',
  pools: [
    {
      rolls: 1,
      entries: [
        {
          type: 'minecraft:item',
          name: 'demo:ruby',
          modifier: { type: 'minecraft:set_count', count: 2 },
        },
      ],
    },
  ],
};
/** A 1.21.11 advancement on a recipe 26.3 no longer has. */
const OLDER_ADVANCEMENT: Json = {
  criteria: {
    cut: {
      trigger: 'minecraft:recipe_unlocked',
      conditions: { recipe: 'minecraft:chiseled_stone_bricks_stone_from_stonecutting' },
    },
  },
};

beforeAll(async () => {
  await loadChainChanges(steps(OLDER, NEWEST), readChangeSet);
});

describe('the chain across the three lines', () => {
  it('runs down from 26.4 to the older version and up again, one hop a version', () => {
    expect(steps(NEWEST, OLDER).map((step) => [step.from.id, step.to.id, step.direction])).toEqual([
      [NEWEST, 'mc-26.3', 'down'],
      ['mc-26.3', OLDER, 'down'],
    ]);
    expect(steps(OLDER, NEWEST).map((step) => step.direction)).toEqual(['up', 'up']);
    expect(moveDirection(targets, 'mc-26.3', OLDER)).toBe('down');
  });

  it('loads the vendored change set before the chain runs', async () => {
    const sets = await loadChainChanges(steps(OLDER, NEWEST), readChangeSet);
    expect(sets.get('mc-26.3')?.from).toBe(OLDER);
    expect(sets.get(NEWEST)?.from).toBe('mc-26.3');
  });

  it('moves a mod made on 1.21.11 up to 26.4 as one report', () => {
    const before = project(
      [
        element('demo:blocks/ore', 'minecraft:loot_table', OLDER_LOOT),
        element('demo:cut', 'minecraft:advancement', OLDER_ADVANCEMENT),
      ],
      OLDER,
    );
    const run = runChain(before, steps(OLDER, NEWEST));
    expect(run.report.changes.map((change) => change.elementId)).toEqual([
      'demo:blocks/ore',
      'demo:cut',
    ]);
    // The advancement's trigger is written the new way; the recipe it names is reported, never
    // rewritten.
    expect(dataOf(run.project, 'demo:cut')).toEqual({
      criteria: {
        cut: {
          trigger: 'minecraft:recipe_unlocked',
          conditions: { recipes: 'minecraft:chiseled_stone_bricks_stone_from_stonecutting' },
        },
      },
    });
    expect(run.report.problems.map((problem) => [problem.elementId, problem.code])).toEqual([
      ['demo:cut', 'target.removed-id'],
    ]);
    // One undo step: the merged report applied to the project as it was gives the moved copy.
    const applied = applyMigration(before, run.report, NEWEST);
    expect(applied).toEqual(run.project);
    expect(dataOf(applied, 'demo:blocks/ore')).toEqual(CURRENT_LOOT);
  });

  it('moves a mod made on 26.x down with everything that cannot come listed', () => {
    const before = project(
      [
        element('demo:blocks/ore', 'minecraft:loot_table', CURRENT_LOOT),
        element('demo:sugar_cane', 'minecraft:villager_trade', {}),
        element('demo:sprinkle', 'minecraft:dispense_behavior', {}),
        element('demo:brew', 'minecraft:recipe', {
          type: 'minecraft:brewing',
          input: 'minecraft:awkward',
          reagent: 'demo:ruby',
          output: 'minecraft:strength',
        }),
      ],
      NEWEST,
    );
    const run = runChain(before, steps(NEWEST, OLDER));
    expect(run.report.changes).toEqual([]);
    expect(run.project.targets).toEqual([OLDER]);
    expect(run.report.problems.map((problem) => problem.elementId)).toEqual([
      'demo:sugar_cane',
      'demo:sprinkle',
      'demo:brew',
    ]);
    for (const problem of run.report.problems) {
      expect(problem.message).toContain('not on this older version of Minecraft (1.21.11)');
    }
  });

  it('moves back down after a move up, from the saved report', () => {
    const before = project([element('demo:blocks/ore', 'minecraft:loot_table', OLDER_LOOT)], OLDER);
    const up = runChain(before, steps(OLDER, NEWEST));
    const down = runChain(up.project, steps(NEWEST, OLDER), { reversing: true });
    const back = invert(down.report, up.report, up.project);
    expect(back.notRestored).toEqual([]);
    expect(applyMigration(up.project, back.report, OLDER)).toEqual(before);
  });
});

/** Every project folder of the `examples/` mirror, by its path under `examples/`. */
async function exampleFolders(folder = examples, out: string[] = []): Promise<string[]> {
  const entries = await readdir(folder, { withFileTypes: true });
  if (entries.some((entry) => entry.isFile() && entry.name === 'msm.project.json')) {
    out.push(folder);
    return out;
  }
  for (const entry of entries) {
    if (entry.isDirectory() && !entry.name.startsWith('.')) {
      await exampleFolders(join(folder, entry.name), out);
    }
  }
  return out;
}

async function elementFiles(folder: string, out: string[] = []): Promise<string[]> {
  for (const entry of await readdir(folder, { withFileTypes: true })) {
    const path = join(folder, entry.name);
    if (entry.isDirectory()) await elementFiles(path, out);
    else if (entry.name.endsWith('.json')) out.push(path);
  }
  return out;
}

/** An example project as the move reads it: its elements by namespace, no assets. */
async function readExample(folder: string): Promise<Project> {
  const file = JSON.parse(await readFile(join(folder, 'msm.project.json'), 'utf8')) as {
    name: string;
    namespaces: string[];
    targets: string[];
    plugins: string[];
    settings: Record<string, Json>;
  };
  const elements = await Promise.all(
    (await elementFiles(join(folder, 'content'))).map(
      async (path) => JSON.parse(await readFile(path, 'utf8')) as Element,
    ),
  );
  const names = [...new Set([...file.namespaces, ...elements.map((one) => one.id.split(':')[0])])];
  return {
    formatVersion: 1,
    name: file.name,
    namespaces: names.map((name) => ({
      name: name as string,
      elements: elements
        .filter((one) => one.id.startsWith(`${name}:`))
        .sort((a, b) => (a.id < b.id ? -1 : 1)),
      assets: [],
    })),
    targets: file.targets,
    plugins: file.plugins,
    settings: file.settings,
  };
}

describe('every example, from 26.4 down to 1.21.11 and back up', () => {
  it('comes back equal, each difference named by its format, and the counts are pinned', async () => {
    const folders = (await exampleFolders()).sort();
    const counts = {
      projects: 0,
      elements: 0,
      equal: 0,
      downChanges: 0,
      cannotCome: {} as Record<string, number>,
      upProblems: {} as Record<string, number>,
      differences: {} as Record<string, number>,
    };
    for (const folder of folders) {
      const before = await readExample(folder);
      expect(before.targets[0], folder).toBe(NEWEST);
      counts.projects += 1;
      counts.elements += before.namespaces.reduce((sum, one) => sum + one.elements.length, 0);
      const down = runChain(before, steps(NEWEST, OLDER));
      counts.downChanges += down.report.changes.length;
      for (const problem of down.report.problems) {
        counts.cannotCome[problem.code] = (counts.cannotCome[problem.code] ?? 0) + 1;
      }
      const up = runChain(down.project, steps(OLDER, NEWEST));
      for (const problem of up.report.problems) {
        counts.upProblems[problem.code] = (counts.upProblems[problem.code] ?? 0) + 1;
      }
      if (JSON.stringify(up.project) === JSON.stringify(before)) {
        counts.equal += 1;
        continue;
      }
      // A difference is named by the change that made it: each element that differs has a
      // change in the report of the way up, whose details name the format (or the change).
      for (const change of up.report.changes) {
        for (const detail of change.details ?? [{ changeId: 'unnamed' }]) {
          counts.differences[detail.changeId] = (counts.differences[detail.changeId] ?? 0) + 1;
        }
      }
      const changed = new Set(up.report.changes.map((change) => change.elementId));
      for (const one of before.namespaces.flatMap((namespace) => namespace.elements)) {
        const after = dataOf(up.project, one.id);
        if (JSON.stringify(after) !== JSON.stringify(one.data)) {
          expect(changed.has(one.id), `${folder}: ${one.id} differs with no change`).toBe(true);
        }
      }
    }
    console.log(`B1381 examples round trip: ${JSON.stringify(counts)}`);
    expect(counts.projects).toBe(folders.length);
    // Pinned on 2026-12-16 (B1381, B1377d): every example comes back equal. Down, 51 things cannot
    // come (folders 1.21.11 lacks and files it cannot hold; the crop's wild patch comes as
    // 1.21.11's `random_patch` since B1377d) and 16 parts are left out (B1377c's
    // `visual/has_sky_occluder` the sixteenth); up, nothing is
    // reported (B1396: a removed loot context set is matched only as a loot table's `type`, so
    // a game round's `"start": "command"` is no longer taken for `minecraft:command`).
    expect(counts).toEqual({
      // B1440's five Bedrock examples add 5 projects and 54 elements, all equal.
      projects: 198,
      elements: 2032,
      equal: 198,
      downChanges: 0,
      cannotCome: { 'older-target.dropped': 16, 'older-target.refused': 51 },
      upProblems: {},
      differences: {},
    });
  }, 300_000);
});
