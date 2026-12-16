/**
 * Instances for anything (ADR 0133): run recipes, the names and marker of the instances MSM
 * makes, the MultiMC-format writer (Prism Launcher, MultiMC, PolyMC), `ensureInstance` and the
 * CurseForge profile file.
 * Pure over an injected file system and hasher; nothing here starts a program or downloads.
 */

export {
  buildCurseForgeProfile,
  CURSEFORGE_IMPORT_STEPS,
  CURSEFORGE_MANIFEST_TYPE,
  CURSEFORGE_MANIFEST_VERSION,
  CURSEFORGE_OVERRIDES,
  CURSEFORGE_PROFILE_AUTHOR,
  type CurseForgeManifest,
  type CurseForgeProfile,
  type CurseForgeProfileOptions,
  curseForgeLoaderId,
  curseForgeManifest,
  curseForgeProfileFileName,
  curseForgeProfileName,
  describeCurseForgeProfile,
} from './curseforge-profile';
export {
  type EnsuredInstance,
  type EnsureInstanceDeps,
  ensureInstance,
} from './install';
export {
  INSTANCE_MARKER_FORMAT,
  type InstanceMarker,
  instanceMarkerText,
  listManaged,
  type ManagedInstanceEntry,
  type MarkerFile,
  parseInstanceMarker,
  readInstanceMarker,
} from './marker';
export {
  assertLoaderSupported,
  flavourSentences,
  type InstancePlacement,
  LOADER_COMPONENTS,
  type LoaderComponent,
  MMC_FLAVOURS,
  type MmcFlavourFacts,
  markerMatches,
  mmcFlavourOf,
  neoforgeLauncherRefusal,
  placeInstance,
  recipeInstanceCfg,
  recipeMmcPack,
} from './mmc-writer';
export {
  candidateName,
  candidateSuffix,
  instanceBaseName,
  isMadeName,
  isSafeOwner,
  MAX_NAME_SUFFIX,
  MAX_OWNER_LABEL,
  ownerLabel,
  serverBaseName,
} from './names';
export {
  findNeoForgeOfficialProfile,
  NEOFORGE_OFFICIAL_PROFILE_NAME,
  NEOFORGE_OFFICIAL_PROFILE_TYPE,
  type NeoForgeClientInstall,
  type NeoForgeClientReadiness,
  type NeoForgeInstallerFile,
  type NeoForgeOfficialProfile,
  neoforgeClientInstall,
  neoforgeClientReadiness,
  neoforgeInstallerFile,
  neoforgeOfficialVersionId,
} from './neoforge-official';
export {
  describeRecipe,
  InstanceError,
  type InstanceErrorCode,
  type InstanceRole,
  isPackFileName,
  isServerAddress,
  isWorldFolderName,
  noNeoForgeSentence,
  type RecipeDescription,
  type RecipeExtraMod,
  type RecipeLauncher,
  type RecipeLoader,
  type RecipeLoaderKind,
  type RecipeLoaderLaunchers,
  type RecipeMod,
  type RecipeModLoader,
  type RecipeNeoForgeFacts,
  type RecipePack,
  type RecipePlace,
  type RecipeProjectFacts,
  type RecipeTargetFacts,
  type RecipeWorld,
  type RecipeWorldSource,
  RUN_RECIPE_FORMAT,
  type RunAction,
  type RunPurpose,
  type RunRecipe,
  recipeFor,
  type ServerAddress,
} from './recipe';
export {
  buildStaged,
  clearStaleStaging,
  newStagingId,
  STAGING_FOLDER,
  STAGING_STAMP,
  type StagingFileSystem,
  StagingTakenError,
} from './staging';
