/**
 * Lowering test of the live views parity fixture (`fixtures/live-views`, ADR 0120 D9; plan brief
 * B607): the project loads with no problem, and MSM's data pack export of it, for every built-in
 * target, has no error and equals the committed `lowered/data/` file for file (JSON files as the
 * same JSON, functions as the same text). The parity build packs `lowered/data/` into the jar the
 * real server measures (`expectations.json`), and `@msm/sim`'s parity test plays the same files,
 * so this pins both to what MSM exports. `make_fixture.py` writes the project and `lowered/`;
 * after changing it, the two must still agree.
 */
import { mkdir, readdir, readFile, rm, stat, writeFile } from 'node:fs/promises';
import { dirname, join, relative, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  type DirEntry,
  ElementKindRegistry,
  loadProject,
  type ProjectFileSystem,
  registerPlugin,
} from '@msm/core';
import type { Json, Problem, Project } from '@msm/plugin-api';
import dataPackPlugin from '@msm/plugin-datapack';
import { createSchemaIndex, parseVanillaMcdocSymbols } from '@msm/schemas';
import { collectProjectObjectives, createMcfunctionService } from '@msm/schemas/mcfunction';
import { builtInTargets, readVendoredJson, type TargetBundle } from '@msm/targets';
import { unzipSync } from 'fflate';
import { describe, expect, it } from 'vitest';
import { createZipSink, dataPackExporter, runExport } from '../src/index';
import { registryIndexOn, renamedOf } from './on-target';

const here = dirname(fileURLToPath(import.meta.url));
const fixtureRoot = join(here, '..', '..', '..', 'fixtures', 'live-views');

async function exists(path: string): Promise<boolean> {
  try {
    await stat(path);
    return true;
  } catch {
    return false;
  }
}

const readOnly = async (): Promise<never> => {
  throw new Error('The fixture project is read-only in tests.');
};

function projectFs(root: string): ProjectFileSystem {
  const resolve = (path: string) => join(root, ...path.split('/'));
  return {
    readFile: async (path) => new Uint8Array(await readFile(resolve(path))),
    async readDir(path) {
      const entries = await readdir(resolve(path), { withFileTypes: true });
      return entries
        .filter((entry) => entry.isFile() || entry.isDirectory())
        .map(
          (entry): DirEntry => ({
            name: entry.name,
            kind: entry.isDirectory() ? 'directory' : 'file',
          }),
        );
    },
    exists: (path) => exists(resolve(path)),
    writeFile: readOnly,
    mkdirp: readOnly,
    remove: readOnly,
  };
}

async function walk(dir: string, out: string[] = []): Promise<string[]> {
  for (const entry of await readdir(dir, { withFileTypes: true })) {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) await walk(path, out);
    else out.push(path);
  }
  return out;
}

/** The ids the project defines per registry, as the app's session declares them. */
function projectIds(project: Project): Record<string, string[]> {
  const ids: Record<string, string[]> = {};
  for (const namespace of project.namespaces) {
    for (const element of namespace.elements) {
      const registry = element.kind.replace(/^minecraft:/, '');
      const list = ids[registry] ?? [];
      list.push(element.id);
      ids[registry] = list;
    }
  }
  for (const list of Object.values(ids)) list.sort();
  return ids;
}

const nodeReadFile = async (url: URL): Promise<Uint8Array> => readFile(url);

async function load(): Promise<{ project: Project; registry: ElementKindRegistry }> {
  const registry = new ElementKindRegistry();
  registerPlugin(registry, dataPackPlugin);
  const { project, problems } = await loadProject(projectFs(fixtureRoot), registry);
  expect(problems).toEqual([]);
  return { project, registry };
}

/**
 * On an older version (ADR 0158, B1394) the two loot tables counting with a number made of other
 * numbers are refused in words; the export is the fixture without them.
 */
const REFUSED_ON_OLDER = ['live_views:count_dispatch', 'live_views:count_weighted'];

async function exportData(
  bundle: TargetBundle,
  leaveOut: readonly string[] = [],
): Promise<Record<string, Uint8Array>> {
  const { project: whole, registry } = await load();
  const project: Project = {
    ...whole,
    namespaces: whole.namespaces.map((namespace) => ({
      ...namespace,
      elements: namespace.elements.filter((element) => !leaveOut.includes(element.id)),
    })),
  };
  const read = (key: Parameters<typeof readVendoredJson>[1]) =>
    readVendoredJson(bundle, key, nodeReadFile);
  const [symbols, vanilla, commands, blocks] = await Promise.all([
    read('vanillaMcdocSymbols'),
    read('mcmetaRegistries'),
    read('mcmetaCommands'),
    read('mcmetaBlocks'),
  ]);
  const ids = projectIds(project);
  const mcfunction = await createMcfunctionService(
    { commands, blocks, registries: vanilla as Record<string, string[]> },
    { mcVersion: bundle.target.mcVersion },
  );
  const functionLines: string[] = [];
  for (const namespace of project.namespaces) {
    for (const element of namespace.elements) {
      if (element.kind === 'minecraft:function') {
        functionLines.push(...((element.data as { lines: string[] }).lines ?? []));
      }
    }
  }
  const checkIds = {
    function: ids.function ?? [],
    predicate: ids.predicate ?? [],
    'tag/function': ['minecraft:load', 'minecraft:tick'],
    objective: collectProjectObjectives([functionLines.join('\n')]),
  };
  const utf8 = new TextDecoder();
  const sink = createZipSink();
  const report = await runExport({
    project: { ...project, targets: [bundle.target.id] },
    registry,
    target: bundle.target,
    schemaIndex: createSchemaIndex(parseVanillaMcdocSymbols(symbols), {
      mcVersion: bundle.target.mcVersion,
      ...renamedOf(bundle.target),
    }),
    registries: registryIndexOn({
      vanilla: vanilla as Record<string, string[]>,
      project: ids,
    }),
    exporter: dataPackExporter,
    sink,
    readAsset: async () => {
      throw new Error('The fixture has no assets.');
    },
    meta: { msmVersion: '0.2.0', plugins: ['msm.datapack'] },
    async validateText(file) {
      if (file.language !== 'mcfunction') return [];
      const source = utf8.decode(file.contents as Uint8Array).replace(/\n$/, '');
      const found = await mcfunction.check(source, {
        uri: `file:///msm/${file.path}`,
        projectIds: checkIds,
      });
      return found.map(
        (problem): Problem => ({
          severity: problem.severity,
          code: problem.code,
          message: `line ${problem.line + 1}: ${problem.message}`,
          file: file.path,
        }),
      );
    },
  });
  const refused = report.problems
    .filter((problem) => problem.severity === 'error')
    .map((problem) => [problem.code, problem.elementId, problem.message]);
  if (bundle.target.support === 'older' && leaveOut.length === 0) {
    expect(refused).toEqual(
      REFUSED_ON_OLDER.map((id) => [
        'older-target.refused',
        id,
        `A number made of other numbers is not on this older version of Minecraft (${bundle.target.mcVersion}), so this part cannot come and is left out of the mod.`,
      ]),
    );
    return {};
  }
  expect(refused).toEqual([]);
  // The only warnings are the tags' deliberately missing entries.
  for (const problem of report.problems) {
    expect(problem.message).toMatch(
      /^data\/live_views\/tags\/item\/with_(missing|optional)\.json: /,
    );
  }
  expect(report.ok).toBe(true);
  const files = unzipSync(await sink.finish());
  return Object.fromEntries(Object.entries(files).filter(([path]) => path.startsWith('data/')));
}

describe('live views parity fixture', () => {
  it('loads with no problem, for a built-in target', async () => {
    const { project } = await load();
    expect(project.targets).toHaveLength(1);
    expect(builtInTargets.map((bundle) => bundle.target.id)).toContain(project.targets[0]);
    const count = project.namespaces.reduce((n, namespace) => n + namespace.elements.length, 0);
    expect(count).toBeGreaterThan(100);
  });

  describe.each(builtInTargets.map((bundle) => [bundle.target.id, bundle] as const))(
    '%s',
    (_id, bundle) => {
      // Genuinely heavy: a whole data pack export for the target, checked against its mcdoc
      // schemas and every function line through the offline Spyglass service built for that
      // target (nothing to share between targets). 1 to 2 s alone, 2.2 to 3.4 s on CI and 5.3 s
      // once here under load (B714), against Vitest's 5 s default.
      const older = bundle.target.support === 'older';
      it.runIf(older)(
        'refuses in words the two loot tables counting with numbers of numbers',
        { timeout: 30_000 },
        async () => {
          expect(await exportData(bundle)).toEqual({});
        },
      );

      it('exports exactly the committed lowered data pack', { timeout: 30_000 }, async () => {
        const exported = await exportData(bundle, older ? REFUSED_ON_OLDER : []);
        const loweredRoot = join(fixtureRoot, 'lowered');
        const committed: Record<string, string> = {};
        for (const path of await walk(join(loweredRoot, 'data'))) {
          committed[relative(loweredRoot, path).split(sep).join('/')] = await readFile(
            path,
            'utf8',
          );
        }
        if (older) {
          // The committed files as the older version reads them: without the refused tables and
          // the folders it has not got, and in its own formats (the target's `convertLowered`,
          // B1377), so each file is checked whole there too.
          const versioned = builtInTargets.flatMap((other) =>
            Object.keys(other.target.folders.dataSince ?? {}),
          );
          const lacking = [...new Set(versioned)]
            .filter((key) => bundle.target.folders.dataSince?.[key as never] === undefined)
            .map((key) => `data/live_views/${key}/`);
          const refusedPaths = REFUSED_ON_OLDER.map(
            (id) => `data/live_views/loot_table/${id.split(':')[1]}.json`,
          );
          const kept = Object.entries(committed).filter(
            ([path]) =>
              !refusedPaths.includes(path) && !lacking.some((folder) => path.startsWith(folder)),
          );
          const converted =
            bundle.target.convertLowered?.(
              kept.map(([path, text]) =>
                path.endsWith('.json')
                  ? { path, contents: JSON.parse(text) as Json, layer: 'datapack' as const }
                  : { path, contents: new TextEncoder().encode(text), layer: 'datapack' as const },
              ),
            ).files ?? [];
          for (const key of Object.keys(committed)) delete committed[key];
          for (const file of converted) {
            committed[file.path] =
              file.contents instanceof Uint8Array
                ? new TextDecoder().decode(file.contents)
                : JSON.stringify(file.contents);
          }
        }
        const decoder = new TextDecoder();
        if (older) {
          // The older version's data pack as the parity build packs it for that version's server
          // (`<target id>/lowered/`, B1383): written with UPDATE_GOLDENS=1, else equal to the export.
          const ownRoot = join(fixtureRoot, bundle.target.id, 'lowered');
          if (process.env.UPDATE_GOLDENS === '1') {
            await rm(ownRoot, { recursive: true, force: true });
            for (const [path, bytes] of Object.entries(exported)) {
              await mkdir(dirname(join(ownRoot, path)), { recursive: true });
              await writeFile(join(ownRoot, path), bytes);
            }
          }
          const own: Record<string, string> = {};
          for (const path of await walk(join(ownRoot, 'data'))) {
            own[relative(ownRoot, path).split(sep).join('/')] = await readFile(path, 'utf8');
          }
          expect(Object.keys(own).sort()).toEqual(Object.keys(exported).sort());
          for (const [path, bytes] of Object.entries(exported)) {
            expect(own[path], path).toBe(decoder.decode(bytes));
          }
        }
        expect(Object.keys(exported).sort()).toEqual(Object.keys(committed).sort());
        for (const [path, bytes] of Object.entries(exported)) {
          const text = decoder.decode(bytes);
          if (path.endsWith('.json')) {
            expect(JSON.parse(text), path).toEqual(JSON.parse(committed[path] as string));
          } else {
            expect(text, path).toBe(committed[path]);
          }
        }
      });
    },
  );
});
