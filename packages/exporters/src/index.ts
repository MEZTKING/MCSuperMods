/**
 * `@msm/exporters`: turns lowered output into packs, jars and projects.
 *
 * Provides the export pipeline (`runExport`, with an injected `validateText` hook for text
 * outputs such as `mcfunction`), deterministic zips, output sinks and the vanilla pack
 * exporters: `resourcePackExporter` (`vanilla-packs`, alias `vanillaPacksExporter`) and
 * `dataPackExporter` (`vanilla-packs-data`), the Fabric content jar (`fabric-content-jar`,
 * with script transpilation through an injected `transpileScript`) and the Java project eject
 * (`java-project`, whose Java sources come from the target's Java generator, ADR 0126).
 *
 * Vanilla pack safety (ADR 0066, `vanillaSafeExporter` and `vanillaSafeDataFiles`): wraps the
 * data pack exporter so that files naming ids only the Fabric mod jar provides are left out,
 * tag entries naming them become optional and functions naming them are kept with a warning.
 *
 * A combined export is two runs, not a third exporter: the host runs `resourcePackExporter`
 * and `dataPackExporter` into two zip sinks in one folder, named by `combinedFileNames`.
 *
 * @packageDocumentation
 */

export {
  assetOutputFiles,
  EXPORTED_ASSET_FOLDERS,
  isTextureMetaPath,
  TEXTURE_META_SCHEMA,
} from './assets';
export { outputFileBytes } from './contents';
export {
  contentJarFileName,
  createFabricContentJarExporter,
  DEFAULT_MOD_VERSION,
  defaultFabricModJson,
  entityRenderers,
  FABRIC_CONTENT_JAR_EXPORTER_ID,
  FABRIC_MOD_ID_PATTERN,
  FABRIC_MOD_JSON_FILE,
  type FabricContentJarOptions,
  FabricContentJarProblemCodes,
  isScriptFile,
  laterVersion,
  MSM_RUNTIME_MOD_ID,
  needsGeckolib,
  nestedRuntimePath,
  RESERVED_MOD_IDS,
  SCRIPT_RUNTIME_MINIMUM,
  type ScriptTranspileResult,
  SEPARATE_RUNTIME_OPTION,
  sanitiseModId,
  transpiledScriptPath,
} from './fabric-content-jar/index';
export {
  createJavaProjectExporter,
  type GradleWrapper,
  JAVA_PROJECT_EXPORTER_ID,
  JAVA_PROJECT_MOD_JSON,
  type JavaProjectOptions,
  javaPackageFor,
  modClassNameFor,
} from './java-project/index';
export {
  type BuildLineNote,
  buildLineNotes,
  type FoundChangeNote,
  foundChangeSentence,
  foundChanges,
  isJavaSourcePath,
  isUpgradeScanPath,
  type JavaEditedByHand,
  type JavaNote,
  type JavaProjectScan,
  jsonValueLines,
  UPGRADE_BUILD_FILES,
  UPGRADE_SCAN_LIMITS,
  type UpgradeAdvice,
  type UpgradeNotes,
  type UpgradeNotesInput,
  type UpgradeScanFile,
  upgradeAdviceSentences,
  upgradeNotes,
  upgradeNotesMarkdown,
  type VersionFactChange,
  versionFactChanges,
} from './java-project/upgrade-notes';
export { EXPORT_MANIFEST_FILE, EXPORT_MANIFEST_FORMAT_VERSION, exportManifest } from './manifest';
export {
  createMrpack,
  MRPACK_INDEX_FILE,
  MRPACK_OVERRIDES_FOLDERS,
  type MrpackCommonInput,
  type MrpackDownload,
  type MrpackEnv,
  type MrpackInput,
  type MrpackKeptFile,
  type MrpackKeptSide,
  type MrpackSideSupport,
  mrpackFileName,
  mrpackIndex,
} from './modpack/mrpack';
export {
  chooseMrpackFabricLoader,
  compareFabricLoaderVersions,
  type MrpackLoaderChoice,
} from './modpack/mrpack-loader';
export {
  anchoredFilterRule,
  filterKeeperTag,
  modPackMcmeta,
  packMcmetaWithAnchoredFilter,
  withAnchoredFilter,
} from './pack-filter';
export { type ExportProblemCode, ExportProblemCodes } from './problem-codes';
export {
  type ExportReport,
  type ExportRequest,
  type ExportStep,
  type ExportStepOutcome,
  type ExportStepRunInput,
  resolveExporterOptions,
  runExport,
} from './run-export';
export { createFileSystemSink, createMemorySink, createZipSink } from './sinks';
export {
  combinedFileNames,
  createVanillaPacksExporter,
  dataPackExporter,
  defaultDataPackMcmeta,
  defaultResourcePackMcmeta,
  PACK_MCMETA_FILE,
  packFileName,
  resourcePackExporter,
  type VanillaPackKind,
  vanillaPacksExporter,
} from './vanilla-packs/index';
export {
  COMMAND_LITERALS,
  chestBoatIdOf,
  commandLiteralsOf,
  FATAL_DATA_FOLDERS,
  fluidProfessionIdsOf,
  MOD_ONLY_FUNCTION,
  MOD_ONLY_REFERENCE,
  type ModOnlyIds,
  modOnlyFunctionMessage,
  modOnlyIdsOf,
  modOnlyReferenceMessage,
  NEEDS_JAR,
  needsJarNotes,
  RUNTIME_REGISTRIES,
  type VanillaSafeResult,
  vanillaSafeDataFiles,
  vanillaSafeExporter,
} from './vanilla-packs/mod-only';
export { createZipBytes } from './zip';
