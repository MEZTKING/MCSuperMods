/**
 * The World designer's goldens through the preview engine (ADR 0139 D2; B923): every file the
 * worldgen plugin lowers a design to (Blank, the five Make a world flow presets and Like
 * Minecraft, on both targets; `packages/plugins/worldgen/test/fixtures/design/`) loads as a world
 * here, draws biomes, heights and ground, and leaves no `unsupported()` entry the design itself
 * caused. The goldens are read as files, so this package gains no dependency.
 *
 * Allowed: vanilla files the design names by id that are missing without the user's jar (the
 * overworld's functions, rules and noises), and notes inside vanilla's own files. With the Loom
 * cache's client jar of the target's version (read at test time, never kept), the same goldens
 * run again over vanilla's files, where nothing may be missing at all.
 */

import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { afterEach, describe, expect, it } from 'vitest';
import {
  buildColumns,
  createTerrainWorld,
  sampleBiomes,
  sampleHeights,
  type Unsupported,
  type WorldgenFileMap,
} from '../src';
import { forgetRegistries } from '../src/registries';
import { FACTS } from './fixture';
import { loomJars, readJarWorldgen } from './vanilla-jar';

afterEach(() => forgetRegistries());

const GOLDENS = new URL('../../plugins/worldgen/test/fixtures/design/', import.meta.url);

interface GoldenFile {
  readonly path: string;
  readonly contents: unknown;
}

/** The folder key of a path under `data/<ns>/` (`worldgen/noise`, `dimension_type`, ...). */
function folderLength(parts: readonly string[]): number {
  if (parts[0] === 'worldgen') return 2;
  if (parts[0] === 'tags') return parts[1] === 'worldgen' ? 3 : 2;
  return 1;
}

/** A golden's data pack files as the engine's map: folder key, then id, then JSON. */
function fileMap(files: readonly GoldenFile[]): WorldgenFileMap {
  const out: Record<string, Record<string, unknown>> = {};
  for (const file of files) {
    const match = /^data\/([^/]+)\/(.+)\.json$/.exec(file.path);
    if (match === null) continue;
    const [, namespace, rest] = match as unknown as [string, string, string];
    const parts = rest.split('/');
    const n = folderLength(parts);
    const folder = parts.slice(0, n).join('/');
    const entries = out[folder] ?? {};
    entries[`${namespace}:${parts.slice(n).join('/')}`] = file.contents;
    out[folder] = entries;
  }
  return out;
}

/** The goldens of one target: name, preset id and files. */
function goldensOf(targetId: string): { name: string; preset: string; files: GoldenFile[] }[] {
  const folder = new URL(`${targetId}/`, GOLDENS);
  return readdirSync(folder)
    .filter((file) => file.endsWith('.json'))
    .sort()
    .map((file) => {
      const name = file.slice(0, -'.json'.length);
      const files = JSON.parse(readFileSync(new URL(file, folder), 'utf8')) as GoldenFile[];
      return { name, preset: `demo:${name.replaceAll('-', '_')}`, files };
    });
}

/**
 * The notes the design caused: everything but a vanilla file missing without the jar, a note
 * inside a vanilla file, and vanilla's own biome layout named by id (drawn from the lists the
 * runtime's dev mode writes, which a test has not got).
 */
function designNotes(notes: readonly Unsupported[], withJar: boolean): Unsupported[] {
  return notes.filter((note) => {
    if (note.where.startsWith('minecraft:')) return false;
    if (note.kind === 'biome_source' && note.type === 'multi_noise.preset') return false;
    if (!withJar && note.kind === 'file' && /(^|\/)minecraft:/.test(note.type)) {
      return false;
    }
    return true;
  });
}

/** Loads a golden, draws it and returns the notes. */
function play(files: WorldgenFileMap, vanilla: WorldgenFileMap | null, preset: string) {
  const world = createTerrainWorld({
    files: { vanilla, project: files },
    source: { preset, dimension: 'minecraft:overworld' },
    seed: 12345n,
    facts: FACTS,
  });
  const region = { x0: -128, z0: -128, width: 256, depth: 256, step: 32 };
  const biomes = sampleBiomes(world, { ...region, y: 64 });
  const heights = sampleHeights(world, region, 'surface');
  const ground = buildColumns(
    world,
    { x0: 0, z0: 0, y0: world.minY, sizeX: 16, sizeY: Math.min(world.height, 256), sizeZ: 16 },
    'surface',
  );
  return { world, biomes, heights, ground };
}

/** The targets the goldens are written for: their folders. */
const TARGETS = readdirSync(GOLDENS, { withFileTypes: true })
  .filter((entry) => entry.isDirectory())
  .map((entry) => entry.name)
  .sort();

/** The Loom jar of a target's version, if the cache has one. */
function jarOf(targetId: string): string | null {
  const version = targetId.replace(/^mc-/, '');
  const jar = loomJars().find(
    (entry) => entry.version === version || entry.version.startsWith(`${version}-`),
  );
  return jar !== undefined && existsSync(jar.path) ? jar.path : null;
}

// Heavy: real engine work over 14 worlds (about 0.1 to 0.5 s each here); with a jar, the jar is
// read and parsed once per target. An explicit timeout, never a retry.
describe.each(TARGETS)('the World designer goldens on %s', { timeout: 120_000 }, (targetId) => {
  const goldens = goldensOf(targetId);

  it('has the seven goldens (and there are two targets)', () => {
    expect(TARGETS).toHaveLength(2);
    expect(goldens.map((golden) => golden.name)).toEqual([
      'blank',
      'caves',
      'empty-sky',
      'islands',
      'like-minecraft',
      'mountains',
      'one-biome',
    ]);
  });

  it.each(goldens.map((golden) => [golden.name, golden] as const))(
    '%s plays with no note the design caused',
    (_name, golden) => {
      const { world, biomes, heights, ground } = play(fileMap(golden.files), null, golden.preset);
      expect(world.generator).toBe('noise');
      expect(biomes.cells.length).toBeGreaterThan(0);
      expect(heights.length).toBe(64);
      expect(ground.blocks.length).toBe(ground.size.x * ground.size.y * ground.size.z);
      expect(designNotes([...world.unsupported(), ...ground.notes], false)).toEqual([]);
    },
  );

  const jar = jarOf(targetId);
  it.skipIf(jar === null).each(goldens.map((golden) => [golden.name, golden] as const))(
    '%s plays over vanilla files from the jar with nothing missing',
    (_name, golden) => {
      const vanilla = readJarWorldgen(jar as string);
      const { world, ground } = play(fileMap(golden.files), vanilla, golden.preset);
      expect(designNotes([...world.unsupported(), ...ground.notes], true)).toEqual([]);
      // MCSuperMods land draws land: some of the window is not air.
      if (golden.name !== 'empty-sky')
        expect(ground.blocks.some((block) => block !== 0)).toBe(true);
    },
  );
});
