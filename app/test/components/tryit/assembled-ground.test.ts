/**
 * Assembled structures as Try it's ground (B642, ADR 0122 D8): the real `@msm/terrain` assembler
 * and processors in the test's thread over MSM's own made-up pools (no Mojang file), every member
 * of a list element placed at `pieceOrigin({ box: member.box, rotation }, size)` with its own
 * processors, the ground cropped around the start piece with "N of M pieces shown"; the words of
 * `tryit/grounds.ts`; and `terrain/markers.ts`' starts on My world generation.
 */

import type { Element, Project } from '@msm/plugin-api';
import { type AssembledPieceBlocks, assembledGround, groundStateAt } from '@msm/sim';
import * as terrain from '@msm/terrain';
import { describe, expect, it } from 'vitest';
import { pieceCells } from '../../../src/renderer/src/liveviews/structures/assembly/cells';
import {
  DEFAULT_PIECE_LIMIT,
  gatherAssembly,
  poolViewStructure,
} from '../../../src/renderer/src/liveviews/structures/assembly/steps';
import {
  NOT_SET_UP_VANILLA_PIECES,
  type PieceTemplate,
} from '../../../src/renderer/src/liveviews/structures/vanilla-pieces';
import {
  LAND_PIECE_WORDS,
  MAX_GROUND_STARTS,
  markerStarts,
  type StructureMarker,
  startHeightOf,
} from '../../../src/renderer/src/terrain/markers';
import {
  ASSEMBLED_WORDS,
  assembledGamesGround,
  assembledNotes,
  jigsawStructures,
  listedLine,
} from '../../../src/renderer/src/tryit/grounds';
import { arm, element, hub, pool, projectOf } from '../liveviews/structures/assembly-fixtures';

const POOL = 'minecraft:worldgen/template_pool';
const TEMPLATE = 'minecraft:structure_template';
const PROCESSORS = 'minecraft:worldgen/processor_list';

/** The arm as a list of three: the planks floor, a glass roof (its own processors), a wool post. */
function listProject(): Project {
  const roof = element('demo:roof', TEMPLATE, {
    size: [3, 2, 3],
    palette: ['minecraft:glass'],
    blocks: [0, 1, 2].flatMap((x) => [0, 1, 2].map((z) => [x, 1, z, 0])),
    jigsaws: [],
  });
  const post = element('demo:post', TEMPLATE, {
    size: [1, 3, 1],
    palette: ['minecraft:red_wool'],
    blocks: [
      [0, 0, 0, 0],
      [0, 1, 0, 0],
      [0, 2, 0, 0],
    ],
    jigsaws: [],
  });
  const arms = element('demo:arms', POOL, {
    fallback: 'minecraft:empty',
    elements: [
      {
        weight: 1,
        element: {
          element_type: 'minecraft:list_pool_element',
          projection: 'rigid',
          elements: (
            [
              ['demo:arm', 'minecraft:empty'],
              ['demo:roof', 'demo:to_obsidian'],
              ['demo:post', 'minecraft:empty'],
            ] as const
          ).map(([location, processors]) => ({
            element_type: 'minecraft:single_pool_element',
            location,
            processors,
            projection: 'rigid',
          })),
        },
      },
    ],
  });
  const toObsidian = element('demo:to_obsidian', PROCESSORS, {
    processors: [
      {
        processor_type: 'minecraft:rule',
        rules: [
          {
            input_predicate: { predicate_type: 'minecraft:block_match', block: 'minecraft:glass' },
            location_predicate: { predicate_type: 'minecraft:always_true' },
            output_state: 'minecraft:obsidian',
          },
        ],
      },
    ],
  });
  return projectOf(pool('demo:start', 'demo:hub'), arms, hub(), arm(), roof, post, toObsidian);
}

/** Quarter turns clockwise of each rotation (as the structures worker counts them). */
const TURNS: Readonly<Record<terrain.PieceRotation, number>> = {
  none: 0,
  clockwise_90: 1,
  clockwise_180: 2,
  counterclockwise_90: 3,
};

/** The processor list JSON of an id, from the project (`null` for none). */
function listOf(project: Project, id: string | null): unknown {
  if (id === null || id === 'minecraft:empty') return null;
  const found = project.namespaces
    .flatMap((namespace) => namespace.elements as Element[])
    .find((e) => e.kind === PROCESSORS && e.id === id);
  return found?.data ?? null;
}

/**
 * The recipe a structures worker follows for the ground: each member (or the piece's one
 * template) processed by its own list, turned and placed at its own origin, as one part.
 */
function piecesFor(
  project: Project,
  pieces: readonly terrain.AssembledPiece[],
  templates: (id: string) => PieceTemplate | null,
  seed: bigint,
): AssembledPieceBlocks[] {
  const world = { blockAt: () => null, surfaceAt: () => null };
  return pieces.map((piece) => {
    const members =
      piece.members ??
      (piece.template === null
        ? []
        : [{ template: piece.template, processors: piece.processors, box: piece.box }]);
    const turns = TURNS[piece.rotation];
    const parts = members.flatMap((member) => {
      const template = templates(member.template);
      if (template === null) return [];
      const origin = terrain.pieceOrigin(
        { box: member.box, rotation: piece.rotation },
        template.size,
      );
      const list = listOf(project, member.processors);
      const processed =
        list === null
          ? template
          : (() => {
              const result = terrain.processTemplate({
                template: template as terrain.PieceTemplate,
                list,
                rotation: piece.rotation,
                origin,
                seed,
                world,
              });
              return { ...template, blocks: result.after, palette: result.palette };
            })();
      return [pieceCells(processed as PieceTemplate, origin, turns, terrain.rotateVec)];
    });
    return { index: piece.index, box: piece.box, parts };
  });
}

async function assembleProject(project: Project, seed: number) {
  const gathered = await gatherAssembly({
    project,
    startPool: 'demo:start',
    pieces: NOT_SET_UP_VANILLA_PIECES,
    readVanillaPools: async () => ({ status: 'not_set_up' as const }),
  });
  const templates = (id: string): PieceTemplate | null => gathered.templates[id]?.template ?? null;
  const assembly = terrain.assemble({
    structure: poolViewStructure('demo:start', 3) as terrain.JigsawStructureData,
    pools: (id) => (gathered.pools[id] as terrain.PoolData | undefined) ?? null,
    templates: (id) => templates(id) as terrain.PieceTemplate | null,
    seed: BigInt(seed),
    origin: [0, 64, 0],
    pieceLimit: DEFAULT_PIECE_LIMIT,
  });
  return { assembly, templates };
}

describe('an assembly as the ground (B642)', () => {
  it('places every member of a list element with its own processors', async () => {
    const project = listProject();
    for (const seed of [1, 2, 3, 4]) {
      const { assembly, templates } = await assembleProject(project, seed);
      expect(assembly.pieces).toHaveLength(2);
      const pieces = piecesFor(project, assembly.pieces, templates, BigInt(seed));
      const made = assembledGround(pieces);
      const counts = new Map<string, number>();
      for (const slot of made.ground.blocks) {
        const state = made.ground.palette[slot] ?? '';
        counts.set(state, (counts.get(state) ?? 0) + 1);
      }
      // 25 stone of the hub (its jigsaw's final state is stone); 8 planks under the post's foot.
      expect(counts.get('minecraft:stone')).toBe(25);
      expect(counts.get('minecraft:oak_planks')).toBe(8);
      // The roof's processors turned its glass to obsidian; the post covers one roof cell.
      expect(counts.get('minecraft:obsidian')).toBe(8);
      expect(counts.has('minecraft:glass')).toBe(false);
      expect(counts.get('minecraft:red_wool')).toBe(3);
      // The start piece is in the middle, standing on the area's floor.
      expect(made.placedAt?.y).toBe(0);
      expect(groundStateAt(made.ground, made.placedAt?.x ?? 0, 0, made.placedAt?.z ?? 0)).toBe(
        'minecraft:stone',
      );
      expect(made.total).toBe(2);
      expect(made.cut).toBe(false);
    }
  });

  it('the plan says what the ground is and what it leaves out', async () => {
    const project = listProject();
    const { assembly, templates } = await assembleProject(project, 1);
    const made = assembledGround(piecesFor(project, assembly.pieces, templates, 1n), {
      x: 0,
      y: 0,
      z: 0,
    });
    const games = assembledGamesGround('demo:village', made);
    expect(games.plan.kind).toBe('structure');
    expect(games.plan.join).toBeNull();
    expect(games.plan.corner).toEqual(made.corner);
    expect(games.plan.lines[0]).toContain('2 pieces assembled from its start pool');
    expect(games.plan.lines).toContain(ASSEMBLED_WORDS.aboutRight);
    expect(games.plan.lines).toContain(ASSEMBLED_WORDS.flat);
    expect(games.plan.lines.some((line) => line.includes('pieces shown'))).toBe(false);
  });

  it('a lattice bigger than the area is cut and says how many pieces it shows', async () => {
    const lattice = (await import('../liveviews/structures/assembly-fixtures')).cross();
    const project = projectOf(
      pool('demo:start', 'demo:cross'),
      pool('demo:grid', 'demo:cross'),
      lattice,
    );
    const gathered = await gatherAssembly({
      project,
      startPool: 'demo:start',
      pieces: NOT_SET_UP_VANILLA_PIECES,
      readVanillaPools: async () => ({ status: 'not_set_up' as const }),
    });
    const templates = (id: string): PieceTemplate | null =>
      gathered.templates[id]?.template ?? null;
    const assembly = terrain.assemble({
      structure: poolViewStructure('demo:start', 20) as terrain.JigsawStructureData,
      pools: (id) => (gathered.pools[id] as terrain.PoolData | undefined) ?? null,
      templates: (id) => templates(id) as terrain.PieceTemplate | null,
      seed: 7n,
      origin: [0, 64, 0],
      pieceLimit: DEFAULT_PIECE_LIMIT,
    });
    const started = performance.now();
    const made = assembledGround(piecesFor(project, assembly.pieces, templates, 7n));
    const ms = performance.now() - started;
    expect(made.total).toBe(DEFAULT_PIECE_LIMIT);
    expect(made.shown).toBeLessThan(made.total);
    expect(made.cut).toBe(true);
    const notes = assembledNotes(made, { flat: true, stoppedAtLimit: assembly.stoppedAtLimit });
    expect(notes).toContain(
      `${made.shown} of ${made.total} pieces shown (${made.partly} cut at the edge).`,
    );
    expect(notes).toContain(ASSEMBLED_WORDS.cut);
    expect(notes).toContain(ASSEMBLED_WORDS.stopped);
    // 500 pieces laid and cropped well inside a frame budget of work (measured for the report).
    console.info(`B642: 500-piece lattice to a ground in ${ms.toFixed(1)} ms`);
    expect(ms).toBeLessThan(2000);
  });
});

describe('the words (4L1, 4L5, 4L7, 4L8)', () => {
  it('lists containers placed empty and mobs only in the game', () => {
    expect(listedLine(0, 0)).toBeNull();
    expect(listedLine(1, 0)).toBe('1 container is placed empty: the game fills it from its loot.');
    expect(listedLine(2, 3)).toBe(
      '2 containers are placed empty: the game fills them from their loot; 3 mobs in the pieces are only in the game.',
    );
  });

  it('on land there is no flat-floor line, and a cut shows the count', () => {
    const notes = assembledNotes(
      { shown: 3, partly: 1, total: 9, cut: true, containers: 0, mobs: 1 },
      { flat: false },
    );
    expect(notes).toEqual([
      ASSEMBLED_WORDS.aboutRight,
      '3 of 9 pieces shown (1 cut at the edge).',
      '1 mob in the pieces is only in the game.',
    ]);
  });

  it('lists only the project’s jigsaw structures (4L2)', () => {
    const project = projectOf(
      element('demo:village', 'minecraft:worldgen/structure', {
        type: 'minecraft:jigsaw',
        start_pool: 'demo:start',
      }),
      element('demo:temple', 'minecraft:worldgen/structure', { type: 'minecraft:desert_pyramid' }),
      element('demo:camp', 'minecraft:worldgen/structure', {
        type: 'jigsaw',
        start_pool: 'demo:a',
      }),
    );
    expect(jigsawStructures(project).map((s) => s.id)).toEqual(['demo:camp', 'demo:village']);
    expect(jigsawStructures(null)).toEqual([]);
  });
});

describe('pieces where the markers stand (B642, reserve B595)', () => {
  const HEIGHTS = { minY: -64, height: 384, seaLevel: 63 };
  const WINDOW = { x0: 0, z0: 0, sizeX: 48, sizeZ: 48 };
  const marker = (chunkX: number, chunkZ: number, structures: string[]): StructureMarker => ({
    set: 'demo:villages',
    structures,
    chunkX,
    chunkZ,
    x: chunkX * 16 + 8,
    z: chunkZ * 16 + 8,
  });
  const project = {
    'worldgen/structure': {
      'demo:village': {
        type: 'minecraft:jigsaw',
        start_pool: 'demo:start',
        start_height: { absolute: 0 },
        project_start_to_heightmap: 'WORLD_SURFACE_WG',
        max_distance_from_center: 40,
      },
      'demo:deep': {
        type: 'minecraft:jigsaw',
        start_pool: 'demo:start',
        start_height: {
          type: 'minecraft:uniform',
          min_inclusive: { absolute: -20 },
          max_inclusive: { absolute: 10 },
        },
      },
      'demo:temple': { type: 'minecraft:desert_pyramid' },
    },
  };

  it('starts at the chunk corner on the surface, nearest first, within reach', () => {
    const result = markerStarts({
      markers: [
        marker(1, 1, ['demo:village']),
        marker(30, 30, ['demo:village']),
        marker(4, 1, ['demo:village']),
      ],
      project,
      vanilla: null,
      window: WINDOW,
      heights: HEIGHTS,
      surfaceAt: (x, z) => (x === 24 && z === 24 ? 70 : 66),
    });
    expect(result.starts.map((s) => s.origin)).toEqual([
      [16, 70, 16],
      [64, 66, 16],
    ]);
    expect(result.starts[0]?.reach).toBe(40);
    expect(result.notes).toContain(LAND_PIECE_WORDS.aboutRight);
    expect(result.notes).toContain(LAND_PIECE_WORDS.level);
  });

  it('a range of heights is its middle, about right; types the game builds are named', () => {
    const result = markerStarts({
      markers: [marker(0, 0, ['demo:temple', 'demo:deep']), marker(2, 2, ['demo:temple'])],
      project,
      vanilla: null,
      window: WINDOW,
      heights: HEIGHTS,
      surfaceAt: () => null,
    });
    expect(result.starts).toHaveLength(1);
    expect(result.starts[0]?.structure).toBe('demo:deep');
    expect(result.starts[0]?.origin).toEqual([0, -5, 0]);
    expect(result.starts[0]?.heightAboutRight).toBe(true);
    expect(result.notes).toContain(LAND_PIECE_WORDS.height);
    expect(result.notes.some((line) => line.includes('could place another structure'))).toBe(true);
    expect(result.notes).toContain('Built by the game itself, so not placed here: temple.');
  });

  it('places at most a few structures in one window', () => {
    const markers = [0, 1, 2, 3, 4, 5].map((i) =>
      marker(i % 3, Math.floor(i / 3), ['demo:village']),
    );
    const result = markerStarts({
      markers,
      project,
      vanilla: null,
      window: WINDOW,
      heights: HEIGHTS,
      surfaceAt: () => 64,
    });
    expect(result.starts).toHaveLength(MAX_GROUND_STARTS);
    expect(
      result.notes.some((line) => line.startsWith(`Only the ${MAX_GROUND_STARTS} buildings`)),
    ).toBe(true);
  });

  it('reads the anchors of a start height', () => {
    expect(startHeightOf({ absolute: 12 }, HEIGHTS)).toEqual({ y: 12, exact: true });
    expect(startHeightOf({ above_bottom: 4 }, HEIGHTS)).toEqual({ y: -60, exact: true });
    expect(startHeightOf({ below_top: 10 }, HEIGHTS)).toEqual({ y: 309, exact: true });
    expect(startHeightOf({ type: 'constant', value: { absolute: 3 } }, HEIGHTS)).toEqual({
      y: 3,
      exact: true,
    });
    expect(startHeightOf(undefined, HEIGHTS)).toEqual({ y: 0, exact: true });
  });
});
