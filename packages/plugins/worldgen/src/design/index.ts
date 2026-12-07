/**
 * `msm:world_design` (ADR 0139 D1, its notes in "Close (B930)"): one World Type held as the
 * World designer's plain values ({@link WorldDesignData}, `./types.ts`), lowered by its own
 * {@link lowerWorldDesign} to plain worldgen files on both targets (ADR 0139 D2, D3, D5, D6; B923):
 *
 * - the land by its kind: MCSuperMods land (`land-msm.ts`), Minecraft's land reshaped
 *   (`land-minecraft.ts`), Caves only and Empty (`land-special.ts`);
 * - the biomes and their layout (`biomes.ts`), land kinds of my own (`lands.ts`);
 * - the height and the dimension types (`height.ts`, `dimension-type.ts`);
 * - the Nether and the End (`nether.ts`, `end.ts`; ADR 0139 D16, D17): Minecraft's by id unless
 *   the design makes its own;
 * - the world preset, its tag entry and its name (`preset.ts`);
 * - {@link lowerWorldDesign} itself (`lower.ts`), which the kind's `lower()` loads by `import()`
 *   (`lazy.ts`), and the checks the schema cannot make (`check.ts`), which the
 *   `msm.worldgen.world-design` validator loads the same way, so neither is in the app's first
 *   paint (B1034b, ADR 0139 D27). This index re-exports only the light parts; the renderer's
 *   build treats these modules as free of side effects (`app/electron.vite.config.ts`).
 *
 * Every file is MSM's own; vanilla content is named by id only (no vanilla file is ever copied).
 * Every version fact comes from the target's `worldgen.designer` (`WorldDesignerFacts`).
 */
export { OUTER_BANDS } from './end';
export { reshapesMinecraftLand } from './land-minecraft';
export { isFlowPreset, ownDesignTerms } from './land-msm';
export {
  loadWorldDesignLowering,
  lowerWorldDesignLazily,
  type WorldDesignLowering,
  worldDesignLoweringIfLoaded,
} from './lazy';
export { lowerWorldDesign } from './lower';
export { MSM_NETHER_CLIMATE } from './nether';
export * from './types';
