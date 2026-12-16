/**
 * Bring in a modpack…'s review and its round trip (ADR 0151 R3; B1343): a made-up Modrinth
 * modpack with Modrinth mods, a GitHub file, a file from a host modpacks may not name, overrides
 * on every side and packs inside, reviewed in words; the refusals by Minecraft version and
 * loader; and the round trip across the packages (B1259's note): `@msm/interop`'s reader, the
 * review, main's writing of the modpack folder, then `@msm/exporters`' writer, whose index read
 * again equals the brought-in one once parsed, with the kept files byte for byte. MSM's own
 * made-up packs only; no network.
 */
import { createHash } from 'node:crypto';
import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import {
  type MrpackIndex,
  type MrpackPlanReady,
  openPackArchive,
  planModpackFromMrpack,
  readMrpackIndex,
} from '@msm/interop';
import { builtInTargets } from '@msm/targets';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import {
  MADE_UP_LOADER,
  type MadeUpFiles,
  type MadeUpMrpackFile,
  madeUpModrinthFile,
  madeUpMrpack,
  madeUpOverrides,
  rangeOf,
  zipOf,
} from '../../../packages/interop/test/helpers/made-up-packs';
import { createBringInJobs } from '../../src/main/bring-in/jobs';
import { createModpackService } from '../../src/main/platform/modpacks';
import { writeFileAtomic } from '../../src/main/platform/node-platform';
import {
  modpackBringInRequest,
  reviewModpack,
  sideOfEnv,
} from '../../src/renderer/src/modpacks/bring-in-modpack';
import { modpackMrpack } from '../../src/renderer/src/modpacks/build';
import { InvokeChannels, ipcContract } from '../../src/shared/ipc-contract';
import type { ModpackFoundMod } from '../../src/shared/modpack-bring-in';

const target = builtInTargets[0]?.target;
if (target === undefined) throw new Error('no target');
const targets = builtInTargets.map((bundle) => bundle.target);
const sha512 = (bytes: Uint8Array) => createHash('sha512').update(bytes).digest('hex');
const sha1 = (bytes: Uint8Array) => createHash('sha1').update(bytes).digest('hex');
const text = (value: string) => new TextEncoder().encode(value);

/** A made-up file of `bytes` from `url`. */
function fileFrom(path: string, url: string, bytes: Uint8Array, env?: Record<string, string>) {
  return {
    path,
    hashes: { sha1: sha1(bytes), sha512: sha512(bytes) },
    ...(env === undefined ? {} : { env }),
    downloads: [url],
    fileSize: bytes.byteLength,
  } satisfies MadeUpMrpackFile;
}

const STONE = madeUpModrinthFile('msm-soft-stone', 'a', { client: 'required', server: 'optional' });
const UNKNOWN = text('MSM made-up mod Modrinth does not know');
const UNKNOWN_URL =
  'https://cdn.modrinth.com/data/MsmMadeUx/versions/MsmVersx/msm-unknown-helper.jar';
const HUB = text('MSM made-up hub pack');
const HUB_URL = 'https://github.com/msm-made-up/hub/releases/download/v1/msm-hub.zip';
const files: MadeUpMrpackFile[] = [
  STONE,
  fileFrom('mods/msm-unknown-helper.jar', UNKNOWN_URL, UNKNOWN),
  fileFrom('resourcepacks/msm-hub.zip', HUB_URL, HUB, {
    client: 'required',
    server: 'unsupported',
  }),
  fileFrom('mods/msm-elsewhere.jar', 'https://msm-made-up.invalid/msm-elsewhere.jar', HUB),
];
const overrides = madeUpOverrides();
const found: ModpackFoundMod[] = [
  {
    sha512: 'a'.repeat(128),
    projectId: 'MsmMade1',
    versionId: 'MsmVers1',
    title: 'MSM Soft Stone',
    versionNumber: '1.0.0',
    licence: { id: 'MIT', name: '', url: null },
  },
];

function packOf(dependencies: Record<string, string>, more: MadeUpMrpackFile[] = files) {
  return zipOf(madeUpMrpack({ index: { dependencies }, files: more, overrides }));
}

async function indexOf(bytes: Uint8Array): Promise<MrpackIndex> {
  return readMrpackIndex(await openPackArchive(rangeOf(bytes), bytes.byteLength));
}

function ready(index: MrpackIndex): MrpackPlanReady {
  const plan = planModpackFromMrpack(index, targets);
  if (!plan.ok) throw new Error(plan.sentence);
  return plan;
}

let temp: string;
beforeEach(async () => {
  temp = await mkdtemp(join(tmpdir(), 'msm-modpack-review-'));
});
afterEach(async () => {
  await rm(temp, { recursive: true, force: true });
});

describe('the review of a modpack', () => {
  it('pins the mods Modrinth knows, downloads the rest, leaves out other hosts and keeps the overrides', async () => {
    const index = await indexOf(
      packOf({ minecraft: target.mcVersion, 'fabric-loader': MADE_UP_LOADER }),
    );
    const review = reviewModpack(index, ready(index), found);
    expect(review.targetId).toBe(target.id);
    expect(review.madeFor).toBe(
      `Made for Minecraft ${target.mcVersion} with Fabric Loader ${MADE_UP_LOADER}.`,
    );
    expect(review.mods.map((entry) => entry.mod)).toEqual([
      {
        projectId: 'MsmMade1',
        versionId: 'MsmVers1',
        title: 'MSM Soft Stone',
        fileName: 'msm-soft-stone.jar',
        url: STONE.downloads?.[0],
        sha1: 'a'.repeat(40),
        sha512: 'a'.repeat(128),
        size: STONE.fileSize,
        env: { client: 'required', server: 'optional' },
      },
    ]);
    expect(review.mods[0]?.licence).toMatchObject({ family: 'open', name: 'MIT' });
    expect(review.downloads.map((entry) => [entry.name, entry.side, entry.hosts])).toEqual([
      ['msm-unknown-helper.jar', 'both', ['cdn.modrinth.com']],
      ['msm-hub.zip', 'client', ['github.com']],
    ]);
    expect(review.leftOut.map((entry) => entry.sentence)).toEqual([
      'msm-elsewhere.jar comes from msm-made-up.invalid, which modpacks may not download from, so MSM leaves it out.',
    ]);
    expect(review.keptBySide).toEqual({
      both: Object.keys(overrides.both).length,
      client: Object.keys(overrides.client).length,
      server: Object.keys(overrides.server).length,
    });
    expect(review.packs.map((pack) => `${pack.side}:${pack.kind}:${pack.path}`).sort()).toEqual([
      'both:datapack:datapacks/msm-made-up-data.zip',
      'both:resourcepack:resourcepacks/MSM looks',
      'client:resourcepack:resourcepacks/msm-made-up-looks.zip',
      'server:datapack:saves/world/datapacks/msm-world-data',
    ]);
    // Before Modrinth answers (or when it cannot), Modrinth's jars are downloads to keep.
    expect(reviewModpack(index, ready(index), null).downloads).toHaveLength(3);
  });

  it('leaves a download out for an override at its place', async () => {
    const both: MadeUpFiles = { 'mods/msm-unknown-helper.jar': UNKNOWN };
    const bytes = zipOf(
      madeUpMrpack({
        index: { dependencies: { minecraft: target.mcVersion } },
        files,
        overrides: { both },
      }),
    );
    const index = await indexOf(bytes);
    const review = reviewModpack(index, ready(index), found);
    expect(review.madeFor).toBe(
      `Made for Minecraft ${target.mcVersion}; it names no loader, so it comes in with Fabric.`,
    );
    expect(review.downloads.map((entry) => entry.name)).toEqual(['msm-hub.zip']);
    expect(review.leftOut[0]?.sentence).toBe(
      'msm-unknown-helper.jar is also among the modpack’s own files, which are kept in its place.',
    );
  });

  it('refuses another Minecraft version and another loader, naming them', async () => {
    const other = await indexOf(packOf({ minecraft: 'msm-made-up-9', 'fabric-loader': '1' }));
    const versions = targets.map((entry) => entry.mcVersion);
    const otherPlan = planModpackFromMrpack(other, targets);
    expect(otherPlan.ok).toBe(false);
    if (!otherPlan.ok) {
      expect(otherPlan.sentence).toContain('This modpack is for Minecraft msm-made-up-9');
      for (const version of versions) expect(otherPlan.sentence).toContain(version);
    }
    const forge = await indexOf(packOf({ minecraft: target.mcVersion, forge: '1' }));
    const forgePlan = planModpackFromMrpack(forge, targets);
    expect(forgePlan).toMatchObject({ ok: false, loaders: ['Forge'] });
    if (!forgePlan.ok) {
      // The loaders MSM makes modpacks for follow the targets' facts (B1406): NeoForge too when a
      // version has it.
      const ours = targets.some((entry) => entry.neoforge !== undefined)
        ? 'Fabric and NeoForge'
        : 'Fabric';
      expect(forgePlan.sentence).toBe(
        `This modpack is made for Forge, and MSM makes modpacks for ${ours} only. MSM cannot bring it in.`,
      );
    }
  });

  it('brings a NeoForge modpack in on NeoForge with its own build (ADR 0159 D7)', async () => {
    const neo = targets.find((entry) => entry.neoforge !== undefined);
    if (neo === undefined) throw new Error('No version with NeoForge');
    const build = '99.0.1-beta';
    const index = await indexOf(packOf({ minecraft: neo.mcVersion, neoforge: build }));
    const review = reviewModpack(index, ready(index), found);
    expect(review.targetId).toBe(neo.id);
    expect(review.madeFor).toBe(`Made for Minecraft ${neo.mcVersion} with NeoForge ${build}.`);
    expect(review).toMatchObject({ loader: 'neoforge', neoforge: build, fabricLoader: null });
    expect(review.mods.map((entry) => entry.mod.fileName)).toEqual(['msm-soft-stone.jar']);
    const request = modpackBringInRequest(review, 'handle-1', new Set());
    expect(request).toMatchObject({ loader: 'neoforge', neoforge: build, targetId: neo.id });
    expect(request).not.toHaveProperty('fabricLoader');
    // A Fabric pack's request names no NeoForge.
    const fabric = await indexOf(
      packOf({ minecraft: neo.mcVersion, 'fabric-loader': MADE_UP_LOADER }),
    );
    const fabricRequest = modpackBringInRequest(
      reviewModpack(fabric, ready(fabric), found),
      'handle-2',
      new Set(),
    );
    expect(fabricRequest).not.toHaveProperty('loader');
    expect(fabricRequest).not.toHaveProperty('neoforge');
  });

  it('keeps a download on the side its env says', () => {
    expect(sideOfEnv({ client: 'unsupported', server: 'required' })).toBe('server');
    expect(sideOfEnv({ client: 'required', server: 'unsupported' })).toBe('client');
    expect(sideOfEnv({ client: 'optional', server: 'unknown' })).toBe('both');
  });

  it('reads and reviews a modpack of 300 files and 300 overrides within two seconds', async () => {
    const many: MadeUpMrpackFile[] = Array.from({ length: 300 }, (_, at) => {
      const bytes = text(`MSM made-up mod ${at}`);
      return fileFrom(
        `mods/msm-made-up-${at}.jar`,
        `https://cdn.modrinth.com/data/MsmMade${at % 10}/versions/MsmVers${at % 10}/msm-${at}.jar`,
        bytes,
      );
    });
    const both: MadeUpFiles = {};
    for (let at = 0; at < 300; at += 1) both[`config/msm-${at}.toml`] = `value = ${at}\n`;
    const bytes = zipOf(
      madeUpMrpack({
        index: { dependencies: { minecraft: target.mcVersion } },
        files: many,
        overrides: { both },
      }),
    );
    const started = performance.now();
    const index = await indexOf(bytes);
    const review = reviewModpack(index, ready(index), []);
    const took = performance.now() - started;
    expect(review.downloads).toHaveLength(300);
    expect(review.kept).toHaveLength(300);
    expect(took).toBeLessThan(2000);
  });
});

describe('the round trip: reader, review, the modpack folder, the writer', () => {
  it('exports an index equal once parsed to the brought-in one, with its kept files byte for byte', async () => {
    const bytes = packOf({ minecraft: target.mcVersion, 'fabric-loader': MADE_UP_LOADER });
    const path = join(temp, 'pack.mrpack');
    await writeFile(path, bytes);
    const jobs = createBringInJobs();
    try {
      const opened = await jobs.run({ type: 'open', path, name: 'pack.mrpack', modpack: true });
      if (!opened.ok || opened.opened.modpack === undefined) throw new Error('not opened');
      const index = opened.opened.modpack;
      const review = reviewModpack(index, ready(index), found);
      let roots: string[] = [];
      const folder = join(temp, 'Brought in');
      await mkdir(folder);
      const service = createModpackService({
        settings: {
          modpackRoots: async () => roots,
          addModpackRoot: async (root) => {
            roots = [...roots, root];
            return roots;
          },
          removeModpackRoot: async () => roots,
        },
        pickDirectory: async () => folder,
        writeFileAtomic,
        caseInsensitive: false,
        cacheDir: join(temp, 'downloads'),
        copyKept: (request) => jobs.run({ type: 'modpackKept', ...request }),
        fetchFile: async (url) => {
          if (url === HUB_URL) return HUB;
          if (url === UNKNOWN_URL) return UNKNOWN;
          throw new Error('not here');
        },
      });
      const downloaded = await service.downloadFiles(review.downloads.map((entry) => entry.file));
      expect(downloaded.every((entry) => entry.ok)).toBe(true);
      const answer = await service.bringIn(
        modpackBringInRequest(
          review,
          opened.opened.handle,
          new Set(downloaded.map((entry) => entry.sha512)),
        ),
      );
      if (!answer.ok) throw new Error(answer.reason);
      const kept = await service.readKept(folder);
      const out = modpackMrpack(answer.view.modpack, target, [], kept);
      const again = await indexOf(out.data);

      // The Modrinth mod comes back as it was, beside the Fabric API every MSM modpack lists.
      const apiFile = target.fabric?.apiModrinth?.fileName;
      expect(again.files.map((file) => file.path)).toEqual([
        `mods/${apiFile}`,
        'mods/msm-soft-stone.jar',
      ]);
      expect(again.files[1]).toEqual(index.files[0]);
      // The name, version, summary and Minecraft as read; the made-up pack's loader is older
      // than the target's, so the export names the target's (ADR 0151 F19, B1351).
      expect({ ...again, files: [], overrides: [], found: [], loaders: [] }).toEqual({
        ...index,
        files: [],
        overrides: [],
        found: [],
        loaders: [],
      });
      expect(again.loaders).toEqual([{ id: 'fabric-loader', version: target.fabric?.loader }]);
      // Every override comes back at its place and side; the downloads are kept as overrides.
      const place = (file: { path: string; side: string }) => `${file.side}:${file.path}`;
      expect(again.overrides.map(place).sort()).toEqual(
        [
          ...index.overrides.map(place),
          'both:mods/msm-unknown-helper.jar',
          'client:resourcepacks/msm-hub.zip',
        ].sort(),
      );
      const original = await openPackArchive(rangeOf(bytes), bytes.byteLength);
      const exported = await openPackArchive(rangeOf(out.data), out.data.byteLength);
      for (const file of index.overrides) {
        const back = again.overrides.find((one) => place(one) === place(file));
        expect(back, place(file)).toBeDefined();
        // Archives are never opened here; their bytes are checked by SHA-512 below.
        if (back === undefined || file.nested) continue;
        expect(await exported.read(back.entry)).toEqual(await original.read(file.entry));
      }
      // An archive kept as it is comes back with the same bytes (its SHA-512 in the modpack file).
      const jar = overrides.both['mods/msm-own-helper.jar'] as Uint8Array;
      expect(
        answer.view.modpack.kept?.find((file) => file.path === 'mods/msm-own-helper.jar')?.sha512,
      ).toBe(sha512(jar));
      expect(kept.find((file) => file.path === 'mods/msm-own-helper.jar')?.data).toEqual(jar);
    } finally {
      await jobs.closeAll();
    }
  });
});

describe('a brought-in NeoForge modpack, end to end (ADR 0159 D7, B1414)', () => {
  it("crosses the channel to main, which keeps its loader and its own build in the modpack's view and file", async () => {
    const neo = targets.find((entry) => entry.neoforge !== undefined);
    if (neo === undefined) throw new Error('No version with NeoForge');
    const build = '99.0.1-beta';
    const bytes = packOf({ minecraft: neo.mcVersion, neoforge: build }, [STONE]);
    const path = join(temp, 'neo.mrpack');
    await writeFile(path, bytes);
    const jobs = createBringInJobs();
    try {
      const opened = await jobs.run({ type: 'open', path, name: 'neo.mrpack', modpack: true });
      if (!opened.ok || opened.opened.modpack === undefined) throw new Error('not opened');
      const index = opened.opened.modpack;
      const review = reviewModpack(index, ready(index), found);
      const folder = join(temp, 'Neo brought in');
      await mkdir(folder);
      const service = createModpackService({
        settings: {
          modpackRoots: async () => [folder],
          addModpackRoot: async () => [folder],
          removeModpackRoot: async () => [folder],
        },
        pickDirectory: async () => folder,
        writeFileAtomic,
        caseInsensitive: false,
        cacheDir: join(temp, 'downloads'),
        copyKept: (request) => jobs.run({ type: 'modpackKept', ...request }),
      });
      const request = modpackBringInRequest(review, opened.opened.handle, new Set());
      const channel = ipcContract[InvokeChannels.modpacksBringIn];
      expect(channel.request.parse(request)).toEqual(request);
      const answer = await service.bringIn(request);
      if (!answer.ok) throw new Error(answer.reason);
      expect(channel.response.parse(answer)).toEqual(answer);
      expect(answer.view.modpack).toMatchObject({
        loader: 'neoforge',
        neoforge: build,
        targetId: neo.id,
      });
      const file = JSON.parse(await readFile(join(folder, 'msm.modpack.json'), 'utf8'));
      expect(file).toMatchObject({ loader: 'neoforge', neoforge: build });
      expect(file).not.toHaveProperty('fabricLoader');
    } finally {
      await jobs.closeAll();
    }
  });
});

describe("the modpack's own Fabric Loader (ADR 0151 F19, B1351)", () => {
  /** Brings a made-up pack naming `loader` in through main's service, then exports it. */
  const bringInAndExport = async (loader: string) => {
    const bytes = packOf({ minecraft: target.mcVersion, 'fabric-loader': loader }, [STONE]);
    const path = join(temp, 'pack.mrpack');
    await writeFile(path, bytes);
    const jobs = createBringInJobs();
    try {
      const opened = await jobs.run({ type: 'open', path, name: 'pack.mrpack', modpack: true });
      if (!opened.ok || opened.opened.modpack === undefined) throw new Error('not opened');
      const index = opened.opened.modpack;
      const review = reviewModpack(index, ready(index), found);
      const folder = join(temp, 'Brought in');
      await mkdir(folder);
      const service = createModpackService({
        settings: {
          modpackRoots: async () => [folder],
          addModpackRoot: async () => [folder],
          removeModpackRoot: async () => [folder],
        },
        pickDirectory: async () => folder,
        writeFileAtomic,
        caseInsensitive: false,
        cacheDir: join(temp, 'downloads'),
        copyKept: (request) => jobs.run({ type: 'modpackKept', ...request }),
      });
      const request = modpackBringInRequest(review, opened.opened.handle, new Set());
      const channel = ipcContract[InvokeChannels.modpacksBringIn];
      expect(channel.request.parse(request)).toEqual(request);
      const answer = await service.bringIn(request);
      if (!answer.ok) throw new Error(answer.reason);
      // The view, with the loader in its modpack, crosses the channel as it is.
      expect(channel.response.parse(answer)).toEqual(answer);
      const out = modpackMrpack(answer.view.modpack, target, [], await service.readKept(folder));
      const file = JSON.parse(await readFile(join(folder, 'msm.modpack.json'), 'utf8'));
      return { request, file, out, again: await indexOf(out.data) };
    } finally {
      await jobs.closeAll();
    }
  };

  it('keeps a newer loader in the modpack file and names it in the export, with no line', async () => {
    const { request, file, out, again } = await bringInAndExport('99.0.0');
    expect(request.fabricLoader).toBe('99.0.0');
    expect(file.fabricLoader).toBe('99.0.0');
    expect(again.loaders).toEqual([{ id: 'fabric-loader', version: '99.0.0' }]);
    expect(out.loaderLine).toBeNull();
  });

  it("names the target's loader for an older one, and says so in one line", async () => {
    const own = target.fabric?.loader;
    const { file, out, again } = await bringInAndExport(MADE_UP_LOADER);
    expect(file.fabricLoader).toBe(MADE_UP_LOADER);
    expect(again.loaders).toEqual([{ id: 'fabric-loader', version: own }]);
    expect(out.loaderLine).toBe(
      `The modpack came with Fabric Loader ${MADE_UP_LOADER}, older than the ${own} MCSuperMods uses for Minecraft ${target.mcVersion}, so the file asks for ${own}.`,
    );
  });

  it('keeps an equal loader as the pack named it', async () => {
    const own = target.fabric?.loader ?? '';
    const { again, out } = await bringInAndExport(own);
    expect(again.loaders).toEqual([{ id: 'fabric-loader', version: own }]);
    expect(out.loaderLine).toBeNull();
  });

  it('keeps no loader the pack names in a form MSM cannot compare', async () => {
    const { request, file, again, out } = await bringInAndExport('latest');
    expect(request.fabricLoader).toBe('latest');
    expect(file).not.toHaveProperty('fabricLoader');
    expect(again.loaders).toEqual([{ id: 'fabric-loader', version: target.fabric?.loader }]);
    expect(out.loaderLine).toBeNull();
  });
});
