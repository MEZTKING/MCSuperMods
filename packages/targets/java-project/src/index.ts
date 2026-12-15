/**
 * `@msm/target-java-project`: the Java project generator shared by every target (ADR 0157 D1).
 * A target fills a {@link JavaSeams} in its own `src/java-project/seams.ts` and exports
 * `makeJavaProjectGenerator(seams)` from `src/java-project/index.ts`, which its `loadJavaProject`
 * loads by a dynamic `import()` (ADR 0126 D2), so the generator stays a lazy chunk. Like
 * `@msm/target-migrate`, it holds no version fact and imports no target (`tools/check-deps`).
 *
 * Exported beside the generator: the Java builders and types a target's seams are written with.
 *
 * @packageDocumentation
 */

export {
  type ArgumentKind,
  type ArgumentTypes,
  boundedType,
  putText,
  registries,
  typedAfter,
} from './commands';
export { generateJavaProject, type JavaEntrypoints, makeJavaProjectGenerator } from './generate';
export type { ThrowableSpec } from './items';
export {
  identifierExpression,
  indent,
  JavaFile,
  javaFloat,
  javaInt,
  javaString,
} from './java';
export { type FieldShape, type OptionField, opt, req } from './particles';
export type {
  BlockSeams,
  BoatSeams,
  CommandSeams,
  EntityRendererSeams,
  FluidSeams,
  GeckolibMobs,
  JavaSeams,
  MobRenderer,
  ProfessionSeams,
  ProjectSeams,
  ThrowableSeams,
  VanillaSeams,
  VersionNotes,
} from './seams';
export { type BlockSoundsSpec, nullable, SOUND_EVENTS } from './sounds-and-pairs';
