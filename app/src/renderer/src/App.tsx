import {
  createEmptyProject,
  type ElementRef,
  type Json,
  type Problem,
  type Project,
  type ProjectEdition,
  type Element as ProjectElement,
  type ProjectLoader,
  type Reference,
  type ResourceLocation,
} from '@msm/core';
import { structureSaveFileName } from '@msm/interop';
import type {
  ExampleProject,
  Plugin,
  PluginSelection,
  ProjectStarter,
  Target,
} from '@msm/plugin-api';
import { RULES_KIND } from '@msm/plugin-rules';
import type { SearchHit } from '@msm/search';
import { builtInTargets, targetById, targetFacts } from '@msm/targets';
import { Dialog, Toast, Tooltip } from 'radix-ui';
import {
  lazy,
  type ReactNode,
  Suspense,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
} from 'react';
import type { MenuCommand } from '../../shared/ipc-channels';
import type {
  AppSettingsPatch,
  LaunchableLauncher,
  LauncherSettings,
  MapsPlatform,
  MinecraftStatus,
  ModpackListEntry,
  MsmBridge,
  RecentProjectView,
  SafeModeInfo,
  StagedPluginPackage,
  WorldInfo,
} from '../../shared/platform';
import { elementChipLabel } from './ai/context-blocks';
import { SoundPlayerProvider, type SoundSources, SoundSourcesProvider } from './audio/provider';
import { createVanillaSoundReader } from './audio/vanilla-sounds';
import {
  type BedrockRuns,
  type BedrockSurfaces,
  madeForBedrockOnly,
  playInBedrock,
  useProjectBedrockPlan,
} from './bedrock-project/start';
import { namespaceOfId } from './changeset/creator-sets';
import {
  applyPluginChange,
  collectPluginFixes,
  doSuggestion,
  type KindOwner,
  type PluginChangeHost,
  type PluginChangeMessage,
  type PluginChangeReview,
  type PluginFixWords,
  PluginSuggestions,
  runPluginFix,
  suggestionLine,
} from './changeset/plugin-changeset';
import {
  BUILT_IN_COMMAND_IDS,
  BUILT_IN_COMMANDS,
  type BuiltInCommandId,
  type CommandHandlers,
  commandWords,
  definitionOf,
  type FocusedLocation,
  GAME_TYPE_COMMAND_PREFIX,
  gameTypeCommandLines,
  paletteCommands,
  referenceAt,
} from './commands/built-in-commands';
import {
  applyPluginChangeset,
  collectPluginCommands,
  commandForKeys,
  elementMenuCommands,
  type PluginCommand,
  type PluginCommandList,
  PluginCommandRunner,
} from './commands/plugin-commands';
import { AiStartDialog } from './components/AiStartDialog';
import { AiPanel } from './components/ai/AiPanel';
import { AiController, useAiPanelStore } from './components/ai/ai-controller';
import type { AiPicture } from './components/ai/ai-pictures';
import { AiPicturesContext } from './components/ai-pictures/ai-pictures-host';
import { useAiPicturesHost } from './components/ai-pictures/use-ai-pictures-host';
import { ExportBedrockDialog } from './components/bedrock-export/open';
import { type BringInStart, isBringInFile, onOpenBringIn } from './components/bring-in/open';
import { type Choice, ChoiceDialog } from './components/ChoiceDialog';
import { CommandPalette, type PaletteCommand } from './components/CommandPalette';
import { ConfirmDialog } from './components/ConfirmDialog';
import { CreatorDialog, type CreatorEditRequest } from './components/creator/CreatorDialog';
import { type CreatorStart, creatorFlows } from './components/creator/creator-model';
import { drawsOwnPreview, EditorArea, type UsedByEntry } from './components/EditorArea';
import { ElementSidebar, GROUP_LABELS, TECHNICAL_GROUPS } from './components/ElementSidebar';
import { ExamplesDialog, mergedPhrase } from './components/ExamplesDialog';
import {
  ExportJavaProjectDialog,
  FOLDER_NOT_EMPTY_CODE,
  JAVA_PROJECT_REVEAL_LABEL,
  javaProjectWrittenMessage,
  rulesNotInEject,
} from './components/ExportJavaProjectDialog';
import {
  defaultOptionValues,
  GECKOLIB_DOWNLOAD_MESSAGE,
  GECKOLIB_MISSING_CODE,
  GECKOLIB_TEST_DOWNLOAD_MESSAGE,
  projectNeedsGeckolib,
} from './components/exporter-options';
import {
  type FunctionCaret,
  GO_TO_DEFINITION_EVENT,
  monacoCaret,
} from './components/function-editor/caret';
import { lineOffset } from './components/function-editor/source-text';
import {
  type HistoryIntent,
  hideHistory,
  showHistory,
  useHistoryView,
} from './components/history/open';
import { exampleForStarter } from './components/home/gallery/flow-examples';
import {
  type GalleryCard,
  galleryGroups,
  galleryModName,
} from './components/home/gallery/gallery-model';
import { HomeGallery } from './components/home/gallery/HomeGallery';
import {
  LEARN_FIRST_MOD_EXAMPLE,
  LEARN_SHOWROOM_EXAMPLE,
} from './components/home/gallery/learn-cards';
import { Home } from './components/home/Home';
import { type MakeChoice, MakeChooser } from './components/home/MakeChooser';
import { MoreIdeas } from './components/home/MoreIdeas';
import { RenameThingDialog } from './components/home/MyThings';
import { copyData, copyId, type ThingCard, thingCards } from './components/home/things';
import { type MakeTile, type ShownTile, shownTiles } from './components/home/tiles';
import {
  ImportAssetsDialog,
  importFileFilters,
  importPickerTitle,
} from './components/ImportAssetsDialog';
import {
  BLOCKBENCH_IMPORT_NOTE,
  BLOCKBENCH_IMPORT_SUMMARY,
  ImportFilesDialog,
  type TestWorldBuilds,
} from './components/ImportFilesDialog';
import {
  describeJarSource,
  type InstallTargetOption,
  installTargetName,
  type ManualLauncher,
  type ManualLauncherRoot,
} from './components/install-target';
import { OfferCardHost } from './components/instances/OfferCard';
import { openPlayWithFriends, playWithFriendsAvailable } from './components/instances/server-words';
import { isSharedId, kindArgs, problemElement, sharedRowLabel } from './components/kind-words';
import { mainLayout } from './components/main-layout';
import {
  MinecraftTexturesContext,
  type MinecraftTexturesHost,
  minecraftTexturesHostOf,
} from './components/mc-textures/host';
import { metaChange, pictureChange } from './components/mc-textures/picture-change';
import {
  type MinecraftFilesRequest,
  onOpenMinecraftFiles,
} from './components/minecraft-files/open';
import { NewElementDialog, NewNamespaceDialog } from './components/NewElementDialog';
import { modFolder, modNameError, NewModDialog } from './components/NewModDialog';
import { PluginExportDialog } from './components/PluginExportDialog';
import { PlayControls } from './components/play/PlayControls';
import { PublishToModrinthDialog } from './components/publish/open';
import { RenameElementDialog, type SharedNameLines } from './components/RenameElementDialog';
import { RightDock } from './components/RightDock';
import { StatusBar } from './components/StatusBar';
import { StatusToast } from './components/StatusToast';
import { SETTINGS_CATALOGUE } from './components/settings-catalogue';
import { SurpriseDialog, type SurprisePrepare } from './components/surprise/SurpriseDialog';
import {
  offerTestInstance,
  TestInMinecraftDialog,
  testInMinecraftMessage,
} from './components/TestInMinecraftDialog';
import { afterMovingGroup, ThingsToFix } from './components/ThingsToFix';
import { modKey, SearchDoorField, Toolbar, type ToolbarPluginExport } from './components/Toolbar';
import type { OpenTemplateStart } from './components/templates/open';
import { NewTextureDialog } from './components/texture-editor/NewTextureDialog';
import { TextureEditorDialog } from './components/texture-editor/TextureEditorDialog';
import type { TogetherController } from './components/together/controller';
import { UpdateBanner, updateCheckMessage } from './components/UpdateBanner';
import { UsagesDialog } from './components/UsagesDialog';
import { DialogContent, DialogRoot } from './components/ui/DialogContent';
import { scrollBehaviour } from './components/ui/motion';
import type { UpgradeViewsHost } from './components/upgrade/before-after/host';
import { noticeShows, useUpgradeNotice } from './components/upgrade/use-upgrade-notice';
import { WelcomeDialog } from './components/WelcomeDialog';
import { WhatsNewDialog } from './components/WhatsNewDialog';
import { WishlistDialog } from './components/WishlistDialog';
import { WorldPickerDialog } from './components/WorldPickerDialog';
import { onOpenConvertWorld } from './convertworld/open';
import type { ChangeOptions } from './forms';
import type { HubTabId } from './gamehub/hub-model';
import { hubProjectKey, useHubStore } from './gamehub/hub-store';
import type { HubActions, HubLibrary } from './gamehub/tabs/shared/hub-context';
import type { Idea, IdeaInput, IdeaSpec } from './ideas/ideas';
import { hidePerfPage, showPerfPage, usePerfPage } from './liveviews/perf/open';
import { usePluginLiveViews } from './liveviews/plugin-views';
import { useModpackStudioStore } from './modpacks/modpack-store';
import { onOpenModpackBringIn, openModpackBringIn } from './modpacks/open-bring-in';
import type { PackMove } from './modpacks/upgrade';
import { builtInPlugins } from './plugins/built-in';
import type { ExternalPluginState } from './plugins/external-plugins';
import type { PluginRegistry } from './plugins/registry';
import { PreviewPanel, type VanillaAssetReader } from './preview';
import { useShowroomStore } from './redstone/showroom-store';
import type { SearchActionHost, SearchStartMod } from './search/actions';
import { type AskAiDraft, askAi, NO_KEY_LINE } from './search/ask-ai';
import type { SearchClient } from './search/client';
import type { ResultPreviewHost } from './search/ResultPreview';
import type { SearchActionOptions } from './search/SearchPanel';
import type { AppLists, SearchFeed, VanillaSort } from './search/sources';
import { SEARCH_MODE, type SearchActionKey, type SearchDoor, searchWords } from './search/wording';
import { closeRequestHandlers } from './session/close-requests';
import { namespaceFromFolderName } from './session/element-defaults';
import {
  DELETE_ANYWAY_LABEL,
  exportedIdsWarningText,
  REMOVE_ANYWAY_LABEL,
} from './session/exported-ids';
import { importerFileFilters, isBlockbenchImporter } from './session/importers';
import { backupNote, takeInstallBackup } from './session/install-backups';
import {
  FUNCTION_KIND,
  functionElementUri,
  mcfunctionProjectIds,
} from './session/mcfunction-problems';
import { flushPendingEdits } from './session/pending-edits';
import {
  displayNameOf,
  findProjectElement,
  missingPictureOf,
  type PlainFix,
  plainProblem,
  plainProblemWords,
  problemThingName,
  removeAtPointer,
  stepPointerOf,
} from './session/plain-problems';
import {
  APPLY_CHANGESET_LABEL,
  type ExportResult,
  type NewProjectOptions,
  type OpenOutcome,
  type PackDelivery,
  type PackKind,
  type ProjectSession,
} from './session/project-session';
import { buildSessionReferenceIndex } from './session/references';
import { createRenderLowering } from './session/render-lowering';
import { kindRegistry, loadSchemaContext } from './session/schema-context';
import type { SharedBar, ShareWords } from './session/share-mod';
import {
  type CommandSource,
  createCommandDeduper,
  keysLabel,
  keysOfEvent,
  shortcutFor,
} from './shortcuts';
import type { ShowcaseClip } from './showcase/clip';
import { ShowcaseGallery } from './showcase/ShowcaseGallery';
import { showcaseModName, showcasesFor } from './showcase/showcases';
import type { AiAppliedStep } from './store/ai-store';
import { useInstancesStore } from './store/instances-store';
import { connectPlay, playGameSettings, usePlayStore } from './store/play-store';
import { usePreferences } from './store/preferences';
import { type StatusMessage, useUiStore } from './store/ui-store';
import {
  type BlocksItemsStudioHost,
  BlocksItemsStudioHostContext,
} from './studios/blocks-items/host';
import { ElementForm } from './studios/ElementForm';
import {
  dataExportDisabledReason,
  dataInstallDisabledReason,
  elementLayers,
  errorCount,
  exportDisabledReason,
  exporterProblems,
  fabricJarExportDisabledReason,
  hasLayerOutput,
  hasMsmOutput,
  installDisabledReason,
  installTargetOption,
  layerProblems,
  MSM_CONTENT_NOTE,
  noFabricReason,
  userFacingExportProblems,
} from './studios/export-state';
import type { CompleteFunction } from './studios/FunctionEditor';
import type { VeryEasyPick } from './studios/plain';
import { setPluginViewApp } from './studios/plugin/view-app';
import { type PlainProblemWords, PlainProblemWordsContext } from './studios/rules/problem-words';
import { ScriptStudioHostContext } from './studios/scripting/host';
import { projectScripts } from './studios/scripting/script-model';
import {
  BUILDING_MCSTRUCTURE_EXPORT,
  type StructureStudioHost,
  StructureStudioHostContext,
} from './studios/structures/host';
import { templateContext, templatesFor } from './studios/templates';
import { useSchemaContext } from './studios/use-schema-context';
import { type WorldDesignerHost, WorldDesignerHostContext } from './studios/world-designer/host';
import { rollSurprise, type SurpriseMod, themeById, themeOfSeed } from './surprise/surprise';
import { retexture, textureIdOf } from './textures/retexture';
import { TextureDropContext, type TextureDropHandler } from './textures/texture-drop';
import { useTryItStore } from './tryit/tryit-store';
import { hideWhatsInMod, showWhatsInMod, useWhatsInMod } from './whats-in-mod/open';

/**
 * A plugin's selection of the open element: its id and kind (ADR 0156 D7: two things may share an
 * id), or nothing open.
 */
function selectionOf(element: ProjectElement | null): PluginSelection {
  return element === null
    ? { elementIds: [] }
    : {
        openElementId: element.id,
        openElementKind: element.kind,
        elementIds: [element.id],
        elementKinds: [element.kind],
      };
}

function messageOf(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

function isEditableTarget(element: Element | null): boolean {
  return (
    element instanceof HTMLTextAreaElement ||
    element instanceof HTMLSelectElement ||
    (element instanceof HTMLInputElement &&
      element.type !== 'checkbox' &&
      element.type !== 'radio') ||
    (element instanceof HTMLElement && element.isContentEditable)
  );
}

/** Joins a project-relative path onto the absolute project root with the root's separator. */
export function joinProjectPath(root: string, relative: string): string {
  const separator = root.includes('\\') && !root.includes('/') ? '\\' : '/';
  const trimmed = root.endsWith(separator) ? root.slice(0, -1) : root;
  return `${trimmed}${separator}${relative.split('/').join(separator)}`;
}

/** The bar that says plugins are off (ADR 0137 D8; B845), loaded only when they are. */
const SafeModeBar = lazy(() => import('./components/plugins/SafeModeBar'));
/** Save as a template… (ADR 0161 D4; B1459), loaded when first opened. */
const SaveTemplateDialog = lazy(() => import('./components/templates/SaveTemplateDialog'));
/** New project from a starter, with its version picker (B1379: loaded on first use). */
const NewProjectDialog = lazy(() =>
  import('./components/NewProjectDialog').then((module) => ({ default: module.NewProjectDialog })),
);
/** Home's hero stage and the Learn row's pictures (ADR 0143 D6, B1059), lazy chunks. */
const HeroStage = lazy(() => import('./components/home/gallery/HeroStage'));
const LearnPicture = lazy(() => import('./components/home/gallery/LearnPicture'));
const PutInWorldHost = lazy(() => import('./copybuilding/place/Host'));
/** The question before install for a plugin file dropped on the window (ADR 0137 D4; B845). */
const InstallQuestion = lazy(() => import('./components/plugins/InstallQuestion'));
/** "This mod uses the plugin X. Get it" (B858), loaded only when the mod names a plugin. */
const NeededPlugins = lazy(() => import('./components/plugins/NeededPlugins'));
/** The review sheet for a plugin's changes (ADR 0137 D5; B847), loaded when one must be shown. */
const ChangeSheet = lazy(() => import('./components/plugins/ChangeSheet'));

/** Settings (ADR 0131), loaded when it is opened (B954, first paint). */
const SettingsDialog = lazy(() =>
  import('./components/SettingsDialog').then((module) => ({ default: module.SettingsDialog })),
);

/** Upgrade project target (ADR 0136), loaded when it is opened (B954, first paint). */
const UpgradeTargetDialog = lazy(() =>
  import('./components/UpgradeTargetDialog').then((module) => ({
    default: module.UpgradeTargetDialog,
  })),
);

/** Picture to texture (ADR 0048), loaded when it is opened (B954, first paint). */
const PictureToTextureDialog = lazy(() =>
  import('./components/texture-editor/PictureToTextureDialog').then((module) => ({
    default: module.PictureToTextureDialog,
  })),
);

/** Try it's view (ADR 0085), a lazy chunk with the simulation and the renderer. */
const TryItView = lazy(() => import('./tryit/TryItView'));
/** The Game and map Studio (ADR 0132 D1; B735), a lazy view as Try it is. */
const GameHub = lazy(() => import('./gamehub/GameHub'));
/** The Modpack Studio (B750, PLAN-game-studio D14), a lazy view as the Game and map Studio is. */
const ModpackStudio = lazy(() => import('./modpacks/ModpackStudio'));
/** The Redstone showroom (ADR 0138, ADR 0132 D13; B907 built it, B911 wires it), a lazy view. */
const RedstoneShowroom = lazy(() => import('./redstone/RedstoneShowroom'));
// What this mod does (ADR 0151 D8; B1248): `view.ts` keeps the page's chunk list out of here.
const WhatThisModDoes = lazy(() => import('./whats-in-mod/view'));
// Will it slow the game? (ADR 0154 D1; B1291), the same way.
const loadPerf = () => import('./session/perf-doors');
const PerfPage = lazy(() => loadPerf().then((module) => ({ default: module.PerfPageDoor })));
// Project history's timeline (ADR 0153 D5; B1278), a lazy view over the editor area.
const HistoryView = lazy(() => import('./components/history/HistoryView'));
// Working together's panel (ADR 0162 D1, D3; B1481): kept mounted while sharing or joined; its
// controller is kept in `togetherControl` for the palette's Stop sharing (B1484).
const TogetherPanel = lazy(() => import('./components/together/door'));
/** A game type's name when the open mod has no game yet (B735). */
const GameNameDialog = lazy(() => import('./gamehub/GameNameDialog'));
/** "Export as a map…" (ADR 0116 D2), a lazy chunk loaded when it opens. */
const ExportMapDialog = lazy(() => import('./components/ExportMapDialog'));
// Export as a Paper plugin (B788): the dialog and the Paper exporter are chunks of their own.
const ExportPaperDialog = lazy(() => import('./components/ExportPaperDialog'));
// Export as a mod… (ADR 0159 D6; B1412): one row a mod loader, loaded on first use.
const ExportModDialog = lazy(() => import('./components/ExportModDialog'));
/** Copy a building (ADR 0145 D1; B1125), a lazy chunk with the building view in one of its own. */
const copyBuilding = () => import('./copybuilding/Host');
const CopyBuildingHost = lazy(copyBuilding);
/** Convert a world (ADR 0146 D1; B1146), a lazy chunk; needs no mod. */
const ConvertWorldDialog = lazy(() => import('./convertworld/ConvertWorldDialog'));
/** Bring in a pack or mod (ADR 0151 D1; B1244), a lazy chunk; needs no mod. */
const BringInHost = lazy(() => import('./components/bring-in/BringInDialog'));
/** Open a template…'s card (ADR 0161 D4; B1460): File > Open a template… and a dropped file. */
const OpenTemplateCard = lazy(() => import('./components/templates/OpenTemplateCard'));
const MinecraftFilesDialog = lazy(
  () => import('./components/minecraft-files/MinecraftFilesDialog'),
);

/** The search's actions (`run-action.ts`), loaded with the panel (ADR 0124 D9; B664). */
let searchActions: typeof import('./search/run-action') | null = null;
/** The search panel (ADR 0124 D6, D10; B663), a lazy chunk with the actions. */
const SearchPanel = lazy(async () => {
  const [panel, actions] = await Promise.all([
    import('./search/SearchPanel'),
    import('./search/run-action'),
  ]);
  searchActions = actions;
  return panel;
});
/** The selected result's live picture (ADR 0124 D9; B665). */
const ResultPreview = lazy(() => import('./search/ResultPreview'));
/** The user guide read inside the app (ADR 0124 D14; B661). */
const GuideDialog = lazy(() => import('./components/GuideDialog'));
const UpgradeNotice = lazy(() => import('./components/upgrade/UpgradeNotice'));
/** The upgrade report's before and after views (ADR 0136 D13; B819), one lazy chunk. */
const UpgradeBeforeAfter = lazy(() => import('./components/upgrade/BeforeAfter'));
/** The upgrade report's Minecraft changed these too (ADR 0136 D11; B823, B819). */
const UpgradeVanillaFiles = lazy(() =>
  import('./components/upgrade/BeforeAfter').then((module) => ({
    default: module.MovedVanillaFiles,
  })),
);
/** The upgrade report's If you exported a Java project (ADR 0136 D8; B822, wired by B819). */
const UpgradeJavaProject = lazy(() =>
  import('./components/upgrade/BeforeAfter').then((module) => ({
    default: module.MovedJavaProject,
  })),
);

/** The upgrade report's Mods in this pack (ADR 0136 D9; B821, wired by B820). */
const UpgradeModpackMods = lazy(() =>
  import('./components/upgrade/parts/ModpackMods').then((module) => ({
    default: module.ModpackMods,
  })),
);
/** Check on other versions and what moving back cannot put back (ADR 0136 D7; B820). */
const UpgradeOtherVersions = lazy(() =>
  import('./components/upgrade/OtherVersions').then((module) => ({
    default: module.OtherVersions,
  })),
);
const UpgradeMoveBackLead = lazy(() =>
  import('./components/upgrade/OtherVersions').then((module) => ({
    default: module.MoveBackLead,
  })),
);

/** How long after an edit the Game and map Studio checks again whether the mod needs its jar. */
const HUB_PACKS_DELAY_MS = 600;
/** The kind of a game (ADR 0132 D2: one per mod). */
const GAME_KIND = 'msm:game';
/** The action of a message after a file or folder was written (B1203). */
const SHOW_IN_FOLDER = 'Show in folder';
/** The kind of a building (the Map tab's Buildings step, ADR 0116). */
const BUILDING_KIND = 'minecraft:structure_template';

/** Whether a mod has a game (ADR 0132 D2). */
function hasGame(mod: Project | null): boolean {
  return gameIdOf(mod) !== undefined;
}

/** The id of a mod's game, if it has one (ADR 0132 D2: one per mod). */
function gameIdOf(mod: Project | null): string | undefined {
  for (const namespace of mod?.namespaces ?? []) {
    const game = namespace.elements.find((element) => element.kind === GAME_KIND);
    if (game !== undefined) return game.id;
  }
  return undefined;
}

/** Whether a mod has a building yet. */
function hasBuilding(mod: Project | null): boolean {
  return (
    mod?.namespaces.some((namespace) =>
      namespace.elements.some((element) => element.kind === BUILDING_KIND),
    ) === true
  );
}

/** A game type's name question (`game_name`), when it has one. */
function gameNameParameter(starter: ProjectStarter) {
  return starter.parameters?.find((parameter) => parameter.id === 'game_name');
}

/** Whether `name` answers a game type's name question (its pattern and length). */
function fitsGameName(starter: ProjectStarter, name: string): boolean {
  const parameter = gameNameParameter(starter);
  if (parameter?.type !== 'string' || name === '') return false;
  if (parameter.maxLength !== undefined && name.length > parameter.maxLength) return false;
  return parameter.pattern === undefined || new RegExp(parameter.pattern).test(name);
}

/** The app's own lists the search reads (ADR 0124 D3; B660, B662). */
const SEARCH_LISTS: AppLists = {
  commands: [
    ...BUILT_IN_COMMAND_IDS.map((id) => {
      const { title, sentence } = BUILT_IN_COMMANDS[id];
      return {
        id,
        title,
        sentence,
        words: commandWords(
          id,
          builtInTargets.map((bundle) => bundle.target.mcVersion),
        ),
      };
    }),
    // The game types not built yet (B735): found by their words, they open the catalogue.
    ...gameTypeCommandLines(
      new Set(
        builtInPlugins.flatMap((plugin) =>
          (plugin.contributes.projectStarters ?? []).map((starter) => starter.id),
        ),
      ),
    ),
  ],
  settings: SETTINGS_CATALOGUE,
  kinds: {
    label: (kind) => GROUP_LABELS[kind],
    technical: (kind) => TECHNICAL_GROUPS.has(kind),
  },
};

/** The lists while the plugin catalogue has no key: without its Settings line (B754). */
const SEARCH_LISTS_WITHOUT_CATALOGUE: AppLists = {
  ...SEARCH_LISTS,
  settings: SEARCH_LISTS.settings.filter((line) => line.id !== 'plugins-get-more'),
};

/** The sorts of the vanilla layer, in the order a bare id is looked up (**Make something with it**). */
const VANILLA_SORTS: readonly VanillaSort[] = [
  'thing',
  'mob',
  'biome',
  'effect',
  'enchantment',
  'potion',
  'particle',
  'sound',
];

/** The search's engine side once loaded: the client and the feed that keeps its layers. */
interface SearchRuntime {
  readonly client: SearchClient;
  readonly feed: SearchFeed;
}

/** The command ids of an engine answer, best first (the palette door, ADR 0124 D10). */
function commandIdsOf(answer: {
  readonly best: readonly SearchHit[];
  readonly sections: readonly { readonly hits: readonly SearchHit[] }[];
}): string[] {
  const hits = [...answer.best, ...answer.sections.flatMap((section) => section.hits)];
  return hits.flatMap((hit) =>
    hit.entry.id.startsWith('command:') ? [hit.entry.id.slice('command:'.length)] : [],
  );
}

/** The menu command bound to the same accelerator as each keyboard shortcut. */
const menuEquivalent = {
  save: 'save',
  undo: 'undo',
  redo: 'redo',
  renameElement: 'renameElement',
  commandPalette: 'commandPalette',
  search: 'search',
  toggleAiHelper: 'toggleAiHelper',
  play: 'play',
  reloadGame: 'reloadGame',
  tryIt: 'tryIt',
} as const satisfies Record<string, MenuCommand>;

/**
 * The templates with the asked one (else those of the asked kind) first, so the New element
 * dialog opens on it (the search's **Make a new one**, ADR 0124 D9); unchanged without either.
 */
export function templatesFirst<T extends { readonly id: string; readonly kind: string }>(
  templates: readonly T[],
  kind?: string,
  template?: string,
): readonly T[] {
  if (kind === undefined && template === undefined) return templates;
  const wanted = (entry: T): boolean =>
    template !== undefined ? entry.id === template : entry.kind === kind;
  const first = templates.filter(wanted);
  if (first.length === 0) return templates;
  return [...first, ...templates.filter((entry) => !wanted(entry))];
}

/** Whether an export report was blocked because the GeckoLib jar could not be had. */
function hasGeckolibMissing(problems: readonly { code: string }[]): boolean {
  return problems.some((problem) => problem.code === GECKOLIB_MISSING_CODE);
}

/** Which importers the import dialog offers: structure files, or Blockbench models. */
type ImportMode = 'structure' | 'blockbench';

/**
 * Settings while open (ADR 0131 D5): its own state, apart from {@link DialogState}, so it opens
 * over whatever dialog is open and that dialog stays as it was underneath. `'ai'` lands on the AI
 * helper's section; `focusSetting` on one line of the settings catalogue.
 */
interface SettingsState {
  focus?: 'ai';
  focusSetting?: string;
}

/** The dialog currently open, if any (Settings opens over it: {@link SettingsState}). */
type DialogState =
  | { type: 'namespace' }
  | {
      type: 'element';
      /** The kind or template to offer first (the search's **Make a new one**). */
      kind?: string;
      template?: string;
    }
  | {
      type: 'new-project';
      /** Flow starters to choose at once (a showcase card's **Make this**, ADR 0118 D10). */
      startWith?: readonly string[];
      /** The edition chosen at first (**New project for Bedrock…**, ADR 0160 D2). */
      edition?: ProjectEdition;
    }
  | { type: 'examples' }
  | {
      type: 'creator';
      edit?: CreatorEditRequest;
      flowIds?: readonly string[];
      picks?: readonly VeryEasyPick[];
      /** A new set of a flow with answers (the search's **Make this**, ADR 0124 D9). */
      start?: CreatorStart;
    }
  | {
      type: 'new-mod';
      parent: string;
      /** The name to start with (a showcase card's, "Elm Mod"). */
      name?: string;
      /** What to open once the mod is made (a showcase card's **Make this**, ADR 0118 D10). */
      afterwards?: ShownTile;
      /** The idea card to make in the new mod (its **Make this**, ADR 0128 D1, ADR 0129 D3). */
      surpriseIdea?: IdeaSpec;
      /** The search's new mod (ADR 0124 D9): what it is made from, and the answer. */
      search?: {
        options(folder: string): NewProjectOptions;
        resolve(made: boolean): void;
      };
    }
  | { type: 'surprise' }
  | { type: 'make-choice'; title: string; choices: readonly MakeChoice[] }
  | { type: 'rename-thing'; id: ResourceLocation; name: string; kind?: string }
  | { type: 'import'; namespace?: string }
  | { type: 'copy-building'; start?: import('./copybuilding/CopyBuildingDialog').CopyBuildingStart }
  | { type: 'convert-world' }
  | { type: 'bring-in'; start?: BringInStart | undefined }
  | {
      type: 'import-files';
      mode: ImportMode;
      /** Opens on "From my test worlds" (the Game and map Studio's Bring builds, B735). */
      testWorlds?: boolean;
    }
  | { type: 'remove-asset'; namespace: string; path: string }
  | {
      /** A delete that removes exported ids (ADR 0102 D5): confirm first. */
      type: 'delete-exported';
      title: string;
      message: string;
      confirmLabel: string;
      onConfirm(): void;
    }
  | {
      type: 'rename';
      id: ResourceLocation;
      references: number;
      /** The element's kind, when another thing shares its id (ADR 0156 D5). */
      kind?: string;
      /** The function lines of a shared name, listed unticked (ADR 0156 D5). */
      apart?: SharedNameLines;
    }
  | { type: 'usages'; id: ResourceLocation; usages: readonly Reference[] }
  | { type: 'worlds'; worlds: readonly WorldInfo[] }
  | { type: 'fabric-jar' }
  | { type: 'export-map' }
  | { type: 'paper-plugin' }
  // Export for Bedrock (ADR 0155 D1; B1312).
  | { type: 'bedrock-export' }
  // Publish to Modrinth (ADR 0152 D1; B1265), from the Fabric jar dialog with its options.
  | { type: 'publish-modrinth'; jarOptions?: Record<string, Json> }
  | { type: 'plugin-export'; exporterId: string }
  | { type: 'java-project' }
  | { type: 'test-in-minecraft' }
  | { type: 'upgrade-target'; targetId?: string; savedFolder?: string }
  | { type: 'whats-new'; version: string; notes?: string }
  | { type: 'welcome' }
  | { type: 'ai-start'; parent?: string; draft?: AskAiDraft }
  | {
      type: 'paint';
      namespace: string;
      path: string;
      bytes: Uint8Array | null;
      size?: { width: number; height: number };
      /** The texture does not exist yet: Save adds it as a project asset. */
      isNew?: boolean;
      /** MSM's animation sidecar of a picture started from an animated Minecraft texture. */
      mcmeta?: Uint8Array | null;
      /** The painter's title in place of "Paint <namespace>:<path>". */
      title?: string;
    }
  /** Change something in Minecraft (ADR 0150 D1): the picker of Minecraft's files. */
  | { type: 'minecraft-files'; request: MinecraftFilesRequest }
  | { type: 'new-texture'; namespace: string }
  | {
      type: 'picture';
      namespace: string;
      /** Pictures dropped on the window, put in the tray (ADR 0054). */
      pictures?: { name: string; data: Uint8Array }[];
    }
  | { type: 'wishlist' }
  | { type: 'no-minecraft'; message: string }
  | {
      /** A question of the search's actions (ADR 0124 D9): one of a few named choices. */
      type: 'choice';
      title: string;
      lead?: string;
      choices: readonly Choice[];
      resolve(id: string | null): void;
    }
  | { type: 'guide'; page: string; anchor?: string }
  /** A game type's name, for the open mod with no game yet (ADR 0132 D7; B735). */
  | { type: 'game-name'; starterId: string };

/**
 * Where the caret is: the `data-pointer` of the focused form field, or `/lines/<n>` and the
 * column in the function editor (its text area, or Monaco's caret read through the editor
 * instance). `null` elsewhere.
 */
export function focusedLocation(active: Element | null): FocusedLocation | null {
  const caret = monacoCaret(active);
  if (caret !== null) return { pointer: `/lines/${caret.line}`, column: caret.column };
  if (
    active instanceof HTMLTextAreaElement &&
    active.dataset.testid === 'function-editor-fallback'
  ) {
    const before = active.value.slice(0, active.selectionStart);
    const line = before.split('\n').length - 1;
    const column = active.selectionStart - lineOffset(active.value, line);
    return { pointer: `/lines/${line}`, column };
  }
  const holder = active?.closest('[data-pointer]');
  const pointer = holder?.getAttribute('data-pointer');
  return pointer === null || pointer === undefined ? null : { pointer };
}

/**
 * Where **Show me** after adding goes (ADR 0125 D4): one thing opens it (its Studio, or in Very
 * easy the Creator set it belongs to); several open Home's My things in Very easy and select the
 * first in the sidebar otherwise. Things taken out or no longer in the project are left out;
 * `null` when none is left.
 */
export type ShowMeTarget =
  | { type: 'creator'; element: ProjectElement }
  | { type: 'open'; id: ResourceLocation }
  | { type: 'my-things' }
  | { type: 'select'; id: ResourceLocation };

/** Where Show me goes for `step`, by the project as it is now. */
export function showMeTarget(step: AiAppliedStep, project: Project | null): ShowMeTarget | null {
  const present = step.things.flatMap((thing) => {
    if (thing.op === 'removed') return [];
    const element = findProjectElement(project, thing.id);
    return element === undefined ? [] : [element];
  });
  const first = present[0];
  if (first === undefined) return null;
  if (present.length > 1) return { type: 'my-things' };
  if (first.meta.creator !== undefined) {
    return { type: 'creator', element: first };
  }
  return { type: 'open', id: first.id };
}

/** What the helpers below need of the AI controller. */
type AiAttach = Pick<AiController, 'askAboutElement' | 'draft' | 'setDraft'>;

/** Gives the waiting context chip its plain label (ADR 0125 D11). */
function relabelAiContext(controller: AiAttach, label: string): void {
  const draft = controller.draft();
  if (draft.context === null) return;
  controller.setDraft({ ...draft, context: { ...draft.context, label } });
}

/** Ask AI on an element: opens the helper with the element attached, and sends nothing. */
export function attachElementToAi(
  controller: AiAttach,
  id: ResourceLocation,
  project: Project | null,
): void {
  const element = findProjectElement(project, id);
  controller.askAboutElement(id);
  if (element !== undefined) relabelAiContext(controller, elementChipLabel(element));
}

/** What Undo and Put back of the helper's step need of the session. */
type AiStack = Pick<ProjectSession, 'undo' | 'redo'> & {
  readonly snapshot: {
    readonly undoLabel: string | undefined;
    readonly redoLabel: string | undefined;
  };
};

/** The helper's Undo: only while its Apply is the top of the stack (ADR 0125 D4). */
export function undoAiStep(session: AiStack): boolean {
  if (session.snapshot.undoLabel !== APPLY_CHANGESET_LABEL) return false;
  session.undo();
  return true;
}

/** The helper's Put back: only while its Apply is the top of the redo stack. */
export function redoAiStep(session: AiStack): boolean {
  if (session.snapshot.redoLabel !== APPLY_CHANGESET_LABEL) return false;
  session.redo();
  return true;
}

const NO_WORLDS: readonly WorldInfo[] = [];
const NO_PLUGIN_STATES: readonly ExternalPluginState[] = Object.freeze([]);
const NO_PLUGIN_COMMANDS: PluginCommandList = Object.freeze({ commands: [], notes: [] });
/** No plugin explains a problem code. */
const NO_PLUGIN_FIXES: ReadonlyMap<string, PluginFixWords> = new Map();

/**
 * Whether the user let the plugin change a mod when it was added (`project:write`, from main's
 * record; B843). No record, no change.
 */
async function pluginMayWrite(bridge: MsmBridge, pluginId: string): Promise<boolean> {
  try {
    const overview = await bridge.plugins?.state?.();
    const installed = overview?.plugins.find((plugin) => plugin.id === pluginId);
    if (installed?.manifest == null) return false;
    const { grantedPermissions } = await import('./plugins/host-services/permissions');
    return grantedPermissions(installed.manifest, installed.granted).codes.has('project:write');
  } catch {
    return false;
  }
}

const NO_LAUNCHERS: LauncherSettings = { prismDataDirs: [], multimcRoots: [], curseForgeRoots: [] };

/** The settings list holding the manually added folders of each launcher. */
const LAUNCHER_LISTS = {
  prism: 'prismDataDirs',
  multimc: 'multimcRoots',
  curseforge: 'curseForgeRoots',
} as const satisfies Record<ManualLauncher, keyof LauncherSettings>;

const FOLDER_PICKER_TITLES: Record<ManualLauncher, string> = {
  prism: 'Choose your Prism Launcher folder',
  multimc: 'Choose your MultiMC or PolyMC folder',
  curseforge: 'Choose your CurseForge Minecraft folder',
};

/**
 * A path as a comparison key: forward slashes, no trailing separator, and case-folded for
 * Windows drive paths (which are case-insensitive).
 */
export function launcherPathKey(path: string): string {
  let key = path.replaceAll('\\', '/');
  while (key.length > 1 && key.endsWith('/') && !/^[A-Za-z]:\/$/.test(key)) {
    key = key.slice(0, -1);
  }
  return /^[A-Za-z]:/.test(key) ? key.toLowerCase() : key;
}

/** The launcher folders the user added, with how many locations were found under each. */
export function manualLauncherRoots(
  launchers: LauncherSettings | null,
  locations: readonly { ref: { launcher: string; root: string } }[] | null,
): ManualLauncherRoot[] {
  if (launchers === null) return [];
  const roots: ManualLauncherRoot[] = [];
  for (const kind of Object.keys(LAUNCHER_LISTS) as ManualLauncher[]) {
    for (const path of launchers[LAUNCHER_LISTS[kind]]) {
      const root: ManualLauncherRoot = { kind, path };
      if (locations !== null) {
        const key = launcherPathKey(path);
        root.found = locations.filter(
          (location) =>
            location.ref.launcher === kind && launcherPathKey(location.ref.root) === key,
        ).length;
      }
      roots.push(root);
    }
  }
  return roots;
}

/** The selected target's warnings (such as a version mismatch), repeated after an install. */
function targetWarnings(status: MinecraftStatus | null): string[] {
  if (status === null) return [];
  const warnings = status.warnings ?? status.target?.warnings ?? [];
  return warnings.map((warning) => warning.message);
}

/** The structure exporters, which the Export menu lists under their own labels. */
const STRUCTURE_EXPORTER_IDS: ReadonlySet<string> = new Set(['structure-nbt', 'sponge-schematic']);

/** A zero-argument action that also reports its own errors. */
type Action = () => void;

/** The application shell: toolbar, sidebar, editor (Form and Raw JSON), Preview and Problems. */
/** The contexts around the shell: texture drops and the plain-language problem words. */
function ShellProviders(props: {
  textureDrop: TextureDropHandler | null;
  plainWords: PlainProblemWords;
  sounds: SoundSources;
  children: ReactNode;
}) {
  return (
    <TextureDropContext.Provider value={props.textureDrop}>
      <PlainProblemWordsContext.Provider value={props.plainWords}>
        {/* The one sound player and what every Play button reads (ADR 0121 D2, B622). */}
        <SoundPlayerProvider>
          <SoundSourcesProvider value={props.sounds}>{props.children}</SoundSourcesProvider>
        </SoundPlayerProvider>
      </PlainProblemWordsContext.Provider>
    </TextureDropContext.Provider>
  );
}

export function App({
  session,
  bridge,
  externalPlugins,
  pluginRegistry,
  pluginSuggestions: givenSuggestions,
}: {
  session: ProjectSession;
  bridge: MsmBridge;
  /**
   * The third-party plugins' facades (registered after the built-ins), for the search's data.
   * Held as state (B842): plugins start after the first paint and can start and stop while the
   * app runs, so a new list renders again whatever reads the session's library or kinds.
   */
  externalPlugins?: readonly Plugin[];
  /**
   * The running third-party plugins (B842), once they have started: Settings > Plugins and
   * the drop target start and stop them through it (B845).
   */
  pluginRegistry?: PluginRegistry | undefined;
  /** What plugins' hooks suggest (B855: `main.tsx` shares it with `plugins/hooks.ts`). */
  pluginSuggestions?: PluginSuggestions;
}) {
  const snapshot = useUiStore((state) => state.snapshot) ?? session.snapshot;
  const selectedId = useUiStore((state) => state.selectedId);
  // The selected element's kind: two things may share an id (ADR 0156 D7).
  const selectedKindId = useUiStore((state) => state.selectedKind);
  const selectedPointer = useUiStore((state) => state.selectedPointer);
  const selectedRange = useUiStore((state) => state.selectedRange);
  const activeTab = useUiStore((state) => state.activeTab);
  const rightDock = useUiStore((state) => state.rightDock);
  const homeDockOpen = useUiStore((state) => state.homeDockOpen);
  const minecraft = useUiStore((state) => state.minecraft);
  const exportProblems = useUiStore((state) => state.exportProblems);
  const {
    select,
    setMessage,
    setActiveTab,
    setRightDock,
    closeHomeDock,
    navigateTo,
    setExportProblems,
  } = useUiStore.getState();
  const clearPointer = useCallback(() => useUiStore.getState().selectPointer(null), []);
  const [dialog, setDialog] = useState<DialogState | null>(null);
  // The things Save as a template… was opened on (B1459); the palette's command opens it too.
  const [templateOf, setTemplateOf] = useState<readonly ElementRef[] | null>(null);
  /** Settings, over the dialog (ADR 0131 D5); `null` while closed. */
  const [settings, setSettings] = useState<SettingsState | null>(null);
  const [templateStart, setTemplateStart] = useState<OpenTemplateStart | null>(null);
  /** Safe mode (ADR 0137 D8): the bar shows while plugins are off for this start. */
  const [safeMode, setSafeMode] = useState<SafeModeInfo | null>(null);
  /** A plugin file dropped on the window, checked by main and not added yet (B845). */
  const [pluginQuestion, setPluginQuestion] = useState<StagedPluginPackage | null>(null);
  /** The control that opened Settings: the focus goes back there when Settings closes. */
  const settingsReturn = useRef<HTMLElement | null>(null);
  const [exporting, setExporting] = useState(false);
  /** Where "Share my mod" last saved the jar, for "Where is it?" (ADR 0083 D4). */
  const [sharedJar, setSharedJar] = useState<SharedBar | null>(null);
  const [assetRevision, setAssetRevision] = useState(0);
  const [recentProjects, setRecentProjects] = useState<readonly RecentProjectView[]>([]);
  // Home's Your modpacks (B750): the remembered list, read again when the Studio changed it.
  const [homeModpacks, setHomeModpacks] = useState<readonly ModpackListEntry[]>([]);
  const [recentPickerOpen, setRecentPickerOpen] = useState(false);
  const [together, setTogether] = useState<{ open: boolean; start: 'share' | 'join' } | null>(null);
  const [togetherLine, setTogetherLine] = useState<string | null>(null);
  const togetherControl = useRef<TogetherController>(undefined);
  const deduper = useRef(createCommandDeduper()).current;

  useEffect(() => {
    const { setSnapshot } = useUiStore.getState();
    setSnapshot(session.snapshot);
    return session.subscribe(setSnapshot);
  }, [session]);
  // Will it slow the game?'s reading after each check pass (B1291's lane, a lazy chunk).
  useEffect(() => {
    void loadPerf().then((module) => module.registerPerfReading());
  }, []);

  useEffect(() => {
    bridge.setDirty(snapshot.dirty);
    const name = snapshot.project?.name;
    document.title = name === undefined ? 'MSM' : `MSM — ${name}${snapshot.dirty ? '*' : ''}`;
  }, [bridge, snapshot]);

  // Report readiness after the first frame has been painted.
  useEffect(() => {
    const frame = requestAnimationFrame(() => bridge.smokeReady());
    return () => cancelAnimationFrame(frame);
  }, [bridge]);

  // Asset extraction progress from main (plan D3); the settings dialog reads it.
  useEffect(
    () =>
      bridge.onMinecraftProgress((progress) => {
        useUiStore.getState().setMinecraftProgress(progress.phase === 'done' ? null : progress);
      }),
    [bridge],
  );

  /**
   * Reads the Minecraft status and the game locations (ADR 0019) for the open project's
   * target into the store. Resolves once both have been read, successfully or not.
   */
  const refreshMinecraftStatus = useCallback(async (): Promise<void> => {
    const store = useUiStore.getState();
    await Promise.all([
      session.minecraftStatus().then(
        (status) => store.setMinecraftStatus(status),
        () => store.setMinecraftStatus(null),
      ),
      session.listLocations().then(
        (locations) => store.setMinecraftLocations(locations),
        () => store.setMinecraftLocations(null),
      ),
    ]);
  }, [session]);

  /** Reads the manually added launcher folders into the store. */
  const refreshLaunchers = useCallback(async (): Promise<LauncherSettings> => {
    const settings = await session.getSettings();
    const launchers = settings.launchers ?? NO_LAUNCHERS;
    useUiStore.getState().setLauncherSettings(launchers);
    return launchers;
  }, [session]);

  useEffect(() => {
    void refreshMinecraftStatus();
    refreshLaunchers().catch(() => useUiStore.getState().setLauncherSettings(null));
  }, [refreshMinecraftStatus, refreshLaunchers]);

  /** Reads the recent projects (with their `exists` flags) into state. */
  const refreshRecent = useCallback(async (): Promise<void> => {
    try {
      setRecentProjects(await session.recentProjects());
    } catch {
      setRecentProjects([]);
    }
  }, [session]);

  useEffect(() => {
    void refreshRecent();
  }, [refreshRecent]);

  const run = useCallback(
    (label: string, action: () => void) => {
      try {
        action();
        setMessage(null);
      } catch (error) {
        setMessage({ kind: 'error', text: `${label}: ${messageOf(error)}` });
      }
    },
    [setMessage],
  );

  const openWith = useCallback(
    async (label: string, action: () => Promise<OpenOutcome>) => {
      try {
        const outcome = await action();
        if (outcome.ok) {
          select(null);
          setExportProblems([]);
          const skipped = session.skippedFileCount;
          setMessage(
            skipped > 0
              ? {
                  kind: 'error',
                  text: `${skipped} file(s) could not be loaded and were left untouched (see Problems).`,
                }
              : { kind: 'info', text: `${label}: ${session.snapshot.root ?? ''}` },
          );
          void refreshMinecraftStatus();
        } else if ('reason' in outcome) {
          setMessage({ kind: 'error', text: `${label} failed: ${outcome.reason}` });
        }
      } catch (error) {
        setMessage({ kind: 'error', text: `${label} failed: ${messageOf(error)}` });
      }
      // Main records every successful open or create in the recent list.
      void refreshRecent();
    },
    [select, session, setMessage, setExportProblems, refreshMinecraftStatus, refreshRecent],
  );

  // The upgrade report (ADR 0136 D4, B818): the dry run the dialog shows, and the saved moves.
  const upgradeReportOf = useCallback(
    (targetId: string, signal: AbortSignal) => session.upgradeReport(targetId, { signal }),
    [session],
  );
  const loadSavedMoves = useCallback(() => session.savedUpgradeReports(), [session]);
  // The modpacks' moves the report's Mods in this pack part chose (B821), per target, and the
  // module that turns them into part 3 items and the move's effects (loaded with the part).
  const [packMoves, setPackMoves] = useState<{
    targetId: string;
    moves: readonly PackMove[];
    module: typeof import('./modpacks/upgrade');
  } | null>(null);
  const onPackMoves = useCallback((targetId: string, moves: readonly PackMove[]) => {
    void import('./modpacks/upgrade').then((module) =>
      setPackMoves(moves.length === 0 ? null : { targetId, moves, module }),
    );
  }, []);
  const packMovesFor = (targetId: string) =>
    packMoves !== null && packMoves.targetId === targetId ? packMoves : null;

  const openRecent = useCallback(
    (root: string) => void openWith('Open project', () => session.openRecent(root)),
    [openWith, session],
  );

  const removeRecent = useCallback(
    (root: string) => {
      session
        .removeRecentProject(root)
        .catch((error: unknown) =>
          setMessage({ kind: 'error', text: `Remove recent project: ${messageOf(error)}` }),
        )
        .finally(() => void refreshRecent());
    },
    [session, setMessage, refreshRecent],
  );

  const clearRecent = useCallback(() => {
    session
      .clearRecentProjects()
      .then(
        () => setMessage({ kind: 'info', text: 'Cleared the recent projects list.' }),
        (error: unknown) =>
          setMessage({ kind: 'error', text: `Clear recent projects: ${messageOf(error)}` }),
      )
      .finally(() => void refreshRecent());
  }, [session, setMessage, refreshRecent]);

  const save = useCallback(async () => {
    try {
      await session.save();
      setMessage({ kind: 'info', text: 'Saved.' });
    } catch (error) {
      setMessage({ kind: 'error', text: messageOf(error) });
    }
  }, [session, setMessage]);

  const project = snapshot.project;
  /** Home takes the whole window with no mod open (B970). */
  const layout = mainLayout(project !== null, homeDockOpen);
  const namespaces = useMemo(
    () => project?.namespaces.map((namespace) => namespace.name) ?? [],
    [project],
  );
  const canAddElement = namespaces.length > 0;
  // Saving is never blocked by problems (ADR 0012); errors block export only.
  const saveDisabledReason = project === null ? 'No mod is open.' : null;

  let target: Target | null = null;
  try {
    target = session.target;
  } catch {
    target = null;
  }
  const schema = useSchemaContext(session, project === null || target === null ? null : target.id);
  // The project's Bedrock plan (ADR 0160 D3, D7; B1437): its store started when a Bedrock or Both
  // project opens, which loads the ground in main; nothing in a Java project.
  // Filled by Test in Bedrock's door while shown: where Play goes in a mod for Bedrock (D7).
  const bedrockRuns = useRef<BedrockRuns>({});
  const bedrock = useProjectBedrockPlan(
    bridge.bedrockExport?.projectPlan === undefined ? null : session,
    project,
    loadBedrockSurfaces,
  );
  // The field notes and Things to fix lines (B1436) read the same plan; each gates on the edition.
  const bedrockNotes = bridge.bedrockExport?.projectPlan === undefined ? undefined : session;
  const javaOnly = useMemo(
    () => bedrock.surfaces?.javaOnlyBadges(bedrock.state),
    [bedrock.surfaces, bedrock.state],
  );

  // Selection ---------------------------------------------------------------------------

  const selected =
    project?.namespaces
      .flatMap((namespace) => namespace.elements)
      .find((e) => e.id === selectedId && (selectedKindId === null || e.kind === selectedKindId)) ??
    null;
  const selectedKind = selected === null ? undefined : session.registry.get(selected.kind);
  const selectedProblems = useMemo(
    () =>
      selected === null
        ? []
        : snapshot.problems.filter(
            (problem) =>
              problem.elementId === selected.id &&
              (problem.elementKind === undefined || problem.elementKind === selected.kind),
          ),
    [snapshot.problems, selected],
  );

  // AI helper (ADR 0041) ------------------------------------------------------------------

  const aiController = useMemo(
    () =>
      bridge.ai === undefined
        ? null
        : new AiController({ session, ai: bridge.ai, loadSettings: () => session.getSettings() }),
    [session, bridge],
  );
  useEffect(() => {
    if (aiController === null) return undefined;
    const detach = aiController.attach();
    void aiController.refresh();
    // Copy a building's Read my photos (B1127) starts its run through this controller.
    const link = import('./copybuilding/photos/helper-link');
    void link.then((l) => l.linkPhotoHelper(aiController));
    return () => {
      detach();
      void link.then((l) => l.linkPhotoHelper(null));
    };
  }, [aiController]);
  const aiKeySet = useAiPanelStore((state) => state.keyStatus?.set === true);
  const aiModel = useAiPanelStore((state) => state.settings?.model);
  // AI pictures (ADR 0093): the status of main's image services, for "Make with AI".
  // Its Set up opens Settings over the painter, New texture or the Creator (ADR 0131 D5).
  const aiPicturesHost = useAiPicturesHost(bridge.aiPictures, () => openSettings());
  // View preferences (ADR 0047): the collapsed sidebar groups.
  const collapsedGroups = usePreferences((state) => state.collapsed);
  const flowTitles = useMemo(
    () =>
      Object.fromEntries(
        session.library.starters
          .filter((starter) => starter.creator !== undefined)
          .map((starter) => [starter.id, starter.title]),
      ),
    [session, externalPlugins],
  );
  // Play (ADR 0084): the controls read the store; blocking problems show in "Things to fix"
  // (ADR 0083 D5, ADR 0130 D5).
  useEffect(
    () =>
      connectPlay(session, bridge, {
        notify(message) {
          useUiStore.getState().setMessage({
            ...message,
            text: message.text.replace('See Problems.', 'See Things to fix.'),
          });
        },
        showProblems(problems) {
          useUiStore.getState().setExportProblems(problems);
        },
      }),
    [session, bridge],
  );
  const playConnected = usePlayStore((state) => state.host !== null);
  const tryItOpen = useTryItStore((state) => state.open);
  const hubOpen = useHubStore((state) => state.open);
  const modpackStudioOpen = useModpackStudioStore((state) => state.open);
  const modpackListRevision = useModpackStudioStore((state) => state.listRevision);
  // Try it and the Game and map Studio take the editor area from the Modpack Studio (B750).
  useEffect(() => {
    if (tryItOpen || hubOpen) useModpackStudioStore.getState().hide();
  }, [tryItOpen, hubOpen]);
  // The Redstone showroom (B911): the Game and map Studio and the Modpack Studio take its place;
  // Try it only covers it, so closing Try it shows the showroom again.
  const showroomOpen = useShowroomStore((state) => state.open);
  useEffect(() => {
    if (hubOpen || modpackStudioOpen) useShowroomStore.getState().hide();
  }, [hubOpen, modpackStudioOpen]);
  // Home's Your modpacks, read while Home shows no mod and again after the Studio changed the list.
  const homeWithoutMod = project === null && !modpackStudioOpen;
  useEffect(() => {
    void modpackListRevision;
    if (!homeWithoutMod || bridge.modpacks === undefined) return;
    let live = true;
    bridge.modpacks.list().then(
      (entries) => {
        if (live) setHomeModpacks(entries);
      },
      () => {
        // Unreadable settings: the row offers a new modpack only.
      },
    );
    return () => {
      live = false;
    };
  }, [bridge, homeWithoutMod, modpackListRevision]);
  // Whether the whole mod plays without mods (B735: the Game and map Studio's Export as a data
  // pack shows only then), worked out while the Studio is open and again after an edit, as the
  // Game Studio's "What it is made of" does for the game: every file in the two packs.
  const [hubWithoutMods, setHubWithoutMods] = useState(false);
  useEffect(() => {
    if (!hubOpen || project === null) {
      setHubWithoutMods(false);
      return;
    }
    let live = true;
    const timer = setTimeout(() => {
      session.lowerExpandedProject().then(
        (lowered) => {
          if (!live) return;
          setHubWithoutMods(
            lowered.files.every(
              (file) => file.layer === 'datapack' || file.layer === 'resourcepack',
            ),
          );
        },
        () => {
          if (live) setHubWithoutMods(false);
        },
      );
    }, HUB_PACKS_DELAY_MS);
    return () => {
      live = false;
      clearTimeout(timer);
    };
  }, [hubOpen, project, session]);
  // Try it's area belongs to one project (ADR 0085 D13): a new root, or none, resets it.
  const projectRoot = snapshot.root;
  useEffect(() => {
    const store = useTryItStore.getState();
    if (store.areaRoot !== null && store.areaRoot !== projectRoot) store.reset();
    if (projectRoot === null) store.reset();
  }, [projectRoot]);
  // The newer-Minecraft notice (ADR 0136 D5, B817): status bar, Things to fix and Home.
  const testVersions = usePreferences((state) => state.testVersions);
  const upgradeNotice = useUpgradeNotice({
    session,
    fs: bridge.fs ?? null,
    root: projectRoot,
    project,
    target,
    targets: session.availableTargets,
    testVersions,
  });
  const readyNewer = upgradeNotice.notice.status === 'ready' ? upgradeNotice.notice.newer : null;
  // The After moving list (ADR 0136 D6, B818) needs the saved moves read once per project.
  const [, setSavedMovesRead] = useState(0);
  useEffect(() => {
    if (projectRoot === null) return;
    let live = true;
    session.savedUpgradeReports().then(
      () => {
        if (live) setSavedMovesRead((count) => count + 1);
      },
      () => undefined,
    );
    return () => {
      live = false;
    };
  }, [session, projectRoot]);
  // Choosing an element leaves Try it (it keeps its area for the way back).
  useEffect(() => {
    if (selectedId !== null) {
      useTryItStore.getState().close();
      useModpackStudioStore.getState().hide();
      useShowroomStore.getState().hide();
    }
  }, [selectedId, selectedKindId]);
  const canReloadGame = usePlayStore((state) => state.status?.canReload === true);
  // The plain-language words for Rule cards and "Things to fix" (ADR 0083 D5).
  const plainWords = useMemo(() => plainProblemWords(project), [project]);
  // The World designer (ADR 0139 D10, D11): the kind is registered and the target has its facts.
  // Its entry module is loaded on use (`startDesign`), so the first paint does not grow.
  const designerAvailable =
    target !== null &&
    target.worldgen.designer !== undefined &&
    session.registry.get('msm:world_design') !== undefined;
  const tileAvailability = useMemo(() => {
    if (target === null) return null;
    const available = new Set(
      creatorFlows(session.library.starters, target)
        .filter((flow) => flow.unavailable === null)
        .map((flow) => flow.starter.id),
    );
    const starters = new Set(
      session.library.starters
        .filter(
          (starter) =>
            starter.creator === undefined &&
            (starter.supports === undefined || starter.supports(target)),
        )
        .map((starter) => starter.id),
    );
    return {
      flowAvailable: (id: string) => available.has(id),
      starterAvailable: (id: string) => starters.has(id),
      rules: session.registry.get(RULES_KIND) !== undefined,
      ai: aiController !== null,
      designer: designerAvailable,
    };
  }, [session, target, aiController, externalPlugins, designerAvailable]);
  const homeTiles = useMemo(
    () => (tileAvailability === null ? [] : shownTiles(tileAvailability)),
    [tileAvailability],
  );
  const homeCards = useMemo(() => thingCards(project, flowTitles), [project, flowTitles]);
  const aiConversationModel = useAiPanelStore((state) =>
    snapshot.root === null ? null : (state.models[snapshot.root] ?? null),
  );
  // The problem the user last went to from Problems; "Explain this problem" uses it while it
  // belongs to the selected element, else the selected element's first problem.
  const [lastProblem, setLastProblem] = useState<Problem | null>(null);
  const selectedProblem =
    (lastProblem !== null &&
    lastProblem.elementId === selected?.id &&
    selectedProblems.some(
      (problem) =>
        problem.code === lastProblem.code &&
        problem.path === lastProblem.path &&
        problem.message === lastProblem.message,
    )
      ? lastProblem
      : selectedProblems[0]) ?? null;

  // Export and install --------------------------------------------------------------------

  // A kind that lowers asynchronously (a sandboxed plugin, ADR 0035) is lowered once per
  // element version; the checks below run again when it settles. Export lowers everything
  // with the asynchronous driver.
  const [renderLoweringRound, setRenderLoweringRound] = useState(0);
  const renderLowering = useMemo(
    // A new session (registry) or target starts a fresh cache.
    () =>
      session !== null && target !== null
        ? createRenderLowering(() => setRenderLoweringRound((n) => n + 1))
        : null,
    [session, target],
  );
  // renderLoweringRound: a settled asynchronous lowering re-runs the checks that use this.
  const lowerForTarget = useCallback(
    (element: ProjectElement) => {
      const kind = session.registry.get(element.kind);
      if (kind === undefined || target === null || renderLowering === null) return [];
      return renderLowering(element, () => kind.lower(element, target));
    },
    [session, target, renderLowering, renderLoweringRound],
  );
  const layers = useMemo(
    () => (project === null ? null : elementLayers(project, lowerForTarget)),
    [project, lowerForTarget],
  );
  const hasDataPack = useMemo(
    () => project !== null && hasLayerOutput(project, 'datapack', lowerForTarget),
    [project, lowerForTarget],
  );
  const hasResourcePack = useMemo(
    () =>
      project !== null &&
      (project.namespaces.some((namespace) => namespace.assets.length > 0) ||
        hasLayerOutput(project, 'resourcepack', lowerForTarget)),
    [project, lowerForTarget],
  );
  // Blocks, items and the mod element lower to the `msm` layer, which only the jar carries.
  const hasMsmContent = useMemo(
    () => project !== null && hasMsmOutput(project, lowerForTarget),
    [project, lowerForTarget],
  );
  // Errors block per pack: an error in an element that lowers only to the data pack leaves
  // the resource pack exportable, and the other way round.
  const resourceProblems = useMemo(
    () =>
      layers === null
        ? snapshot.problems
        : layerProblems(snapshot.problems, layers, 'resourcepack'),
    [snapshot.problems, layers],
  );
  const dataProblems = useMemo(
    () =>
      layers === null ? snapshot.problems : layerProblems(snapshot.problems, layers, 'datapack'),
    [snapshot.problems, layers],
  );
  const combinedProblems = useMemo(
    () => [...new Set([...resourceProblems, ...dataProblems])],
    [resourceProblems, dataProblems],
  );

  const exportReason = exportDisabledReason(project !== null, resourceProblems);
  const installReason = installDisabledReason(project !== null, resourceProblems, minecraft.status);
  const dataExportReason = dataExportDisabledReason(project !== null, dataProblems, hasDataPack);
  const combinedReason = dataExportDisabledReason(project !== null, combinedProblems, hasDataPack);
  const dataInstallReason = dataInstallDisabledReason(
    project !== null,
    dataProblems,
    minecraft.status,
    hasDataPack,
  );
  // The jar packages every layer, so every error blocks it.
  // A version without Fabric mods (an older one, ADR 0158 D9) says so on every Fabric route.
  const fabricJarReason =
    noFabricReason(
      project === null ? null : target,
      session.availableTargets.find((one) => one.fabric !== undefined && one.support !== 'older')
        ?.mcVersion ?? null,
    ) ?? fabricJarExportDisabledReason(project !== null, snapshot.problems);
  // Structure files come from the data pack layer, so its errors block them.
  const structureExportReason = exportDisabledReason(project !== null, dataProblems);

  /**
   * A message's **Show in folder** for a written file or folder: the line says what was done in
   * words and the place is one press away, never a path in the line (B1203).
   */
  const showInFolder = (location: string | undefined): StatusMessage['action'] =>
    location === undefined
      ? undefined
      : {
          label: SHOW_IN_FOLDER,
          run: () => {
            bridge.shell.showItemInFolder(location).catch((error: unknown) => {
              setMessage({ kind: 'error', text: `Show in folder: ${messageOf(error)}` });
            });
          },
        };

  /** Runs one export or install and reports the outcome. */
  const runPackExport = async (
    pack: PackKind,
    mode: PackDelivery,
    action: () => Promise<ExportResult>,
  ): Promise<void> => {
    setExporting(true);
    const verb = mode === 'install' ? 'Install' : 'Export';
    try {
      const result = await action();
      setExportProblems(userFacingExportProblems(result.problems));
      if (!result.ok) {
        setRightDock('problems');
        const errors = errorCount(result.problems);
        setMessage({
          kind: 'error',
          text: `${verb} blocked by ${errors} error(s); nothing was written. See Problems.`,
        });
        return;
      }
      if (result.cancelled === true) return;
      const warnings = result.problems.filter((problem) => problem.severity === 'warning').length;
      const suffix = warnings > 0 ? ` ${warnings} warning(s), see Problems.` : '';
      let text: string;
      if (mode === 'combined') {
        text = 'Exported the resource pack and the data pack.';
      } else if (mode === 'install' && pack === 'data') {
        text = `Installed the data pack in your world.${backupNote(takeInstallBackup())} In Minecraft, open the world (or run /reload in it), then check /datapack list.`;
      } else if (mode === 'install') {
        text =
          'Installed the resource pack in Minecraft’s resource packs folder. In Minecraft, open Options, then Resource Packs, and move the pack to the selected side.';
      } else {
        text = `Exported the ${pack === 'data' ? 'data' : 'resource'} pack.`;
      }
      if (hasMsmContent) text = `${text} ${MSM_CONTENT_NOTE}`;
      // Version mismatches never block an install (ADR 0019), so say it again afterwards.
      const notes =
        mode === 'install'
          ? targetWarnings(useUiStore.getState().minecraft.status)
              .map((warning) => ` ${warning}`)
              .join('')
          : '';
      setMessage({
        kind: 'info',
        text: `${text}${notes}${suffix}`,
        action: showInFolder(result.location),
      });
    } catch (error) {
      setMessage({ kind: 'error', text: `${verb} failed: ${messageOf(error)}` });
    } finally {
      setExporting(false);
    }
  };

  /**
   * Runs the Fabric mod jar export with the dialog's option values and reports the outcome; with
   * `loaders`, Export as a mod… for them, one jar a loader (ADR 0159 D6; B1412).
   */
  const runFabricJarExport = async (
    values: Record<string, Json>,
    share?: ShareWords | false,
    loaders?: readonly ProjectLoader[],
  ): Promise<void> => {
    setExporting(true);
    try {
      const result =
        loaders === undefined
          ? await session.exportFabricJar(values)
          : await session.exportMod(values, loaders);
      setExportProblems(userFacingExportProblems(result.problems));
      if (!result.ok) {
        if (!share) setRightDock('problems');
        const errors = errorCount(result.problems);
        setMessage({
          kind: 'error',
          text: hasGeckolibMissing(result.problems)
            ? GECKOLIB_DOWNLOAD_MESSAGE
            : share
              ? share.blocked(errors)
              : `Export blocked by ${errors} error(s); nothing was written. See Problems.`,
        });
        return;
      }
      if (result.cancelled === true) return;
      if (share && result.location !== undefined) {
        // "Share my mod" (ADR 0083 D4): say where the file is, with "Where is it?".
        setSharedJar(share.bar(result, bridge.shell));
        setMessage({ kind: 'info', text: share.saved(result) });
        return;
      }
      const warnings = result.problems.filter((problem) => problem.severity === 'warning').length;
      const suffix = warnings > 0 ? ` ${warnings} warning(s), see Problems.` : '';
      setMessage({
        kind: 'info',
        text: `${'said' in result ? result.said : 'Exported the Fabric mod jar to the place you chose. Put it in the mods folder with Fabric’s mod library.'}${suffix}`,
        action: showInFolder(result.location),
      });
    } catch (error) {
      setMessage({ kind: 'error', text: `Export failed: ${messageOf(error)}` });
    } finally {
      setExporting(false);
    }
  };

  /** Runs the Paper plugin export (B788, ADR 0134), which asks where to save the jar. */
  const runPaperExport = async (): Promise<void> => {
    setExporting(true);
    try {
      const result = await session.exportPaperPlugin();
      setExportProblems(userFacingExportProblems(result.problems));
      if (!result.ok) {
        setRightDock('problems');
        const missing = result.problems.find(
          (problem) => problem.code === 'export.paper.runtime-missing',
        );
        setMessage({
          kind: 'error',
          text:
            missing === undefined
              ? `Export blocked by ${errorCount(result.problems)} error(s); nothing was written. See Problems.`
              : plainProblem(missing, 'your mod').text,
        });
        return;
      }
      if (result.cancelled === true) return;
      const warnings = result.problems.filter((problem) => problem.severity === 'warning').length;
      const suffix = warnings > 0 ? ` ${warnings} warning(s), see Problems.` : '';
      setMessage({
        kind: 'info',
        text: `Exported the Paper plugin. Put it in your server's plugins folder.${suffix}`,
        action: showInFolder(result.location),
      });
    } catch (error) {
      setMessage({ kind: 'error', text: `Export failed: ${messageOf(error)}` });
    } finally {
      setExporting(false);
    }
  };

  /** Runs the Java project export (ADR 0033), which asks for the folder, and reports it. */
  const runJavaProjectExport = async (): Promise<void> => {
    setExporting(true);
    try {
      const result = await session.exportJavaProject();
      setExportProblems(userFacingExportProblems(result.problems));
      if (!result.ok) {
        setRightDock('problems');
        const errors = errorCount(result.problems);
        const notEmpty = result.problems.find((problem) => problem.code === FOLDER_NOT_EMPTY_CODE);
        setMessage({
          kind: 'error',
          text:
            notEmpty?.message ??
            `Export blocked by ${errors} error(s); nothing was written. See Problems.`,
        });
        return;
      }
      if (result.cancelled === true || result.location === undefined) return;
      const location = result.location;
      const warnings = result.problems.filter((problem) => problem.severity === 'warning').length;
      const suffix = warnings > 0 ? ` ${warnings} warning(s), see Problems.` : '';
      setMessage({
        kind: 'info',
        text: `${javaProjectWrittenMessage(location)}.${suffix}`,
        action: {
          label: JAVA_PROJECT_REVEAL_LABEL,
          run: () => {
            bridge.shell.showItemInFolder(location).catch((error: unknown) => {
              setMessage({ kind: 'error', text: `Reveal failed: ${messageOf(error)}` });
            });
          },
        },
      });
    } catch (error) {
      setMessage({ kind: 'error', text: `Export failed: ${messageOf(error)}` });
    } finally {
      setExporting(false);
    }
  };

  /** Runs Test in Minecraft (ADR 0026 D5) and reports the outcome. */
  const runTestInMinecraft = async (): Promise<void> => {
    setExporting(true);
    try {
      const result = await session.testInMinecraft();
      setExportProblems(userFacingExportProblems(result.problems));
      if (!result.ok || result.test === undefined) {
        setRightDock('problems');
        const errors = errorCount(result.problems);
        setMessage({
          kind: 'error',
          text: hasGeckolibMissing(result.problems)
            ? GECKOLIB_TEST_DOWNLOAD_MESSAGE
            : `Test in Minecraft blocked by ${errors} error(s); nothing was installed. See Problems.`,
        });
        return;
      }
      setMessage({
        kind: 'info',
        text: testInMinecraftMessage(result.test),
        action: showInFolder(result.test.jarPath),
      });
    } catch (error) {
      setMessage({ kind: 'error', text: `Test in Minecraft failed: ${messageOf(error)}` });
    } finally {
      setExporting(false);
    }
  };

  /** Runs a plugin exporter (structure files) into a folder and reports the outcome. */
  const runFolderExport = async (
    exporterId: string,
    what: string,
    options?: Record<string, Json>,
  ): Promise<void> => {
    setExporting(true);
    try {
      const result = await session.runPluginExporter(exporterId, undefined, options);
      setExportProblems(userFacingExportProblems(result.problems));
      if (!result.ok) {
        setRightDock('problems');
        const errors = errorCount(result.problems);
        setMessage({
          kind: 'error',
          text: `Export blocked by ${errors} error(s); nothing was written. See Problems.`,
        });
        return;
      }
      if (result.cancelled === true) return;
      if (result.location === undefined) {
        const note = result.problems.find((problem) => problem.severity === 'info');
        setMessage({ kind: 'info', text: note?.message ?? `There were no ${what} to export.` });
        return;
      }
      const warnings = result.problems.filter((problem) => problem.severity === 'warning').length;
      const suffix = warnings > 0 ? ` ${warnings} warning(s), see Problems.` : '';
      setMessage({
        kind: 'info',
        text: `Exported ${result.files.length} ${what}.${suffix}`,
        action: showInFolder(result.location),
      });
    } catch (error) {
      setMessage({ kind: 'error', text: `Export failed: ${messageOf(error)}` });
    } finally {
      setExporting(false);
    }
  };

  /** Runs `action` when `reason` is `null`; otherwise says why it is unavailable. */
  const guarded =
    (reason: string | null, action: Action): Action =>
    () => {
      if (exporting) return;
      if (reason === null) action();
      else setMessage({ kind: 'error', text: reason });
    };

  const exportResourceZip = guarded(
    exportReason,
    () => void runPackExport('resource', 'zip', () => session.exportPack('resource', 'zip')),
  );
  const exportDataZip = guarded(
    dataExportReason,
    () => void runPackExport('data', 'zip', () => session.exportPack('data', 'zip')),
  );
  const exportCombined = guarded(
    combinedReason,
    () =>
      void runPackExport('resource', 'combined', () => session.exportPack('resource', 'combined')),
  );
  const installResource = guarded(
    installReason,
    () =>
      void runPackExport('resource', 'install', () => session.exportPack('resource', 'install')),
  );
  const exportFabricJar = guarded(fabricJarReason, () => setDialog({ type: 'fabric-jar' }));
  // Very easy's "Share my mod": the jar export with the dialog's defaults (ADR 0083 D4).
  // It follows the mod's loaders as Export as a mod… opens (`share-mod.ts`, loaded on first use).
  const shareMyMod = guarded(
    fabricJarReason,
    () =>
      void import('./session/share-mod').then((m) =>
        m.shareMod(session.playLoaders(), target, setMessage, (words, loaders) =>
          runFabricJarExport(defaultOptionValues(session.fabricJarOptions), words, loaders),
        ),
      ),
  );
  // The eject generates code from every layer, so every error blocks it, as for the jar.
  const exportJavaProject = guarded(fabricJarReason, () => setDialog({ type: 'java-project' }));
  // Export as a Paper plugin (B788, ADR 0134): the card says why a mod cannot be one.
  const exportPaperPlugin =
    project !== null && bridge.exports.paperRuntimeJar !== undefined
      ? () => setDialog({ type: 'paper-plugin' })
      : undefined;
  // Export for Bedrock (ADR 0155 D1, D15; B1312): the card says what goes and what is left out.
  const exportForBedrock =
    project !== null && bridge.bedrockExport !== undefined
      ? () => setDialog({ type: 'bedrock-export' })
      : undefined;
  // Publish to Modrinth (ADR 0152 D1; B1265): nothing is sent before the dialog's presses.
  const publishToModrinth =
    project !== null && bridge.publish !== undefined
      ? (jarOptions?: Record<string, Json>) =>
          // ADR 0162 D7: Publish is the host's (`guest-mode.ts`' `PUBLISH_HOST_ONLY`, a test holds
          // them equal; written here so that chunk stays out of first paint).
          session.together?.role === 'guest'
            ? setMessage({
                kind: 'error',
                text: 'Only the person who shares the mod can publish it.',
              })
            : setDialog({
                type: 'publish-modrinth',
                ...(jarOptions === undefined ? {} : { jarOptions }),
              })
      : undefined;
  // Home's mod card (D15): the mod opened first when it is not the open one.
  const exportRecentForBedrock = bridge.bedrockExport
    ? async (root: string): Promise<void> => {
        if (session.snapshot.root !== root) {
          await openWith('Open project', () => session.openRecent(root));
        }
        if (session.snapshot.root === root) setDialog({ type: 'bedrock-export' });
      }
    : undefined;
  const testInMinecraft = guarded(fabricJarReason, () => setDialog({ type: 'test-in-minecraft' }));
  const exportStructures = guarded(
    structureExportReason,
    () => void runFolderExport('structure-nbt', 'structure file(s)'),
  );
  const exportSchematics = guarded(
    structureExportReason,
    () => void runFolderExport('sponge-schematic', 'schematic(s)'),
  );
  // The other plugin exporters (an external plugin's, say) under "More exports"; the
  // structure exporters have their own entries above. Errors in the layers an exporter
  // packages block it.
  const pluginExports: ToolbarPluginExport[] = session.pluginExporters
    .filter((exporter) => !STRUCTURE_EXPORTER_IDS.has(exporter.id))
    .map((exporter) => {
      const reason = exportDisabledReason(
        project !== null,
        layers === null
          ? snapshot.problems
          : exporterProblems(snapshot.problems, layers, exporter.layers),
      );
      return {
        id: exporter.id,
        label: `${exporter.displayName} into a folder…`,
        reason,
        // Declared options are asked first; otherwise the export runs at once.
        onSelect: guarded(reason, () =>
          (exporter.options ?? []).length > 0
            ? setDialog({ type: 'plugin-export', exporterId: exporter.id })
            : void runFolderExport(exporter.id, 'file(s)'),
        ),
      };
    });
  const installData = guarded(dataInstallReason, () => {
    session.listWorlds().then(
      (worlds) => setDialog({ type: 'worlds', worlds }),
      (error: unknown) => setDialog({ type: 'no-minecraft', message: messageOf(error) }),
    );
  });

  // Assets --------------------------------------------------------------------------------

  /** A texture asset dropped on an element: its model draws with it (ADR 0054), one undo step. */
  const dropTexture = (elementId: string, asset: string, kind?: string): void => {
    if (project === null) return;
    const colon = asset.indexOf(':');
    const texture = textureIdOf(asset.slice(0, colon), asset.slice(colon + 1));
    const element = findProjectElement(project, elementId, kind);
    if (texture === null || element === undefined) return;
    const change = retexture(project, element, texture);
    if (!change.ok) {
      setMessage({ kind: 'error', text: change.reason });
      return;
    }
    // The change is to the element itself (a block of its own pictures) or to its model.
    session.setElementData(change.modelId as ResourceLocation, change.data, {
      kind: change.modelId === element.id ? element.kind : 'minecraft:model',
    });
    setMessage({
      kind: 'info',
      text: `${elementId} now draws with ${texture} (${change.slot} of ${change.modelId}). Undo puts ${change.previous ?? 'the old texture'} back.`,
    });
  };

  /** Adds a new texture as a project asset in one undo step (Undo moves it to the trash). */
  const addNewTexture = async (
    namespace: string,
    path: string,
    bytes: Uint8Array,
    mcmeta: Uint8Array | null = null,
  ): Promise<void> => {
    // A strip started from an animated Minecraft texture brings MSM's sidecar (ADR 0129 D4).
    const meta = metaChange(null, namespace, path, bytes, mcmeta).items;
    const result = await session.applyChangeset(
      [
        {
          itemId: 'new-texture',
          op: 'asset',
          asset: { namespace, path, bytes },
          accepted: true,
          problems: [],
        },
        ...meta,
      ],
      `New texture ${path}`,
    );
    if (result.applied.length === 0) throw new Error(`${path} already exists: pick another name.`);
    setAssetRevision((revision) => revision + 1);
  };

  const importAssets = async (namespace: string, subfolder: string): Promise<string | null> => {
    let files: Awaited<ReturnType<MsmBridge['dialogs']['pickFiles']>>;
    try {
      files = await bridge.dialogs.pickFiles({
        title: importPickerTitle(subfolder),
        filters: importFileFilters(subfolder),
      });
    } catch (error) {
      return messageOf(error);
    }
    if (files.length === 0) return null;
    try {
      const result = await session.importAssets(
        namespace,
        files.map((file) => ({ name: file.name, data: file.data })),
        subfolder,
      );
      setAssetRevision((revision) => revision + 1);
      if (result.rejected.length > 0) {
        if (result.imported.length > 0) {
          setMessage({ kind: 'info', text: `Imported ${result.imported.length} file(s).` });
        }
        return `Not imported:\n${result.rejected.map((entry) => `${entry.name}: ${entry.reason}`).join('\n')}`;
      }
      setDialog(null);
      setMessage({
        kind: 'info',
        text: `Imported ${result.imported.length} file(s) into ${namespace}:${subfolder}.`,
      });
      return null;
    } catch (error) {
      return messageOf(error);
    }
  };

  /** The registered importers the import dialog offers in `mode`. */
  const importersFor = (mode: ImportMode) =>
    session.importers.filter((entry) =>
      mode === 'blockbench' ? isBlockbenchImporter(entry) : !isBlockbenchImporter(entry),
    );

  /** "Bring builds from my test worlds" (ADR 0116 D3): structure saves through the .nbt importer. */
  const testWorldBuilds = (maps: MapsPlatform, targetId: string): TestWorldBuilds => ({
    list: () => maps.listStructureSaves(targetId),
    importSaves: async (namespace, saves) => {
      try {
        const files = [];
        for (const save of saves) {
          files.push({
            name: structureSaveFileName(save.id),
            data: await maps.readStructureSave(targetId, save.world, save.id),
          });
        }
        const result = await session.importFiles(files, namespace);
        const count = result.imported.length;
        const first = result.imported[0];
        if (first !== undefined) select(first);
        const notes = result.problems.filter((problem) => problem.severity !== 'info');
        if (notes.length > 0) {
          return `${count > 0 ? 'Some builds were not fully imported' : 'Nothing was imported'}:\n${notes.map((problem) => problem.message).join('\n')}`;
        }
        setDialog(null);
        setMessage({ kind: 'info', text: `Brought ${count} build(s) into ${namespace}.` });
        return null;
      } catch (error) {
        return messageOf(error);
      }
    },
  });

  /** Picks files for the `mode` importers and imports them into `namespace`. */
  const importFiles = async (namespace: string, mode: ImportMode): Promise<string | null> => {
    let files: Awaited<ReturnType<MsmBridge['dialogs']['pickFiles']>>;
    // ADR 0145 D3: large structures and other tools' schematics go to Copy a building.
    const route = mode === 'structure' && bridge.copyBuilding ? await copyBuilding() : null;
    try {
      const filters = importerFileFilters(importersFor(mode));
      files = await bridge.dialogs.pickFiles({
        title: mode === 'blockbench' ? 'Import Blockbench models' : 'Import structures',
        filters: route?.withBuildingFilters(filters) ?? filters,
      });
      const start = await route?.take(files, session, namespace);
      if (start) {
        setDialog({ type: 'copy-building', start });
        return null;
      }
    } catch (error) {
      return messageOf(error);
    }
    if (files.length === 0) return null;
    try {
      const result = await session.importFiles(
        files.map((file) => ({ name: file.name, data: file.data })),
        namespace,
      );
      const count = result.imported.length;
      const first = result.imported[0];
      if (first !== undefined) select(first);
      const notes = result.problems.filter((problem) => problem.severity !== 'info');
      if (notes.length > 0) {
        if (count > 0) setMessage({ kind: 'info', text: `Imported ${count} element(s).` });
        return `${count > 0 ? 'Some files were not fully imported' : 'Nothing was imported'}:\n${notes.map((problem) => problem.message).join('\n')}`;
      }
      setDialog(null);
      const infos = result.problems.map((problem) => ` ${problem.message}`).join('');
      setMessage({
        kind: 'info',
        text: `Imported ${count} element(s) into ${namespace}.${infos}`,
      });
      return null;
    } catch (error) {
      return messageOf(error);
    }
  };

  /** Picks one file for the registered importers and replaces element `id` with it. */
  const replaceFromFile = async (id: ResourceLocation): Promise<void> => {
    let files: Awaited<ReturnType<MsmBridge['dialogs']['pickFiles']>>;
    try {
      files = await bridge.dialogs.pickFiles({
        title: `Replace ${id} from a file`,
        filters: importerFileFilters(session.importers),
      });
    } catch (error) {
      setMessage({ kind: 'error', text: messageOf(error) });
      return;
    }
    const file = files[0];
    if (file === undefined) return;
    try {
      const result = await session.replaceElementFromFile(id, {
        name: file.name,
        data: file.data,
      });
      const notes = result.problems.map((problem) => ` ${problem.message}`).join('');
      setMessage(
        result.replaced
          ? { kind: 'info', text: `Replaced ${id} from ${file.name}.${notes}` }
          : { kind: 'error', text: `${id} was not replaced.${notes}` },
      );
    } catch (error) {
      setMessage({ kind: 'error', text: `Replace failed: ${messageOf(error)}` });
    }
  };

  const reveal = (relative: string): void => {
    const root = snapshot.root;
    if (root === null) return;
    bridge.shell.showItemInFolder(joinProjectPath(root, relative)).catch((error: unknown) => {
      setMessage({ kind: 'error', text: `Reveal failed: ${messageOf(error)}` });
    });
  };

  const thumbnail = useCallback(
    (assetPath: string, size: number) => bridge.thumbnails.get(assetPath, size),
    [bridge],
  );

  // Settings ------------------------------------------------------------------------------

  const loadSettings = useCallback(() => session.getSettings(), [session]);
  const loadTestStatus = useCallback(() => session.testInMinecraftStatus(), [session]);
  const pickLauncherProgram = useCallback(
    (launcher: LaunchableLauncher) => bridge.testInMinecraft.pickLauncherProgram(launcher),
    [bridge],
  );
  const saveSettings = useCallback(
    async (settings: AppSettingsPatch) => {
      await bridge.settings.set(settings);
      if (settings.minecraftDir !== undefined) void refreshMinecraftStatus();
    },
    [bridge, refreshMinecraftStatus],
  );

  // Install targets (ADR 0019) -------------------------------------------------------------

  const locationList = minecraft.locations ?? null;
  const installTargets = useMemo<InstallTargetOption[]>(
    () => locationList?.locations.map(installTargetOption) ?? [],
    [locationList],
  );
  const statusTarget = minecraft.status?.target ?? null;
  const installTarget = useMemo<InstallTargetOption | null>(
    () => (statusTarget === null ? null : installTargetOption(statusTarget)),
    [statusTarget],
  );
  const selectedTargetId = locationList?.selected ?? statusTarget?.id ?? null;
  const launchers = minecraft.launchers ?? null;
  const manualRoots = useMemo(
    () => manualLauncherRoots(launchers, locationList?.locations ?? null),
    [launchers, locationList],
  );
  const statusJar = minecraft.status?.jar ?? null;
  const jarSource =
    statusJar === null ? null : describeJarSource(statusJar.launcher, statusJar.versionId);

  /** Makes the location with `id` the install target, then reads the status again. */
  const chooseInstallTarget = useCallback(
    async (id: string): Promise<void> => {
      const location = useUiStore
        .getState()
        .minecraft.locations?.locations.find((entry) => entry.id === id);
      if (location === undefined) {
        setMessage({ kind: 'error', text: 'That install target is no longer available.' });
        return;
      }
      try {
        await session.setInstallTarget(location.ref);
      } catch (error) {
        setMessage({ kind: 'error', text: `Choose install target: ${messageOf(error)}` });
        return;
      }
      await refreshMinecraftStatus();
      setMessage({
        kind: 'info',
        text: `Packs now install to ${installTargetName(installTargetOption(location))}.`,
      });
    },
    [session, setMessage, refreshMinecraftStatus],
  );

  /**
   * Test in Minecraft's **Create test instance**: the instance offer card first (ADR 0133 D3),
   * then main finds the instance made (or makes it, without the card) and selects it. One of the
   * user's own games chosen on the card becomes the install target instead.
   */
  const createTestInstance = useCallback(async () => {
    const offered = await offerTestInstance({
      instances: bridge.instances,
      targetId: session.target.id,
      project: session.snapshot.project,
      build: () => session.buildContentJar(),
      locations: installTargets,
      prepare: (input) => useInstancesStore.getState().prepare(input),
    });
    switch (offered.kind) {
      case 'mine':
        await chooseInstallTarget(offered.locationId);
        return session.testInMinecraftStatus();
      case 'cancelled':
        return session.testInMinecraftStatus();
      case 'failed':
        throw new Error(offered.message);
      case 'create':
        break;
    }
    const status = await session.createTestInstance();
    // The managed instance is now the install target; the toolbar shows it.
    void refreshMinecraftStatus();
    return status;
  }, [bridge, session, installTargets, chooseInstallTarget, refreshMinecraftStatus]);

  /** Replaces one launcher's list of added folders; errors reach the Settings dialog. */
  const updateLauncherRoots = useCallback(
    async (kind: ManualLauncher, change: (paths: readonly string[]) => string[]) => {
      const current = await refreshLaunchers();
      const list = LAUNCHER_LISTS[kind];
      const next: LauncherSettings = { ...current, [list]: change(current[list]) };
      await session.setSettings({ launchers: next });
      useUiStore.getState().setLauncherSettings(next);
      await refreshMinecraftStatus();
    },
    [session, refreshLaunchers, refreshMinecraftStatus],
  );

  const addLauncherRoot = useCallback(
    async (kind: ManualLauncher): Promise<void> => {
      const path = await bridge.dialogs.pickDirectory({ title: FOLDER_PICKER_TITLES[kind] });
      if (path === null) return;
      const key = launcherPathKey(path);
      await updateLauncherRoots(kind, (paths) =>
        paths.some((entry) => launcherPathKey(entry) === key) ? [...paths] : [...paths, path],
      );
    },
    [bridge, updateLauncherRoots],
  );

  const removeLauncherRoot = useCallback(
    (kind: ManualLauncher, path: string): Promise<void> =>
      updateLauncherRoots(kind, (paths) => paths.filter((entry) => entry !== path)),
    [updateLauncherRoots],
  );

  // Updates (ADR 0018) --------------------------------------------------------------------

  const checkForUpdates = (): void => {
    setMessage({ kind: 'info', text: 'Checking for updates…' });
    const version = bridge.app.info().then(
      (info) => info.version,
      () => null,
    );
    bridge.updates.check().then(
      async (status) => setMessage(updateCheckMessage(status, await version)),
      // Main never rejects; an IPC failure gets the generic text (details stay out of the UI).
      () => setMessage({ kind: 'error', text: 'Could not check for updates.' }),
    );
  };
  // "Restart to update" closes the window through main's unsaved-changes prompt. Report
  // typing an editor still holds back and the unsaved state first, synchronously, so the
  // prompt sees it (the effect that normally reports `dirty` runs only after a render).
  const reportUnsavedBeforeUpdate = useCallback((): void => {
    // Edits that land later are caught by the close request's own report.
    void flushPendingEdits();
    bridge.setDirty(session.snapshot.dirty);
  }, [bridge, session]);
  // Every window close asks first: held-back typing and the unsaved state, and the prompt's Save.
  useEffect(
    () =>
      bridge.onCloseRequest?.(
        closeRequestHandlers(session, {
          failed: (error) => setMessage({ kind: 'error', text: messageOf(error) }),
        }),
      ),
    [bridge, session, setMessage],
  );
  // What's new (B145) ------------------------------------------------------------------------

  const openWhatsNew = useCallback((version: string, notes?: string): void => {
    setDialog(
      notes === undefined ? { type: 'whats-new', version } : { type: 'whats-new', version, notes },
    );
  }, []);
  const whatsNew = (): void => {
    bridge.app.info().then(
      (info) => openWhatsNew(info.version),
      () => setMessage({ kind: 'error', text: 'Could not read the app version.' }),
    );
  };
  // The Welcome on a brand-new install, or What's new once after the app version changed
  // (main decides and records the version), unless another dialog is already open.
  useEffect(() => {
    let live = true;
    bridge.app
      .launchNotice()
      .then(async (notice) => {
        if (notice === null || !live) return;
        if (notice === 'welcome') {
          setDialog((current) => current ?? { type: 'welcome' });
          return;
        }
        const { version } = await bridge.app.info();
        if (live) setDialog((current) => current ?? { type: 'whats-new', version });
      })
      .catch(() => {
        // Not shown; Help > What's New… still works.
      });
    return () => {
      live = false;
    };
  }, [bridge]);

  const browseMinecraft = useCallback(
    () => bridge.dialogs.pickDirectory({ title: 'Choose your Minecraft folder' }),
    [bridge],
  );
  const extractAssets = useCallback(async (): Promise<string | null> => {
    try {
      await session.extractVanillaAssets();
      return null;
    } catch (error) {
      return messageOf(error);
    } finally {
      useUiStore.getState().setMinecraftProgress(null);
      void refreshMinecraftStatus();
    }
  }, [session, refreshMinecraftStatus]);
  // ADR 0119 D4: a cache from before the worldgen files (schema 4) is extracted again by
  // itself, once per version, when the jar it came from is still there; otherwise the set-up
  // banner shows as before.
  const reextracted = useRef(new Set<string>());
  const outdatedVersion =
    minecraft.status?.cacheOutdated === true ? (minecraft.status.jar?.versionId ?? null) : null;
  useEffect(() => {
    if (outdatedVersion === null || reextracted.current.has(outdatedVersion)) return;
    reextracted.current.add(outdatedVersion);
    void extractAssets();
  }, [outdatedVersion, extractAssets]);

  // Commands and shortcuts ----------------------------------------------------------------

  const [paletteOpen, setPaletteOpen] = useState(false);
  /** The open search panel (ADR 0124 D10): its door and the letters typed on the door. */
  const [searchDoor, setSearchDoor] = useState<{ door: SearchDoor; text: string } | null>(null);
  /** The panel's one quiet line after Ask the AI helper opened nothing (B669's `askAi`). */
  const [searchAiLine, setSearchAiLine] = useState<string | null>(null);
  /** Where focus was when the search opened; it goes back there on close (D11). */
  const searchReturn = useRef<HTMLElement | null>(null);
  /** The caret's location when the palette opened (for "Go to definition"). */
  const paletteFocus = useRef<FocusedLocation | null>(null);

  const openPalette = (): void => {
    if (paletteOpen) return;
    paletteFocus.current = focusedLocation(document.activeElement);
    setPaletteOpen(true);
  };

  const needsNamespace =
    (action: Action): Action =>
    () => {
      if (canAddElement) action();
      else setMessage({ kind: 'error', text: 'Open a mod first.' });
    };

  /**
   * Change id (the Name section's More options, F2): the id rename, rewriting what uses it. For
   * an id two things share, `kind` names the one, and the function lines that name the id are
   * listed unticked (ADR 0156 D5).
   */
  const renameById = (id: ResourceLocation, kind?: string): void => {
    const project = session.snapshot.project;
    const element = findProjectElement(project, id, kind);
    if (element === undefined || project === null) return;
    if (isSharedId(project, id)) {
      const found = session.renameReferencesFor(project, id, element.kind);
      // The function lines' words come with the dialog's lazy part (few mods share a name).
      void import('./components/shared-name-lines').then(({ sharedNameLines }) =>
        setDialog({
          type: 'rename',
          id,
          kind: element.kind,
          references: found.references.length,
          apart: sharedNameLines(project, element, found.textApart),
        }),
      );
      return;
    }
    const registry = kindRegistry(element.kind, session.registry);
    const references = session.references
      .to(id)
      .filter((reference) => reference.registry === '' || reference.registry === registry).length;
    setDialog({ type: 'rename', id, references });
  };
  const renameSelected = (): void => {
    if (selected === null) {
      setMessage({ kind: 'error', text: 'Select an element to rename.' });
      return;
    }
    renameById(selected.id, selected.kind);
  };
  /**
   * What uses `id` of `kind` (Where it goes, ADR 0130 D4): each other element once, by name. For
   * an id two things share, only the references of the thing's own registry (a function line may
   * mean either, ADR 0156 D5), and each user keeps its kind.
   */
  const usedByOf = (id: ResourceLocation, kind?: string): UsedByEntry[] => {
    const project = session.snapshot.project;
    const shared = isSharedId(project, id);
    const registry = shared && kind !== undefined ? kindRegistry(kind, session.registry) : null;
    const seen = new Set<string>();
    const out: UsedByEntry[] = [];
    for (const reference of session.references.to(id)) {
      if (registry !== null && reference.registry !== registry) continue;
      const fromKind = reference.fromKind;
      const self =
        reference.from === id &&
        (kind === undefined || fromKind === undefined || fromKind === kind);
      const key = `${fromKind ?? ''} ${reference.from}`;
      if (self || seen.has(key)) continue;
      seen.add(key);
      const element = findProjectElement(project, reference.from, fromKind);
      const user = element === undefined ? undefined : kindArgs(project, element)[0];
      out.push({
        id: reference.from,
        ...(user === undefined ? {} : { kind: user }),
        name:
          element === undefined
            ? reference.from
            : user === undefined
              ? displayNameOf(element)
              : sharedRowLabel(displayNameOf(element), user),
      });
    }
    return out;
  };

  /**
   * The references to `id` of `kind`: for an id two things share, those of the thing's own
   * registry and the function lines, which may mean either (ADR 0156 D5).
   */
  const usagesOf = (id: ResourceLocation, kind?: string): Reference[] => {
    const all = session.references.to(id);
    if (kind === undefined || !isSharedId(session.snapshot.project, id)) return all;
    const registry = kindRegistry(kind, session.registry);
    return all.filter((reference) => reference.registry === '' || reference.registry === registry);
  };
  const findUsages = (): void => {
    if (selected === null) {
      setMessage({ kind: 'error', text: 'Select an element to find its usages.' });
      return;
    }
    setDialog({
      type: 'usages',
      id: selected.id,
      usages: usagesOf(selected.id, selected.kind),
    });
  };

  const goToDefinition = (at?: FocusedLocation): void => {
    const focus = at ?? paletteFocus.current ?? focusedLocation(document.activeElement);
    if (selected === null || project === null || focus === null) {
      setMessage({
        kind: 'error',
        text: 'Place the cursor in a field that refers to another element first.',
      });
      return;
    }
    const reference = referenceAt(session.references.from(selected.id), focus);
    if (reference === undefined) {
      setMessage({ kind: 'error', text: 'The focused field does not refer to an element.' });
      return;
    }
    const definition = definitionOf(project, reference);
    if (definition === undefined) {
      setMessage({
        kind: 'info',
        text: `${reference.to} is not defined in this project (it may be a vanilla id).`,
      });
      return;
    }
    navigateTo({ id: definition.id, kind: definition.kind }, null);
  };
  const goToDefinitionRef = useRef(goToDefinition);
  goToDefinitionRef.current = goToDefinition;
  // F12 and Ctrl/Cmd+Click in the function editor ask for the definition at their caret.
  useEffect(() => {
    const onRequest = (event: Event): void => {
      const caret = (event as CustomEvent<FunctionCaret>).detail;
      goToDefinitionRef.current({ pointer: `/lines/${caret.line}`, column: caret.column });
    };
    document.addEventListener(GO_TO_DEFINITION_EVENT, onRequest);
    return () => document.removeEventListener(GO_TO_DEFINITION_EVENT, onRequest);
  }, []);

  const editInCreator = (element: ProjectElement): void => {
    const meta = element.meta.creator;
    if (meta === undefined) return;
    const flow = session.library.starters.find(
      (starter) => starter.id === meta.flowId && starter.creator !== undefined,
    );
    if (flow === undefined) {
      setMessage({
        kind: 'error',
        text: `The Creator flow ${meta.flowId} is not available, so this set cannot be reopened.`,
      });
      return;
    }
    setDialog({
      type: 'creator',
      edit: {
        flowId: meta.flowId,
        setId: meta.setId,
        values: meta.values,
        namespace: namespaceOfId(meta.generatedId),
      },
    });
  };

  /**
   * The AI helper for the open project (the panel on its empty state or its conversation), or
   * with no mod open New project with the AI helper (ADR 0047 D3, ADR 0125 D2). There is no mode
   * to set: the run's size comes from what the user sends.
   */
  const buildWithAi = (): void => {
    if (aiController === null) {
      setMessage({ kind: 'error', text: 'The AI helper is not available.' });
      return;
    }
    if (project !== null) {
      aiController.open();
      return;
    }
    newProjectWithAi();
  };
  /**
   * New project with the AI helper; `draft` (the search's Ask the AI helper, B669) fills the
   * description and keeps its context block for the first message.
   */
  const newProjectWithAi = (draft?: AskAiDraft): void => {
    const start = draft === undefined ? {} : { draft };
    // Only the mod's name, in the folder New uses (ADR 0125 D5, ADR 0130 D5).
    const ask = bridge.project.defaultParent;
    if (ask === undefined) {
      setDialog({ type: 'ai-start', ...start });
      return;
    }
    ask().then(
      (parent) =>
        setDialog(
          parent === '' ? { type: 'ai-start', ...start } : { type: 'ai-start', parent, ...start },
        ),
      () => setDialog({ type: 'ai-start', ...start }),
    );
  };
  /** Starts the new project (in `folder` when the dialog asked a name); a text is a failure. */
  const startWithAi = async (
    description: string,
    pictures: readonly AiPicture[] = [],
    folder?: string,
    contextBlock?: string,
  ): Promise<string | null> => {
    if (aiController === null) {
      setDialog(null);
      return null;
    }
    if (folder === undefined) {
      setDialog(null);
      await openWith('New project', () => session.newProject());
    } else {
      const outcome = await session.newProject({ folder });
      if (!outcome.ok) return 'cancelled' in outcome ? null : outcome.reason;
      setDialog(null);
      await openWith('New mod', async () => outcome);
    }
    if (session.snapshot.project === null) return null;
    aiController.open();
    // A whole new mod runs as a build (ADR 0125 D2).
    void aiController.send(
      description,
      contextBlock === undefined ? [] : [contextBlock],
      pictures,
      {
        size: 'build',
      },
    );
    return null;
  };
  /** The helper's tab: opened or closed with a mod open, New project with the AI helper without. */
  const toggleAiHelper = (): void => {
    if (aiController === null) {
      setMessage({ kind: 'error', text: 'The AI helper is not available.' });
      return;
    }
    if (project === null) buildWithAi();
    else aiController.toggle();
  };
  /** Explain (Problems) and Ask the helper (Things to fix): the problem attached, nothing sent. */
  const explainWithAi = (problem: Problem): void => {
    if (aiController === null) return;
    aiController.explainProblem(problem);
  };
  /** Ask AI on an element: the element attached, nothing sent. */
  const askAiAbout = (id: ResourceLocation): void => {
    if (aiController === null) return;
    attachElementToAi(aiController, id, session.snapshot.project);
  };
  /** Show me after adding (ADR 0125 D4). */
  const showAiStep = (step: AiAppliedStep): void => {
    const where = showMeTarget(step, session.snapshot.project);
    if (where === null) return;
    switch (where.type) {
      case 'creator':
        editInCreator(where.element);
        return;
      case 'open':
        useTryItStore.getState().close();
        navigateTo(where.id, null);
        return;
      case 'select':
        useTryItStore.getState().close();
        select(where.id);
        return;
      case 'my-things':
        useTryItStore.getState().close();
        select(null);
        // Home draws My things once nothing is selected.
        requestAnimationFrame(() =>
          document
            .querySelector<HTMLElement>('[data-testid="my-things"]')
            ?.scrollIntoView({ block: 'start' }),
        );
        return;
    }
  };

  /** Opens the Modpack Studio (B750), on the modpack in `root` when given. */
  const openModpackStudio = (root?: string | null): void => {
    useTryItStore.getState().close();
    useHubStore.getState().hide();
    useModpackStudioStore.getState().show(root);
  };
  const goHome = (): void => {
    useTryItStore.getState().close();
    useHubStore.getState().hide();
    useModpackStudioStore.getState().hide();
    useShowroomStore.getState().hide();
    hideWhatsInMod();
    hidePerfPage();
    hideHistory();
    select(null);
  };
  /**
   * Opens the Redstone showroom (B911: Help, Home's Learn row, the palette, search and the Map
   * tab's Add a contraption), on a contraption's detail when `detail` names its example.
   */
  const openShowroom = (detail?: string): void => {
    useTryItStore.getState().close();
    useHubStore.getState().hide();
    useModpackStudioStore.getState().hide();
    setDialog(null);
    useShowroomStore.getState().show(detail);
  };
  // In a mod made for Bedrock alone, Play and Reload go to Test in Bedrock and its Reload
  // where the toolbar's door has them, and say why elsewhere (ADR 0163 D7).
  const bedrockOnly = madeForBedrockOnly(project);
  const inBedrock = (how: 'test' | 'reload'): void => {
    const why = playInBedrock(bedrockRuns.current, how);
    if (why !== undefined) setMessage({ kind: 'info', text: why });
  };
  const playNow = (): void => {
    if (bedrockOnly) {
      inBedrock('test');
      return;
    }
    if (usePlayStore.getState().host === null) {
      setMessage({ kind: 'error', text: 'Play is not available here.' });
      return;
    }
    if (project === null) {
      setMessage({ kind: 'error', text: 'Open a mod to play it.' });
      return;
    }
    void usePlayStore.getState().play();
  };
  const reloadGame = (): void => {
    if (bedrockOnly) inBedrock('reload');
    // A no-op unless the game is in the test world (the store checks `canReload`).
    else if (project !== null) void usePlayStore.getState().reload();
  };
  /** Very easy's New: a name only, in `<Documents>/MCSuperMods` (ADR 0083 D6). */
  const newMod = (): void => {
    const fallback = (): void => void openWith('New project', () => session.newProject());
    const ask = bridge.project.defaultParent;
    if (ask === undefined) {
      fallback();
      return;
    }
    ask().then(
      (parent) => (parent === '' ? fallback() : setDialog({ type: 'new-mod', parent })),
      fallback,
    );
  };

  // Home (ADR 0083 D2) ----------------------------------------------------------------------

  const ownNamespace = project?.namespaces.find((entry) => entry.name !== 'minecraft')?.name;
  /** Opens the project's first rule book, or makes `<namespace>:rules` (ADR 0082 D2). */
  const openRuleBook = (): void => {
    if (project === null || ownNamespace === undefined) return;
    const book = project.namespaces
      .flatMap((namespace) => namespace.elements)
      .filter((element) => element.kind === RULES_KIND)
      .sort((a, b) => a.id.localeCompare(b.id))[0];
    if (book !== undefined) {
      navigateTo({ id: book.id, kind: book.kind }, null);
      return;
    }
    const id: ResourceLocation = `${ownNamespace}:rules`;
    try {
      session.addElement({ id, kind: RULES_KIND });
      navigateTo({ id, kind: RULES_KIND }, null);
    } catch (error) {
      setMessage({ kind: 'error', text: `Make things happen: ${messageOf(error)}` });
    }
  };
  /**
   * The choices of a tile with starters (ADR 0086 D8): its World designer choice (ADR 0139
   * D10), its flows, then its starters.
   */
  const tileChoices = (shown: ShownTile): MakeChoice[] => [
    ...(shown.designer === undefined
      ? []
      : [
          {
            type: 'designer',
            id: shown.designer.presetId,
            title: shown.designer.title,
            sentence: shown.designer.sentence,
          } as const,
        ]),
    ...makeChoicesOf(shown.flowIds, shown.starterIds),
  ];
  /**
   * A new world design from the preset, opened in the World designer (ADR 0139 D10): Home's
   * Design my own world, the palette and the search.
   */
  const startDesign = (presetId = 'blank'): void => {
    useTryItStore.getState().close();
    import('./studios/world-designer/DesignerEntry')
      .then(({ openNewDesign }) =>
        openNewDesign(
          { presetId },
          {
            project: session.snapshot.project,
            addElement: (input) => session.addElement(input),
            open: (id) => navigateTo(id, null),
          },
        ),
      )
      .then(
        (id) => {
          if (id === null) setMessage({ kind: 'error', text: 'Start or open a mod first.' });
        },
        (error: unknown) =>
          setMessage({ kind: 'error', text: `Design my own world: ${messageOf(error)}` }),
      );
  };
  /** The chooser's cards of some flows, then some starters. */
  const makeChoicesOf = (
    flowIds: readonly string[],
    starterIds: readonly string[],
  ): MakeChoice[] => {
    const starters = session.library.starters;
    const flows = flowIds.flatMap((id): MakeChoice[] => {
      const starter = starters.find((entry) => entry.id === id);
      return starter === undefined
        ? []
        : [{ type: 'flow', id, title: starter.title, sentence: starter.creator?.blurb ?? '' }];
    });
    const others = starterIds.flatMap((id): MakeChoice[] => {
      const starter = starters.find((entry) => entry.id === id);
      return starter === undefined
        ? []
        : [{ type: 'starter', id, title: starter.title, sentence: starter.description }];
    });
    return [...flows, ...others];
  };
  /** Adds a library starter's things to the mod as one undo step (ADR 0086 D8). */
  const addStarter = (starterId: string): void => {
    const starter = session.library.starters.find((entry) => entry.id === starterId);
    if (starter === undefined || ownNamespace === undefined) return;
    session.addBundle(starter, { namespace: ownNamespace, label: `Add ${starter.title}` }).then(
      (result) => {
        setAssetRevision((revision) => revision + 1);
        setMessage({
          kind: 'info',
          text: `Added ${starter.title}: ${result.added.length} thing(s) and ${result.assets.length} picture(s) or file(s). Undo takes it back.`,
        });
      },
      (error: unknown) =>
        setMessage({ kind: 'error', text: `Add ${starter.title}: ${messageOf(error)}` }),
    );
  };
  /**
   * Rolls "Surprise me" for the open mod, or for a new mod named after the theme (ADR 0086);
   * with `lead`, an idea card's mod, led by that flow (ADR 0129 D3).
   */
  const rollSurpriseFor = useCallback(
    (seed: number, themeId: string | null, lead?: string): Promise<SurpriseMod> => {
      const isKnownKind = (kind: string) => session.registry.get(kind) !== undefined;
      const common = {
        seed,
        themeId,
        starters: session.library.starters,
        target: session.target,
        isKnownKind,
        rules: session.registry.get(RULES_KIND) !== undefined,
        newSetId: () => crypto.randomUUID(),
        ...(lead === undefined ? {} : { lead }),
      };
      const current = session.snapshot.project;
      if (current !== null) {
        const namespace = current.namespaces.find((entry) => entry.name !== 'minecraft')?.name;
        if (namespace === undefined) {
          return Promise.reject(new Error('The mod has no namespace of its own; add one first.'));
        }
        return rollSurprise({ ...common, namespace, project: current });
      }
      const theme = themeById(themeId) ?? themeOfSeed(seed);
      const name = `${theme.word} Mod`;
      const namespace = namespaceFromFolderName(name);
      const empty = createEmptyProject(name, {
        targets: session.defaultTargetId === undefined ? [] : [session.defaultTargetId],
      });
      empty.namespaces.push({ name: namespace, elements: [], assets: [] });
      return rollSurprise({ ...common, namespace, project: empty });
    },
    [session],
  );
  /**
   * "Make it": adds the things to the open mod, or first starts a new mod named after the theme
   * in the default folder (`Ruby Mod`, then `Ruby Mod 2`…) and rolls the same seed for it.
   */
  const makeSurprise = async (mod: SurpriseMod, prepare?: SurprisePrepare): Promise<void> => {
    let made = mod;
    if (session.snapshot.project === null) {
      const parent = (await bridge.project.defaultParent?.().catch(() => '')) ?? '';
      let outcome: OpenOutcome = { ok: false, cancelled: true };
      if (parent === '') {
        outcome = await session.newProject();
      } else {
        for (let number = 1; number <= 20; number += 1) {
          const name = number === 1 ? mod.modName : `${mod.modName} ${number}`;
          outcome = await session.newProject({ folder: modFolder(parent, name) });
          if (outcome.ok || 'cancelled' in outcome) break;
        }
      }
      if (!outcome.ok) {
        if ('reason' in outcome) throw new Error(outcome.reason);
        return;
      }
      const opened = outcome;
      await openWith('New mod', async () => opened);
      made = await rollSurpriseFor(mod.seed, mod.theme.id, mod.lead);
    }
    // "Use AI pictures" (ADR 0093 D7): the textures are made just before the one undo step.
    const prepared = prepare === undefined ? null : await prepare(made.items);
    const result = await session.applyChangeset(prepared?.items ?? made.items, made.label);
    setDialog(null);
    select(null);
    setAssetRevision((revision) => revision + 1);
    const rule = made.rule === null ? '' : ' and a rule';
    const skipped =
      result.skipped.length > 0 ? ` ${result.skipped.length} part(s) no longer fitted.` : '';
    setMessage({
      kind: 'info',
      text: `Made ${made.modName}: ${made.things.length} things${rule}. Undo takes it all back in one step.${skipped}${prepared === null || prepared.note === null ? '' : ` ${prepared.note}`}`,
    });
  };
  const openTile = (shown: ShownTile): void => {
    const action = shown.tile.action;
    // Convert a world needs no mod (ADR 0146; B1131).
    if (action.type === 'convert-world') {
      if (bridge.convertWorld !== undefined) handlers.convertWorld();
      return;
    }
    // Neither does Bring in a pack or mod (ADR 0151 D1, D7: it makes a new one).
    if (action.type === 'bring-in') {
      handlers.bringIn();
      return;
    }
    if (project === null) {
      setMessage({ kind: 'error', text: 'Start or open a mod first.' });
      return;
    }
    switch (action.type) {
      case 'flows':
        if (shown.starterIds.length === 0 && shown.designer === undefined) {
          setDialog({
            type: 'creator',
            flowIds: shown.flowIds,
            ...(action.picks === undefined ? {} : { picks: action.picks }),
          });
          return;
        }
        setDialog({ type: 'make-choice', title: shown.tile.label, choices: tileChoices(shown) });
        return;
      case 'surprise':
        setDialog({ type: 'surprise' });
        return;
      case 'rules':
        openRuleBook();
        return;
      case 'paint':
        if (ownNamespace !== undefined) setDialog({ type: 'new-texture', namespace: ownNamespace });
        return;
      case 'minecraft-texture':
        setDialog({ type: 'minecraft-files', request: {} });
        return;
      case 'copy-building':
        handlers.copyBuilding();
        return;
      default:
        buildWithAi();
    }
  };
  // Showcase (ADR 0118 D1, D10; B569) ----------------------------------------------------

  const showcaseClips = usePreferences((state) => state.showcaseClips);
  const showcaseOpen = usePreferences((state) => state.showcaseOpen);
  const showcaseList = useMemo(
    () => (target === null ? [] : showcasesFor(target, session.library.examples)),
    [session, target, externalPlugins],
  );
  /** Each showcased example's card, as a one-card list kept between renders. */
  const showcaseByExample = useMemo(
    () => new Map(showcaseList.map((clip) => [clip.exampleId, [clip]] as const)),
    [showcaseList],
  );
  // The library's examples are the built-in plugins', so they lower with the built-in plugins.
  const showcaseDeps = useMemo(
    () => ({ registry: session.registry, plugins: builtInPlugins }),
    [session],
  );
  /** A card's **Make this** as a Home tile, or `null` when nothing of it is offered here. */
  const showcaseTile = (clip: ShowcaseClip): ShownTile | null => {
    if (clip.make.type === 'example' || tileAvailability === null) return null;
    const tile: MakeTile = {
      id: `showcase-${clip.id}`,
      label: clip.title,
      sentence: clip.sentence,
      group: 'start',
      action: clip.make,
    };
    return shownTiles(tileAvailability, [tile])[0] ?? null;
  };
  // A tile to open once the mod a card's Make this started is open (ADR 0118 D10).
  const [pendingTile, setPendingTile] = useState<ShownTile | null>(null);
  const openTileRef = useRef(openTile);
  openTileRef.current = openTile;
  useEffect(() => {
    if (pendingTile === null || project === null) return;
    setPendingTile(null);
    openTileRef.current(pendingTile);
  }, [pendingTile, project]);
  /**
   * **Make this** (ADR 0118 D10): in the open mod, the card's flow as its Home tile would open
   * it; with no mod, Very easy asks for the mod's name (prefilled from the card) and opens the
   * flow once it is made, as Surprise me does; Easy and Advanced open New project on the
   * flow's starter.
   */
  const makeShowcase = (clip: ShowcaseClip): void => {
    const shown = showcaseTile(clip);
    if (shown === null) {
      seeShowcaseExample(clip);
      return;
    }
    makeShownTile(shown, showcaseModName(clip));
  };
  /**
   * Opens a card's tile (a Showcase or gallery card's **Make this**): in the open mod as its Home
   * tile; with no mod, Very easy asks for the mod's name and opens the tile once it is made, and
   * Easy and Advanced open New project on the tile's flows and starters.
   */
  const makeShownTile = (shown: ShownTile, name: string): void => {
    if (project !== null) {
      setDialog(null);
      openTile(shown);
      return;
    }
    const ask = bridge.project.defaultParent;
    const fallback = (): void => {
      setDialog(null);
      void openWith('New mod', () => session.newProject()).then(() => {
        if (session.snapshot.project !== null) setPendingTile(shown);
      });
    };
    if (ask === undefined) {
      fallback();
      return;
    }
    ask().then(
      (parent) =>
        parent === ''
          ? fallback()
          : setDialog({ type: 'new-mod', parent, name, afterwards: shown }),
      fallback,
    );
  };
  /** Copies an example into the open mod (the Examples gallery's Copy into my project). */
  const copyExample = async (example: ExampleProject, namespace: string) => {
    const result = await session.addBundle(example, {
      namespace,
      label: `Copy example ${example.title}`,
    });
    if (result.assets.length > 0) setAssetRevision((revision) => revision + 1);
    const skipped = result.duplicates.length + result.skippedAssets.length;
    const merged = mergedPhrase(result.merged);
    setMessage({
      kind: 'info',
      text:
        `Copied "${example.title}" into ${namespace}: ${result.added.length} element(s), ${result.assets.length} asset(s)` +
        (merged === '' ? '' : `; merged into ${merged}`) +
        (skipped > 0 ? `; ${skipped} already in the project and skipped.` : '.'),
    });
    return result;
  };
  /**
   * **See the example** (ADR 0118 D10): a new mod made from it when none is open, else a copy in
   * the open mod, showing its Rule book when it has one (the Rules card).
   */
  const seeShowcaseExample = (clip: ShowcaseClip): void => seeExample(clip.exampleId);
  /** **See the example** of a card or a search result, by the example's id. */
  const seeExample = (exampleId: string): void => {
    const example = session.library.examples.find((entry) => entry.id === exampleId);
    if (example === undefined) return;
    // A Redstone showroom contraption is seen running, in the showroom (B911).
    if (example.showroom !== undefined) {
      openShowroom(example.id);
      return;
    }
    setDialog(null);
    if (project === null) {
      void openWith(`New project from example "${example.title}"`, () =>
        session.newProject({ bundle: example }),
      );
      return;
    }
    if (ownNamespace === undefined) {
      setMessage({ kind: 'error', text: 'The mod has no namespace of its own; add one first.' });
      return;
    }
    copyExample(example, ownNamespace).then(
      (result) => {
        const added = new Set(result.added);
        const book = session.snapshot.project?.namespaces
          .flatMap((entry) => entry.elements)
          .find((element) => element.kind === RULES_KIND && added.has(element.id));
        const first = book?.id ?? result.added[0];
        if (first !== undefined) navigateTo(first, null);
      },
      (error: unknown) =>
        setMessage({ kind: 'error', text: `Copy example ${example.title}: ${messageOf(error)}` }),
    );
  };
  /** The showcase gallery with its heading, for Home, New project and the Examples gallery. */
  const showcaseGallery = (
    clips: readonly ShowcaseClip[],
    visible: boolean,
    onMake: (clip: ShowcaseClip) => void,
    onSeeExample: (clip: ShowcaseClip) => void,
    heading = 'See what you can make',
  ) =>
    target === null || clips.length === 0 ? null : (
      <ShowcaseGallery
        heading={heading}
        clips={clips}
        examples={session.library.examples}
        target={target}
        deps={showcaseDeps}
        vanilla={vanilla}
        playClips={showcaseClips}
        visible={visible}
        onMake={onMake}
        onSeeExample={onSeeExample}
      />
    );
  /** The palette's "Showcase": Home's gallery. */
  const showShowcase = (): void => {
    goHome();
    usePreferences.getState().setShowcaseOpen(true);
  };

  // The gallery of everything (ADR 0129 D1, D5) ------------------------------------------

  const galleryList = useMemo(
    () =>
      target === null
        ? []
        : galleryGroups({
            starters: session.library.starters,
            examples: session.library.examples,
            target,
            exampleFor: exampleForStarter,
          }),
    [session, target, externalPlugins],
  );
  /** The target and examples New project and the Creator draw their cards' stills from (F11). */
  const exampleStills = useMemo(
    () => (target === null ? undefined : { target, examples: session.library.examples }),
    [session, target],
  );
  /** A gallery card's **Make this**: its flow or starter, as its Home tile would open it. */
  const makeGalleryCard = (card: GalleryCard): void => {
    // Games and maps' lead card opens the Game and map Studio; a game type is made through it.
    if (card.lead === 'game-hub') {
      openGameHub('game');
      return;
    }
    if (card.game === true) {
      makeGameType(card.starterId);
      return;
    }
    if (tileAvailability === null) return;
    const tile: MakeTile = {
      id: `gallery-${card.id}`,
      label: card.title,
      sentence: card.sentence,
      group: 'start',
      action: card.action,
    };
    const shown = shownTiles(tileAvailability, [tile])[0];
    if (shown === undefined) return;
    makeShownTile(shown, galleryModName(card));
  };
  // The Game and map Studio (ADR 0132 D1, D2, D7; B735) -------------------------------------

  /**
   * Opens the Game and map Studio for the open mod (or for no mod: the catalogue) on `tab`, over
   * Try it and any dialog; `catalogue` shows the game types (the palette's Game types and the
   * search's lines for the types not built yet).
   */
  const openGameHub = (tab: HubTabId = 'game', catalogue = false): void => {
    const current = session.snapshot;
    useTryItStore.getState().close();
    setDialog(null);
    useHubStore.getState().show(hubProjectKey(current.root, current.project?.name ?? null), tab);
    if (catalogue) useHubStore.getState().setCatalogue(true);
  };
  /**
   * The catalogue's **Make this** (and a game type's gallery card): in the open mod with no game,
   * asks the game's name and adds it; with no mod, or a mod that has a game already (D2: one per
   * mod), makes a new mod named in the New mod dialog, whose name the game takes. Then the Game
   * and map Studio opens on the game (D7).
   */
  const tryGameType = (starterId: string, exampleId: string): void => {
    const example = session.library.examples.find((entry) => entry.id === exampleId);
    const shownTarget = target;
    if (example === undefined || shownTarget === null) {
      setMessage({ kind: 'error', text: 'That example is not available here.' });
      return;
    }
    // Loaded on use, so the round scripts stay out of the first paint.
    void import('./tryit/play-request').then(({ exampleSourceOf }) =>
      useTryItStore.getState().play({
        kind: 'example',
        source: exampleSourceOf(example, starterId, shownTarget, showcaseDeps),
      }),
    );
  };
  const makeGameType = (starterId: string): void => {
    const starter = session.library.starters.find((entry) => entry.id === starterId);
    if (starter === undefined) {
      setMessage({ kind: 'error', text: 'That game type is not available here.' });
      return;
    }
    const current = session.snapshot.project;
    if (current !== null && !hasGame(current) && ownNamespace !== undefined) {
      setDialog({ type: 'game-name', starterId });
      return;
    }
    newModForGame(starter);
  };
  /** Makes a game type in a new mod; the mod's name is the game's when it fits. */
  const newModForGame = (starter: ProjectStarter): void => {
    const parameter = gameNameParameter(starter);
    const name = typeof parameter?.default === 'string' ? parameter.default : starter.title;
    const valuesFor = (folder: string): Record<string, Json> => {
      const base =
        folder
          .split(/[\\/]/)
          .filter((part) => part !== '')
          .pop() ?? '';
      return parameter !== undefined && fitsGameName(starter, base) ? { [parameter.id]: base } : {};
    };
    const fallback = (): void => {
      setDialog(null);
      void openWith('New mod', () => session.newProject({ starter })).then(() => {
        if (session.snapshot.project !== null) openGameHub('game');
      });
    };
    const ask = bridge.project.defaultParent;
    if (ask === undefined) {
      fallback();
      return;
    }
    ask().then(
      (parent) =>
        parent === ''
          ? fallback()
          : setDialog({
              type: 'new-mod',
              parent,
              name,
              search: {
                options: (folder) => ({ folder, starter, values: valuesFor(folder) }),
                resolve: (made) => {
                  if (made) openGameHub('game');
                },
              },
            }),
      fallback,
    );
  };
  /** Adds a game type named `name` to the open mod, then opens the Studio on it. */
  const addGameType = (
    starterId: string,
    name: string,
    answers: Readonly<Record<string, boolean>> = {},
  ): void => {
    const starter = session.library.starters.find((entry) => entry.id === starterId);
    setDialog(null);
    if (starter === undefined || ownNamespace === undefined) return;
    const parameter = gameNameParameter(starter);
    // The name and the answers to the yes-or-no questions the dialog asked (B903).
    const source: ProjectStarter = {
      ...starter,
      build: (context) =>
        starter.build({
          ...context,
          values: {
            ...context.values,
            ...answers,
            ...(parameter === undefined ? {} : { [parameter.id]: name }),
          },
        }),
    };
    session.addBundle(source, { namespace: ownNamespace, label: `Make ${starter.title}` }).then(
      (result) => {
        setAssetRevision((revision) => revision + 1);
        setMessage({
          kind: 'info',
          text: `Made ${name}: ${result.added.length} thing(s). Undo takes it back.`,
        });
        openGameHub('game');
      },
      (error: unknown) =>
        setMessage({ kind: 'error', text: `Make ${starter.title}: ${messageOf(error)}` }),
    );
  };
  /** What the catalogue of game types is made from (B731). */
  const hubLibrary = useMemo<HubLibrary>(
    () => ({
      starters: session.library.starters,
      examples: session.library.examples,
      target,
    }),
    [session, target, externalPlugins],
  );

  /** The Learn row's examples (B1059): a showroom contraption and the guide's first mod. */
  const learnExamples = useMemo(() => {
    const find = (id: string) => session.library.examples.find((entry) => entry.id === id);
    return { showroom: find(LEARN_SHOWROOM_EXAMPLE), firstMod: find(LEARN_FIRST_MOD_EXAMPLE) };
  }, [session]);
  /**
   * Home's gallery: Featured (the Showcase) first, then every group, then More ideas as the last
   * row when `ideasVisible` is given (Home without a mod), or nothing.
   */
  const homeGallery = (visible: boolean, ideasVisible?: boolean) =>
    target === null || galleryList.length === 0 ? (
      <>
        {showcaseGallery(showcaseList, visible, makeShowcase, seeShowcaseExample)}
        {ideasVisible === undefined ? null : moreIdeas(ideasVisible)}
      </>
    ) : (
      <HomeGallery
        groups={galleryList}
        deps={showcaseDeps}
        vanilla={vanilla}
        playClips={showcaseClips}
        visible={visible}
        {...(ideasVisible === undefined || ideaInput === null
          ? {}
          : {
              ideas: (variant: 'row' | 'grid', headerEnd: ReactNode) =>
                moreIdeas(ideasVisible, variant, headerEnd),
            })}
        featuredCount={showcaseList.length}
        featured={
          showcaseList.length === 0
            ? null
            : (variant, headerEnd) => (
                <ShowcaseGallery
                  heading="Featured"
                  clips={showcaseList}
                  examples={session.library.examples}
                  target={target}
                  deps={showcaseDeps}
                  vanilla={vanilla}
                  playClips={showcaseClips}
                  visible={visible}
                  onMake={makeShowcase}
                  onSeeExample={seeShowcaseExample}
                  variant={variant}
                  tag="Featured"
                  headerEnd={headerEnd}
                />
              )
        }
        starters={session.library.starters}
        examples={session.library.examples}
        target={target}
        onMake={makeGalleryCard}
        onSeeExample={(card) => {
          if (card.exampleId !== undefined) seeExample(card.exampleId);
        }}
      />
    );

  // More ideas (ADR 0128 D1, D2) -----------------------------------------------------------

  const ideasSeed = usePreferences((state) => state.ideasSeed);
  const ideaInput = useMemo<IdeaInput | null>(
    () =>
      target === null
        ? null
        : {
            starters: session.library.starters,
            target,
            isKnownKind: (kind) => session.registry.get(kind) !== undefined,
            rules: session.registry.get(RULES_KIND) !== undefined,
          },
    [session, target, externalPlugins],
  );
  /** Makes the mod of an idea card in the open mod (just made for it). */
  const makeIdeaIn = async (spec: IdeaSpec): Promise<void> => {
    try {
      await makeSurprise(await rollSurpriseFor(spec.seed, spec.themeId, spec.lead));
    } catch (error) {
      setMessage({ kind: 'error', text: `Make this: ${messageOf(error)}` });
    }
  };
  /**
   * An idea card's **Make this** (ADR 0128 D1): the name-only New prefilled with the idea's name,
   * then the mod of exactly that card (its seed, lead and theme) in it.
   */
  const makeIdea = (idea: Idea): void => {
    const fallback = (): void => {
      setDialog(null);
      void rollSurpriseFor(idea.seed, idea.themeId, idea.lead)
        .then((made) => makeSurprise(made))
        .catch((error: unknown) =>
          setMessage({ kind: 'error', text: `Make this: ${messageOf(error)}` }),
        );
    };
    const ask = bridge.project.defaultParent;
    if (ask === undefined || project !== null) {
      fallback();
      return;
    }
    ask().then(
      (parent) =>
        parent === ''
          ? fallback()
          : setDialog({
              type: 'new-mod',
              parent,
              name: idea.name,
              surpriseIdea: {
                seed: idea.seed,
                lead: idea.lead,
                group: idea.group,
                themeId: idea.themeId,
              },
            }),
      fallback,
    );
  };
  /** Home's **More ideas** (the gallery's last row, or its Show all grid), or nothing. */
  function moreIdeas(visible: boolean, variant: 'row' | 'grid' = 'grid', headerEnd?: ReactNode) {
    return ideaInput === null ? null : (
      <MoreIdeas
        variant={variant}
        headerEnd={headerEnd}
        baseSeed={ideasSeed}
        input={ideaInput}
        deps={showcaseDeps}
        vanilla={vanilla}
        playClips={showcaseClips}
        visible={visible}
        onMake={makeIdea}
        onShuffle={() => usePreferences.getState().shuffleIdeas()}
      />
    );
  }
  /** Goes to Home in Very easy and scrolls to one of its sections (the palette, ADR 0128 D6). */
  const showHomeSection = (id: 'home-more-ideas' | 'home-your-mods'): void => {
    goHome();
    window.setTimeout(() => {
      document.getElementById(id)?.scrollIntoView({ block: 'start', behavior: scrollBehaviour() });
    }, 50);
  };
  const showMoreIdeas = (): void => {
    if (project === null) {
      showHomeSection('home-more-ideas');
      return;
    }
    setDialog({ type: 'surprise' });
  };
  const showYourMods = (): void => {
    if (project === null) {
      showHomeSection('home-your-mods');
      return;
    }
    void refreshRecent();
    setRecentPickerOpen(true);
  };

  const renameThing = (card: Pick<ThingCard, 'main'>): void => {
    if (card.main.kind === RULES_KIND) {
      // A rule book has no shown name of its own: the id rename.
      const references = session.references.to(card.main.id).length;
      setDialog({ type: 'rename', id: card.main.id, references });
      return;
    }
    setDialog({
      type: 'rename-thing',
      id: card.main.id,
      name: displayNameOf(card.main),
      kind: card.main.kind,
    });
  };
  const duplicateThing = (card: Pick<ThingCard, 'main' | 'name'>): void => {
    if (project === null) return;
    const id = copyId(project, card.main.id);
    session
      .applyChangeset(
        [
          {
            itemId: 'duplicate',
            op: 'create',
            elementId: id,
            kind: card.main.kind,
            after: copyData(card.main.data),
            accepted: true,
            problems: [],
          },
        ],
        `Duplicate ${card.name}`,
      )
      .then(
        () => setMessage({ kind: 'info', text: `Made a copy of ${card.name}.` }),
        (error: unknown) => setMessage({ kind: 'error', text: `Duplicate: ${messageOf(error)}` }),
      );
  };
  const deleteThing = (card: ThingCard): void => {
    const warning = session.deleteExportedIdsWarning(
      card.elements.map((element) => ({ id: element.id, kind: element.kind })),
    );
    if (warning !== null) {
      setDialog({
        type: 'delete-exported',
        title: `Delete ${card.name}`,
        message: exportedIdsWarningText('delete', warning, true, card.name),
        confirmLabel: DELETE_ANYWAY_LABEL,
        onConfirm: () => deleteThingNow(card),
      });
      return;
    }
    deleteThingNow(card);
  };
  const deleteThingNow = (card: ThingCard): void => {
    session
      .applyChangeset(
        card.elements.map((element, index) => ({
          itemId: `delete-${index}`,
          op: 'delete' as const,
          elementId: element.id,
          kind: element.kind,
          before: element.data,
          accepted: true,
          problems: [],
        })),
        `Delete ${card.name}`,
      )
      .then(
        () => {
          if (
            card.elements.some(
              (element) =>
                element.id === selectedId &&
                (selectedKindId === null || element.kind === selectedKindId),
            )
          ) {
            select(null);
          }
          setMessage({ kind: 'info', text: `Deleted ${card.name}. Undo brings it back.` });
        },
        (error: unknown) => setMessage({ kind: 'error', text: `Delete: ${messageOf(error)}` }),
      );
  };
  /** "Fix it" in Things to fix (ADR 0083 D5). */
  const fixProblem = (problem: Problem, fix: PlainFix): void => {
    if (problem.elementId === undefined || project === null) return;
    const element = findProjectElement(project, problem.elementId, problem.elementKind);
    if (element === undefined) return;
    if (fix === 'remove-step') {
      const pointer = stepPointerOf(problem.path);
      const next = pointer === null ? null : removeAtPointer(element.data, pointer);
      if (next === null) {
        setMessage({ kind: 'error', text: 'That step could not be found any more.' });
        return;
      }
      run('Remove this step', () =>
        session.setElementData(element.id, next, { kind: element.kind }),
      );
      return;
    }
    const picture = missingPictureOf(project, problem, target?.folders.resource.textures);
    if (picture === null) {
      setMessage({ kind: 'error', text: 'The missing picture could not be found.' });
      return;
    }
    setDialog({
      type: 'paint',
      namespace: picture.namespace,
      path: picture.path,
      bytes: null,
      size: { width: 16, height: 16 },
      isNew: true,
    });
  };

  /**
   * Opens Settings; `'ai'` lands on the AI helper's section with its key field (ADR 0125 D5), and
   * `focusSetting` on one line of the settings catalogue (the search, ADR 0124 D9; B662).
   */
  const openSettings = (focus?: 'ai', focusSetting?: string): void => {
    // Over the open dialog, which stays as it was (ADR 0131 D5).
    const active = document.activeElement;
    settingsReturn.current =
      active instanceof HTMLElement && active !== document.body ? active : null;
    setSettings({
      ...(focus === undefined ? {} : { focus }),
      ...(focusSetting === undefined ? {} : { focusSetting }),
    });
    // Launchers may have gained instances since the last read; look again.
    void refreshMinecraftStatus();
    refreshLaunchers().catch(() => useUiStore.getState().setLauncherSettings(null));
  };
  /** Every "Open Settings" of the AI helper. */
  const openAiSettings = (): void => openSettings('ai');
  /**
   * Every **Set up Minecraft folder** (ADR 0131 D5): Settings over the open dialog (the painter,
   * New texture, the Creator), which stays as it was, at **Vanilla assets** (ADR 0143 F5).
   * Stable, for the hosts' memos.
   */
  const openSetUpRef = useRef(() => {});
  openSetUpRef.current = () => openSettings(undefined, 'vanilla-assets');
  const openSetUp = useCallback(() => openSetUpRef.current(), []);
  /** Opens Bring in a pack or mod (ADR 0151 D1), on `start` when given; needs no mod. */
  const openBringIn = (start?: BringInStart): void => {
    if (bridge.bringIn !== undefined) setDialog({ type: 'bring-in', start });
  };
  const handlers: Record<MenuCommand, Action> = {
    new: newMod,
    newProjectFromStarter: () => setDialog({ type: 'new-project' }),
    examples: () => setDialog({ type: 'examples' }),
    open: () => void openWith('Open project', () => session.openProject()),
    save: () => void save(),
    undo: () => {
      if (isEditableTarget(document.activeElement)) document.execCommand('undo');
      else session.undo();
    },
    redo: () => {
      if (isEditableTarget(document.activeElement)) document.execCommand('redo');
      else session.redo();
    },
    importAssets: needsNamespace(() => setDialog({ type: 'import' })),
    importStructure: needsNamespace(() => setDialog({ type: 'import-files', mode: 'structure' })),
    importBlockbench: needsNamespace(() => setDialog({ type: 'import-files', mode: 'blockbench' })),
    copyBuilding: needsNamespace(() => setDialog({ type: 'copy-building' })),
    convertWorld: () => setDialog({ type: 'convert-world' }),
    bringIn: () => openBringIn(),
    openTemplate: () => setTemplateStart({ type: 'pick' }),
    // ADR 0151 R3 (B1343): the Modpack Studio's review of a Modrinth modpack.
    bringInModpack: () => {
      if (bridge.modpacks?.bringIn === undefined) {
        setMessage({ kind: 'error', text: 'Modpacks are not available.' });
        return;
      }
      openModpackBringIn();
    },
    exportResourcePack: exportResourceZip,
    exportDataPack: exportDataZip,
    exportCombined,
    installResourcePack: installResource,
    installDataPack: installData,
    exportStructures,
    exportSchematics,
    exportFabricJar,
    exportJavaProject,
    exportMap: () => {
      if (project === null) {
        setMessage({ kind: 'error', text: 'Open a mod to export it as a map.' });
        return;
      }
      if (bridge.maps === undefined) {
        setMessage({ kind: 'error', text: 'Export as a map is not available.' });
        return;
      }
      setDialog({ type: 'export-map' });
    },
    publishToModrinth: () => {
      if (publishToModrinth === undefined) {
        setMessage({ kind: 'error', text: 'Open a mod to publish it to Modrinth.' });
        return;
      }
      publishToModrinth();
    },
    workTogether: () => setTogether({ open: true, start: 'share' }),
    joinMod: () => setTogether({ open: true, start: 'join' }),
    history: () => {
      if (openHistory === null) {
        setMessage({ kind: 'error', text: 'Open a mod to see its history.' });
        return;
      }
      openHistory();
    },
    exportForBedrock: () => {
      if (exportForBedrock === undefined) {
        setMessage({ kind: 'error', text: 'Open a mod to export it for Bedrock.' });
        return;
      }
      exportForBedrock();
    },
    testInMinecraft,
    settings: () => openSettings(),
    renameElement: renameSelected,
    commandPalette: openPalette,
    search: () => openSearch('toolbar'),
    checkForUpdates,
    whatsNew,
    firstMod: () => setDialog({ type: 'welcome' }),
    newWithAi: buildWithAi,
    wishlist: () => {
      if (project === null) {
        setMessage({ kind: 'error', text: 'Open a mod to see its Wishlist.' });
        return;
      }
      setDialog({ type: 'wishlist' });
    },
    pictureToTexture: needsNamespace(() => {
      const namespace = selected?.id.split(':')[0] ?? project?.namespaces[0]?.name;
      if (namespace !== undefined) setDialog({ type: 'picture', namespace });
    }),
    modpacks: () => {
      if (bridge.modpacks === undefined) {
        setMessage({ kind: 'error', text: 'Modpacks are not available.' });
        return;
      }
      openModpackStudio();
    },
    clearRecentProjects: clearRecent,
    upgradeTarget: () => {
      if (project === null) {
        setMessage({ kind: 'error', text: 'Open a mod first.' });
        return;
      }
      setDialog({ type: 'upgrade-target' });
    },
    toggleAiHelper,
    creator: () => {
      if (project === null) {
        setMessage({ kind: 'error', text: 'Open a mod to make something in it.' });
        return;
      }
      setDialog({ type: 'creator' });
    },
    surpriseMe: () => setDialog({ type: 'surprise' }),
    play: playNow,
    reloadGame,
    tryIt: () => {
      if (project === null) {
        setMessage({ kind: 'error', text: 'Open a mod to try it.' });
        return;
      }
      if (useTryItStore.getState().open) {
        useTryItStore.getState().close();
        return;
      }
      select(null);
      useTryItStore.getState().openView();
    },
    home: goHome,
    guide: () => {
      if (bridge.guide === undefined) {
        setMessage({ kind: 'error', text: 'The guide is not available here.' });
        return;
      }
      setDialog({ type: 'guide', page: 'README' });
    },
  };

  /** The palette's Bigger, Smaller and Normal size (B1062), a chunk of their own. */
  const resize = (change: 'bigger' | 'smaller' | 'normal') => {
    void import('./commands/size-commands')
      .then((size) => size.changeSize(bridge.settings, change))
      .catch(() => {});
  };

  /**
   * Opens the mod's timeline (ADR 0153 D5; B1278) over the other pages, for a look, to save a
   * named point or to pick a point to compare; `null` without a mod or without history.
   */
  const openHistory =
    project === null || bridge.history === undefined
      ? null
      : (intent?: HistoryIntent): void => {
          hideWhatsInMod();
          hidePerfPage();
          showHistory(intent);
        };
  /** Opens Change something in Minecraft on `request` (ADR 0150 D12), with a mod open. */
  const minecraftFiles = (request: MinecraftFilesRequest) =>
    project === null ? null : () => setDialog({ type: 'minecraft-files', request });
  const commandHandlers: CommandHandlers = {
    newProject: handlers.new,
    newProjectFromStarter: handlers.newProjectFromStarter,
    newBedrockProject: () => setDialog({ type: 'new-project', edition: 'bedrock' }),
    examples: handlers.examples,
    openProject: handlers.open,
    openRecent: () => {
      void refreshRecent();
      setRecentPickerOpen(true);
    },
    upgradeTarget: project === null || target === null ? null : handlers.upgradeTarget,
    save: saveDisabledReason === null ? handlers.save : null,
    undo: snapshot.canUndo ? () => session.undo() : null,
    redo: snapshot.canRedo ? () => session.redo() : null,
    newElement: canAddElement ? () => setDialog({ type: 'element' }) : null,
    addNamespace: project === null ? null : () => setDialog({ type: 'namespace' }),
    importAssets: canAddElement ? handlers.importAssets : null,
    importStructure:
      canAddElement && importersFor('structure').length > 0 ? handlers.importStructure : null,
    importBlockbench:
      canAddElement && importersFor('blockbench').length > 0 ? handlers.importBlockbench : null,
    copyBuilding: canAddElement && bridge.copyBuilding ? handlers.copyBuilding : null,
    convertWorld: bridge.convertWorld ? handlers.convertWorld : null,
    bringIn: bridge.bringIn ? handlers.bringIn : null,
    bringInFile: bridge.bringIn ? () => openBringIn({ type: 'pick', what: 'file' }) : null,
    // Templates (ADR 0161 D13; B1463).
    saveAsTemplate: selected && bridge.templates ? () => setTemplateOf([selected]) : null,
    openTemplate: bridge.templates ? handlers.openTemplate : null,
    myTemplates: bridge.templates ? () => openSettings(undefined, 'templates') : null,
    // Get more shows only once the catalogue is open (B754); a lazy chunk says so until then.
    getMoreTemplates: bridge.templates
      ? () =>
          void import('./commands/get-more-templates').then((door) =>
            door.openGetMoreTemplates(
              bridge.templates as NonNullable<typeof bridge.templates>,
              openSettings,
              setMessage,
            ),
          )
      : null,
    exportResourcePack: exportReason === null ? exportResourceZip : null,
    exportDataPack: dataExportReason === null ? exportDataZip : null,
    exportCombined: combinedReason === null ? exportCombined : null,
    installResourcePack: installReason === null ? installResource : null,
    installDataPack: dataInstallReason === null ? installData : null,
    exportStructures: structureExportReason === null ? exportStructures : null,
    exportSchematics: structureExportReason === null ? exportSchematics : null,
    exportFabricJar: fabricJarReason === null ? exportFabricJar : null,
    exportJavaProject: fabricJarReason === null ? exportJavaProject : null,
    exportPaperPlugin: exportPaperPlugin ?? null,
    exportForBedrock: exportForBedrock ?? null,
    publishToModrinth: publishToModrinth === undefined ? null : () => publishToModrinth(),
    modrinthToken:
      bridge.publish === undefined ? null : () => openSettings(undefined, 'modrinth-token'),
    // Working together (ADR 0162 D1, D12; B1484): the File menu's doors, then the open panel.
    workTogether: bridge.together ? handlers.workTogether : null,
    joinMod: bridge.together && togetherLine === null ? handlers.joinMod : null,
    whoIsHere: togetherLine === null ? null : () => setTogether({ open: true, start: 'share' }),
    stopSharing:
      session.together?.role === 'host' ? () => void togetherControl.current?.stopSharing() : null,
    exportMap: project === null || bridge.maps === undefined ? null : handlers.exportMap,
    testInMinecraft: fabricJarReason === null ? testInMinecraft : null,
    renameElement: selected === null ? null : renameSelected,
    goToDefinition: selected === null ? null : () => goToDefinition(),
    findUsages: selected === null ? null : findUsages,
    toggleRawJson:
      selected === null ? null : () => setActiveTab(activeTab === 'json' ? 'form' : 'json'),
    settings: handlers.settings,
    // Settings opens with the Game locations list first; it holds the install target.
    chooseInstallTarget: handlers.settings,
    checkForUpdates,
    whatsNew,
    firstMod: handlers.firstMod,
    modpacks: handlers.modpacks,
    bringInModpack: bridge.modpacks?.bringIn === undefined ? null : handlers.bringInModpack,
    redstoneShowroom: () => openShowroom(),
    whatsInMod: project === null ? null : showWhatsInMod,
    // B1258: on an add-on (ADR 0151 R2), its page with the part that makes the copy.
    changedCopy: project !== null && 'msm.addOn' in project.settings ? showWhatsInMod : null,
    performanceCheck: project === null ? null : () => showPerfPage(),
    runPerformanceCheck: project === null ? null : () => showPerfPage(true),
    history: openHistory === null ? null : () => openHistory(),
    savePoint: openHistory === null ? null : () => openHistory('name'),
    compareWithPoint: openHistory === null ? null : () => openHistory('compare'),
    openWorldDesigner: designerAvailable && canAddElement ? () => startDesign() : null,
    newWithAi: aiController === null ? null : buildWithAi,
    pictureToTexture: canAddElement ? handlers.pictureToTexture : null,
    changeMinecraftTexture: minecraftFiles({ group: 'pictures' }),
    changeSomethingInMinecraft: minecraftFiles({}),
    startFromMinecraft: minecraftFiles({ way: 'start' }),
    wishlist: project === null ? null : handlers.wishlist,
    aiHelper: aiController === null ? null : buildWithAi,
    aiExplainProblem:
      aiController === null || !aiKeySet || selectedProblem === null
        ? null
        : () => explainWithAi(selectedProblem),
    aiAskElement: aiController === null || selected === null ? null : () => askAiAbout(selected.id),
    creator: project === null ? null : handlers.creator,
    surpriseMe: handlers.surpriseMe,
    play: project === null || (!playConnected && !bedrockOnly) ? null : playNow,
    reloadGame: project === null || (!canReloadGame && !bedrockOnly) ? null : reloadGame,
    tryIt: project === null ? null : () => handlers.tryIt(),
    home: goHome,
    showcase: showShowcase,
    moreIdeas: target === null ? null : showMoreIdeas,
    yourMods: showYourMods,
    gameHub: () => openGameHub('game'),
    gameTypes: () => openGameHub('game', true),
    gameHubTeams: () => openGameHub('teams'),
    gameHubTimers: () => openGameHub('timers'),
    gameHubAreas: () => openGameHub('areas'),
    gameHubCommandBlocks: () => openGameHub('command-blocks'),
    gameHubMap: () => openGameHub('map'),
    gameHubStory: () => openGameHub('story'),
    gameHubLobby: () => openGameHub('lobby'),
    // B893: the Lobby tab shows the main lobby first once the mod has two games (B889).
    gameHubMainLobby: () => openGameHub('lobby'),
    gameHubTestShare: () => openGameHub('test-share'),
    playWithFriends:
      project !== null && playConnected && playWithFriendsAvailable() ? openPlayWithFriends : null,
    sizeBigger: () => resize('bigger'),
    sizeSmaller: () => resize('smaller'),
    sizeNormal: () => resize('normal'),
    searchEverything: handlers.search,
  } satisfies Record<BuiltInCommandId, Action | null>;

  // Plugin commands (ADR 0137 D2, D5, D7; B846) ---------------------------------------------

  /** The running plugins' states: a new list whenever one starts, stops or changes. */
  const pluginStates = useSyncExternalStore(
    useCallback(
      (listener: () => void) => pluginRegistry?.subscribe(listener) ?? (() => {}),
      [pluginRegistry],
    ),
    () => pluginRegistry?.states ?? NO_PLUGIN_STATES,
  );
  const pluginCommandList = useMemo<PluginCommandList>(() => {
    if (pluginRegistry === undefined || pluginStates.length === 0) return NO_PLUGIN_COMMANDS;
    return collectPluginCommands({
      commands: pluginRegistry.appPoints('commands'),
      shortcuts: pluginRegistry.appPoints('shortcuts'),
      names: new Map(pluginStates.map((state) => [state.id, state.name])),
      modKey,
    });
  }, [pluginRegistry, pluginStates]);
  // Changes by plugins (ADR 0137 D5; B847) --------------------------------------------------

  /** The review sheet waiting for the user's Do it or Not now, if one is open. */
  const [pluginReview, setPluginReview] = useState<{
    review: PluginChangeReview;
    done(agreed: boolean): void;
  } | null>(null);
  /** The plugins' names by kind namespace, for "belongs to <plugin>". */
  const pluginOwnersRef = useRef(new Map<string, KindOwner>());
  pluginOwnersRef.current = new Map(
    pluginStates.map((state) => [
      state.id.split('.')[0] ?? state.id,
      { pluginId: state.id, pluginName: state.name },
    ]),
  );
  /** The app's side of a plugin's change: the session, the owners of kinds and the sheet. */
  const pluginChangeHostRef = useRef<PluginChangeHost>({
    get snapshot() {
      return session.snapshot;
    },
    knownKind: (kind) => session.registry.get(kind) !== undefined,
    kindOwner: (kind) => pluginOwnersRef.current.get(kind.slice(0, kind.indexOf(':'))),
    // A name used only by a thing whose space does not meet stays free (ADR 0156 D2).
    spaces: (kind) => session.registry.idSpacesFor(kind),
    applyChangeset: (items, label, options) => session.applyChangeset(items, label, options),
    review: (review) =>
      new Promise<boolean>((resolve) => {
        let settled = false;
        setPluginReview({
          review,
          done: (agreed) => {
            if (settled) return;
            settled = true;
            setPluginReview(null);
            resolve(agreed);
          },
        });
      }),
  });
  /** A plugin's words; an applied change offers Undo in the toast. */
  const sayPluginChange = (message: PluginChangeMessage): void => {
    setMessage({
      kind: message.kind,
      text: message.text,
      ...(message.undo === true
        ? {
            action: {
              label: 'Undo',
              run: () => {
                session.undo();
              },
            },
          }
        : {}),
    });
  };
  /** The plugins' sentences and Fix it for their own problem codes. */
  const pluginFixes = useMemo(
    () =>
      pluginRegistry === undefined || pluginStates.length === 0
        ? NO_PLUGIN_FIXES
        : collectPluginFixes(
            pluginRegistry.appPoints('fixes'),
            new Map(pluginStates.map((state) => [state.id, state.name])),
          ),
    [pluginRegistry, pluginStates],
  );
  /** What plugins' hooks suggest, waiting in Things to fix (hooks call `add`, B855). */
  const pluginSuggestionsRef = useRef<PluginSuggestions | null>(null);
  pluginSuggestionsRef.current ??= givenSuggestions ?? new PluginSuggestions();
  const pluginSuggestions = pluginSuggestionsRef.current;
  const suggestionList = useSyncExternalStore(
    useCallback(
      (listener: () => void) => pluginSuggestions.subscribe(listener),
      [pluginSuggestions],
    ),
    () => pluginSuggestions.list,
  );
  const suggestionRows = useMemo(
    () => suggestionList.map((entry) => ({ id: entry.id, line: suggestionLine(entry) })),
    [suggestionList],
  );
  /** Fix it on a plugin's problem: the user's action, so its changeset is applied by D5. */
  const runPluginProblemFix = (problem: Problem): void => {
    const fix = pluginFixes.get(problem.code);
    const facts = target;
    if (fix === undefined || pluginRegistry === undefined || facts === null) return;
    const registry = pluginRegistry;
    void runPluginFix(
      {
        callApp: (pluginId, method, args) => registry.callApp(pluginId, method, args),
        userAction: () => registry.userAction(),
      },
      pluginChangeHostRef.current,
      fix,
      problem,
      {
        target: facts,
        settings: {},
        language: 'en-GB',
        selection: selectionOf(selected),
      },
    ).then(sayPluginChange);
  };
  /** Do it or No thanks on a suggestion. */
  const answerPluginSuggestion = (id: string, doIt: boolean): void => {
    if (!doIt) {
      pluginSuggestions.remove(id);
      return;
    }
    void doSuggestion(
      pluginSuggestions,
      id,
      pluginChangeHostRef.current,
      selected?.id,
      selected?.kind,
    ).then((words) => {
      if (words !== null) sayPluginChange(words);
    });
  };

  /** What the runner reads at the moment a command runs. */
  const pluginRunLatest = useRef({ selected, target });
  pluginRunLatest.current = { selected, target };
  const pluginRunnerRef = useRef<PluginCommandRunner | null>(null);
  if (pluginRunnerRef.current === null && pluginRegistry !== undefined) {
    const registry = pluginRegistry;
    // Plugin views (B852): a change beyond an ordinary edit of the open thing, by D5's rules.
    setPluginViewApp({
      applyChange: (request) => {
        void applyPluginChange(pluginChangeHostRef.current, request).then(sayPluginChange);
      },
      say: sayPluginChange,
    });
    pluginRunnerRef.current = new PluginCommandRunner({
      caller: {
        callApp: (pluginId, method, args, options) =>
          registry.callApp(pluginId, method, args, options),
        userAction: () => registry.userAction(),
      },
      context: () => {
        const { selected: element, target: facts } = pluginRunLatest.current;
        if (facts === null) return null;
        return {
          target: facts,
          settings: {},
          language: 'en-GB',
          selection: selectionOf(element),
        };
      },
      applyChangeset: async (request) =>
        applyPluginChangeset(
          pluginChangeHostRef.current,
          request,
          await pluginMayWrite(bridge, request.command.pluginId),
        ),
      say: (message) => sayPluginChange(message),
      // A dialog or a panel the command named (B852).
      openView: async (command, viewId) =>
        (await import('./studios/plugin/view-data')).openPluginView(command, viewId),
    });
  }
  const pluginRunner = pluginRunnerRef.current;
  const runningPluginCommand = useSyncExternalStore(
    useCallback(
      (listener: () => void) => pluginRunner?.subscribe(listener) ?? (() => {}),
      [pluginRunner],
    ),
    () => pluginRunner?.running ?? null,
  );
  /**
   * Runs a plugin command; `elementId` when chosen from that element's menu, with its kind (two
   * things may share an id, ADR 0156 D7).
   */
  const runPluginCommand = (
    command: PluginCommand,
    elementId?: ResourceLocation,
    elementKind?: string,
  ): void => {
    void pluginRunner?.run(command, elementId, elementKind);
  };
  /** From the palette or a key: on the selected element when the command is for its kind. */
  const runPluginCommandHere = (command: PluginCommand): void => {
    const element = pluginRunLatest.current.selected;
    if (element !== null && command.elementKinds.includes(element.kind)) {
      runPluginCommand(command, element.id, element.kind);
    } else runPluginCommand(command);
  };
  const pluginPalette: PaletteCommand[] = pluginCommandList.commands.map((command) => ({
    id: command.id,
    title: command.title,
    source: command.pluginName,
    ...(command.keys === undefined ? {} : { shortcut: keysLabel(command.keys, modKey) }),
    run: () => runPluginCommandHere(command),
  }));
  const toolbarPluginCommands = pluginCommandList.commands.flatMap((command) => {
    const places: ('more' | 'help' | 'export')[] = [
      ...(command.toolbarMore ? (['more'] as const) : []),
      ...command.menus,
    ];
    return places.map((place) => ({
      id: command.id,
      label: command.title,
      pluginName: command.pluginName,
      place,
      reason: null,
      ...(command.keys === undefined ? {} : { shortcut: keysLabel(command.keys, modKey) }),
      onSelect: () => runPluginCommandHere(command),
    }));
  });
  // Plugin kinds left without a live preview (B853, ADR 0137 D12), for the same cards.
  const pluginLiveViewNotes = usePluginLiveViews().notes;
  /**
   * Settings > Plugins lists on each card what of its commands was left out (B845, B846) and
   * its kinds without a live preview (B853).
   */
  const pluginStatesWithNotes = useMemo(() => {
    const states = session.externalPlugins;
    const all = [...pluginCommandList.notes, ...pluginLiveViewNotes];
    if (all.length === 0) return states;
    return states.map((state) => {
      const notes = all.filter((note) => note.pluginId === state.id);
      if (notes.length === 0) return state;
      return {
        ...state,
        problems: [
          ...state.problems,
          ...notes.map((note) => ({
            severity: 'warning' as const,
            code: note.code,
            message: note.message,
          })),
        ],
      };
    });
  }, [session.externalPlugins, pluginCommandList, pluginLiveViewNotes]);

  const palette = [
    ...paletteCommands(commandHandlers, session.pluginCommands, {
      modKey,
      onError: (title, error) =>
        setMessage({ kind: 'error', text: `${title}: ${messageOf(error)}` }),
    }),
    // The available plugin exporters of "More exports", as for the structure exports.
    ...pluginExports
      .filter((entry) => entry.reason === null)
      .map((entry) => ({
        id: `export-plugin:${entry.id}`,
        title: `Export ${entry.label}`,
        run: entry.onSelect,
      })),
    ...pluginPalette,
  ];

  // Search (ADR 0124 D3, D9, D10; B667) ----------------------------------------------------

  /** The plugins the search reads: the built-ins, then the third-party facades. */
  const searchPlugins = useMemo(
    () => [...builtInPlugins, ...(externalPlugins ?? [])],
    [externalPlugins],
  );
  /** The app's lists with the running plugins' commands (found by title and words; B846). */
  const pluginCommandLines = JSON.stringify(
    pluginCommandList.commands.map((command) => ({
      id: command.id,
      title: command.title,
      ...(command.description === undefined ? {} : { sentence: command.description }),
      words: command.words,
      plugin: command.pluginId,
    })),
  );
  // B754: Get more is found by search only once the catalogue is open (it has its key).
  const [catalogueOpen, setCatalogueOpen] = useState(false);
  const catalogueAsk = bridge.plugins?.catalogue;
  useEffect(() => {
    if (catalogueAsk === undefined) return;
    let live = true;
    catalogueAsk('never').then(
      (view) => {
        if (live) setCatalogueOpen(view.open);
      },
      () => undefined,
    );
    return () => {
      live = false;
    };
  }, [catalogueAsk]);
  const searchLists = useMemo<AppLists>(() => {
    const base = catalogueOpen ? SEARCH_LISTS : SEARCH_LISTS_WITHOUT_CATALOGUE;
    return pluginCommandLines === '[]'
      ? base
      : { ...base, commands: [...base.commands, ...JSON.parse(pluginCommandLines)] };
  }, [pluginCommandLines, catalogueOpen]);
  const searchRuntime = useRef<Promise<SearchRuntime> | null>(null);
  const searchClient = useRef<SearchClient | null>(null);
  /** The client and the feed, loaded and started once (lazy chunks; ADR 0124 D3). */
  const ensureSearch = useCallback((): Promise<SearchRuntime> => {
    const held = searchRuntime.current;
    if (held !== null) return held;
    const made = Promise.all([import('./search/client'), import('./search/sources')]).then(
      ([clientModule, sourcesModule]) => {
        const client = new clientModule.SearchClient();
        const feed = new sourcesModule.SearchFeed({
          client,
          plugins: () => searchPlugins,
          lists: searchLists,
          defaultTargetId: session.defaultTargetId ?? '',
          targetFacts,
          session,
          history: () => usePreferences.getState().searchHistory,
        });
        if (searchRuntime.current === made) {
          searchClient.current = client;
          void feed.start();
        }
        return { client, feed };
      },
    );
    searchRuntime.current = made;
    return made;
  }, [session, searchPlugins, searchLists]);
  // The client starts after the first paint, so typing never waits on the static layer.
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | undefined;
    const frame = requestAnimationFrame(() => {
      timer = setTimeout(() => void ensureSearch(), 0);
    });
    return () => {
      cancelAnimationFrame(frame);
      if (timer !== undefined) clearTimeout(timer);
      const held = searchRuntime.current;
      searchRuntime.current = null;
      searchClient.current = null;
      void held?.then(({ client, feed }) => {
        feed.dispose();
        client.dispose();
      });
    };
  }, [ensureSearch]);
  // A chosen result or search changes the context's history counts.
  useEffect(
    () =>
      usePreferences.subscribe((state, previous) => {
        if (state.searchHistory !== previous.searchHistory) {
          void searchRuntime.current?.then(({ feed }) => feed.refreshContext());
        }
      }),
    [],
  );
  /** Opens the search panel from a door, with the letters typed on it. */
  const openSearch = (door: SearchDoor, text = ''): void => {
    if (searchDoor !== null) return;
    const active = document.activeElement;
    searchReturn.current = active instanceof HTMLElement ? active : null;
    setSearchDoor({ door, text });
    void ensureSearch().then(({ feed }) => {
      // Home and the empty editor lean to making; the toolbar to nothing in particular.
      feed.setLean(door === 'start' ? 'make' : undefined);
      void feed.prepare();
    });
  };
  const closeSearch = useCallback(() => setSearchDoor(null), []);
  const querySearch = useCallback(
    async (request: Parameters<SearchClient['query']>[0]) =>
      (await ensureSearch()).client.query(request),
    [ensureSearch],
  );
  /** The palette door: the engine's order of the commands for typed words (ADR 0124 D10). */
  const rankCommands = useCallback(
    async (text: string): Promise<readonly string[] | null> => {
      const { client, feed } = await ensureSearch();
      feed.setLean('command');
      const answer = await client.query({
        text,
        mode: SEARCH_MODE,
        scope: 'commands',
        limit: 50,
      });
      return answer === null ? null : commandIdsOf(answer);
    },
    [ensureSearch],
  );
  /** A question of the search's actions as a chooser; `null` when cancelled. */
  const askChoice = (title: string, choices: readonly Choice[], lead?: string) =>
    new Promise<string | null>((resolve) =>
      setDialog({
        type: 'choice',
        title,
        choices,
        ...(lead === undefined ? {} : { lead }),
        resolve,
      }),
    );
  /**
   * No mod is open: a new one for the search's action (ADR 0124 D9), from a starter or example
   * when given. Very easy asks only the name, in the folder its New uses; Easy and Advanced pick
   * the folder as New project does.
   */
  const startSearchMod = (request: SearchStartMod): Promise<boolean> =>
    new Promise<boolean>((resolve) => {
      const from = request.from;
      const options = (folder?: string): NewProjectOptions => ({
        ...(folder === undefined ? {} : { folder }),
        ...(from === undefined
          ? {}
          : {
              bundle: from.source,
              ...(from.values === undefined ? {} : { values: { ...from.values } }),
            }),
      });
      const direct = (): void => {
        void (async () => {
          const outcome = await session.newProject(options());
          await openWith('New mod', async () => outcome);
          resolve(outcome.ok);
        })();
      };
      const ask = bridge.project.defaultParent;
      if (ask === undefined) {
        direct();
        return;
      }
      ask().then(
        (parent) =>
          parent === ''
            ? direct()
            : setDialog({
                type: 'new-mod',
                parent,
                name: request.name,
                search: { options: (folder) => options(folder), resolve },
              }),
        direct,
      );
    });
  /** The sort of a vanilla id by the target's registries, as the search's vanilla layer has it. */
  const vanillaSort = (id: string): VanillaSort | undefined => {
    const client = searchClient.current;
    if (client === null) return undefined;
    const path = id.startsWith('minecraft:') ? id.slice('minecraft:'.length) : id;
    return VANILLA_SORTS.find((sort) => client.entry(`vanilla:${sort}:${path}`) !== undefined);
  };
  /** The host side of the search's actions (ADR 0124 D9; B664). */
  const searchHost: SearchActionHost = {
    session,
    mode: SEARCH_MODE,
    plugins: () => searchPlugins,
    vanillaSort,
    rememberChoice: (entryId) => usePreferences.getState().rememberSearchChoice(entryId),
    notify: (notice) => setMessage(notice),
    startMod: startSearchMod,
    openCreator: (start) => {
      if (session.snapshot.project === null) {
        setMessage({ kind: 'error', text: 'Start or open a mod first.' });
        return;
      }
      setDialog({
        type: 'creator',
        start: {
          flowId: start.flowId,
          values: start.values,
          ...(start.note === undefined ? {} : { note: start.note }),
        },
      });
    },
    chooseFlows: ({ flows, starters = [], tile }) => {
      if (session.snapshot.project === null) {
        setMessage({ kind: 'error', text: 'Start or open a mod first.' });
        return;
      }
      if (starters.length === 0) {
        setDialog({ type: 'creator', flowIds: flows });
        return;
      }
      const title =
        homeTiles.find((shown) => shown.tile.id === tile)?.tile.label ??
        'What do you want to make?';
      setDialog({ type: 'make-choice', title, choices: makeChoicesOf(flows, starters) });
    },
    chooseMake: async ({ thing, choices }) => {
      const picked = await askChoice(
        `Make something with ${thing}`,
        choices.map((choice, index) => ({
          id: String(index),
          title: choice.title,
          sentence: choice.questionLabel,
        })),
      );
      return picked === null ? null : (choices[Number(picked)] ?? null);
    },
    chooseSubject: async ({ choices }) => {
      const picked = await askChoice(
        'What is the rule about?',
        choices.map((choice) => ({ id: choice.id, title: choice.name })),
      );
      return picked === null ? null : (picked as ResourceLocation);
    },
    newElement: ({ kind, template }) => {
      if ((session.snapshot.project?.namespaces.length ?? 0) === 0) {
        setMessage({ kind: 'error', text: 'Open a mod first.' });
        return;
      }
      // The World designer's doors (ADR 0139 D10): a new design, opened in the designer.
      if (kind === 'msm:world_design' && template === undefined && designerAvailable) {
        startDesign();
        return;
      }
      setDialog({ type: 'element', kind, ...(template === undefined ? {} : { template }) });
    },
    showMine: (kind) => {
      const first = session.snapshot.project?.namespaces
        .flatMap((entry) => entry.elements)
        .filter((element) => element.kind === kind)
        .sort((a, b) => a.id.localeCompare(b.id))[0];
      if (first === undefined) {
        setMessage({ kind: 'info', text: 'Your mod has none of these yet.' });
        return;
      }
      useTryItStore.getState().close();
      select(null);
      requestAnimationFrame(() =>
        document
          .querySelector<HTMLElement>('[data-testid="my-things"]')
          ?.scrollIntoView({ block: 'start' }),
      );
    },
    openElement: (id, kind) => {
      useTryItStore.getState().close();
      navigateTo(kind === undefined ? id : { id, kind }, null);
    },
    renameElement: (id, kind) => renameById(id, kind),
    findUsages: (id, kind) => setDialog({ type: 'usages', id, usages: usagesOf(id, kind) }),
    editInCreator: (id, kind) => {
      const element = findProjectElement(session.snapshot.project, id, kind);
      if (element !== undefined) editInCreator(element);
    },
    openAsset: (namespace, path) => {
      if (!path.endsWith('.png')) {
        reveal(`assets/${namespace}/${path}`);
        return;
      }
      session.readAsset(namespace, path).then(
        (bytes) => setDialog({ type: 'paint', namespace, path, bytes }),
        (error: unknown) =>
          setMessage({ kind: 'error', text: `Cannot open ${path}: ${messageOf(error)}` }),
      );
    },
    openRule: (book, index) => {
      useTryItStore.getState().close();
      navigateTo(book, `/rules/${index}`, null);
    },
    seeExample,
    openSettings: (setting) => openSettings(undefined, setting),
    runCommand: (command) => {
      // A game type not built yet (B735): the catalogue, where it shows as coming soon.
      if (command.startsWith(GAME_TYPE_COMMAND_PREFIX)) {
        openGameHub('game', true);
        return;
      }
      const found = palette.find((entry) => entry.id === command);
      if (found === undefined) {
        setMessage({ kind: 'error', text: 'That cannot be done right now.' });
        return;
      }
      found.run();
    },
    openGuide: (page, anchor) => {
      if (bridge.guide === undefined) {
        setMessage({ kind: 'error', text: 'The guide is not available here.' });
        return;
      }
      setDialog({ type: 'guide', page, anchor });
    },
    showProblem: (problem) => {
      if (problem.elementId === undefined) return;
      useTryItStore.getState().close();
      navigateTo(problemElement(problem), problem.path ?? null, problem.range ?? null);
    },
    paintMissing: (problem) => fixProblem(problem, 'paint-picture'),
    surprise: () => setDialog({ type: 'surprise' }),
    openRuleBook,
    paint: () => {
      if (ownNamespace === undefined) {
        setMessage({ kind: 'error', text: 'Start or open a mod first.' });
        return;
      }
      setDialog({ type: 'new-texture', namespace: ownNamespace });
    },
    askAi: buildWithAi,
    copyText: (text) => {
      const clipboard = typeof navigator === 'undefined' ? undefined : navigator.clipboard;
      if (clipboard === undefined) {
        setMessage({ kind: 'error', text: 'Copy is not available here.' });
        return;
      }
      clipboard.writeText(text).then(
        () => setMessage({ kind: 'info', text: `Copied ${text}.` }),
        (error: unknown) => setMessage({ kind: 'error', text: `Copy: ${messageOf(error)}` }),
      );
    },
  };
  const searchHostRef = useRef(searchHost);
  searchHostRef.current = searchHost;
  /** A result's button (ADR 0124 D9): the panel closes, then the action runs. */
  const onSearchAction = useCallback(
    (hit: SearchHit, which: SearchActionKey, options?: SearchActionOptions) => {
      const actions = searchActions;
      if (actions === null) return;
      setSearchDoor(null);
      void actions.runSearchAction(searchHostRef.current, hit, which, options);
    },
    [],
  );
  const onSearchWish = useCallback((text: string) => {
    void searchActions?.addSearchWish(searchHostRef.current, text);
  }, []);
  const canFixSearch = useCallback(
    (hit: SearchHit) => searchActions?.canFixSearchHit(session, hit) ?? false,
    [session],
  );
  const newProjectWithAiRef = useRef(newProjectWithAi);
  newProjectWithAiRef.current = newProjectWithAi;
  /**
   * **Ask the AI helper** (ADR 0124 D12): the helper's panel waits with the words and the hints,
   * or New project with the AI helper with no mod; nothing is sent. When nothing opens (no key,
   * no helper) the panel stays and shows the outcome's quiet line.
   */
  const onSearchAskAi = useCallback(
    (text: string, hits: readonly SearchHit[]) => {
      setSearchAiLine(null);
      void askAi(text, hits, {
        controller: aiController,
        newProjectWithAi: (draft) => {
          // The panel closes first, so New project with the AI helper never sits under it.
          setSearchDoor(null);
          newProjectWithAiRef.current(draft);
        },
      }).then((outcome) => {
        if (outcome.status === 'unavailable') setSearchAiLine(outcome.line);
        else setSearchDoor(null);
      });
    },
    [aiController],
  );
  useEffect(() => {
    if (searchDoor === null) setSearchAiLine(null);
  }, [searchDoor]);
  /** A third-party plugin's name for its search results (B670); built-in plugins have none. */
  const searchPluginName = (id: string): string | undefined =>
    session.externalPlugins.find((plugin) => plugin.id === id)?.name;
  const searchText = searchWords(SEARCH_MODE);
  /** The large bar of the start surfaces (Home, the empty editor area). */
  const startSearchBar = (testId: string) => (
    <SearchDoorField
      data-testid={testId}
      size="large"
      placeholder={searchText.placeholder.start}
      shortcut={`${modKey}+K`}
      onOpen={(text) => openSearch('start', text)}
    />
  );

  const dispatch = (command: MenuCommand, source: CommandSource): void => {
    if (deduper.shouldRun(command, source)) handlers[command]();
  };

  useEffect(() => bridge.onMenu((command) => dispatch(command, 'menu')));
  // The Play menu's Convert a world… (B1146).
  useEffect(() => onOpenConvertWorld(() => handlers.convertWorld()));
  // Bring in a pack or mod… from places outside the window's state (ADR 0151 D1; B1244).
  useEffect(() => onOpenBringIn((start) => openBringIn(start)));
  // Bring in a modpack… (ADR 0151 R3; B1343): the Modpack Studio over everything else.
  useEffect(() =>
    onOpenModpackBringIn(() => {
      setDialog(null);
      openModpackStudio();
    }),
  );
  useEffect(() =>
    onOpenMinecraftFiles((request) => {
      if (session.snapshot.project !== null) setDialog({ type: 'minecraft-files', request });
    }),
  );

  useEffect(() => bridge.onMenuOpenRecent((root) => openRecent(root)), [bridge, openRecent]);
  // Picture files dropped anywhere on the window open Picture to texture with them (ADR 0054).
  const dropPicturesRef = useRef<(files: File[]) => void>(() => {});
  dropPicturesRef.current = (files) => {
    const namespace = selected?.id.split(':')[0] ?? project?.namespaces[0]?.name;
    if (namespace === undefined || dialog !== null || settings !== null) return;
    void Promise.all(
      files.map(async (file) => ({
        name: file.name,
        data: new Uint8Array(await file.arrayBuffer()),
      })),
    ).then((pictures) => setDialog({ type: 'picture', namespace, pictures }));
  };
  // A `.zip` or `.jar` dropped on the window opens Bring in a pack or mod on it (ADR 0151 D1):
  // over nothing or over the dialog itself, never over another dialog or Settings.
  const dropBringInRef = useRef<(file: File) => void>(() => {});
  dropBringInRef.current = (file) => {
    if ((dialog !== null && dialog.type !== 'bring-in') || settings !== null) return;
    // A file the window has no path for (not one from this computer) is left alone.
    const path = bridge.plugins?.pathForFile?.(file);
    if (path) openBringIn({ type: 'path', path });
  };
  // A plugin file (`.msmplugin`) dropped on the window: main checks it and the question before
  // install shows what it adds and may do; nothing of it runs before **Add it** (ADR 0137 D9).
  const dropPluginRef = useRef<(file: File) => void>(() => {});
  dropPluginRef.current = (file) => {
    const plugins = bridge.plugins;
    if (plugins?.stagePackage === undefined || plugins.pathForFile === undefined) return;
    if (pluginQuestion !== null) return;
    const path = plugins.pathForFile(file);
    if (path === '') {
      setMessage({
        kind: 'error',
        text: 'This plugin file cannot be added from here. Use Settings, Plugins instead.',
      });
      return;
    }
    plugins.stagePackage(path).then(
      (answer) => {
        if (answer.ok) setPluginQuestion(answer.staged);
        else {
          setMessage({
            kind: 'error',
            text: `This file cannot be added as a plugin. ${answer.message}`,
          });
        }
      },
      (problem: unknown) =>
        setMessage({
          kind: 'error',
          text: `This file cannot be added as a plugin. ${(problem as Error).message ?? ''}`,
        }),
    );
  };
  // Safe mode, asked after the window shows and again when Settings closes (its Plugins page
  // can turn the plugins back on too) (ADR 0137 D8).
  const settingsOpen = settings !== null;
  useEffect(() => {
    if (settingsOpen) return;
    const ask = bridge.plugins?.safeMode;
    if (ask === undefined) return;
    let live = true;
    ask().then(
      (info) => {
        if (live) setSafeMode(info);
      },
      () => {
        // No safe mode to show.
      },
    );
    return () => {
      live = false;
    };
  }, [bridge, settingsOpen]);
  useEffect(() => {
    const isPicture = (file: File): boolean =>
      file.type.startsWith('image/') || /\.(png|jpe?g|gif|bmp|webp)$/i.test(file.name);
    const onDragOver = (event: DragEvent): void => {
      if (event.dataTransfer?.types.includes('Files')) event.preventDefault();
    };
    const onDrop = (event: DragEvent): void => {
      if (event.defaultPrevented) return;
      const plugin = [...(event.dataTransfer?.files ?? [])].find((file) =>
        /\.msmplugin$/i.test(file.name),
      );
      if (plugin !== undefined) {
        event.preventDefault();
        dropPluginRef.current(plugin);
        return;
      }
      // A template file goes to its card, before Bring in's files (B1460).
      // `isTemplateFile`'s test, written here to keep the first paint small.
      const template = [...(event.dataTransfer?.files ?? [])].find((file) =>
        /\.msmtemplate$/i.test(file.name),
      );
      const templatePath = template && bridge.plugins?.pathForFile?.(template);
      if (templatePath) {
        event.preventDefault();
        setTemplateStart({ type: 'path', path: templatePath });
        return;
      }
      const pack = [...(event.dataTransfer?.files ?? [])].find((file) => isBringInFile(file.name));
      if (pack !== undefined) {
        event.preventDefault();
        dropBringInRef.current(pack);
        return;
      }
      const files = [...(event.dataTransfer?.files ?? [])].filter(isPicture);
      if (files.length === 0) return;
      event.preventDefault();
      dropPicturesRef.current(files);
    };
    window.addEventListener('dragover', onDragOver);
    window.addEventListener('drop', onDrop);
    return () => {
      window.removeEventListener('dragover', onDragOver);
      window.removeEventListener('drop', onDrop);
    };
  }, []);

  // File > Export lists the plugin exporters too, as the More menu's Export does.
  const menuPluginExports = JSON.stringify(
    pluginExports.map((entry) => ({
      id: entry.id,
      label: entry.label,
      enabled: entry.reason === null,
    })),
  );
  useEffect(() => {
    bridge.setMenuPluginExports?.(JSON.parse(menuPluginExports));
  }, [bridge, menuPluginExports]);
  const pluginExportsRef = useRef(pluginExports);
  pluginExportsRef.current = pluginExports;
  useEffect(
    () =>
      bridge.onMenuPluginExport?.((id) =>
        pluginExportsRef.current.find((entry) => entry.id === id)?.onSelect(),
      ),
    [bridge],
  );

  const recentPicks = useMemo<PaletteCommand[]>(
    () =>
      recentProjects.map((entry, index) => ({
        id: `recent-${index}`,
        title: `${entry.name}${entry.exists ? '' : ' (missing)'} — ${entry.root}`,
        run: () => openRecent(entry.root),
      })),
    [recentProjects, openRecent],
  );

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent): void => {
      const command = shortcutFor(event);
      if (command === null) {
        // A plugin's key (B846): only when nothing else has the keyboard.
        const plugin = commandForKeys(pluginCommandList.commands, keysOfEvent(event));
        if (
          plugin === undefined ||
          event.defaultPrevented ||
          dialog !== null ||
          settings !== null ||
          paletteOpen ||
          recentPickerOpen ||
          searchDoor !== null
        ) {
          return;
        }
        event.preventDefault();
        runPluginCommandHere(plugin);
        return;
      }
      if (
        dialog !== null ||
        settings !== null ||
        paletteOpen ||
        recentPickerOpen ||
        searchDoor !== null
      ) {
        return;
      }
      // Text fields keep their native undo/redo.
      if ((command === 'undo' || command === 'redo') && isEditableTarget(document.activeElement)) {
        return;
      }
      if (command === 'newElement') {
        // The menu has no Ctrl/Cmd+N (New project is Ctrl/Cmd+Shift+N), so only this runs.
        if (!canAddElement) return;
        event.preventDefault();
        setDialog({ type: 'element' });
        return;
      }
      event.preventDefault();
      dispatch(menuEquivalent[command], 'keyboard');
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  });

  // Form and preview -----------------------------------------------------------

  const selectedIdForEdit = selected?.id ?? null;
  // The kind goes with every edit: two things may share the id (ADR 0156 D4).
  const selectedKindForEdit = selected?.kind ?? null;
  const editValue = useCallback(
    (pointer: string, value: Json | undefined, options?: ChangeOptions) => {
      if (selectedIdForEdit === null) return;
      try {
        session.setElementValue(selectedIdForEdit, pointer, value, {
          ...options,
          ...(selectedKindForEdit === null ? {} : { kind: selectedKindForEdit }),
        });
      } catch (error) {
        setMessage({ kind: 'error', text: `Edit: ${messageOf(error)}` });
      }
    },
    [session, selectedIdForEdit, selectedKindForEdit, setMessage],
  );

  const mcVersion = target?.mcVersion ?? null;
  const cacheReady = minecraft.status?.cache != null;
  const vanilla = useMemo<VanillaAssetReader | null>(
    () =>
      cacheReady && mcVersion !== null
        ? { readAsset: (path) => bridge.minecraft.readAsset(mcVersion, path) }
        : null,
    [cacheReady, mcVersion, bridge],
  );
  /**
   * The user's own Minecraft textures for the picker (ADR 0129 D4, ADR 0150 D2): read from the
   * user's own game by the reader, else from the asset cache.
   */
  const minecraftStatus = minecraft.status;
  const minecraftTexturesHost = useMemo<MinecraftTexturesHost | null>(
    () =>
      minecraftTexturesHostOf({
        minecraft: bridge.minecraft,
        mcVersion,
        status: minecraftStatus,
        openSetUp,
      }),
    [minecraftStatus, mcVersion, bridge, openSetUp],
  );
  const readProjectAsset = useCallback(
    (namespace: string, path: string) =>
      session.readAsset(namespace, path).catch((): Uint8Array | null => null),
    [session],
  );
  // The upgrade report's before and after views and Minecraft changed these too (B819).
  const upgradeViewsHost = useMemo<UpgradeViewsHost>(
    () => ({
      loweredElements: (from, targetId) => session.loweredElements(from, targetId),
      registry: session.registry,
      targets: session.availableTargets,
      targetOf: (id) => targetById(id)?.target,
      minecraftStatus: (version) => bridge.minecraft.status(version),
      readVanillaAsset: (version, path) => bridge.minecraft.readAsset(version, path),
      readProjectAsset,
      projectRoot: snapshot.root,
      onShow: (elementId) => {
        setDialog(null);
        navigateTo(elementId as ResourceLocation, null, null);
      },
      onSetup: openSetUp,
    }),
    [session, bridge, readProjectAsset, snapshot.root, navigateTo, openSetUp],
  );
  const vanillaSounds = useMemo(
    () =>
      mcVersion === null
        ? null
        : createVanillaSoundReader({
            mcVersion,
            readAssetObject: bridge.minecraft.readAssetObject,
          }),
    [mcVersion, bridge],
  );
  const soundSources = useMemo<SoundSources>(
    () => ({
      project,
      sounds: vanillaSounds,
      readProjectAsset,
      onSetup: openSetUp,
    }),
    [project, vanillaSounds, readProjectAsset, openSetUp],
  );

  /** The pictures of things: the mod's textures and the user's jar (Home, the search preview). */
  const thingPictures = useMemo(
    () => ({
      project: thumbnail,
      vanilla: vanilla === null ? undefined : (path: string) => vanilla.readAsset(path),
      revision: assetRevision,
    }),
    [thumbnail, vanilla, assetRevision],
  );
  /** What the search's live preview reads (ADR 0124 D9; B665). */
  const guidePlatform = bridge.guide;
  const resultPreviewHost = useMemo<ResultPreviewHost | null>(
    () =>
      target === null
        ? null
        : {
            mode: SEARCH_MODE,
            target,
            library: session.library,
            isKnownKind: (kind) => session.registry.get(kind) !== undefined,
            previewKindOf: (kind) => session.registry.get(kind)?.previewKind,
            kindDefault: (kind) => session.kindDefault(kind),
            project,
            folders: target.folders.resource,
            readProjectAsset,
            vanilla,
            pictures: thingPictures,
            showcase: { deps: showcaseDeps, playClips: showcaseClips },
            ...(guidePlatform === undefined
              ? {}
              : {
                  readGuidePage: (page: string) =>
                    guidePlatform.page(page).then((loaded) => loaded.markdown),
                }),
            onSetup: openSetUp,
            terrainSession: session,
            projectRoot: snapshot.root,
            vanillaTools: target.items?.vanillaTools,
          },
    [
      target,
      session,
      project,
      readProjectAsset,
      vanilla,
      thingPictures,
      showcaseDeps,
      showcaseClips,
      guidePlatform,
      snapshot.root,
      openSetUp,
    ],
  );
  const searchPreview = useCallback(
    (hit: SearchHit) =>
      resultPreviewHost === null ? null : (
        <Suspense fallback={null}>
          <ResultPreview hit={hit} host={resultPreviewHost} />
        </Suspense>
      ),
    [resultPreviewHost],
  );

  const templates = useMemo(
    () =>
      templatesFor(
        session.registry.all().map((kind) => kind.id),
        session.library.templates,
      ),
    [session, externalPlugins],
  );

  const functionId = selected?.kind === FUNCTION_KIND ? selected.id : null;
  const functionProjectIds = useMemo(
    () => (project === null || functionId === null ? null : mcfunctionProjectIds(project)),
    [project, functionId],
  );
  const completeFunction = useMemo<CompleteFunction | undefined>(() => {
    if (functionId === null || functionProjectIds === null || target === null) return undefined;
    const targetId = target.id;
    const uri = functionElementUri(functionId, target);
    return (source, offset) =>
      bridge.mcfunction.complete(targetId, source, offset, {
        uri,
        projectIds: functionProjectIds,
        limit: 200,
      });
  }, [bridge, functionId, functionProjectIds, target]);

  /** **Export this building…**'s Bedrock structure, written by main (ADR 0145 D12; B1131). */
  const exportBuildingMcstructure = async (buildingId: string): Promise<void> => {
    if (bridge.copyBuilding === undefined || project === null || exporting) return;
    setExporting(true);
    try {
      const { exportBuildingAsMcstructure } = await import('./copybuilding/export-mcstructure');
      const outcome = await exportBuildingAsMcstructure(
        bridge.copyBuilding,
        session.target.id,
        project.namespaces.flatMap((namespace) => namespace.elements),
        buildingId,
      );
      if (outcome === null) return;
      setExportProblems(userFacingExportProblems(outcome.problems));
      setMessage({ kind: outcome.kind, text: outcome.text });
    } catch (error) {
      setMessage({ kind: 'error', text: `Export failed: ${messageOf(error)}` });
    } finally {
      setExporting(false);
    }
  };

  const structureHost: StructureStudioHost = {
    replaceFromFile: (id) => void replaceFromFile(id),
    exportStructures: (format) => (format === 'nbt' ? exportStructures() : exportSchematics()),
    exportBuilding: (exporterId, buildingId) =>
      void (exporterId === BUILDING_MCSTRUCTURE_EXPORT
        ? exportBuildingMcstructure(buildingId)
        : exporting
          ? undefined
          : runFolderExport(exporterId, 'file(s)')),
    openElement: (id, kind) => select(kind === undefined ? id : { id, kind }),
    putInWorld: (buildingId, onClose) => (
      <Suspense fallback={null}>
        <PutInWorldHost
          session={session}
          bridge={bridge}
          buildingId={buildingId}
          onClose={onClose}
        />
      </Suspense>
    ),
  };

  // ADR 0139 D9 (B925): Make them my own files, one undo step; the form then shows the World
  // Type that took the design's id.
  const worldDesignerHost: WorldDesignerHost = {
    makeOwnFiles: (designId, elements) => session.expandWorldDesign(designId, elements),
    // B925 part 2: Open in the World designer on an old Make a world flow's world.
    openFlowWorld: (change) => session.collapseIntoWorldDesign(change),
    worldgenSession: session,
  };

  const scriptTypings = session.scriptTypings;
  const scriptHost = useMemo(() => ({ typings: scriptTypings }), [scriptTypings]);

  const blocksItemsHost: BlocksItemsStudioHost = {
    thumbnail,
    revision: assetRevision,
    problems: snapshot.problems,
    textureLayers: (model) => session.textureLayers(model),
    addElement: (input) => {
      try {
        session.addElement(input);
        select({ id: input.id, kind: input.kind });
      } catch (error) {
        setMessage({ kind: 'error', text: `Add ${input.id}: ${messageOf(error)}` });
      }
    },
    newFromTemplate: (templateId, id) => {
      const template = templates.find((entry) => entry.id === templateId);
      if (template === undefined || target === null) {
        setMessage({ kind: 'error', text: `Add ${id}: the template ${templateId} is missing.` });
        return;
      }
      const fail = (error: unknown) =>
        setMessage({ kind: 'error', text: `Add ${id}: ${messageOf(error)}` });
      const add = (data: Json) => {
        try {
          session.addElement({ id, kind: template.kind, data });
          select({ id, kind: template.kind });
        } catch (error) {
          fail(error);
        }
      };
      try {
        Promise.resolve(
          template.data(
            templateContext(id, namespaces, session.kindDefault(template.kind), target),
          ),
        ).then(add, fail);
      } catch (error) {
        fail(error);
      }
    },
    ...(target === null
      ? {}
      : { modelPreview: { folders: target.folders.resource, readProjectAsset, vanilla } }),
    applyChanges: async (items, label, writes) => {
      const result = await session.applyChangeset(items, label, { writes });
      setAssetRevision((revision) => revision + 1);
      if (result.skipped.length > 0) {
        throw new Error('The project changed meanwhile: nothing was written. Try again.');
      }
    },
    paintTexture: (namespace, path, size) => {
      const exists = project?.namespaces
        .find((entry) => entry.name === namespace)
        ?.assets.some((asset) => asset.path === path);
      if (exists !== true) {
        setDialog({ type: 'paint', namespace, path, bytes: null, size, isNew: true });
        return;
      }
      session.readAsset(namespace, path).then(
        (bytes) => setDialog({ type: 'paint', namespace, path, bytes }),
        (error: unknown) =>
          setMessage({ kind: 'error', text: `Cannot open ${path}: ${messageOf(error)}` }),
      );
    },
  };

  const form =
    project !== null && selected !== null ? (
      <StructureStudioHostContext.Provider value={structureHost}>
        <ScriptStudioHostContext.Provider value={scriptHost}>
          <BlocksItemsStudioHostContext.Provider value={blocksItemsHost}>
            <WorldDesignerHostContext.Provider value={worldDesignerHost}>
              <ElementForm
                complete={completeFunction}
                project={project}
                element={selected}
                kind={selectedKind}
                problems={selectedProblems}
                schema={schema}
                onChange={editValue}
                focusPointer={selectedPointer}
                {...(selectedRange === null ? {} : { focusColumn: selectedRange.start })}
                onFocused={clearPointer}
              />
            </WorldDesignerHostContext.Provider>
          </BlocksItemsStudioHostContext.Provider>
        </ScriptStudioHostContext.Provider>
      </StructureStudioHostContext.Provider>
    ) : undefined;

  const preview =
    project !== null && target !== null ? (
      <PreviewPanel
        project={project}
        element={selected}
        previewKind={selectedKind?.previewKind}
        folders={target.folders.resource}
        readProjectAsset={readProjectAsset}
        vanilla={vanilla}
        onSetup={openSetUp}
        onJumpTo={(pointer) => {
          if (selected !== null)
            navigateTo({ id: selected.id, kind: selected.kind }, pointer, null);
        }}
        terrainSession={session}
        projectRoot={snapshot.root}
      />
    ) : undefined;
  // The live preview sits beside the form when shown (ADR 0047 D4); the dock then points there
  // instead of drawing a second canvas.
  const centrePreview = usePreferences((state) => state.centrePreview);
  const dockPreview =
    preview !== undefined && centrePreview && selected !== null ? (
      <p className="text-sm text-muted" data-testid="dock-preview-in-centre">
        The live preview is beside the form. Use Hide preview in the editor's header to move it back
        here.
      </p>
    ) : (
      preview
    );

  const tryItView =
    tryItOpen && project !== null ? (
      <Suspense
        fallback={
          <p className="grid size-full place-items-center text-sm text-muted">
            Loading the test area…
          </p>
        }
      >
        <TryItView
          session={session}
          root={snapshot.root}
          vanilla={vanilla}
          readProjectAsset={readProjectAsset}
          picture={(assetPath) => thumbnail(assetPath, 32)}
          assetRevision={assetRevision}
          vanillaBlockIds={async () => {
            const current = session.snapshot.project;
            if (current === null) return [];
            return (await session.schemas()).registries(current).ids('block');
          }}
          playAvailable={playConnected}
          onPlay={playNow}
          onTestInMinecraft={testInMinecraft}
          onSetUpVanilla={openSetUp}
          pluginTools={pluginRegistry ?? null}
        />
      </Suspense>
    ) : undefined;

  // The Map and Test and share tabs' buttons (B734): a handler only where it can run now.
  const hubActions: HubActions = {
    ...(project === null ? {} : { onTryIt: () => useTryItStore.getState().openView() }),
    // Watch a round opens Try it and starts the game's round there (B728, B742, B749).
    ...(gameIdOf(project) !== undefined
      ? {
          onWatchRound: () => {
            const gameId = gameIdOf(project);
            if (gameId !== undefined) useTryItStore.getState().play({ kind: 'round', gameId });
          },
        }
      : {}),
    ...(project !== null && playConnected && playGameSettings(project) !== null
      ? { onPlayMyGame: () => void usePlayStore.getState().playMyGame() }
      : {}),
    ...(project !== null && playConnected && playWithFriendsAvailable()
      ? { onPlayWithFriends: openPlayWithFriends }
      : {}),
    ...(hubWithoutMods && dataExportReason === null ? { onExportDataPack: exportDataZip } : {}),
    ...(project !== null && bridge.maps !== undefined ? { onExportMap: handlers.exportMap } : {}),
    ...(bridge.modpacks !== undefined ? { onAddToModpack: handlers.modpacks } : {}),
    ...(exportPaperPlugin === undefined ? {} : { onExportPaperPlugin: exportPaperPlugin }),
    ...(canAddElement && bridge.maps !== undefined && importersFor('structure').length > 0
      ? {
          onBringBuilds: () =>
            setDialog({ type: 'import-files', mode: 'structure', testWorlds: true }),
        }
      : {}),
    // With no building yet, Chests and containers starts one (its Studio holds them).
    ...(canAddElement && !hasBuilding(project)
      ? { onChests: () => setDialog({ type: 'element', kind: BUILDING_KIND }) }
      : {}),
    onMakeGameType: makeGameType,
    // The Map tab's Add a contraption (B908, wired by B911).
    onOpenShowroom: () => openShowroom(),
    // The catalogue's Try it (B890's `example` request, wired by B893): the type's example plays
    // in Try it in the mod's place, never added to it; Back to my mod puts the mod back.
    ...(project !== null && target !== null ? { onTryGameType: tryGameType } : {}),
  };
  const hubView = hubOpen ? (
    <Suspense
      fallback={
        <p className="grid size-full place-items-center text-sm text-muted">
          Loading the Game and map Studio…
        </p>
      }
    >
      {/* The host's addElement lets Make a chain and Turn into a function work in place (B749). */}
      <BlocksItemsStudioHostContext.Provider value={blocksItemsHost}>
        <GameHub
          project={project}
          root={snapshot.root}
          studio={form}
          onMakeNew={(kind) => setDialog({ type: 'element', kind })}
          library={hubLibrary}
          actions={hubActions}
          {...(exportPaperPlugin === undefined
            ? {}
            : { paperCheck: () => session.paperPluginPreview() })}
        />
      </BlocksItemsStudioHostContext.Provider>
    </Suspense>
  ) : undefined;
  // The Modpack Studio (B750): modpacks are files of their own (ADR 0046), so it works with or
  // without a mod open; Try it and the Game and map Studio hide it when they open.
  const modpackView =
    modpackStudioOpen && bridge.modpacks !== undefined ? (
      <Suspense
        fallback={
          <p className="grid size-full place-items-center text-sm text-muted">
            Loading the Modpack Studio…
          </p>
        }
      >
        <ModpackStudio
          session={session}
          modpacks={bridge.modpacks}
          testInMinecraft={bridge.testInMinecraft}
          saveFile={bridge.dialogs.saveFile}
          targets={session.availableTargets}
          currentProjectRoot={snapshot.root}
          defaultTargetId={project === null ? (session.defaultTargetId ?? '') : session.target.id}
          initialRoot={useModpackStudioStore.getState().root}
          onChoose={(root) => useModpackStudioStore.getState().choose(root)}
          onListChanged={() => useModpackStudioStore.getState().listChanged()}
          onOpenProject={(root) => {
            useModpackStudioStore.getState().hide();
            void openWith('Open project', () => session.openPath(root));
          }}
          onClose={() => useModpackStudioStore.getState().hide()}
        />
      </Suspense>
    ) : undefined;
  // The Redstone showroom (B911): a lazy view with or without a mod; its Try it buttons show only
  // with a mod open (Try it plays in the mod's test area).
  const showroomView = showroomOpen ? (
    <Suspense
      fallback={
        <p className="grid size-full place-items-center text-sm text-muted">
          Loading the Redstone showroom…
        </p>
      }
    >
      <RedstoneShowroom
        session={session}
        playClips={showcaseClips}
        visible={!tryItOpen && dialog === null && settings === null && !paletteOpen}
        onClose={() => useShowroomStore.getState().hide()}
        {...(project === null
          ? {}
          : {
              onTryBuilding: (buildingId: string) =>
                useTryItStore.getState().tryBuilding(buildingId),
              onUseInMap: (buildingId: string) => {
                const current = session.snapshot.project;
                if (current !== null && hasGame(current)) openGameHub('map');
                else {
                  useShowroomStore.getState().hide();
                  navigateTo(buildingId as ResourceLocation, null);
                }
              },
            })}
        {...(project === null || target === null
          ? {}
          : {
              onOpenInTryIt: (example: ExampleProject) => {
                const shownTarget = target;
                // Loaded on use, as the catalogue's Try it is.
                void import('./tryit/play-request').then(({ buildingSourceOf }) =>
                  useTryItStore.getState().play({
                    kind: 'example',
                    source: buildingSourceOf(example, shownTarget, showcaseDeps),
                  }),
                );
              },
            })}
      />
    </Suspense>
  ) : undefined;
  // Try it covers the Game and map Studio while it is open; closing it shows the Studio again.
  // What this mod does (B1248): under the other views; it closes itself when a thing is opened.
  const whatsOpen = useWhatsInMod((state) => state.open) && project !== null;
  const perfOpen = usePerfPage((state) => state.open) && project !== null;
  const historyView = useHistoryView();
  const historyOpen = historyView.open && project !== null && bridge.history !== undefined;
  const centreView =
    tryItView ??
    hubView ??
    modpackView ??
    showroomView ??
    (perfOpen ? (
      <Suspense fallback={null}>
        <PerfPage session={session} onOpen={navigateTo} onClose={hidePerfPage} />
      </Suspense>
    ) : undefined) ??
    (whatsOpen ? (
      <Suspense fallback={null}>
        <WhatThisModDoes
          session={session}
          vanillaAssets={vanilla}
          onOpen={navigateTo}
          onSetUp={openSetUp}
          onClose={hideWhatsInMod}
        />
      </Suspense>
    ) : undefined) ??
    (historyOpen && bridge.history !== undefined && project !== null ? (
      <Suspense fallback={null}>
        <HistoryView
          session={session}
          history={bridge.history}
          modName={project.name}
          intent={historyView.intent}
          asked={historyView.asked}
          onClose={hideHistory}
        />
      </Suspense>
    ) : undefined);

  // Whether nothing covers Home, so its one clip may play.
  const homeClipsVisible =
    dialog === null &&
    settings === null &&
    !tryItOpen &&
    !hubOpen &&
    !modpackStudioOpen &&
    !showroomOpen &&
    !whatsOpen &&
    !perfOpen &&
    !historyOpen &&
    !paletteOpen &&
    searchDoor === null;
  const editorArea = (
    <EditorArea
      {...(centreView === undefined ? {} : { tryIt: centreView })}
      bedrock={bedrockNotes}
      element={selected}
      form={form}
      tab={activeTab}
      onTabChange={setActiveTab}
      onApply={(id: ResourceLocation, data: Json, kind: string) =>
        run('Apply', () => session.setElementData(id, data, { kind }))
      }
      {...(aiController === null ? {} : { onAskAi: askAiAbout })}
      onEditInCreator={editInCreator}
      onSaveAsTemplate={(element) => setTemplateOf([{ id: element.id, kind: element.kind }])}
      {...(preview === undefined ? {} : { preview })}
      previewShown={centrePreview}
      onTogglePreview={() => usePreferences.getState().toggleCentrePreview()}
      onRename={(element) => {
        if (element.kind === RULES_KIND) {
          setDialog({
            type: 'rename',
            id: element.id,
            references: session.references.to(element.id).length,
          });
          return;
        }
        setDialog({
          type: 'rename-thing',
          id: element.id,
          name: displayNameOf(element),
          kind: element.kind,
        });
      }}
      onChangeId={(id) => {
        // The Name section's element is the selected one (ADR 0156 D7: its kind goes with it).
        const kind = selected?.id === id ? selected.kind : undefined;
        select(kind === undefined ? id : { id, kind });
        renameById(id, kind);
      }}
      usedBy={usedByOf}
      filesOf={(id, kind) => session.filesOf(id, kind)}
      onOpenElement={(id, kind) => navigateTo(kind === undefined ? id : { id, kind }, null)}
      {...{
        home: (
          <Home
            project={project}
            tiles={homeTiles}
            onTile={openTile}
            cards={homeCards}
            texturesFolder={target?.folders.resource.textures ?? 'textures'}
            pictures={thingPictures}
            onOpenThing={(card) => navigateTo({ id: card.main.id, kind: card.main.kind }, null)}
            onEditInCreator={(card) => editInCreator(card.main)}
            onRenameThing={renameThing}
            onDuplicateThing={duplicateThing}
            onDeleteThing={deleteThing}
            thingPluginItems={(card) =>
              elementMenuCommands(pluginCommandList.commands, card.main.kind).map((command) => ({
                id: command.id,
                label: command.title,
                pluginName: command.pluginName,
                onSelect: () => runPluginCommand(command, card.main.id, card.main.kind),
              }))
            }
            onNewProject={handlers.new}
            onSurprise={handlers.surpriseMe}
            onOpenProject={handlers.open}
            recentProjects={recentProjects}
            onOpenRecent={openRecent}
            onRemoveRecent={removeRecent}
            onExportRecentForBedrock={exportRecentForBedrock}
            onShowRecentInFolder={(root) => {
              bridge.shell
                .showItemInFolder(root)
                .catch((error: unknown) =>
                  setMessage({ kind: 'error', text: `Show in folder: ${messageOf(error)}` }),
                );
            }}
            {...(bridge.project.recentSummary === undefined
              ? {}
              : {
                  recentSummary: (root: string) =>
                    bridge.project.recentSummary?.(root) ??
                    Promise.reject(new Error('No summary.')),
                })}
            {...(bridge.modpacks === undefined
              ? {}
              : { modpacks: homeModpacks, onOpenModpack: openModpackStudio })}
            targets={session.availableTargets}
            testVersions={testVersions}
            search={startSearchBar('home-search-field')}
            showcase={homeGallery(homeClipsVisible, homeClipsVisible)}
            {...(target === null || showcaseList.length === 0
              ? {}
              : {
                  heroPicture: (
                    <Suspense
                      fallback={
                        <div className="aspect-video w-full rounded-lg border border-border bg-bg" />
                      }
                    >
                      <HeroStage
                        clips={showcaseList}
                        examples={session.library.examples}
                        target={target}
                        deps={showcaseDeps}
                        vanilla={vanilla}
                        playClips={showcaseClips}
                        visible={homeClipsVisible}
                        onMake={makeShowcase}
                        onSeeExample={seeShowcaseExample}
                      />
                    </Suspense>
                  ),
                })}
            {...(target === null
              ? {}
              : {
                  learnPictures: {
                    ...(learnExamples.showroom === undefined
                      ? {}
                      : {
                          showroom: (
                            <Suspense fallback={null}>
                              <LearnPicture
                                kind="contraption"
                                example={learnExamples.showroom}
                                target={target}
                              />
                            </Suspense>
                          ),
                        }),
                    ...(learnExamples.firstMod === undefined
                      ? {}
                      : {
                          firstMod: (
                            <Suspense fallback={null}>
                              <LearnPicture
                                kind="still"
                                example={learnExamples.firstMod}
                                target={target}
                              />
                            </Suspense>
                          ),
                        }),
                  },
                })}
            showcaseOpen={showcaseOpen}
            onShowcaseOpenChange={(open) => usePreferences.getState().setShowcaseOpen(open)}
            onOpenShowroom={() => openShowroom()}
            onFirstMod={handlers.firstMod}
            onPluginCard={(card) => {
              // A plugin's Home card (B849) runs through the search's actions.
              void import('./components/home/PluginRows').then(({ openPluginCard }) =>
                openPluginCard(searchHostRef.current, card),
              );
            }}
          />
        ),
      }}
    />
  );

  return (
    <ShellProviders
      textureDrop={project === null ? null : dropTexture}
      plainWords={plainWords}
      sounds={soundSources}
    >
      <AiPicturesContext.Provider value={aiPicturesHost}>
        <MinecraftTexturesContext.Provider value={minecraftTexturesHost}>
          <Tooltip.Provider delayDuration={400}>
            <Toast.Provider swipeDirection="right" label="Notification">
              <div className="grid h-full grid-rows-[auto_minmax(0,1fr)_auto]">
                <div>
                  <UpdateBanner
                    updates={bridge.updates}
                    onWhatsNew={openWhatsNew}
                    beforeInstall={reportUnsavedBeforeUpdate}
                  />
                  {safeMode?.on === true && bridge.plugins?.leaveSafeMode !== undefined && (
                    <Suspense fallback={null}>
                      <SafeModeBar
                        info={safeMode}
                        onTurnBackOn={async () => {
                          const platform = bridge.plugins;
                          if (platform?.leaveSafeMode === undefined) return safeMode;
                          const actions = await import('./components/plugins/plugin-actions');
                          return actions.leaveSafeMode(
                            { leaveSafeMode: platform.leaveSafeMode },
                            pluginRegistry,
                          );
                        }}
                        onChange={setSafeMode}
                      />
                    </Suspense>
                  )}
                  {project?.plugins.some((entry) => !/^(?:msm|minecraft)(?:[.@]|$)/.test(entry)) ===
                    true && (
                    <Suspense fallback={null}>
                      <NeededPlugins
                        list={project.plugins}
                        platform={bridge.plugins}
                        revision={pluginStates}
                        onGetIt={() => openSettings(undefined, 'plugins-get-more')}
                      />
                    </Suspense>
                  )}
                  <Toolbar
                    hasProject={project !== null}
                    canUndo={snapshot.canUndo}
                    canRedo={snapshot.canRedo}
                    undoLabel={snapshot.undoLabel}
                    redoLabel={snapshot.redoLabel}
                    saveDisabledReason={saveDisabledReason}
                    unsaved={snapshot.dirty}
                    {...(bridge.maps === undefined ? {} : { onExportMap: handlers.exportMap })}
                    {...(bridge.modpacks === undefined ? {} : { onModpacks: handlers.modpacks })}
                    {...(bridge.guide === undefined
                      ? {}
                      : { onGuide: () => setDialog({ type: 'guide', page: 'README' }) })}
                    canAddElement={canAddElement}
                    exportDisabledReason={exportReason}
                    installDisabledReason={installReason}
                    dataExportDisabledReason={dataExportReason}
                    combinedExportDisabledReason={combinedReason}
                    dataInstallDisabledReason={dataInstallReason}
                    primaryExport={hasDataPack && !hasResourcePack ? 'data' : 'resource'}
                    exporting={exporting}
                    onNew={handlers.new}
                    onNewFromStarter={handlers.newProjectFromStarter}
                    onExamples={handlers.examples}
                    {...(aiController === null ? {} : { onNewWithAi: buildWithAi })}
                    onHome={goHome}
                    onGameHub={() => openGameHub('game')}
                    onShare={shareMyMod}
                    onTryIt={handlers.tryIt}
                    {...(bridge.together && {
                      onWorkTogether: handlers.workTogether,
                      together: togetherLine !== null,
                    })}
                    tryItOpen={tryItOpen}
                    shareDisabledReason={fabricJarReason}
                    onFirstMod={handlers.firstMod}
                    onRedstoneShowroom={() => openShowroom()}
                    onWhatsNew={whatsNew}
                    onCreator={handlers.creator}
                    onOpen={handlers.open}
                    recentProjects={recentProjects}
                    onOpenRecent={openRecent}
                    onRemoveRecent={removeRecent}
                    onClearRecent={clearRecent}
                    onRecentMenuOpen={() => void refreshRecent()}
                    onSave={handlers.save}
                    onUndo={() => session.undo()}
                    onRedo={() => session.redo()}
                    onAddElement={() => setDialog({ type: 'element' })}
                    onImportAssets={handlers.importAssets}
                    onExportZip={exportResourceZip}
                    onExportDataZip={exportDataZip}
                    onExportCombined={exportCombined}
                    structureExportDisabledReason={structureExportReason}
                    onExportStructures={exportStructures}
                    onExportSchematics={exportSchematics}
                    pluginExports={pluginExports}
                    fabricJarExportDisabledReason={fabricJarReason}
                    onExportFabricJar={exportFabricJar}
                    onExportJavaProject={exportJavaProject}
                    {...(exportPaperPlugin === undefined
                      ? {}
                      : { onExportPaperPlugin: exportPaperPlugin })}
                    {...(exportForBedrock === undefined
                      ? {}
                      : { onExportForBedrock: exportForBedrock })}
                    bedrockDoor={bedrock.surfaces?.bedrockDoor(
                      bedrock.state,
                      session,
                      exportForBedrock,
                      PlayControls,
                      bedrockRuns.current,
                    )}
                    onTestInMinecraft={testInMinecraft}
                    onInstall={installResource}
                    onInstallData={installData}
                    onSettings={handlers.settings}
                    onSearch={(text) => openSearch('toolbar', text)}
                    searchPlaceholder={searchText.placeholder.toolbar}
                    {...(aiController === null ? {} : { onAiHelper: toggleAiHelper })}
                    installTarget={installTarget}
                    installTargets={installTargets}
                    onChooseInstallTarget={(id) => void chooseInstallTarget(id)}
                    pluginCommands={toolbarPluginCommands}
                  />
                  {runningPluginCommand !== null && (
                    // From the start of a run to its end, before the Working… bar shows (e2e waits on it).
                    <span hidden data-testid="plugin-command-running" />
                  )}
                  {runningPluginCommand?.showStop === true && (
                    <div
                      role="status"
                      data-testid="plugin-command-working"
                      className="flex flex-wrap items-center gap-2 border-b border-border bg-panel px-3 py-1.5 text-sm"
                    >
                      <span>
                        {runningPluginCommand.command.title} (from{' '}
                        {runningPluginCommand.command.pluginName}): Working…
                      </span>
                      <button
                        type="button"
                        className="cursor-pointer text-accent underline-offset-2 hover:underline"
                        data-testid="plugin-command-stop"
                        onClick={() => runningPluginCommand.stop()}
                      >
                        Stop
                      </button>
                    </div>
                  )}
                  {sharedJar !== null && (
                    <div
                      role="status"
                      data-testid="share-done"
                      className="flex flex-wrap items-center gap-2 border-b border-border bg-panel px-3 py-1.5 text-sm"
                    >
                      <span>{sharedJar.line}</span>
                      <button
                        type="button"
                        data-testid="share-where"
                        className="cursor-pointer text-accent underline-offset-2 hover:underline"
                        onClick={() => {
                          sharedJar.show().catch((error: unknown) => {
                            setMessage({ kind: 'error', text: `Where is it? ${messageOf(error)}` });
                          });
                        }}
                      >
                        Where is it?
                      </button>
                      <button
                        type="button"
                        data-testid="share-done-close"
                        className="ml-auto cursor-pointer text-muted text-xs hover:text-text"
                        onClick={() => setSharedJar(null)}
                      >
                        Close
                      </button>
                    </div>
                  )}
                </div>
                <main
                  className={`grid min-h-0 ${layout.columns}`}
                  data-testid="main-area"
                  data-layout={layout.sidebar ? 'mod' : layout.dock ? 'home-dock' : 'home'}
                >
                  {layout.sidebar && (
                    <ElementSidebar
                      project={project}
                      javaOnly={javaOnly}
                      menuActions={{
                        onRename: (main) => renameThing({ main }),
                        onDuplicate: (main) => duplicateThing({ main, name: displayNameOf(main) }),
                        onSaveAsTemplate: setTemplateOf,
                        plugins: pluginCommandList.commands,
                        onPlugin: runPluginCommand,
                      }}
                      selectedId={selectedId}
                      selectedKind={selectedKindId}
                      onSelect={(id, kind) => {
                        useHubStore.getState().hide();
                        useModpackStudioStore.getState().hide();
                        select(kind === undefined ? id : { id, kind });
                      }}
                      onOpenGame={(id) => {
                        select(id);
                        openGameHub('game');
                      }}
                      onRemove={(id: ResourceLocation, kind?: string) => {
                        // The kind names the one of two things with one id (ADR 0156 D4).
                        const remove = () =>
                          run('Remove element', () =>
                            session.removeElement(id, kind === undefined ? {} : { kind }),
                          );
                        const warning = session.deleteExportedIdsWarning([
                          kind === undefined ? id : { id, kind },
                        ]);
                        if (warning === null) {
                          remove();
                          return;
                        }
                        setDialog({
                          type: 'delete-exported',
                          title: 'Remove element',
                          message: exportedIdsWarningText('delete', warning, false, id),
                          confirmLabel: REMOVE_ANYWAY_LABEL,
                          onConfirm: remove,
                        });
                      }}
                      assetActions={{
                        onImport: (namespace) => setDialog({ type: 'import', namespace }),
                        onRemove: (namespace, path) =>
                          setDialog({ type: 'remove-asset', namespace, path }),
                        onReveal: (namespace, path) => reveal(`assets/${namespace}/${path}`),
                        onPaint: (namespace, path) => {
                          session.readAsset(namespace, path).then(
                            (bytes) => setDialog({ type: 'paint', namespace, path, bytes }),
                            (error: unknown) =>
                              setMessage({
                                kind: 'error',
                                text: `Cannot open ${path}: ${messageOf(error)}`,
                              }),
                          );
                        },
                        onNewTexture: (namespace) => setDialog({ type: 'new-texture', namespace }),
                        onPicture: (namespace) => setDialog({ type: 'picture', namespace }),
                        thumbnail,
                        revision: assetRevision,
                      }}
                      recentProjects={recentProjects}
                      onOpenRecent={openRecent}
                      onRemoveRecent={removeRecent}
                      collapsed={collapsedGroups}
                      onToggleGroup={(key) => usePreferences.getState().toggleCollapsed(key)}
                      flowTitles={flowTitles}
                    />
                  )}
                  {editorArea}
                  {layout.dock && (
                    <RightDock
                      project={project}
                      problems={snapshot.problems}
                      exportProblems={exportProblems}
                      hidePreview={
                        centreView === undefined &&
                        (dockPreview !== preview || drawsOwnPreview(selected?.kind))
                      }
                      tab={rightDock}
                      onTabChange={setRightDock}
                      preview={dockPreview}
                      onNavigate={(problem) => {
                        setLastProblem(problem);
                        navigateTo(
                          problemElement(problem),
                          problem.path ?? null,
                          problem.range ?? null,
                        );
                      }}
                      onReveal={reveal}
                      {...(aiController === null
                        ? {}
                        : {
                            assistant: (
                              <AiPanel
                                controller={aiController}
                                onOpenSettings={openAiSettings}
                                onShowMe={showAiStep}
                                onUndo={() => undoAiStep(session)}
                                onRedo={() => redoAiStep(session)}
                              />
                            ),
                            onExplain: explainWithAi,
                          })}
                      {...(layout.sidebar ? {} : { onClose: closeHomeDock })}
                    />
                  )}
                </main>
                <div>
                  {project !== null && (
                    <ThingsToFix
                      project={project}
                      bedrock={bedrockNotes}
                      problems={[...snapshot.problems, ...exportProblems]}
                      onShow={(problem) => {
                        if (problem.elementId === undefined) return;
                        navigateTo(
                          problemElement(problem),
                          problem.path ?? null,
                          problem.range ?? null,
                        );
                      }}
                      onFix={fixProblem}
                      {...(aiController === null ? {} : { onAsk: explainWithAi })}
                      pluginFixes={pluginFixes}
                      onPluginFix={runPluginProblemFix}
                      suggestions={suggestionRows}
                      onSuggestion={answerPluginSuggestion}
                      afterMoving={afterMovingGroup(session.openUpgradeItems())}
                      onTickUpgradeItem={(folder, itemId, ticked) => {
                        session
                          .setUpgradeItemTicked(folder, itemId, ticked)
                          .catch((error: unknown) =>
                            setMessage({ kind: 'error', text: messageOf(error) }),
                          );
                      }}
                      onOpenMoveReport={(folder) =>
                        setDialog({ type: 'upgrade-target', savedFolder: folder })
                      }
                      note={
                        noticeShows(upgradeNotice.notice) ? (
                          <Suspense fallback={null}>
                            <UpgradeNotice
                              notice={upgradeNotice.notice}
                              onSee={(targetId) => setDialog({ type: 'upgrade-target', targetId })}
                              onNotNow={upgradeNotice.notNow}
                            />
                          </Suspense>
                        ) : undefined
                      }
                    />
                  )}
                  <StatusBar
                    snapshot={snapshot}
                    together={togetherLine}
                    exportProblems={exportProblems}
                    target={project === null ? null : target}
                    onHistory={openHistory === null ? undefined : () => openHistory()}
                    bedrock={
                      bedrock.surfaces !== null && (
                        <bedrock.surfaces.StatusCount
                          state={bedrock.state}
                          onOpen={exportForBedrock}
                        />
                      )
                    }
                    newer={
                      readyNewer === null
                        ? null
                        : {
                            mcVersion: readyNewer.mcVersion,
                            onOpen: () =>
                              setDialog({ type: 'upgrade-target', targetId: readyNewer.id }),
                          }
                    }
                  />
                </div>
              </div>
              <StatusToast />
              {together && bridge.together && (
                <Suspense fallback={null}>
                  <TogetherPanel
                    made={togetherControl}
                    session={session}
                    bridge={bridge}
                    open={together.open}
                    start={together.start}
                    onOpenChange={(open) => setTogether({ ...together, open })}
                    onStatus={setTogetherLine}
                  />
                </Suspense>
              )}
              {dialog?.type === 'namespace' && (
                <NewNamespaceDialog
                  onCancel={() => setDialog(null)}
                  onSubmit={(name) => {
                    session.addNamespace(name);
                    setDialog(null);
                  }}
                />
              )}
              {dialog?.type === 'element' && project !== null && target !== null && (
                <NewElementDialog
                  namespaces={namespaces}
                  templates={templatesFirst(templates, dialog.kind, dialog.template)}
                  kindDefault={(kind) => session.kindDefault(kind)}
                  target={target}
                  onCancel={() => setDialog(null)}
                  spacesOf={(kind) => session.registry.idSpacesFor(kind)}
                  onSubmit={(input) => {
                    // Throws on kind rules (e.g. `<ns>:sounds`) and duplicates; the dialog shows it.
                    session.addElement(input);
                    navigateTo({ id: input.id, kind: input.kind }, null);
                    setDialog(null);
                  }}
                />
              )}
              {dialog?.type === 'new-project' && (
                <Suspense fallback={null}>
                  <NewProjectDialog
                    starters={session.library.starters}
                    targets={session.availableTargets}
                    choices={session.targetChoices}
                    loadTarget={(id) => session.loadTarget(id)}
                    defaultTargetId={session.defaultTargetId ?? ''}
                    onCancel={() => setDialog(null)}
                    {...(project === null
                      ? {}
                      : { onOpenCreator: () => setDialog({ type: 'creator' }) })}
                    {...(dialog.startWith === undefined ? {} : { startWith: dialog.startWith })}
                    edition={dialog.edition}
                    stills={exampleStills}
                    {...(showcaseList.length === 0
                      ? {}
                      : {
                          renderShowcase: (choose: (flowIds: readonly string[]) => void) =>
                            showcaseGallery(
                              showcaseList,
                              true,
                              (clip) => {
                                const shown = showcaseTile(clip);
                                if (shown !== null) choose(shown.flowIds);
                              },
                              seeShowcaseExample,
                            ),
                        })}
                    onCreate={({
                      starterId,
                      targetId,
                      values,
                      loaders,
                      edition,
                      refuseNamespace,
                    }) => {
                      // The dialog closes first; `newProject` then asks for the folder.
                      setDialog(null);
                      const starter =
                        starterId === null
                          ? undefined
                          : session.library.starters.find((entry) => entry.id === starterId);
                      void openWith(
                        starter === undefined
                          ? 'New project'
                          : `New project from "${starter.title}"`,
                        () =>
                          session.newProject({
                            starterId,
                            values,
                            ...(targetId === '' ? {} : { targetId }),
                            ...(loaders === undefined ? {} : { loaders }),
                            edition,
                            ...(refuseNamespace === undefined ? {} : { refuseNamespace }),
                          }),
                      );
                    }}
                  />
                </Suspense>
              )}
              {dialog?.type === 'upgrade-target' && project !== null && target !== null && (
                <Suspense fallback={null}>
                  <UpgradeTargetDialog
                    currentTargetId={target.id}
                    targets={session.targetChoices}
                    project={project}
                    problems={snapshot.problems}
                    report={upgradeReportOf}
                    loadSaved={loadSavedMoves}
                    {...(dialog.targetId === undefined ? {} : { initialTargetId: dialog.targetId })}
                    {...(dialog.savedFolder === undefined
                      ? {}
                      : { initialSavedFolder: dialog.savedFolder })}
                    onCancel={() => {
                      setPackMoves(null);
                      setDialog(null);
                    }}
                    onShow={(elementId, path) => {
                      setDialog(null);
                      navigateTo(elementId as ResourceLocation, path ?? null, null);
                    }}
                    onFix={fixProblem}
                    extras={(targetId, move, { choose }) => ({
                      ...(move.inverted === undefined
                        ? {}
                        : {
                            lead: (
                              <Suspense fallback={null}>
                                <UpgradeMoveBackLead
                                  inverted={move.inverted}
                                  fromVersion={target.mcVersion}
                                />
                              </Suspense>
                            ),
                          }),
                      after: (
                        <Suspense fallback={null}>
                          <UpgradeVanillaFiles
                            host={upgradeViewsHost}
                            project={project}
                            move={move}
                          />
                          <UpgradeJavaProject
                            host={upgradeViewsHost}
                            move={move}
                            scanJavaProject={bridge.exports.scanJavaProject}
                            saveFile={bridge.dialogs.saveFile}
                          />
                          {move.inverted === undefined && (
                            <UpgradeModpackMods
                              key={targetId}
                              modpacks={bridge.modpacks}
                              projectRoot={snapshot.root}
                              from={{ targetId: target.id, mcVersion: target.mcVersion }}
                              to={{
                                targetId,
                                mcVersion:
                                  session.availableTargets.find((entry) => entry.id === targetId)
                                    ?.mcVersion ?? targetId,
                              }}
                              onMovesChange={(moves) => onPackMoves(targetId, moves)}
                            />
                          )}
                          <UpgradeOtherVersions
                            currentTargetId={target.id}
                            targets={session.availableTargets}
                            chosenId={targetId}
                            project={project}
                            report={upgradeReportOf}
                            onOpen={choose}
                          />
                        </Suspense>
                      ),
                      doneExtra: (item) => (
                        <Suspense fallback={null}>
                          <UpgradeBeforeAfter
                            host={upgradeViewsHost}
                            project={project}
                            move={move}
                            item={item}
                          />
                        </Suspense>
                      ),
                    })}
                    {...(aiController === null
                      ? {}
                      : {
                          onAsk: (problem: Problem) => {
                            setDialog(null);
                            explainWithAi(problem);
                          },
                        })}
                    shownReport={(targetId, move) => {
                      const packs = packMovesFor(targetId);
                      return packs === null
                        ? move.report
                        : packs.module.withModpackItems(move.report, packs.moves);
                    }}
                    onMove={(targetId, move) => {
                      const packs = packMovesFor(targetId);
                      setPackMoves(null);
                      setDialog(null);
                      const mcVersion =
                        session.availableTargets.find((entry) => entry.id === targetId)
                          ?.mcVersion ?? targetId;
                      session
                        .upgradeTarget(
                          targetId,
                          move.migration,
                          packs === null
                            ? { upgradeReport: move.report }
                            : {
                                upgradeReport: packs.module.withModpackItems(
                                  move.report,
                                  packs.moves,
                                ),
                                effects: packs.module.modpackRepinEffects(packs.moves),
                              },
                        )
                        .then(
                          (outcome) => {
                            setMessage({
                              kind: outcome.saveError === undefined ? 'info' : 'error',
                              text:
                                outcome.saveError === undefined
                                  ? `Your mod now uses Minecraft ${mcVersion}.`
                                  : `Your mod now uses Minecraft ${mcVersion}, but the copy of it as it was could not be kept: ${outcome.saveError}`,
                            });
                            void refreshMinecraftStatus();
                          },
                          (error: unknown) =>
                            setMessage({
                              kind: 'error',
                              text: `Could not move your mod to Minecraft ${mcVersion}: ${messageOf(error)}`,
                            }),
                        );
                    }}
                  />
                </Suspense>
              )}
              {dialog?.type === 'examples' && (
                <ExamplesDialog
                  examples={session.library.examples}
                  namespaces={project === null ? null : namespaces}
                  target={target}
                  onClose={() => setDialog(null)}
                  onOpenAsProject={(example) => {
                    setDialog(null);
                    void openWith(`New project from example "${example.title}"`, () =>
                      session.newProject({ bundle: example }),
                    );
                  }}
                  onCopy={async (example, namespace) => {
                    const result = await copyExample(example, namespace);
                    const first = result.added[0];
                    if (first !== undefined) select(first);
                    return result;
                  }}
                  renderClip={(example) => {
                    const clips = showcaseByExample.get(example.id);
                    return clips === undefined
                      ? null
                      : showcaseGallery(
                          clips,
                          true,
                          makeShowcase,
                          seeShowcaseExample,
                          'What it looks like',
                        );
                  }}
                />
              )}
              {dialog?.type === 'creator' && project !== null && target !== null && (
                <CreatorDialog
                  session={session}
                  project={project}
                  namespaces={namespaces.filter((name) => name !== 'minecraft')}
                  edit={dialog.edit ?? null}
                  {...(dialog.start === undefined ? {} : { start: dialog.start })}
                  {...(dialog.flowIds === undefined ? {} : { flowIds: dialog.flowIds })}
                  {...(dialog.picks === undefined ? {} : { picks: dialog.picks })}
                  folders={target.folders.resource}
                  stills={exampleStills}
                  readProjectAsset={readProjectAsset}
                  vanilla={vanilla}
                  pickImage={(title) =>
                    bridge.dialogs.pickFiles({
                      title,
                      filters: [{ name: 'PNG image', extensions: ['png'] }],
                    })
                  }
                  pickAudio={(title) =>
                    bridge.dialogs.pickFiles({
                      title,
                      filters: [{ name: 'Ogg Vorbis sound', extensions: ['ogg'] }],
                    })
                  }
                  onClose={() => setDialog(null)}
                  onCreated={(result) => {
                    setDialog(null);
                    if (result.written > 0 || result.applied > 0) {
                      setAssetRevision((revision) => revision + 1);
                    }
                    const skipped =
                      result.skipped > 0
                        ? ` ${result.skipped} no longer fitted and were skipped.`
                        : '';
                    const names = [...new Set(result.skippedNames)].join(', ');
                    const already =
                      result.skippedNames.length === 0
                        ? ''
                        : ` Not made again, because you already have ${names}. Use a different name to make a new one.`;
                    setMessage({
                      kind: result.skippedNames.length === 0 ? 'info' : 'error',
                      text: `${result.label}: ${result.changed} element(s) and file(s) changed. Undo reverts them in one step.${skipped}${already}${result.aiNote === undefined ? '' : ` ${result.aiNote}`}`,
                    });
                    const first = result.created[0];
                    if (first !== undefined) select(first);
                  }}
                />
              )}
              {dialog?.type === 'surprise' && (
                <SurpriseDialog
                  roll={rollSurpriseFor}
                  newMod={project === null}
                  onMake={makeSurprise}
                  onClose={() => setDialog(null)}
                />
              )}
              {dialog?.type === 'make-choice' && (
                <MakeChooser
                  title={dialog.title}
                  choices={dialog.choices}
                  onClose={() => setDialog(null)}
                  onPick={(choice) => {
                    if (choice.type === 'flow') {
                      setDialog({ type: 'creator', flowIds: [choice.id] });
                      return;
                    }
                    if (choice.type === 'designer') {
                      setDialog(null);
                      startDesign(choice.id);
                      return;
                    }
                    setDialog(null);
                    addStarter(choice.id);
                  }}
                />
              )}
              {dialog?.type === 'paint' && (
                <TextureEditorDialog
                  name={`${dialog.namespace}:${dialog.path}`}
                  bytes={dialog.bytes}
                  {...(dialog.size === undefined ? {} : { size: dialog.size })}
                  {...(dialog.title === undefined ? {} : { title: dialog.title })}
                  {...(dialog.mcmeta === undefined ? {} : { mcmeta: dialog.mcmeta })}
                  isNew={dialog.bytes === null || dialog.isNew === true}
                  onSave={async (bytes, mcmeta) => {
                    const override = dialog.namespace === 'minecraft';
                    if (dialog.bytes === null || dialog.isNew === true) {
                      await addNewTexture(dialog.namespace, dialog.path, bytes, mcmeta);
                    } else {
                      const change = pictureChange(
                        project,
                        dialog.namespace,
                        dialog.path,
                        bytes,
                        mcmeta,
                      );
                      await session.applyChangeset(change.items, `Paint ${dialog.path}`, {
                        writes: change.writes,
                      });
                    }
                    setAssetRevision((revision) => revision + 1);
                    setMessage({
                      kind: 'info',
                      text: override
                        ? `Saved your ${dialog.path}: the game shows it in place of its own once the resource pack is on. Undo takes it back.`
                        : dialog.bytes === null || dialog.isNew === true
                          ? `Added ${dialog.namespace}:${dialog.path}. Undo removes it.`
                          : `Painted ${dialog.path}. Undo restores the old picture.`,
                    });
                  }}
                  onClose={() => setDialog(null)}
                />
              )}
              {dialog?.type === 'minecraft-files' && (
                <Suspense fallback={null}>
                  <MinecraftFilesDialog
                    minecraft={bridge.minecraft}
                    session={session}
                    target={target}
                    project={project}
                    namespace={ownNamespace}
                    vanilla={vanilla}
                    projectRoot={snapshot.root}
                    request={dialog.request}
                    retry={minecraft.status}
                    assetsChanged={() => setAssetRevision((revision) => revision + 1)}
                    paint={(request) => setDialog({ type: 'paint', ...request })}
                    openSetUp={openSetUp}
                    onClose={() =>
                      setDialog((current) => (current?.type === 'minecraft-files' ? null : current))
                    }
                  />
                </Suspense>
              )}
              {dialog?.type === 'wishlist' && project !== null && (
                <WishlistDialog
                  projectName={project.name}
                  load={() => session.readWishlist()}
                  save={(entries) => session.writeWishlist(entries)}
                  copy={(text) => navigator.clipboard.writeText(text)}
                  onClose={() => setDialog(null)}
                />
              )}
              {dialog?.type === 'picture' && (
                <Suspense fallback={null}>
                  <PictureToTextureDialog
                    namespace={dialog.namespace}
                    existing={
                      project?.namespaces
                        .find((entry) => entry.name === dialog.namespace)
                        ?.assets.map((asset) => asset.path) ?? []
                    }
                    pickPictures={async () => {
                      const files = await bridge.dialogs.pickFiles({
                        title: 'Choose pictures',
                        filters: [
                          {
                            name: 'Pictures',
                            extensions: ['png', 'jpg', 'jpeg', 'gif', 'bmp', 'webp'],
                          },
                        ],
                      });
                      return files.map((file) => ({ name: file.name, data: file.data }));
                    }}
                    {...(dialog.pictures === undefined ? {} : { initialPictures: dialog.pictures })}
                    onAdd={async ({ path, bytes }) => {
                      await addNewTexture(dialog.namespace, path, bytes);
                      setMessage({
                        kind: 'info',
                        text: `Added ${dialog.namespace}:${path}. Undo removes it.`,
                      });
                    }}
                    onPaint={({ path, bytes, kind }) =>
                      setDialog({
                        type: 'paint',
                        namespace: dialog.namespace,
                        path,
                        bytes,
                        size: { width: kind.width, height: kind.height },
                        isNew: true,
                      })
                    }
                    onClose={() => setDialog(null)}
                  />
                </Suspense>
              )}
              {dialog?.type === 'new-texture' && (
                <NewTextureDialog
                  namespace={dialog.namespace}
                  existing={
                    project?.namespaces
                      .find((entry) => entry.name === dialog.namespace)
                      ?.assets.map((asset) => asset.path) ?? []
                  }
                  onPaint={({ kind, path, bytes, mcmeta }) =>
                    setDialog({
                      type: 'paint',
                      namespace: dialog.namespace,
                      path,
                      bytes: bytes ?? null,
                      size: { width: kind.width, height: kind.height },
                      isNew: true,
                      ...(mcmeta === undefined ? {} : { mcmeta }),
                    })
                  }
                  onClose={() => setDialog(null)}
                />
              )}
              {dialog?.type === 'ai-start' && (
                <AiStartDialog
                  keySet={aiKeySet}
                  ai={bridge.ai}
                  model={aiModel}
                  parent={dialog.parent ?? null}
                  {...(dialog.draft === undefined
                    ? {}
                    : {
                        initialText: dialog.draft.text,
                        contextLabel: dialog.draft.context?.label ?? null,
                      })}
                  onStart={(description, pictures, folder) =>
                    startWithAi(description, pictures, folder, dialog.draft?.context?.block)
                  }
                  onKeyReady={() => void aiController?.refreshKey()}
                  onClose={() => setDialog(null)}
                />
              )}
              {dialog?.type === 'welcome' && (
                <WelcomeDialog
                  hasProject={project !== null}
                  onSettings={handlers.settings}
                  onNewProject={() => {
                    setDialog(null);
                    handlers.new();
                  }}
                  onCreator={handlers.creator}
                  {...(aiController === null ? {} : { onBuildWithAi: buildWithAi })}
                  onClose={() => setDialog(null)}
                />
              )}
              {dialog?.type === 'whats-new' && (
                <WhatsNewDialog
                  version={dialog.version}
                  notes={dialog.notes}
                  onClose={() => setDialog(null)}
                />
              )}
              {dialog?.type === 'import' && project !== null && (
                <ImportAssetsDialog
                  namespaces={namespaces}
                  initialNamespace={dialog.namespace}
                  onImport={importAssets}
                  onCancel={() => setDialog(null)}
                />
              )}
              {dialog?.type === 'copy-building' && bridge.copyBuilding && (
                <Suspense fallback={null}>
                  <CopyBuildingHost
                    session={session}
                    platform={bridge.copyBuilding}
                    start={dialog.start}
                    onClose={() => setDialog(null)}
                  />
                </Suspense>
              )}
              {dialog?.type === 'convert-world' && bridge.convertWorld && (
                <Suspense fallback={null}>
                  <ConvertWorldDialog
                    platform={bridge.convertWorld}
                    copyBuilding={bridge.copyBuilding}
                    session={session}
                    onClose={() => setDialog(null)}
                  />
                </Suspense>
              )}
              {templateOf !== null && project !== null && (
                <Suspense fallback={null}>
                  <SaveTemplateDialog
                    project={project}
                    chosen={templateOf}
                    session={session}
                    bridge={bridge}
                    plugins={searchPlugins}
                    references={async (inMemory) =>
                      buildSessionReferenceIndex(
                        inMemory,
                        session.registry,
                        await session.schemas(),
                      ).all()
                    }
                    vanillaAssets={vanilla}
                    onSetup={openSetUp}
                    onClose={() => setTemplateOf(null)}
                  />
                </Suspense>
              )}
              {templateStart && bridge.templates && (
                <Suspense fallback={null}>
                  <OpenTemplateCard
                    platform={bridge.templates}
                    start={templateStart}
                    onClose={() => setTemplateStart(null)}
                  />
                </Suspense>
              )}
              {dialog?.type === 'bring-in' && bridge.bringIn && (
                <Suspense fallback={null}>
                  <BringInHost
                    session={session}
                    bridge={{ ...bridge, bringIn: bridge.bringIn }}
                    start={dialog.start}
                    loadSchemas={(wanted, idsFor) =>
                      loadSchemaContext(bridge, wanted, session.registry, undefined, idsFor)
                    }
                    nameError={modNameError}
                    onClose={() => setDialog(null)}
                  />
                </Suspense>
              )}
              {dialog?.type === 'import-files' && project !== null && (
                <ImportFilesDialog
                  title={
                    dialog.mode === 'blockbench' ? 'Import Blockbench model' : 'Import structure'
                  }
                  namespaces={namespaces}
                  importers={importersFor(dialog.mode).map((entry) => entry.importer)}
                  summary={dialog.mode === 'blockbench' ? BLOCKBENCH_IMPORT_SUMMARY : undefined}
                  note={dialog.mode === 'blockbench' ? BLOCKBENCH_IMPORT_NOTE : undefined}
                  onImport={(namespace) => importFiles(namespace, dialog.mode)}
                  onCancel={() => setDialog(null)}
                  {...(dialog.testWorlds === true ? { initialTab: 'test-worlds' as const } : {})}
                  testWorlds={
                    dialog.mode === 'structure' && bridge.maps !== undefined && target !== null
                      ? testWorldBuilds(bridge.maps, target.id)
                      : undefined
                  }
                />
              )}
              {dialog?.type === 'remove-asset' && (
                <ConfirmDialog
                  title="Remove asset"
                  message={`Remove ${dialog.namespace}:${dialog.path}? Undo brings it back.`}
                  confirmLabel="Remove"
                  onCancel={() => setDialog(null)}
                  onConfirm={() => {
                    const { namespace, path } = dialog;
                    setDialog(null);
                    session.removeAsset(namespace, path).then(
                      () => setMessage({ kind: 'info', text: `Removed ${namespace}:${path}.` }),
                      (error: unknown) =>
                        setMessage({ kind: 'error', text: `Remove asset: ${messageOf(error)}` }),
                    );
                  }}
                />
              )}
              {dialog?.type === 'new-mod' && (
                <NewModDialog
                  parent={dialog.parent}
                  {...(dialog.name === undefined ? {} : { initialName: dialog.name })}
                  onChangeFolder={() =>
                    bridge.dialogs.pickDirectory({ title: 'Choose where your mods are saved' })
                  }
                  {...(dialog.search === undefined &&
                  dialog.afterwards === undefined &&
                  dialog.surpriseIdea === undefined
                    ? {
                        onChooseFolder: () => {
                          setDialog(null);
                          void openWith('New project', () => session.newProject());
                        },
                      }
                    : {})}
                  onCancel={() => {
                    setDialog(null);
                    dialog.search?.resolve(false);
                  }}
                  loaderFacts={session.availableTargets.find(
                    (target) => target.id === session.defaultTargetId,
                  )}
                  onCreate={async (folder, _name, loaders) => {
                    const search = dialog.search;
                    const outcome = await session.newProject({
                      ...(search === undefined ? { folder } : search.options(folder)),
                      ...(loaders === undefined ? {} : { loaders }),
                    });
                    if (outcome.ok) {
                      const afterwards = dialog.afterwards;
                      const surpriseIdea = dialog.surpriseIdea;
                      setDialog(null);
                      await openWith('New mod', async () => outcome);
                      if (afterwards !== undefined) setPendingTile(afterwards);
                      if (surpriseIdea !== undefined) void makeIdeaIn(surpriseIdea);
                      search?.resolve(true);
                      return null;
                    }
                    if ('cancelled' in outcome) return null;
                    return outcome.reason;
                  }}
                />
              )}
              {dialog?.type === 'game-name' && (
                <Suspense fallback={null}>
                  <GameNameDialog
                    typeTitle={
                      session.library.starters.find((entry) => entry.id === dialog.starterId)
                        ?.title ?? 'a game'
                    }
                    parameter={(() => {
                      const starter = session.library.starters.find(
                        (entry) => entry.id === dialog.starterId,
                      );
                      return starter === undefined ? undefined : gameNameParameter(starter);
                    })()}
                    starter={session.library.starters.find(
                      (entry) => entry.id === dialog.starterId,
                    )}
                    onCancel={() => setDialog(null)}
                    onSubmit={(name, answers) => addGameType(dialog.starterId, name, answers)}
                  />
                </Suspense>
              )}
              {dialog?.type === 'rename-thing' && (
                <RenameThingDialog
                  name={dialog.name}
                  onCancel={() => setDialog(null)}
                  onSubmit={(name) => {
                    setDialog(null);
                    run('Rename', () =>
                      session.setElementValue(
                        dialog.id,
                        '/display_name',
                        name,
                        dialog.kind === undefined ? {} : { kind: dialog.kind },
                      ),
                    );
                  }}
                />
              )}
              {dialog?.type === 'rename' && (
                <RenameElementDialog
                  id={dialog.id}
                  references={dialog.references}
                  {...(dialog.apart === undefined ? {} : { apart: dialog.apart })}
                  warning={(newId) => {
                    const warning = session.renameExportedIdsWarning(dialog.id, newId, dialog.kind);
                    if (warning === null) return null;
                    const element = findProjectElement(project, dialog.id, dialog.kind);
                    const name = element === undefined ? dialog.id : displayNameOf(element);
                    return exportedIdsWarningText('rename', warning, false, name);
                  }}
                  onCancel={() => setDialog(null)}
                  onSubmit={(newId, ticked) => {
                    // Throws on kind rules and a missing namespace; the dialog shows it. For a
                    // shared name, only the ticked function lines are rewritten (ADR 0156 D5).
                    const result =
                      dialog.kind === undefined
                        ? session.renameElement(dialog.id, newId)
                        : session.renameElement(dialog.id, newId, {
                            kind: dialog.kind,
                            textReferences: ticked ?? [],
                          });
                    setDialog(null);
                    if (!result.renamed) {
                      setRightDock('problems');
                      setMessage({
                        kind: 'error',
                        text: `Cannot rename ${dialog.id} to ${newId}: that id is taken (see Problems).`,
                      });
                      return;
                    }
                    select(dialog.kind === undefined ? newId : { id: newId, kind: dialog.kind });
                    const count = result.references;
                    const text = `Renamed ${dialog.id} to ${newId}; ${count} reference${count === 1 ? '' : 's'} rewritten.`;
                    setMessage({ kind: 'info', text });
                    // The places inside scripts and NBT text it left (ADR 0163 D10), after first paint.
                    void import('./components/rename-not-changed').then(({ renamedText }) => {
                      const more = renamedText(
                        text,
                        session.snapshot.project,
                        session.references.from,
                        dialog.id,
                        displayNameOf,
                      );
                      if (more !== undefined) setMessage({ kind: 'info', text: more });
                    });
                  }}
                />
              )}
              {dialog?.type === 'usages' && (
                <UsagesDialog
                  id={dialog.id}
                  usages={dialog.usages}
                  onClose={() => setDialog(null)}
                  onNavigate={(reference) => {
                    setDialog(null);
                    navigateTo(
                      reference.fromKind === undefined
                        ? reference.from
                        : { id: reference.from, kind: reference.fromKind },
                      reference.path === '' ? null : reference.path,
                    );
                  }}
                />
              )}
              <WorldPickerDialog
                open={dialog?.type === 'worlds'}
                worlds={dialog?.type === 'worlds' ? dialog.worlds : NO_WORLDS}
                {...(installTarget === null
                  ? {}
                  : { locationName: installTargetName(installTarget) })}
                onClose={() => setDialog(null)}
                onPick={(world) => {
                  setDialog(null);
                  void runPackExport('data', 'install', () => session.installDataPack(world.dir));
                }}
              />
              {dialog?.type === 'plugin-export' &&
                (() => {
                  const exporter = session.pluginExporters.find(
                    (entry) => entry.id === dialog.exporterId,
                  );
                  if (exporter === undefined) return null;
                  return (
                    <PluginExportDialog
                      displayName={exporter.displayName}
                      options={exporter.options ?? []}
                      onClose={() => setDialog(null)}
                      onExport={(values) => {
                        setDialog(null);
                        void runFolderExport(exporter.id, 'file(s)', values);
                      }}
                    />
                  );
                })()}
              {dialog?.type === 'export-map' &&
                project !== null &&
                target !== null &&
                bridge.maps !== undefined && (
                  <Suspense fallback={null}>
                    <ExportMapDialog
                      maps={bridge.maps}
                      target={target}
                      namespace={project.namespaces[0]?.name ?? null}
                      projectName={project.name}
                      build={() => session.buildMapContent()}
                      onDone={(text) => {
                        setDialog(null);
                        setMessage({ kind: 'info', text });
                      }}
                      onClose={() => setDialog(null)}
                    />
                  </Suspense>
                )}
              {dialog?.type === 'bedrock-export' && project !== null && bridge.bedrockExport && (
                <Suspense fallback={null}>
                  <ExportBedrockDialog
                    project={project}
                    session={session}
                    platform={bridge.bedrockExport}
                    problemWords={(problem) =>
                      plainProblem(problem, problemThingName(project, problem)).text
                    }
                    onShowElement={(element) => {
                      setDialog(null);
                      navigateTo({ id: element.id as ResourceLocation, kind: element.kind }, null);
                    }}
                    onClose={() => setDialog(null)}
                  />
                </Suspense>
              )}
              {dialog?.type === 'publish-modrinth' && project !== null && bridge.publish && (
                <Suspense fallback={null}>
                  <PublishToModrinthDialog
                    project={project}
                    session={session}
                    platform={bridge.publish}
                    lower={lowerForTarget}
                    files={bridge.fs}
                    dialogs={bridge.dialogs}
                    {...(dialog.jarOptions === undefined ? {} : { jarOptions: dialog.jarOptions })}
                    onOpenTokenSettings={() => openSettings(undefined, 'modrinth-token')}
                    onClose={() => setDialog(null)}
                  />
                </Suspense>
              )}
              {dialog?.type === 'paper-plugin' && project !== null && (
                <Suspense fallback={null}>
                  <ExportPaperDialog
                    project={project}
                    preview={() => session.paperPluginPreview()}
                    onClose={() => setDialog(null)}
                    onExport={() => {
                      setDialog(null);
                      void runPaperExport();
                    }}
                  />
                </Suspense>
              )}
              {dialog?.type === 'fabric-jar' && (
                <Suspense fallback={null}>
                  <ExportModDialog
                    options={session.fabricJarOptions}
                    project={project}
                    target={target}
                    {...(target === null ? {} : { leftOut: { kinds: session.registry, target } })}
                    hasEntities={
                      project?.namespaces.some((namespace) =>
                        namespace.elements.some((element) => element.kind === 'msm:entity'),
                      ) === true
                    }
                    needsGeckolib={projectNeedsGeckolib(project, target)}
                    onClose={() => setDialog(null)}
                    onExport={(values) => {
                      setDialog(null);
                      void runFabricJarExport(values);
                    }}
                    onExportMod={(values, loaders) => {
                      setDialog(null);
                      void runFabricJarExport(values, false, loaders);
                    }}
                    onCheckOtherVersions={() => setDialog({ type: 'upgrade-target' })}
                    {...(publishToModrinth === undefined
                      ? {}
                      : { onPublish: (values: Record<string, Json>) => publishToModrinth(values) })}
                  />
                </Suspense>
              )}
              {dialog?.type === 'java-project' && (
                <ExportJavaProjectDialog
                  scripts={projectScripts(project).map((script) => script.id)}
                  rules={rulesNotInEject(session.rulesView)}
                  onClose={() => setDialog(null)}
                  onExport={() => {
                    setDialog(null);
                    void runJavaProjectExport();
                  }}
                  onCheckOtherVersions={() => setDialog({ type: 'upgrade-target' })}
                />
              )}
              {dialog?.type === 'test-in-minecraft' && (
                <TestInMinecraftDialog
                  load={loadTestStatus}
                  createInstance={createTestInstance}
                  pickLauncherProgram={pickLauncherProgram}
                  onClose={() => setDialog(null)}
                  onOpenSettings={handlers.settings}
                  onRun={() => {
                    setDialog(null);
                    void runTestInMinecraft();
                  }}
                />
              )}
              {dialog?.type === 'delete-exported' && (
                <ConfirmDialog
                  title={dialog.title}
                  message={dialog.message}
                  confirmLabel={dialog.confirmLabel}
                  // The alert dialog also reports "closed" after a confirm.
                  onCancel={() =>
                    setDialog((current) => (current?.type === 'delete-exported' ? null : current))
                  }
                  onConfirm={() => {
                    setDialog(null);
                    dialog.onConfirm();
                  }}
                />
              )}
              {dialog?.type === 'no-minecraft' && (
                <ConfirmDialog
                  title="Install data pack"
                  message={`${dialog.message} In Settings, choose your Minecraft folder or a Prism Launcher, MultiMC or CurseForge instance.`}
                  confirmLabel="Open Settings"
                  // The alert dialog also reports "closed" after a confirm; it holds nothing to keep.
                  onCancel={() =>
                    setDialog((current) => (current?.type === 'no-minecraft' ? null : current))
                  }
                  onConfirm={() => {
                    setDialog((current) => (current?.type === 'no-minecraft' ? null : current));
                    openSettings();
                  }}
                />
              )}
              <OfferCardHost />
              <CommandPalette
                open={paletteOpen}
                commands={palette}
                onClose={() => setPaletteOpen(false)}
                rank={rankCommands}
              />
              {searchDoor !== null && (
                <DialogRoot
                  open
                  onOpenChange={(open) => {
                    if (!open) closeSearch();
                  }}
                >
                  <Dialog.Portal>
                    <Dialog.Overlay className="fixed inset-0 z-40 bg-black/30" />
                    <DialogContent
                      size="large"
                      aria-describedby={undefined}
                      data-testid="search-dialog"
                      data-door={searchDoor.door}
                      className="fixed top-[6vh] left-1/2 z-50 flex -translate-x-1/2 flex-col overflow-auto rounded-md border border-border bg-panel p-3 text-text shadow-lg"
                      onCloseAutoFocus={(event) => {
                        // Focus goes back where it was when the search opened (ADR 0124 D11),
                        // unless a result's action already moved it into what it opened (the
                        // mod's name, the Creator): taking it back would leave that dialog
                        // without the focus, and Enter would reopen the search.
                        event.preventDefault();
                        const back = searchReturn.current;
                        searchReturn.current = null;
                        const active = document.activeElement;
                        const moved =
                          active instanceof HTMLElement &&
                          active !== document.body &&
                          active.closest('[data-testid="search-dialog"]') === null;
                        if (back?.isConnected === true && !moved) back.focus();
                      }}
                    >
                      <Dialog.Title className="sr-only">{searchText.fieldLabel}</Dialog.Title>
                      <Suspense
                        fallback={
                          <p className="text-muted text-sm" data-testid="search-loading">
                            {searchText.searching}
                          </p>
                        }
                      >
                        <SearchPanel
                          query={querySearch}
                          door={searchDoor.door}
                          initialText={searchDoor.text}
                          hasMod={project !== null}
                          onAction={onSearchAction}
                          preview={searchPreview}
                          onClose={closeSearch}
                          onWishlist={onSearchWish}
                          {...(aiController !== null && aiKeySet ? { onAskAi: onSearchAskAi } : {})}
                          {...(searchAiLine !== null
                            ? { askAiLine: searchAiLine }
                            : aiController !== null && !aiKeySet
                              ? { askAiLine: NO_KEY_LINE }
                              : {})}
                          pluginName={searchPluginName}
                          minecraftNames={cacheReady}
                          canFix={canFixSearch}
                        />
                      </Suspense>
                    </DialogContent>
                  </Dialog.Portal>
                </DialogRoot>
              )}
              {dialog?.type === 'choice' && (
                <ChoiceDialog
                  title={dialog.title}
                  {...(dialog.lead === undefined ? {} : { lead: dialog.lead })}
                  choices={dialog.choices}
                  onPick={(choice) => {
                    setDialog(null);
                    dialog.resolve(choice.id);
                  }}
                  onClose={() => {
                    setDialog(null);
                    dialog.resolve(null);
                  }}
                />
              )}
              {dialog?.type === 'guide' && guidePlatform !== undefined && (
                <Suspense fallback={null}>
                  <GuideDialog
                    guide={guidePlatform}
                    page={dialog.page}
                    anchor={dialog.anchor}
                    onClose={() => setDialog(null)}
                  />
                </Suspense>
              )}
              <CommandPalette
                open={recentPickerOpen}
                commands={recentPicks}
                onClose={() => setRecentPickerOpen(false)}
                title="Open recent project"
                placeholder="Type a project name or folder"
                testId="recent-picker"
                emptyText="No recent projects."
              />
              {/* Last, so it opens over any dialog above, which stays as it was (ADR 0131 D5). */}
              {settings !== null && (
                <Suspense fallback={null}>
                  <SettingsDialog
                    publish={bridge.publish}
                    focus={settings.focus}
                    focusSetting={settings.focusSetting}
                    mcVersion={mcVersion ?? 'unknown'}
                    status={minecraft.status}
                    progress={minecraft.progress}
                    load={loadSettings}
                    save={saveSettings}
                    browse={browseMinecraft}
                    extract={extractAssets}
                    onClose={() => setSettings(null)}
                    onCloseAutoFocus={(event) => {
                      // Back to the control that opened Settings; when that is gone (a picker that
                      // closed itself), to the dialog under it.
                      const back = settingsReturn.current;
                      settingsReturn.current = null;
                      const under = [...document.querySelectorAll<HTMLElement>('[role="dialog"]')]
                        .filter((element) => element.dataset.testid !== 'settings-dialog')
                        .at(-1);
                      const target = back?.isConnected === true ? back : under;
                      if (target === undefined) return;
                      event.preventDefault();
                      target.focus();
                    }}
                    locations={locationList === null ? null : installTargets}
                    selectedId={selectedTargetId}
                    onSelectTarget={(id) => void chooseInstallTarget(id)}
                    targetMissing={minecraft.status?.targetMissing ?? false}
                    jarSource={jarSource}
                    manualRoots={manualRoots}
                    onAddLauncherRoot={addLauncherRoot}
                    onRemoveLauncherRoot={removeLauncherRoot}
                    plugins={pluginStatesWithNotes}
                    onOpenPluginsFolder={bridge.plugins?.openFolder}
                    pluginsPlatform={bridge.plugins}
                    pluginRegistry={pluginRegistry}
                    projectRoot={snapshot.root}
                    ai={bridge.ai}
                    onAiChanged={() => void aiController?.refresh()}
                    aiConversationModel={aiConversationModel}
                    aiPictures={bridge.aiPictures}
                    onAiPicturesChanged={() => aiPicturesHost?.refresh()}
                    worldBackups={bridge.worldBackups}
                    historySession={session}
                  />
                </Suspense>
              )}
              {pluginReview !== null && (
                <Suspense fallback={null}>
                  <ChangeSheet review={pluginReview.review} onDone={pluginReview.done} />
                </Suspense>
              )}
              {pluginQuestion !== null && bridge.plugins?.install !== undefined && (
                <Suspense fallback={null}>
                  <InstallQuestion
                    staged={pluginQuestion}
                    onAdd={async () => {
                      const platform = bridge.plugins;
                      if (platform?.install === undefined) {
                        return { ok: false, code: 'plugin.unavailable', message: '' };
                      }
                      const actions = await import('./components/plugins/plugin-actions');
                      return actions.installStaged(
                        { install: platform.install },
                        pluginRegistry,
                        pluginQuestion,
                      );
                    }}
                    onNotNow={() => {
                      void bridge.plugins?.discardStaged?.(pluginQuestion.stageId);
                      setPluginQuestion(null);
                    }}
                    onAdded={() => {
                      setMessage({
                        kind: 'info',
                        text: `${pluginQuestion.manifest.name} is added and on.`,
                      });
                      setPluginQuestion(null);
                    }}
                  />
                </Suspense>
              )}
            </Toast.Provider>
          </Tooltip.Provider>
        </MinecraftTexturesContext.Provider>
      </AiPicturesContext.Provider>
    </ShellProviders>
  );
}

/**
 * The Bedrock surfaces' chunk (ADR 0160 D3; B1437), loaded when a Bedrock or Both project opens.
 * Declared last, so the chunk's name joins the end of the window's list of lazy chunks.
 */
const loadBedrockSurfaces = (): Promise<BedrockSurfaces> => import('./bedrock-project/StatusCount');
