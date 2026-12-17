/**
 * Registers an `ipcMain.handle` handler for every invoke channel. Requests are validated with
 * the contract's zod schemas before they reach the platform; only frames of windows this app
 * created may call in.
 *
 * @packageDocumentation
 */

import { join } from 'node:path';
import { app, BrowserWindow, type IpcMainInvokeEvent, ipcMain } from 'electron';
import type { z } from 'zod';
import {
  EventChannels,
  type InvokeChannel,
  InvokeChannels,
  type IpcContract,
  type IpcResponse,
  ipcContract,
  type MinecraftProgress,
} from '../shared/ipc-contract';
import type {
  InstancePlanRequest,
  LocalServerRequest,
  PlayInput,
  PlayOutputFile,
  PluginsPlatform,
} from '../shared/platform';
import type { RecoveryNotice } from '../shared/recovery-notice';
import type { TemplatesPlatform } from '../shared/templates';
import type { TogetherPlatform } from '../shared/together';
import type { AiSender, AiService } from './ai/ai-service';
import type { AiPicturesService } from './ai-pictures/ai-pictures-service';
import type { DrawingService } from './drawing';
import { createGuideService, type GuideService, guideDirFor } from './guide';
import type { HistoryService } from './history/service';
import type { BedrockDevService } from './platform/bedrock-dev';
import type { BedrockExportService } from './platform/bedrock-export';
import type { MainPlatform } from './platform/node-platform';
import type { PluginsService } from './platform/plugins';
import type { PublishService } from './platform/publish';
import { readTargetNames } from './platform/vanilla-names';
import type { Updater } from './updater';

/** The updater operations the IPC layer serves. */
export type IpcUpdates = Pick<Updater, 'check' | 'install' | 'status'>;

/** The third-party plugin operations the IPC layer serves (ADR 0035). */
export type IpcPlugins = Pick<PluginsService, 'list' | 'read' | 'openFolder'> & {
  /** B870: the crash recovery's notice for the reloaded page, once (`crash-recovery.ts`). */
  recoveryNotice?(): RecoveryNotice | null;
} & Partial<
    Omit<
      Required<PluginsPlatform>,
      'list' | 'read' | 'openFolder' | 'pathForFile' | 'started' | 'onDevChange'
    >
  >;

/** The AI helper operations the IPC layer serves (ADR 0041 D3). */
export type IpcAi = Pick<
  AiService,
  | 'keyStatus'
  | 'setKey'
  | 'clearKey'
  | 'testKey'
  | 'start'
  | 'cancel'
  | 'toolResult'
  | 'newConversation'
  | 'dropConversation'
>;

/** The AI pictures operations the IPC layer serves (ADR 0093). */
export type IpcAiPictures = Omit<AiPicturesService, 'active'>;

/** Without AI pictures (older tests): every call fails plainly. */
const NO_AI_PICTURES: IpcAiPictures = {
  status: () => Promise.reject(new Error('AI pictures are not available.')),
  setService: () => Promise.reject(new Error('AI pictures are not available.')),
  setKey: () => Promise.reject(new Error('AI pictures are not available.')),
  clearKey: () => Promise.reject(new Error('AI pictures are not available.')),
  testKey: () => Promise.reject(new Error('AI pictures are not available.')),
  generate: () => Promise.reject(new Error('AI pictures are not available.')),
  cost: () => Promise.reject(new Error('AI pictures are not available.')),
  cancel: async () => {},
};

/** Without a guide (older tests): every call fails plainly. */
const NO_GUIDE: GuideService = {
  index: () => Promise.reject(new Error('The guide is not available.')),
  page: () => Promise.reject(new Error('The guide is not available.')),
};

/** Without software drawing (older tests): off, unknown, and the setting cannot change. */
const NO_DRAWING: DrawingService = {
  status: async () => ({ softwareDrawing: false, drawing: 'unknown' }),
  setSoftwareDrawing: () => Promise.reject(new Error('Software drawing is not available.')),
};

/** Without Publish to Modrinth (older tests): every call fails plainly. */
const NO_PUBLISH = new Proxy({} as PublishService, {
  get: (_target, name) =>
    name === 'onProgress'
      ? () => () => undefined
      : () => Promise.reject(new Error('Publishing is not available.')),
});

/** Without project history (older tests): every call fails plainly. */
const NO_HISTORY = new Proxy({} as HistoryService, {
  get: (_target, name) =>
    name === 'onChanged'
      ? () => () => undefined
      : () => Promise.reject(new Error('History is not available.')),
});

/** Without Export for Bedrock (older tests): every call fails plainly. */
const NO_BEDROCK_EXPORT = new Proxy({} as BedrockExportService, {
  get: () => () => Promise.reject(new Error('Export for Bedrock is not available.')),
});

/** Without Test in Bedrock (older tests): every call fails plainly. */
const NO_BEDROCK_DEV = new Proxy({} as BedrockDevService, {
  get: () => () => Promise.reject(new Error('Test in Bedrock is not available.')),
});

/** Without templates (older tests): every call fails plainly. */
const NO_TEMPLATES = new Proxy({} as TemplatesPlatform, {
  get: () => () => Promise.reject(new Error('Templates are not available.')),
});

/** Without working together (older tests): every call fails plainly. */
const NO_TOGETHER = new Proxy({} as TogetherPlatform, {
  get: () => () => Promise.reject(new Error('Working together is not available.')),
});

/** Per-call services a handler may use. */
export interface HandlerContext {
  /** Sends extraction progress to the calling renderer. */
  sendProgress(progress: MinecraftProgress): void;
  /** The calling renderer, for AI helper run events. */
  sender: AiSender;
}

/** One handler per channel, taking the validated request. */
export type MainHandlers = {
  [C in InvokeChannel]: (
    request: z.output<IpcContract[C]['request']>,
    context: HandlerContext,
  ) => Promise<IpcResponse<C>>;
};

/** A plugins method main serves, or a rejection naming the missing one (older doubles). */
function need<F extends (...args: never[]) => unknown>(method: F | undefined): F {
  if (method === undefined) {
    return (() =>
      Promise.reject(new Error('plugin.unavailable: not served here.'))) as unknown as F;
  }
  return method;
}

/** Maps every channel to the platform method that serves it. */
export function createIpcHandlers(
  platform: MainPlatform,
  updates: IpcUpdates,
  plugins: IpcPlugins,
  ai: IpcAi,
  aiPictures: IpcAiPictures = NO_AI_PICTURES,
  guide: GuideService = NO_GUIDE,
  drawing: DrawingService = NO_DRAWING,
  publish: PublishService = NO_PUBLISH,
  history: HistoryService = NO_HISTORY,
  bedrockExport: BedrockExportService = NO_BEDROCK_EXPORT,
  bedrockDev: BedrockDevService = NO_BEDROCK_DEV,
  templates: TemplatesPlatform = NO_TEMPLATES,
  together: TogetherPlatform = NO_TOGETHER,
): MainHandlers {
  return {
    [InvokeChannels.projectPickDirectory]: (req) =>
      platform.dialogs.pickDirectory({
        title: req.title,
        ...(req.mustBeEmpty === undefined ? {} : { mustBeEmpty: req.mustBeEmpty }),
        ...(req.purpose === undefined ? {} : { purpose: req.purpose }),
      }),
    [InvokeChannels.projectOpenRoot]: (req) => platform.project.openRoot(req.path),
    [InvokeChannels.projectCreateRoot]: (req) => platform.project.createRoot(req.path),
    [InvokeChannels.projectCloseRoot]: () => platform.project.closeRoot(),
    [InvokeChannels.projectCurrentRoot]: () => platform.project.currentRoot(),
    [InvokeChannels.projectDefaultParent]: () =>
      platform.project.defaultParent?.() ?? Promise.resolve(''),
    [InvokeChannels.projectRecent]: () => platform.project.recent(),
    [InvokeChannels.projectOpenRecent]: (req) => platform.project.openRecent(req.root),
    [InvokeChannels.projectRemoveRecent]: (req) => platform.project.removeRecent(req.root),
    [InvokeChannels.projectRecentSummary]: (req) => platform.project.recentSummary(req.root),
    [InvokeChannels.projectClearRecent]: () => platform.project.clearRecent(),
    [InvokeChannels.fsReadFile]: (req) => platform.fs.readFile(req.path),
    [InvokeChannels.fsWriteFile]: (req) => platform.fs.writeFile(req.path, req.data),
    [InvokeChannels.fsReadDir]: (req) => platform.fs.readDir(req.path),
    [InvokeChannels.fsExists]: (req) => platform.fs.exists(req.path),
    [InvokeChannels.fsMkdirp]: (req) => platform.fs.mkdirp(req.path),
    [InvokeChannels.fsRemove]: (req) => platform.fs.remove(req.path),
    [InvokeChannels.appInfo]: () => platform.app.info(),
    [InvokeChannels.appLaunchNotice]: () => platform.app.launchNotice(),
    // B870: what to tell the user after main started the window's page again (once).
    [InvokeChannels.appRecoveryNotice]: async () => plugins.recoveryNotice?.() ?? null,
    // B1159 (ADR 0147 D15, A14): Draw without the graphics card.
    [InvokeChannels.appDrawing]: () => drawing.status(),
    [InvokeChannels.appSetSoftwareDrawing]: (req) => drawing.setSoftwareDrawing(req.on),
    [InvokeChannels.dialogConfirmDiscard]: (req) => platform.dialogs.confirmDiscard(req.message),
    [InvokeChannels.dialogPickFiles]: (req) => platform.dialogs.pickFiles(req),
    [InvokeChannels.dialogSaveFile]: (req) => platform.dialogs.saveFile(req),
    [InvokeChannels.shellShowItemInFolder]: (req) => platform.shell.showItemInFolder(req.path),
    [InvokeChannels.shellOpenFolder]: async (req) => {
      if (platform.shell.openFolder === undefined)
        throw new Error('Opening a folder is not available.');
      await platform.shell.openFolder(req.path);
    },
    [InvokeChannels.targetsReadVendored]: (req) =>
      platform.targets.readVendored(req.targetId, req.key),
    [InvokeChannels.settingsGet]: () => platform.settings.get(),
    [InvokeChannels.settingsSet]: (req) => platform.settings.set(req),
    [InvokeChannels.minecraftStatus]: (req) => platform.minecraft.status(req.mcVersion),
    [InvokeChannels.minecraftListLocations]: (req) =>
      platform.minecraft.listLocations(req.mcVersion),
    [InvokeChannels.minecraftExtract]: (req, context) =>
      platform.minecraft.extract(req.mcVersion, context.sendProgress),
    [InvokeChannels.minecraftReadAsset]: (req) =>
      platform.minecraft.readAsset(req.mcVersion, req.path),
    [InvokeChannels.minecraftListAssets]: (req) =>
      platform.minecraft.listAssets(req.mcVersion, req.prefix),
    [InvokeChannels.minecraftWorldgenFiles]: (req) =>
      platform.minecraft.readWorldgenFiles(req.mcVersion),
    [InvokeChannels.minecraftDataFiles]: (req) =>
      platform.minecraft.readDataFiles(req.mcVersion, req.folders),
    [InvokeChannels.minecraftNames]: (req) =>
      readTargetNames((mcVersion) => platform.minecraft.readLangNames(mcVersion), req.targetId),
    [InvokeChannels.minecraftAssetObject]: (req) =>
      platform.minecraft.readAssetObject(req.mcVersion, req.key),
    [InvokeChannels.minecraftStructureTemplates]: (req) =>
      platform.minecraft.readStructureTemplates(req.mcVersion, req.ids),
    // ADR 0150 D2 (B1221): Minecraft's own files, read from the user's game when asked.
    [InvokeChannels.minecraftListFiles]: (req) =>
      platform.minecraft.listMinecraftFiles(req.mcVersion),
    [InvokeChannels.minecraftReadFile]: (req) =>
      platform.minecraft.readMinecraftFile(req.mcVersion, req.path),
    [InvokeChannels.minecraftReadFiles]: (req) =>
      platform.minecraft.readMinecraftFiles(req.mcVersion, req.paths),
    [InvokeChannels.minecraftInstallResourcePack]: (req) =>
      platform.minecraft.installResourcePack(req.fileName, req.data),
    [InvokeChannels.minecraftListWorlds]: () => platform.minecraft.listWorlds(),
    [InvokeChannels.minecraftInstallDataPack]: (req) =>
      platform.minecraft.installDataPack(req.worldDir, req.fileName, req.data),
    [InvokeChannels.mcfunctionCheck]: (req) =>
      platform.mcfunction.check(req.targetId, req.source, req.options),
    [InvokeChannels.mcfunctionComplete]: (req) =>
      platform.mcfunction.complete(
        req.targetId,
        req.source,
        req.offset,
        req.options.limit === undefined
          ? { uri: req.options.uri, projectIds: req.options.projectIds }
          : { uri: req.options.uri, projectIds: req.options.projectIds, limit: req.options.limit },
      ),
    [InvokeChannels.exportsPickFolder]: (req) => platform.exports.pickFolder(req.title),
    [InvokeChannels.exportsWriteFiles]: (req) => platform.exports.writeFiles(req.folder, req.files),
    [InvokeChannels.exportsRuntimeJar]: (req) => platform.exports.runtimeJar(req.targetId),
    [InvokeChannels.exportsPaperRuntimeJar]: (req) =>
      platform.exports.paperRuntimeJar === undefined
        ? Promise.resolve(null)
        : platform.exports.paperRuntimeJar(req.targetId),
    [InvokeChannels.exportsPaperRhinoJar]: (req) =>
      platform.exports.paperRhinoJar === undefined
        ? Promise.resolve(null)
        : platform.exports.paperRhinoJar(req.targetId),
    [InvokeChannels.exportsGeckolibJar]: (req) => platform.exports.geckolibJar(req.targetId),
    [InvokeChannels.exportsNeoForgeRuntimeJar]: (req) =>
      platform.exports.neoforgeRuntimeJar === undefined
        ? Promise.resolve(null)
        : platform.exports.neoforgeRuntimeJar(req.targetId),
    [InvokeChannels.exportsNeoForgeGeckolibJar]: (req) =>
      platform.exports.neoforgeGeckolibJar === undefined
        ? Promise.resolve(null)
        : platform.exports.neoforgeGeckolibJar(req.targetId),
    [InvokeChannels.exportsWriteTree]: (req) => platform.exports.writeTree(req.folder, req.files),
    [InvokeChannels.exportsGradleWrapper]: () => platform.exports.gradleWrapper(),
    [InvokeChannels.exportsScanJavaProject]: (req) =>
      platform.exports.scanJavaProject === undefined
        ? Promise.resolve(null)
        : platform.exports.scanJavaProject(req.title),
    [InvokeChannels.scriptingTranspile]: (req) =>
      platform.scripting.transpile(req.source, req.name),
    [InvokeChannels.scriptingCheck]: (req) =>
      platform.scripting.check(req.source, req.name, req.typings),
    [InvokeChannels.testInMinecraftStatus]: (req) =>
      platform.testInMinecraft.status(req.targetId, req.loader),
    [InvokeChannels.testInMinecraftCreateInstance]: (req) =>
      platform.testInMinecraft.createInstance(req.targetId, req.loader),
    [InvokeChannels.testInMinecraftRun]: (req) =>
      platform.testInMinecraft.run(req.targetId, req.modId, req.data, req.changed, req.loader),
    [InvokeChannels.testInMinecraftRunModpack]: (req) =>
      platform.testInMinecraft.runModpack(
        req.targetId,
        req.jars,
        req.mods,
        req.name,
        req.kept,
        req.loader === undefined
          ? undefined
          : {
              loader: req.loader,
              ...(req.neoforge === undefined ? {} : { neoforge: req.neoforge }),
            },
      ),
    [InvokeChannels.modpacksList]: () => platform.modpacks.list(),
    [InvokeChannels.modpacksCreate]: (req) => platform.modpacks.create(req.name, req.targetId),
    [InvokeChannels.modpacksAddExisting]: () => platform.modpacks.addExisting(),
    [InvokeChannels.modpacksForget]: async (req) => {
      await platform.modpacks.forget(req.root);
      return undefined;
    },
    [InvokeChannels.modpacksRead]: (req) => platform.modpacks.read(req.root),
    [InvokeChannels.modpacksWrite]: (req) => {
      const { summary, ...modpack } = req.modpack;
      return platform.modpacks.write(
        req.root,
        summary === undefined ? modpack : { ...modpack, summary },
      );
    },
    [InvokeChannels.modpacksAddProject]: (req) =>
      platform.modpacks.addProject(req.root, req.projectRoot),
    [InvokeChannels.modpacksReadProject]: (req) =>
      platform.modpacks.readProject(req.root, req.path),
    [InvokeChannels.modpacksMemberSummary]: (req) =>
      platform.modpacks.memberSummary(req.root, req.path),
    [InvokeChannels.modpacksLookupMod]: (req) =>
      platform.modpacks.lookupMod(req.input, req.gameVersion, req.loader),
    [InvokeChannels.modpacksCheckMods]: (req) =>
      platform.modpacks.checkMods(req.sha1s, req.gameVersion, req.loader),
    // ADR 0151 R3 (B1343): Bring in a modpack….
    [InvokeChannels.modpacksFindMods]: (req) => platform.modpacks.findMods(req.sha512s),
    [InvokeChannels.modpacksDownloadFiles]: (req) => platform.modpacks.downloadFiles(req.files),
    [InvokeChannels.modpacksBringIn]: (req) => {
      const { summary, ...rest } = req;
      return platform.modpacks.bringIn(summary === undefined ? rest : { ...rest, summary });
    },
    [InvokeChannels.modpacksReadKept]: (req) => platform.modpacks.readKept(req.root, req.files),
    [InvokeChannels.testInMinecraftPickLauncherProgram]: (req) =>
      platform.testInMinecraft.pickLauncherProgram(req.launcher),
    [InvokeChannels.thumbnailsGet]: (req) => platform.thumbnails.get(req.assetPath, req.size),
    [InvokeChannels.updatesCheck]: () => updates.check(),
    [InvokeChannels.updatesInstall]: () => updates.install(),
    [InvokeChannels.updatesCurrent]: async () => updates.status,
    [InvokeChannels.pluginsList]: () => plugins.list(),
    [InvokeChannels.pluginsRead]: (req) => plugins.read(req.id),
    [InvokeChannels.pluginsOpenFolder]: () => plugins.openFolder(),
    // B843 (ADR 0137 D4, D6, D8): packages, switches, safe mode and the broker.
    [InvokeChannels.pluginsState]: () => need(plugins.state)(),
    [InvokeChannels.pluginsSafeMode]: () => need(plugins.safeMode)(),
    [InvokeChannels.pluginsLeaveSafeMode]: () => need(plugins.leaveSafeMode)(),
    [InvokeChannels.pluginsPickPackage]: () => need(plugins.pickPackage)(),
    [InvokeChannels.pluginsStagePackage]: (req) => need(plugins.stagePackage)(req.path),
    [InvokeChannels.pluginsDiscardStaged]: (req) => need(plugins.discardStaged)(req.stageId),
    [InvokeChannels.pluginsInstall]: (req) => need(plugins.install)(req.stageId),
    [InvokeChannels.pluginsRemove]: (req) => need(plugins.remove)(req.id),
    [InvokeChannels.pluginsRestorePrevious]: (req) => need(plugins.restorePrevious)(req.id),
    [InvokeChannels.pluginsSetEnabled]: (req) => need(plugins.setEnabled)(req.id, req.enabled),
    [InvokeChannels.pluginsSetAllOff]: (req) => need(plugins.setAllOff)(req.off),
    [InvokeChannels.pluginsSetOffForProject]: (req) =>
      need(plugins.setOffForProject)(req.id, req.root, req.off),
    // B859: dev mode (ADR 0137 D11).
    [InvokeChannels.pluginsDevList]: () => need(plugins.devList)(),
    [InvokeChannels.pluginsDevAdd]: () => need(plugins.devAdd)(),
    [InvokeChannels.pluginsDevAnswer]: (req) =>
      need(plugins.devAnswer)(req.id, req.permissions, req.agreed),
    [InvokeChannels.pluginsDevRemove]: (req) => need(plugins.devRemove)(req.id),
    [InvokeChannels.pluginsFetch]: (req) => {
      const { url, method, headers, body } = req.request;
      return need(plugins.fetch)(req.pluginId, {
        url,
        ...(method === undefined ? {} : { method }),
        ...(headers === undefined ? {} : { headers }),
        ...(body === undefined ? {} : { body }),
      });
    },
    // B858 (ADR 0137 D8, D9): the catalogue, links, updates and recall.
    [InvokeChannels.pluginsCatalogue]: (req) => need(plugins.catalogue)(req.refresh),
    [InvokeChannels.pluginsCataloguePicture]: (req) =>
      need(plugins.cataloguePicture)(req.id, req.path),
    [InvokeChannels.pluginsStageFromCatalogue]: (req) =>
      need(plugins.stageFromCatalogue)(req.id, req.version),
    [InvokeChannels.pluginsStageFromLink]: (req) => need(plugins.stageFromLink)(req.url),
    [InvokeChannels.pluginsSetLookForUpdates]: (req) => need(plugins.setLookForUpdates)(req.on),
    [InvokeChannels.aiKeyStatus]: () => ai.keyStatus(),
    [InvokeChannels.aiSetKey]: (req) => ai.setKey(req.key),
    [InvokeChannels.aiClearKey]: () => ai.clearKey(),
    [InvokeChannels.aiTestKey]: () => ai.testKey(),
    [InvokeChannels.aiStart]: (req, context) =>
      ai.start(
        {
          runId: req.runId,
          conversationId: req.conversationId,
          mode: req.mode,
          text: req.text,
          contextBlocks: req.contextBlocks,
          ...(req.limits === undefined ? {} : { limits: req.limits }),
          // Pictures, plugins' skills and a photo run's plan tool: dropped here before B1131.
          ...(req.images === undefined ? {} : { images: req.images }),
          ...(req.pluginTools === undefined ? {} : { pluginTools: req.pluginTools }),
          ...(req.photoRun === true ? { photoRun: true } : {}),
        },
        context.sender,
      ),
    [InvokeChannels.aiCancel]: (req) => ai.cancel(req.runId),
    [InvokeChannels.aiToolResult]: (req) =>
      ai.toolResult(req.runId, {
        requestId: req.requestId,
        content: req.content,
        isError: req.isError,
      }),
    [InvokeChannels.aiNewConversation]: (req) => ai.newConversation(req.conversationId),
    [InvokeChannels.aiDropConversation]: (req) => ai.dropConversation(req.conversationId),
    [InvokeChannels.aiPicturesStatus]: () => aiPictures.status(),
    [InvokeChannels.aiPicturesSetService]: (req) => aiPictures.setService(req.service),
    [InvokeChannels.aiPicturesSetKey]: (req) => aiPictures.setKey(req.service, req.key),
    [InvokeChannels.aiPicturesClearKey]: (req) => aiPictures.clearKey(req.service),
    [InvokeChannels.aiPicturesTestKey]: (req) => aiPictures.testKey(req.service),
    [InvokeChannels.aiPicturesGenerate]: (req) => aiPictures.generate(req),
    [InvokeChannels.aiPicturesCancel]: (req) => aiPictures.cancel(req.requestId),
    [InvokeChannels.aiPicturesCost]: (req) => aiPictures.cost(req),
    [InvokeChannels.tryItListWorlds]: () => platform.tryItWorlds.listWorlds(),
    [InvokeChannels.tryItReadArea]: (req) =>
      platform.tryItWorlds.readArea({
        worldId: req.worldId,
        centre: req.centre,
        ...(req.dimension === undefined ? {} : { dimension: req.dimension }),
      }),
    [InvokeChannels.copyBuildingReadFile]: (req) => platform.copyBuilding.readFile(req),
    [InvokeChannels.copyBuildingListWorldBox]: (req) => platform.copyBuilding.listWorldBox(req),
    [InvokeChannels.copyBuildingReadWorldBox]: (req) => platform.copyBuilding.readWorldBox(req),
    [InvokeChannels.copyBuildingReadHeights]: (req) => platform.copyBuilding.readHeights(req),
    [InvokeChannels.copyBuildingVoxelise]: (req) => platform.copyBuilding.voxelise(req),
    [InvokeChannels.copyBuildingBuildPlan]: (req) => platform.copyBuilding.buildPlan(req),
    [InvokeChannels.copyBuildingBlockColours]: (req) => platform.copyBuilding.blockColours(req),
    [InvokeChannels.copyBuildingMesh]: (req) => platform.copyBuilding.mesh(req),
    [InvokeChannels.copyBuildingMakePieces]: (req) => platform.copyBuilding.makePieces(req),
    [InvokeChannels.copyBuildingPlaceInSave]: (req) => platform.copyBuilding.placeInSave(req),
    [InvokeChannels.copyBuildingTakeBackOut]: (req) => platform.copyBuilding.takeBackOut(req),
    [InvokeChannels.copyBuildingInstallForGame]: (req) => platform.copyBuilding.installForGame(req),
    [InvokeChannels.copyBuildingExportMcstructure]: (req) =>
      platform.copyBuilding.exportMcstructure(req),
    [InvokeChannels.copyBuildingCancel]: (req) => platform.copyBuilding.cancel(req),
    [InvokeChannels.convertWorldListSources]: (req) => platform.convertWorld.listSources(req),
    [InvokeChannels.convertWorldPlan]: (req) => platform.convertWorld.plan(req),
    [InvokeChannels.convertWorldStart]: (req) => platform.convertWorld.start(req),
    [InvokeChannels.convertWorldProgress]: (req) => platform.convertWorld.progress(req),
    [InvokeChannels.convertWorldCancel]: (req) => platform.convertWorld.cancel(req),
    [InvokeChannels.convertWorldReport]: (req) => platform.convertWorld.report(req),
    [InvokeChannels.convertWorldOpenResult]: (req) => platform.convertWorld.openResult(req),
    // ADR 0151 (B1240): Bring in a pack or mod; the files are read in the pack reader process.
    [InvokeChannels.bringInOpen]: (req) => platform.bringIn.open(req),
    [InvokeChannels.bringInRead]: (req) => platform.bringIn.read(req),
    [InvokeChannels.bringInClose]: (req) => platform.bringIn.close(req),
    [InvokeChannels.bringInWriteProject]: (req) => platform.bringIn.writeProject(req),
    [InvokeChannels.bringInGameSources]: () => platform.bringIn.gameSources(),
    [InvokeChannels.bringInRegistered]: (req) => platform.bringIn.registered(req),
    // ADR 0151 R2 (B1258): the changed copy of a mod's jar, written in the pack reader process.
    [InvokeChannels.changedJarMake]: (req) => platform.bringIn.makeChangedJar(req),
    [InvokeChannels.changedJarFolders]: () => platform.bringIn.changedJarFolders(),
    [InvokeChannels.changedJarPutInGame]: (req) => platform.bringIn.putChangedJarInGame(req),
    [InvokeChannels.changedJarPlaced]: (req) => platform.bringIn.changedJarPlaced(req),
    [InvokeChannels.changedJarPutBack]: (req) => platform.bringIn.putOriginalBack(req),
    [InvokeChannels.changedJarSave]: (req) => platform.bringIn.saveChangedJar(req),
    [InvokeChannels.onlinePacksSearch]: (req) => platform.onlinePacks.search(req),
    [InvokeChannels.onlinePacksProject]: (req) => platform.onlinePacks.project(req),
    [InvokeChannels.onlinePacksVersions]: (req) => platform.onlinePacks.versions(req),
    [InvokeChannels.onlinePacksDownload]: (req) => platform.onlinePacks.download(req),
    [InvokeChannels.onlinePacksByHash]: (req) => platform.onlinePacks.byHash(req),
    // ADR 0152 (B1263): the token stays in main; each call is a button the user pressed.
    [InvokeChannels.publishTokenStatus]: () => publish.tokenStatus(),
    [InvokeChannels.publishSetToken]: (req) => publish.setToken({ token: req.token }),
    [InvokeChannels.publishClearToken]: () => publish.clearToken(),
    [InvokeChannels.publishCheckToken]: () => publish.checkToken(),
    [InvokeChannels.publishFindProject]: (req) => publish.findProject({ idOrSlug: req.idOrSlug }),
    [InvokeChannels.publishSlugFree]: (req) => publish.slugFree({ slug: req.slug }),
    [InvokeChannels.publishGameVersions]: () => publish.gameVersions(),
    [InvokeChannels.publishLoaders]: () => publish.loaders(),
    [InvokeChannels.publishCategories]: () => publish.categories(),
    [InvokeChannels.publishDryRun]: (req) => publish.dryRun({ plan: req.plan }),
    [InvokeChannels.publishSend]: (req) => publish.send({ hash: req.hash, files: req.files }),
    [InvokeChannels.publishCancel]: () => publish.cancel(),
    [InvokeChannels.publishScreenshots]: () => publish.screenshots(),
    [InvokeChannels.publishScreenshot]: (req) => publish.screenshot({ fileName: req.fileName }),
    // ADR 0153 (B1276): the open mod's history; main finds the folder itself.
    [InvokeChannels.historyRecord]: (req) => history.record(req),
    [InvokeChannels.historyList]: () => history.list(),
    [InvokeChannels.historyRead]: (req) => history.read(req),
    [InvokeChannels.historyName]: (req) => history.name(req),
    [InvokeChannels.historyDelete]: (req) => history.delete({ id: req.id }),
    [InvokeChannels.historySize]: () => history.size(),
    [InvokeChannels.historyPrune]: (req) => history.prune(req),
    [InvokeChannels.historyGitLog]: (req) => history.gitLog(req),
    [InvokeChannels.historyGitRead]: (req) => history.gitRead(req),
    [InvokeChannels.historySetEnabled]: (req) => history.setEnabled({ enabled: req.enabled }),
    // ADR 0161 D4, D5, D8 (B1456): My templates and the templates catalogue.
    [InvokeChannels.templatesList]: () => templates.list(),
    [InvokeChannels.templatesPicture]: (req) => templates.picture(req),
    [InvokeChannels.templatesRead]: (req) => templates.read(req),
    [InvokeChannels.templatesSave]: (req) =>
      templates.save({
        entries: req.entries,
        ...(req.replace === undefined ? {} : { replace: req.replace }),
      }),
    [InvokeChannels.templatesRemove]: (req) => templates.remove(req),
    [InvokeChannels.templatesSaveAsFile]: (req) => templates.saveAsFile(req),
    [InvokeChannels.templatesShare]: (req) => templates.share(req),
    [InvokeChannels.templatesOpenFile]: (req) =>
      templates.openFile(req.path === undefined ? {} : { path: req.path }),
    [InvokeChannels.templatesOpenedEntries]: (req) => templates.openedEntries(req),
    [InvokeChannels.templatesKeep]: (req) => templates.keep(req),
    [InvokeChannels.templatesCatalogue]: (req) => templates.catalogue(req),
    [InvokeChannels.templatesCataloguePicture]: (req) => templates.cataloguePicture(req),
    [InvokeChannels.templatesFromCatalogue]: (req) => templates.fromCatalogue(req),
    // ADR 0162 (B1475): working together; the password leaves main only in `link`'s answer.
    [InvokeChannels.togetherSettings]: () => together.settings(),
    [InvokeChannels.togetherSetSettings]: (req) => together.setSettings(req),
    [InvokeChannels.togetherSetRelayPassword]: (req) => together.setRelayPassword(req),
    [InvokeChannels.togetherClearRelayPassword]: () => together.clearRelayPassword(),
    [InvokeChannels.togetherBegin]: (req) => together.begin(req),
    [InvokeChannels.togetherLink]: (req) => together.link(req),
    [InvokeChannels.togetherEnd]: (req) => together.end(req),
    [InvokeChannels.togetherFolderCreate]: (req) => together.folderCreate(req),
    [InvokeChannels.togetherFolderWrite]: (req) => together.folderWrite(req),
    [InvokeChannels.togetherFolderOpen]: (req) => together.folderOpen(req),
    [InvokeChannels.togetherBytesBegin]: (req) => together.bytesBegin(req),
    [InvokeChannels.togetherBytesChunk]: (req) => together.bytesChunk(req),
    [InvokeChannels.togetherBytesEnd]: (req) => together.bytesEnd(req),
    [InvokeChannels.togetherBytesAbort]: (req) => together.bytesAbort(req),
    [InvokeChannels.togetherKeepCopy]: (req) => together.keepCopy(req),
    // ADR 0155 D8 (B1311): the assembler runs here; main asks where to save, no path crosses.
    [InvokeChannels.bedrockExportFacts]: (req) => bedrockExport.facts({ targetId: req.targetId }),
    [InvokeChannels.bedrockExportPlan]: (req) => bedrockExport.plan(req),
    [InvokeChannels.bedrockExportBuild]: (req) => bedrockExport.build(req),
    [InvokeChannels.bedrockExportPreviewElement]: (req) => bedrockExport.previewElement(req),
    [InvokeChannels.bedrockExportOpenInMinecraft]: (req) =>
      bedrockExport.openInMinecraft({ exportId: req.exportId }),
    [InvokeChannels.bedrockExportShowInFolder]: (req) =>
      bedrockExport.showInFolder({ exportId: req.exportId }),
    [InvokeChannels.bedrockExportProjectPlan]: (req) => bedrockExport.projectPlan(req),
    // ADR 0160 D5 (B1434): Test in Bedrock; main writes the development packs and world lists.
    [InvokeChannels.bedrockDevStatus]: () => bedrockDev.status(),
    [InvokeChannels.bedrockDevTest]: (req) => bedrockDev.test(req),
    [InvokeChannels.bedrockDevReload]: (req) => bedrockDev.reload(req),
    [InvokeChannels.bedrockDevWorlds]: () => bedrockDev.worlds(),
    [InvokeChannels.bedrockDevPutInWorld]: (req) => bedrockDev.putInWorld(req),
    [InvokeChannels.bedrockDevChooseFolder]: () => bedrockDev.chooseFolder(),
    [InvokeChannels.bedrockDevUseFoundFolder]: () => bedrockDev.useFoundFolder(),
    [InvokeChannels.worldBackupsList]: () => platform.worldBackups.list(),
    [InvokeChannels.worldBackupsRestore]: (req) => platform.worldBackups.restore(req),
    [InvokeChannels.worldBackupsOpenFolder]: () => platform.worldBackups.openFolder(),
    [InvokeChannels.artStyleRead]: () => platform.artStyle.read(),
    [InvokeChannels.artStyleWrite]: async (req) => {
      const result = await platform.artStyle.write(req.text);
      return result.ok ? result : { ok: false, problems: [...result.problems] };
    },
    [InvokeChannels.artStyleForget]: () => platform.artStyle.forget(),
    [InvokeChannels.mapsListWorlds]: (req) => platform.maps.listWorlds(req.targetId),
    [InvokeChannels.mapsExport]: (req) =>
      platform.maps.exportMap({
        targetId: req.targetId,
        sourceId: req.sourceId,
        worldDir: req.worldDir,
        keepPlayerData: req.keepPlayerData,
        mapName: req.mapName,
        dataPack: req.dataPack,
        resourcePack: req.resourcePack,
        mrpack: req.mrpack,
      }),
    [InvokeChannels.mapsListStructureSaves]: (req) =>
      platform.maps.listStructureSaves(req.targetId),
    [InvokeChannels.mapsReadStructureSave]: (req) =>
      platform.maps.readStructureSave(req.targetId, req.world, req.id),
    [InvokeChannels.guideIndex]: () => guide.index(),
    [InvokeChannels.guidePage]: (req) => guide.page(req.page),
    [InvokeChannels.playStatus]: (req) => platform.play.status(req.targetId, req.loader),
    [InvokeChannels.playPlay]: (req) => platform.play.play(playInput(req)),
    [InvokeChannels.playReload]: (req) =>
      platform.play.reload({
        targetId: req.targetId,
        modId: req.modId,
        outputs: req.outputs.map(playOutput),
        ...(req.jar === undefined ? {} : { jar: req.jar }),
        ...(req.names === undefined ? {} : { names: req.names }),
        ...(req.loader === undefined ? {} : { loader: req.loader }),
      }),
    [InvokeChannels.playRestart]: (req) => platform.play.restart(playInput(req)),
    [InvokeChannels.playRunFunction]: ({ loader, ...req }) =>
      platform.play.runFunction({ ...req, ...(loader === undefined ? {} : { loader }) }),
    [InvokeChannels.playMeasure]: ({ loader, ...req }) =>
      platform.play.measure({ ...req, ...(loader === undefined ? {} : { loader }) }),
    [InvokeChannels.playMeasureResult]: (req) =>
      platform.play.measureResult(req.targetId, req.seq, req.loader),
    [InvokeChannels.playNewWorld]: (req) =>
      platform.play.newTestWorld(req.targetId, req.namespace, req.kind ?? 'test', req.loader),
    [InvokeChannels.instancesPlan]: (req) => platform.instances.plan(planRequest(req)),
    [InvokeChannels.instancesEnsure]: (req) =>
      platform.instances.ensure({
        ...planRequest(req),
        jars: req.jars.map((jar) => ({ modId: jar.modId, data: jar.data })),
        ...(req.remember === undefined ? {} : { remember: req.remember }),
      }),
    [InvokeChannels.instancesList]: () => platform.instances.list(),
    [InvokeChannels.instancesRemove]: (req) => platform.instances.remove(req.id),
    [InvokeChannels.instancesShowInFolder]: (req) => platform.instances.showInFolder(req.id),
    [InvokeChannels.instancesLaunch]: (req) => platform.instances.launch(planRequest(req)),
    [InvokeChannels.instancesPlayPlain]: (req) =>
      platform.instances.playPlain({
        targetId: req.targetId,
        project: { ...req.project },
        ...(req.world === undefined ? {} : { world: req.world }),
        ...packsOf(req),
      }),
    [InvokeChannels.instancesOpenMap]: (req) =>
      platform.instances.openMap({
        targetId: req.targetId,
        project: { ...req.project },
        mapName: req.mapName,
        sourceId: req.sourceId,
        worldDir: req.worldDir,
        jars: req.jars.map((jar) => ({ modId: jar.modId, data: jar.data })),
        ...(req.keepPlayerData === undefined ? {} : { keepPlayerData: req.keepPlayerData }),
        ...packsOf(req),
      }),
    [InvokeChannels.instancesCurseForgeProfile]: (req) =>
      platform.instances.curseForgeProfile({
        targetId: req.targetId,
        project: { ...req.project },
        jars: req.jars.map((jar) => ({ modId: jar.modId, data: jar.data })),
      }),
    [InvokeChannels.localServerStatus]: () => platform.localServer.status(),
    [InvokeChannels.localServerPrepare]: (req) => platform.localServer.prepare(serverRequest(req)),
    [InvokeChannels.localServerAcceptEula]: (req) =>
      platform.localServer.acceptEula(req.folder, {
        accepted: req.acceptance.accepted,
        at: req.acceptance.at,
      }),
    [InvokeChannels.localServerStart]: (req) => platform.localServer.start(serverRequest(req)),
    [InvokeChannels.localServerStop]: () => platform.localServer.stop(),
    [InvokeChannels.localServerRestart]: (req) => platform.localServer.restart(serverRequest(req)),
    [InvokeChannels.localServerLog]: (req) => platform.localServer.log(req.since),
  };
}

type InstancePlanIpc = z.output<IpcContract[typeof InvokeChannels.instancesPlan]['request']>;
type LocalServerIpc = z.output<IpcContract[typeof InvokeChannels.localServerStart]['request']>;

/** A validated instance request as the instances service takes it. */
function planRequest(req: InstancePlanIpc): InstancePlanRequest {
  const action = req.action;
  // ADR 0159 D6 (B1414): the test instance on NeoForge.
  const loader =
    (action.kind === 'test' || action.kind === 'game') && action.loader !== undefined
      ? { loader: action.loader }
      : {};
  return {
    targetId: req.targetId,
    action:
      (action.kind === 'test' || action.kind === 'game') && action.join !== undefined
        ? { kind: action.kind, join: { host: action.join.host, port: action.join.port }, ...loader }
        : action.kind === 'test' || action.kind === 'game'
          ? { kind: action.kind, ...loader }
          : action.kind === 'plain' && action.join !== undefined
            ? { kind: 'plain', join: { host: action.join.host, port: action.join.port } }
            : action.kind === 'modpack'
              ? { kind: 'modpack', name: action.name, modIds: [...action.modIds] }
              : action.kind === 'map'
                ? { kind: 'map', name: action.name }
                : { kind: action.kind },
    project: { ...req.project },
  };
}

/** The project's packs a Play without mods or an Open this map carries (B766). */
function packsOf(request: {
  dataPack?: { fileName: string; data: Uint8Array } | undefined;
  resourcePack?: Uint8Array | undefined;
}): {
  dataPack?: { fileName: string; data: Uint8Array };
  resourcePack?: Uint8Array;
} {
  return {
    ...(request.dataPack === undefined
      ? {}
      : { dataPack: { fileName: request.dataPack.fileName, data: request.dataPack.data } }),
    ...(request.resourcePack === undefined ? {} : { resourcePack: request.resourcePack }),
  };
}

/** A validated local server request as the service takes it. */
function serverRequest(req: LocalServerIpc): LocalServerRequest {
  return {
    targetId: req.targetId,
    project: { ...req.project },
    jars: req.jars.map((jar) => ({ modId: jar.modId, data: jar.data })),
    // B789: a Paper server and the game's Paper plugin.
    ...(req.software === undefined ? {} : { software: req.software }),
    ...(req.plugin === undefined
      ? {}
      : { plugin: { fileName: req.plugin.fileName, data: req.plugin.data } }),
  };
}

type PlayRequest = z.output<IpcContract[typeof InvokeChannels.playPlay]['request']>;

/** A validated lowered file as the Play service takes it. */
function playOutput(file: PlayRequest['outputs'][number]): PlayOutputFile {
  return {
    path: file.path,
    contents: file.contents as PlayOutputFile['contents'],
    ...(file.elementId === undefined ? {} : { elementId: file.elementId }),
  };
}

/** A validated Play or Restart request as the Play service takes it. */
function playInput(req: PlayRequest): PlayInput {
  return {
    targetId: req.targetId,
    modId: req.modId,
    jar: req.jar,
    outputs: req.outputs.map(playOutput),
    namespaces: req.namespaces,
    items: req.items.map((item) => ({
      id: item.id,
      ...(item.count === undefined ? {} : { count: item.count }),
    })),
    ...(req.game === undefined ? {} : { game: { ...req.game } }),
    ...(req.addOn === undefined ? {} : { addOn: playAddOnOf(req.addOn) }),
    ...(req.loader === undefined ? {} : { loader: req.loader }),
  };
}

/** A validated add-on's base as the Play service takes it (ADR 0151 D11). */
function playAddOnOf(addOn: NonNullable<PlayRequest['addOn']>): NonNullable<PlayInput['addOn']> {
  return {
    namespaces: [...addOn.namespaces],
    base:
      'modrinth' in addOn.base
        ? { modrinth: { ...addOn.base.modrinth } }
        : { original: { ...addOn.base.original } },
    ...(addOn.changed === undefined ? {} : { changed: { ...addOn.changed } }),
  };
}

/**
 * Pushes Play status changes to every window and polls `status.json` every second while one
 * of the app's windows is focused (ADR 0084 D7). Call once, after `app.whenReady()`.
 */
export function registerPlayEvents(
  play: Pick<MainPlatform['play'], 'onStatus' | 'setPolling'>,
  electronApp: Pick<Electron.App, 'on'>,
): void {
  play.onStatus((status) => {
    for (const window of BrowserWindow.getAllWindows()) {
      if (!window.webContents.isDestroyed()) {
        window.webContents.send(EventChannels.playStatusChanged, status);
      }
    }
  });
  electronApp.on('browser-window-focus', () => play.setPolling(true));
  electronApp.on('browser-window-blur', () => {
    // Blur fires before the next window's focus; poll only while none is focused.
    setTimeout(() => {
      if (BrowserWindow.getFocusedWindow() === null) play.setPolling(false);
    }, 0);
  });
}

/**
 * Pushes local server status changes to every window, and stops the server when the app quits
 * (ADR 0133 D7): the quit waits while the server saves and ends (killed after a time-out), and
 * a process that exits anyway takes the server with it. Call once, after `app.whenReady()`.
 */
export function registerLocalServerEvents(
  localServer: Pick<MainPlatform['localServer'], 'onStatus' | 'isRunning' | 'shutdown' | 'killNow'>,
  electronApp: Pick<Electron.App, 'on' | 'quit'>,
  processLike: Pick<NodeJS.Process, 'on'> = process,
): void {
  localServer.onStatus((status) => {
    for (const window of BrowserWindow.getAllWindows()) {
      if (!window.webContents.isDestroyed()) {
        window.webContents.send(EventChannels.localServerStatusChanged, status);
      }
    }
  });
  let stopping = false;
  electronApp.on('before-quit', (event) => {
    if (!localServer.isRunning()) return;
    event.preventDefault();
    if (stopping) return;
    stopping = true;
    void localServer.shutdown().finally(() => {
      stopping = false;
      electronApp.quit();
    });
  });
  processLike.on('exit', () => localServer.killNow());
}

/**
 * Pushes Convert a world's progress to every window (ADR 0146 D8; the service sends at most
 * ten a second) and stops a running conversion when the app quits. Call once, after
 * `app.whenReady()`.
 */
export function registerConvertWorldEvents(
  convertWorld: Pick<MainPlatform['convertWorld'], 'onProgress' | 'dispose'>,
  electronApp: Pick<Electron.App, 'on'>,
): void {
  convertWorld.onProgress((progress) => {
    for (const window of BrowserWindow.getAllWindows()) {
      if (!window.webContents.isDestroyed()) {
        window.webContents.send(EventChannels.convertWorldProgress, progress);
      }
    }
  });
  electronApp.on('will-quit', () => convertWorld.dispose());
}

/**
 * Pushes Bring in a pack or mod's progress to every window (ADR 0151, B1240; the process sends
 * at most ten a second) and stops the pack reader when the app quits. `registerIpc` calls it.
 */
export function registerBringInEvents(
  bringIn: Pick<MainPlatform['bringIn'], 'onProgress' | 'dispose'>,
  electronApp: Pick<Electron.App, 'on'>,
): void {
  bringIn.onProgress((progress) => {
    for (const window of BrowserWindow.getAllWindows()) {
      if (!window.webContents.isDestroyed()) {
        window.webContents.send(EventChannels.bringInProgress, progress);
      }
    }
  });
  electronApp.on('will-quit', () => bringIn.dispose());
}

/**
 * Pushes a publish's progress to every window (ADR 0152 D9, B1263): the request's place, kind
 * and size, never the token. `registerIpc` calls it when it serves publishing.
 */
export function registerPublishEvents(publish: Pick<PublishService, 'onProgress'>): void {
  publish.onProgress((progress) => {
    for (const window of BrowserWindow.getAllWindows()) {
      if (!window.webContents.isDestroyed()) {
        window.webContents.send(EventChannels.publishProgress, progress);
      }
    }
  });
}

/**
 * Pushes history changes to every window (ADR 0153 D5, B1276) and lets the open mod's history
 * go (its lock) when the app quits. `registerIpc` calls it when it serves history.
 */
export function registerHistoryEvents(
  history: Pick<HistoryService, 'onChanged' | 'dispose'>,
  electronApp: Pick<Electron.App, 'on'>,
): void {
  history.onChanged((change) => {
    for (const window of BrowserWindow.getAllWindows()) {
      if (!window.webContents.isDestroyed()) {
        window.webContents.send(EventChannels.historyChanged, change);
      }
    }
  });
  electronApp.on('will-quit', () => {
    void history.dispose();
  });
}

function isTrustedSender(event: IpcMainInvokeEvent): boolean {
  const window = BrowserWindow.fromWebContents(event.sender);
  return window !== null && event.senderFrame === event.sender.mainFrame;
}

/** Registers every handler. Call once, after `app.whenReady()`. */
export function registerIpc(
  platform: MainPlatform,
  updates: IpcUpdates,
  plugins: IpcPlugins,
  ai: IpcAi,
  aiPictures?: IpcAiPictures,
  drawing?: DrawingService,
  publish?: PublishService,
  history?: HistoryService,
  bedrockExport?: BedrockExportService,
  bedrockDev?: BedrockDevService,
  templates?: TemplatesPlatform,
  together?: TogetherPlatform,
): void {
  // ADR 0124 D14: packaged, `resources/guide/`; from source, the repository's `docs/guide/`
  // next to `app/` (the app path is `app/` under electron-vite).
  const guide = createGuideService({
    dir: guideDirFor({
      isPackaged: app.isPackaged,
      resourcesPath: process.resourcesPath,
      devGuideDir: join(app.getAppPath(), '..', 'docs', 'guide'),
    }),
  });
  const handlers = createIpcHandlers(
    platform,
    updates,
    plugins,
    ai,
    aiPictures,
    guide,
    drawing,
    publish,
    history,
    bedrockExport,
    bedrockDev,
    templates,
    together,
  );
  registerBringInEvents(platform.bringIn, app);
  if (publish !== undefined) registerPublishEvents(publish);
  if (history !== undefined) registerHistoryEvents(history, app);
  for (const channel of Object.values(InvokeChannels) as InvokeChannel[]) {
    const { request } = ipcContract[channel];
    const handler = handlers[channel] as (
      req: unknown,
      context: HandlerContext,
    ) => Promise<unknown>;
    ipcMain.handle(channel, async (event, raw: unknown) => {
      if (!isTrustedSender(event)) throw new Error(`Untrusted sender for ${channel}.`);
      const context: HandlerContext = {
        sendProgress(progress) {
          if (!event.sender.isDestroyed())
            event.sender.send(EventChannels.minecraftProgress, progress);
        },
        sender: event.sender,
      };
      return handler(request.parse(raw), context);
    });
  }
}
