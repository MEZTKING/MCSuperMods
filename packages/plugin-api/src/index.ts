/**
 * `@msm/plugin-api`: the public contract every MCSuperMods plugin uses, built-in or
 * third-party.
 *
 * @packageDocumentation
 */

export type { AiToolContribution, AiToolResult } from './app/ai-tools';
export type {
  AddElementChange,
  ChangePath,
  ChangeSetChange,
  Changeset,
  ChangeWhere,
  RemoveAssetChange,
  RemoveElementChange,
  RenameElementChange,
  SetValueChange,
  UnsetValueChange,
  WriteAssetChange,
} from './app/changeset';
export type {
  CommandContext,
  CommandPlacement,
  CommandResult,
  ShortcutContribution,
} from './app/commands';
export type {
  AssetReader,
  AssetSummary,
  ElementQuery,
  ElementSummary,
  Page,
  PageRequest,
  PickFileOptions,
  PluginContext,
  PluginFetchRequest,
  PluginFetchResponse,
  PluginSelection,
  PluginStorage,
  ProjectInfo,
  ProjectReader,
  SaveFileOptions,
  StorageScope,
} from './app/context';
export type { DevStateContribution } from './app/dev-state';
export type {
  ExportStepContribution,
  ExportStepInput,
  ExportStepResult,
} from './app/export-steps';
export type { FixContribution } from './app/fixes';
export type { HomeCard, HomeCardOpens, HomeRow } from './app/home';
export type {
  HookContribution,
  HookEvent,
  HookName,
  HookResult,
  HookSuggestion,
} from './app/hooks';
export type {
  LayoutChoice,
  LayoutChoices,
  LayoutCondition,
  LayoutDisplay,
  LayoutField,
  LayoutGroup,
  LayoutItem,
  LayoutList,
  LayoutNote,
  LayoutOneOf,
  LayoutOptional,
  LayoutPartBase,
  LayoutSection,
  LayoutShape,
  LayoutText,
  LayoutWidget,
  StudioLayout,
  StudioSectionContribution,
} from './app/layouts';
export type {
  LiveViewContribution,
  LiveViewDrawInput,
  LiveViewMode,
} from './app/live-views';
export type {
  ContentCapability,
  ManifestProblem,
  ManifestValidation,
  PluginCapabilityName,
  PluginManifest,
  PluginManifestBase,
  PluginManifestV1,
  PluginManifestV2,
} from './app/manifest';
export {
  CONTENT_CAPABILITIES,
  isPermittedHost,
  MANIFEST_LIMITS,
  MANIFEST_VERSION,
  RESERVED_PLUGIN_NAMESPACES,
  validateManifest,
} from './app/manifest';
export type {
  NetworkPermission,
  PluginCallErrorCode,
  PluginPermission,
  PluginPermissionCode,
} from './app/permissions';
export {
  APP_PLUGIN_DEADLINES_MS,
  APP_PLUGIN_LIMITS,
  PLUGIN_PERMISSION_CODES,
  POINT_PERMISSIONS,
} from './app/permissions';
export type { AppContributions, AppPointName, PluginDataFile } from './app/points';
export { APP_POINT_NAMES, EXPERIMENTAL_POINTS } from './app/points';
export type {
  AppHostMessage,
  AppSandboxArgs,
  AppSandboxMethod,
  AppSandboxRequest,
  AppSandboxResponse,
  AppSandboxResults,
  AppWorkerMessage,
  CallContextData,
  CanvasHandover,
  HeartbeatPing,
  HeartbeatPong,
  HostCall,
  HostCallAnswer,
  HostCallArgs,
  HostCallName,
  HostCallResults,
  ViewRenderData,
} from './app/protocol';
export { HOST_CALL_PERMISSIONS, SANDBOX_PROTOCOL_VERSION } from './app/protocol';
export type { SettingsField, SettingsFieldBase, SettingsPage } from './app/settings';
export type { PluginLocale, PluginLocaleFile } from './app/text';
export type { ThemeColours, ThemeContribution, ThemeTokenName } from './app/themes';
export { THEME_TOKEN_NAMES } from './app/themes';
export type {
  TryItAction,
  TryItHit,
  TryItPosition,
  TryItToolContribution,
} from './app/try-it';
export type {
  ButtonNode,
  CanvasNode,
  ColourFieldNode,
  ColumnNode,
  HeadingNode,
  LinkNode,
  ListNode,
  LiveViewNode,
  MoreOptionsNode,
  NoticeNode,
  NumberFieldNode,
  PictureNode,
  PluginCanvas,
  RowNode,
  SectionNode,
  SelectNode,
  SliderNode,
  TableNode,
  TabsNode,
  TextFieldNode,
  TextNode,
  TexturePickerNode,
  ThingPickerNode,
  ToggleNode,
  ViewChoice,
  ViewContribution,
  ViewEvent,
  ViewEventInput,
  ViewEventResult,
  ViewFieldBase,
  ViewGap,
  ViewListRow,
  ViewNode,
  ViewNodeBase,
  ViewNodeType,
  ViewPatch,
  ViewPlace,
  ViewRenderInput,
  ViewTab,
  ViewTableColumn,
  ViewTableRow,
  ViewTone,
  ViewUpdate,
} from './app/views';
export { VIEW_KIT_VERSION, VIEW_NODE_TYPES } from './app/views';
export type { MaybePromise } from './async';
export type {
  Command,
  EditorContribution,
  ElementKind,
  ElementPatch,
  ElementPatchOrigin,
  ExpansionInput,
  ExpansionResult,
  Exporter,
  ExporterInput,
  ExporterOption,
  ImportedFile,
  Importer,
  ImportResult,
  PluginContributions,
  ProjectExpander,
  ProjectValidator,
  ValidationInput,
  ValidationRegistry,
} from './contributions';
export type { Json, JsonObject, ResourceLocation } from './json';
export type {
  AudioStarterParameter,
  BooleanStarterParameter,
  BundleContext,
  ChoiceStarterParameter,
  ColourStarterParameter,
  ContentBundle,
  ContentBundleAsset,
  ContentBundleElement,
  CreatorGroup,
  ElementTemplate,
  ExampleProject,
  GameCategory,
  ImageStarterParameter,
  NumberStarterParameter,
  ProjectStarter,
  SetStarterParameter,
  StarterCreatorInfo,
  StarterGameInfo,
  StarterParameter,
  StarterParameterBase,
  StringStarterParameter,
  TemplateContext,
} from './library';
export type {
  Asset,
  Element,
  ElementCreatorMeta,
  ElementMeta,
  Namespace,
  Project,
} from './model';
export type { OutputFile, OutputLayer, OutputMergeMode, OutputSink } from './output';
export { assertProjectRelativePath, isProjectRelativePath } from './paths';
export type { Plugin } from './plugin';
export { definePlugin, PluginDefinitionError } from './plugin';
export type { Problem, ProblemReporter, ProblemSeverity } from './problems';
export type {
  PluginSearchData,
  SearchBehaviour,
  SearchBehaviourSubject,
  SearchColour,
  SearchEntryContribution,
  SearchEntryOpensType,
  SearchLimits,
  SearchOwnThings,
  SearchQuestionHint,
  SearchValidation,
  SearchVocabulary,
  SearchWordGroup,
} from './search';
export {
  BUILT_IN_SEARCH_LIMITS,
  searchOwnThingsOf,
  THIRD_PARTY_SEARCH_LIMITS,
  validateSearchContributions,
} from './search';
export type {
  BiomeAttributeFacts,
  BlockFacts,
  CommandArgumentFacts,
  CommandFacts,
  CommandFormName,
  CommandFragmentName,
  ControlFacts,
  DataFolderKey,
  DataFormName,
  DefinitionInput,
  DevFacts,
  DevGameRuleFacts,
  DimensionHeightFacts,
  EntityFacts,
  FabricFacts,
  FixedPlacementShapeFacts,
  FluidTagFacts,
  GameRuleFacts,
  GameRuleKindName,
  GeckolibFacts,
  GeneratedFile,
  ItemFacts,
  JavaProjectGenerator,
  JavaProjectInput,
  MigrationChange,
  MigrationDetail,
  MigrationDetailOp,
  MigrationInGameCheck,
  MigrationReport,
  MigrationReverse,
  ModrinthFileFacts,
  PackFormat,
  ParticleFacts,
  PlantSoilFacts,
  RangedPullFacts,
  ResourceFolderKey,
  RuntimeKeyFacts,
  ScoreboardFacts,
  SoundSetFacts,
  StatFacts,
  StatFormatName,
  Target,
  TargetChange,
  TargetChangeArea,
  TargetChangeCandidate,
  TargetChangeHandling,
  TargetChangeRefs,
  TargetChangeSet,
  TargetChangeSource,
  TargetChangeWhat,
  TargetChannel,
  TargetFacts,
  TerrainPreviewApproximatePart,
  TerrainPreviewFacts,
  TradeSoundFacts,
  VanillaFileChanges,
  VanillaPairFacts,
  VanillaToolStats,
  VanillaTradeSetFacts,
  VehicleFacts,
  WorldFacts,
  WorldgenFacts,
} from './target';
export { API_VERSION } from './version';
