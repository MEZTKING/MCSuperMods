/**
 * A block's Java model to what Bedrock draws (ADR 0155 D11 as amended by A9): the built-in full
 * block with a picture per face, the built-in cross, or a geometry of the model's own boxes.
 *
 * A model is read from the project (its `minecraft:model` elements, parents flattened) or from
 * the models a block type generates from its pictures. Minecraft's own model templates are known
 * here by name only: MSM's pairing of each template with the faces its pictures go on, and, for
 * a slab, the half block it draws (MSM holds no body of Minecraft's). A template outside that
 * pairing, or any other model of Minecraft's, is left out by name.
 *
 * Coordinates: Java's model space runs 0 to 16 from the block's north-west bottom corner. A
 * Bedrock geometry is centred on the block's bottom and its x axis runs the other way, as
 * Blockbench writes Bedrock models (`origin` x is `8 - to.x`; a bone's rotation about x and y
 * changes sign), and its up and down faces read their pictures the other way round, as Blockbench
 * writes them too. The user's check in Bedrock confirms both (D14).
 */
import type {
  BedrockAddonFacts,
  BedrockLeftOutReason,
  BedrockLowerContext,
  Element,
  Json,
  JsonObject,
} from '@msm/plugin-api';
import { isRecord } from '../lowering/paths';

/** A face of a box, by Java's and Bedrock's shared names. */
export type Face = 'down' | 'up' | 'north' | 'south' | 'east' | 'west';

/** The six faces, in Java's order. */
export const FACES: readonly Face[] = ['down', 'up', 'north', 'south', 'east', 'west'];

/** Three numbers: x, y and z. */
export type Vec3 = readonly [number, number, number];

/** One face of a Java model element, with its picture resolved to a texture id. */
export interface ModelFace {
  /** The texture variable (without `#`), or the texture id when the face names one directly. */
  variable: string;
  /** The texture id the variable resolves to. */
  texture: string;
  /** `[u1, v1, u2, v2]` in sixteenths of the picture. */
  uv: readonly [number, number, number, number];
  /** Java's turn of the picture on the face, 0, 90, 180 or 270. */
  rotation: number;
  /** Whether the face is tinted by the biome (a `tintindex`). */
  tinted: boolean;
}

/** A Java model element: a box with its faces and its own turn. */
export interface ModelElement {
  from: Vec3;
  to: Vec3;
  rotation?: { origin: Vec3; axis: 'x' | 'y' | 'z'; angle: number; rescale: boolean };
  faces: Partial<Record<Face, ModelFace>>;
}

/** Something about a model that Bedrock is not given, or the reason it is left out. */
export interface ModelNote {
  reason: BedrockLeftOutReason;
  /** The part in words; absent when the whole block is left out. */
  part?: string;
  words: string;
}

/**
 * What Bedrock draws for one state of a block:
 *
 * - `full_block`: the built-in full block, a texture id per face;
 * - `cross`: the built-in cross of a plant, one texture id;
 * - `boxes`: a geometry of the model's own boxes, its material instances by name.
 */
export type BlockLook =
  | { form: 'full_block'; faces: Readonly<Record<Face, string>> }
  | { form: 'cross'; texture: string }
  | {
      form: 'boxes';
      elements: readonly ModelElement[];
      /** Material instance name to texture id, sorted by name. */
      instances: Readonly<Record<string, string>>;
      /** The outline of every box, `[x1, y1, z1, x2, y2, z2]` in Java's pixels. */
      bounds: readonly [number, number, number, number, number, number];
    };

/** A look, with what of the model Bedrock is not given. */
export type LookResult = { look: BlockLook; notes: readonly ModelNote[] } | { problem: ModelNote };

/**
 * Where a block state's model comes from: a model id (a project `minecraft:model` element, or one
 * of Minecraft's), or a model the block type generates from its pictures, given by its parent
 * template and its textures.
 */
export type ModelSource = string | { parent: string; textures: Readonly<Record<string, string>> };

/** A Java blockstate turn of a model, in degrees (0, 90, 180 or 270). */
export interface ModelTurn {
  x?: number;
  y?: number;
}

const MODEL_KIND = 'minecraft:model';
const MINECRAFT = 'minecraft';
/** The deepest chain of parents or texture variables read before giving up. */
const MAX_DEPTH = 16;
const FULL_UV: readonly [number, number, number, number] = [0, 0, 16, 16];

/** How one of Minecraft's templates is drawn: a box with a texture variable per face, or a cross. */
type Template =
  | { form: 'box'; from: Vec3; to: Vec3; faces: Readonly<Record<Face, string>> }
  | { form: 'cross'; variable: string };

/**
 * Minecraft's block model templates MSM draws on Bedrock, by name without `minecraft:block/`:
 * MSM's own pairing of each template's texture variables with the faces they go on, in the order
 * of {@link FACES} (names only; the same on every target that has the template), and for a slab
 * the half it fills. A face's picture turns are not carried (a full block on Bedrock draws each
 * face's picture upright). A note for the plan: these belong in the add-on facts.
 */
const TEMPLATE_FACES: Readonly<Record<string, string>> = {
  cube: 'down up north south east west',
  cube_all: 'all all all all all all',
  cube_bottom_top: 'bottom top side side side side',
  cube_column: 'end end side side side side',
  cube_column_horizontal: 'end end side side side side',
  cube_top: 'side top side side side side',
  orientable: 'top top front side side side',
  orientable_with_bottom: 'bottom top front side side side',
  orientable_vertical: 'side front side side side side',
  slab: 'bottom top side side side side',
  slab_top: 'bottom top side side side side',
};
/** The templates of a plant's cross, whose picture is the variable `cross`. */
const CROSS_TEMPLATES: readonly string[] = ['cross', 'tinted_cross'];
const TEMPLATE_PREFIX = 'minecraft:block/';

/** A template by its full id, or `undefined` when MSM does not draw it. */
function templateOf(id: string): Template | undefined {
  if (!id.startsWith(TEMPLATE_PREFIX)) return undefined;
  const name = id.slice(TEMPLATE_PREFIX.length);
  if (CROSS_TEMPLATES.includes(name)) return { form: 'cross', variable: 'cross' };
  const names = TEMPLATE_FACES[name]?.split(' ');
  if (names === undefined) return undefined;
  const faces = Object.fromEntries(FACES.map((face, i) => [face, names[i] ?? ''])) as Record<
    Face,
    string
  >;
  const half = name === 'slab' ? 0 : name === 'slab_top' ? 8 : undefined;
  return half === undefined
    ? { form: 'box', from: [0, 0, 0], to: [16, 16, 16], faces }
    : { form: 'box', from: [0, half, 0], to: [16, half + 8, 16], faces };
}

/** The parents that hold no boxes of their own: the root of every block model. */
const ROOT_PARENTS: ReadonlySet<string> = new Set(['minecraft:block/block']);

/** An id with its namespace (`minecraft` when it has none). */
export function withNamespace(id: string): string {
  return id.includes(':') ? id : `${MINECRAFT}:${id}`;
}

/** The namespace of an id (`minecraft` when it has none). */
export function namespaceOf(id: string): string {
  const colon = id.indexOf(':');
  return colon < 0 ? MINECRAFT : id.slice(0, colon);
}

const isNumber = (value: Json | undefined): value is number =>
  typeof value === 'number' && Number.isFinite(value);

function readVec3(value: Json | undefined): Vec3 | undefined {
  if (!Array.isArray(value) || value.length !== 3 || !value.every((n) => isNumber(n))) {
    return undefined;
  }
  return [value[0] as number, value[1] as number, value[2] as number];
}

/** Java's default picture area of a face, from the element's position (`uvsByFace`). */
function defaultUv(face: Face, from: Vec3, to: Vec3): [number, number, number, number] {
  const [x1, y1, z1] = from;
  const [x2, y2, z2] = to;
  switch (face) {
    case 'down':
      return [x1, 16 - z2, x2, 16 - z1];
    case 'up':
      return [x1, z1, x2, z2];
    case 'north':
      return [16 - x2, 16 - y2, 16 - x1, 16 - y1];
    case 'south':
      return [x1, 16 - y2, x2, 16 - y1];
    case 'west':
      return [z1, 16 - y2, z2, 16 - y1];
    case 'east':
      return [16 - z2, 16 - y2, 16 - z1, 16 - y1];
  }
}

/** A texture variable's value followed through the model's textures to a texture id. */
function resolveTexture(
  reference: string,
  textures: Readonly<Record<string, string>>,
): string | undefined {
  let value: string | undefined = reference;
  for (let depth = 0; depth < MAX_DEPTH && value !== undefined; depth++) {
    if (!value.startsWith('#')) return value;
    value = textures[value.slice(1)];
  }
  return undefined;
}

/** A model being read: its textures so far and its boxes once found. */
interface Flattening {
  textures: Record<string, string>;
  elements: JsonObject[] | undefined;
  template: Template | undefined;
}

/** Adds a model's textures under the ones already read (a child's win). */
function addTextures(into: Record<string, string>, textures: Json | undefined): void {
  if (!isRecord(textures)) return;
  for (const [key, value] of Object.entries(textures)) {
    if (typeof value === 'string' && into[key] === undefined) into[key] = value;
  }
}

/** A model's own elements, when it lists any. */
function elementsOf(data: JsonObject): JsonObject[] | undefined {
  const elements = data.elements;
  if (!Array.isArray(elements)) return undefined;
  return elements.filter((element): element is JsonObject => isRecord(element));
}

const leftOut = (reason: BedrockLeftOutReason, words: string): { problem: ModelNote } => ({
  problem: { reason, words },
});

/**
 * Reads a model and its parents: textures from the child up, boxes from the nearest model that
 * has any, or the template that ends the chain.
 */
function flatten(source: ModelSource, context: BedrockLowerContext): Flattening | ModelNote {
  const state: Flattening = { textures: {}, elements: undefined, template: undefined };
  let parent: string | undefined;
  if (typeof source === 'string') {
    parent = withNamespace(source);
  } else {
    addTextures(state.textures, source.textures as Json);
    parent = withNamespace(source.parent);
  }
  const seen = new Set<string>();
  for (let depth = 0; parent !== undefined; depth++) {
    if (depth >= MAX_DEPTH || seen.has(parent)) {
      return { reason: 'missing-name', words: `Its model ${parent} names itself as its parent.` };
    }
    seen.add(parent);
    if (ROOT_PARENTS.has(parent)) break;
    const template = templateOf(parent);
    if (template !== undefined) {
      if (state.elements === undefined) state.template = template;
      break;
    }
    if (namespaceOf(parent) === MINECRAFT) {
      if (state.elements !== undefined) break;
      return {
        reason: 'not-checked',
        words: `It is drawn with Minecraft's own model ${parent}, which MSM does not carry to Bedrock yet.`,
      };
    }
    const model: Element | undefined = context.projectElement(MODEL_KIND, parent);
    const data: Json | undefined = model?.data;
    if (!isRecord(data)) {
      return { reason: 'missing-name', words: `Its model ${parent} is not in the project.` };
    }
    addTextures(state.textures, data.textures);
    state.elements ??= elementsOf(data);
    const next: Json | undefined = data.parent;
    parent = typeof next === 'string' && next !== '' ? withNamespace(next) : undefined;
  }
  return state;
}

/** A template box as a model element in Java's form, each face's picture over the whole face. */
function templateElement(template: Extract<Template, { form: 'box' }>): JsonObject {
  const faces: JsonObject = {};
  for (const face of FACES) faces[face] = { texture: `#${template.faces[face]}` };
  return { from: [...template.from], to: [...template.to], faces };
}

/** One element of Java's form read into a {@link ModelElement}, or why it cannot be. */
function readElement(
  data: JsonObject,
  textures: Readonly<Record<string, string>>,
): ModelElement | ModelNote {
  const from = readVec3(data.from);
  const to = readVec3(data.to);
  if (from === undefined || to === undefined) {
    return { reason: 'missing-name', words: 'Its model has a box without a size.' };
  }
  const faces: Partial<Record<Face, ModelFace>> = {};
  const facesData = isRecord(data.faces) ? data.faces : {};
  for (const face of FACES) {
    const faceData = facesData[face];
    if (!isRecord(faceData) || typeof faceData.texture !== 'string') continue;
    const texture = resolveTexture(faceData.texture, textures);
    if (texture === undefined) {
      return {
        reason: 'missing-name',
        words: `Its model names the picture ${faceData.texture}, which it never sets.`,
      };
    }
    const uv = faceData.uv;
    const rotation = isNumber(faceData.rotation) ? faceData.rotation : 0;
    faces[face] = {
      variable: faceData.texture.startsWith('#') ? faceData.texture.slice(1) : faceData.texture,
      texture,
      uv:
        Array.isArray(uv) && uv.length === 4 && uv.every((n) => isNumber(n))
          ? [uv[0] as number, uv[1] as number, uv[2] as number, uv[3] as number]
          : defaultUv(face, from, to),
      rotation: ((rotation % 360) + 360) % 360,
      tinted: faceData.tintindex !== undefined,
    };
  }
  const element: ModelElement = { from, to, faces };
  const rotation = data.rotation;
  if (isRecord(rotation)) {
    const origin = readVec3(rotation.origin) ?? [8, 8, 8];
    const axis = rotation.axis;
    const angle = isNumber(rotation.angle) ? rotation.angle : 0;
    if ((axis === 'x' || axis === 'y' || axis === 'z') && angle !== 0) {
      element.rotation = { origin, axis, angle, rescale: rotation.rescale === true };
    }
  }
  return element;
}

/** Turns a point a quarter about x, as a blockstate's `x: 90` turns a model. */
const quarterX = ([x, y, z]: Vec3): Vec3 => [x, z, 16 - y];
/** Turns a point a quarter about y, as a blockstate's `y: 90` turns a model. */
const quarterY = ([x, y, z]: Vec3): Vec3 => [16 - z, y, x];

const QUARTER_X_FACES: Readonly<Record<Face, Face>> = {
  north: 'down',
  down: 'south',
  south: 'up',
  up: 'north',
  east: 'east',
  west: 'west',
};
const QUARTER_Y_FACES: Readonly<Record<Face, Face>> = {
  north: 'east',
  east: 'south',
  south: 'west',
  west: 'north',
  up: 'up',
  down: 'down',
};

/** An element turned a quarter about one axis, its faces and its own turn moved with it. */
function turnElement(element: ModelElement, about: 'x' | 'y'): ModelElement {
  const point = about === 'x' ? quarterX : quarterY;
  const faceMap = about === 'x' ? QUARTER_X_FACES : QUARTER_Y_FACES;
  const a = point(element.from);
  const b = point(element.to);
  const from: Vec3 = [Math.min(a[0], b[0]), Math.min(a[1], b[1]), Math.min(a[2], b[2])];
  const to: Vec3 = [Math.max(a[0], b[0]), Math.max(a[1], b[1]), Math.max(a[2], b[2])];
  const faces: Partial<Record<Face, ModelFace>> = {};
  for (const face of FACES) {
    const value = element.faces[face];
    if (value !== undefined) faces[faceMap[face]] = value;
  }
  const turned: ModelElement = { from, to, faces };
  if (element.rotation !== undefined) {
    const { origin, axis, angle, rescale } = element.rotation;
    // A quarter about x takes +y to -z and +z to +y; about y, +x to +z and +z to -x.
    let next: { axis: 'x' | 'y' | 'z'; angle: number };
    if (about === 'x') {
      next =
        axis === 'y'
          ? { axis: 'z', angle: -angle }
          : axis === 'z'
            ? { axis: 'y', angle }
            : { axis, angle };
    } else {
      next =
        axis === 'x'
          ? { axis: 'z', angle }
          : axis === 'z'
            ? { axis: 'x', angle: -angle }
            : { axis, angle };
    }
    turned.rotation = { origin: point(origin), ...next, rescale };
  }
  return turned;
}

/** The model turned as a blockstate variant's `x` then `y` turn it (no `uvlock`). */
function turnModel(elements: readonly ModelElement[], turn: ModelTurn): ModelElement[] {
  const quarters = (degrees: number | undefined): number => ((((degrees ?? 0) / 90) % 4) + 4) % 4;
  let out = [...elements];
  for (let i = 0; i < quarters(turn.x); i++) out = out.map((element) => turnElement(element, 'x'));
  for (let i = 0; i < quarters(turn.y); i++) out = out.map((element) => turnElement(element, 'y'));
  return out;
}

/** The eight corners of a box after its own turn. */
function corners(element: ModelElement): Vec3[] {
  const out: Vec3[] = [];
  for (const x of [element.from[0], element.to[0]]) {
    for (const y of [element.from[1], element.to[1]]) {
      for (const z of [element.from[2], element.to[2]]) out.push([x, y, z]);
    }
  }
  const rotation = element.rotation;
  if (rotation === undefined) return out;
  const radians = (rotation.angle * Math.PI) / 180;
  const cos = Math.cos(radians);
  const sin = Math.sin(radians);
  const [ox, oy, oz] = rotation.origin;
  return out.map(([x, y, z]) => {
    const [dx, dy, dz] = [x - ox, y - oy, z - oz];
    if (rotation.axis === 'x') return [x, oy + dy * cos - dz * sin, oz + dy * sin + dz * cos];
    if (rotation.axis === 'y') return [ox + dx * cos + dz * sin, y, oz - dx * sin + dz * cos];
    return [ox + dx * cos - dy * sin, oy + dx * sin + dy * cos, z];
  });
}

/** Rounds away the last bits of a turn's arithmetic. */
const tidy = (value: number): number => Math.round(value * 1e6) / 1e6;

/** The outline of every box, turns included. */
function boundsOf(
  elements: readonly ModelElement[],
): [number, number, number, number, number, number] {
  const min = [Infinity, Infinity, Infinity];
  const max = [-Infinity, -Infinity, -Infinity];
  for (const element of elements) {
    for (const corner of corners(element)) {
      for (let axis = 0; axis < 3; axis++) {
        min[axis] = Math.min(min[axis] as number, corner[axis] as number);
        max[axis] = Math.max(max[axis] as number, corner[axis] as number);
      }
    }
  }
  return [
    tidy(min[0] as number),
    tidy(min[1] as number),
    tidy(min[2] as number),
    tidy(max[0] as number),
    tidy(max[1] as number),
    tidy(max[2] as number),
  ];
}

/**
 * Why an outline is outside Bedrock's limits (A9), or `undefined` when it fits: at most
 * `maxPixels` along each axis, within `maxPixels` of the bottom centre, and at least
 * `insideBasePixels` inside the block's own space on each axis.
 */
export function outsideLimits(
  bounds: readonly [number, number, number, number, number, number],
  facts: BedrockAddonFacts,
): string | undefined {
  const { maxPixels, insideBasePixels } = facts.blocks.geometry;
  const names = ['wide', 'tall', 'deep'];
  const centre = [8, 0, 8];
  for (let axis = 0; axis < 3; axis++) {
    const low = bounds[axis] as number;
    const high = bounds[axis + 3] as number;
    if (high - low > maxPixels) {
      return `Its model is ${tidy(high - low)} pixels ${names[axis]}; Bedrock draws a block at most ${maxPixels}.`;
    }
    const middle = centre[axis] as number;
    if (low < middle - maxPixels || high > middle + maxPixels) {
      return `Its model reaches more than ${maxPixels} pixels from the block's bottom centre, past what Bedrock draws.`;
    }
    if (Math.min(high, 16) - Math.max(low, 0) < insideBasePixels) {
      return `Its model is not at least ${insideBasePixels} pixel inside the block on every side, as Bedrock needs.`;
    }
  }
  return undefined;
}

/** Whether the model is one plain full cube with a whole picture on every face. */
function fullCubeFaces(elements: readonly ModelElement[]): Record<Face, string> | undefined {
  if (elements.length !== 1) return undefined;
  const [element] = elements as [ModelElement];
  if (element.rotation !== undefined) return undefined;
  if (!element.from.every((n) => n === 0) || !element.to.every((n) => n === 16)) return undefined;
  const out = {} as Record<Face, string>;
  for (const face of FACES) {
    const value = element.faces[face];
    if (value === undefined || value.rotation !== 0) return undefined;
    if (!value.uv.every((n, i) => n === FULL_UV[i])) return undefined;
    out[face] = value.texture;
  }
  return out;
}

/** A texture variable as a material instance name: lower case letters, digits and `_`. */
function instanceName(variable: string): string {
  const name = variable.toLowerCase().replace(/[^a-z0-9_]/g, '_');
  return name === '' || name === '*' ? 'texture' : name;
}

/** What of the model's faces Bedrock is not given. */
function faceNotes(elements: readonly ModelElement[]): ModelNote[] {
  const notes: ModelNote[] = [];
  const faces = elements.flatMap((element) => Object.values(element.faces));
  if (faces.some((face) => face?.tinted === true)) {
    notes.push({
      reason: 'no-component',
      part: 'its tint',
      words: 'Its biome tint is left out: Bedrock draws its picture as it is.',
    });
  }
  if (elements.some((element) => element.rotation?.rescale === true)) {
    notes.push({
      reason: 'no-component',
      part: 'its stretched boxes',
      words: 'Its turned boxes are drawn without the stretch Java gives them.',
    });
  }
  return notes;
}

/**
 * What Bedrock draws for one state of a block: the model read from `source`, turned by `turn`.
 *
 * @param source - The state's model.
 * @param turn - The blockstate variant's turn.
 * @param context - The lowering context (the project's models, the facts).
 * @returns The look and what of the model is not carried, or why the model cannot go.
 */
export function blockLook(
  source: ModelSource,
  turn: ModelTurn,
  context: BedrockLowerContext,
): LookResult {
  const flat = flatten(source, context);
  if ('reason' in flat) return { problem: flat };
  if (flat.template?.form === 'cross') {
    const texture = resolveTexture(`#${flat.template.variable}`, flat.textures);
    if (texture === undefined) {
      return leftOut('missing-name', 'Its plant model has no picture.');
    }
    return { look: { form: 'cross', texture }, notes: [] };
  }
  const raw = flat.template?.form === 'box' ? [templateElement(flat.template)] : flat.elements;
  if (raw === undefined || raw.length === 0) {
    return leftOut('missing-name', 'Its model has no boxes to draw.');
  }
  const read: ModelElement[] = [];
  for (const data of raw) {
    const element = readElement(data, flat.textures);
    if ('reason' in element) return { problem: element };
    read.push(element);
  }
  const elements = turnModel(read, turn);
  const notes = faceNotes(elements);
  const full = fullCubeFaces(elements);
  if (full !== undefined) return { look: { form: 'full_block', faces: full }, notes };
  if (elements.some((element) => Object.values(element.faces).some((face) => face?.rotation))) {
    notes.push({
      reason: 'no-component',
      part: 'its turned pictures',
      words: 'Pictures turned on a face are drawn upright on Bedrock.',
    });
  }
  const bounds = boundsOf(elements);
  const tooLarge = outsideLimits(bounds, context.facts);
  if (tooLarge !== undefined) return leftOut('too-large', tooLarge);
  const instances: Record<string, string> = {};
  for (const element of elements) {
    for (const face of Object.values(element.faces)) {
      if (face !== undefined) instances[instanceName(face.variable)] ??= face.texture;
    }
  }
  const sorted = Object.fromEntries(
    Object.entries(instances).sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0)),
  );
  if (Object.keys(sorted).length > context.facts.blocks.geometry.maxMaterialInstances) {
    return leftOut(
      'too-large',
      `Its model uses ${Object.keys(sorted).length} pictures; Bedrock draws a block with at most ${context.facts.blocks.geometry.maxMaterialInstances}.`,
    );
  }
  return { look: { form: 'boxes', elements, instances: sorted, bounds }, notes };
}

/** A Bedrock face's picture area: Java's `uv` as a corner and a size, up and down read reversed. */
function bedrockUv(face: Face, value: ModelFace): JsonObject {
  const [u1, v1, u2, v2] = value.uv;
  const flipped = face === 'up' || face === 'down';
  return {
    uv: flipped ? [u2, v2] : [u1, v1],
    uv_size: flipped ? [tidy(u1 - u2), tidy(v1 - v2)] : [tidy(u2 - u1), tidy(v2 - v1)],
    material_instance: instanceName(value.variable),
  };
}

/** A Java element as a Bedrock cube, x running the other way about the bottom centre. */
function bedrockCube(element: ModelElement): JsonObject {
  const [x1, y1, z1] = element.from;
  const [x2, y2, z2] = element.to;
  const uv: JsonObject = {};
  for (const face of FACES) {
    const value = element.faces[face];
    if (value !== undefined) uv[face] = bedrockUv(face, value);
  }
  return {
    origin: [tidy(8 - x2), tidy(y1), tidy(z1 - 8)],
    size: [tidy(x2 - x1), tidy(y2 - y1), tidy(z2 - z1)],
    uv,
  };
}

/** The root bone's name, and the prefix of a turned box's own bone. */
const ROOT_BONE = 'root';
const BOX_BONE = 'box_';

/**
 * One entry of a geometry file's `minecraft:geometry` list: a root bone with the unturned boxes
 * and a bone of its own, pivot and rotation, for each turned box (D11).
 *
 * @param identifier - The geometry's identifier, `geometry.<namespace>.<name>`.
 * @param look - A `boxes` look.
 * @param pictureSize - The pictures' size in pixels (the facts' block picture size).
 */
export function geometryEntry(
  identifier: string,
  look: Extract<BlockLook, { form: 'boxes' }>,
  pictureSize: number,
): JsonObject {
  const plain: Json[] = [];
  const bones: JsonObject[] = [];
  for (const [index, element] of look.elements.entries()) {
    const rotation = element.rotation;
    if (rotation === undefined) {
      plain.push(bedrockCube(element));
      continue;
    }
    const [ox, oy, oz] = rotation.origin;
    const angle = rotation.angle;
    bones.push({
      name: `${BOX_BONE}${index}`,
      parent: ROOT_BONE,
      pivot: [tidy(8 - ox), tidy(oy), tidy(oz - 8)],
      rotation:
        rotation.axis === 'x'
          ? [-angle, 0, 0]
          : rotation.axis === 'y'
            ? [0, -angle, 0]
            : [0, 0, angle],
      cubes: [bedrockCube(element)],
    });
  }
  return {
    description: { identifier, texture_width: pictureSize, texture_height: pictureSize },
    bones: [{ name: ROOT_BONE, pivot: [0, 0, 0], cubes: plain }, ...bones],
  };
}

/** Two looks are the same when they would write the same JSON. */
export function sameLook(a: BlockLook, b: BlockLook): boolean {
  return JSON.stringify(a) === JSON.stringify(b);
}
