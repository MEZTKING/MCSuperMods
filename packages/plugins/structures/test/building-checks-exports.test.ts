/**
 * `msm:building` beside its lowering (ADR 0145 D2, D3, D12, A2; B1121): the four checks, the entry
 * counts the expander writes, and the building-level exporters, whose files are read back by the
 * formats' own readers.
 */
import type {
  Element,
  ExpansionResult,
  ExporterInput,
  Json,
  OutputFile,
  Problem,
  Target,
} from '@msm/plugin-api';
import { builtInTargets, type TargetBundle } from '@msm/targets';
import { describe, expect, it } from 'vitest';
import {
  type CopiedBlocks,
  readLitematic,
  readSchem,
  readStructureNbt,
} from '../src/formats/index';
import plugin, {
  BUILDING_KIND,
  buildingEntriesExpander,
  buildingExporters,
  buildingKind,
  buildingValidators,
  loadBuilding,
  readNbt,
  STRUCTURE_TEMPLATE_KIND,
  structureExporters,
  structureTemplateKind,
  structureValidators,
} from '../src/index';

import { expectWellFormed, snbt } from './formats/support/compare';

const target: Target = (builtInTargets[0] as TargetBundle).target;
const registry = { has: () => true, ids: () => [] as string[] };

const el = (kind: string, id: string, data: Json): Element => ({
  formatVersion: 1,
  id: id as Element['id'],
  kind,
  data,
  meta: { createdAt: '2026-01-01T00:00:00.000Z' },
});

interface TemplateJson {
  size: [number, number, number];
  palette: string[];
  blocks: [number, number, number, number][];
  block_entities?: { pos: [number, number, number]; nbt: string }[];
  entities?: { pos: [number, number, number]; block_pos: [number, number, number]; nbt: string }[];
}

/** Three pieces of a small hall: 40 by 3 by 40, cut at 32. */
const PIECES: { id: string; offset: [number, number, number]; data: TemplateJson }[] = [
  {
    id: 'example:hall/piece_0_0_0',
    offset: [0, 0, 0],
    data: {
      size: [32, 3, 32],
      palette: [
        'minecraft:stone_bricks',
        'minecraft:chest[facing=south,type=single,waterlogged=false]',
        'minecraft:oak_stairs[facing=east,half=bottom,shape=straight,waterlogged=false]',
      ],
      blocks: [
        [0, 0, 0, 0],
        [31, 0, 0, 0],
        [0, 0, 31, 0],
        [31, 0, 31, 0],
        [5, 1, 7, 1],
        [31, 2, 31, 2],
      ],
      block_entities: [
        {
          pos: [5, 1, 7],
          nbt: '{Items:[{Slot:0b,count:3,id:"minecraft:bread"}],id:"minecraft:chest"}',
        },
      ],
      entities: [
        {
          pos: [10.5, 1.0, 12.5],
          block_pos: [10, 1, 12],
          nbt: '{id:"minecraft:armor_stand",Rotation:[90.0f,0.0f]}',
        },
      ],
    },
  },
  {
    id: 'example:hall/piece_0_0_1',
    offset: [0, 0, 32],
    data: {
      size: [32, 3, 8],
      palette: ['minecraft:oak_planks', 'minecraft:stone_bricks'],
      blocks: [
        [0, 0, 0, 1],
        [31, 0, 7, 1],
        [16, 2, 4, 0],
      ],
    },
  },
  {
    id: 'example:hall/piece_1_0_0',
    offset: [32, 0, 0],
    data: {
      size: [8, 3, 32],
      palette: ['minecraft:glass', 'minecraft:oak_planks'],
      blocks: [
        [0, 0, 0, 1],
        [7, 2, 31, 0],
      ],
    },
  },
];

const HALL = el(BUILDING_KIND, 'example:hall', {
  size: [40, 3, 40],
  origin: [20, 0, 20],
  pieces: PIECES.map((piece) => ({ structure: piece.id, offset: piece.offset })),
});

const pieceElements = (): Element[] =>
  PIECES.map((piece) => el(STRUCTURE_TEMPLATE_KIND, piece.id, piece.data as unknown as Json));

/** Runs one building check through its validator. */
async function check(name: string, elements: Element[]): Promise<Problem[]> {
  const validator = buildingValidators.find(
    (entry) => entry.id === `msm.structures.building-${name}`,
  );
  if (validator === undefined) throw new Error(`no validator ${name}`);
  return validator.validate({ elements, target, registry });
}

describe('the building checks', () => {
  it('are four validators of the plugin, one a code', () => {
    expect(buildingValidators.map((entry) => entry.id)).toEqual([
      'msm.structures.building-piece-missing',
      'msm.structures.building-piece-too-large',
      'msm.structures.building-too-large',
      'msm.structures.building-blocks-replaced',
    ]);
    expect(structureValidators.slice(-4)).toEqual([...buildingValidators]);
    for (const validator of buildingValidators) {
      expect(validator.kinds).toEqual(['msm:building', 'minecraft:structure_template']);
      // A project without a building answers at once, without loading anything.
      expect(validator.validate({ elements: pieceElements(), target, registry })).toEqual([]);
    }
  });

  it('find nothing wrong with a whole building', async () => {
    const elements = [HALL, ...pieceElements()];
    for (const name of ['piece-missing', 'piece-too-large', 'too-large', 'blocks-replaced']) {
      expect(await check(name, elements), name).toEqual([]);
    }
  });

  it('buildings.piece-missing: an error for a piece that is not in the project', async () => {
    const [first, , third] = pieceElements();
    const problems = await check('piece-missing', [HALL, first as Element, third as Element]);
    expect(problems).toEqual([
      {
        severity: 'error',
        code: 'buildings.piece-missing',
        elementId: 'example:hall',
        elementKind: 'msm:building',
        path: '/pieces/1/structure',
        message: expect.stringContaining(
          'the piece example:hall/piece_0_0_1 is not in the project',
        ),
      },
    ]);
    // An element of another kind with the piece's id is not the piece.
    const impostor = el('minecraft:function', 'example:hall/piece_0_0_1', { lines: [] });
    expect(
      await check('piece-missing', [HALL, first as Element, third as Element, impostor]),
    ).toHaveLength(1);
  });

  it('buildings.piece-too-large: an error past 32 on an axis', async () => {
    const elements = pieceElements();
    const big = el(STRUCTURE_TEMPLATE_KIND, PIECES[2]?.id as string, {
      ...(PIECES[2]?.data as unknown as Record<string, Json>),
      size: [8, 33, 32],
    });
    expect(
      await check('piece-too-large', [HALL, elements[0] as Element, elements[1] as Element, big]),
    ).toEqual([
      {
        severity: 'error',
        code: 'buildings.piece-too-large',
        elementId: 'example:hall',
        elementKind: 'msm:building',
        path: '/pieces/2/structure',
        message: expect.stringContaining(
          'the piece example:hall/piece_1_0_0 is 8 by 33 by 32 blocks',
        ),
      },
    ]);
    // Exactly 32 is a whole piece.
    const whole = el(STRUCTURE_TEMPLATE_KIND, PIECES[2]?.id as string, {
      ...(PIECES[2]?.data as unknown as Record<string, Json>),
      size: [32, 32, 32],
    });
    expect(
      await check('piece-too-large', [HALL, elements[0] as Element, elements[1] as Element, whole]),
    ).toEqual([]);
  });

  it('buildings.too-large: a warning past the box, the blocks or the pieces', async () => {
    const data = HALL.data as Record<string, Json>;
    const wide = el(BUILDING_KIND, 'example:hall', { ...data, size: [513, 384, 512] });
    expect(await check('too-large', [wide, ...pieceElements()])).toEqual([
      {
        severity: 'warning',
        code: 'buildings.too-large',
        elementId: 'example:hall',
        elementKind: 'msm:building',
        path: '/size',
        message: expect.stringContaining('513 by 384 by 512 blocks, past 512 by 384 by 512'),
      },
    ]);
    expect(
      await check('too-large', [
        el(BUILDING_KIND, 'example:hall', { ...data, size: [512, 384, 512] }),
      ]),
    ).toEqual([]);
    // Past 500,000 blocks: one piece listing 500,001 of them.
    const heavy = el(STRUCTURE_TEMPLATE_KIND, 'example:heavy', {
      size: [32, 32, 32],
      palette: ['minecraft:stone'],
      blocks: Array.from({ length: 500_001 }, () => [0, 0, 0, 0]),
    });
    const one = el(BUILDING_KIND, 'example:one', {
      size: [32, 32, 32],
      origin: [0, 0, 0],
      pieces: [{ structure: 'example:heavy', offset: [0, 0, 0] }],
    });
    expect(await check('too-large', [one, heavy])).toEqual([
      expect.objectContaining({
        severity: 'warning',
        code: 'buildings.too-large',
        path: '/pieces',
        message: expect.stringContaining('500,001 blocks, past 500,000'),
      }),
    ]);
    // Past 1,000 pieces.
    const many = el(BUILDING_KIND, 'example:many', {
      size: [32, 32, 32],
      origin: [0, 0, 0],
      pieces: Array.from({ length: 1001 }, () => ({
        structure: 'example:heavy',
        offset: [0, 0, 0],
      })),
    });
    const light = el(STRUCTURE_TEMPLATE_KIND, 'example:heavy', {
      size: [1, 1, 1],
      palette: ['minecraft:stone'],
      blocks: [[0, 0, 0, 0]],
    });
    expect(await check('too-large', [many, light])).toEqual([
      expect.objectContaining({
        severity: 'warning',
        path: '/pieces',
        message: expect.stringContaining('1,001 pieces, past 1,000'),
      }),
    ]);
  });

  it('buildings.blocks-replaced: an info with the count', async () => {
    const data = HALL.data as Record<string, Json>;
    const replaced = el(BUILDING_KIND, 'example:hall', {
      ...data,
      replaced: [
        { from: 'create:cogwheel', to: 'minecraft:oak_planks', count: 40, why: 'other_mod' },
        { from: 'minecraft:grass', to: 'minecraft:short_grass', count: 2, why: 'renamed' },
      ],
    });
    expect(await check('blocks-replaced', [replaced, ...pieceElements()])).toEqual([
      {
        severity: 'info',
        code: 'buildings.blocks-replaced',
        elementId: 'example:hall',
        elementKind: 'msm:building',
        path: '/replaced',
        message: expect.stringContaining(
          '42 blocks were changed when the building was copied (2 kinds',
        ),
      },
    ]);
    const none = el(BUILDING_KIND, 'example:hall', { ...data, replaced: [] });
    expect(await check('blocks-replaced', [none])).toEqual([]);
  });
});

describe('the entry counts', () => {
  it('answer at once for a project without a building', () => {
    expect(buildingEntriesExpander.id).toBe('msm.structures.building-entries');
    expect(buildingEntriesExpander.kinds).toEqual(['msm:building', 'minecraft:structure_template']);
    expect(buildingEntriesExpander.expand({ elements: pieceElements(), target })).toEqual({
      patches: [],
      problems: [],
    });
  });

  it('write one count a piece on the building’s lowered copy, and the parts follow them', async () => {
    const stray = el(BUILDING_KIND, 'example:stray', {
      size: [1, 1, 1],
      origin: [0, 0, 0],
      pieces: [
        { structure: 'example:nowhere', offset: [0, 0, 0] },
        { structure: PIECES[1]?.id as string, offset: [0, 0, 0] },
      ],
    });
    const empty = el(BUILDING_KIND, 'example:empty', buildingKind.defaultData as Json);
    const result = (await buildingEntriesExpander.expand({
      elements: [HALL, ...pieceElements(), stray, empty],
      target,
    })) as ExpansionResult;
    expect(result).toEqual({
      patches: [
        {
          elementId: 'example:hall',
          path: ['generated_entries'],
          value: [6, 3, 2],
          origin: { elementId: 'example:hall', pointer: '/pieces' },
        },
        {
          elementId: 'example:stray',
          path: ['generated_entries'],
          // A piece that is not in the project counts as a full one.
          value: [32_768, 3],
          origin: { elementId: 'example:stray', pointer: '/pieces' },
        },
      ],
      problems: [],
    });
    // The lowered copy places all three pieces in one part; the saved one needs a part each
    // (each turn: the entry, the parts and the last step).
    const patched = el(BUILDING_KIND, HALL.id, {
      ...(HALL.data as Record<string, Json>),
      generated_entries: result.patches[0]?.value as Json,
    });
    expect(await buildingKind.lower(patched, target)).toHaveLength(4 * 3);
    expect(await buildingKind.lower(HALL, target)).toHaveLength(4 * 5);
  });
});

/** A memory sink and reporter for one exporter run. */
function run(files: OutputFile[]): {
  input: ExporterInput;
  written: Map<string, Uint8Array>;
  problems: Problem[];
} {
  const written = new Map<string, Uint8Array>();
  const problems: Problem[] = [];
  return {
    written,
    problems,
    input: {
      projectName: 'Example',
      target,
      files,
      sink: { writeFile: async (path: string, bytes: Uint8Array) => void written.set(path, bytes) },
      problems: { report: (problem: Problem) => void problems.push(problem) },
      meta: { msmVersion: '0.0.0-test', plugins: ['msm.structures'] },
      options: {},
    },
  };
}

const exporter = (id: string) => {
  const found = buildingExporters.find((entry) => entry.id === id);
  if (found === undefined) throw new Error(`no exporter ${id}`);
  return found;
};

/** The blocks of a copy as `x,y,z=state`, sorted. */
const blockSet = (blocks: CopiedBlocks): string[] => {
  const out: string[] = [];
  for (let at = 0; at < blocks.blocks.length; at += 4) {
    out.push(
      `${blocks.blocks[at]},${blocks.blocks[at + 1]},${blocks.blocks[at + 2]}=${blocks.palette[blocks.blocks[at + 3] as number]}`,
    );
  }
  return out.sort();
};

/** A block entity's or entity's compound as plain values, whatever order its fields are in. */
const compound = (nbt: Uint8Array | undefined): unknown =>
  readNbt(nbt as Uint8Array).root.toSimplifiedJson();

/** What the whole hall holds, from the pieces' own data. */
const EXPECTED_BLOCKS = PIECES.flatMap((piece) =>
  piece.data.blocks.map(
    ([x, y, z, state]) =>
      `${x + piece.offset[0]},${y + piece.offset[1]},${z + piece.offset[2]}=${piece.data.palette[state]}`,
  ),
).sort();

async function loweredHall(): Promise<OutputFile[]> {
  const pieces = (
    await Promise.all(pieceElements().map((piece) => structureTemplateKind.lower(piece, target)))
  ).flat();
  return [...pieces, ...(await buildingKind.lower(HALL, target))];
}

describe('the building-level exporters', () => {
  it('are three exporters of the plugin, after the structure ones', () => {
    expect(buildingExporters.map((entry) => [entry.id, entry.displayName, entry.layers])).toEqual([
      ['building-sponge-schematic', 'Building as Sponge schematic', ['datapack']],
      ['building-litematic', 'Building as Litematica schematic', ['datapack']],
      ['building-pieces-nbt', 'Building pieces as structure files', ['datapack']],
    ]);
    expect(structureExporters.map((entry) => entry.id)).toEqual([
      'structure-nbt',
      'sponge-schematic',
      'building-sponge-schematic',
      'building-litematic',
      'building-pieces-nbt',
    ]);
    expect(plugin.contributes.exporters).toEqual([...structureExporters]);
  });

  it.each([
    ['building-sponge-schematic', 'example/hall.schem', readSchem],
    ['building-litematic', 'example/hall.litematic', readLitematic],
  ] as const)(
    '%s writes the whole building, and the reader gives it back',
    async (id, path, read) => {
      const { input, written, problems } = run(await loweredHall());
      await exporter(id).run(input);
      expect(problems).toEqual([]);
      expect([...written.keys()]).toEqual([path]);
      const result = read(written.get(path) as Uint8Array, {
        targetDataVersion: target.dataVersion,
      });
      expect(result.problems).toEqual([]);
      const blocks = result.blocks as CopiedBlocks;
      expect(blocks.size).toEqual([40, 3, 40]);
      expect(blocks.dataVersion).toBe(target.dataVersion);
      expect(blocks.name).toBe('example:hall');
      expect(blockSet(blocks)).toEqual(EXPECTED_BLOCKS);
      // The chest keeps its place in the whole and its contents; the armour stand its spot.
      expect(blocks.blockEntities.map((entity) => entity.pos)).toEqual([[5, 1, 7]]);
      expect(blocks.entities.map((entity) => entity.pos)).toEqual([[10.5, 1, 12.5]]);
      // The same as the pieces joined by hand, compound for compound.
      const chest = readStructureNbt((input.files[0] as OutputFile).contents as Uint8Array)
        .blocks as CopiedBlocks;
      expect(compound(blocks.blockEntities[0]?.nbt)).toEqual(compound(chest.blockEntities[0]?.nbt));
      expect(compound(blocks.entities[0]?.nbt)).toEqual(compound(chest.entities[0]?.nbt));
      expect(snbt(blocks.blockEntities[0]?.nbt as Uint8Array)).toContain('minecraft:bread');
      expectWellFormed(blocks);
      // The same building gives the same bytes.
      const again = run(await loweredHall());
      await exporter(id).run(again.input);
      expect(again.written.get(path)).toEqual(written.get(path));
    },
  );

  it('building-pieces-nbt writes the pieces as they are', async () => {
    const files = await loweredHall();
    // A template that is no piece of a building stays out.
    const other = await structureTemplateKind.lower(
      el(STRUCTURE_TEMPLATE_KIND, 'example:shed', PIECES[1]?.data as unknown as Json),
      target,
    );
    const { input, written, problems } = run([...files, ...other]);
    await exporter('building-pieces-nbt').run(input);
    expect(problems).toEqual([]);
    expect([...written.keys()]).toEqual(PIECES.map((piece) => `${piece.id.replace(':', '/')}.nbt`));
    PIECES.forEach((piece, index) => {
      const bytes = written.get(`${piece.id.replace(':', '/')}.nbt`) as Uint8Array;
      expect(bytes).toEqual(files[index]?.contents);
      const read = readStructureNbt(bytes);
      expect(read.problems).toEqual([]);
      expect((read.blocks as CopiedBlocks).size).toEqual(piece.data.size);
      expect(blockSet(read.blocks as CopiedBlocks)).toEqual(
        piece.data.blocks
          .map(([x, y, z, state]) => `${x},${y},${z}=${piece.data.palette[state]}`)
          .sort(),
      );
    });
  });

  it('say so when there is nothing to export, or a piece has no file', async () => {
    for (const entry of buildingExporters) {
      const { input, written, problems } = run([]);
      await entry.run(input);
      expect(written.size).toBe(0);
      expect(problems).toEqual([
        {
          severity: 'info',
          code: 'structures.nothing-to-export',
          message: 'The project has no buildings to export.',
        },
      ]);
    }
    const files = (await loweredHall()).slice(1);
    for (const id of ['building-sponge-schematic', 'building-litematic']) {
      const { input, written, problems } = run(files);
      await exporter(id).run(input);
      expect(written.size).toBe(0);
      expect(problems).toEqual([
        expect.objectContaining({
          severity: 'error',
          code: 'structures.export-failed',
          message: expect.stringContaining(
            'its piece example:hall/piece_0_0_0 is not in the project',
          ),
        }),
      ]);
    }
    // A piece whose file is not a structure file: an error of the reader, and no file.
    const broken = await loweredHall();
    broken[1] = { ...(broken[1] as OutputFile), contents: new Uint8Array([1, 2, 3]) };
    const { input, written, problems } = run(broken);
    await exporter('building-sponge-schematic').run(input);
    expect(written.size).toBe(0);
    expect(problems).toHaveLength(1);
    expect(problems[0]).toMatchObject({ severity: 'error' });
    expect(problems[0]?.message).toContain('The piece example:hall/piece_0_0_1 could not be read');
  });

  it('joins pieces in the box by their offsets', async () => {
    const { joinPieces } = await import('../src/formats/building-export');
    const piece = (state: string): CopiedBlocks => ({
      size: [1, 1, 1],
      palette: ['minecraft:stone', state],
      blocks: Int32Array.from([0, 0, 0, 1]),
      blockEntities: [],
      entities: [],
    });
    const joined = joinPieces(
      [3, 1, 1],
      [
        { offset: [2, 0, 0], blocks: piece('minecraft:dirt') },
        { offset: [0, 0, 0], blocks: piece('minecraft:glass') },
      ],
    );
    expect(joined.size).toEqual([3, 1, 1]);
    expect(joined.palette).toEqual(['minecraft:stone', 'minecraft:dirt', 'minecraft:glass']);
    expect([...joined.blocks]).toEqual([2, 0, 0, 1, 0, 0, 0, 2]);
    await loadBuilding();
  });
});
