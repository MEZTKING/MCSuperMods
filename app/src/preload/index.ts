/**
 * The preload bridge. Runs sandboxed (CommonJS, no Node modules beyond `electron`), so it
 * imports only the dependency-free channel names. It exposes `window.msm`: thin
 * `ipcRenderer.invoke` wrappers plus menu subscription. Validation happens in main.
 *
 * @packageDocumentation
 */

import { contextBridge, type IpcRendererEvent, ipcRenderer, webUtils } from 'electron';
import type { BedrockExportRequest } from '../shared/bedrock-export';
import type { BringInProgress } from '../shared/bring-in';
import type { ConvertWorldProgress } from '../shared/convert-world';
import type { DrawingBridge } from '../shared/drawing';
import type { HistoryChanged, HistoryContentFile } from '../shared/history';
import {
  EventChannels,
  InvokeChannels,
  isAiEventPayload,
  isBringInProgressPayload,
  isConvertWorldProgressPayload,
  isHistoryChangedPayload,
  isLocalServerStatusPayload,
  isMenuCommand,
  isMenuOpenRecent,
  isMenuPluginExport,
  isMinecraftProgress,
  isPlayStatusPayload,
  isPluginDevChangePayload,
  isPublishProgressPayload,
  isUpdateStatus,
} from '../shared/ipc-channels';
import type {
  AiPlatform,
  DevPluginChange,
  InstanceAction,
  InstanceJar,
  InstancePlanRequest,
  InstanceProjectFacts,
  LocalServerRequest,
  LocalServerStatus,
  MsmBridge,
  PlayPlatform,
  PlayStatus,
} from '../shared/platform';
import type { PublishProgress } from '../shared/publish';
import type { TemplateRef } from '../shared/templates';

type PlayInputOf = Parameters<PlayPlatform['play']>[0];

/** A template named by id and version (only those two fields cross). */
function templateRef(request: TemplateRef): TemplateRef {
  return { id: request.id, version: request.version };
}

/** A Bedrock export request as the contract takes it (only the known fields cross). */
function bedrockRequest(request: BedrockExportRequest): BedrockExportRequest {
  return {
    targetId: request.targetId,
    projectName: request.projectName,
    description: request.description,
    elements: request.elements,
    assets: request.assets,
    output: request.output,
    ...(request.authors === undefined ? {} : { authors: request.authors }),
    ...(request.packPicture === undefined ? {} : { packPicture: request.packPicture }),
    ...(request.record === undefined ? {} : { record: request.record }),
    ...(request.newUuids === undefined ? {} : { newUuids: request.newUuids }),
    ...(request.uuids === undefined ? {} : { uuids: request.uuids }),
    ...(request.version === undefined ? {} : { version: request.version }),
  };
}
type PlayOutputOf = PlayInputOf['outputs'][number];

/** A lowered file as the contract takes it (only the known fields cross). */
function outputFile(file: PlayOutputOf): PlayOutputOf {
  return {
    path: file.path,
    contents: file.contents,
    ...(file.elementId === undefined ? {} : { elementId: file.elementId }),
  };
}

/** A Play or Restart request as the contract takes it (only the known fields cross). */
function playRequest(input: PlayInputOf): PlayInputOf {
  return {
    targetId: input.targetId,
    modId: input.modId,
    jar: input.jar,
    outputs: input.outputs.map(outputFile),
    namespaces: [...input.namespaces],
    items: input.items.map((item) => ({
      id: item.id,
      ...(item.count === undefined ? {} : { count: item.count }),
    })),
    ...(input.game === undefined
      ? {}
      : {
          game: {
            preset: input.game.preset,
            gameMode: input.game.gameMode,
            difficulty: input.game.difficulty,
          },
        }),
    ...(input.addOn === undefined
      ? {}
      : {
          addOn: {
            namespaces: [...input.addOn.namespaces],
            base:
              'modrinth' in input.addOn.base
                ? { modrinth: { ...input.addOn.base.modrinth } }
                : {
                    original: {
                      fileName: input.addOn.base.original.fileName,
                      sha512: input.addOn.base.original.sha512,
                      data: input.addOn.base.original.data,
                    },
                  },
            ...(input.addOn.changed === undefined
              ? {}
              : {
                  changed: {
                    fileName: input.addOn.changed.fileName,
                    data: input.addOn.changed.data,
                  },
                }),
          },
        }),
    ...(input.loader === undefined ? {} : { loader: input.loader }),
  };
}

/** An instance action as the contract takes it (only the known fields cross). */
function instanceAction(action: InstanceAction): InstanceAction {
  switch (action.kind) {
    case 'test':
    case 'game': {
      // ADR 0159 D6 (B1414): the test instance on NeoForge.
      const loader = action.loader === undefined ? {} : { loader: action.loader };
      return action.join === undefined
        ? { kind: action.kind, ...loader }
        : {
            kind: action.kind,
            join: { host: action.join.host, port: action.join.port },
            ...loader,
          };
    }
    case 'plain':
      return action.join === undefined
        ? { kind: action.kind }
        : { kind: action.kind, join: { host: action.join.host, port: action.join.port } };
    case 'modpack':
      return { kind: 'modpack', name: action.name, modIds: [...action.modIds] };
    case 'map':
      return { kind: 'map', name: action.name };
    default:
      return { kind: action.kind };
  }
}

function projectFacts(project: InstanceProjectFacts): InstanceProjectFacts {
  return {
    namespace: project.namespace,
    modId: project.modId,
    playsWithoutMods: project.playsWithoutMods,
  };
}

function jarsOf(jars: readonly InstanceJar[]): InstanceJar[] {
  return jars.map((jar) => ({ modId: jar.modId, data: jar.data }));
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

function planRequest(request: InstancePlanRequest): InstancePlanRequest {
  return {
    targetId: request.targetId,
    action: instanceAction(request.action),
    project: projectFacts(request.project),
  };
}

function serverRequest(request: LocalServerRequest): LocalServerRequest {
  return {
    targetId: request.targetId,
    project: projectFacts(request.project),
    jars: jarsOf(request.jars),
    // B789: a Paper server and the game's Paper plugin.
    ...(request.software === undefined ? {} : { software: request.software }),
    ...(request.plugin === undefined
      ? {}
      : { plugin: { fileName: request.plugin.fileName, data: request.plugin.data } }),
  };
}

const bridge: MsmBridge & { drawing: DrawingBridge } = {
  app: {
    info: () => ipcRenderer.invoke(InvokeChannels.appInfo),
    launchNotice: () => ipcRenderer.invoke(InvokeChannels.appLaunchNotice),
  },
  recoveryNotice: () => ipcRenderer.invoke(InvokeChannels.appRecoveryNotice),
  // B1159 (ADR 0147 D15, A14): Draw without the graphics card.
  drawing: {
    status: () => ipcRenderer.invoke(InvokeChannels.appDrawing),
    setSoftwareDrawing: (on) => ipcRenderer.invoke(InvokeChannels.appSetSoftwareDrawing, { on }),
  },
  dialogs: {
    pickDirectory: (opts) => ipcRenderer.invoke(InvokeChannels.projectPickDirectory, opts),
    confirmDiscard: (message) =>
      ipcRenderer.invoke(InvokeChannels.dialogConfirmDiscard, { message }),
    pickFiles: (opts) => ipcRenderer.invoke(InvokeChannels.dialogPickFiles, opts),
    saveFile: (opts) => ipcRenderer.invoke(InvokeChannels.dialogSaveFile, opts),
  },
  shell: {
    showItemInFolder: (path) => ipcRenderer.invoke(InvokeChannels.shellShowItemInFolder, { path }),
    openFolder: (path) => ipcRenderer.invoke(InvokeChannels.shellOpenFolder, { path }),
  },
  targets: {
    readVendored: (targetId, key) =>
      ipcRenderer.invoke(InvokeChannels.targetsReadVendored, { targetId, key }),
  },
  settings: {
    get: () => ipcRenderer.invoke(InvokeChannels.settingsGet),
    set: (settings) =>
      ipcRenderer.invoke(InvokeChannels.settingsSet, {
        ...(settings.minecraftDir === undefined ? {} : { minecraftDir: settings.minecraftDir }),
        ...(settings.updates === undefined
          ? {}
          : { updates: { autoCheck: settings.updates.autoCheck } }),
        ...(settings.launchers === undefined
          ? {}
          : {
              launchers: {
                prismDataDirs: [...settings.launchers.prismDataDirs],
                multimcRoots: [...settings.launchers.multimcRoots],
                curseForgeRoots: [...settings.launchers.curseForgeRoots],
              },
            }),
        ...(settings.ai === undefined
          ? {}
          : {
              ai: {
                model: settings.ai.model,
                effort: { chat: settings.ai.effort.chat, build: settings.ai.effort.build },
                fallbacks: settings.ai.fallbacks,
                limits: {
                  chat: {
                    maxToolTurns: settings.ai.limits.chat.maxToolTurns,
                    maxOutputTokens: settings.ai.limits.chat.maxOutputTokens,
                    taskBudget: settings.ai.limits.chat.taskBudget,
                  },
                  build: {
                    maxToolTurns: settings.ai.limits.build.maxToolTurns,
                    maxOutputTokens: settings.ai.limits.build.maxOutputTokens,
                    taskBudget: settings.ai.limits.build.taskBudget,
                  },
                },
              },
            }),
        ...(settings.installTarget === undefined
          ? {}
          : {
              installTarget:
                settings.installTarget === null
                  ? null
                  : {
                      launcher: settings.installTarget.launcher,
                      root: settings.installTarget.root,
                      ...(settings.installTarget.instance === undefined
                        ? {}
                        : { instance: settings.installTarget.instance }),
                    },
            }),
        ...(settings.backups === undefined
          ? {}
          : {
              backups: {
                beforeInstall: settings.backups.beforeInstall,
                keep: settings.backups.keep,
              },
            }),
        ...(settings.instances === undefined
          ? {}
          : {
              instances: {
                ask: settings.instances.ask,
                madeByItself: [...settings.instances.madeByItself],
              },
            }),
        ...(settings.localServers === undefined
          ? {}
          : {
              localServers: {
                whiteList: settings.localServers.whiteList,
                onlineMode: settings.localServers.onlineMode,
              },
            }),
        ...(settings.looks === undefined ? {} : { looks: { size: settings.looks.size } }),
      }),
  },
  minecraft: {
    status: (mcVersion) => ipcRenderer.invoke(InvokeChannels.minecraftStatus, { mcVersion }),
    listLocations: (mcVersion) =>
      ipcRenderer.invoke(InvokeChannels.minecraftListLocations, { mcVersion }),
    extract: (mcVersion) => ipcRenderer.invoke(InvokeChannels.minecraftExtract, { mcVersion }),
    readAsset: (mcVersion, path) =>
      ipcRenderer.invoke(InvokeChannels.minecraftReadAsset, { mcVersion, path }),
    listAssets: (mcVersion, prefix) =>
      ipcRenderer.invoke(InvokeChannels.minecraftListAssets, { mcVersion, prefix }),
    readWorldgenFiles: (mcVersion) =>
      ipcRenderer.invoke(InvokeChannels.minecraftWorldgenFiles, { mcVersion }),
    readDataFiles: (mcVersion, folders) =>
      ipcRenderer.invoke(InvokeChannels.minecraftDataFiles, { mcVersion, folders: [...folders] }),
    readNames: (targetId) => ipcRenderer.invoke(InvokeChannels.minecraftNames, { targetId }),
    readAssetObject: (mcVersion, key) =>
      ipcRenderer.invoke(InvokeChannels.minecraftAssetObject, { mcVersion, key }),
    readStructureTemplates: (mcVersion, ids) =>
      ipcRenderer.invoke(InvokeChannels.minecraftStructureTemplates, { mcVersion, ids: [...ids] }),
    listFiles: (mcVersion) => ipcRenderer.invoke(InvokeChannels.minecraftListFiles, { mcVersion }),
    readFile: (mcVersion, path) =>
      ipcRenderer.invoke(InvokeChannels.minecraftReadFile, { mcVersion, path }),
    readFiles: (mcVersion, paths) =>
      ipcRenderer.invoke(InvokeChannels.minecraftReadFiles, { mcVersion, paths: [...paths] }),
    installResourcePack: (fileName, data) =>
      ipcRenderer.invoke(InvokeChannels.minecraftInstallResourcePack, { fileName, data }),
    listWorlds: () => ipcRenderer.invoke(InvokeChannels.minecraftListWorlds),
    installDataPack: (worldDir, fileName, data) =>
      ipcRenderer.invoke(InvokeChannels.minecraftInstallDataPack, { worldDir, fileName, data }),
  },
  mcfunction: {
    check: (targetId, source, options) =>
      ipcRenderer.invoke(InvokeChannels.mcfunctionCheck, {
        targetId,
        source,
        options: { uri: options.uri, projectIds: options.projectIds },
      }),
    complete: (targetId, source, offset, options) =>
      ipcRenderer.invoke(InvokeChannels.mcfunctionComplete, {
        targetId,
        source,
        offset,
        options:
          options.limit === undefined
            ? { uri: options.uri, projectIds: options.projectIds }
            : { uri: options.uri, projectIds: options.projectIds, limit: options.limit },
      }),
  },
  exports: {
    pickFolder: (title) => ipcRenderer.invoke(InvokeChannels.exportsPickFolder, { title }),
    writeFiles: (folder, files) =>
      ipcRenderer.invoke(InvokeChannels.exportsWriteFiles, {
        folder,
        files: files.map((file) => ({ name: file.name, data: file.data })),
      }),
    runtimeJar: (targetId) => ipcRenderer.invoke(InvokeChannels.exportsRuntimeJar, { targetId }),
    paperRuntimeJar: (targetId) =>
      ipcRenderer.invoke(InvokeChannels.exportsPaperRuntimeJar, { targetId }),
    paperRhinoJar: (targetId) =>
      ipcRenderer.invoke(InvokeChannels.exportsPaperRhinoJar, { targetId }),
    geckolibJar: (targetId) => ipcRenderer.invoke(InvokeChannels.exportsGeckolibJar, { targetId }),
    neoforgeRuntimeJar: (targetId) =>
      ipcRenderer.invoke(InvokeChannels.exportsNeoForgeRuntimeJar, { targetId }),
    neoforgeGeckolibJar: (targetId) =>
      ipcRenderer.invoke(InvokeChannels.exportsNeoForgeGeckolibJar, { targetId }),
    writeTree: (folder, files) =>
      ipcRenderer.invoke(InvokeChannels.exportsWriteTree, {
        folder,
        files: files.map((file) => ({ path: file.path, data: file.data })),
      }),
    gradleWrapper: () => ipcRenderer.invoke(InvokeChannels.exportsGradleWrapper),
    scanJavaProject: (title) =>
      ipcRenderer.invoke(InvokeChannels.exportsScanJavaProject, { title }),
  },
  scripting: {
    transpile: (source, name) =>
      ipcRenderer.invoke(InvokeChannels.scriptingTranspile, { source, name }),
    check: (source, name, typings) =>
      ipcRenderer.invoke(InvokeChannels.scriptingCheck, { source, name, typings }),
  },
  modpacks: {
    list: () => ipcRenderer.invoke(InvokeChannels.modpacksList),
    create: (name, targetId) =>
      ipcRenderer.invoke(InvokeChannels.modpacksCreate, { name, targetId }),
    addExisting: () => ipcRenderer.invoke(InvokeChannels.modpacksAddExisting),
    forget: (root) => ipcRenderer.invoke(InvokeChannels.modpacksForget, { root }),
    read: (root) => ipcRenderer.invoke(InvokeChannels.modpacksRead, { root }),
    write: (root, modpack) => ipcRenderer.invoke(InvokeChannels.modpacksWrite, { root, modpack }),
    addProject: (root, projectRoot) =>
      ipcRenderer.invoke(InvokeChannels.modpacksAddProject, { root, projectRoot }),
    readProject: (root, path) =>
      ipcRenderer.invoke(InvokeChannels.modpacksReadProject, { root, path }),
    memberSummary: (root, path) =>
      ipcRenderer.invoke(InvokeChannels.modpacksMemberSummary, { root, path }),
    lookupMod: (input, gameVersion, loader) =>
      ipcRenderer.invoke(InvokeChannels.modpacksLookupMod, {
        input,
        gameVersion,
        ...(loader === undefined ? {} : { loader }),
      }),
    checkMods: (sha1s, gameVersion, loader) =>
      ipcRenderer.invoke(InvokeChannels.modpacksCheckMods, {
        sha1s,
        gameVersion,
        ...(loader === undefined ? {} : { loader }),
      }),
    // ADR 0151 R3 (B1343): Bring in a modpack….
    findMods: (sha512s) => ipcRenderer.invoke(InvokeChannels.modpacksFindMods, { sha512s }),
    downloadFiles: (files) => ipcRenderer.invoke(InvokeChannels.modpacksDownloadFiles, { files }),
    bringIn: (request) => ipcRenderer.invoke(InvokeChannels.modpacksBringIn, request),
    readKept: (root, files) =>
      ipcRenderer.invoke(InvokeChannels.modpacksReadKept, {
        root,
        ...(files === undefined ? {} : { files }),
      }),
  },
  testInMinecraft: {
    runModpack: (targetId, jars, mods, name, kept, loader) =>
      ipcRenderer.invoke(InvokeChannels.testInMinecraftRunModpack, {
        targetId,
        jars,
        mods,
        ...(name === undefined ? {} : { name }),
        ...(kept === undefined || kept.length === 0 ? {} : { kept }),
        ...(loader === undefined ? {} : loader),
      }),
    status: (targetId, loader) =>
      ipcRenderer.invoke(InvokeChannels.testInMinecraftStatus, {
        targetId,
        ...(loader === undefined ? {} : { loader }),
      }),
    createInstance: (targetId, loader) =>
      ipcRenderer.invoke(InvokeChannels.testInMinecraftCreateInstance, {
        targetId,
        ...(loader === undefined ? {} : { loader }),
      }),
    run: (targetId, modId, data, changed, loader) =>
      ipcRenderer.invoke(InvokeChannels.testInMinecraftRun, {
        targetId,
        modId,
        data,
        ...(changed === undefined ? {} : { changed }),
        ...(loader === undefined ? {} : { loader }),
      }),
    pickLauncherProgram: (launcher) =>
      ipcRenderer.invoke(InvokeChannels.testInMinecraftPickLauncherProgram, { launcher }),
  },
  thumbnails: {
    get: (assetPath, size) => ipcRenderer.invoke(InvokeChannels.thumbnailsGet, { assetPath, size }),
  },
  play: {
    status: (targetId, loader) =>
      ipcRenderer.invoke(InvokeChannels.playStatus, {
        targetId,
        ...(loader === undefined ? {} : { loader }),
      }),
    play: (input) => ipcRenderer.invoke(InvokeChannels.playPlay, playRequest(input)),
    reload: (input) =>
      ipcRenderer.invoke(InvokeChannels.playReload, {
        targetId: input.targetId,
        modId: input.modId,
        outputs: input.outputs.map(outputFile),
        ...(input.jar === undefined ? {} : { jar: input.jar }),
        ...(input.names === undefined ? {} : { names: { ...input.names } }),
        ...(input.loader === undefined ? {} : { loader: input.loader }),
      }),
    restart: (input) => ipcRenderer.invoke(InvokeChannels.playRestart, playRequest(input)),
    runFunction: (input) =>
      ipcRenderer.invoke(InvokeChannels.playRunFunction, {
        targetId: input.targetId,
        function: input.function,
        dimension: input.dimension,
        position: [input.position[0], input.position[1], input.position[2]],
        ...(input.loader === undefined ? {} : { loader: input.loader }),
      }),
    measure: (input) =>
      ipcRenderer.invoke(InvokeChannels.playMeasure, {
        targetId: input.targetId,
        seconds: input.seconds,
        compareWithout: input.compareWithout,
        trace: input.trace,
        ...(input.loader === undefined ? {} : { loader: input.loader }),
      }),
    measureResult: (targetId, seq, loader) =>
      ipcRenderer.invoke(InvokeChannels.playMeasureResult, {
        targetId,
        seq,
        ...(loader === undefined ? {} : { loader }),
      }),
    newWorld: (targetId, namespace, kind, loader) =>
      ipcRenderer.invoke(InvokeChannels.playNewWorld, {
        targetId,
        namespace,
        ...(kind === undefined ? {} : { kind }),
        ...(loader === undefined ? {} : { loader }),
      }),
    onStatus(listener) {
      const handler = (_event: IpcRendererEvent, status: unknown): void => {
        if (isPlayStatusPayload(status)) listener(status as PlayStatus);
      };
      ipcRenderer.on(EventChannels.playStatusChanged, handler);
      return () => {
        ipcRenderer.removeListener(EventChannels.playStatusChanged, handler);
      };
    },
  },
  artStyle: {
    read: () => ipcRenderer.invoke(InvokeChannels.artStyleRead),
    write: (text) => ipcRenderer.invoke(InvokeChannels.artStyleWrite, { text }),
    forget: () => ipcRenderer.invoke(InvokeChannels.artStyleForget),
  },
  worldBackups: {
    list: () => ipcRenderer.invoke(InvokeChannels.worldBackupsList),
    restore: (request) =>
      ipcRenderer.invoke(InvokeChannels.worldBackupsRestore, {
        location: request.location,
        worldDir: request.worldDir,
        fileName: request.fileName,
      }),
    openFolder: () => ipcRenderer.invoke(InvokeChannels.worldBackupsOpenFolder),
  },
  maps: {
    listWorlds: (targetId) => ipcRenderer.invoke(InvokeChannels.mapsListWorlds, { targetId }),
    exportMap: (request) =>
      ipcRenderer.invoke(InvokeChannels.mapsExport, {
        targetId: request.targetId,
        sourceId: request.sourceId,
        worldDir: request.worldDir,
        keepPlayerData: request.keepPlayerData,
        mapName: request.mapName,
        ...(request.dataPack === undefined
          ? {}
          : { dataPack: { fileName: request.dataPack.fileName, data: request.dataPack.data } }),
        ...(request.resourcePack === undefined ? {} : { resourcePack: request.resourcePack }),
        ...(request.mrpack === undefined
          ? {}
          : {
              mrpack: {
                index: request.mrpack.index,
                jars: request.mrpack.jars.map((jar) => ({
                  fileName: jar.fileName,
                  data: jar.data,
                })),
              },
            }),
      }),
    listStructureSaves: (targetId) =>
      ipcRenderer.invoke(InvokeChannels.mapsListStructureSaves, { targetId }),
    readStructureSave: (targetId, world, id) =>
      ipcRenderer.invoke(InvokeChannels.mapsReadStructureSave, { targetId, world, id }),
  },
  guide: {
    index: () => ipcRenderer.invoke(InvokeChannels.guideIndex),
    page: (page) => ipcRenderer.invoke(InvokeChannels.guidePage, { page }),
  },
  instances: {
    plan: (request) => ipcRenderer.invoke(InvokeChannels.instancesPlan, planRequest(request)),
    ensure: (request) =>
      ipcRenderer.invoke(InvokeChannels.instancesEnsure, {
        ...planRequest(request),
        jars: jarsOf(request.jars),
        ...(request.remember === undefined ? {} : { remember: request.remember }),
      }),
    list: () => ipcRenderer.invoke(InvokeChannels.instancesList),
    remove: (id) => ipcRenderer.invoke(InvokeChannels.instancesRemove, { id }),
    showInFolder: (id) => ipcRenderer.invoke(InvokeChannels.instancesShowInFolder, { id }),
    launch: (request) => ipcRenderer.invoke(InvokeChannels.instancesLaunch, planRequest(request)),
    playPlain: (request) =>
      ipcRenderer.invoke(InvokeChannels.instancesPlayPlain, {
        targetId: request.targetId,
        project: projectFacts(request.project),
        ...(request.world === undefined ? {} : { world: request.world }),
        ...packsOf(request),
      }),
    openMap: (request) =>
      ipcRenderer.invoke(InvokeChannels.instancesOpenMap, {
        targetId: request.targetId,
        project: projectFacts(request.project),
        mapName: request.mapName,
        sourceId: request.sourceId,
        worldDir: request.worldDir,
        jars: jarsOf(request.jars),
        ...(request.keepPlayerData === undefined ? {} : { keepPlayerData: request.keepPlayerData }),
        ...packsOf(request),
      }),
    curseForgeProfile: (request) =>
      ipcRenderer.invoke(InvokeChannels.instancesCurseForgeProfile, {
        targetId: request.targetId,
        project: projectFacts(request.project),
        jars: jarsOf(request.jars),
      }),
  },
  localServer: {
    status: () => ipcRenderer.invoke(InvokeChannels.localServerStatus),
    prepare: (request) =>
      ipcRenderer.invoke(InvokeChannels.localServerPrepare, serverRequest(request)),
    acceptEula: (folder, acceptance) =>
      ipcRenderer.invoke(InvokeChannels.localServerAcceptEula, {
        folder,
        acceptance: { accepted: acceptance.accepted, at: acceptance.at },
      }),
    start: (request) => ipcRenderer.invoke(InvokeChannels.localServerStart, serverRequest(request)),
    stop: () => ipcRenderer.invoke(InvokeChannels.localServerStop),
    restart: (request) =>
      ipcRenderer.invoke(InvokeChannels.localServerRestart, serverRequest(request)),
    log: (since) => ipcRenderer.invoke(InvokeChannels.localServerLog, { since }),
    onStatus(listener) {
      const handler = (_event: IpcRendererEvent, status: unknown): void => {
        if (isLocalServerStatusPayload(status)) listener(status as LocalServerStatus);
      };
      ipcRenderer.on(EventChannels.localServerStatusChanged, handler);
      return () => {
        ipcRenderer.removeListener(EventChannels.localServerStatusChanged, handler);
      };
    },
  },
  tryItWorlds: {
    listWorlds: () => ipcRenderer.invoke(InvokeChannels.tryItListWorlds),
    readArea: (request) =>
      ipcRenderer.invoke(InvokeChannels.tryItReadArea, {
        worldId: request.worldId,
        ...(request.dimension === undefined ? {} : { dimension: request.dimension }),
        centre:
          request.centre === 'spawn' || request.centre === 'lastStood'
            ? request.centre
            : { x: request.centre.x, z: request.centre.z },
      }),
  },
  // ADR 0145 D10: a request crosses as it is; main checks every field of it.
  copyBuilding: {
    readFile: (request) => ipcRenderer.invoke(InvokeChannels.copyBuildingReadFile, request),
    listWorldBox: (request) => ipcRenderer.invoke(InvokeChannels.copyBuildingListWorldBox, request),
    readWorldBox: (request) => ipcRenderer.invoke(InvokeChannels.copyBuildingReadWorldBox, request),
    readHeights: (request) => ipcRenderer.invoke(InvokeChannels.copyBuildingReadHeights, request),
    voxelise: (request) => ipcRenderer.invoke(InvokeChannels.copyBuildingVoxelise, request),
    buildPlan: (request) => ipcRenderer.invoke(InvokeChannels.copyBuildingBuildPlan, request),
    blockColours: (request) => ipcRenderer.invoke(InvokeChannels.copyBuildingBlockColours, request),
    mesh: (request) => ipcRenderer.invoke(InvokeChannels.copyBuildingMesh, request),
    makePieces: (request) => ipcRenderer.invoke(InvokeChannels.copyBuildingMakePieces, request),
    placeInSave: (request) => ipcRenderer.invoke(InvokeChannels.copyBuildingPlaceInSave, request),
    takeBackOut: (request) => ipcRenderer.invoke(InvokeChannels.copyBuildingTakeBackOut, request),
    installForGame: (request) =>
      ipcRenderer.invoke(InvokeChannels.copyBuildingInstallForGame, request),
    exportMcstructure: (request) =>
      ipcRenderer.invoke(InvokeChannels.copyBuildingExportMcstructure, request),
    cancel: (request) => ipcRenderer.invoke(InvokeChannels.copyBuildingCancel, request),
  },
  // ADR 0146 D8: requests name ids main gave; main checks every field.
  convertWorld: {
    listSources: (request) =>
      ipcRenderer.invoke(
        InvokeChannels.convertWorldListSources,
        request?.choose === undefined ? undefined : { choose: request.choose },
      ),
    plan: (request) => ipcRenderer.invoke(InvokeChannels.convertWorldPlan, request),
    start: (request) => ipcRenderer.invoke(InvokeChannels.convertWorldStart, request),
    progress: (request) =>
      ipcRenderer.invoke(InvokeChannels.convertWorldProgress, { id: request.id }),
    cancel: (request) => ipcRenderer.invoke(InvokeChannels.convertWorldCancel, { id: request.id }),
    report: (request) =>
      ipcRenderer.invoke(InvokeChannels.convertWorldReport, { run: request.run }),
    openResult: (request) =>
      ipcRenderer.invoke(InvokeChannels.convertWorldOpenResult, {
        run: request.run,
        what: request.what,
      }),
    onProgress(listener) {
      const handler = (_event: IpcRendererEvent, progress: unknown): void => {
        if (isConvertWorldProgressPayload(progress)) listener(progress as ConvertWorldProgress);
      };
      ipcRenderer.on(EventChannels.convertWorldProgress, handler);
      return () => {
        ipcRenderer.removeListener(EventChannels.convertWorldProgress, handler);
      };
    },
  },
  // ADR 0151 (B1240): main resolves every path; the window names handles and ids main gave.
  bringIn: {
    open: (request) => ipcRenderer.invoke(InvokeChannels.bringInOpen, request),
    read: (request) =>
      ipcRenderer.invoke(InvokeChannels.bringInRead, {
        handle: request.handle,
        files: request.files.map((file) =>
          file.from === undefined ? { path: file.path } : { path: file.path, from: file.from },
        ),
      }),
    close: (request) => ipcRenderer.invoke(InvokeChannels.bringInClose, { handle: request.handle }),
    writeProject: (request) => ipcRenderer.invoke(InvokeChannels.bringInWriteProject, request),
    gameSources: () => ipcRenderer.invoke(InvokeChannels.bringInGameSources),
    registered: (request) =>
      ipcRenderer.invoke(InvokeChannels.bringInRegistered, { mcVersion: request.mcVersion }),
    onProgress(listener) {
      const handler = (_event: IpcRendererEvent, progress: unknown): void => {
        if (isBringInProgressPayload(progress)) listener(progress as BringInProgress);
      };
      ipcRenderer.on(EventChannels.bringInProgress, handler);
      return () => {
        ipcRenderer.removeListener(EventChannels.bringInProgress, handler);
      };
    },
  },
  // ADR 0151 R2 (B1258): game folders by ids main gave; only the add-on's own copy by its path,
  // or a Modrinth-pinned base by its SHA-512 and name in the download cache (F17, B1350).
  changedJar: {
    make: (request) =>
      ipcRenderer.invoke(InvokeChannels.changedJarMake, {
        base:
          'download' in request.base
            ? {
                download: {
                  sha512: request.base.download.sha512,
                  fileName: request.base.download.fileName,
                },
              }
            : {
                original: {
                  path: request.base.original.path,
                  sha512: request.base.original.sha512,
                },
              },
        put: request.put.map((file) => ({ path: file.path, bytes: file.bytes })),
        remove: [...request.remove],
      }),
    folders: () => ipcRenderer.invoke(InvokeChannels.changedJarFolders),
    putInGame: (request) =>
      ipcRenderer.invoke(InvokeChannels.changedJarPutInGame, {
        folderId: request.folderId,
        fileName: request.fileName,
        bytes: request.bytes,
        base: { fileName: request.base.fileName, sha512: request.base.sha512 },
        modName: request.modName,
      }),
    placed: (request) =>
      ipcRenderer.invoke(InvokeChannels.changedJarPlaced, { baseSha512: request.baseSha512 }),
    putBack: (request) =>
      ipcRenderer.invoke(InvokeChannels.changedJarPutBack, {
        folderId: request.folderId,
        baseSha512: request.baseSha512,
      }),
    save: (request) =>
      ipcRenderer.invoke(InvokeChannels.changedJarSave, {
        fileName: request.fileName,
        bytes: request.bytes,
      }),
  },
  // ADR 0151 D3 (B1240): Modrinth, only on the user's press.
  onlinePacks: {
    search: (request) => ipcRenderer.invoke(InvokeChannels.onlinePacksSearch, request),
    project: (request) => ipcRenderer.invoke(InvokeChannels.onlinePacksProject, { id: request.id }),
    versions: (request) => ipcRenderer.invoke(InvokeChannels.onlinePacksVersions, request),
    download: (request) =>
      ipcRenderer.invoke(InvokeChannels.onlinePacksDownload, {
        file: {
          fileName: request.file.fileName,
          url: request.file.url,
          size: request.file.size,
          sha512: request.file.sha512,
        },
      }),
    byHash: (request) =>
      ipcRenderer.invoke(InvokeChannels.onlinePacksByHash, { sha1: request.sha1 }),
  },
  // ADR 0152 (B1263): the token goes in once, to be saved; it never comes back out.
  publish: {
    tokenStatus: () => ipcRenderer.invoke(InvokeChannels.publishTokenStatus),
    setToken: (request) =>
      ipcRenderer.invoke(InvokeChannels.publishSetToken, { token: request.token }),
    clearToken: () => ipcRenderer.invoke(InvokeChannels.publishClearToken),
    checkToken: () => ipcRenderer.invoke(InvokeChannels.publishCheckToken),
    findProject: (request) =>
      ipcRenderer.invoke(InvokeChannels.publishFindProject, { idOrSlug: request.idOrSlug }),
    slugFree: (request) =>
      ipcRenderer.invoke(InvokeChannels.publishSlugFree, { slug: request.slug }),
    gameVersions: () => ipcRenderer.invoke(InvokeChannels.publishGameVersions),
    loaders: () => ipcRenderer.invoke(InvokeChannels.publishLoaders),
    categories: () => ipcRenderer.invoke(InvokeChannels.publishCategories),
    dryRun: (request) => ipcRenderer.invoke(InvokeChannels.publishDryRun, { plan: request.plan }),
    send: (request) =>
      ipcRenderer.invoke(InvokeChannels.publishSend, { hash: request.hash, files: request.files }),
    cancel: () => ipcRenderer.invoke(InvokeChannels.publishCancel),
    screenshots: () => ipcRenderer.invoke(InvokeChannels.publishScreenshots),
    screenshot: (request) =>
      ipcRenderer.invoke(InvokeChannels.publishScreenshot, { fileName: request.fileName }),
    onProgress(listener) {
      const handler = (_event: IpcRendererEvent, progress: unknown): void => {
        if (isPublishProgressPayload(progress)) listener(progress as PublishProgress);
      };
      ipcRenderer.on(EventChannels.publishProgress, handler);
      return () => {
        ipcRenderer.removeListener(EventChannels.publishProgress, handler);
      };
    },
  },
  // ADR 0155 D8 (B1311): the window's lowerings and project paths go in; no path comes back.
  bedrockExport: {
    facts: (request) =>
      ipcRenderer.invoke(InvokeChannels.bedrockExportFacts, { targetId: request.targetId }),
    plan: (request) =>
      ipcRenderer.invoke(InvokeChannels.bedrockExportPlan, bedrockRequest(request)),
    build: (request) =>
      ipcRenderer.invoke(InvokeChannels.bedrockExportBuild, bedrockRequest(request)),
    previewElement: (request) =>
      ipcRenderer.invoke(InvokeChannels.bedrockExportPreviewElement, {
        ...bedrockRequest(request),
        element: { id: request.element.id, kind: request.element.kind },
      }),
    openInMinecraft: (request) =>
      ipcRenderer.invoke(InvokeChannels.bedrockExportOpenInMinecraft, {
        exportId: request.exportId,
      }),
    showInFolder: (request) =>
      ipcRenderer.invoke(InvokeChannels.bedrockExportShowInFolder, { exportId: request.exportId }),
    // ADR 0160 D3, D7 (B1432): the editor's plan; the same request as `plan`.
    projectPlan: (request) =>
      ipcRenderer.invoke(InvokeChannels.bedrockExportProjectPlan, bedrockRequest(request)),
  },
  // ADR 0160 D5 (B1434): Test in Bedrock; the export's request goes in, no path comes back.
  bedrockDev: {
    status: () => ipcRenderer.invoke(InvokeChannels.bedrockDevStatus),
    test: (request) => ipcRenderer.invoke(InvokeChannels.bedrockDevTest, bedrockRequest(request)),
    reload: (request) =>
      ipcRenderer.invoke(InvokeChannels.bedrockDevReload, bedrockRequest(request)),
    worlds: () => ipcRenderer.invoke(InvokeChannels.bedrockDevWorlds),
    putInWorld: (request) =>
      ipcRenderer.invoke(InvokeChannels.bedrockDevPutInWorld, {
        ...bedrockRequest(request),
        worldId: request.worldId,
      }),
    chooseFolder: () => ipcRenderer.invoke(InvokeChannels.bedrockDevChooseFolder),
    useFoundFolder: () => ipcRenderer.invoke(InvokeChannels.bedrockDevUseFoundFolder),
  },
  // ADR 0153 (B1276): no folder path crosses; main keeps the open mod's history.
  history: {
    record: (request) =>
      ipcRenderer.invoke(InvokeChannels.historyRecord, {
        kind: request.kind,
        label: request.label,
        ...(request.name === undefined ? {} : { name: request.name }),
        ...(request.reason === undefined ? {} : { reason: request.reason }),
        ...(request.contentFiles === undefined
          ? {}
          : {
              contentFiles: request.contentFiles.map(
                (file): HistoryContentFile => ({ path: file.path, bytes: file.bytes }),
              ),
            }),
        ...(request.kindFolders === undefined ? {} : { kindFolders: request.kindFolders }),
      }),
    list: () => ipcRenderer.invoke(InvokeChannels.historyList),
    read: (request) =>
      ipcRenderer.invoke(InvokeChannels.historyRead, {
        id: request.id,
        ...(request.paths === undefined ? {} : { paths: request.paths }),
      }),
    name: (request) =>
      ipcRenderer.invoke(InvokeChannels.historyName, { id: request.id, name: request.name }),
    delete: (request) => ipcRenderer.invoke(InvokeChannels.historyDelete, { id: request.id }),
    size: () => ipcRenderer.invoke(InvokeChannels.historySize),
    prune: (request) =>
      ipcRenderer.invoke(InvokeChannels.historyPrune, {
        ...(request.capBytes === undefined ? {} : { capBytes: request.capBytes }),
        ...(request.held === undefined ? {} : { held: request.held }),
        ...(request.dryRun === undefined ? {} : { dryRun: request.dryRun }),
        ...(request.utcOffsetMinutes === undefined
          ? {}
          : { utcOffsetMinutes: request.utcOffsetMinutes }),
      }),
    gitLog: (request) =>
      ipcRenderer.invoke(
        InvokeChannels.historyGitLog,
        request.limit === undefined ? {} : { limit: request.limit },
      ),
    gitRead: (request) =>
      ipcRenderer.invoke(InvokeChannels.historyGitRead, {
        commit: request.commit,
        ...(request.paths === undefined ? {} : { paths: request.paths }),
        ...(request.kindFolders === undefined ? {} : { kindFolders: request.kindFolders }),
      }),
    setEnabled: (request) =>
      ipcRenderer.invoke(InvokeChannels.historySetEnabled, { enabled: request.enabled }),
    onChanged(listener) {
      const handler = (_event: IpcRendererEvent, change: unknown): void => {
        if (isHistoryChangedPayload(change)) listener(change as HistoryChanged);
      };
      ipcRenderer.on(EventChannels.historyChanged, handler);
      return () => {
        ipcRenderer.removeListener(EventChannels.historyChanged, handler);
      };
    },
  },
  // ADR 0161 D4, D5, D8 (B1456): main keeps My templates and reads the catalogue; packages cross
  // as entries, and only a file the user dropped crosses as a path.
  templates: {
    list: () => ipcRenderer.invoke(InvokeChannels.templatesList),
    picture: (request) => ipcRenderer.invoke(InvokeChannels.templatesPicture, templateRef(request)),
    read: (request) => ipcRenderer.invoke(InvokeChannels.templatesRead, templateRef(request)),
    save: (request) =>
      ipcRenderer.invoke(InvokeChannels.templatesSave, {
        entries: request.entries.map((entry) => ({ path: entry.path, bytes: entry.bytes })),
        ...(request.replace === undefined ? {} : { replace: request.replace }),
      }),
    remove: (request) => ipcRenderer.invoke(InvokeChannels.templatesRemove, templateRef(request)),
    saveAsFile: (request) =>
      ipcRenderer.invoke(InvokeChannels.templatesSaveAsFile, templateRef(request)),
    share: (request) => ipcRenderer.invoke(InvokeChannels.templatesShare, templateRef(request)),
    openFile: (request) =>
      ipcRenderer.invoke(
        InvokeChannels.templatesOpenFile,
        request.path === undefined ? {} : { path: request.path },
      ),
    openedEntries: (request) =>
      ipcRenderer.invoke(InvokeChannels.templatesOpenedEntries, { handle: request.handle }),
    keep: (request) => ipcRenderer.invoke(InvokeChannels.templatesKeep, { handle: request.handle }),
    catalogue: (request) =>
      ipcRenderer.invoke(InvokeChannels.templatesCatalogue, { refresh: request.refresh }),
    cataloguePicture: (request) =>
      ipcRenderer.invoke(InvokeChannels.templatesCataloguePicture, templateRef(request)),
    fromCatalogue: (request) =>
      ipcRenderer.invoke(InvokeChannels.templatesFromCatalogue, templateRef(request)),
  },
  // ADR 0162 D1, D2, D6, D7 (B1475): working together's settings, the relay password (only its
  // status crosses, but in `link`'s answer for `new RTCPeerConnection`), a guest's working folder
  // and the bytes received in chunks; only the known fields cross.
  together: {
    settings: () => ipcRenderer.invoke(InvokeChannels.togetherSettings),
    setSettings: ({ name, stun, relay }) =>
      ipcRenderer.invoke(InvokeChannels.togetherSetSettings, {
        name,
        stun,
        relay: relay && { address: relay.address, username: relay.username, only: relay.only },
      }),
    setRelayPassword: ({ password }) =>
      ipcRenderer.invoke(InvokeChannels.togetherSetRelayPassword, { password }),
    clearRelayPassword: () => ipcRenderer.invoke(InvokeChannels.togetherClearRelayPassword),
    begin: ({ role }) => ipcRenderer.invoke(InvokeChannels.togetherBegin, { role }),
    link: ({ sessionId }) => ipcRenderer.invoke(InvokeChannels.togetherLink, { sessionId }),
    end: ({ sessionId }) => ipcRenderer.invoke(InvokeChannels.togetherEnd, { sessionId }),
    folderCreate: ({ sessionId }) =>
      ipcRenderer.invoke(InvokeChannels.togetherFolderCreate, { sessionId }),
    folderWrite: ({ sessionId, path, data }) =>
      ipcRenderer.invoke(InvokeChannels.togetherFolderWrite, { sessionId, path, data }),
    folderOpen: ({ sessionId }) =>
      ipcRenderer.invoke(InvokeChannels.togetherFolderOpen, { sessionId }),
    bytesBegin: ({ sessionId, path, size, sha256, mode }) =>
      ipcRenderer.invoke(InvokeChannels.togetherBytesBegin, {
        sessionId,
        path,
        size,
        sha256,
        mode,
      }),
    bytesChunk: ({ handle, data }) =>
      ipcRenderer.invoke(InvokeChannels.togetherBytesChunk, { handle, data }),
    bytesEnd: ({ handle }) => ipcRenderer.invoke(InvokeChannels.togetherBytesEnd, { handle }),
    bytesAbort: ({ handle }) => ipcRenderer.invoke(InvokeChannels.togetherBytesAbort, { handle }),
    keepCopy: ({ sessionId }) => ipcRenderer.invoke(InvokeChannels.togetherKeepCopy, { sessionId }),
  },
  updates: {
    check: () => ipcRenderer.invoke(InvokeChannels.updatesCheck),
    install: () => ipcRenderer.invoke(InvokeChannels.updatesInstall),
    current: () => ipcRenderer.invoke(InvokeChannels.updatesCurrent),
    onStatus(listener) {
      const handler = (_event: IpcRendererEvent, status: unknown): void => {
        if (isUpdateStatus(status)) listener(status);
      };
      ipcRenderer.on(EventChannels.updatesStatus, handler);
      return () => {
        ipcRenderer.removeListener(EventChannels.updatesStatus, handler);
      };
    },
  },
  project: {
    openRoot: (path) => ipcRenderer.invoke(InvokeChannels.projectOpenRoot, { path }),
    createRoot: (path) => ipcRenderer.invoke(InvokeChannels.projectCreateRoot, { path }),
    closeRoot: () => ipcRenderer.invoke(InvokeChannels.projectCloseRoot),
    currentRoot: () => ipcRenderer.invoke(InvokeChannels.projectCurrentRoot),
    defaultParent: () => ipcRenderer.invoke(InvokeChannels.projectDefaultParent),
    recent: () => ipcRenderer.invoke(InvokeChannels.projectRecent),
    openRecent: (root) => ipcRenderer.invoke(InvokeChannels.projectOpenRecent, { root }),
    removeRecent: (root) => ipcRenderer.invoke(InvokeChannels.projectRemoveRecent, { root }),
    recentSummary: (root) => ipcRenderer.invoke(InvokeChannels.projectRecentSummary, { root }),
    clearRecent: () => ipcRenderer.invoke(InvokeChannels.projectClearRecent),
  },
  plugins: {
    list: () => ipcRenderer.invoke(InvokeChannels.pluginsList),
    read: (id) => ipcRenderer.invoke(InvokeChannels.pluginsRead, { id }),
    openFolder: () => ipcRenderer.invoke(InvokeChannels.pluginsOpenFolder),
    // B843 (ADR 0137 D4, D6, D8): main keeps the packages, the lock file, the switches, safe
    // mode and the broker; the page only asks.
    state: () => ipcRenderer.invoke(InvokeChannels.pluginsState),
    safeMode: () => ipcRenderer.invoke(InvokeChannels.pluginsSafeMode),
    leaveSafeMode: () => ipcRenderer.invoke(InvokeChannels.pluginsLeaveSafeMode),
    pickPackage: () => ipcRenderer.invoke(InvokeChannels.pluginsPickPackage),
    stagePackage: (path) => ipcRenderer.invoke(InvokeChannels.pluginsStagePackage, { path }),
    pathForFile: (file) => webUtils.getPathForFile(file),
    discardStaged: (stageId) =>
      ipcRenderer.invoke(InvokeChannels.pluginsDiscardStaged, { stageId }),
    install: (stageId) => ipcRenderer.invoke(InvokeChannels.pluginsInstall, { stageId }),
    remove: (id) => ipcRenderer.invoke(InvokeChannels.pluginsRemove, { id }),
    restorePrevious: (id) => ipcRenderer.invoke(InvokeChannels.pluginsRestorePrevious, { id }),
    setEnabled: (id, enabled) =>
      ipcRenderer.invoke(InvokeChannels.pluginsSetEnabled, { id, enabled }),
    setAllOff: (off) => ipcRenderer.invoke(InvokeChannels.pluginsSetAllOff, { off }),
    setOffForProject: (id, root, off) =>
      ipcRenderer.invoke(InvokeChannels.pluginsSetOffForProject, { id, root, off }),
    fetch: (pluginId, request) =>
      ipcRenderer.invoke(InvokeChannels.pluginsFetch, { pluginId, request }),
    started: () => ipcRenderer.send(EventChannels.pluginsStarted),
    // B859: dev mode.
    devList: () => ipcRenderer.invoke(InvokeChannels.pluginsDevList),
    devAdd: () => ipcRenderer.invoke(InvokeChannels.pluginsDevAdd),
    devAnswer: (id, permissions, agreed) =>
      ipcRenderer.invoke(InvokeChannels.pluginsDevAnswer, { id, permissions, agreed }),
    devRemove: (id) => ipcRenderer.invoke(InvokeChannels.pluginsDevRemove, { id }),
    onDevChange(listener) {
      const handler = (_event: unknown, change: unknown): void => {
        if (isPluginDevChangePayload(change)) listener(change as DevPluginChange);
      };
      ipcRenderer.on(EventChannels.pluginsDevChanged, handler);
      return () => {
        ipcRenderer.removeListener(EventChannels.pluginsDevChanged, handler);
      };
    },
    // B858 (ADR 0137 D8, D9): main reads the catalogue and downloads; the page only asks.
    catalogue: (refresh) => ipcRenderer.invoke(InvokeChannels.pluginsCatalogue, { refresh }),
    cataloguePicture: (id, path) =>
      ipcRenderer.invoke(InvokeChannels.pluginsCataloguePicture, { id, path }),
    stageFromCatalogue: (id, version) =>
      ipcRenderer.invoke(InvokeChannels.pluginsStageFromCatalogue, { id, version }),
    stageFromLink: (url) => ipcRenderer.invoke(InvokeChannels.pluginsStageFromLink, { url }),
    setLookForUpdates: (on) => ipcRenderer.invoke(InvokeChannels.pluginsSetLookForUpdates, { on }),
  },
  aiPictures: {
    status: () => ipcRenderer.invoke(InvokeChannels.aiPicturesStatus),
    setService: (service) => ipcRenderer.invoke(InvokeChannels.aiPicturesSetService, { service }),
    setKey: (service, key) => ipcRenderer.invoke(InvokeChannels.aiPicturesSetKey, { service, key }),
    clearKey: (service) => ipcRenderer.invoke(InvokeChannels.aiPicturesClearKey, { service }),
    testKey: (service) => ipcRenderer.invoke(InvokeChannels.aiPicturesTestKey, { service }),
    generate: (request) =>
      ipcRenderer.invoke(InvokeChannels.aiPicturesGenerate, {
        requestId: request.requestId,
        prompt: request.prompt,
        style: request.style,
        size: request.size,
        ...(request.width === undefined ? {} : { width: request.width }),
        ...(request.height === undefined ? {} : { height: request.height }),
        count: request.count,
        transparent: request.transparent,
        ...(request.reference === undefined ? {} : { reference: request.reference }),
        ...(request.strength === undefined ? {} : { strength: request.strength }),
        ...(request.palette === undefined ? {} : { palette: request.palette }),
        ...(request.seed === undefined ? {} : { seed: request.seed }),
      }),
    cost: (request) =>
      ipcRenderer.invoke(InvokeChannels.aiPicturesCost, {
        prompt: request.prompt,
        style: request.style,
        size: request.size,
        ...(request.width === undefined ? {} : { width: request.width }),
        ...(request.height === undefined ? {} : { height: request.height }),
        count: request.count,
        transparent: request.transparent,
        ...(request.reference === undefined ? {} : { reference: request.reference }),
        ...(request.strength === undefined ? {} : { strength: request.strength }),
        ...(request.palette === undefined ? {} : { palette: request.palette }),
        ...(request.seed === undefined ? {} : { seed: request.seed }),
      }),
    cancel: (requestId) => ipcRenderer.invoke(InvokeChannels.aiPicturesCancel, { requestId }),
  },
  ai: {
    keyStatus: () => ipcRenderer.invoke(InvokeChannels.aiKeyStatus),
    setKey: (key) => ipcRenderer.invoke(InvokeChannels.aiSetKey, { key }),
    clearKey: () => ipcRenderer.invoke(InvokeChannels.aiClearKey),
    testKey: () => ipcRenderer.invoke(InvokeChannels.aiTestKey),
    start: (request) =>
      ipcRenderer.invoke(InvokeChannels.aiStart, {
        runId: request.runId,
        conversationId: request.conversationId,
        mode: request.mode,
        text: request.text,
        contextBlocks: [...request.contextBlocks],
        ...(request.limits === undefined
          ? {}
          : {
              limits: {
                maxToolTurns: request.limits.maxToolTurns,
                maxOutputTokens: request.limits.maxOutputTokens,
                taskBudget: request.limits.taskBudget,
              },
            }),
        // Pictures (ADR 0048), plugins' skills (B854) and a photo run's plan tool (B1124): left
        // out here before B1131, so main never saw them.
        ...(request.images === undefined ? {} : { images: [...request.images] }),
        ...(request.pluginTools === undefined ? {} : { pluginTools: [...request.pluginTools] }),
        ...(request.photoRun === true ? { photoRun: true } : {}),
      }),
    cancel: (runId) => ipcRenderer.invoke(InvokeChannels.aiCancel, { runId }),
    toolResult: (runId, result) =>
      ipcRenderer.invoke(InvokeChannels.aiToolResult, {
        runId,
        requestId: result.requestId,
        content: result.content,
        isError: result.isError,
      }),
    newConversation: (conversationId) =>
      ipcRenderer.invoke(InvokeChannels.aiNewConversation, { conversationId }),
    dropConversation: (conversationId) =>
      ipcRenderer.invoke(InvokeChannels.aiDropConversation, { conversationId }),
    onEvent(listener) {
      const handler = (_event: IpcRendererEvent, payload: unknown): void => {
        // Main builds the events; the check only guards the shape.
        if (isAiEventPayload(payload)) {
          listener(payload.runId, payload.event as Parameters<typeof listener>[1]);
        }
      };
      ipcRenderer.on(EventChannels.aiEvent, handler);
      return () => {
        ipcRenderer.removeListener(EventChannels.aiEvent, handler);
      };
    },
  } satisfies AiPlatform,
  fs: {
    readFile: (path) => ipcRenderer.invoke(InvokeChannels.fsReadFile, { path }),
    writeFile: (path, data) => ipcRenderer.invoke(InvokeChannels.fsWriteFile, { path, data }),
    readDir: (path) => ipcRenderer.invoke(InvokeChannels.fsReadDir, { path }),
    exists: (path) => ipcRenderer.invoke(InvokeChannels.fsExists, { path }),
    mkdirp: (path) => ipcRenderer.invoke(InvokeChannels.fsMkdirp, { path }),
    remove: (path) => ipcRenderer.invoke(InvokeChannels.fsRemove, { path }),
  },
  onMenu(listener) {
    const handler = (_event: IpcRendererEvent, command: unknown): void => {
      if (isMenuCommand(command)) listener(command);
    };
    ipcRenderer.on(EventChannels.menu, handler);
    return () => {
      ipcRenderer.removeListener(EventChannels.menu, handler);
    };
  },
  onMenuOpenRecent(listener) {
    const handler = (_event: IpcRendererEvent, payload: unknown): void => {
      if (isMenuOpenRecent(payload)) listener(payload.root);
    };
    ipcRenderer.on(EventChannels.menuOpenRecent, handler);
    return () => {
      ipcRenderer.removeListener(EventChannels.menuOpenRecent, handler);
    };
  },
  onMenuPluginExport(listener) {
    const handler = (_event: IpcRendererEvent, payload: unknown): void => {
      if (isMenuPluginExport(payload)) listener(payload.id);
    };
    ipcRenderer.on(EventChannels.menuPluginExport, handler);
    return () => {
      ipcRenderer.removeListener(EventChannels.menuPluginExport, handler);
    };
  },
  setMenuPluginExports(entries) {
    ipcRenderer.send(EventChannels.setMenuPluginExports, entries);
  },
  onMinecraftProgress(listener) {
    const handler = (_event: IpcRendererEvent, progress: unknown): void => {
      if (isMinecraftProgress(progress)) listener(progress);
    };
    ipcRenderer.on(EventChannels.minecraftProgress, handler);
    return () => {
      ipcRenderer.removeListener(EventChannels.minecraftProgress, handler);
    };
  },
  setDirty(dirty) {
    ipcRenderer.send(EventChannels.setDirty, dirty);
  },
  onCloseRequest(handlers) {
    const handler = (_event: IpcRendererEvent, payload: unknown): void => {
      if (typeof payload !== 'object' || payload === null) return;
      const { id, op } = payload as { id?: unknown; op?: unknown };
      if (typeof id !== 'number') return;
      const answer = (value: boolean): void => {
        ipcRenderer.send(EventChannels.closeAnswer, { id, value });
      };
      if (op === 'report') {
        // Unknown state (a throw or a rejection): let main's prompt ask rather than lose changes.
        let reported: boolean | Promise<boolean> = true;
        try {
          reported = handlers.report();
        } catch {
          reported = true;
        }
        Promise.resolve(reported).then(answer, () => answer(true));
      } else if (op === 'save') {
        handlers.save().then(answer, () => answer(false));
      }
    };
    ipcRenderer.on(EventChannels.closeRequest, handler);
    return () => {
      ipcRenderer.removeListener(EventChannels.closeRequest, handler);
    };
  },
  smokeReady() {
    ipcRenderer.send(EventChannels.smokeReady);
  },
  // The sandboxed preload sees the environment the main process was started with.
  isSmoke: process.env.MSM_SMOKE === '1',
  moreOptionsOpen: process.env.MSM_E2E_MORE_OPTIONS === 'open',
};

contextBridge.exposeInMainWorld('msm', bridge);
