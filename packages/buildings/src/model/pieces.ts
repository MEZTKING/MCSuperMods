/**
 * A copy as project elements and back (ADR 0145 D2, A2): the `msm:building` data, each piece's
 * `minecraft:structure_template` data (ADR 0021's tuples and SNBT, written here and nowhere
 * else), and the join of a building's pieces into one copy again.
 */
import type { Problem } from '@msm/plugin-api';
import type { JigsawData, StructureTemplateData } from '@msm/plugin-structures';
import { blockIndexAt, nameOfState } from './blocks';
import { checkLimits, PIECE_SIZE } from './limits';
import {
  bytesOf,
  bytesOfSnbt,
  type Compound,
  compoundOf,
  quoted,
  setFromSnbt,
  snbtOf,
  snbtOfCompound,
} from './nbt';
import { joinPieceBlocks, type PieceBlocks, splitIntoPieces } from './split';
import { clampOrigin, defaultOrigin } from './trim';
import type { BuildingData, BuildingSource, CopiedBlocks, Replaced, Vec3 } from './types';

/** The kind of a building element. */
export const BUILDING_KIND = 'msm:building';
/** The kind of a piece: an ordinary structure template. */
export const PIECE_KIND = 'minecraft:structure_template';
/** A copy with nothing in it. */
export const EMPTY_PROBLEM_CODE = 'buildings.copy-empty';
/** A block entity or entity whose compound could not be read; it is left out. */
export const BAD_COMPOUND_PROBLEM_CODE = 'buildings.copy-bad-compound';

const JIGSAW_BLOCK = 'minecraft:jigsaw';
const JIGSAW_KEYS: ReadonlySet<string> = new Set([
  'id',
  'pool',
  'name',
  'target',
  'final_state',
  'joint',
  'placement_priority',
  'selection_priority',
]);

/** One element to add to the project. */
export interface BuildingElement<Data> {
  /** The element id, `<namespace>:<path>`. */
  id: string;
  kind: string;
  data: Data;
}

/** What {@link makeBuilding} takes besides the blocks. */
export interface MakeBuildingOptions {
  /** The building's element id, `<namespace>:<path>`. */
  id: string;
  /** The block that lands on the chosen spot; the middle of the bottom layer by default. */
  origin?: Readonly<Vec3>;
  source?: BuildingSource;
  /** The review step's replacements ({@link replaceBlocks}). */
  replaced?: readonly Replaced[];
}

/** What {@link makeBuilding} answers. */
export interface MadeBuilding {
  /** The building element, absent when an error problem says why. */
  building?: BuildingElement<BuildingData>;
  /** The pieces' elements, in grid order. */
  pieces: BuildingElement<StructureTemplateData>[];
  problems: Problem[];
}

function shiftedBlockPos(root: Compound, shift: Readonly<Vec3>): void {
  const blockPos = root.get('block_pos');
  if (blockPos === undefined || !blockPos.isIntArray() || blockPos.length !== 3) return;
  const at: number[] = [];
  blockPos.forEach((item) => {
    at.push(item.getAsNumber());
  });
  setFromSnbt(
    root,
    'block_pos',
    `[I;${(at[0] as number) + shift[0]},${(at[1] as number) + shift[1]},${(at[2] as number) + shift[2]}]`,
  );
}

function jigsawOf(pos: Vec3, root: Compound): JigsawData {
  const text = (key: string, fallback: string): string => {
    const tag = root.get(key);
    return tag?.isString() ? tag.getAsString() : fallback;
  };
  const jigsaw: JigsawData = {
    pos,
    pool: text('pool', 'minecraft:empty'),
    name: text('name', 'minecraft:empty'),
    target: text('target', 'minecraft:empty'),
    final_state: text('final_state', 'minecraft:air'),
  };
  const joint = text('joint', '');
  if (joint === 'rollable' || joint === 'aligned') jigsaw.joint = joint;
  for (const key of ['placement_priority', 'selection_priority'] as const) {
    const tag = root.get(key);
    if (tag?.isNumber()) jigsaw[key] = Math.trunc(tag.getAsNumber());
  }
  return jigsaw;
}

function jigsawBytes(jigsaw: JigsawData): Uint8Array {
  const parts = [
    `name:${quoted(jigsaw.name)}`,
    `target:${quoted(jigsaw.target)}`,
    `pool:${quoted(jigsaw.pool)}`,
    `final_state:${quoted(jigsaw.final_state)}`,
  ];
  if (jigsaw.joint !== undefined) parts.push(`joint:${quoted(jigsaw.joint)}`);
  if (jigsaw.placement_priority !== undefined) {
    parts.push(`placement_priority:${Math.trunc(jigsaw.placement_priority)}`);
  }
  if (jigsaw.selection_priority !== undefined) {
    parts.push(`selection_priority:${Math.trunc(jigsaw.selection_priority)}`);
  }
  parts.push(`id:${quoted(JIGSAW_BLOCK)}`);
  return bytesOfSnbt(`{${parts.join(',')}}`);
}

/**
 * A piece as the data of a `minecraft:structure_template` element: blocks as `[x, y, z, index]`
 * tuples, block entities and entities as SNBT, jigsaw blocks' data lifted out as the Structure
 * Studio keeps it.
 *
 * @param piece - The piece on typed arrays.
 * @param problems - Takes a warning for each compound that could not be read (it is left out).
 */
export function pieceTemplateData(
  piece: PieceBlocks,
  problems: Problem[] = [],
): StructureTemplateData {
  const { blocks } = piece;
  const data = blocks.blocks;
  const count = data.length >> 2;
  const tuples = new Array<[number, number, number, number]>(count);
  for (let n = 0; n < count; n += 1) {
    const at = n * 4;
    tuples[n] = [
      data[at] as number,
      data[at + 1] as number,
      data[at + 2] as number,
      data[at + 3] as number,
    ];
  }
  const result: StructureTemplateData = {
    size: [blocks.size[0], blocks.size[1], blocks.size[2]],
    palette: [...blocks.palette],
    blocks: tuples,
  };
  const where = (pos: Readonly<Vec3>): string =>
    `${Math.floor(pos[0]) + piece.offset[0]}, ${Math.floor(pos[1]) + piece.offset[1]}, ${Math.floor(pos[2]) + piece.offset[2]}`;
  const blockEntities: NonNullable<StructureTemplateData['block_entities']> = [];
  const jigsaws: JigsawData[] = [];
  for (const entity of blocks.blockEntities) {
    const pos: Vec3 = [entity.pos[0], entity.pos[1], entity.pos[2]];
    const index = blockIndexAt(data, pos[0], pos[1], pos[2]);
    if (index < 0) continue; // A block entity without its block: nothing to hold it.
    try {
      const root = compoundOf(entity.nbt);
      const state = blocks.palette[data[index * 4 + 3] as number] as string;
      if (
        nameOfState(state) === JIGSAW_BLOCK &&
        [...root.keys()].every((key) => JIGSAW_KEYS.has(key))
      ) {
        jigsaws.push(jigsawOf(pos, root));
      } else {
        blockEntities.push({ pos, nbt: snbtOf(entity.nbt) });
      }
    } catch {
      problems.push({
        severity: 'warning',
        code: BAD_COMPOUND_PROBLEM_CODE,
        message: `The data of the block at ${where(pos)} could not be read and was left out.`,
      });
    }
  }
  if (blockEntities.length > 0) result.block_entities = blockEntities;
  if (jigsaws.length > 0) result.jigsaws = jigsaws;
  const entities: NonNullable<StructureTemplateData['entities']> = [];
  for (const entity of blocks.entities) {
    try {
      const root = compoundOf(entity.nbt);
      shiftedBlockPos(root, [-piece.offset[0], -piece.offset[1], -piece.offset[2]]);
      entities.push({
        pos: [entity.pos[0], entity.pos[1], entity.pos[2]],
        block_pos: [
          Math.floor(entity.pos[0]),
          Math.floor(entity.pos[1]),
          Math.floor(entity.pos[2]),
        ],
        nbt: snbtOfCompound(root),
      });
    } catch {
      problems.push({
        severity: 'warning',
        code: BAD_COMPOUND_PROBLEM_CODE,
        message: `The data of the thing at ${where(entity.pos)} could not be read and was left out.`,
      });
    }
  }
  if (entities.length > 0) result.entities = entities;
  return result;
}

/** The typed-array blocks of a piece's `minecraft:structure_template` data. */
export function pieceBlocksOfTemplate(
  data: StructureTemplateData,
  offset: Readonly<Vec3>,
): CopiedBlocks {
  const tuples = data.blocks;
  const out = new Int32Array(tuples.length * 4);
  for (let n = 0; n < tuples.length; n += 1) {
    const tuple = tuples[n] as readonly number[];
    out[n * 4] = tuple[0] as number;
    out[n * 4 + 1] = tuple[1] as number;
    out[n * 4 + 2] = tuple[2] as number;
    out[n * 4 + 3] = tuple[3] as number;
  }
  const blocks: CopiedBlocks = {
    size: [data.size[0], data.size[1], data.size[2]],
    palette: [...data.palette],
    blocks: out,
    blockEntities: [],
    entities: [],
  };
  for (const entity of data.block_entities ?? []) {
    blocks.blockEntities.push({
      pos: [entity.pos[0], entity.pos[1], entity.pos[2]],
      nbt: bytesOfSnbt(entity.nbt),
    });
  }
  for (const jigsaw of data.jigsaws ?? []) {
    blocks.blockEntities.push({
      pos: [jigsaw.pos[0], jigsaw.pos[1], jigsaw.pos[2]],
      nbt: jigsawBytes(jigsaw),
    });
  }
  for (const entity of data.entities ?? []) {
    const root = compoundOf(bytesOfSnbt(entity.nbt));
    shiftedBlockPos(root, offset);
    blocks.entities.push({
      pos: [entity.pos[0], entity.pos[1], entity.pos[2]],
      nbt: bytesOf(root),
    });
  }
  return blocks;
}

/**
 * Makes the elements of a copy: one `msm:building` and its pieces of at most 32 cubed, named
 * `<building path>/piece_<i>_<j>_<k>` by their place in the grid. A copy over a limit of D9, or
 * with nothing in it, is refused with the limit named and makes nothing.
 *
 * @param blocks - The copy, after the review step.
 * @param options - The building's id, origin, source and replacements.
 */
export function makeBuilding(blocks: CopiedBlocks, options: MakeBuildingOptions): MadeBuilding {
  const problems: Problem[] = checkLimits(blocks).map((refusal) => refusal.problem);
  if (problems.length > 0) return { pieces: [], problems };
  const split = splitIntoPieces(blocks, PIECE_SIZE);
  if (split.length === 0) {
    return {
      pieces: [],
      problems: [
        {
          severity: 'error',
          code: EMPTY_PROBLEM_CODE,
          message: 'There are no blocks here to copy.',
        },
      ],
    };
  }
  const pieces = split.map((piece) => ({
    id: `${options.id}/${piece.name}`,
    kind: PIECE_KIND,
    data: pieceTemplateData(piece, problems),
  }));
  const data: BuildingData = {
    size: [blocks.size[0], blocks.size[1], blocks.size[2]],
    origin: clampOrigin(options.origin ?? defaultOrigin(blocks.size), blocks.size),
    pieces: split.map((piece) => ({
      structure: `${options.id}/${piece.name}`,
      offset: [piece.offset[0], piece.offset[1], piece.offset[2]],
    })),
  };
  if (options.source !== undefined) data.source = options.source;
  if (options.replaced !== undefined && options.replaced.length > 0) {
    data.replaced = options.replaced.map((entry) => ({ ...entry }));
  }
  return { building: { id: options.id, kind: BUILDING_KIND, data }, pieces, problems };
}

/** What {@link joinBuilding} answers. */
export interface JoinedBuilding {
  blocks: CopiedBlocks;
  /** The pieces the building names that were not given. */
  missing: string[];
}

/**
 * Joins a building's pieces into one copy again, for the whole-building view and the
 * whole-building exporters.
 *
 * @param building - The `msm:building` data.
 * @param pieceData - Gives a piece's `minecraft:structure_template` data by its element id, or
 *   `undefined` when the project does not have it.
 * @throws When a piece's SNBT cannot be read (the project's own checks say so before).
 */
export function joinBuilding(
  building: BuildingData,
  pieceData: (id: string) => StructureTemplateData | undefined,
): JoinedBuilding {
  const missing: string[] = [];
  const parts: { offset: Vec3; blocks: CopiedBlocks }[] = [];
  for (const piece of building.pieces) {
    const data = pieceData(piece.structure);
    if (data === undefined) {
      missing.push(piece.structure);
      continue;
    }
    const offset: Vec3 = [piece.offset[0], piece.offset[1], piece.offset[2]];
    parts.push({ offset, blocks: pieceBlocksOfTemplate(data, offset) });
  }
  return { blocks: joinPieceBlocks(building.size, parts), missing };
}
