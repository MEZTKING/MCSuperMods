/**
 * `@msm/buildings`: the pure half of Copy a building (ADR 0145): the model of a copied building
 * on typed arrays, its pieces of at most 32 cubed, the review step's replacements and the block
 * colours. Pure and synchronous: no DOM, no Node API, no file access.
 *
 * This package is heavy and is for the app's main process (its worker); the window imports types
 * from it only. The voxeliser is `@msm/buildings/models`, the plan generator `@msm/buildings/plan`
 * and the mesher `@msm/buildings/mesh`.
 *
 * @packageDocumentation
 */
export * from './colours';
export * from './model';
