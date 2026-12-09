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
      expect(files.map((file) => file.path)).toEqual(
        ['', '/turned_90', '/turned_180', '/turned_270'].flatMap((turn) => [
          `data/example/${folder}/build/town/castle${turn}.mcfunction`,
          `data/example/${folder}/build/town/castle${turn}/part_2.mcfunction`,
          `data/example/${folder}/build/town/castle${turn}/part_3.mcfunction`,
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
      parts.forEach((part, index) => {
        const source = bySource.get(lazy.buildingFunctionId(element.id, 0, index + 1)) as string;
        expect(placed(source).map((entry) => entry.structure)).toEqual(
          part.map((piece) => data.pieces[piece]?.structure),
        );
      });
      expect(files).toHaveLength(4 * (parts.length + 1));
    });

    it('counts a piece as a full one when nothing says how many entries it has', async () => {
      const { generated_entries: _entries, ...saved } = CASTLE.data as Record<string, Json>;
      const files = await buildingKind.lower(building(CASTLE.id, saved), target);
      // Three parts and the last step, four turns.
      expect(files).toHaveLength(16);
      const wrong = building(CASTLE.id, { ...saved, generated_entries: [1, 2] });
      expect(await buildingKind.lower(wrong, target)).toHaveLength(16);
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

    it('keeps loaded the columns under a part’s own pieces, in areas the game takes', async () => {
      const side = lazy.forceloadSide(facts.maxChunksPerForceload);
      expect(side).toBe(241);
      expect(lazy.forceloadSide(1)).toBe(1);
      const element = wide(11);
      const shape = lazy.readBuilding(element.data);
      const parts = lazy.buildingParts(shape.entries, facts.entriesPerPart);
      const files = await buildingKind.lower(element, target);
      const bySource = new Map(files.map((file) => [functionId(file, target), text(file)]));
      for (const turn of lazy.BUILDING_TURNS) {
        const map = turn.rotation === undefined ? undefined : facts.rotations[turn.rotation];
        parts.forEach((part, index) => {
          const added = areas(
            bySource.get(lazy.buildingFunctionId(element.id, turn, index + 1)) as string,
            'add',
          );
          expect(added.length).toBeGreaterThan(0);
          // The columns under the part's pieces, each a piece's size, cut at the building's.
          const key = (x: number, z: number): number => (x + 4096) * 8192 + (z + 4096);
          const wanted = new Set<number>();
          for (const at of part) {
            const piece = shape.pieces[at] as { offset: number[] };
            const fromX = (piece.offset[0] as number) - shape.origin[0];
            const fromZ = (piece.offset[2] as number) - shape.origin[2];
            const toX = fromX + Math.min(32, shape.size[0] - (piece.offset[0] as number)) - 1;
            const toZ = fromZ + Math.min(32, shape.size[2] - (piece.offset[2] as number)) - 1;
            for (let x = fromX; x <= toX; x += 1) {
              for (let z = fromZ; z <= toZ; z += 1) {
                const [tx, tz] = map === undefined ? [x, z] : apply(map, x, z);
                wanted.add(key(tx, tz));
              }
            }
          }
          // The columns the areas hold: none twice, none that is not under a piece of the part,
          // and none of those left out.
          const held = new Set<number>();
          let twice = 0;
          let stray = 0;
          let mostChunks = 0;
          for (const area of added) {
            expect(area.x2 - area.x1).toBeLessThan(side);
            expect(area.z2 - area.z1).toBeLessThan(side);
            // Wherever the spot lies in its chunk, the area is at most the game's count of chunks.
            for (let shiftX = 0; shiftX < 16; shiftX += 1) {
              for (let shiftZ = 0; shiftZ < 16; shiftZ += 1) {
                const across =
                  Math.floor((area.x2 + shiftX) / 16) - Math.floor((area.x1 + shiftX) / 16) + 1;
                const deep =
                  Math.floor((area.z2 + shiftZ) / 16) - Math.floor((area.z1 + shiftZ) / 16) + 1;
                mostChunks = Math.max(mostChunks, across * deep);
              }
            }
            for (let x = area.x1; x <= area.x2; x += 1) {
              for (let z = area.z1; z <= area.z2; z += 1) {
                if (held.has(key(x, z))) twice += 1;
                if (!wanted.has(key(x, z))) stray += 1;
                held.add(key(x, z));
              }
            }
          }
          expect(mostChunks).toBeLessThanOrEqual(facts.maxChunksPerForceload);
          expect([twice, stray]).toEqual([0, 0]);
          expect(held.size).toBe(wanted.size);
          // The next step lets exactly these areas go.
          expect(
            areas(
              bySource.get(lazy.buildingFunctionId(element.id, turn, index + 2)) as string,
              'remove',
            ),
          ).toEqual(added);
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
      expect(lazy.buildingForceloadAreas(shape, [0, 1], undefined, 241)).toEqual([
        { x1: 0, z1: 0, x2: 63, z2: 31 },
      ]);
      // A side of 17 blocks: two chunks a side at most.
      expect(lazy.buildingForceloadAreas(shape, [0, 1], undefined, 17)).toEqual([
        { x1: 0, z1: 0, x2: 16, z2: 16 },
        { x1: 0, z1: 17, x2: 16, z2: 31 },
        { x1: 17, z1: 0, x2: 31, z2: 16 },
        { x1: 17, z1: 17, x2: 31, z2: 31 },
        { x1: 32, z1: 0, x2: 48, z2: 16 },
        { x1: 32, z1: 17, x2: 48, z2: 31 },
        { x1: 49, z1: 0, x2: 63, z2: 16 },
        { x1: 49, z1: 17, x2: 63, z2: 31 },
      ]);
    });

    it('keeps the spot with a marker that moves a step a part', async () => {
      const files = await buildingKind.lower(CASTLE, target);
      const bySource = new Map(files.map((file) => [functionId(file, target), text(file)]));
      const tags = new Set<string>();
      for (const turn of lazy.BUILDING_TURNS) {
        const step = (n: number): string => lazy.buildingStepTag(CASTLE.id, turn, n);
        const marker = (n: number): string => `@e[type=minecraft:marker,tag=${step(n)}]`;
        const lines = (part: number): string[] =>
          (bySource.get(lazy.buildingFunctionId(CASTLE.id, turn, part)) as string)
            .trimEnd()
            .split('\n')
            .filter((line) => !line.startsWith('#'));
        for (const n of [2, 3]) {
          expect(step(n)).toMatch(/^[0-9A-Za-z_.+-]+$/);
          tags.add(step(n));
        }
        // The entry is run at the spot, by whoever calls it: nothing in it asks for a marker.
        const entry = lines(1);
        expect(entry.some((line) => line.includes('@e['))).toBe(false);
        expect(entry[0]).toBe('forceload add ~ ~');
        expect(entry.at(-2)).toBe(
          `summon minecraft:marker ~ ~ ~ {Tags:["msm.build","${step(2)}"]}`,
        );
        expect(entry.at(-1)).toBe(
          `schedule function ${lazy.buildingFunctionId(CASTLE.id, turn, 2)} 1t append`,
        );
        // Chunks first, then the pieces.
        expect(entry.findIndex((line) => line.startsWith('place template'))).toBeGreaterThan(
          entry.findLastIndex((line) => line.startsWith('forceload add')),
        );
        // A later part: every command as and at the markers of its step, then the step moves on.
        const second = lines(2);
        const here = `execute as ${marker(2)} at @s run `;
        const body = second.slice(0, -3);
        expect(body.every((line) => line.startsWith(here))).toBe(true);
        const commands = body.map((line) =>
          line.slice(here.length).split(' ').slice(0, 2).join(' '),
        );
        expect(commands).toEqual([
          'forceload remove',
          'forceload add',
          'forceload add',
          'place template',
        ]);
        expect(body[1]).toBe(`${here}forceload add ~ ~`);
        expect(second.slice(-3)).toEqual([
          `tag ${marker(2)} add ${step(3)}`,
          `tag ${marker(3)} remove ${step(2)}`,
          `schedule function ${lazy.buildingFunctionId(CASTLE.id, turn, 3)} 1t append`,
        ]);
        // The last step lets everything go and removes the markers.
        const last = lines(3);
        const there = `execute as ${marker(3)} at @s run `;
        expect(
          last.slice(0, -1).every((line) => line.startsWith(`${there}forceload remove `)),
        ).toBe(true);
        expect(last.at(-2)).toBe(`${there}forceload remove ~ ~`);
        expect(last.at(-1)).toBe(`kill ${marker(3)}`);
        expect(last.some((line) => line.includes('schedule'))).toBe(false);
      }
      // Two turns, or two steps, never share a tag; nor do two buildings whose ids differ only in
      // where a slash is.
      expect(tags.size).toBe(8);
      expect(lazy.buildingStepTag('a:b/c', 0, 2)).not.toBe(lazy.buildingStepTag('a:b_c', 0, 2));
      expect(lazy.buildingStepTag('a.b:c', 0, 2)).not.toBe(lazy.buildingStepTag('a:b/c', 0, 2));
    });

    it('names what it makes for a host’s checker', async () => {
      const files = await buildingKind.lower(CASTLE, target);
      const ids = lazy.buildingGeneratedIds(CASTLE, target);
      expect(ids.function).toEqual(files.map((file) => functionId(file, target)).sort());
      expect(ids.tag).toHaveLength(9);
      expect(ids.tag).toContain('msm.build');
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
