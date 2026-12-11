/**
 * `minecraft:structure_template` and `msm:building` to `.mcstructure` jobs (ADR 0155 D6, D8,
 * A3's structures row, EL14; B1310).
 *
 * A structure goes as one {@link BedrockStructureJob} in the behaviour pack's structures folder,
 * named by the facts' rule so `/structure load <namespace>:<name>` finds it: the path is the
 * element's Bedrock identifier (`/`, `-` and `.` already replaced by the host's rule, A8) under
 * the facts' folder, with the facts' file ending. The job holds the Java side only: the palette
 * as the template stores it, one index a position (-1 where the template has nothing, a
 * structure void); the host turns the states into Bedrock's through the measured block tables
 * and writes the file with its writer, naming the blocks that change on the way.
 *
 * A building is one structure of its whole box: its pieces (ordinary structure templates of the
 * project) laid at their offsets, a later piece over an earlier one where they meet. A structure
 * larger than the facts' largest size is left out by name (`too-large`); what its blocks hold
 * (a chest's items, a sign's words, a jigsaw's links) and its entities do not come along, each
 * named.
 */
import type {
  BedrockLeftOut,
  BedrockLowerContext,
  BedrockLowering,
  BedrockStructureJob,
  Element,
  Json,
} from '@msm/plugin-api';

type Vec3 = [number, number, number];

/** A template's data as this reads it: what a job needs and what is named. */
interface TemplateShape {
  size: Vec3;
  palette: string[];
  /** `[x, y, z, paletteIndex]`. */
  blocks: Vec3AndIndex[];
  /** Blocks whose block entity holds something (block entities and jigsaws). */
  holding: number;
  entities: number;
}

type Vec3AndIndex = [number, number, number, number];

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

const wholeNumbers = (value: unknown, length: number): number[] | undefined =>
  Array.isArray(value) && value.length === length && value.every((v) => Number.isInteger(v))
    ? (value as number[])
    : undefined;

/** Three whole numbers of at least 1, else `undefined`. */
function sizeOf(value: unknown): Vec3 | undefined {
  const size = wholeNumbers(value, 3);
  return size?.every((axis) => axis >= 1) ? (size as Vec3) : undefined;
}

/** A template's data, or `undefined` when its size is not three whole numbers of at least 1. */
function readTemplate(data: Json | undefined): TemplateShape | undefined {
  const record = isRecord(data) ? data : {};
  const size = sizeOf(record.size);
  if (size === undefined) return undefined;
  const palette = Array.isArray(record.palette)
    ? record.palette.map((state) => (typeof state === 'string' ? state : 'minecraft:air'))
    : [];
  const blocks: Vec3AndIndex[] = [];
  for (const block of Array.isArray(record.blocks) ? record.blocks : []) {
    const entry = wholeNumbers(block, 4);
    if (entry === undefined) continue;
    const [x, y, z, index] = entry as Vec3AndIndex;
    if (index < 0 || index >= palette.length) continue;
    if (x < 0 || y < 0 || z < 0 || x >= size[0] || y >= size[1] || z >= size[2]) continue;
    blocks.push([x, y, z, index]);
  }
  const count = (value: unknown): number => (Array.isArray(value) ? value.length : 0);
  return {
    size,
    palette,
    blocks,
    holding: count(record.block_entities) + count(record.jigsaws),
    entities: count(record.entities),
  };
}

/** A job of the given size with every position empty (a structure void). */
function emptyJob(size: Vec3): { job: BedrockStructureJob; blocks: Int32Array } {
  const blocks = new Int32Array(size[0] * size[1] * size[2]).fill(-1);
  return { job: { size, palette: [], blocks }, blocks };
}

/** Lays a template's blocks into a job at an offset, sharing one palette. */
function lay(
  into: { palette: string[]; blocks: Int32Array; size: Vec3; at: Map<string, number> },
  template: TemplateShape,
  offset: Vec3,
): void {
  const [sx, sy, sz] = into.size;
  const indices = template.palette.map((state) => {
    let index = into.at.get(state);
    if (index === undefined) {
      index = into.palette.length;
      into.palette.push(state);
      into.at.set(state, index);
    }
    return index;
  });
  for (const [x, y, z, index] of template.blocks) {
    const bx = x + offset[0];
    const by = y + offset[1];
    const bz = z + offset[2];
    if (bx < 0 || by < 0 || bz < 0 || bx >= sx || by >= sy || bz >= sz) continue;
    into.blocks[(bx * sy + by) * sz + bz] = indices[index] as number;
  }
}

function leftOut(
  element: Element,
  words: string,
  reason: BedrockLeftOut['reason'],
): BedrockLowering {
  return {
    files: [],
    entries: [],
    leftOut: [{ element: { id: element.id, kind: element.kind }, reason, words }],
  };
}

/** The structure's part of the add-on. */
export function lowerStructure(element: Element, context: BedrockLowerContext): BedrockLowering {
  const { facts } = context;
  const building = element.kind === 'msm:building';
  const record = isRecord(element.data) ? element.data : {};
  let size: Vec3 | undefined;
  const templates: { template: TemplateShape; offset: Vec3 }[] = [];
  if (building) {
    size = sizeOf(record.size);
    const pieces = Array.isArray(record.pieces) ? record.pieces : [];
    for (const piece of pieces) {
      const structure = isRecord(piece) ? piece.structure : undefined;
      const offset = isRecord(piece) ? wholeNumbers(piece.offset, 3) : undefined;
      if (typeof structure !== 'string' || offset === undefined) continue;
      const found = context.projectElement('minecraft:structure_template', structure);
      const template = found === undefined ? undefined : readTemplate(found.data);
      if (template === undefined) {
        return leftOut(
          element,
          `It needs its piece ${structure}, which is not a structure of the project.`,
          'missing-name',
        );
      }
      templates.push({ template, offset: offset as Vec3 });
    }
  } else {
    const template = readTemplate(element.data);
    size = template?.size;
    if (template !== undefined) templates.push({ template, offset: [0, 0, 0] });
  }
  if (size === undefined) {
    return leftOut(
      element,
      'Its size is not three whole numbers, so there is nothing to send.',
      'no-component',
    );
  }
  const [mx, my, mz] = facts.structures.maxSize;
  if (size[0] > (mx ?? 0) || size[1] > (my ?? 0) || size[2] > (mz ?? 0)) {
    return leftOut(
      element,
      `It is ${size.join(' by ')} blocks, and Bedrock takes structures of at most ${mx} by ${my} by ${mz}.`,
      'too-large',
    );
  }

  const { job, blocks } = emptyJob(size);
  const palette: string[] = [];
  const at = new Map<string, number>();
  let holding = 0;
  let entities = 0;
  for (const { template, offset } of templates) {
    lay({ palette, blocks, size, at }, template, offset);
    holding += template.holding;
    entities += template.entities;
  }

  const lines: BedrockLeftOut[] = [];
  const self = { id: element.id, kind: element.kind };
  if (holding > 0) {
    lines.push({
      element: self,
      part: 'what its blocks hold',
      reason: 'not-yet',
      words: `What ${holding === 1 ? 'a block holds' : `${holding} blocks hold`} (a chest's items, a sign's words, a jigsaw's links and the like) does not go to Bedrock yet.`,
    });
  }
  if (entities > 0) {
    lines.push({
      element: self,
      part: 'its entities',
      reason: 'structure-entity',
      words: `${entities === 1 ? 'Its entity (a mob, an armour stand or the like) does' : `Its ${entities} entities (mobs, armour stands and the like) do`} not come along.`,
    });
  }

  const colon = context.bedrockId.indexOf(':');
  const namespace = context.bedrockId.slice(0, colon);
  const name = context.bedrockId.slice(colon + 1);
  return {
    files: [
      {
        pack: 'behaviour',
        path: `${facts.paths.behaviour.structures}/${namespace}/${name}${facts.paths.extensions.structure}`,
        contents: { structure: { ...job, palette } },
      },
    ],
    entries: [],
    leftOut: lines,
  };
}
