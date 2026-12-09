/**
 * `@msm/buildings/mesh`: the mesher of a whole building in block colours (ADR 0145 A8). From the
 * typed-array blocks of a building's pieces it makes, a piece at a time, the quads a view uploads
 * and draws as they are: only the faces a player can see, the faces of one colour in a plane
 * merged, and a block that is not a cube drawn as its shape family's one or two boxes.
 *
 * Pure and synchronous: no DOM, no WebGL, no Node API. It runs in main's worker; the window
 * imports its types only.
 *
 * @packageDocumentation
 */
export {
  fullBlocksOf,
  meshBuffers,
  meshBuilding,
  meshBuildingPiece,
  meshBytes,
  meshGround,
  paletteShapes,
  pieceBorders,
} from './building';
export { blockColours, faceColour, greyOf, type PackedColours } from './colours';
export {
  type BlockShape,
  blockShape,
  MESH_FAMILIES,
  type MeshFamily,
  meshFamily,
} from './families';
export { meshPiece } from './piece';
export {
  type BuildingMesh,
  MESH_BYTES_PER_QUAD,
  MESH_COLOUR_SIZE,
  MESH_DIRECTIONS,
  MESH_MAX_SIDE,
  MESH_POSITION_SIZE,
  MESH_SHADES,
  MESH_UNITS,
  type MeshDirection,
  type MeshedPiece,
  type MeshPieceInput,
  type MeshPieceOptions,
  type PaletteShapes,
  type PieceBorders,
  type PieceMesh,
} from './types';
