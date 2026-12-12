/**
 * Bring in a pack or mod's main side (ADR 0151 D2, D7, D10; B1240): the pack reader's jobs over
 * MSM's own made-up packs and mods (B1238's helpers), run through the same port the utility
 * process serves, and the service over a process run in place. No pack of anyone else's.
 */
import { createHash } from 'node:crypto';
import { mkdir, mkdtemp, readdir, readFile, rm, symlink, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { strToU8 } from 'fflate';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import {
  inFolder,
  jsonText,
  madeUpDataPack,
  madeUpFabricMod,
  madeUpResourcePack,
  zipOf,
} from '../../packages/interop/test/helpers/made-up-packs';
import { zip64Of } from '../../packages/interop/test/helpers/zip64';
import { type BringInJobs, createBringInJobs } from '../src/main/bring-in/jobs';
import type { BringInJobProgress, FromBringIn } from '../src/main/bring-in/protocol';
import { type BringInPort, serveBringIn } from '../src/main/bring-in/serve';
import {
  type BringInChild,
  type BringInService,
  createBringInClient,
  createBringInService,
  PROCESS_ENDED,
} from '../src/main/platform/bring-in';
import { createLazyBringInService } from '../src/main/platform/bring-in-lazy';
import {
  BRING_IN_ANSWER_MAX_BYTES,
  type BringInOpened,
  type BringInWriteAnswer,
} from '../src/shared/bring-in';
import { bringInContract } from '../src/shared/bring-in-contract';

let temp: string;
/** Every set of jobs a test made, so their open files are closed after it. */
const made: BringInJobs[] = [];

function newJobs(options: Parameters<typeof createBringInJobs>[0] = {}): BringInJobs {
  const jobs = createBringInJobs(options);
  made.push(jobs);
  return jobs;
}

beforeEach(async () => {
  temp = await mkdtemp(join(tmpdir(), 'msm-bring-in-'));
});

afterEach(async () => {
  for (const jobs of made.splice(0)) await jobs.closeAll();
  await rm(temp, { recursive: true, force: true });
});

async function fileOf(name: string, bytes: Uint8Array): Promise<string> {
  const path = join(temp, name);
  await writeFile(path, bytes);
  return path;
}

async function opened(
  jobs: BringInJobs,
  path: string,
  name = 'made-up.zip',
  progress?: (p: BringInJobProgress) => void,
): Promise<BringInOpened> {
  const answer = await jobs.run({ type: 'open', path, name }, progress);
  if (!answer.ok) throw new Error(`expected an opened pack, got: ${answer.reason}`);
  return answer.opened;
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

const PROJECT = { path: 'msm.project.json', text: '{\n  "name": "Made-up pack"\n}\n' };

describe('the open job', () => {
  it('names a data pack, reads its pack.mcmeta, lists its files with their kinds, and hashes the file', async () => {
    const bytes = zipOf({ ...madeUpDataPack(), 'README.txt': 'MSM made-up notes' });
    const path = await fileOf('pack.zip', bytes);
    const steps: BringInJobProgress[] = [];
    const pack = await opened(newJobs(), path, 'pack.zip', (p) => steps.push(p));
    expect(pack.identity.kind).toBe('datapack');
    expect(pack.source).toBe('archive');
    expect(pack.fileBytes).toBe(bytes.byteLength);
    expect(pack.sha512).toBe(createHash('sha512').update(bytes).digest('hex'));
    expect(pack.sha1).toBe(createHash('sha1').update(bytes).digest('hex'));
    expect(pack.packMeta?.ok).toBe(true);
    expect(pack.mod).toBeNull();
    expect(pack.originalKeepable).toBe(true);
    const kinds = Object.fromEntries(pack.entries.map((entry) => [entry.path, entry.kind]));
    expect(kinds).toEqual({
      'pack.mcmeta': 'mcmeta',
      'data/msm_made_up/recipe/plank_cake.json': 'json',
      'data/msm_made_up/tags/item/soft_things.json': 'json',
      'data/msm_made_up/function/hello.mcfunction': 'function',
      'README.txt': 'text',
    });
    expect(steps.at(-1)).toEqual({
      step: 'reading',
      done: bytes.byteLength,
      total: bytes.byteLength,
    });
  });

  it('finds a pack inside one folder and lists the junk beside it', async () => {
    const bytes = zipOf({
      ...inFolder('Made-up Looks', madeUpResourcePack()),
      '__MACOSX/Made-up Looks/._pack.mcmeta': 'junk',
      'Made-up Looks/.DS_Store': 'junk',
    });
    const pack = await opened(newJobs(), await fileOf('looks.zip', bytes));
    expect(pack.identity.kind).toBe('resourcepack');
    expect(pack.rootPrefix).toBe('Made-up Looks/');
    expect(pack.entries.map((entry) => entry.path)).toContain('pack.png');
    expect(pack.junk.map((entry) => entry.path).sort()).toEqual([
      'Made-up Looks/.DS_Store',
      '__MACOSX/Made-up Looks/._pack.mcmeta',
    ]);
  });

  it("names a Fabric mod's Mixin targets from its class files and lists a nested jar unopened", async () => {
    const pack = await opened(
      newJobs(),
      await fileOf('mod.jar', zipOf(madeUpFabricMod())),
      'mod.jar',
    );
    expect(pack.identity.kind).toBe('fabric-mod');
    expect(pack.mod?.meta[0]?.id).toBe('msm_made_up');
    const config = pack.mod?.mixins.find((entry) => entry.config === 'msm_made_up.mixins.json');
    expect(config?.classes).toEqual([
      {
        name: 'SoftStoneMixin',
        side: 'both',
        targets: ['msm.made_up.target.Stone', 'msm.made_up.target.Stone$Inner'],
      },
      // Named by the configuration, with no class file in the jar.
      { name: 'SoftScreenMixin', side: 'client', targets: null },
    ]);
    const client = pack.mod?.mixins.find((entry) => entry.config.includes('client'));
    expect(client?.unreadable).toBe(true);
    expect(pack.entries.find((entry) => entry.path.endsWith('msm-library.jar'))).toMatchObject({
      nested: true,
      kind: 'archive',
    });
  });

  it('opens a folder pack, with no hash and no original to keep', async () => {
    const folder = join(temp, 'Made-up folder pack');
    for (const [path, text] of Object.entries(madeUpDataPack())) {
      await mkdir(join(folder, path, '..'), { recursive: true });
      await writeFile(join(folder, path), text);
    }
    const pack = await opened(newJobs(), folder, 'Made-up folder pack');
    expect(pack.source).toBe('folder');
    expect(pack.sha512).toBeNull();
    expect(pack.fileBytes).toBeNull();
    expect(pack.originalKeepable).toBe(false);
    expect(pack.entries).toHaveLength(4);
  });

  it('opens a Zip64 pack (B1237: one of the ten largest real packs is Zip64)', async () => {
    const files = Object.entries(madeUpDataPack()).map(([name, text]) => ({
      name,
      data: strToU8(text as string),
    }));
    const pack = await opened(newJobs(), await fileOf('big.zip', zip64Of(files)));
    expect(pack.identity.kind).toBe('datapack');
    expect(pack.entries).toHaveLength(4);
  });

  // A Bedrock pack opens since B1260 (ADR 0151 R4): `test/bring-in/bedrock/jobs.test.ts`.
  it('refuses a modpack, a world and nothing known, each in one sentence', async () => {
    const jobs = newJobs();
    const cases: [Record<string, string>, string][] = [
      [{ 'modrinth.index.json': jsonText({ formatVersion: 1 }) }, 'modpack'],
      [{ 'level.dat': 'MSM made-up level', 'region/r.0.0.mca': 'x' }, 'world'],
      [{ 'notes.txt': 'MSM made-up words' }, 'unknown'],
    ];
    for (const [files, kind] of cases) {
      const answer = await jobs.run({
        type: 'open',
        path: await fileOf(`${kind}.zip`, zipOf(files)),
        name: `${kind}.zip`,
      });
      expect(answer.ok, kind).toBe(false);
      if (answer.ok) continue;
      expect(answer.kind).toBe(kind);
      expect(answer.reason).toMatch(/^[A-Z].*\.$/);
    }
    expect(jobs.handles()).toEqual([]);
  });

  it('names a refused modpack’s file for the Modpack Studio, and no other refusal’s (B1353)', async () => {
    const jobs = newJobs();
    const modpack = await fileOf('pack.mrpack', zipOf({ 'modrinth.index.json': jsonText({}) }));
    const world = await fileOf('world.zip', zipOf({ 'level.dat': 'MSM made-up level' }));
    const pack = await jobs.run({ type: 'open', path: modpack, name: 'pack.mrpack' });
    const other = await jobs.run({ type: 'open', path: world, name: 'world.zip' });
    expect(pack).toMatchObject({ ok: false, kind: 'modpack', path: modpack });
    expect(other).toMatchObject({ ok: false, kind: 'world' });
    expect('path' in other).toBe(false);
    // The answer as the window gets it passes the channel's contract.
    const answer = { ...pack, cancelled: false };
    expect(bringInContract.open.response.safeParse(answer).success).toBe(true);
  });

  it("refuses what is not a zip, and a pack over D2's limits", async () => {
    const jobs = newJobs();
    const notZip = await jobs.run({
      type: 'open',
      path: await fileOf(
        'words.zip',
        strToU8('MSM made-up words, long enough to look like a file.'),
      ),
      name: 'words.zip',
    });
    expect(notZip).toMatchObject({
      ok: false,
      reason: 'This file is not a zip or jar MSM can open.',
    });
    const limited = newJobs({ limits: { maxEntries: 2 } });
    const many = await limited.run({
      type: 'open',
      path: await fileOf('many.zip', zipOf(madeUpDataPack())),
      name: 'many.zip',
    });
    expect(many.ok).toBe(false);
    if (!many.ok) expect(many.reason).toMatch(/more than 2 files/);
  });
});

describe('the read job', () => {
  it('answers files by their path below the root, refusing code, archives and unknown files', async () => {
    const jobs = newJobs();
    const pack = await opened(jobs, await fileOf('mod.jar', zipOf(madeUpFabricMod())));
    const answers = await jobs.run({
      type: 'read',
      handle: pack.handle,
      files: [
        { path: 'assets/msm_made_up/lang/en_gb.json' },
        { path: 'msm/made_up/MadeUpMod.class' },
        { path: 'META-INF/jars/msm-library.jar' },
        { path: 'nothing/here.json' },
      ],
    });
    expect(answers[0]).toMatchObject({ ok: true, from: 0 });
    expect(answers.slice(1).map((answer) => (answer.ok ? 'ok' : answer.reason))).toEqual([
      'not-allowed',
      'not-allowed',
      'not-found',
    ]);
  });

  it('gives a file larger than one answer in parts, and asks for the next file later', async () => {
    const big = new Uint8Array(BRING_IN_ANSWER_MAX_BYTES + 1000).fill(7);
    const jobs = newJobs();
    const pack = await opened(
      jobs,
      await fileOf(
        'large.zip',
        zipOf({ ...madeUpResourcePack(), 'assets/msm_made_up/sounds/long.ogg': big }),
      ),
    );
    const first = await jobs.run({
      type: 'read',
      handle: pack.handle,
      files: [{ path: 'assets/msm_made_up/sounds/long.ogg' }, { path: 'pack.mcmeta' }],
    });
    expect(first[0]).toMatchObject({ ok: true, from: 0, size: big.byteLength });
    expect(first[0]?.ok === true && first[0].bytes.byteLength).toBe(BRING_IN_ANSWER_MAX_BYTES);
    expect(first[1]).toMatchObject({ ok: false, reason: 'later' });
    const rest = await jobs.run({
      type: 'read',
      handle: pack.handle,
      files: [
        { path: 'assets/msm_made_up/sounds/long.ogg', from: BRING_IN_ANSWER_MAX_BYTES },
        { path: 'pack.mcmeta' },
      ],
    });
    expect(rest[0]?.ok === true && rest[0].bytes.byteLength).toBe(1000);
    expect(rest[1]?.ok).toBe(true);
  });

  it('closes a pack, after which reading it is refused in one sentence', async () => {
    const jobs = newJobs();
    const pack = await opened(jobs, await fileOf('pack.zip', zipOf(madeUpDataPack())));
    await jobs.run({ type: 'close', handle: pack.handle });
    await expect(
      jobs.run({ type: 'read', handle: pack.handle, files: [{ path: 'pack.mcmeta' }] }),
    ).rejects.toThrow('This pack is no longer open. Open it again.');
  });
});

describe('the write job', () => {
  async function packAndPlan(): Promise<{ jobs: BringInJobs; pack: BringInOpened; path: string }> {
    const bytes = zipOf(inFolder('Looks', { ...madeUpResourcePack(), ...madeUpDataPack() }));
    const path = await fileOf('looks.zip', bytes);
    const jobs = newJobs();
    return { jobs, pack: await opened(jobs, path, 'looks.zip'), path };
  }

  it('writes the plan, copies assets from the pack and keeps the original, nothing outside the folder', async () => {
    const { jobs, pack, path } = await packAndPlan();
    const parent = join(temp, 'mods');
    await mkdir(parent);
    const steps: BringInJobProgress[] = [];
    const answer = await jobs.run(
      {
        type: 'write',
        handle: pack.handle,
        target: join(parent, 'Looks'),
        files: [
          PROJECT,
          { path: 'content/msm_made_up/recipe/plank_cake.json', text: '{"type":"x"}\n' },
        ],
        copies: [
          {
            from: 'assets/msm_made_up/textures/block/soft_stone.png',
            to: 'assets/msm_made_up/textures/block/soft_stone.png',
          },
          { from: 'pack.png', to: 'assets/msm_made_up/pack.png' },
        ],
        original: { path, name: 'looks.zip' },
      },
      (progress) => steps.push(progress),
    );
    expect(answer).toMatchObject({ ok: true, files: 2, copied: 2, original: 'kept' });
    expect(await readdir(parent)).toEqual(['Looks']);
    expect(await filesBelow(join(parent, 'Looks'))).toEqual([
      'assets/msm_made_up/pack.png',
      'assets/msm_made_up/textures/block/soft_stone.png',
      'content/msm_made_up/recipe/plank_cake.json',
      'msm.project.json',
      'original/looks.zip',
    ]);
    expect(await readFile(join(parent, 'Looks', 'original', 'looks.zip'))).toEqual(
      await readFile(path),
    );
    const png = madeUpResourcePack()['pack.png'] as Uint8Array;
    expect(
      new Uint8Array(await readFile(join(parent, 'Looks', 'assets/msm_made_up/pack.png'))),
    ).toEqual(png);
    const last = steps.at(-1);
    expect(last?.step).toBe('copying');
    expect(last?.done).toBe(last?.total);
  });

  it('refuses hostile and misplaced paths before writing anything', async () => {
    const { jobs, pack } = await packAndPlan();
    const parent = join(temp, 'mods');
    await mkdir(parent);
    const write = (
      files: { path: string; text: string }[],
      copies: { from: string; to: string }[],
    ): Promise<BringInWriteAnswer> =>
      jobs.run({
        type: 'write',
        handle: pack.handle,
        target: join(parent, 'Looks'),
        files,
        copies,
        original: null,
      });
    const png = 'assets/msm_made_up/textures/block/soft_stone.png';
    const refusals = [
      await write([PROJECT], [{ from: png, to: '../escape.png' }]),
      await write([PROJECT], [{ from: png, to: 'assets/../../escape.png' }]),
      await write([PROJECT], [{ from: png, to: 'content/msm_made_up/x.png' }]),
      await write([PROJECT, { path: 'assets/x.json', text: '{}' }], []),
      await write([PROJECT, { path: 'original/x.zip', text: '' }], []),
      await write([PROJECT], [{ from: '../outside.png', to: 'assets/x.png' }]),
      await write(
        [PROJECT],
        [
          { from: png, to: 'assets/A.png' },
          { from: png, to: 'assets/a.png' },
        ],
      ),
      await write([PROJECT], [{ from: png, to: 'assets/con.png' }]),
      await write([{ path: 'content/x.json', text: '{}' }], []),
    ];
    for (const answer of refusals) {
      expect(answer.ok).toBe(false);
      if (!answer.ok) expect(answer.reason).toMatch(/\.$/);
    }
    expect(await readdir(parent)).toEqual([]);
    expect(await readdir(temp)).not.toContain('escape.png');
  });

  it('refuses a folder that is not empty and takes an empty one', async () => {
    const { jobs, pack } = await packAndPlan();
    const parent = join(temp, 'mods');
    await mkdir(join(parent, 'Busy'), { recursive: true });
    await writeFile(join(parent, 'Busy', 'mine.txt'), 'MSM made-up');
    await mkdir(join(parent, 'Empty'));
    const plan = { files: [PROJECT], copies: [], original: null };
    const busy = await jobs.run({
      type: 'write',
      handle: pack.handle,
      target: join(parent, 'Busy'),
      ...plan,
    });
    expect(busy).toMatchObject({ ok: false });
    expect(await readdir(join(parent, 'Busy'))).toEqual(['mine.txt']);
    const empty = await jobs.run({
      type: 'write',
      handle: pack.handle,
      target: join(parent, 'Empty'),
      ...plan,
    });
    expect(empty).toMatchObject({ ok: true, original: 'not-asked' });
    expect(await readdir(join(parent, 'Empty'))).toEqual(['msm.project.json']);
  });

  it("makes a first-time user's missing mods folder one level deep, and refuses deeper", async () => {
    const { jobs, pack } = await packAndPlan();
    const plan = { files: [PROJECT], copies: [], original: null };
    const fresh = await jobs.run({
      type: 'write',
      handle: pack.handle,
      target: join(temp, 'MCSuperMods', 'Twig Tweaks'),
      ...plan,
    });
    expect(fresh).toMatchObject({ ok: true });
    expect(await readdir(join(temp, 'MCSuperMods', 'Twig Tweaks'))).toEqual(['msm.project.json']);
    const deep = await jobs.run({
      type: 'write',
      handle: pack.handle,
      target: join(temp, 'not', 'there', 'Twig Tweaks'),
      ...plan,
    });
    expect(deep).toMatchObject({ ok: false });
    expect(await readdir(temp)).not.toContain('not');
  });

  it('never copies code out of a mod', async () => {
    const jobs = newJobs();
    const pack = await opened(jobs, await fileOf('mod.jar', zipOf(madeUpFabricMod())));
    const parent = join(temp, 'mods');
    await mkdir(parent);
    const answer = await jobs.run({
      type: 'write',
      handle: pack.handle,
      target: join(parent, 'Mod'),
      files: [PROJECT],
      copies: [{ from: 'msm/made_up/MadeUpMod.class', to: 'assets/msm_made_up/kept/x.class' }],
      original: null,
    });
    expect(answer).toMatchObject({ ok: false });
    expect(await readdir(parent)).toEqual([]);
  });
});

/** A process run in place: the jobs served over a port, messages passed on the next turn. */
function inPlaceChild(): BringInChild & { exit(code: number): void } {
  let toJobs: ((event: { data: never }) => void) | null = null;
  const fromJobs: ((message: FromBringIn) => void)[] = [];
  const exits: ((code: number | null) => void)[] = [];
  const port: BringInPort = {
    on: (_event, listener) => {
      toJobs = listener as never;
    },
    postMessage: (message) =>
      setImmediate(() => {
        for (const listener of fromJobs) listener(message);
      }),
  };
  made.push(serveBringIn(port));
  return {
    postMessage: (message) => setImmediate(() => toJobs?.({ data: message as never })),
    onMessage: (listener) => {
      fromJobs.push(listener);
    },
    onExit: (listener) => {
      exits.push(listener);
    },
    kill: () => {},
    exit: (code) => {
      for (const listener of exits) listener(code);
    },
  };
}

describe('the service', () => {
  function serviceWith(child: BringInChild, pick: string | null = null): BringInService {
    return createBringInService({
      dialogs: {
        openFiles: async () => (pick === null ? [] : [pick]),
        pickDirectory: async () => pick,
      },
      locations: {
        resolve: async () => ({ locations: [], selected: null, targetMissing: false }) as never,
      },
      managedGameDir: () => null,
      cacheDir: join(temp, 'downloads'),
      start: async () => child,
    });
  }

  it('opens a picked file, reports its progress by id, writes the new mod and keeps the original', async () => {
    const path = await fileOf('Made-up pack.zip', zipOf(madeUpDataPack()));
    const service = serviceWith(inPlaceChild(), path);
    const seen: string[] = [];
    service.onProgress((progress) => seen.push(`${progress.id}:${progress.step}`));
    const answer = await service.open({
      source: { type: 'pick', what: 'file' },
      progressId: 'open-1',
    });
    expect(answer.ok).toBe(true);
    if (!answer.ok) return;
    expect(answer.opened.name).toBe('Made-up pack.zip');
    const parent = join(temp, 'mods');
    await mkdir(parent);
    const written = await service.writeProject({
      handle: answer.opened.handle,
      parent,
      folderName: 'Made-up pack',
      files: [PROJECT],
      copies: [],
      keepOriginal: true,
      progressId: 'write-1',
    });
    expect(written).toMatchObject({ ok: true, original: 'kept' });
    expect(await filesBelow(join(parent, 'Made-up pack'))).toEqual([
      'msm.project.json',
      'original/Made-up pack.zip',
    ]);
    expect(seen).toContain('open-1:reading');
    expect(seen).toContain('write-1:copying');
    service.dispose();
  });

  it('is made on first use when loaded lazily, with listeners added before it', async () => {
    const path = await fileOf('Lazy pack.zip', zipOf(madeUpDataPack()));
    let started = 0;
    const service = createLazyBringInService({
      dialogs: { openFiles: async () => [], pickDirectory: async () => null },
      locations: {
        resolve: async () => ({ locations: [], selected: null, targetMissing: false }) as never,
      },
      managedGameDir: () => null,
      cacheDir: join(temp, 'downloads'),
      start: async () => {
        started += 1;
        return inPlaceChild();
      },
    });
    const seen: string[] = [];
    const stop = service.onProgress((progress) => seen.push(progress.id));
    expect(started).toBe(0);
    const answer = await service.open({ source: { type: 'path', path }, progressId: 'lazy' });
    expect(answer.ok).toBe(true);
    expect(started).toBe(1);
    expect(seen).toContain('lazy');
    stop();
    seen.length = 0;
    await service.open({ source: { type: 'path', path }, progressId: 'quiet' });
    expect(seen).toEqual([]);
    service.dispose();
  });

  it('answers a cancelled pick and refuses a folder name with a separator', async () => {
    const service = serviceWith(inPlaceChild(), null);
    expect(await service.open({ source: { type: 'pick', what: 'file' } })).toMatchObject({
      ok: false,
      cancelled: true,
    });
    const path = await fileOf('pack.zip', zipOf(madeUpDataPack()));
    const answer = await service.open({ source: { type: 'path', path } });
    if (!answer.ok) throw new Error(answer.reason);
    const written = await service.writeProject({
      handle: answer.opened.handle,
      parent: temp,
      folderName: 'a/b',
      files: [PROJECT],
      copies: [],
      keepOriginal: false,
    });
    expect(written.ok).toBe(false);
    service.dispose();
  });

  it('opens a download from the cache by its SHA-512 only', async () => {
    const service = serviceWith(inPlaceChild());
    const bytes = zipOf(madeUpDataPack());
    const sha512 = createHash('sha512').update(bytes).digest('hex');
    await mkdir(join(temp, 'downloads', 'bring-in'), { recursive: true });
    await writeFile(join(temp, 'downloads', 'bring-in', sha512), bytes);
    const answer = await service.open({
      source: { type: 'download', sha512, fileName: 'made-up.zip' },
    });
    expect(answer).toMatchObject({ ok: true, opened: { name: 'made-up.zip', sha512 } });
    const missing = await service.open({
      source: { type: 'download', sha512: 'c'.repeat(128), fileName: 'made-up.zip' },
    });
    expect(missing).toMatchObject({ ok: false, cancelled: false });
    service.dispose();
  });

  it('refuses a game source it did not list', async () => {
    const service = serviceWith(inPlaceChild());
    expect(await service.open({ source: { type: 'game', id: 'game-99' } })).toMatchObject({
      ok: false,
      reason: 'That pack is no longer listed. Look through your game again.',
    });
    service.dispose();
  });

  it('refuses a job in one sentence when the process ends without an answer, and forgets its packs', async () => {
    const child = inPlaceChild();
    const service = serviceWith(child);
    const path = await fileOf('pack.zip', zipOf(madeUpDataPack()));
    const answer = await service.open({ source: { type: 'path', path } });
    if (!answer.ok) throw new Error(answer.reason);
    child.exit(9);
    await expect(
      service.read({ handle: answer.opened.handle, files: [{ path: 'pack.mcmeta' }] }),
    ).rejects.toThrow('This pack is no longer open. Open it again.');
    service.dispose();
  });

  it('rejects the waiting jobs of a process that ends', async () => {
    let exit: ((code: number | null) => void) | null = null;
    const silent: BringInChild = {
      postMessage: () => {},
      onMessage: () => {},
      onExit: (listener) => {
        exit = listener;
      },
      kill: () => {},
    };
    const client = createBringInClient(async () => silent);
    const waiting = client.run({ type: 'ping' });
    await new Promise((resolve) => setImmediate(resolve));
    (exit as ((code: number | null) => void) | null)?.(null);
    await expect(waiting).rejects.toThrow(PROCESS_ENDED);
    client.dispose();
  });

  it('reads a dropped folder through a link only inside it', async () => {
    const folder = join(temp, 'Linked pack');
    await mkdir(join(folder, 'data'), { recursive: true });
    await writeFile(
      join(folder, 'pack.mcmeta'),
      jsonText({ pack: { pack_format: 1, description: 'x' } }),
    );
    await writeFile(join(temp, 'secret.json'), '{"secret":true}');
    await symlink(join(temp, 'secret.json'), join(folder, 'data', 'secret.json'));
    const service = serviceWith(inPlaceChild());
    const answer = await service.open({ source: { type: 'path', path: folder } });
    expect(answer).toMatchObject({
      ok: false,
      reason: 'This file has paths that point outside it, so MSM will not read it.',
    });
    service.dispose();
  });
});

describe('where the pack reader runs', () => {
  it("reaches no `electron` and no `platform/` module from the process's entry", async () => {
    const main = join(import.meta.dirname, '..', 'src', 'main');
    const files = [
      join(main, 'platform', 'bring-in-process.ts'),
      ...(await readdir(join(main, 'bring-in'))).map((name) => join(main, 'bring-in', name)),
    ];
    for (const file of files) {
      const text = await readFile(file, 'utf8');
      const values = [...text.matchAll(/^import\s+(?!type\b)[^;]*?from\s+'([^']+)'/gms)].map(
        (match) => match[1],
      );
      expect(
        values.filter((name) => name === 'electron'),
        file,
      ).toEqual([]);
      expect(
        values.filter((name) => name?.includes('platform/') && !file.endsWith('process.ts')),
        file,
      ).toEqual([]);
      expect(
        values.filter(
          (name) =>
            name?.startsWith('../') &&
            !name.startsWith('../bring-in/') &&
            !name.startsWith('../../shared/') &&
            file.endsWith('process.ts'),
        ),
        file,
      ).toEqual([]);
    }
  });
});
