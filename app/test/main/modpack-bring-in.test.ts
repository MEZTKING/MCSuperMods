/**
 * Bring in a modpack…'s main side (ADR 0151 R3; B1343): the bring-in process opens a Modrinth
 * modpack with its index read only when asked, copies its kept files (archives as stored, never
 * opened) into the new folder, and the modpack service finds mods by SHA-512 in one batched call,
 * downloads other hosts' files checked by SHA-512 and writes, remembers and reads back the new
 * modpack. MSM's own made-up modpacks only (B1259's helpers); no network.
 */
import { createHash } from 'node:crypto';
import { mkdir, mkdtemp, readdir, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { compareModpackKeptFiles, parseModpack } from '@msm/core';
import type { ModrinthAnswer } from '@msm/interop';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import {
  MADE_UP_LOADER,
  madeUpDataPack,
  madeUpModrinthFile,
  madeUpMrpack,
  madeUpOverrides,
  zipOf,
} from '../../../packages/interop/test/helpers/made-up-packs';
import { type BringInJobs, createBringInJobs } from '../../src/main/bring-in/jobs';
import { createModpackService, type ModpackService } from '../../src/main/platform/modpacks';
import { writeFileAtomic } from '../../src/main/platform/node-platform';
import type { BringInOpened } from '../../src/shared/bring-in';

/** A made-up Minecraft version: the jobs never plan for a target. */
const GAME = 'msm-made-up-9';
const sha512 = (bytes: Uint8Array) => createHash('sha512').update(bytes).digest('hex');
const sha1 = (bytes: Uint8Array) => createHash('sha1').update(bytes).digest('hex');
const text = (value: string) => new TextEncoder().encode(value);

let temp: string;
const made: BringInJobs[] = [];
let roots: string[];
let picks: (string | null)[];

beforeEach(async () => {
  temp = await mkdtemp(join(tmpdir(), 'msm-modpack-bring-in-'));
  roots = [];
  picks = [];
});

afterEach(async () => {
  for (const jobs of made.splice(0)) await jobs.closeAll();
  await rm(temp, { recursive: true, force: true });
});

function newJobs(): BringInJobs {
  const jobs = createBringInJobs();
  made.push(jobs);
  return jobs;
}

async function fileOf(name: string, bytes: Uint8Array): Promise<string> {
  const path = join(temp, name);
  await writeFile(path, bytes);
  return path;
}

/** Every file below `root`, relative, sorted. */
async function filesBelow(root: string): Promise<string[]> {
  const out: string[] = [];
  const walk = async (dir: string, prefix: string): Promise<void> => {
    for (const entry of await readdir(dir, { withFileTypes: true })) {
      const rel = prefix === '' ? entry.name : `${prefix}/${entry.name}`;
      if (entry.isDirectory()) await walk(join(dir, entry.name), rel);
      else out.push(rel);
    }
  };
  await walk(root, '');
  return out.sort();
}

const overrides = madeUpOverrides();
const GITHUB = text('MSM made-up hub pack');
const githubFile = {
  path: 'resourcepacks/msm-hub.zip',
  hashes: { sha1: sha1(GITHUB), sha512: sha512(GITHUB) },
  env: { client: 'required', server: 'unsupported' },
  downloads: ['https://github.com/msm-made-up/hub/releases/download/v1/msm-hub.zip'],
  fileSize: GITHUB.byteLength,
};

/** A made-up modpack with a Modrinth mod, a GitHub file and overrides on every side. */
function madeUpPack(): Uint8Array {
  return zipOf(
    madeUpMrpack({
      index: { dependencies: { minecraft: GAME, 'fabric-loader': MADE_UP_LOADER } },
      files: [madeUpModrinthFile('msm-soft-stone', 'a'), githubFile],
      overrides,
    }),
  );
}

async function openModpack(jobs: BringInJobs, path: string): Promise<BringInOpened> {
  const answer = await jobs.run({ type: 'open', path, name: 'pack.mrpack', modpack: true });
  if (!answer.ok) throw new Error(`expected an opened modpack, got: ${answer.reason}`);
  return answer.opened;
}

describe('the bring-in process and a modpack', () => {
  it('opens a modpack with its index only when asked, and refuses it otherwise', async () => {
    const jobs = newJobs();
    const path = await fileOf('pack.mrpack', madeUpPack());
    const opened = await openModpack(jobs, path);
    expect(opened.identity.kind).toBe('modpack');
    expect(opened.modpack?.minecraft).toBe(GAME);
    expect(opened.modpack?.files.map((file) => file.path)).toEqual([
      'mods/msm-soft-stone.jar',
      'resourcepacks/msm-hub.zip',
    ]);
    expect(opened.modpack?.overrides.map((file) => `${file.side}:${file.path}`)).toContain(
      'both:mods/msm-own-helper.jar',
    );
    const plain = await jobs.run({ type: 'open', path, name: 'pack.mrpack' });
    expect(plain).toMatchObject({ ok: false, kind: 'modpack' });
    if (!plain.ok) expect(plain.reason).toMatch(/Bring in a modpack… in the Modpack Studio\.$/);
    const data = await fileOf('data.zip', zipOf(madeUpDataPack()));
    const notOne = await jobs.run({ type: 'open', path: data, name: 'data.zip', modpack: true });
    expect(notOne).toMatchObject({ ok: false, kind: 'datapack' });
  });

  it('copies kept files byte for byte, archives as stored, and refuses a place outside kept/', async () => {
    const jobs = newJobs();
    const opened = await openModpack(jobs, await fileOf('pack.mrpack', madeUpPack()));
    const index = opened.modpack;
    if (index === undefined) throw new Error('no index');
    const target = join(temp, 'Pack');
    await mkdir(target);
    const files = index.overrides.map((file) => ({
      entry: file.entry,
      to: `kept/${file.side}/${file.path}`,
    }));
    const progress: number[] = [];
    const written = await jobs.run(
      { type: 'modpackKept', handle: opened.handle, target, files },
      (step) => progress.push(step.done),
    );
    expect(written).toHaveLength(index.overrides.length);
    const jar = overrides.both['mods/msm-own-helper.jar'] as Uint8Array;
    expect(
      new Uint8Array(await readFile(join(target, 'kept/both/mods/msm-own-helper.jar'))),
    ).toEqual(jar);
    expect(written.find((file) => file.to === 'kept/both/mods/msm-own-helper.jar')).toEqual({
      to: 'kept/both/mods/msm-own-helper.jar',
      sha512: sha512(jar),
      size: jar.byteLength,
    });
    expect(await readFile(join(target, 'kept/server/server.properties'), 'utf8')).toBe(
      overrides.server['server.properties'],
    );
    expect(progress.at(-1)).toBeGreaterThan(0);
    for (const to of ['kept/other/x.txt', 'kept/both/../x.txt', 'content/x.txt']) {
      await expect(
        jobs.run({
          type: 'modpackKept',
          handle: opened.handle,
          target,
          files: [{ entry: files[0]?.entry ?? '', to }],
        }),
      ).rejects.toThrow(/^[A-Z].*\.$/);
    }
    await expect(
      jobs.run({
        type: 'modpackKept',
        handle: opened.handle,
        target,
        files: [{ entry: 'overrides/not-there.txt', to: 'kept/both/x.txt' }],
      }),
    ).rejects.toThrow('The modpack has no file not-there.txt.');
  });
});

/** A Modrinth answer of JSON. */
function answerOf(json: unknown, status = 200): ModrinthAnswer {
  return {
    status,
    header: () => null,
    body: new TextEncoder().encode(JSON.stringify(json)),
  };
}

function service(
  options: {
    jobs?: BringInJobs;
    fetched?: string[];
    files?: Record<string, Uint8Array>;
    post?: (url: string, body: string) => Promise<ModrinthAnswer>;
  } = {},
): ModpackService {
  return createModpackService({
    settings: {
      modpackRoots: async () => roots,
      addModpackRoot: async (root) => {
        if (!roots.includes(root)) roots.push(root);
        return roots;
      },
      removeModpackRoot: async (root) => {
        roots = roots.filter((entry) => entry !== root);
        return roots;
      },
    },
    pickDirectory: async () => picks.shift() ?? null,
    writeFileAtomic,
    caseInsensitive: false,
    cacheDir: join(temp, 'downloads'),
    ...(options.jobs === undefined
      ? {}
      : {
          copyKept: (request) =>
            (options.jobs as BringInJobs).run({ type: 'modpackKept', ...request }),
        }),
    modrinthGet: async (url) =>
      answerOf(
        url.includes('/projects?')
          ? [
              {
                id: 'MsmMade1',
                title: 'MSM Soft Stone',
                license: { id: 'MIT', name: 'MIT License', url: null },
              },
            ]
          : {},
      ),
    modrinthPost:
      options.post ??
      (async () =>
        answerOf({
          ['a'.repeat(128)]: {
            id: 'MsmVers1',
            project_id: 'MsmMade1',
            version_number: '1.0.0',
            loaders: ['fabric'],
            game_versions: [GAME],
            files: [
              {
                url: 'https://cdn.modrinth.com/data/MsmMade1/versions/MsmVers1/msm-soft-stone.jar',
                filename: 'msm-soft-stone.jar',
                size: 1014,
                primary: true,
                hashes: { sha1: 'a'.repeat(40), sha512: 'a'.repeat(128) },
              },
            ],
          },
        })),
    fetchFile: async (url) => {
      options.fetched?.push(url);
      const bytes = options.files?.[url];
      if (bytes === undefined) throw new Error('not here');
      return bytes;
    },
  });
}

describe('the modpack service and a brought-in modpack', () => {
  it('finds mods by SHA-512 in one call with their titles and licences, and says a failure in words', async () => {
    const posted: string[] = [];
    const s = service({
      post: async (url, body) => {
        posted.push(url);
        return answerOf(
          JSON.parse(body).hashes.includes('a'.repeat(128))
            ? {
                ['a'.repeat(128)]: {
                  id: 'MsmVers1',
                  project_id: 'MsmMade1',
                  version_number: '1.0.0',
                  files: [
                    {
                      url: 'https://cdn.modrinth.com/data/MsmMade1/versions/MsmVers1/x.jar',
                      filename: 'x.jar',
                      size: 3,
                      hashes: { sha1: 'a'.repeat(40), sha512: 'a'.repeat(128) },
                    },
                  ],
                },
              }
            : {},
        );
      },
    });
    const answer = await s.findMods(['a'.repeat(128), 'b'.repeat(128)]);
    expect(answer).toEqual({
      ok: true,
      found: [
        {
          sha512: 'a'.repeat(128),
          projectId: 'MsmMade1',
          versionId: 'MsmVers1',
          title: 'MSM Soft Stone',
          versionNumber: '1.0.0',
          licence: { id: 'MIT', name: 'MIT License', url: null },
        },
      ],
    });
    expect(posted).toHaveLength(1);
    expect(await s.findMods([])).toEqual({ ok: true, found: [] });
    const down = service({ post: async () => answerOf({}, 503) });
    const failed = await down.findMods(['a'.repeat(128)]);
    expect(failed).toMatchObject({ ok: false, code: 'unreachable' });
  });

  it('downloads from the allowed hosts only, checked by SHA-512, once', async () => {
    const fetched: string[] = [];
    const github = githubFile.downloads[0] as string;
    const s = service({
      fetched,
      files: { [github]: GITHUB, 'https://raw.githubusercontent.com/msm-made-up/x': text('x') },
    });
    const results = await s.downloadFiles([
      { name: 'msm-hub.zip', urls: [github], sha512: sha512(GITHUB), size: GITHUB.byteLength },
      {
        name: 'elsewhere.jar',
        urls: ['https://msm-made-up.invalid/elsewhere.jar'],
        sha512: 'c'.repeat(128),
        size: 1,
      },
      {
        name: 'wrong.txt',
        urls: ['https://raw.githubusercontent.com/msm-made-up/x'],
        sha512: 'd'.repeat(128),
        size: 1,
      },
    ]);
    expect(results).toEqual([
      { sha512: sha512(GITHUB), ok: true },
      {
        sha512: 'c'.repeat(128),
        ok: false,
        message:
          'elsewhere.jar is not on a site modpacks may download from, so MCSuperMods leaves it out.',
      },
      {
        sha512: 'd'.repeat(128),
        ok: false,
        message:
          'The download of wrong.txt is not the file the modpack names, so MCSuperMods leaves it out.',
      },
    ]);
    expect(fetched).toEqual([github, 'https://raw.githubusercontent.com/msm-made-up/x']);
    await s.downloadFiles([
      { name: 'msm-hub.zip', urls: [github], sha512: sha512(GITHUB), size: GITHUB.byteLength },
    ]);
    expect(fetched).toHaveLength(2);
  });

  it('writes the new modpack: its mods, its kept files from the pack and the downloads, remembered', async () => {
    const jobs = newJobs();
    const opened = await openModpack(jobs, await fileOf('pack.mrpack', madeUpPack()));
    const index = opened.modpack;
    if (index === undefined) throw new Error('no index');
    const github = githubFile.downloads[0] as string;
    const s = service({ jobs, files: { [github]: GITHUB } });
    await s.downloadFiles([
      { name: 'msm-hub.zip', urls: [github], sha512: sha512(GITHUB), size: GITHUB.byteLength },
    ]);
    const folder = join(temp, 'Soft stone pack');
    await mkdir(folder);
    picks.push(folder);
    const mod = {
      projectId: 'MsmMade1',
      versionId: 'MsmVers1',
      title: 'MSM Soft Stone',
      fileName: 'msm-soft-stone.jar',
      url: 'https://cdn.modrinth.com/data/MsmMade1/versions/MsmVers1/msm-soft-stone.jar',
      sha1: 'a'.repeat(40),
      sha512: 'a'.repeat(128),
      size: 1014,
      env: { client: 'required' as const, server: 'optional' as const },
    };
    const answer = await s.bringIn({
      handle: opened.handle,
      name: 'Soft stone pack',
      version: '1.0.0',
      targetId: 'mc-made-up',
      mods: [mod],
      kept: [
        ...index.overrides.map((file) => ({
          path: file.path,
          side: file.side,
          from: { type: 'pack' as const, entry: file.entry },
        })),
        {
          path: githubFile.path,
          side: 'server' as const,
          from: { type: 'download' as const, sha512: sha512(GITHUB) },
        },
      ],
    });
    if (!answer.ok) throw new Error(answer.reason);
    expect(roots).toEqual([folder]);
    expect(answer.files).toBe(index.overrides.length + 1);
    const modpack = parseModpack(await readFile(join(folder, 'msm.modpack.json'), 'utf8'));
    expect(modpack.mods).toEqual([mod]);
    expect(modpack.kept?.map((file) => `${file.side}:${file.path}`)).toEqual(
      [...index.overrides, { path: githubFile.path, side: 'server' as const }]
        .sort(compareModpackKeptFiles)
        .map((file) => `${file.side}:${file.path}`),
    );
    expect(await filesBelow(folder)).toContain('kept/server/resourcepacks/msm-hub.zip');
    // Read back, checked: every file, or the one asked.
    const all = await s.readKept(folder);
    expect(all).toHaveLength(index.overrides.length + 1);
    const [one] = await s.readKept(folder, [{ path: 'server.properties', side: 'server' }]);
    expect(new TextDecoder().decode(one?.data)).toBe(overrides.server['server.properties']);
    await writeFile(join(folder, 'kept/server/server.properties'), 'changed');
    await expect(s.readKept(folder)).rejects.toThrow(
      'server.properties, kept with this modpack, was changed outside MCSuperMods.',
    );
    await expect(s.readKept(join(temp, 'elsewhere'))).rejects.toThrow(
      'That modpack is not in the Modpacks list.',
    );
  });

  it('refuses a folder that is not empty, a cancelled pick and a bad place, writing nothing', async () => {
    const jobs = newJobs();
    const opened = await openModpack(jobs, await fileOf('pack.mrpack', madeUpPack()));
    const s = service({ jobs });
    const base = {
      handle: opened.handle,
      name: 'Pack',
      version: '1.0.0',
      targetId: 'mc-made-up',
      mods: [],
    };
    const bad = await s.bringIn({
      ...base,
      kept: [{ path: '../x', side: 'both', from: { type: 'pack', entry: 'overrides/x' } }],
    });
    expect(bad).toEqual({
      ok: false,
      cancelled: false,
      reason: 'A file of this modpack has a place MCSuperMods cannot use.',
    });
    expect(await s.bringIn({ ...base, kept: [] })).toEqual({
      ok: false,
      cancelled: true,
      reason: '',
    });
    const full = join(temp, 'full');
    await mkdir(full);
    await writeFile(join(full, 'theirs.txt'), 'theirs');
    picks.push(full);
    expect(await s.bringIn({ ...base, kept: [] })).toMatchObject({
      ok: false,
      reason: 'That folder is not empty. Choose an empty one.',
    });
    expect(await filesBelow(full)).toEqual(['theirs.txt']);
    expect(roots).toEqual([]);
  });
});
