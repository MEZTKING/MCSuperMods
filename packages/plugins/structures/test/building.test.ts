/**
 * `msm:building` (ADR 0145 D2, A2, A3; B1121): the kind and its schema, the lowering in parts with
 * its goldens, the turns against the target's facts, the areas kept loaded, the marker's steps,
 * the offline function checker on both targets, the way back from lowered files, and that none of
 * it is reached from the plugin's entry but through the door.
 */
import { existsSync, readFileSync } from 'node:fs';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import type { Element, HorizontalMap, Json, OutputFile, TargetFacts } from '@msm/plugin-api';
import { createMcfunctionService, defaultFunctionUri } from '@msm/schemas/mcfunction';
import { builtInTargets, readVendoredJson } from '@msm/targets';
import { beforeAll, describe, expect, it } from 'vitest';
import plugin, {
  BUILDING_KIND,
  type BuildingModule,
  buildingEntriesExpander,
  buildingIfLoaded,
  buildingKind,
  loadBuilding,
  splitResourceLocation,
  structureKinds,
} from '../src/index';
import { blockingProblems, indexesFor } from './support';

/** Set `UPDATE_GOLDENS=1` to rewrite the expected files instead of comparing. */
const UPDATE = process.env.UPDATE_GOLDENS === '1';

const nodeReadFile = async (url: URL): Promise<Uint8Array> => readFile(url);
const fixturesRoot = new URL('./fixtures/', import.meta.url);

const building = (id: string, data: Json): Element => ({
  formatVersion: 1,
  id: id as Element['id'],
  kind: BUILDING_KIND,
  data,
  meta: { createdAt: '2026-01-01T00:00:00.000Z' },
});

/** A building of three pieces in two parts: the first two fill the budget exactly. */
const CASTLE = building('example:town/castle', {
  size: [40, 10, 70],
  origin: [20, 0, 35],
  pieces: [
    { structure: 'example:town/castle/piece_0_0_0', offset: [0, 0, 0] },
    { structure: 'example:town/castle/piece_0_0_1', offset: [0, 0, 32] },
    { structure: 'example:town/castle/piece_1_0_0', offset: [32, 0, 0] },
  ],
  generated_entries: [30_000, 20_000, 100],
});

/** A wide building on the grid with holes, for the areas: 16 by 2 by 16 cells, about half of them. */
function wide(seed: number): Element {
  let state = seed;
  const random = (): number => {
    state = (state * 1_103_515_245 + 12_345) % 2_147_483_648;
    return state / 2_147_483_648;
  };
  const pieces: Json[] = [];
  const entries: number[] = [];
  for (let i = 0; i < 16; i += 1) {
    for (let j = 0; j < 2; j += 1) {
      for (let k = 0; k < 16; k += 1) {
        if (random() < 0.5) continue;
        pieces.push({
          structure: `example:wide/piece_${i}_${j}_${k}`,
          offset: [i * 32, j * 32, k * 32],
        });
        entries.push(Math.floor(random() * 32_768));
      }
    }
  }
  return building('example:wide', {
    size: [500, 40, 512],
    origin: [250, 0, 256],
    pieces,
    generated_entries: entries,
  });
}

const text = (file: OutputFile): string => new TextDecoder().decode(file.contents as Uint8Array);

const functionId = (file: OutputFile, target: TargetFacts): string => {
  const match = new RegExp(`^data/([^/]+)/${target.folders.data.function}/(.+)\\.mcfunction$`).exec(
    file.path,
  );
  return `${match?.[1]}:${match?.[2]}`;
};

interface Placed {
  structure: string;
  x: number;
  y: number;
  z: number;
  rotation?: string;
}

const PLACE = /place template (\S+) ~(-?\d*) ~(-?\d*) ~(-?\d*)(?: (\S+))?$/;

/** The `place template` lines of a function, in order. */
function placed(source: string): Placed[] {
  const out: Placed[] = [];
  for (const line of source.split('\n')) {
    const match = PLACE.exec(line);
    if (match === null) continue;
    out.push({
      structure: match[1] as string,
      x: Number(match[2]),
      y: Number(match[3]),
      z: Number(match[4]),
      ...(match[5] === undefined ? {} : { rotation: match[5] }),
    });
  }
  return out;
}

interface Area {
  x1: number;
  z1: number;
  x2: number;
  z2: number;
}

const FORCELOAD = /forceload (add|remove) ~(-?\d*) ~(-?\d*) ~(-?\d*) ~(-?\d*)$/;

const QUERY = /forceload query ~(-?\d*) ~(-?\d*)$/;

/** The columns a function asks `forceload query` about, in order. */
function queried(source: string): [number, number][] {
  const out: [number, number][] = [];
  for (const line of source.split('\n')) {
    const match = QUERY.exec(line);
    if (match === null || !line.startsWith('execute as ')) continue;
    out.push([Number(match[1]), Number(match[2])]);
  }
  return out;
}

const LET_GO = /unless entity @s\[tag=(\S+)\] run forceload remove ~(-?\d*) ~(-?\d*)$/;

/** The chunks a function lets go of unless the marker is tagged, in order (not the spot's). */
function letGo(source: string): { x: number; z: number; kept: string }[] {
  const out: { x: number; z: number; kept: string }[] = [];
  for (const line of source.split('\n')) {
    const match = LET_GO.exec(line);
    if (match === null || match[1] === 'msm.build.spot') continue;
    out.push({ x: Number(match[2]), z: Number(match[3]), kept: match[1] as string });
  }
  return out;
}

/** The `forceload` areas a function adds or removes (not the spot's own column). */
function areas(source: string, what: 'add' | 'remove'): Area[] {
  const out: Area[] = [];
  for (const line of source.split('\n')) {
    const match = FORCELOAD.exec(line);
    if (match === null || match[1] !== what) continue;
    out.push({
      x1: Number(match[2]),
      z1: Number(match[3]),
      x2: Number(match[4]),
      z2: Number(match[5]),
    });
  }
  return out;
}

const apply = (map: HorizontalMap, x: number, z: number): [number, number] => [
  map.x[0] * x + map.x[1] * z + 0,
  map.z[0] * x + map.z[1] * z + 0,
];

let lazy: BuildingModule;

beforeAll(async () => {
  lazy = await loadBuilding();
});

describe('the kind msm:building', () => {
  it('is a kind of the plugin, after the structure template, with the live view', () => {
    expect(structureKinds.map((kind) => kind.id)).toEqual([
      'minecraft:structure_template',
      'msm:building',
      'minecraft:worldgen/template_pool',
      'minecraft:worldgen/structure',
      'minecraft:worldgen/structure_set',
      'minecraft:worldgen/processor_list',
    ]);
    expect(buildingKind).toMatchObject({
      id: 'msm:building',
      schema: 'msm:building',
      folder: 'building',
      previewKind: 'live_view',
      hiddenPaths: ['/generated_entries'],
    });
    expect(buildingKind.registry).toBeUndefined();
    expect(plugin.contributes.projectExpanders).toEqual([buildingEntriesExpander]);
  });

  it.each(builtInTargets.map((bundle) => [bundle.target.id, bundle] as const))(
    'validates against its schema on %s',
    async (_id, bundle) => {
      const indexes = await indexesFor(bundle);
      expect(
        blockingProblems(indexes, buildingKind.schema, buildingKind.defaultData as Json),
      ).toEqual([]);
      const full: Json = {
        ...(CASTLE.data as Record<string, Json>),
        pieces: [{ structure: 'example:hut', offset: [0, 0, 0] }],
        generated_entries: [9],
        source: { type: 'file', file_name: 'castle.litematic', format: 'litematic' },
        replaced: [
          { from: 'create:cogwheel', to: 'minecraft:oak_planks', count: 3, why: 'other_mod' },
        ],
      };
      expect(blockingProblems(indexes, buildingKind.schema, full)).toEqual([]);
      const errors = (data: Json): string[] =>
        blockingProblems(indexes, buildingKind.schema, data).map((problem) => problem.path ?? '');
      expect(errors({ size: [0, 1, 1], origin: [0, 0, 0], pieces: [] })).toEqual(['/size/0']);
      expect(errors({ size: [1, 1, 1], origin: [0, 0], pieces: [] })).toEqual(['/origin']);
      expect(errors({ size: [1, 1, 1], origin: [0, 0, 0] })).toEqual(['/pieces']);
      // A piece that is not in the project is an unknown id here, and an error of the checks.
      expect(
        errors({
          size: [1, 1, 1],
          origin: [0, 0, 0],
          pieces: [{ structure: 'example:nowhere', offset: [0, 0, 0] }],
        }),
      ).toEqual(['/pieces/0/structure']);
    },
  );

  it('lowers a building without pieces to nothing', async () => {
    for (const bundle of builtInTargets) {
      const files = await buildingKind.lower(
        building('demo:sample', buildingKind.defaultData as Json),
        bundle.target,
      );
      expect(files).toEqual([]);
    }
  });
});

describe.each(builtInTargets.map((bundle) => [bundle.target.id, bundle] as const))(
  'lowering a building for %s',
  (targetId, bundle) => {
    const target = bundle.target;
    const facts = target.placeTemplate;
    if (facts === undefined) throw new Error(`${targetId} has no place template facts`);
    const folder = target.folders.data.function;

    it('writes three pieces in two parts, as the goldens have them', async () => {
      const files = await buildingKind.lower(CASTLE, target);
      // The entry, the two parts and the last step, plain and turned three ways.
      expect(files.map((file) => file.path)).toEqual(
        ['', '/turned_90', '/turned_180', '/turned_270'].flatMap((turn) => [
          `data/example/${folder}/build/town/castle${turn}.mcfunction`,
          `data/example/${folder}/build/town/castle${turn}/part_2.mcfunction`,
          `data/example/${folder}/build/town/castle${turn}/part_3.mcfunction`,
          `data/example/${folder}/build/town/castle${turn}/part_4.mcfunction`,
        ]),
      );
      for (const file of files) {
        expect(file.layer).toBe('datapack');
        expect(file.language).toBe('mcfunction');
        expect(file.schema).toBeUndefined();
        const source = text(file);
        expect(source.endsWith('\n')).toBe(true);
        expect(source).not.toMatch(/\n\n|\r/);
        const url = new URL(
          `${targetId}/expected/building/${file.path.slice(`data/example/${folder}/build/`.length)}`,
          fixturesRoot,
        );
        if (UPDATE) {
          await mkdir(dirname(fileURLToPath(url)), { recursive: true });
          await writeFile(url, source);
        }
        // A checkout on Windows may hold the goldens with CRLF.
        expect(source).toBe((await readFile(url, 'utf8')).replace(/\r\n/g, '\n'));
      }
      // Deterministic.
      expect(await buildingKind.lower(CASTLE, target)).toEqual(files);
    });

    it('cuts the parts by the budget, in the pieces’ order', async () => {
      expect(lazy.buildingParts([30_000, 20_000, 100], facts.entriesPerPart)).toEqual([
        [0, 1],
        [2],
      ]);
      expect(lazy.buildingParts([], facts.entriesPerPart)).toEqual([]);
      // A piece over the budget by itself is a part of its own.
      expect(lazy.buildingParts([10, facts.entriesPerPart + 1, 10], facts.entriesPerPart)).toEqual([
        [0],
        [1],
        [2],
      ]);
      const element = wide(7);
      const data = element.data as { pieces: { structure: string }[]; generated_entries: number[] };
      const parts = lazy.buildingParts(data.generated_entries, facts.entriesPerPart);
      expect(parts.flat()).toEqual(data.pieces.map((_piece, index) => index));
      for (const part of parts) {
        const sum = part.reduce(
          (total, index) => total + (data.generated_entries[index] as number),
          0,
        );
        expect(sum <= facts.entriesPerPart || part.length === 1).toBe(true);
      }
      // And the functions place exactly those pieces, part by part.
      const files = await buildingKind.lower(element, target);
      const bySource = new Map(files.map((file) => [functionId(file, target), text(file)]));
      // The entry places nothing; step n + 1 places part n.
      expect(placed(bySource.get(lazy.buildingFunctionId(element.id, 0, 1)) as string)).toEqual([]);
      parts.forEach((part, index) => {
        const source = bySource.get(lazy.buildingFunctionId(element.id, 0, index + 2)) as string;
        expect(placed(source).map((entry) => entry.structure)).toEqual(
          part.map((piece) => data.pieces[piece]?.structure),
        );
      });
      expect(files).toHaveLength(4 * (parts.length + 2));
    });

    it('counts a piece as a full one when nothing says how many entries it has', async () => {
      const { generated_entries: _entries, ...saved } = CASTLE.data as Record<string, Json>;
      const files = await buildingKind.lower(building(CASTLE.id, saved), target);
      // The entry, three parts and the last step, four turns.
      expect(files).toHaveLength(20);
      const wrong = building(CASTLE.id, { ...saved, generated_entries: [1, 2] });
      expect(await buildingKind.lower(wrong, target)).toHaveLength(20);
    });

    it('places a turned building at the facts’ maps of the plain offsets', async () => {
      for (const element of [CASTLE, wide(3)]) {
        const files = await buildingKind.lower(element, target);
        const bySource = new Map(files.map((file) => [functionId(file, target), text(file)]));
        const origin = (element.data as { origin: number[] }).origin;
        const pieces = (element.data as { pieces: { structure: string; offset: number[] }[] })
          .pieces;
        const last = files.length / 4;
        for (const turn of lazy.BUILDING_TURNS) {
          const all: Placed[] = [];
          for (let part = 1; part <= last; part += 1) {
            all.push(
              ...placed(bySource.get(lazy.buildingFunctionId(element.id, turn, part)) as string),
            );
          }
          expect(all).toHaveLength(pieces.length);
          all.forEach((entry, index) => {
            const piece = pieces[index] as { structure: string; offset: number[] };
            const dx = (piece.offset[0] as number) - (origin[0] as number);
            const dz = (piece.offset[2] as number) - (origin[2] as number);
            const [x, z] =
              turn.rotation === undefined
                ? [dx, dz]
                : apply(facts.rotations[turn.rotation], dx, dz);
            expect(entry).toEqual({
              structure: piece.structure,
              x,
              y: (piece.offset[1] as number) - (origin[1] as number),
              z,
              ...(turn.rotation === undefined ? {} : { rotation: turn.rotation }),
            });
          });
        }
      }
    });

    it('keeps loaded the columns under a part’s pieces and the box the game checks, in areas the game takes', async () => {
      const side = lazy.forceloadSide(facts.maxChunksPerForceload);
      expect(side).toBe(241);
      expect(lazy.forceloadSide(1)).toBe(1);
      const element = wide(11);
      const shape = lazy.readBuilding(element.data);
      const parts = lazy.buildingParts(shape.entries, facts.entriesPerPart);
      const files = await buildingKind.lower(element, target);
      const bySource = new Map(files.map((file) => [functionId(file, target), text(file)]));
      const chunk = (value: number): number => Math.floor(value / 16);
      // Columns as cells of two flat grids, not sets of numbers: a part's areas hold hundreds of
      // thousands of columns, and sets of them, with an expect a chunk below, made this test time
      // out on a loaded runner (CI, 2026-12-10). The building is 512 blocks across, so a turned
      // column lies within 544 of the spot.
      const OFFSET = 544;
      const GRID = OFFSET * 2;
      const wanted = new Uint8Array(GRID * GRID);
      const held = new Uint8Array(GRID * GRID);
      const key = (x: number, z: number): number => {
        if (Math.abs(x) >= OFFSET || Math.abs(z) >= OFFSET) {
          throw new Error(`column ${x}, ${z} lies off the grid`);
        }
        return (x + OFFSET) * GRID + (z + OFFSET);
      };
      for (const turn of lazy.BUILDING_TURNS) {
        const map = turn.rotation === undefined ? undefined : facts.rotations[turn.rotation];
        parts.forEach((part, index) => {
          const step = index + 2;
          const source = bySource.get(lazy.buildingFunctionId(element.id, turn, step)) as string;
          const added = areas(source, 'add');
          expect(added.length).toBeGreaterThan(0);
          // The columns under the part's pieces, each a piece's size, cut at the building's, and
          // the box `place template` checks: from the piece's position by its size unturned, one
          // block past its end (measured, B1130b).
          wanted.fill(0);
          held.fill(0);
          let wantedSize = 0;
          const want = (k: number): void => {
            if (wanted[k] === 0) wantedSize += 1;
            wanted[k] = 1;
          };
          for (const at of part) {
            const piece = shape.pieces[at] as { offset: number[] };
            const fromX = (piece.offset[0] as number) - shape.origin[0];
            const fromZ = (piece.offset[2] as number) - shape.origin[2];
            const sizeX = Math.min(32, shape.size[0] - (piece.offset[0] as number));
            const sizeZ = Math.min(32, shape.size[2] - (piece.offset[2] as number));
            for (let x = fromX; x < fromX + sizeX; x += 1) {
              for (let z = fromZ; z < fromZ + sizeZ; z += 1) {
                const [tx, tz] = map === undefined ? [x, z] : apply(map, x, z);
                want(key(tx, tz));
              }
            }
            const [px, pz] = map === undefined ? [fromX, fromZ] : apply(map, fromX, fromZ);
            for (let x = px; x <= px + sizeX; x += 1) {
              for (let z = pz; z <= pz + sizeZ; z += 1) want(key(x, z));
            }
          }
          // The columns the areas hold: none twice, none that is not wanted, and none of those
          // left out.
          let heldSize = 0;
          let twice = 0;
          let stray = 0;
          let mostChunks = 0;
          for (const area of added) {
            expect(area.x2 - area.x1).toBeLessThan(side);
            expect(area.z2 - area.z1).toBeLessThan(side);
            // Wherever the spot lies in its chunk, the area is at most the game's count of chunks.
            for (let shiftX = 0; shiftX < 16; shiftX += 1) {
              for (let shiftZ = 0; shiftZ < 16; shiftZ += 1) {
                const across = chunk(area.x2 + shiftX) - chunk(area.x1 + shiftX) + 1;
                const deep = chunk(area.z2 + shiftZ) - chunk(area.z1 + shiftZ) + 1;
                mostChunks = Math.max(mostChunks, across * deep);
              }
            }
            for (let x = area.x1; x <= area.x2; x += 1) {
              for (let z = area.z1; z <= area.z2; z += 1) {
                const k = key(x, z);
                if (held[k] === 1) twice += 1;
                else heldSize += 1;
                if (wanted[k] === 0) stray += 1;
                held[k] = 1;
              }
            }
          }
          expect(mostChunks).toBeLessThanOrEqual(facts.maxChunksPerForceload);
          expect([twice, stray]).toEqual([0, 0]);
          expect(heldSize).toBe(wantedSize);
          // Before it loads them the step asks, for one column in every chunk of its areas
          // wherever the spot lies, whether it is forceloaded already, and tags the marker if so.
          const asked = queried(source);
          expect(asked).toEqual(lazy.buildingForceloadSamples(added));
          for (const [x, z] of asked) {
            expect(added.some((a) => a.x1 <= x && x <= a.x2 && a.z1 <= z && z <= a.z2)).toBe(true);
          }
          for (let shiftX = 0; shiftX < 16; shiftX += 4) {
            for (let shiftZ = 0; shiftZ < 16; shiftZ += 3) {
              const seen = new Set(
                asked.map(([x, z]) => key(chunk(x + shiftX), chunk(z + shiftZ))),
              );
              // Counted, then checked once: an expect per chunk made this test time out on a
              // loaded runner (CI, 2026-12-10).
              let unasked = 0;
              for (const area of added) {
                for (let cx = chunk(area.x1 + shiftX); cx <= chunk(area.x2 + shiftX); cx += 1) {
                  for (let cz = chunk(area.z1 + shiftZ); cz <= chunk(area.z2 + shiftZ); cz += 1) {
                    if (!seen.has(key(cx, cz))) unasked += 1;
                  }
                }
              }
              expect(unasked).toBe(0);
            }
          }
          const lines = source.split('\n');
          asked.forEach((_column, sample) => {
            const at = lines.findIndex((line) =>
              line.endsWith(` run tag @s add ${lazy.buildingKeptTag(step, sample)}`),
            );
            expect(at, `the tag of column ${sample}`).toBeGreaterThan(0);
            expect(lines[at]).toContain(
              ' run execute if score #msm.build.forced msm.build matches 1 run ',
            );
            expect(lines[at - 1]).toMatch(
              /run execute store result score #msm\.build\.forced msm\.build run forceload query ~-?\d* ~-?\d*$/,
            );
          });
          // The query comes before any chunk is added.
          expect(lines.findLastIndex((line) => line.includes('forceload query'))).toBeLessThan(
            lines.findIndex((line) => / run forceload add ~-?\d* /.test(line)),
          );
          // The next step lets go of exactly these columns' chunks, each unless it was kept.
          expect(
            letGo(bySource.get(lazy.buildingFunctionId(element.id, turn, step + 1)) as string),
          ).toEqual(
            asked.map(([x, z], sample) => ({ x, z, kept: lazy.buildingKeptTag(step, sample) })),
          );
        });
      }
    });

    it('splits an area that one command could not take', () => {
      const shape = lazy.readBuilding({
        size: [64, 1, 32],
        origin: [0, 0, 0],
        pieces: [
          { structure: 'example:a', offset: [0, 0, 0] },
          { structure: 'example:b', offset: [32, 0, 0] },
        ],
      });
      // The pieces and the box the game checks, one block past each piece's end.
      expect(lazy.buildingForceloadAreas(shape, [0, 1], undefined, 241)).toEqual([
        { x1: 0, z1: 0, x2: 64, z2: 32 },
      ]);
      // A side of 17 blocks: two chunks a side at most.
      expect(lazy.buildingForceloadAreas(shape, [0, 1], undefined, 17)).toEqual([
        { x1: 0, z1: 0, x2: 16, z2: 16 },
        { x1: 0, z1: 17, x2: 16, z2: 32 },
        { x1: 17, z1: 0, x2: 33, z2: 16 },
        { x1: 17, z1: 17, x2: 33, z2: 32 },
        { x1: 34, z1: 0, x2: 50, z2: 16 },
        { x1: 34, z1: 17, x2: 50, z2: 32 },
        { x1: 51, z1: 0, x2: 64, z2: 16 },
        { x1: 51, z1: 17, x2: 64, z2: 32 },
      ]);
      // Turned half way round, the piece fills (-31, -31) to (0, 0) but the game checks (0, 0)
      // to (32, 32): both are kept loaded (B1130 F1).
      const one = lazy.readBuilding({
        size: [32, 1, 32],
        origin: [0, 0, 0],
        pieces: [{ structure: 'example:a', offset: [0, 0, 0] }],
      });
      expect(lazy.buildingForceloadAreas(one, [0], facts.rotations['180'], 241)).toEqual([
        { x1: -31, z1: -31, x2: -1, z2: 0 },
        { x1: 0, z1: -31, x2: 0, z2: 32 },
        { x1: 1, z1: 0, x2: 32, z2: 32 },
      ]);
      expect(lazy.buildingForceloadSamples([{ x1: 0, z1: 0, x2: 40, z2: 3 }])).toEqual([
        [0, 0],
        [0, 3],
        [16, 0],
        [16, 3],
        [32, 0],
        [32, 3],
        [40, 0],
        [40, 3],
      ]);
    });

    it('keeps the spot with a marker that moves a step a part', async () => {
      const files = await buildingKind.lower(CASTLE, target);
      const bySource = new Map(files.map((file) => [functionId(file, target), text(file)]));
      const tags = new Set<string>();
      for (const turn of lazy.BUILDING_TURNS) {
        const step = (n: number): string => lazy.buildingStepTag(CASTLE.id, turn, n);
        const now = (n: number): string =>
          `@e[type=minecraft:marker,tag=${step(n)},tag=msm.build.now]`;
        const fn = (n: number): string => lazy.buildingFunctionId(CASTLE.id, turn, n);
        const lines = (part: number): string[] =>
          (bySource.get(fn(part)) as string)
            .trimEnd()
            .split('\n')
            .filter((line) => !line.startsWith('#'));
        for (const n of [2, 3, 4]) {
          expect(step(n)).toMatch(/^[0-9A-Za-z_.+-]+$/);
          tags.add(step(n));
        }
        // The entry is run at the spot, by whoever calls it: it asks for no marker and places
        // nothing; it notes whether the spot's chunk was forceloaded before, loads it and
        // leaves the marker (tagged when the chunk was kept already) for the first part.
        expect(lines(1)).toEqual([
          'scoreboard objectives add msm.build dummy',
          'execute store result score #msm.build.forced msm.build run forceload query ~ ~',
          'forceload add ~ ~',
          `execute unless score #msm.build.forced msm.build matches 1 run summon minecraft:marker ~ ~ ~ {Tags:["msm.build","${step(2)}"]}`,
          `execute if score #msm.build.forced msm.build matches 1 run summon minecraft:marker ~ ~ ~ {Tags:["msm.build","${step(2)}","msm.build.spot"]}`,
          `scoreboard players add #${step(2)}.n msm.build 1`,
          `schedule function ${fn(2)} 1t append`,
        ]);
        for (const n of [2, 3, 4]) {
          const body = lines(n);
          // One marker of the step a run; none seen (its chunk's entities not loaded yet): the
          // same step again next tick, at most BUILDING_MARKER_WAIT times (B1130 F2), then the
          // markers counted as waiting are let go and the wait starts afresh.
          const giveUp = lazy.BUILDING_MARKER_WAIT + 1;
          expect(body.slice(0, 8)).toEqual([
            `tag @e[type=minecraft:marker,tag=${step(n)},limit=1] add msm.build.now`,
            `execute store result score #msm.build.found msm.build if entity ${now(n)}`,
            `execute if score #msm.build.found msm.build matches 0 run scoreboard players add #${step(n)} msm.build 1`,
            `execute if score #msm.build.found msm.build matches 0 if score #${step(n)} msm.build matches ..${lazy.BUILDING_MARKER_WAIT} run schedule function ${fn(n)} 1t append`,
            `execute if score #${step(n)} msm.build matches ${giveUp}.. run scoreboard players reset #${step(n)}.n msm.build`,
            `execute if score #${step(n)} msm.build matches ${giveUp}.. run scoreboard players reset #${step(n)} msm.build`,
            `execute if score #msm.build.found msm.build matches 1 run scoreboard players reset #${step(n)} msm.build`,
            `execute if score #msm.build.found msm.build matches 1 run scoreboard players remove #${step(n)}.n msm.build 1`,
          ]);
          // The game keeps one call of a function a tick, so two runs of a turn at once share
          // its calls: the step comes again while another marker waits at it.
          const again = `execute if score #msm.build.found msm.build matches 1 if score #${step(n)}.n msm.build matches 1.. run schedule function ${fn(n)} 1t append`;
          expect(body.at(-1)).toBe(again);
          const here = `execute as ${now(n)} at @s run `;
          if (n === 4) {
            // The last step lets everything go, the spot's chunk unless it was kept, and
            // removes the marker.
            const rest = body.slice(8, -1);
            expect(rest.slice(0, -1).every((line) => line.startsWith(here))).toBe(true);
            expect(
              rest.slice(0, -2).every((line) => / run forceload remove ~-?\d* ~-?\d*$/.test(line)),
            ).toBe(true);
            expect(rest.at(-2)).toBe(
              `${here}execute as @s unless entity @s[tag=msm.build.spot] run forceload remove ~ ~`,
            );
            expect(rest.at(-1)).toBe(`kill ${now(4)}`);
            expect(rest.some((line) => line.includes('schedule'))).toBe(false);
            expect(body.filter((line) => line.includes('schedule'))).toHaveLength(2);
            continue;
          }
          // A part: every command as and at the marker it took, then the step moves on.
          const middle = body.slice(8, -6);
          expect(middle.every((line) => line.startsWith(here))).toBe(true);
          const kinds = [
            ...new Set(
              middle.map((line) => {
                const command = line.slice(here.length);
                if (command.includes(' run forceload remove ')) return 'let go';
                if (command.includes(' run forceload query ')) return 'ask';
                if (command.includes(' run tag @s add ')) return 'tag';
                return command.split(' ').slice(0, 2).join(' ');
              }),
            ),
          ];
          expect(kinds).toEqual(
            n === 2
              ? ['ask', 'tag', 'forceload add', 'place template']
              : ['let go', 'ask', 'tag', 'forceload add', 'place template'],
          );
          expect(body.slice(-6)).toEqual([
            `tag ${now(n)} add ${step(n + 1)}`,
            `tag ${now(n)} remove ${step(n)}`,
            `tag ${now(n + 1)} remove msm.build.now`,
            `execute if score #msm.build.found msm.build matches 1 run scoreboard players add #${step(n + 1)}.n msm.build 1`,
            `execute if score #msm.build.found msm.build matches 1 run schedule function ${fn(n + 1)} 1t append`,
            again,
          ]);
        }
      }
      // Two turns, or two steps, never share a tag; nor do two buildings whose ids differ only in
      // where a slash is.
      expect(tags.size).toBe(12);
      expect(lazy.buildingStepTag('a:b/c', 0, 2)).not.toBe(lazy.buildingStepTag('a:b_c', 0, 2));
      expect(lazy.buildingStepTag('a.b:c', 0, 2)).not.toBe(lazy.buildingStepTag('a:b/c', 0, 2));
    });

    it('names what it makes for a host’s checker', async () => {
      const files = await buildingKind.lower(CASTLE, target);
      const ids = lazy.buildingGeneratedIds(CASTLE, target);
      expect(ids.function).toEqual(files.map((file) => functionId(file, target)).sort());
      // Every tag the functions name, and no other.
      const named = new Set<string>();
      for (const file of files) {
        for (const match of text(file).matchAll(
          /tag=([^,\]]+)|(?:add|remove) (msm\.build\S*)$|"(msm\.build[^"]*)"/gm,
        )) {
          named.add((match[1] ?? match[2] ?? match[3]) as string);
        }
      }
      expect(ids.tag).toEqual([...named].sort());
      expect(ids.tag).toContain('msm.build');
      expect(ids.objective).toEqual(['msm.build']);
      // The saved element with the pieces' counts gives the same.
      const { generated_entries: _entries, ...saved } = CASTLE.data as Record<string, Json>;
      expect(
        lazy.buildingGeneratedIds(building(CASTLE.id, saved), target, [30_000, 20_000, 100]),
      ).toEqual(ids);
      expect(
        lazy.buildingGeneratedIds(building('demo:empty', buildingKind.defaultData as Json), target),
      ).toEqual({
        function: [],
        tag: [],
        objective: [],
      });
    });

    it('reads the buildings back out of the lowered files', async () => {
      const elements = [wide(5), CASTLE];
      const files = (
        await Promise.all(elements.map((element) => buildingKind.lower(element, target)))
      ).flat();
      const found = lazy.loweredBuildings(files, target);
      expect(found.map((entry) => entry.id)).toEqual(['example:town/castle', 'example:wide']);
      for (const element of elements) {
        const data = element.data as { size: number[]; origin: number[]; pieces: Json[] };
        expect(found.find((entry) => entry.id === element.id)).toEqual({
          id: element.id,
          size: data.size,
          origin: data.origin,
          pieces: data.pieces,
        });
      }
      expect(lazy.loweredBuildings([], target)).toEqual([]);
      // A function that only opens like a building's is no building, and costs nothing to read.
      const fake = (id: string): OutputFile => ({
        path: `data/example/${folder}/build/fake.mcfunction`,
        contents: new TextEncoder().encode(
          `# msm:building {"id":${JSON.stringify(id)},"origin":[0,0,0],"parts":1000000000,"size":[1,1,1]}\nsay hello\n`,
        ),
        layer: 'datapack',
        language: 'mcfunction',
      });
      expect(lazy.loweredBuildings([fake('example:fake')], target)).toEqual([]);
      expect(lazy.loweredBuildings([fake('Not An Id')], target)).toEqual([]);
    });

    it('passes the offline function checker, line for line', async () => {
      const [commands, blocks, registries, mcdocSymbols] = await Promise.all([
        readVendoredJson(bundle, 'mcmetaCommands', nodeReadFile),
        readVendoredJson(bundle, 'mcmetaBlocks', nodeReadFile),
        readVendoredJson(bundle, 'mcmetaRegistries', nodeReadFile),
        readVendoredJson(bundle, 'vanillaMcdocSymbols', nodeReadFile),
      ]);
      const service = await createMcfunctionService(
        { commands, blocks, registries: registries as Record<string, string[]> } as never,
        { mcVersion: target.mcVersion, mcdocSymbols },
      );
      for (const element of [CASTLE, wide(2)]) {
        const ids = lazy.buildingGeneratedIds(element, target);
        const projectIds = {
          function: ids.function,
          tag: ids.tag,
          objective: ids.objective,
          structure: (element.data as { pieces: { structure: string }[] }).pieces.map(
            (piece) => piece.structure,
          ),
        };
        const files = await buildingKind.lower(element, target);
        expect(files.length).toBeGreaterThan(0);
        for (const file of files) {
          const source = text(file).replace(/\n$/, '');
          const [namespace, path] = functionId(file, target).split(':') as [string, string];
          const found = await service.check(source, {
            uri: defaultFunctionUri(namespace, path, folder),
            projectIds,
          });
          expect(
            found.map((problem) => `${file.path}: ${problem.message}`),
            file.path,
          ).toEqual([]);
          // Without the project's ids the checker still reads every line: it only misses the ids.
          const bare = await service.check(source, {
            uri: defaultFunctionUri(namespace, path, folder),
            projectIds: {},
          });
          expect(bare.filter((problem) => problem.severity === 'error')).toEqual([]);
        }
      }
    }, 240_000);

    it('refuses what it cannot lower, by name', async () => {
      const lower = (element: Element, facts: TargetFacts = target): Promise<OutputFile[]> =>
        Promise.resolve().then(() => buildingKind.lower(element, facts));
      const { placeTemplate: _place, ...without } = target;
      await expect(lower(CASTLE, without as TargetFacts)).rejects.toThrow(
        /has no place template facts \(plugin API 1\.45\.0\)/,
      );
      await expect(lower(CASTLE, without as TargetFacts)).rejects.toBeInstanceOf(
        lazy.BuildingLoweringError,
      );
      const forms = { ...target.commands?.forms, place_template: undefined };
      await expect(
        lower(CASTLE, {
          ...target,
          commands: { ...target.commands, forms },
        } as unknown as TargetFacts),
      ).rejects.toThrow(/has no command form "place_template"/);
      await expect(
        lower(
          building('example:bad', {
            size: [1, 1, 1],
            origin: [0, 0, 0],
            pieces: [{ offset: [0, 0, 0] }],
          }),
        ),
      ).rejects.toThrow(/example:bad cannot be lowered: piece 1 could not be read/);
      await expect(lower(building('example:bad', { pieces: [] }))).rejects.toThrow(
        /its size, its origin could not be read/,
      );
      await expect(
        lower(
          building('example:bad', {
            size: [1, 1, 1],
            origin: [0, 0, 0],
            pieces: [{ structure: 'Not An Id', offset: [0, 0, 0] }],
          }),
        ),
      ).rejects.toThrow(/Invalid element id/);
    });

    it('takes and refuses the ids the plugin’s own id check does, in the same words', () => {
      // The building's code has an id check of its own (see `BuildingLoweringError`).
      for (const id of [
        'example:castle',
        'example:town/castle',
        'my-mod.x:a_b/c.d-e',
        '',
        'castle',
        ':castle',
        'example:',
        'Example:castle',
        'example:Castle',
        'example:town//castle',
        'example:/castle',
        'example:castle/',
        'example:../castle',
        'example:town/./castle',
        'example:town castle',
        'a:b:c',
      ]) {
        let split: { namespace: string; path: string } | undefined;
        let refusal: string | undefined;
        try {
          split = splitResourceLocation(id);
        } catch (error) {
          refusal = (error as Error).message;
        }
        if (split !== undefined) {
          expect(lazy.buildingFunctionId(id, 0), id).toBe(`${split.namespace}:build/${split.path}`);
        } else {
          expect(() => lazy.buildingFunctionId(id, 0), id).toThrow(lazy.BuildingLoweringError);
          expect(() => lazy.buildingFunctionId(id, 0), id).toThrow(refusal as string);
        }
      }
    });
  },
);

describe('the door', () => {
  const src = fileURLToPath(new URL('../src/', import.meta.url));

  /** The files a source brings in with a static value import or re-export, by path. */
  function staticImports(path: string): string[] {
    const source = readFileSync(path, 'utf8');
    const out: string[] = [];
    const statement =
      /(?:^|[\n;])\s*(?:import|export)\s+(?!type\b)[^;'"]*?\bfrom\s*['"](\.[^'"]+)['"]/g;
    for (const match of source.matchAll(statement)) {
      const base = join(dirname(path), match[1] as string);
      const file = [`${base}.ts`, join(base, 'index.ts')].find((candidate) =>
        existsSync(candidate),
      );
      if (file !== undefined) out.push(file);
    }
    return out;
  }

  it('is the only way to the building’s code: the entry reaches none of it statically', () => {
    const seen = new Set<string>();
    const queue = [join(src, 'index.ts')];
    while (queue.length > 0) {
      const path = queue.pop() as string;
      if (seen.has(path)) continue;
      seen.add(path);
      queue.push(...staticImports(path));
    }
    const eager = [...seen].map((path) => path.slice(src.length).split('\\').join('/'));
    expect(eager).toContain('kinds/building.ts');
    for (const lazyFile of [
      'building.ts',
      'lowering/building.ts',
      'validators-building.ts',
      'exporters-building.ts',
    ]) {
      expect(eager, lazyFile).not.toContain(lazyFile);
    }
    expect(eager.filter((path) => path.startsWith('formats/'))).toEqual([]);
    // And the walk does see static imports: the lazy module's own are found.
    expect(
      staticImports(join(src, 'building.ts')).map((path) =>
        path.slice(src.length).split('\\').join('/'),
      ),
    ).toEqual(['exporters-building.ts', 'lowering/building.ts', 'validators-building.ts']);
  });

  it('shares no module with the entry: the building’s code imports no value from the rest', () => {
    // A module both sides import by value is split out of the entry's chunk with all it imports;
    // that cost about 2.3 KB of first paint when the building's code took four small things.
    const lazyFiles = [
      'building.ts',
      'lowering/building.ts',
      'validators-building.ts',
      'exporters-building.ts',
    ];
    for (const lazyFile of lazyFiles) {
      const imported = staticImports(join(src, lazyFile)).map((path) =>
        path.slice(src.length).split('\\').join('/'),
      );
      expect(
        imported.filter((path) => !lazyFiles.includes(path)),
        lazyFile,
      ).toEqual([]);
    }
  });

  it('loads once and says when it has', async () => {
    const first = loadBuilding();
    expect(loadBuilding()).toBe(first);
    expect(buildingIfLoaded()).toBe(await first);
    expect(typeof (await first).lowerBuilding).toBe('function');
  });
});
