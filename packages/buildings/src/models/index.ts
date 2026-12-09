/**
 * `@msm/buildings/models`: the voxeliser of 3D models (ADR 0145 D5, A7). The readers turn glTF
 * and GLB, OBJ with MTL and STL files into triangles on typed arrays ({@link readModel});
 * Blockbench cubes come through {@link meshFromCubes}; {@link voxelise} turns the triangles into
 * blocks at a size, hollow or solid, each block the nearest in colour of a chosen set.
 *
 * Pure and synchronous, and nothing throws: a refusal is a problem with a `buildings.model-*`
 * code. Pictures are never decoded here: the caller hands them in as RGBA pixels with the alpha
 * divided out ({@link textureFromPremultipliedBgra}).
 *
 * @packageDocumentation
 */
export { MODEL_BLOCK_CHOICES, modelBlockSet } from './blocks';
export { MODEL_PROBLEM_CODES, type ModelProblemCode } from './codes';
export {
  type ModelCube,
  type ModelCubeBone,
  type ModelCubeFaceUv,
  type ModelCubes,
  meshFromCubes,
} from './cubes';
export { gltfBufferFiles, isGlb, readGltf } from './gltf';
export { objMaterialFiles, readObj } from './obj';
export { textureFromPremultipliedBgra } from './pixels';
export {
  MAX_MODEL_BYTES,
  MODEL_FILE_EXTENSIONS,
  modelFileNeeds,
  modelFormatOf,
  readModel,
} from './read';
export { readStl } from './stl';
export type {
  ModelBlockChoice,
  ModelFormat,
  ModelImage,
  ModelMaterial,
  ModelMesh,
  ModelReadOptions,
  ModelReadResult,
  ModelTexture,
  ModelUp,
  ModelWrap,
  VoxeliseResult,
  VoxelSettings,
} from './types';
export {
  DEFAULT_MODEL_SIZE,
  MAX_MODEL_SIZE,
  MIN_MODEL_SIZE,
  type VoxeliseOptions,
  voxelise,
} from './voxelise';
