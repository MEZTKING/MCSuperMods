/**
 * One way in for every model file (ADR 0145 D5): the format by the file's name and first bytes,
 * the 256 MB limit, and the other files a model names.
 */
import { refusal } from './codes';
import { gltfBufferFiles, isGlb, readGltf } from './gltf';
import { objMaterialFiles, readObj } from './obj';
import { readStl } from './stl';
import type { ModelFormat, ModelReadOptions, ModelReadResult } from './types';

/** The largest model file that is read: 256 MB. */
export const MAX_MODEL_BYTES = 256 * 1024 * 1024;

/** The file endings of the models the readers take. */
export const MODEL_FILE_EXTENSIONS: readonly string[] = Object.freeze([
  'gltf',
  'glb',
  'obj',
  'stl',
]);

/** A model file's format, by its bytes first and its name second; `undefined` for neither. */
export function modelFormatOf(fileName: string, bytes?: Uint8Array): ModelFormat | undefined {
  if (bytes !== undefined && isGlb(bytes)) return 'glb';
  const dot = fileName.lastIndexOf('.');
  const ending = dot < 0 ? '' : fileName.slice(dot + 1).toLowerCase();
  if (ending === 'glb' || ending === 'gltf' || ending === 'obj' || ending === 'stl') return ending;
  return undefined;
}

/**
 * The other files a model needs before it can be read, by the names the model gives them
 * (beside the model's own file): a `.gltf`'s buffer files and an `.obj`'s `.mtl` files. Pictures
 * are not among them: the mesh names those once it is read.
 */
export function modelFileNeeds(fileName: string, bytes: Uint8Array): string[] {
  if (bytes.length > MAX_MODEL_BYTES) return [];
  const format = modelFormatOf(fileName, bytes);
  if (format === 'gltf') return gltfBufferFiles(bytes);
  if (format === 'obj') return objMaterialFiles(bytes);
  return [];
}

/**
 * Reads a model file.
 *
 * @param fileName - The file's name, for its format.
 * @param bytes - The file.
 * @param options - `files` answers the files of {@link modelFileNeeds}.
 * @returns The mesh, or the reason there is none (`buildings.model-*`). Never throws.
 */
export function readModel(
  fileName: string,
  bytes: Uint8Array,
  options: ModelReadOptions = {},
): ModelReadResult {
  if (bytes.length > MAX_MODEL_BYTES) {
    const mb = Math.ceil(bytes.length / (1024 * 1024));
    return {
      problems: [
        refusal(
          'buildings.model-too-large',
          `This model file is ${mb.toLocaleString('en-GB')} MB. A model can be at most 256 MB: save it with fewer surfaces from your modelling tool.`,
        ),
      ],
    };
  }
  const format = modelFormatOf(fileName, bytes);
  try {
    if (format === 'glb' || format === 'gltf') return readGltf(bytes, options);
    if (format === 'obj') return readObj(bytes, options);
    if (format === 'stl') return readStl(bytes);
  } catch {
    return {
      problems: [refusal('buildings.model-corrupt', 'This model cannot be read: it is damaged.')],
    };
  }
  return {
    problems: [
      refusal(
        'buildings.model-unknown-format',
        'MCSuperMods reads 3D models as glTF (.gltf, .glb), OBJ (.obj), STL (.stl) and Blockbench (.bbmodel) files.',
      ),
    ],
  };
}
