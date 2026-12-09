/**
 * glTF 2.0, as `.gltf` with its files or as `.glb` (ADR 0145 D5), from the format's
 * specification: the scene's nodes with their transforms, triangle primitives (lists, strips and
 * fans), positions, one set of texture coordinates, vertex colours, and of a material its base
 * colour and base colour picture. The model is taken as it stands: animations are not played.
 * Draco and meshopt compression and skinned meshes are refused by name.
 */
import { note, refusal } from './codes';
import { FloatList, IntList } from './grow';
import { plainMaterial } from './material';
import { compose, identity, type Mat4, mirrors, multiply } from './matrix';
import type {
  ModelImage,
  ModelMaterial,
  ModelMesh,
  ModelReadOptions,
  ModelReadResult,
  ModelWrap,
} from './types';

type Obj = Record<string, unknown>;

const isObj = (value: unknown): value is Obj =>
  typeof value === 'object' && value !== null && !Array.isArray(value);
const list = (value: unknown): unknown[] => (Array.isArray(value) ? value : []);
const int = (value: unknown): number | undefined =>
  typeof value === 'number' && Number.isInteger(value) && value >= 0 ? value : undefined;
const numbers = (value: unknown, length: number): number[] | undefined =>
  Array.isArray(value) &&
  value.length === length &&
  value.every((n) => typeof n === 'number' && Number.isFinite(n))
    ? (value as number[])
    : undefined;

const GLB_MAGIC = 0x46546c67;
const CHUNK_JSON = 0x4e4f534a;
const CHUNK_BIN = 0x004e4942;

const DRACO = 'KHR_draco_mesh_compression';
const MESHOPT = ['EXT_meshopt_compression', 'KHR_meshopt_compression'];

const COMPONENTS: Readonly<Record<string, number>> = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4 };
const BYTES: Readonly<Record<number, number>> = {
  5120: 1,
  5121: 1,
  5122: 2,
  5123: 2,
  5125: 4,
  5126: 4,
};

/** A file that cannot be read: the reader stops and answers this. */
class Refused extends Error {
  readonly problem: ReturnType<typeof refusal>;

  constructor(problem: ReturnType<typeof refusal>) {
    super(problem.message);
    this.problem = problem;
  }
}

const corrupt = (what: string): Refused =>
  new Refused(refusal('buildings.model-corrupt', `This model cannot be read: ${what}.`));

/** Whether a file starts as a binary glTF. */
export function isGlb(bytes: Uint8Array): boolean {
  return (
    bytes.length >= 12 &&
    new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength).getUint32(0, true) === GLB_MAGIC
  );
}

function decodeBase64(text: string): Uint8Array {
  const binary = atob(text.replace(/\s+/g, ''));
  const out = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i += 1) out[i] = binary.charCodeAt(i);
  return out;
}

/** The bytes of a `data:` address, or `undefined` when the address is not one. */
function dataUri(uri: string): { bytes: Uint8Array; mimeType: string } | undefined {
  if (!uri.startsWith('data:')) return undefined;
  const comma = uri.indexOf(',');
  if (comma < 0) throw corrupt('a part written inside the file is cut off');
  const head = uri.slice(5, comma);
  const mimeType = head.split(';')[0] ?? '';
  try {
    if (head.endsWith(';base64')) return { bytes: decodeBase64(uri.slice(comma + 1)), mimeType };
    return { bytes: new TextEncoder().encode(decodeURIComponent(uri.slice(comma + 1))), mimeType };
  } catch {
    throw corrupt('a part written inside the file is damaged');
  }
}

function fileUri(uri: string): string {
  try {
    return decodeURIComponent(uri);
  } catch {
    return uri;
  }
}

interface Parsed {
  json: Obj;
  bin?: Uint8Array;
}

function parse(bytes: Uint8Array): Parsed {
  let text: Uint8Array = bytes;
  let bin: Uint8Array | undefined;
  if (isGlb(bytes)) {
    const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
    const version = view.getUint32(4, true);
    if (version !== 2) {
      throw new Refused(
        refusal(
          'buildings.model-unsupported-version',
          `This is a glTF ${version} file. MCSuperMods reads glTF 2: save the model again from a newer tool.`,
        ),
      );
    }
    let at = 12;
    let json: Uint8Array | undefined;
    while (at + 8 <= bytes.length) {
      const length = view.getUint32(at, true);
      const type = view.getUint32(at + 4, true);
      if (at + 8 + length > bytes.length) throw corrupt('it stops before its end');
      const chunk = bytes.subarray(at + 8, at + 8 + length);
      if (type === CHUNK_JSON && json === undefined) json = chunk;
      else if (type === CHUNK_BIN && bin === undefined) bin = chunk;
      at += 8 + length + ((4 - (length % 4)) % 4);
    }
    if (json === undefined) throw corrupt('it has no description of the model');
    text = json;
  }
  let json: unknown;
  try {
    json = JSON.parse(new TextDecoder('utf-8').decode(text));
  } catch {
    throw corrupt('its description of the model is not valid');
  }
  if (!isObj(json)) throw corrupt('its description of the model is not valid');
  const asset = isObj(json.asset) ? json.asset : {};
  const version = typeof asset.version === 'string' ? asset.version : '2.0';
  if (!version.startsWith('2.')) {
    throw new Refused(
      refusal(
        'buildings.model-unsupported-version',
        `This is a glTF ${version} file. MCSuperMods reads glTF 2: save the model again from a newer tool.`,
      ),
    );
  }
  const parsed: Parsed = { json };
  if (bin !== undefined) parsed.bin = bin;
  return parsed;
}

/** The extensions a file says it uses or needs. */
function extensionsOf(json: Obj): Set<string> {
  const names = new Set<string>();
  for (const name of [...list(json.extensionsUsed), ...list(json.extensionsRequired)]) {
    if (typeof name === 'string') names.add(name);
  }
  return names;
}

/** The files a `.gltf` keeps its numbers in, by the names it gives them; a `.glb` has none. */
export function gltfBufferFiles(bytes: Uint8Array): string[] {
  try {
    const { json } = parse(bytes);
    const names: string[] = [];
    for (const buffer of list(json.buffers)) {
      if (!isObj(buffer) || typeof buffer.uri !== 'string' || buffer.uri.startsWith('data:')) {
        continue;
      }
      const name = fileUri(buffer.uri);
      if (!names.includes(name)) names.push(name);
    }
    return names;
  } catch {
    return [];
  }
}

function wrapOf(mode: unknown): ModelWrap {
  return mode === 33071 ? 'clamp' : mode === 33648 ? 'mirror' : 'repeat';
}

class Reader {
  private readonly buffers: (Uint8Array | undefined)[] = [];
  private readonly missing: string[] = [];
  readonly problems: ModelReadResult['problems'] = [];
  readonly positions = new FloatList(1 << 12);
  readonly uvs = new FloatList(16);
  readonly colours = new FloatList(16);
  readonly materialOf = new IntList(1 << 10);
  readonly materials: ModelMaterial[] = [];
  private readonly materialIndex = new Map<number, number>();
  readonly images: ModelImage[] = [];
  private leftOut = 0;

  private readonly json: Obj;
  private readonly bin: Uint8Array | undefined;
  private readonly options: ModelReadOptions;

  constructor(json: Obj, bin: Uint8Array | undefined, options: ModelReadOptions) {
    this.json = json;
    this.bin = bin;
    this.options = options;
  }

  get triangles(): number {
    return this.materialOf.length;
  }

  private buffer(index: number): Uint8Array {
    if (index in this.buffers) {
      const known = this.buffers[index];
      if (known === undefined) throw new Refused(this.missingProblem());
      return known;
    }
    const buffer = list(this.json.buffers)[index];
    if (!isObj(buffer)) throw corrupt('it names a part it does not have');
    let bytes: Uint8Array | undefined;
    if (typeof buffer.uri !== 'string') {
      if (index !== 0 || this.bin === undefined) throw corrupt('its numbers are not in the file');
      bytes = this.bin;
    } else {
      bytes = dataUri(buffer.uri)?.bytes;
      if (bytes === undefined) {
        const name = fileUri(buffer.uri);
        bytes = this.options.files?.(name) ?? this.options.files?.(buffer.uri);
        if (bytes === undefined) this.missing.push(name);
      }
    }
    this.buffers[index] = bytes;
    if (bytes === undefined) throw new Refused(this.missingProblem());
    return bytes;
  }

  private missingProblem(): ReturnType<typeof refusal> {
    return refusal(
      'buildings.model-missing-file',
      `This model keeps its shape in ${this.missing.join(', ')}, which is not beside it. Put the files in the same folder and choose the model again.`,
    );
  }

  /** The bytes of a buffer view. */
  private view(index: number): { bytes: Uint8Array; stride: number } {
    const view = list(this.json.bufferViews)[index];
    if (!isObj(view)) throw corrupt('it names a part it does not have');
    const buffer = this.buffer(int(view.buffer) ?? -1);
    const offset = int(view.byteOffset) ?? 0;
    const length = int(view.byteLength);
    if (length === undefined || offset + length > buffer.length) {
      throw corrupt('it stops before its end');
    }
    return { bytes: buffer.subarray(offset, offset + length), stride: int(view.byteStride) ?? 0 };
  }

  /** Reads `count` elements of `components` numbers out of a view into `out`. */
  private readInto(
    out: Float32Array | Uint32Array,
    viewIndex: number,
    byteOffset: number,
    count: number,
    components: number,
    componentType: number,
    normalised: boolean,
  ): void {
    const size = BYTES[componentType];
    if (size === undefined) throw corrupt('it holds numbers of an unknown kind');
    const { bytes, stride: given } = this.view(viewIndex);
    const stride = given > 0 ? given : size * components;
    if (count > 0 && byteOffset + (count - 1) * stride + size * components > bytes.length) {
      throw corrupt('it stops before its end');
    }
    const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
    const scale =
      !normalised || componentType === 5126
        ? 1
        : componentType === 5120
          ? 1 / 127
          : componentType === 5121
            ? 1 / 255
            : componentType === 5122
              ? 1 / 32767
              : componentType === 5123
                ? 1 / 65535
                : 1;
    for (let i = 0; i < count; i += 1) {
      const at = byteOffset + i * stride;
      for (let k = 0; k < components; k += 1) {
        const p = at + k * size;
        let value: number;
        switch (componentType) {
          case 5120:
            value = view.getInt8(p);
            break;
          case 5121:
            value = view.getUint8(p);
            break;
          case 5122:
            value = view.getInt16(p, true);
            break;
          case 5123:
            value = view.getUint16(p, true);
            break;
          case 5125:
            value = view.getUint32(p, true);
            break;
          default:
            value = view.getFloat32(p, true);
        }
        out[i * components + k] = scale === 1 ? value : Math.max(-1, value * scale);
      }
    }
  }

  /** An accessor's numbers: floats, or whole numbers for corner lists. */
  accessor(index: number, whole: false): { data: Float32Array; components: number; count: number };
  accessor(index: number, whole: true): { data: Uint32Array; components: number; count: number };
  accessor(
    index: number,
    whole: boolean,
  ): { data: Float32Array | Uint32Array; components: number; count: number } {
    const accessor = list(this.json.accessors)[index];
    if (!isObj(accessor)) throw corrupt('it names a part it does not have');
    const components = COMPONENTS[typeof accessor.type === 'string' ? accessor.type : ''];
    const count = int(accessor.count);
    const componentType = int(accessor.componentType) ?? 0;
    if (components === undefined || count === undefined) {
      throw corrupt('it holds numbers of an unknown kind');
    }
    if (count * components > 1 << 30) throw corrupt('it says it is larger than it can be');
    const data = whole ? new Uint32Array(count * components) : new Float32Array(count * components);
    const normalised = accessor.normalized === true;
    const viewIndex = int(accessor.bufferView);
    if (viewIndex !== undefined) {
      this.readInto(
        data,
        viewIndex,
        int(accessor.byteOffset) ?? 0,
        count,
        components,
        componentType,
        normalised,
      );
    }
    const sparse = accessor.sparse;
    if (isObj(sparse) && isObj(sparse.indices) && isObj(sparse.values)) {
      const n = int(sparse.count) ?? 0;
      const places = new Uint32Array(n);
      this.readInto(
        places,
        int(sparse.indices.bufferView) ?? -1,
        int(sparse.indices.byteOffset) ?? 0,
        n,
        1,
        int(sparse.indices.componentType) ?? 0,
        false,
      );
      const values = whole ? new Uint32Array(n * components) : new Float32Array(n * components);
      this.readInto(
        values,
        int(sparse.values.bufferView) ?? -1,
        int(sparse.values.byteOffset) ?? 0,
        n,
        components,
        componentType,
        normalised,
      );
      for (let i = 0; i < n; i += 1) {
        const place = places[i] as number;
        if (place >= count) throw corrupt('it names a corner it does not have');
        for (let k = 0; k < components; k += 1) {
          data[place * components + k] = values[i * components + k] as number;
        }
      }
    }
    return { data, components, count };
  }

  readImages(): void {
    for (const [index, image] of list(this.json.images).entries()) {
      const out: ModelImage = { name: `picture ${index + 1}` };
      if (isObj(image)) {
        if (typeof image.name === 'string' && image.name !== '') out.name = image.name;
        if (typeof image.mimeType === 'string') out.mimeType = image.mimeType;
        if (typeof image.uri === 'string') {
          const data = dataUri(image.uri);
          if (data !== undefined) {
            out.bytes = data.bytes;
            if (out.mimeType === undefined && data.mimeType !== '') out.mimeType = data.mimeType;
          } else {
            out.uri = fileUri(image.uri);
            if (typeof image.name !== 'string' || image.name === '') out.name = out.uri;
          }
        } else if (int(image.bufferView) !== undefined) {
          try {
            out.bytes = this.view(image.bufferView as number).bytes;
          } catch (error) {
            // A picture that is not there costs the colours, not the shape.
            if (!(error instanceof Refused)) throw error;
          }
        }
      }
      this.images.push(out);
    }
  }

  /** Our material for a glTF material (or for none). */
  material(index: number | undefined): number {
    const key = index ?? -1;
    const known = this.materialIndex.get(key);
    if (known !== undefined) return known;
    const source = index === undefined ? undefined : list(this.json.materials)[index];
    const material = plainMaterial();
    if (isObj(source)) {
      if (typeof source.name === 'string') material.name = source.name;
      // A material of the file is white unless it says otherwise.
      material.colour = [1, 1, 1];
      const pbr = isObj(source.pbrMetallicRoughness) ? source.pbrMetallicRoughness : {};
      const factor = numbers(pbr.baseColorFactor, 4);
      if (factor !== undefined) {
        material.colour = [factor[0] as number, factor[1] as number, factor[2] as number];
      }
      const texture = isObj(pbr.baseColorTexture) ? pbr.baseColorTexture : undefined;
      const entry =
        texture === undefined ? undefined : list(this.json.textures)[int(texture.index) ?? -1];
      if (isObj(entry)) {
        let image = int(entry.source);
        if (image === undefined && isObj(entry.extensions)) {
          for (const extension of Object.values(entry.extensions)) {
            if (isObj(extension) && int(extension.source) !== undefined) {
              image = extension.source as number;
              break;
            }
          }
        }
        if (image !== undefined && image < this.images.length) {
          material.image = image;
          const sampler = list(this.json.samplers)[int(entry.sampler) ?? -1];
          if (isObj(sampler)) {
            material.wrapS = wrapOf(sampler.wrapS);
            material.wrapT = wrapOf(sampler.wrapT);
          }
        }
      }
      // With a picture, plain white means "the picture as it is", not a colour of its own.
      const white = material.colour.every((channel) => channel === 1);
      material.hasColour = material.image < 0 || !white;
    }
    const place = this.materials.length;
    this.materials.push(material);
    this.materialIndex.set(key, place);
    return place;
  }

  /** The texture coordinate set a material's picture uses. */
  private texCoord(index: number | undefined): number {
    const source = index === undefined ? undefined : list(this.json.materials)[index];
    const pbr =
      isObj(source) && isObj(source.pbrMetallicRoughness) ? source.pbrMetallicRoughness : {};
    const texture = isObj(pbr.baseColorTexture) ? pbr.baseColorTexture : {};
    return int(texture.texCoord) ?? 0;
  }

  private addPrimitive(primitive: Obj, world: Mat4): void {
    const mode = primitive.mode === undefined ? 4 : primitive.mode;
    if (mode !== 4 && mode !== 5 && mode !== 6) {
      // Points and lines have no surface.
      this.leftOut += 1;
      return;
    }
    const attributes = isObj(primitive.attributes) ? primitive.attributes : {};
    const positionIndex = int(attributes.POSITION);
    if (positionIndex === undefined) return;
    const position = this.accessor(positionIndex, false);
    if (position.components !== 3) throw corrupt('its corners are not points in space');
    const materialSource = int(primitive.material);
    const material = this.material(materialSource);
    const hasImage = (this.materials[material] as ModelMaterial).image >= 0;
    const uvIndex = hasImage
      ? int(attributes[`TEXCOORD_${this.texCoord(materialSource)}`])
      : undefined;
    const uv = uvIndex === undefined ? undefined : this.accessor(uvIndex, false);
    const colourIndex = int(attributes.COLOR_0);
    const colour = colourIndex === undefined ? undefined : this.accessor(colourIndex, false);
    if (
      (uv !== undefined && uv.components !== 2) ||
      (colour !== undefined && colour.components < 3)
    ) {
      throw corrupt('it holds numbers of an unknown kind');
    }
    const indexIndex = int(primitive.indices);
    const indices = indexIndex === undefined ? undefined : this.accessor(indexIndex, true).data;
    const corners = indices === undefined ? position.count : indices.length;
    const count = mode === 4 ? Math.floor(corners / 3) : Math.max(0, corners - 2);
    if (count === 0) return;

    // World positions once a vertex, not once a corner.
    const p = position.data;
    const m = world;
    for (let i = 0; i < position.count; i += 1) {
      const x = p[i * 3] as number;
      const y = p[i * 3 + 1] as number;
      const z = p[i * 3 + 2] as number;
      p[i * 3] =
        (m[0] as number) * x + (m[4] as number) * y + (m[8] as number) * z + (m[12] as number);
      p[i * 3 + 1] =
        (m[1] as number) * x + (m[5] as number) * y + (m[9] as number) * z + (m[13] as number);
      p[i * 3 + 2] =
        (m[2] as number) * x + (m[6] as number) * y + (m[10] as number) * z + (m[14] as number);
    }
    const flip = mirrors(world);

    const before = this.triangles;
    if (uv !== undefined && this.uvs.length < before * 6) {
      this.uvs.fill(Number.NaN, before * 6 - this.uvs.length);
    }
    if (colour !== undefined && this.colours.length < before * 9) {
      this.colours.fill(1, before * 9 - this.colours.length);
    }
    this.positions.reserve(count * 9);
    if (uv !== undefined) this.uvs.reserve(count * 6);
    if (colour !== undefined) this.colours.reserve(count * 9);
    const vertexCount = position.count;
    const corner = (n: number): number => {
      const v = indices === undefined ? n : (indices[n] as number);
      if (v >= vertexCount) throw corrupt('it names a corner it does not have');
      return v;
    };
    for (let t = 0; t < count; t += 1) {
      let a: number;
      let b: number;
      let c: number;
      if (mode === 4) {
        a = corner(t * 3);
        b = corner(t * 3 + 1);
        c = corner(t * 3 + 2);
      } else if (mode === 5) {
        a = corner(t);
        b = corner(t + 1 + (t % 2));
        c = corner(t + 2 - (t % 2));
      } else {
        a = corner(0);
        b = corner(t + 1);
        c = corner(t + 2);
      }
      if (flip) [b, c] = [c, b];
      for (const v of [a, b, c]) {
        this.positions.push3(p[v * 3] as number, p[v * 3 + 1] as number, p[v * 3 + 2] as number);
        if (uv !== undefined) {
          if (v < uv.count) this.uvs.push2(uv.data[v * 2] as number, uv.data[v * 2 + 1] as number);
          else this.uvs.push2(Number.NaN, Number.NaN);
        }
        if (colour !== undefined) {
          const at = v * colour.components;
          if (v < colour.count) {
            this.colours.push3(
              colour.data[at] as number,
              colour.data[at + 1] as number,
              colour.data[at + 2] as number,
            );
          } else {
            this.colours.push3(1, 1, 1);
          }
        }
      }
      this.materialOf.push(material);
    }
  }

  /** Walks the scene: every node's meshes at the node's place. */
  readScene(): void {
    const nodes = list(this.json.nodes);
    const scenes = list(this.json.scenes);
    const scene = scenes[int(this.json.scene) ?? 0];
    let roots: number[];
    if (isObj(scene)) {
      roots = list(scene.nodes).filter((n): n is number => int(n) !== undefined);
    } else {
      // No scene: every node that is nobody's child.
      const children = new Set<number>();
      for (const node of nodes) {
        if (isObj(node)) for (const child of list(node.children)) children.add(child as number);
      }
      roots = nodes.map((_, index) => index).filter((index) => !children.has(index));
    }
    const meshes = list(this.json.meshes);
    const seen = new Set<number>();
    const stack: { node: number; parent: Mat4 }[] = roots
      .reverse()
      .map((node) => ({ node, parent: identity() }));
    while (stack.length > 0) {
      const { node: index, parent } = stack.pop() as { node: number; parent: Mat4 };
      const node = nodes[index];
      // A node is one place in a tree; a file that says otherwise is read once.
      if (!isObj(node) || seen.has(index)) continue;
      seen.add(index);
      const matrix = numbers(node.matrix, 16);
      const local =
        matrix !== undefined
          ? Float64Array.from(matrix)
          : compose(
              numbers(node.translation, 3) ?? [0, 0, 0],
              numbers(node.rotation, 4) ?? [0, 0, 0, 1],
              numbers(node.scale, 3) ?? [1, 1, 1],
            );
      const world = multiply(parent, local);
      const mesh = meshes[int(node.mesh) ?? -1];
      if (isObj(mesh)) {
        if (int(node.skin) !== undefined) {
          throw new Refused(
            refusal(
              'buildings.model-skinned',
              'This model is bent by a skeleton (a skinned mesh), which MCSuperMods cannot follow. Save it from your modelling tool with the pose applied to the mesh and without the skeleton.',
            ),
          );
        }
        for (const primitive of list(mesh.primitives)) {
          if (isObj(primitive)) this.addPrimitive(primitive, world);
        }
      }
      const children = list(node.children).filter((n): n is number => int(n) !== undefined);
      for (let i = children.length - 1; i >= 0; i -= 1) {
        stack.push({ node: children[i] as number, parent: world });
      }
    }
    if (this.leftOut > 0) {
      this.problems.push(
        note(
          'buildings.model-parts-left-out',
          'The parts of this model that are lines or points have no surface and were left out.',
        ),
      );
    }
  }

  mesh(): ModelMesh {
    const triangles = this.triangles;
    const mesh: ModelMesh = {
      triangles,
      positions: this.positions.done(),
      materialOf: this.materialOf.done(),
      materials: this.materials,
      images: this.images,
    };
    if (this.uvs.length > 0) {
      if (this.uvs.length < triangles * 6)
        this.uvs.fill(Number.NaN, triangles * 6 - this.uvs.length);
      mesh.uvs = this.uvs.done();
    }
    if (this.colours.length > 0) {
      if (this.colours.length < triangles * 9)
        this.colours.fill(1, triangles * 9 - this.colours.length);
      mesh.colours = this.colours.done();
    }
    return mesh;
  }
}

/**
 * Reads a glTF 2.0 model, `.gltf` or `.glb`.
 *
 * @param bytes - The file.
 * @param options - `files` answers a `.gltf`'s buffer files ({@link gltfBufferFiles}).
 * @returns The mesh, or the reason there is none. Pictures are named in the mesh's `images`
 *   and are decoded by the caller.
 */
export function readGltf(bytes: Uint8Array, options: ModelReadOptions = {}): ModelReadResult {
  try {
    const { json, bin } = parse(bytes);
    const extensions = extensionsOf(json);
    if (extensions.has(DRACO)) {
      return {
        problems: [
          refusal(
            'buildings.model-draco',
            'This model is packed with Draco compression, which MCSuperMods cannot open. Save it again from your modelling tool with compression switched off.',
          ),
        ],
      };
    }
    if (MESHOPT.some((name) => extensions.has(name))) {
      return {
        problems: [
          refusal(
            'buildings.model-meshopt',
            'This model is packed with meshopt compression, which MCSuperMods cannot open. Save it again from your modelling tool with compression switched off.',
          ),
        ],
      };
    }
    const reader = new Reader(json, bin, options);
    reader.readImages();
    reader.readScene();
    if (reader.triangles === 0) {
      return {
        problems: [
          ...reader.problems,
          refusal('buildings.model-empty', 'This model has no surfaces.'),
        ],
      };
    }
    return { mesh: reader.mesh(), problems: reader.problems };
  } catch (error) {
    if (error instanceof Refused) return { problems: [error.problem] };
    // Anything else is a file that is not what it says it is; a reader never throws.
    return {
      problems: [
        refusal('buildings.model-corrupt', 'This model cannot be read: it stops before its end.'),
      ],
    };
  }
}
