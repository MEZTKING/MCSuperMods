/**
 * The generator's internal tables and helpers, for the targets' own tests of their ejects (ADR
 * 0157 D1 as amended after B1340: the tests that pin a target's output build the generator with
 * that target's seams). Never imported by the app: `loadJavaProject` reaches the package through
 * a target's `src/java-project/index.ts`.
 *
 * @packageDocumentation
 */

export { VANILLA_PROJECTILE_ITEMS } from './entities';
export { generateJavaProject } from './generate';
export {
  className,
  constantName,
  eventMethodName,
  eventMethodNames,
  JAVA_KEYWORDS,
  NameTable,
} from './names';
export { PARTICLE_OPTIONS } from './particles';
export { OPTION_PARTICLES } from './portals';
export { VANILLA_MOB_EFFECTS } from './potions';
export { RUNTIME_CLIENT_SOURCES, RUNTIME_PACKAGE } from './runtime-client-sources.generated';
export { copiedText } from './runtime-copies';
export { PLANT_CLASSES } from './templates/growing-plants-java';
export { vanillaComponentsJava } from './templates/vanilla-components-java';
export { PARITY_DEFAULTS, VANILLA_PARITY_TYPES } from './vanilla-types';
