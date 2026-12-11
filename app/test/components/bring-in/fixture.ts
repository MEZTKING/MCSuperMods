/**
 * Made-up packs and mods opened as B1240's `bringIn:open` answers them, and a stand-in bring-in
 * platform that serves their files, for the dialog's tests (ADR 0151, B1244). MSM's own words,
 * pictures from `makePng` and `pack.mcmeta` formats from the targets' facts; nothing of anyone
 * else's.
 */

import { identifyPack, type ModMeta, readFabricModJson } from '@msm/interop';
import { vi } from 'vitest';
import type { BringInContext } from '../../../src/renderer/src/components/bring-in/use-bring-in';
import type {
  BringInEntry,
  BringInFileKind,
  BringInOpenAnswer,
  BringInOpened,
  BringInPlatform,
  BringInProgress,
  BringInReadAnswer,
} from '../../../src/shared/bring-in';
import {
  DEFAULT_TARGET,
  defaultTargetId,
  history,
  KINDS,
  type MadeUpFile,
  makePng,
  openMadeUp,
  packMcmeta,
  TARGETS,
} from '../../bring-in/fixture';

export { DEFAULT_TARGET, makePng, packMcmeta };

/** The kind of a file by its name, as the reader lists it. */
function kindOf(path: string): BringInFileKind {
  if (path.endsWith('.mcmeta')) return 'mcmeta';
  if (path.endsWith('.json')) return 'json';
  if (path.endsWith('.mcfunction')) return 'function';
  if (path.endsWith('.png')) return 'picture';
  if (path.endsWith('.ogg')) return 'sound';
  if (path.endsWith('.nbt')) return 'structure';
  if (path.endsWith('.class')) return 'class';
  if (path.endsWith('.jar') || path.endsWith('.zip')) return 'archive';
  return 'other';
}

/** A made-up pack or mod as `bringIn:open` answers it, and its files. */
export interface MadeUpOpened {
  readonly opened: BringInOpened;
  readonly read: (path: string) => Promise<Uint8Array>;
}

/** Opens made-up files as B1240 would (`mod` for a jar with a `fabric.mod.json`). */
export function madeUpOpened(
  name: string,
  files: Readonly<Record<string, MadeUpFile>>,
  extra: Partial<BringInOpened> = {},
): MadeUpOpened {
  const { opened, read } = openMadeUp(files);
  const identity = identifyPack(opened.entries.map((entry) => entry.path));
  const entries: BringInEntry[] = opened.entries.map((entry) => ({
    path: entry.path,
    size: entry.size,
    kind: kindOf(entry.path),
    nested: entry.nested === true,
    tooLarge: entry.tooLarge === true,
  }));
  const modFile = files['fabric.mod.json'];
  let meta: ModMeta | null = null;
  if (modFile !== undefined) {
    const bytes =
      typeof modFile === 'string'
        ? new TextEncoder().encode(modFile)
        : modFile instanceof Uint8Array
          ? modFile
          : new TextEncoder().encode(JSON.stringify(modFile.json));
    const result = readFabricModJson(bytes);
    if (!result.ok) throw new Error(result.reason);
    meta = result.meta;
  }
  const totalBytes = entries.reduce((sum, entry) => sum + entry.size, 0);
  return {
    read,
    opened: {
      handle: `made-up-${name.replace(/[^A-Za-z0-9]/g, '')}`,
      name,
      source: 'archive',
      fileBytes: totalBytes,
      sha512: 'a'.repeat(128),
      sha1: 'b'.repeat(40),
      identity,
      rootPrefix: '',
      packMeta: opened.meta === null ? null : { ok: true, meta: opened.meta },
      mod: meta === null ? null : { meta: [meta], problems: [], mixins: [], mixinsCut: false },
      entries,
      junk: (opened.junk ?? []).map((entry) => ({ path: entry.path, size: entry.size })),
      outside: (opened.outside ?? []).map((entry) => ({ path: entry.path, size: entry.size })),
      totalBytes,
      originalKeepable: true,
      ...extra,
    },
  };
}

/** A made-up data pack: a recipe, a function, a tag and a junk file. */
export function madeUpDataPack(): MadeUpOpened {
  return madeUpOpened('msm-made-up-data-pack.zip', {
    'pack.mcmeta': packMcmeta(DEFAULT_TARGET.packFormats.data),
    'data/msm_test/recipe/twigs.json': {
      json: {
        type: 'minecraft:crafting_shapeless',
        ingredients: ['minecraft:stick'],
        result: { id: 'minecraft:stick', count: 2 },
      },
    },
    'data/msm_test/function/hello.mcfunction': 'say Hello from a made-up pack\n',
    'data/msm_test/tags/block/soft.json': { json: { values: ['minecraft:dirt'] } },
    'README.md': 'A pack made up for MCSuperMods tests.\n',
    '.DS_Store': 'junk',
  });
}

/** A made-up resource pack: two pictures, a model and a language file. */
export function madeUpResourcePack(): MadeUpOpened {
  return madeUpOpened('msm-made-up-resource-pack.zip', {
    'pack.mcmeta': packMcmeta(DEFAULT_TARGET.packFormats.resource),
    'pack.png': makePng(),
    'assets/msm_test/textures/block/moss.png': makePng(),
    'assets/msm_test/textures/item/twig.png': makePng(),
    'assets/msm_test/models/block/moss.json': {
      json: { parent: 'minecraft:block/cube_all', textures: { all: 'msm_test:block/moss' } },
    },
    'assets/msm_test/lang/en_us.json': { json: { 'block.msm_test.moss': 'Made-up moss' } },
  });
}

/** A made-up Fabric mod: its description, a class, a picture, a recipe and its words. */
export function madeUpFabricMod(): MadeUpOpened {
  return madeUpOpened('msm-made-up-mod.jar', {
    'fabric.mod.json': {
      json: {
        schemaVersion: 1,
        id: 'msm_made_up',
        version: '1.0.0',
        name: 'MSM Made-up Mod',
        description: 'A mod made up for MCSuperMods tests.',
        authors: ['MSM Tester', 'MSM Helper'],
        license: 'MIT',
        entrypoints: { main: ['dev.msm.madeup.MadeUp'] },
      },
    },
    'dev/msm/madeup/MadeUp.class': new Uint8Array([0xca, 0xfe, 0xba, 0xbe]),
    'assets/msm_made_up/textures/item/twig.png': makePng(),
    'assets/msm_made_up/lang/en_us.json': { json: { 'item.msm_made_up.twig': 'Made-up twig' } },
    'data/msm_made_up/recipe/twig.json': {
      json: {
        type: 'minecraft:crafting_shapeless',
        ingredients: ['minecraft:stick'],
        result: { id: 'msm_made_up:twig', count: 1 },
      },
    },
  });
}

/** The mapping's context over every built-in kind and target, no schema check. */
export function madeUpContext(extra: Partial<BringInContext> = {}): BringInContext {
  return {
    kinds: KINDS,
    targets: TARGETS,
    defaultTargetId,
    loadHistory: () => history(),
    ...extra,
  };
}

/** A stand-in bring-in platform over one made-up pack, with its calls recorded. */
export interface StubBringIn extends BringInPlatform {
  readonly open: ReturnType<typeof vi.fn<BringInPlatform['open']>>;
  readonly read: ReturnType<typeof vi.fn<BringInPlatform['read']>>;
  readonly close: ReturnType<typeof vi.fn<BringInPlatform['close']>>;
  /** Sends a progress event to the listeners. */
  progress(progress: BringInProgress): void;
}

/** Serves `made`'s files; `answer` in place of opening it. */
export function stubBringIn(
  made: MadeUpOpened | null,
  answer?: (request: Parameters<BringInPlatform['open']>[0]) => Promise<BringInOpenAnswer>,
  chunk = Number.POSITIVE_INFINITY,
): StubBringIn {
  const listeners = new Set<(progress: BringInProgress) => void>();
  const serve = async (path: string, from: number): Promise<BringInReadAnswer> => {
    if (made === null) return { path, ok: false, reason: 'not-found', message: 'Not there.' };
    try {
      const bytes = await made.read(path);
      const part = bytes.slice(from, Math.min(bytes.length, from + chunk));
      return { path, ok: true, bytes: part, from, size: bytes.length };
    } catch {
      return { path, ok: false, reason: 'not-found', message: 'Not there.' };
    }
  };
  return {
    open: vi.fn<BringInPlatform['open']>(
      answer ??
        (async () =>
          made === null
            ? { ok: false, cancelled: false, reason: 'Nothing to open.', kind: null }
            : { ok: true, opened: made.opened }),
    ),
    read: vi.fn<BringInPlatform['read']>(async (request) =>
      Promise.all(request.files.map((file) => serve(file.path, file.from ?? 0))),
    ),
    close: vi.fn<BringInPlatform['close']>(async () => {}),
    writeProject: vi.fn(async () => ({ ok: false as const, reason: 'Not in these tests.' })),
    gameSources: vi.fn(async () => ({ sources: [], cut: false })),
    registered: vi.fn(async () => null),
    onProgress(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    progress(progress) {
      for (const listener of listeners) listener(progress);
    },
  };
}
