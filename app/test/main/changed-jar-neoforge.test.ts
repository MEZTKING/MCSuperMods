/**
 * The changed copy of a NeoForge mod's jar (ADR 0159 D7, NQ11; B1416): the same writer as for a
 * Fabric mod, over MSM's own made-up NeoForge jars. Every entry the changes do not touch keeps
 * its stored bytes, `META-INF/neoforge.mods.toml` and the nested jars under `META-INF/jarjar/`
 * among them; a change to anything in `META-INF/` is refused; a signed jar's copy is unsigned and
 * says so; a Zip64 original is refused by name; and the bring-in service makes the copy in the
 * pack reader and puts it in a NeoForge game. No mod of anyone else's.
 */
import { createHash } from 'node:crypto';
import { mkdir, mkdtemp, readdir, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { strToU8 } from 'fflate';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { zip64Of } from '../../../packages/interop/test/helpers/zip64';
import {
  ChangedJarError,
  readStoredEntries,
  writeChangedJar,
} from '../../src/main/bring-in/changed-jar';
import type { FromBringIn } from '../../src/main/bring-in/protocol';
import { type BringInPort, serveBringIn } from '../../src/main/bring-in/serve';
import {
  type BringInChild,
  createBringInService,
  REPLACED_FOLDER,
} from '../../src/main/platform/bring-in';
import {
  MADE_UP_MOD_NS,
  MADE_UP_NEOFORGE_NESTED,
  madeUpNeoForgeModJar,
  madeUpSignedNeoForgeModJar,
} from '../helpers/made-up-jars';

const ns = MADE_UP_MOD_NS;
const sha512 = (bytes: Uint8Array): string => createHash('sha512').update(bytes).digest('hex');

/** Each entry's stored record (local header to the end of its descriptor), by name. */
function storedRecords(jar: Uint8Array): Map<string, Uint8Array> {
  return new Map(
    readStoredEntries(jar).map((entry) => [
      entry.name,
      jar.subarray(entry.localOffset, entry.localOffset + entry.localLength),
    ]),
  );
}

/** The NeoForge files a change never touches. */
const NEOFORGE_OWN = [
  'META-INF/MANIFEST.MF',
  'META-INF/neoforge.mods.toml',
  'META-INF/accesstransformer.cfg',
  'META-INF/jarjar/metadata.json',
  MADE_UP_NEOFORGE_NESTED,
  `${ns}.mixins.json`,
  'pack.mcmeta',
  'dev/msm/madeup/Init.class',
];

describe('the writer on a NeoForge jar', () => {
  it('changes pictures and data and keeps neoforge.mods.toml and the nested jars byte for byte', () => {
    const original = madeUpNeoForgeModJar();
    const picture = strToU8('a made-up changed picture');
    const { bytes, stats } = writeChangedJar(original, {
      put: new Map([
        [`assets/${ns}/textures/block/glow.png`, picture],
        [`data/${ns}/recipe/new_one.json`, strToU8('{}')],
      ]),
      remove: new Set([`data/${ns}/recipe/wand.json`]),
    });
    expect(stats).toMatchObject({ replaced: 1, added: 1, removed: 1, signatureFiles: [] });
    const before = storedRecords(original);
    const after = storedRecords(bytes);
    for (const name of NEOFORGE_OWN) {
      expect(after.get(name), name).toEqual(before.get(name));
    }
    const changed = new Set([
      `assets/${ns}/textures/block/glow.png`,
      `data/${ns}/recipe/wand.json`,
    ]);
    for (const [name, record] of before) {
      if (!changed.has(name)) expect(after.get(name), name).toEqual(record);
    }
    expect(after.has(`data/${ns}/recipe/wand.json`)).toBe(false);
    expect(stats.copiedBytesEqual).toBe(stats.copied);
  });

  it('refuses a change to neoforge.mods.toml, the jar-in-jar folder or the access transformer', () => {
    const original = madeUpNeoForgeModJar();
    for (const path of [
      'META-INF/neoforge.mods.toml',
      'META-INF/jarjar/metadata.json',
      MADE_UP_NEOFORGE_NESTED,
      'META-INF/accesstransformer.cfg',
      'pack.mcmeta',
    ]) {
      expect(
        () =>
          writeChangedJar(original, {
            put: new Map([[path, new Uint8Array()]]),
            remove: new Set(),
          }),
        path,
      ).toThrow(ChangedJarError);
    }
  });

  it('leaves a signed NeoForge jar’s signature files out and keeps its manifest as stored', () => {
    const original = madeUpSignedNeoForgeModJar();
    const { bytes, stats } = writeChangedJar(original, {
      put: new Map([[`data/${ns}/recipe/glow.json`, strToU8('{}')]]),
      remove: new Set(),
    });
    expect(stats.signatureFiles).toEqual(['META-INF/MSMNEO.EC', 'META-INF/MSMNEO.SF']);
    const after = storedRecords(bytes);
    expect(after.has('META-INF/MSMNEO.SF')).toBe(false);
    expect(after.has('META-INF/MSMNEO.EC')).toBe(false);
    const before = storedRecords(original);
    for (const name of [
      'META-INF/MANIFEST.MF',
      'META-INF/neoforge.mods.toml',
      MADE_UP_NEOFORGE_NESTED,
    ]) {
      expect(after.get(name), name).toEqual(before.get(name));
    }
  });

  it('refuses a Zip64 NeoForge jar by name', () => {
    const zip64 = zip64Of([
      { name: 'META-INF/neoforge.mods.toml', data: strToU8('modLoader = "javafml"\n') },
      { name: `data/${ns}/a.json`, data: strToU8('{}') },
    ]);
    let error: unknown;
    try {
      writeChangedJar(zip64, { put: new Map(), remove: new Set() });
    } catch (thrown) {
      error = thrown;
    }
    expect(error).toBeInstanceOf(ChangedJarError);
    expect((error as ChangedJarError).code).toBe('zip64');
  });
});

/** The bring-in process run in this one, over a pair of in-memory ports. */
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

describe('the service on a NeoForge mod', () => {
  let temp: string;
  beforeEach(async () => {
    temp = await mkdtemp(join(tmpdir(), 'msm-changed-neoforge-'));
  });
  afterEach(async () => {
    await rm(temp, { recursive: true, force: true });
  });

  it('makes the copy in the pack reader, says it is unsigned, and puts it in a NeoForge game and back', async () => {
    const base = madeUpSignedNeoForgeModJar();
    const original = join(
      temp,
      'Made-up NeoForge mod changes',
      'original',
      'made-up-neo-1.0.0.jar',
    );
    await mkdir(join(original, '..'), { recursive: true });
    await writeFile(original, base);
    const gameDir = join(temp, 'neoforge-game');
    await mkdir(join(gameDir, 'mods'), { recursive: true });
    await writeFile(join(gameDir, 'mods', 'made-up-neo-1.0.0.jar'), base);
    const service = createBringInService({
      dialogs: {
        openFiles: async () => [],
        pickDirectory: async () => null,
        saveFilePath: async () => null,
      },
      locations: {
        resolve: async () =>
          ({
            locations: [{ id: 'prism:Neo_Game', displayName: 'My NeoForge game', gameDir }],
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
        put: [{ path: `assets/${ns}/lang/en_us.json`, bytes: strToU8('{}') }],
        remove: [],
      });
      if (!made.ok) throw new Error(made.reason);
      expect(made).toMatchObject({
        fileName: 'made-up-neo-1.0.0-changed.jar',
        baseFileName: 'made-up-neo-1.0.0.jar',
        counts: { replaced: 1, added: 0, removed: 0 },
        signed: true,
      });
      const before = storedRecords(base);
      const after = storedRecords(made.bytes);
      for (const name of [
        'META-INF/neoforge.mods.toml',
        'META-INF/jarjar/metadata.json',
        MADE_UP_NEOFORGE_NESTED,
      ]) {
        expect(after.get(name), name).toEqual(before.get(name));
      }

      const { folders } = await service.changedJarFolders();
      const folderId = folders[0]?.id as string;
      expect(
        await service.putChangedJarInGame({
          folderId,
          fileName: made.fileName,
          bytes: made.bytes,
          base: { fileName: made.baseFileName, sha512: sha512(base) },
          modName: 'Made-up NeoForge mod',
        }),
      ).toEqual({ ok: true, folderName: 'My NeoForge game', movedAside: true });
      expect((await readdir(join(gameDir, 'mods'))).sort()).toEqual(
        [REPLACED_FOLDER, 'made-up-neo-1.0.0-changed.jar'].sort(),
      );
      expect(await service.putOriginalBack({ folderId, baseSha512: sha512(base) })).toEqual({
        ok: true,
        folderName: 'My NeoForge game',
      });
      expect(await readdir(join(gameDir, 'mods'))).toEqual(['made-up-neo-1.0.0.jar']);
    } finally {
      service.dispose();
    }
  });
});
