/**
 * The changed copy of a mod's jar (ADR 0151 R2 as amended after B1341; B1258): the writer over
 * MSM's own made-up jars, read back by `@msm/interop`'s `jar-index.ts`; the job's checks; and
 * Put it in my game and Put the original back on a made-up game folder. No mod of anyone else's.
 */
import { createHash } from 'node:crypto';
import { mkdir, mkdtemp, readdir, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { readJarEntry, readJarIndex } from '@msm/interop';
import { strToU8 } from 'fflate';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { zip64Of } from '../../../packages/interop/test/helpers/zip64';
import {
  ChangedJarError,
  changedJarFileName,
  changedJarJob,
  isSignatureFile,
  readStoredEntries,
  writeChangedJar,
} from '../../src/main/bring-in/changed-jar';
import type { FromBringIn } from '../../src/main/bring-in/protocol';
import { type BringInPort, serveBringIn } from '../../src/main/bring-in/serve';
import {
  type BringInChild,
  createBringInService,
  PINNED_BASE_NOT_THE_SAME,
  putCopyInMods,
  putOriginalBackInMods,
  REPLACED_FOLDER,
  REPLACED_RECORD,
  readReplacedRecord,
} from '../../src/main/platform/bring-in';
import { createOnlinePacksService } from '../../src/main/platform/online-packs';
import { type AddOn, baseFileOf } from '../../src/renderer/src/bring-in/add-on-play';
import {
  makeChangedCopy,
  PINNED_BASE_NOT_THE_SAME as WINDOW_NOT_THE_SAME,
} from '../../src/renderer/src/bring-in/changed-jar-plan';
import { changedJarContract } from '../../src/shared/changed-jar';
import {
  bigMadeUpJar,
  jarOf,
  MADE_UP_CLASS,
  MADE_UP_MOD_NS,
  madeUpModJar,
  madeUpPinnedBase,
  madeUpSignedModJar,
} from '../helpers/made-up-jars';

const ns = MADE_UP_MOD_NS;
const none = { put: new Map<string, Uint8Array>(), remove: new Set<string>() };
const sha512 = (bytes: Uint8Array): string => createHash('sha512').update(bytes).digest('hex');
const text = (bytes: Uint8Array): string => new TextDecoder().decode(bytes);

/** Reads every file entry of a jar through `jar-index.ts`, as the app reads Minecraft's jar. */
async function readBack(jar: Uint8Array): Promise<Map<string, Uint8Array>> {
  const read = async (offset: number, length: number) => jar.subarray(offset, offset + length);
  const index = await readJarIndex(read, jar.length);
  const out = new Map<string, Uint8Array>();
  for (const path of index.entries.keys()) {
    out.set(path, await readJarEntry(read, index, path, { maxBytes: 64 * 1024 * 1024 }));
  }
  return out;
}

/** Each entry's stored record (local header to the end of its descriptor), by name. */
function storedRecords(jar: Uint8Array): Map<string, Uint8Array> {
  return new Map(
    readStoredEntries(jar).map((entry) => [
      entry.name,
      jar.subarray(entry.localOffset, entry.localOffset + entry.localLength),
    ]),
  );
}

describe('the writer', () => {
  it('copies every entry as stored when nothing changes, with a fresh table of contents', async () => {
    const original = madeUpModJar();
    const { bytes, stats } = writeChangedJar(original, none);
    const before = storedRecords(original);
    const after = storedRecords(bytes);
    expect([...after.keys()]).toEqual([...before.keys()]);
    for (const [name, record] of before) expect(after.get(name)).toEqual(record);
    expect(stats).toMatchObject({ replaced: 0, added: 0, removed: 0, signatureFiles: [] });
    expect(stats.copied).toBe(before.size);
    expect(stats.copiedBytesEqual).toBe(stats.copied);
    // Deflated entries carry descriptors of both kinds; they come through as stored.
    expect(stats.copiedWithDescriptor).toBeGreaterThanOrEqual(3);
    const lengths = readStoredEntries(original).map((entry) => entry.descriptorLength);
    expect(lengths).toContain(12);
    expect(lengths).toContain(16);
    // The archive's comment is not carried; every entry reads back the same.
    const read = await readBack(bytes);
    const was = await readBack(original);
    for (const [path, data] of was) expect(read.get(path)).toEqual(data);
  });

  it('replaces, adds and takes out files, and leaves the code, description and nested jar byte for byte', async () => {
    const original = madeUpModJar();
    const picture = strToU8('a made-up changed picture');
    const recipe = strToU8('{"type":"minecraft:crafting_shapeless"}\n');
    const { bytes, stats } = writeChangedJar(original, {
      put: new Map([
        [`assets/${ns}/textures/block/glow.png`, picture],
        [`data/${ns}/recipe/new_one.json`, recipe],
        [`assets/${ns}/lang/en_us.json`, new Uint8Array()],
      ]),
      remove: new Set([
        `data/${ns}/recipe/wand.json`,
        `data/${ns}/advancement/recipes/misc/wand.json`,
        `data/${ns}/recipe/not_there.json`,
      ]),
    });
    expect(stats).toMatchObject({ replaced: 2, added: 1, removed: 2 });
    const read = await readBack(bytes);
    expect(read.get(`assets/${ns}/textures/block/glow.png`)).toEqual(picture);
    expect(read.get(`data/${ns}/recipe/new_one.json`)).toEqual(recipe);
    expect(read.get(`assets/${ns}/lang/en_us.json`)).toEqual(new Uint8Array());
    expect(read.has(`data/${ns}/recipe/wand.json`)).toBe(false);
    expect(read.has(`data/${ns}/advancement/recipes/misc/wand.json`)).toBe(false);
    // Every unchanged entry's stored bytes are the original's.
    const before = storedRecords(original);
    const after = storedRecords(bytes);
    const unchanged = [...before.keys()].filter(
      (name) =>
        ![
          `assets/${ns}/textures/block/glow.png`,
          `assets/${ns}/lang/en_us.json`,
          `data/${ns}/recipe/wand.json`,
          `data/${ns}/advancement/recipes/misc/wand.json`,
        ].includes(name),
    );
    for (const name of unchanged) expect(after.get(name), name).toEqual(before.get(name));
    expect(read.get('dev/msm/madeup/Init.class')).toEqual(MADE_UP_CLASS);
    expect(text(read.get('fabric.mod.json') as Uint8Array)).toContain(`"id": "${ns}"`);
    // The added entry comes last; the replaced ones keep their places.
    expect([...after.keys()].at(-1)).toBe(`data/${ns}/recipe/new_one.json`);
    expect([...after.keys()].indexOf(`assets/${ns}/textures/block/glow.png`)).toBe(
      [...before.keys()].indexOf(`assets/${ns}/textures/block/glow.png`),
    );
  });

  it('leaves out a signed jar’s signature files and keeps its manifest as stored (CJ9)', async () => {
    const original = madeUpSignedModJar();
    const { bytes, stats } = writeChangedJar(original, {
      put: new Map([[`data/${ns}/recipe/glow.json`, strToU8('{}')]]),
      remove: new Set(),
    });
    expect(stats.signatureFiles).toEqual(['META-INF/MSMMADE.RSA', 'META-INF/MSMMADE.SF']);
    const after = storedRecords(bytes);
    expect(after.has('META-INF/MSMMADE.SF')).toBe(false);
    expect(after.has('META-INF/MSMMADE.RSA')).toBe(false);
    expect(after.get('META-INF/MANIFEST.MF')).toEqual(
      storedRecords(original).get('META-INF/MANIFEST.MF'),
    );
    // Naming them in the changes is allowed and changes nothing.
    const named = writeChangedJar(original, {
      put: new Map(),
      remove: new Set(['META-INF/MSMMADE.SF', 'META-INF/MSMMADE.RSA']),
    });
    expect(named.stats).toMatchObject({ removed: 0, signatureFiles: stats.signatureFiles });
    expect(isSignatureFile('META-INF/A.DSA')).toBe(true);
    expect(isSignatureFile('META-INF/SIG-ONE')).toBe(true);
    expect(isSignatureFile('META-INF/MANIFEST.MF')).toBe(false);
    expect(isSignatureFile('META-INF/jars/a.SF')).toBe(false);
  });

  it('refuses a change to a class, the description, META-INF or a path outside assets and data', () => {
    const original = madeUpModJar();
    for (const path of [
      'dev/msm/madeup/Init.class',
      'fabric.mod.json',
      'META-INF/MANIFEST.MF',
      `assets/${ns}/Thing.class`,
      'assets/../fabric.mod.json',
      'data',
    ]) {
      expect(() =>
        writeChangedJar(original, { put: new Map([[path, new Uint8Array()]]), remove: new Set() }),
      ).toThrow(ChangedJarError);
      expect(() => writeChangedJar(original, { put: new Map(), remove: new Set([path]) })).toThrow(
        /changes only pictures, models, words and data/,
      );
    }
  });

  it('refuses a Zip64 original by name', () => {
    const zip64 = zip64Of([{ name: `data/${ns}/a.json`, data: strToU8('{}') }]);
    let error: unknown;
    try {
      writeChangedJar(zip64, none);
    } catch (thrown) {
      error = thrown;
    }
    expect(error).toBeInstanceOf(ChangedJarError);
    expect((error as ChangedJarError).code).toBe('zip64');
    expect((error as Error).message).toContain('Zip64');
  });

  it('refuses an encrypted entry, two entries of one name and something that is not a jar', () => {
    const twice = jarOf([
      { name: 'a.txt', data: strToU8('one') },
      { name: 'a.txt', data: strToU8('two') },
    ]);
    expect(() => writeChangedJar(twice, none)).toThrow(/two files named/);
    const locked = madeUpModJar().slice();
    const view = new DataView(locked.buffer, locked.byteOffset, locked.byteLength);
    // The end record sits before the comment ("MSM made-up mod"); the first central record's
    // flags get bit 0, encrypted.
    const endAt = locked.length - 22 - 'MSM made-up mod'.length;
    const centralOffset = view.getUint32(endAt + 16, true);
    view.setUint16(centralOffset + 8, view.getUint16(centralOffset + 8, true) | 1, true);
    expect(() => writeChangedJar(locked, none)).toThrow(/encrypted/);
    expect(() => writeChangedJar(strToU8('not a jar at all, just words'), none)).toThrow(
      /not a jar/,
    );
  });

  it('writes a made-up 25 MB jar’s copy well within its 10 seconds', () => {
    const original = bigMadeUpJar(400, 64 * 1024);
    expect(original.length).toBeGreaterThan(25 * 1024 * 1024);
    const started = performance.now();
    const { stats } = writeChangedJar(original, {
      put: new Map([[`data/${ns}/blob/000.bin`, strToU8('replaced')]]),
      remove: new Set(),
    });
    const ms = performance.now() - started;
    expect(stats).toMatchObject({ copied: 399, replaced: 1, copiedBytesEqual: 399 });
    expect(ms).toBeLessThan(10_000);
  });

  it('never changes the original’s bytes, even given a Node Buffer (whose slices share them)', () => {
    const original = Buffer.from(madeUpModJar());
    const before = Buffer.from(original);
    writeChangedJar(original, {
      put: new Map([[`data/${ns}/recipe/glow.json`, strToU8('{}')]]),
      remove: new Set([`data/${ns}/recipe/wand.json`]),
    });
    expect(original.equals(before)).toBe(true);
    // A second copy from the same bytes reads as the first did.
    expect(() => writeChangedJar(original, none)).not.toThrow();
  });

  it('names the copy after the original', () => {
    expect(changedJarFileName('lumen-1.2.0.jar')).toBe('lumen-1.2.0-changed.jar');
    expect(changedJarFileName('Lumen.JAR')).toBe('Lumen-changed.jar');
  });
});

describe('the job', () => {
  let temp: string;
  beforeEach(async () => {
    temp = await mkdtemp(join(tmpdir(), 'msm-changed-jar-'));
  });
  afterEach(async () => {
    await rm(temp, { recursive: true, force: true });
  });

  it('writes the copy of the file brought in, and refuses one that changed or is missing', async () => {
    const original = madeUpModJar();
    const path = join(temp, 'made-up-1.0.0.jar');
    await writeFile(path, original);
    const input = {
      path,
      sha512: sha512(original),
      maxBytes: 1024 * 1024,
      put: [{ path: `data/${ns}/recipe/glow.json`, bytes: strToU8('{}') }],
      remove: [],
    };
    const made = await changedJarJob(input);
    expect(made.ok).toBe(true);
    if (made.ok) {
      expect(made.sha512).toBe(sha512(made.bytes));
      expect(made.stats.replaced).toBe(1);
    }
    expect(await changedJarJob({ ...input, sha512: '0'.repeat(128) })).toMatchObject({
      ok: false,
      code: 'changed',
    });
    expect(await changedJarJob({ ...input, maxBytes: 10 })).toMatchObject({
      ok: false,
      code: 'too-large',
    });
    expect(await changedJarJob({ ...input, path: join(temp, 'gone.jar') })).toMatchObject({
      ok: false,
      code: 'missing',
    });
    expect(
      await changedJarJob({ ...input, put: [{ path: 'Init.class', bytes: new Uint8Array() }] }),
    ).toMatchObject({ ok: false, code: 'not-allowed' });
  });
});

describe('Put it in my game and Put the original back', () => {
  let mods: string;
  beforeEach(async () => {
    mods = join(await mkdtemp(join(tmpdir(), 'msm-changed-game-')), 'mods');
    await mkdir(mods);
  });
  afterEach(async () => {
    await rm(join(mods, '..'), { recursive: true, force: true });
  });

  const base = madeUpModJar();
  const copy = writeChangedJar(base, {
    put: new Map([[`data/${ns}/recipe/glow.json`, strToU8('{}')]]),
    remove: new Set(),
  }).bytes;
  const input = {
    fileName: 'made-up-1.0.0-changed.jar',
    bytes: copy,
    base: { fileName: 'made-up-1.0.0.jar', sha512: sha512(base) },
    modName: 'Made-up mod',
    now: () => '2026-12-12T10:00:00.000Z',
  };

  it('moves the mod aside before the copy goes in, and puts it back after the copy goes out', async () => {
    // The user's own file name differs from the one brought in: it is found by its bytes.
    await writeFile(join(mods, 'Made-up Mod.jar'), base);
    await writeFile(join(mods, 'someone-elses.jar'), strToU8('not ours'));
    expect(await putCopyInMods(mods, input)).toEqual({ movedAside: true });
    expect((await readdir(mods)).sort()).toEqual(
      [REPLACED_FOLDER, 'made-up-1.0.0-changed.jar', 'someone-elses.jar'].sort(),
    );
    expect(await readFile(join(mods, REPLACED_FOLDER, 'Made-up Mod.jar'))).toEqual(
      Buffer.from(base),
    );
    const record = await readReplacedRecord(mods);
    expect(record.copies['made-up-1.0.0-changed.jar']).toEqual({
      at: '2026-12-12T10:00:00.000Z',
      mod: 'Made-up mod',
      sha512: sha512(copy),
      original: 'Made-up Mod.jar',
      originalSha512: sha512(base),
      aside: 'Made-up Mod.jar',
    });
    // Again, with a newer copy: the old copy is replaced, the mod stays aside.
    const newer = writeChangedJar(base, none).bytes;
    expect(await putCopyInMods(mods, { ...input, bytes: newer })).toEqual({ movedAside: true });
    expect(await readFile(join(mods, 'made-up-1.0.0-changed.jar'))).toEqual(Buffer.from(newer));
    expect(await putOriginalBackInMods(mods, sha512(base))).toBeNull();
    expect((await readdir(mods)).sort()).toEqual(['Made-up Mod.jar', 'someone-elses.jar']);
    expect(await readFile(join(mods, 'Made-up Mod.jar'))).toEqual(Buffer.from(base));
    expect(await putOriginalBackInMods(mods, sha512(base))).toMatch(/no changed copy/);
  });

  it('puts the copy in by itself when the mod is not in the game', async () => {
    expect(await putCopyInMods(mods, input)).toEqual({ movedAside: false });
    expect(await putOriginalBackInMods(mods, sha512(base))).toBeNull();
    expect(await readdir(mods)).toEqual([]);
  });

  it('never overwrites or removes a file MSM did not put there', async () => {
    await writeFile(join(mods, 'made-up-1.0.0.jar'), base);
    await writeFile(join(mods, 'made-up-1.0.0-changed.jar'), strToU8('the user’s own'));
    expect(await putCopyInMods(mods, input)).toMatch(/did not put there/);
    // Nothing moved: the mod is back in place.
    expect((await readdir(mods)).sort()).toEqual(
      ['made-up-1.0.0-changed.jar', 'made-up-1.0.0.jar'].sort(),
    );
    await rm(join(mods, 'made-up-1.0.0-changed.jar'));
    expect(await putCopyInMods(mods, input)).toEqual({ movedAside: true });
    // The user changes the copy: Put back leaves it, and says so.
    await writeFile(join(mods, 'made-up-1.0.0-changed.jar'), strToU8('changed by the user'));
    expect(await putOriginalBackInMods(mods, sha512(base))).toMatch(/changed outside/);
    expect(await readdir(join(mods, REPLACED_FOLDER))).toContain(REPLACED_RECORD);
  });

  it('refuses a game holding the mod twice', async () => {
    await writeFile(join(mods, 'a.jar'), base);
    await writeFile(join(mods, 'b.jar'), base);
    expect(await putCopyInMods(mods, input)).toMatch(/more than once/);
    expect((await readdir(mods)).sort()).toEqual(['a.jar', 'b.jar']);
  });
});

/** The pack reader run in place: its jobs served over a port, messages on the next turn. */
function inPlaceChild(): BringInChild {
  let toJobs: ((event: { data: never }) => void) | null = null;
  const fromJobs: ((message: FromBringIn) => void)[] = [];
  const port: BringInPort = {
    on: (_event, listener) => {
      toJobs = listener as never;
    },
    postMessage: (message) =>
      setImmediate(() => {
        for (const listener of fromJobs) listener(message);
      }),
  };
  serveBringIn(port);
  return {
    postMessage: (message) => setImmediate(() => toJobs?.({ data: message as never })),
    onMessage: (listener) => {
      fromJobs.push(listener);
    },
    onExit: () => {},
    kill: () => {},
  };
}

describe('the service (changedJar:*)', () => {
  let temp: string;
  beforeEach(async () => {
    temp = await mkdtemp(join(tmpdir(), 'msm-changed-service-'));
  });
  afterEach(async () => {
    await rm(temp, { recursive: true, force: true });
  });

  it('makes the copy in the pack reader, puts it in a listed game, finds it there and puts the original back', async () => {
    const base = madeUpSignedModJar();
    const original = join(temp, 'Made-up mod changes', 'original', 'made-up-1.0.0.jar');
    await mkdir(join(original, '..'), { recursive: true });
    await writeFile(original, base);
    const gameDir = join(temp, 'game');
    await mkdir(join(gameDir, 'mods'), { recursive: true });
    await writeFile(join(gameDir, 'mods', 'made-up-1.0.0.jar'), base);
    const saved = join(temp, 'saved.jar');
    const service = createBringInService({
      dialogs: {
        openFiles: async () => [],
        pickDirectory: async () => null,
        saveFilePath: async () => saved,
      },
      locations: {
        resolve: async () =>
          ({
            locations: [{ id: 'prism:My_Game', displayName: 'My Fabric game', gameDir }],
            selected: null,
            targetMissing: false,
          }) as never,
      },
      managedGameDir: () => join(temp, 'managed'),
      cacheDir: join(temp, 'downloads'),
      start: async () => inPlaceChild(),
    });
    try {
      const made = await service.makeChangedJar({
        base: { original: { path: original, sha512: sha512(base) } },
        put: [{ path: `data/${ns}/recipe/glow.json`, bytes: strToU8('{}') }],
        remove: [`data/${ns}/recipe/wand.json`],
      });
      if (!made.ok) throw new Error(made.reason);
      expect(made).toMatchObject({
        fileName: 'made-up-1.0.0-changed.jar',
        baseFileName: 'made-up-1.0.0.jar',
        counts: { replaced: 1, added: 0, removed: 1 },
        signed: true,
      });
      const refused = await service.makeChangedJar({
        base: { original: { path: original, sha512: '0'.repeat(128) } },
        put: [],
        remove: [],
      });
      expect(refused).toMatchObject({ ok: false, code: 'changed' });

      // The managed Play instance is not listed: Play puts copies there itself.
      const { folders } = await service.changedJarFolders();
      expect(folders.map((folder) => folder.name)).toEqual(['My Fabric game']);
      const folderId = folders[0]?.id as string;
      const put = await service.putChangedJarInGame({
        folderId,
        fileName: made.fileName,
        bytes: made.bytes,
        base: { fileName: made.baseFileName, sha512: sha512(base) },
        modName: 'Made-up mod',
      });
      expect(put).toEqual({ ok: true, folderName: 'My Fabric game', movedAside: true });
      expect((await readdir(join(gameDir, 'mods'))).sort()).toEqual(
        [REPLACED_FOLDER, 'made-up-1.0.0-changed.jar'].sort(),
      );
      const placed = await service.changedJarPlaced({ baseSha512: sha512(base) });
      expect(placed.places).toMatchObject([
        { folderId, folderName: 'My Fabric game', fileName: 'made-up-1.0.0-changed.jar' },
      ]);
      expect(await service.putOriginalBack({ folderId, baseSha512: sha512(base) })).toEqual({
        ok: true,
        folderName: 'My Fabric game',
      });
      expect(await readdir(join(gameDir, 'mods'))).toEqual(['made-up-1.0.0.jar']);
      expect(await service.changedJarPlaced({ baseSha512: sha512(base) })).toEqual({ places: [] });
      expect(
        await service.putChangedJarInGame({
          folderId: 'game-0000000000000000',
          fileName: made.fileName,
          bytes: made.bytes,
          base: { fileName: made.baseFileName, sha512: sha512(base) },
          modName: 'Made-up mod',
        }),
      ).toMatchObject({ ok: false });

      expect(await service.saveChangedJar({ fileName: made.fileName, bytes: made.bytes })).toEqual({
        ok: true,
        saved: true,
      });
      expect(await readFile(saved)).toEqual(Buffer.from(made.bytes));
    } finally {
      service.dispose();
    }
  });
});

describe('a changed copy from a Modrinth-pinned base (ADR 0151 F17; B1350)', () => {
  let temp: string;
  beforeEach(async () => {
    temp = await mkdtemp(join(tmpdir(), 'msm-changed-pinned-'));
  });
  afterEach(async () => {
    await rm(temp, { recursive: true, force: true });
  });

  const FOLDERS = { recipe: 'recipe', advancement: 'advancement', tags: 'tags', lang: 'lang' };

  /** The add-on over the pin, as its source record says it. */
  function pinnedAddOn(pin: ReturnType<typeof madeUpPinnedBase>['pin']): AddOn {
    return {
      record: {
        name: 'Made-up mod',
        authors: ['MSM test'],
        licence: { id: 'MIT' },
        sha512: pin.sha512,
        fileName: pin.fileName,
        kind: 'fabric-mod',
        broughtIn: '2026-12-12T00:00:00.000Z',
        base: { modrinth: { ...pin } },
      },
      base: { modrinth: { ...pin } },
      name: 'Made-up mod',
      namespaces: [ns],
    } as AddOn;
  }

  /** Main's bring-in and online services over a test-served jar: no network at all. */
  function services(served: Uint8Array) {
    const asked: string[] = [];
    const cacheDir = join(temp, 'downloads');
    const bringIn = createBringInService({
      dialogs: { openFiles: async () => [], pickDirectory: async () => null },
      locations: {
        resolve: async () => ({ locations: [], selected: null, targetMissing: false }) as never,
      },
      managedGameDir: () => null,
      cacheDir,
      start: async () => inPlaceChild(),
    });
    const onlinePacks = createOnlinePacksService({
      cacheDir,
      get: async (url) => {
        asked.push(url);
        return { status: 200, header: () => null, body: served };
      },
    });
    return { asked, bringIn, onlinePacks, cacheDir };
  }

  function deps(made: ReturnType<typeof services>, sent: unknown[]) {
    return {
      bringIn: made.bringIn,
      changedJar: {
        make: async (request: Parameters<typeof made.bringIn.makeChangedJar>[0]) => {
          sent.push(request);
          return made.bringIn.makeChangedJar(request);
        },
      },
      onlinePacks: made.onlinePacks,
      root: join(temp, 'Made-up mod changes'),
      lowered: async () => [
        {
          path: `data/${ns}/recipe/glow.json`,
          contents: { type: 'minecraft:crafting_shapeless', ingredients: ['minecraft:diamond'] },
        },
      ],
      assets: [],
      readAsset: async () => new Uint8Array(),
      folders: FOLDERS,
    };
  }

  it('takes a cached base by its SHA-512 and jar name across the window, and nothing else', () => {
    const request = (base: unknown) =>
      changedJarContract.make.request.safeParse({ base, put: [], remove: [] }).success;
    const sha = 'a'.repeat(128);
    expect(request({ download: { sha512: sha, fileName: 'made-up-1.0.0.jar' } })).toBe(true);
    expect(request({ download: { sha512: sha, fileName: '../made-up.jar' } })).toBe(false);
    expect(request({ download: { sha512: 'nope', fileName: 'made-up.jar' } })).toBe(false);
    expect(request({ download: { sha512: sha, fileName: 'made-up.jar', path: '/x' } })).toBe(false);
  });

  it('downloads the pinned file once, checks it, and copies every untouched entry as stored', async () => {
    const { jar, pin } = madeUpPinnedBase();
    const made = services(jar);
    const sent: unknown[] = [];
    try {
      const addOn = pinnedAddOn(pin);
      const result = await makeChangedCopy(deps(made, sent), addOn);
      if (typeof result === 'string') throw new Error(result);
      expect(made.asked).toEqual([pin.url]);
      expect(sent).toMatchObject([
        { base: { download: { sha512: pin.sha512, fileName: pin.fileName } } },
      ]);
      expect(result.copy).toMatchObject({
        fileName: 'made-up-1.0.0-changed.jar',
        baseFileName: pin.fileName,
        counts: { replaced: 1, added: 0, removed: 0 },
      });
      const before = storedRecords(jar);
      const after = storedRecords(result.copy.bytes);
      for (const [name, record] of before) {
        if (name === `data/${ns}/recipe/glow.json`) continue;
        expect(after.get(name), name).toEqual(record);
      }
      expect(
        JSON.parse(
          text(
            (await readBack(result.copy.bytes)).get(`data/${ns}/recipe/glow.json`) ??
              new Uint8Array(),
          ),
        ),
      ).toMatchObject({ ingredients: ['minecraft:diamond'] });
      // Put it in my game finds the mod by the pin's own file and SHA-512.
      expect(baseFileOf(addOn)).toEqual({ fileName: pin.fileName, sha512: pin.sha512 });
      // A second copy takes the file from the cache.
      expect(typeof (await makeChangedCopy(deps(made, sent), addOn))).not.toBe('string');
      expect(made.asked).toEqual([pin.url]);
    } finally {
      made.bringIn.dispose();
    }
  });

  it('refuses a download whose bytes are not the pinned file, and writes nothing', async () => {
    const { pin } = madeUpPinnedBase();
    const other = madeUpSignedModJar();
    const made = services(other);
    const sent: unknown[] = [];
    try {
      const said = await makeChangedCopy(
        deps(made, sent),
        pinnedAddOn({ ...pin, size: other.byteLength }),
      );
      expect(said).toBe(
        'Made-up mod could not be downloaded from Modrinth, so no changed copy was made. The downloaded file is not the one Modrinth lists, so MCSuperMods did not keep it.',
      );
      expect(sent).toEqual([]);
      await expect(readdir(join(made.cacheDir, 'bring-in'))).rejects.toThrow();
    } finally {
      made.bringIn.dispose();
    }
  });

  it('refuses a cached file that is not the pinned one, in the window and in main', async () => {
    const { jar, pin } = madeUpPinnedBase();
    const made = services(jar);
    const sent: unknown[] = [];
    try {
      // Another readable jar under the pin's SHA-512, at the size the pin lists.
      const wrong = madeUpSignedModJar();
      await mkdir(join(made.cacheDir, 'bring-in'), { recursive: true });
      await writeFile(join(made.cacheDir, 'bring-in', pin.sha512), wrong);
      expect(
        await makeChangedCopy(deps(made, sent), pinnedAddOn({ ...pin, size: wrong.byteLength })),
      ).toBe(PINNED_BASE_NOT_THE_SAME);
      expect(sent).toEqual([]);
      expect(made.asked).toEqual([]);
      // Main checks again in the pack reader, and says the same words for a file gone.
      expect(
        await made.bringIn.makeChangedJar({
          base: { download: { sha512: pin.sha512, fileName: pin.fileName } },
          put: [],
          remove: [],
        }),
      ).toEqual({ ok: false, code: 'changed', reason: PINNED_BASE_NOT_THE_SAME });
      expect(
        await made.bringIn.makeChangedJar({
          base: { download: { sha512: 'c'.repeat(128), fileName: pin.fileName } },
          put: [],
          remove: [],
        }),
      ).toEqual({ ok: false, code: 'missing', reason: PINNED_BASE_NOT_THE_SAME });
      expect(WINDOW_NOT_THE_SAME).toBe(PINNED_BASE_NOT_THE_SAME);
    } finally {
      made.bringIn.dispose();
    }
  });
});
