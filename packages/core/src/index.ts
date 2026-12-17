/**
 * `@msm/core`: the MCSuperMods project model. IR types (re-exported from
 * `@msm/plugin-api`, ADR 0008), deterministic serialisation, project load/save with an
 * injected file system, the element kind registry, the undoable command stack, the
 * lowering driver and the reference index.
 *
 * @packageDocumentation
 */

export type {
  CommandEffect,
  CommandEvent,
  CommandStackOptions,
  ProjectCommand,
  RemoteChangeOptions,
  StepRecipe,
  StoredStep,
  StoredSteps,
} from './commands/command-stack';
export { CommandStack } from './commands/command-stack';
export type { EditOptions, SpacesOptions } from './commands/commands';
export { commands, DuplicateElementError, ElementNotFoundError } from './commands/commands';
export type { JsonPatchOperation } from './commands/json-pointer';
export { immerPatchesToJsonPatch, parseJsonPointer, toJsonPointer } from './commands/json-pointer';
export type { MemoryFileSystem } from './fs/memory-file-system';
export { createMemoryFileSystem } from './fs/memory-file-system';
export { assertProjectRelativePath, isProjectRelativePath } from './fs/paths';
export type { DirEntry, ProjectFileSystem } from './fs/project-file-system';
export * from './history/index';
export {
  ASSETS_DIR,
  CONTENT_DIR,
  elementFilePath,
  mediaTypeForPath,
  PROJECT_FILE,
} from './io/layout';
export type { LoadResult } from './io/load';
export { loadProject } from './io/load';
export type { Migrator } from './io/migrate';
export { migrateDocument, UnsupportedFormatVersionError } from './io/migrate';
export { elementMigrators, projectMigrators } from './io/migrators';
export type { SaveManifest, SaveOptions, SaveResult } from './io/save';
export { createSaveManifest, saveProject } from './io/save';
export type { ExpandProjectResult } from './lowering/expand-project';
export {
  expandProject,
  expandProjectSync,
  expansionOriginKey,
  mapProblemsToOrigins,
  originForProblem,
  projectExpanders,
} from './lowering/expand-project';
export type { FormatsTargetCandidate } from './lowering/formats-target';
export { elementFormatsTarget } from './lowering/formats-target';
export type { LowerProjectOptions, LowerResult } from './lowering/lower-project';
export { lowerProject } from './lowering/lower-project';
export { lowerProjectAsync } from './lowering/lower-project-async';
export type { MergeEntry, MergeOptions, MergeOutputResult } from './lowering/merge-outputs';
export { mergeOutputFiles } from './lowering/merge-outputs';
export { isPaperOnlyFile, PAPER_FOLDER, paperFilePath } from './lowering/paper-files';
export { AsyncResultError, requireSyncResult } from './lowering/sync-result';
export type { LoweringTarget } from './lowering/target-formats';
export { inTargetFormats, renamedDataPath } from './lowering/target-formats';
export * from './model/index';
export type {
  Modpack,
  ModpackKeptFile,
  ModpackLoader,
  ModpackMod,
  ModpackModEnv,
  ModpackProject,
  ModpackSide,
  ModpackSideSupport,
} from './modpack/modpack';
export {
  compareModpackKeptFiles,
  createModpack,
  isFabricLoaderVersion,
  isModpackKeptPath,
  isModpackLoaderVersion,
  isModpackProjectPath,
  isModrinthCdnUrl,
  MODPACK_FILE,
  MODPACK_FORMAT_VERSION,
  MODPACK_KEPT_FOLDER,
  MODPACK_MAX_ENTRIES,
  MODPACK_MAX_KEPT_FILES,
  ModpackFormatError,
  modpackKeptLocation,
  modpackLoader,
  parseModpack,
  serialiseModpack,
  withModpackLoader,
} from './modpack/modpack';
export type { ProblemCode } from './problems/codes';
export { ProblemCodes } from './problems/codes';
export type { ProjectEdition } from './project/edition';
// The edition's reader is the subpath `@msm/core/edition` (ADR 0160 D1), like the loaders'.
export { EDITION_SETTING } from './project/edition-setting';
// The loaders' reader is the subpath `@msm/core/loaders` (ADR 0159 D6), so the window's first
// paint, which holds this index, carries only the setting's name and the type.
export type { ProjectLoader } from './project/loaders';
export { LOADERS_SETTING } from './project/loaders-setting';
export type { Reference, ReferenceIndex } from './refs/reference-index';
export {
  buildReferenceIndex,
  compareReferences,
  normaliseReferenceId,
} from './refs/reference-index';
export { collectTextReferences } from './refs/text-references';
export {
  DuplicateKindError,
  defaultKindRegistry,
  ElementKindRegistry,
} from './registry/element-kind-registry';
export { PluginCompatibilityError, registerPlugin } from './registry/register-plugin';
export { parseJson, stableStringify, utf8 } from './serialise/index';
export * from './upgrade/index';
