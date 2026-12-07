/**
 * `@msm/plugin-worldgen`: built-in MSM plugin contributing the world generation kinds (ADR 0022
 * D4: biomes, configured and placed features, dimensions, world presets and the tier-B
 * registries) and the world design `msm:world_design` (ADR 0139 D1), their "New element"
 * templates and the `worldgen.*` project validators (D8).
 */
import { definePlugin } from '@msm/plugin-api';
import { worldDesignKind, worldgenKinds } from './kinds';
import { worldgenTemplates } from './templates';
import { worldgenValidators } from './validators';

export * from './design/index';
export * from './kinds';
export * from './lowering';
export { worldgenTemplates } from './templates';
export {
  WORLD_DESIGN_PROBLEM_CODES,
  WORLDGEN_PROBLEM_CODES,
  worldgenValidators,
} from './validators';

export default definePlugin({
  id: 'msm.worldgen',
  apiVersion: '^1.0.0',
  contributes: {
    elementKinds: [...worldgenKinds, worldDesignKind],
    elementTemplates: [...worldgenTemplates],
    validators: [...worldgenValidators],
    searchData: () => import('./search').then((m) => m.SEARCH),
  },
});
