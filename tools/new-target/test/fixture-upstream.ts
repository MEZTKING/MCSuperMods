/**
 * Offline upstreams for the tests: a copy of the repository's targets in a temporary folder,
 * vendoring steps that serve a newer version made from a target's own vendored files with a few
 * planted changes, and a fetcher that answers from `fixtures/` and refuses everything else.
 */
import { cp, mkdir, mkdtemp, readFile, symlink, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { stringifySorted } from '../../shared/download.ts';
import type { FetchFile, ReadTree } from '../../sync-mcmeta/index.ts';
import {
  FABRIC_API_METADATA,
  FABRIC_META,
  fabricApiModrinthUrl,
  LOOM_METADATA,
  LOOM_REMAP_METADATA,
} from '../fabric-meta.ts';
import { OLDER_ADR } from '../older.ts';
import { defaultSyncers, type FetchText, MANIFEST_URL, type Syncers } from '../upstream.ts';

export const REPO = fileURLToPath(new URL('../../../', import.meta.url));
const FIXTURES = fileURLToPath(new URL('./fixtures/', import.meta.url));

/** The vanilla-mcdoc commit the fixture upstream claims. */
export const FIXTURE_MCDOC_REF = 'f1f1f1f1f1f1f1f1f1f1f1f1f1f1f1f1f1f1f1f1';

/** Every URL the fixture fetcher answers, and the file it answers with. */
const ANSWERS: Record<string, string> = {
  [MANIFEST_URL]: 'manifest.json',
  'https://piston-meta.mojang.com/v1/packages/fixture/99.0.json': 'version-99.0.json',
  [`${FABRIC_META}/versions/loader/99.0`]: 'fabric-loader.json',
  [FABRIC_API_METADATA]: 'fabric-api-maven-metadata.xml',
  [LOOM_METADATA]: 'loom-maven-metadata.xml',
  // The remapping Loom's plugin marker, read for an older target (ADR 0158 A7).
  [LOOM_REMAP_METADATA]: 'loom-remap-maven-metadata.xml',
  'https://piston-meta.mojang.com/v1/packages/fixture/1.90.1.json': 'version-1.90.1.json',
  // Modrinth's answer is filtered by game version on the server; the fixture also lists a newer
  // build for another version, which the draft must leave out (ADR 0136 F7).
  [fabricApiModrinthUrl('99.0')]: 'modrinth-fabric-api-99.0.json',
};

/** The fetcher: fixture answers, and an error for any other URL (the tests are offline). */
export const fixtureFetcher: FetchText = async (url) => {
  const file = ANSWERS[url];
  if (file === undefined) throw new Error(`offline in tests: ${url}`);
  return await readFile(join(FIXTURES, file), 'utf8');
};

/**
 * A temporary repository: `tsconfig.base.json`, the named target folders copied whole (without
 * installs), `mc-26.3`'s vendored data only, three fixture folders (one a plugin sample), `node_modules` linked to the
 * real target's installs and the packages the targets' tsconfig references linked to the real
 * ones, so a made folder resolves its workspace imports.
 */
export async function fixtureRepo(options: { older?: boolean } = {}): Promise<string> {
  const root = join(await mkdtemp(join(tmpdir(), 'msm-new-target-test-')), 'repo');
  const targets = join(root, 'packages', 'targets');
  await mkdir(targets, { recursive: true });
  await cp(join(REPO, 'tsconfig.base.json'), join(root, 'tsconfig.base.json'));
  await cp(join(REPO, 'packages/targets/mc-26.4'), join(targets, 'mc-26.4'), {
    recursive: true,
    filter: (source) => !source.includes(`${join('mc-26.4', 'node_modules')}`),
  });
  if (options.older === true) {
    // `--older` starts from the oldest current target, copied whole, and reads ADR 0158's D9.
    await cp(join(REPO, 'packages/targets/mc-26.3'), join(targets, 'mc-26.3'), {
      recursive: true,
      filter: (source) => !source.includes(`${join('mc-26.3', 'node_modules')}`),
    });
    await mkdir(join(root, 'docs', 'adr'), { recursive: true });
    await cp(join(REPO, OLDER_ADR), join(root, OLDER_ADR));
  } else {
    await cp(join(REPO, 'packages/targets/mc-26.3/vendor'), join(targets, 'mc-26.3', 'vendor'), {
      recursive: true,
    });
  }
  for (const name of ['sample-mod', 'sample-plugin', 'worldgen-parity']) {
    await mkdir(join(root, 'fixtures', name), { recursive: true });
  }
  await symlink(join(REPO, 'packages/targets/mc-26.4/node_modules'), join(root, 'node_modules'));
  // The targets' tsconfig references these; the transform and tsc read them.
  for (const name of ['plugin-api', 'schemas', 'core', 'targets/migrate', 'targets/java-project']) {
    await symlink(join(REPO, 'packages', name), join(root, 'packages', name));
  }
  // What `tools/sync-runtime-sources --check --root` reads (ADR 0157 F3): the runtime and its
  // overlays, the licence and the exporters' generated facts; never written by the tool.
  await symlink(join(REPO, 'engine-mod'), join(root, 'engine-mod'));
  await symlink(join(REPO, 'packages/exporters'), join(root, 'packages/exporters'));
  await cp(join(REPO, 'LICENSE'), join(root, 'LICENSE'));
  return root;
}

/** How the fixture upstream differs from the target it is made from. */
export interface Plant {
  /** The version it claims to be. */
  version: string;
  type: 'release' | 'snapshot';
  /** An older version than the source (lower data version and pack formats; ADR 0158). */
  older?: boolean;
}

/**
 * mcmeta's `versions/data.json` for an older plant: `source`'s own pack history as mcmeta's
 * rows, with the plant inserted with at least 21 releases older than it.
 */
async function fixtureVersionList(source: string, plant: Plant): Promise<unknown[]> {
  const history = JSON.parse(
    await readFile(join(source, 'vendor', 'mcmeta', 'versions.json'), 'utf8'),
  ) as { releases: [string, number, number, number, number, string][] };
  const rows = history.releases.map(([id, dm, dn, rm, rn, day]) => ({
    id,
    type: 'release',
    data_pack_version: dm,
    data_pack_version_minor: dn,
    resource_pack_version: rm,
    resource_pack_version_minor: rn,
    release_time: `${day}T10:00:00+00:00`,
  }));
  const at = rows.length - 21;
  const anchor = rows[at] as (typeof rows)[number];
  const plantRow = {
    ...anchor,
    id: plant.version,
    release_time: `${anchor.release_time.slice(0, 10)}T22:00:00+00:00`,
  };
  return [...rows.slice(0, at), plantRow, ...rows.slice(at)];
}

/** The vanilla files the fixture upstream adds, removes and changes, against `source`'s index. */
export const PLANTED_FILES = {
  added: 'data/minecraft/loot_table/blocks/fixture_block.json',
  removed: 'assets/minecraft/lang/en_us.json',
  // A vanilla noise settings file: `VERIFY.md` then lists `@msm/terrain` and `@msm/sim` (F11).
  changed: 'data/minecraft/worldgen/noise_settings/overworld.json',
} as const;

/**
 * A tree reader serving `source`'s own file index (`vendor/mcmeta/files.json`) as both mcmeta
 * file trees of `version`, with the {@link PLANTED_FILES} changes: short hashes are padded back
 * to 40 hex digits.
 */
export function fixtureReadTree(source: string, version: string): ReadTree {
  return async (_repository, tag) => {
    const side = tag === `${version}-assets` ? 'assets' : tag === `${version}-data` ? 'data' : '';
    if (side === '') throw new Error(`no tag ${tag}`);
    const index = JSON.parse(
      await readFile(join(source, 'vendor', 'mcmeta', 'files.json'), 'utf8'),
    ) as { files: Record<string, string> };
    const files: Record<string, string> = { ...index.files };
    delete files[PLANTED_FILES.removed];
    files[PLANTED_FILES.added] = 'f'.repeat(12);
    files[PLANTED_FILES.changed] = 'e'.repeat(12);
    return Object.entries(files)
      .filter(([path]) => path.startsWith(`${side}/`))
      .map(([path, hash]) => ({ path, hash: hash.padEnd(40, '0') }));
  };
}

/**
 * Vendoring steps serving `plant.version` from `source`'s own vendored files, with one
 * environment attribute removed, one block id added, the data version and pack formats raised
 * and, unless `options.fileIndex` is false, the file index with {@link PLANTED_FILES}. The mcmeta
 * step is the real `sync-mcmeta`, given a fixture `fetchFile` and tree reader; the mcdoc and
 * feature order steps copy the files with the fixture ref.
 */
export function fixtureSyncers(
  source: string,
  plant: Plant,
  options: { fileIndex?: boolean } = {},
): Syncers {
  const mcmeta = join(source, 'vendor', 'mcmeta');
  const read = async (name: string) =>
    JSON.parse(await readFile(join(mcmeta, name), 'utf8')) as Record<string, unknown>;
  const step = plant.older === true ? -1 : 1;
  const fetchFile: FetchFile = async (_repository, ref, path) => {
    if (ref !== `${plant.version}-summary`) throw new Error(`no tag ${ref}`);
    let value: unknown;
    if (path === 'version.json') {
      const v = await read('version.json');
      value = {
        ...v,
        id: plant.version,
        name: plant.version,
        type: plant.type,
        stable: plant.type === 'release',
        data_version: (v.data_version as number) + 10 * step,
        data_pack_version: (v.data_pack_version as number) + step,
        resource_pack_version: (v.resource_pack_version as number) + step,
      };
    } else if (path === 'versions/data.json') {
      value = await fixtureVersionList(source, plant);
    } else if (path === 'registries/data.min.json') {
      const r = (await read('registries.json')) as Record<string, string[]>;
      value = {
        ...r,
        environment_attribute: (r.environment_attribute ?? []).filter(
          (id) => id !== 'visual/has_sky_occluder',
        ),
        block: [...(r.block ?? []), 'fixture_block'].sort(),
      };
    } else if (path === 'commands/data.min.json') value = await read('commands.json');
    else if (path === 'blocks/data.min.json') value = await read('blocks.json');
    else throw new Error(`no file ${path}`);
    return { text: JSON.stringify(value), url: `fixture:${ref}/${path}` };
  };
  return {
    ...defaultSyncers({
      fetchFile,
      ...(options.fileIndex === false ? {} : { readTree: fixtureReadTree(source, plant.version) }),
    }),
    async mcdoc(ref, out) {
      const symbols = JSON.parse(
        await readFile(join(source, 'vendor', 'vanilla-mcdoc', 'symbols.json'), 'utf8'),
      ) as Record<string, unknown>;
      await mkdir(out, { recursive: true });
      await writeFile(join(out, 'symbols.json'), stringifySorted({ ...symbols, ref }));
      await writeFile(join(out, 'LICENSE'), 'fixture licence\n');
      await writeFile(
        join(out, 'SOURCE.json'),
        stringifySorted({ fetchedAt: 'fixture', mode: 'build', ref, repository: 'fixture' }),
      );
    },
    async featureOrder(version, outFile) {
      const order = JSON.parse(
        await readFile(join(source, 'vendor', 'worldgen', 'feature-order.json'), 'utf8'),
      ) as { source: Record<string, unknown>; steps: string[][] };
      await writeFile(
        outFile,
        stringifySorted({ ...order, source: { ...order.source, ref: `${version}-summary` } }),
      );
    },
    async latestMcdocRef() {
      return FIXTURE_MCDOC_REF;
    },
  };
}
