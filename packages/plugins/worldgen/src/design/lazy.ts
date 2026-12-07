/**
 * The lazy door to {@link lowerWorldDesign} (B1034b; ADR 0139 D27): the lowering and the land,
 * biome, Nether and End recipes behind it load by `import()` the first time a world design is
 * lowered, so they stay out of the app's first paint. The kind's registered `lower()` is
 * {@link lowerWorldDesignLazily}; a host with a synchronous use (the app's registry ids) awaits
 * {@link loadWorldDesignLowering} first and then reads {@link worldDesignLoweringIfLoaded}.
 */
import type { Element, OutputFile, TargetFacts } from '@msm/plugin-api';
import type { lowerWorldDesign } from './lower';

/** The synchronous lowering of a world design, once loaded. */
export type WorldDesignLowering = typeof lowerWorldDesign;

let loaded: WorldDesignLowering | undefined;
let loading: Promise<WorldDesignLowering> | undefined;

/**
 * Loads the world design lowering (once; later calls share the same promise).
 *
 * @returns The synchronous {@link lowerWorldDesign}.
 */
export function loadWorldDesignLowering(): Promise<WorldDesignLowering> {
  loading ??= import('./lower').then((module) => {
    loaded = module.lowerWorldDesign;
    return loaded;
  });
  return loading;
}

/** The world design lowering when {@link loadWorldDesignLowering} has finished, else `undefined`. */
export function worldDesignLoweringIfLoaded(): WorldDesignLowering | undefined {
  return loaded;
}

/**
 * The `msm:world_design` kind's `lower()`: {@link lowerWorldDesign} after the lazy load, always
 * as a promise (the same files, the same errors as a rejection).
 *
 * @param element - The `msm:world_design` element.
 * @param target - The target's facts.
 */
export async function lowerWorldDesignLazily(
  element: Element,
  target: TargetFacts,
): Promise<OutputFile[]> {
  const lower = loaded ?? (await loadWorldDesignLowering());
  return lower(element, target);
}
