/**
 * A stand-in host for **Change something in Minecraft** (ADR 0150): B1222's listing of made-up
 * paths at Minecraft's own places, answered with MSM's own bytes (stand-in pictures, a recipe, a
 * `sounds.json` and a language file written here). No Minecraft file, or part of one, is used.
 */

import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { createMemoryFileSystem, type Project, utf8 } from '@msm/core';
import type { ElementKind, TargetFacts } from '@msm/plugin-api';
import { builtInTargets, targetById } from '@msm/targets';
import { vi } from 'vitest';
import type { MinecraftFilesHost } from '../../../src/renderer/src/components/minecraft-files/use-minecraft-files';
import type { MinecraftListing } from '../../../src/renderer/src/minecraft-files/catalogue';
import { builtInPlugins } from '../../../src/renderer/src/plugins/built-in';
import { ProjectSession } from '../../../src/renderer/src/session/project-session';
import type {
  MinecraftFilesListing,
  PlatformAdapter,
  VanillaNames,
} from '../../../src/shared/platform';

/** Every built-in kind. */
export const KINDS: readonly ElementKind[] = builtInPlugins.flatMap(
  (plugin) => plugin.contributes.elementKinds ?? [],
);

/** The facts of each built-in target. */
export const TARGETS: readonly TargetFacts[] = builtInTargets.map((bundle) => bundle.target);

/** The start of a PNG of `width` by `height` (all the picker reads of one: its size). */
export function makePng(width: number, height: number): Uint8Array {
  const out = new Uint8Array(33);
  out.set([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 13, 0x49, 0x48, 0x44, 0x52]);
  const view = new DataView(out.buffer);
  view.setUint32(16, width);
  view.setUint32(20, height);
  return out;
}

/** Names in MSM's own words for a few things. */
export const NAMES: VanillaNames = {
  version: 'test',
  blocks: { 'minecraft:stone': 'Test stone', 'minecraft:stone_bricks': 'Test bricks' },
  items: { 'minecraft:stone_bricks': 'Test bricks item' },
  entityTypes: { 'minecraft:cow': 'Test cow' },
  biomes: {},
  effects: {},
  enchantments: {},
  potions: {},
  subtitles: { 'entity.cow.ambient': 'Test cow says hello' },
};

/** A listing of made-up files at Minecraft's own paths. */
export const LISTING: MinecraftListing = {
  version: 'test',
  jar: [
    { path: 'assets/minecraft/textures/block/stone.png', size: 100 },
    { path: 'assets/minecraft/textures/block/lava_still.png', size: 300 },
    { path: 'assets/minecraft/textures/block/lava_still.png.mcmeta', size: 20 },
    { path: 'assets/minecraft/textures/environment/sun.png', size: 50 },
    { path: 'assets/minecraft/texts/splashes.txt', size: 900 },
    { path: 'data/minecraft/recipe/stone_bricks.json', size: 80 },
    { path: 'data/minecraft/loot_table/entities/cow.json', size: 80 },
  ],
  store: [
    { key: 'minecraft/sounds.json', size: 600 },
    { key: 'minecraft/sounds/mob/cow/say1.ogg', size: 7000 },
    { key: 'minecraft/lang/de_de.json', size: 5000 },
  ],
};

const json = (value: unknown) => utf8.encode(JSON.stringify(value));

/** The stand-in recipe at Minecraft's `stone_bricks` path. */
export const RECIPE = {
  type: 'minecraft:crafting_shapeless',
  ingredients: ['minecraft:stone'],
  result: { id: 'minecraft:stone_bricks', count: 1 },
};

/** The stand-in sidecar of the moving picture. */
export const SIDECAR = json({ animation: { frametime: 4 } });

/** MSM's own bytes for the listing's paths. */
export const FILES: Readonly<Record<string, Uint8Array>> = {
  'assets/minecraft/textures/block/stone.png': makePng(16, 16),
  'assets/minecraft/textures/block/lava_still.png': makePng(16, 32),
  'assets/minecraft/textures/block/lava_still.png.mcmeta': SIDECAR,
  'assets/minecraft/textures/environment/sun.png': makePng(32, 32),
  'data/minecraft/recipe/stone_bricks.json': json(RECIPE),
  'data/minecraft/loot_table/entities/cow.json': json({ pools: [] }),
  'minecraft/sounds.json': json({
    'entity.cow.ambient': { sounds: ['mob/cow/say1'], subtitle: 'subtitles.entity.cow.ambient' },
  }),
  'minecraft/lang/de_de.json': json({ 'msm.one': 'Eins', 'msm.two': 'Zwei' }),
  'assets/minecraft/texts/splashes.txt': utf8.encode('Made by MSM!\nAnother line'),
};

/** The target the fixture's places are worked out for. */
export const TARGET = TARGETS[TARGETS.length - 1] as TargetFacts;

/** A host over the stand-ins; `listing: null` is a Minecraft folder not set up. */
export function fakeHost(
  options: { listing?: MinecraftFilesListing | null; project?: Project | null } = {},
): MinecraftFilesHost & {
  apply: ReturnType<typeof vi.fn<MinecraftFilesHost['apply']>>;
  paint: ReturnType<typeof vi.fn<MinecraftFilesHost['paint']>>;
  openSetUp: ReturnType<typeof vi.fn<MinecraftFilesHost['openSetUp']>>;
  reads: string[];
} {
  const reads: string[] = [];
  const listing =
    options.listing === undefined
      ? { version: LISTING.version, jar: [...LISTING.jar], store: [...LISTING.store] }
      : options.listing;
  return {
    mcVersion: 'test',
    target: TARGET,
    kinds: KINDS,
    project: options.project ?? null,
    namespace: 'demo',
    reads,
    listFiles: vi.fn(async () => listing),
    readFiles: vi.fn(async (paths: readonly string[]) =>
      paths.map((path) => {
        reads.push(path);
        const bytes = FILES[path];
        return bytes === undefined
          ? { path, ok: false as const, reason: 'not-found' as const }
          : { path, ok: true as const, bytes };
      }),
    ),
    names: vi.fn(async () => NAMES),
    apply: vi.fn<MinecraftFilesHost['apply']>(async () => {}),
    paint: vi.fn<MinecraftFilesHost['paint']>(),
    openSetUp: vi.fn<MinecraftFilesHost['openSetUp']>(),
  };
}

/** A vendored URL as a path (Vitest serves files under `/@fs/`). */
function vendoredPath(url: URL): string {
  if (url.protocol === 'file:') return fileURLToPath(url.href);
  const prefix = '/@fs/';
  if (url.pathname.startsWith(prefix))
    return decodeURIComponent(url.pathname.slice(prefix.length - 1));
  throw new Error(`Cannot read ${url.href} from the file system.`);
}

const unavailable = async (): Promise<never> => {
  throw new Error('Not available in this test.');
};

/** A session over an in-memory project folder, with a new project in it. */
export async function newMinecraftSession(): Promise<ProjectSession> {
  const rejecting = new Proxy({}, { get: () => unavailable });
  const own: Partial<PlatformAdapter> = {
    targets: {
      readVendored: async (targetId, key) => {
        const bundle = targetById(targetId);
        if (bundle === undefined) throw new Error(`Unknown target ${targetId}`);
        const url = bundle.vendored[key];
        if (url === undefined) throw new Error(`No vendored file ${key}`);
        const buffer = await readFile(vendoredPath(url));
        return new Uint8Array(buffer.buffer, buffer.byteOffset, buffer.byteLength);
      },
    },
    project: {
      openRoot: async () => ({ ok: true }),
      createRoot: async () => ({ ok: true }),
      closeRoot: async () => {},
      currentRoot: async () => '/projects/demo',
      recent: async () => [],
      openRecent: async () => ({ ok: false, reason: 'none' }),
      removeRecent: async () => {},
      clearRecent: async () => {},
    },
    fs: createMemoryFileSystem(),
  };
  const platform = new Proxy(own, {
    get: (target, key) => (key in target ? target[key as keyof PlatformAdapter] : rejecting),
  }) as PlatformAdapter;
  const session = new ProjectSession(platform, {
    plugins: builtInPlugins,
    targets: builtInTargets,
    now: () => '2026-01-01T00:00:00.000Z',
  });
  const opened = await session.newProject({ folder: '/projects/demo' });
  if (!opened.ok) throw new Error('No project.');
  return session;
}
