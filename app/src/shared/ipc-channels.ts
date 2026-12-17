/**
 * IPC channel names, kept free of runtime dependencies so that the sandboxed preload can
 * import them without bundling zod. Every channel is versioned: `msm:v<IPC_VERSION>:...`.
 *
 * @packageDocumentation
 */

/** The IPC contract version. Bump it, and every channel prefix, on a breaking change. */
export const IPC_VERSION = 1;

/** Request/response channels, handled with `ipcMain.handle` and called with `invoke`. */
export const InvokeChannels = {
  projectPickDirectory: 'msm:v1:project:pickDirectory',
  projectOpenRoot: 'msm:v1:project:openRoot',
  projectCreateRoot: 'msm:v1:project:createRoot',
  projectCloseRoot: 'msm:v1:project:closeRoot',
  projectCurrentRoot: 'msm:v1:project:currentRoot',
  /** Where Very easy's name-only New puts projects (ADR 0083 D6). */
  projectDefaultParent: 'msm:v1:project:defaultParent',
  projectRecent: 'msm:v1:project:recent',
  projectOpenRecent: 'msm:v1:project:openRecent',
  projectRemoveRecent: 'msm:v1:project:removeRecent',
  /** A recent mod's picture and thing count for Home's Your mods (ADR 0128 D4). */
  projectRecentSummary: 'msm:v1:project:recentSummary',
  projectClearRecent: 'msm:v1:project:clearRecent',
  fsReadFile: 'msm:v1:fs:readFile',
  fsWriteFile: 'msm:v1:fs:writeFile',
  fsReadDir: 'msm:v1:fs:readDir',
  fsExists: 'msm:v1:fs:exists',
  fsMkdirp: 'msm:v1:fs:mkdirp',
  fsRemove: 'msm:v1:fs:remove',
  appInfo: 'msm:v1:app:info',
  dialogConfirmDiscard: 'msm:v1:dialog:confirmDiscard',
  dialogPickFiles: 'msm:v1:dialog:pickFiles',
  dialogSaveFile: 'msm:v1:dialog:saveFile',
  shellShowItemInFolder: 'msm:v1:shell:showItemInFolder',
  shellOpenFolder: 'msm:v1:shell:openFolder',
  targetsReadVendored: 'msm:v1:targets:readVendored',
  settingsGet: 'msm:v1:settings:get',
  settingsSet: 'msm:v1:settings:set',
  minecraftStatus: 'msm:v1:minecraft:status',
  minecraftListLocations: 'msm:v1:minecraft:listLocations',
  minecraftExtract: 'msm:v1:minecraft:extract',
  minecraftReadAsset: 'msm:v1:minecraft:readAsset',
  minecraftListAssets: 'msm:v1:minecraft:listAssets',
  minecraftWorldgenFiles: 'msm:v1:minecraft:worldgenFiles',
  minecraftDataFiles: 'msm:v1:minecraft:dataFiles',
  minecraftNames: 'msm:v1:minecraft:names',
  minecraftAssetObject: 'msm:v1:minecraft:assetObject',
  minecraftStructureTemplates: 'msm:v1:minecraft:structureTemplates',
  minecraftListFiles: 'msm:v1:minecraft:listFiles',
  minecraftReadFile: 'msm:v1:minecraft:readFile',
  minecraftReadFiles: 'msm:v1:minecraft:readFiles',
  minecraftInstallResourcePack: 'msm:v1:minecraft:installResourcePack',
  minecraftListWorlds: 'msm:v1:minecraft:listWorlds',
  minecraftInstallDataPack: 'msm:v1:minecraft:installDataPack',
  mcfunctionCheck: 'msm:v1:mcfunction:check',
  mcfunctionComplete: 'msm:v1:mcfunction:complete',
  exportsPickFolder: 'msm:v1:exports:pickFolder',
  exportsWriteFiles: 'msm:v1:exports:writeFiles',
  exportsRuntimeJar: 'msm:v1:exports:runtimeJar',
  exportsPaperRuntimeJar: 'msm:v1:exports:paperRuntimeJar',
  exportsPaperRhinoJar: 'msm:v1:exports:paperRhinoJar',
  exportsGeckolibJar: 'msm:v1:exports:geckolibJar',
  exportsNeoForgeRuntimeJar: 'msm:v1:exports:neoforgeRuntimeJar',
  exportsNeoForgeGeckolibJar: 'msm:v1:exports:neoforgeGeckolibJar',
  exportsWriteTree: 'msm:v1:exports:writeTree',
  exportsGradleWrapper: 'msm:v1:exports:gradleWrapper',
  exportsScanJavaProject: 'msm:v1:exports:scanJavaProject',
  scriptingTranspile: 'msm:v1:scripting:transpile',
  scriptingCheck: 'msm:v1:scripting:check',
  testInMinecraftStatus: 'msm:v1:testInMinecraft:status',
  testInMinecraftCreateInstance: 'msm:v1:testInMinecraft:createInstance',
  testInMinecraftRun: 'msm:v1:testInMinecraft:run',
  testInMinecraftRunModpack: 'msm:v1:testInMinecraft:runModpack',
  modpacksList: 'msm:v1:modpacks:list',
  modpacksCreate: 'msm:v1:modpacks:create',
  modpacksAddExisting: 'msm:v1:modpacks:addExisting',
  modpacksForget: 'msm:v1:modpacks:forget',
  modpacksRead: 'msm:v1:modpacks:read',
  modpacksWrite: 'msm:v1:modpacks:write',
  modpacksAddProject: 'msm:v1:modpacks:addProject',
  modpacksReadProject: 'msm:v1:modpacks:readProject',
  modpacksMemberSummary: 'msm:v1:modpacks:memberSummary',
  modpacksLookupMod: 'msm:v1:modpacks:lookupMod',
  modpacksCheckMods: 'msm:v1:modpacks:checkMods',
  // ADR 0151 R3 (B1343): Bring in a modpack… in the Modpack Studio.
  modpacksFindMods: 'msm:v1:modpacks:findMods',
  modpacksDownloadFiles: 'msm:v1:modpacks:downloadFiles',
  modpacksBringIn: 'msm:v1:modpacks:bringIn',
  modpacksReadKept: 'msm:v1:modpacks:readKept',
  testInMinecraftPickLauncherProgram: 'msm:v1:testInMinecraft:pickLauncherProgram',
  thumbnailsGet: 'msm:v1:thumbnails:get',
  updatesCheck: 'msm:v1:updates:check',
  updatesInstall: 'msm:v1:updates:install',
  updatesCurrent: 'msm:v1:updates:current',
  appLaunchNotice: 'msm:v1:app:launchNotice',
  /** B870: once after main started the window's page again, what to tell the user. */
  appRecoveryNotice: 'msm:v1:app:recoveryNotice',
  /** B1159 (ADR 0147 D15, A14): the software drawing setting in effect and how the app draws. */
  appDrawing: 'msm:v1:app:drawing',
  /** B1159: saves Draw without the graphics card and restarts the app with it. */
  appSetSoftwareDrawing: 'msm:v1:app:setSoftwareDrawing',
  pluginsList: 'msm:v1:plugins:list',
  pluginsRead: 'msm:v1:plugins:read',
  pluginsOpenFolder: 'msm:v1:plugins:openFolder',
  // ADR 0137 D4, D6, D8, D9 (B843): packages, the lock file, the off switches, safe mode and the
  // network broker. Granted permissions live in main; the renderer asks, never tells.
  /** Every installed or hand-copied plugin with its state, the switches and safe mode. */
  pluginsState: 'msm:v1:plugins:state',
  /** Safe mode alone, cheap enough for first paint (the bar). */
  pluginsSafeMode: 'msm:v1:plugins:safeMode',
  /** Turns third-party plugins back on for this run (leaves safe mode). */
  pluginsLeaveSafeMode: 'msm:v1:plugins:leaveSafeMode',
  /** Asks for a `.msmplugin` with the system dialog and checks it; nothing is installed yet. */
  pluginsPickPackage: 'msm:v1:plugins:pickPackage',
  /** Checks a `.msmplugin` dropped on the window (its path); nothing is installed yet. */
  pluginsStagePackage: 'msm:v1:plugins:stagePackage',
  /** Forgets a checked package the user did not add ("Not now"). */
  pluginsDiscardStaged: 'msm:v1:plugins:discardStaged',
  /** Installs a checked package with the permissions its question showed. */
  pluginsInstall: 'msm:v1:plugins:install',
  /** Removes an installed plugin's package (the version before is removed too). */
  pluginsRemove: 'msm:v1:plugins:remove',
  /** Puts back the version installed before the last update. */
  pluginsRestorePrevious: 'msm:v1:plugins:restorePrevious',
  /** One plugin On or Off, for every mod. */
  pluginsSetEnabled: 'msm:v1:plugins:setEnabled',
  /** All plugins off (one switch). */
  pluginsSetAllOff: 'msm:v1:plugins:setAllOff',
  /** One plugin off for one mod (by the mod's folder). */
  pluginsSetOffForProject: 'msm:v1:plugins:setOffForProject',
  /** A plugin's request through the network broker (ADR 0137 D6). */
  pluginsFetch: 'msm:v1:plugins:fetch',
  // ADR 0137 D11 (B859): dev mode, a plugin being built loaded from its own folder and watched.
  // Dev folders are not in the lock file and are never offered updates.
  /** The folders loaded in dev mode, each with its manifest and the permissions not yet asked. */
  pluginsDevList: 'msm:v1:plugins:devList',
  /** **Load a plugin I am building…**: asks for a folder and starts watching it. */
  pluginsDevAdd: 'msm:v1:plugins:devAdd',
  /** Answers the question about a dev folder's new permissions (asked once for each). */
  pluginsDevAnswer: 'msm:v1:plugins:devAnswer',
  /** Stops loading a dev folder; its files stay where they are. */
  pluginsDevRemove: 'msm:v1:plugins:devRemove',
  // B858 (ADR 0137 D8, D9): Get more, links, updates and recall. Main reads the catalogue's
  // signed index, checks and keeps it; the renderer never reaches the internet itself.
  /** The catalogue's checked index (kept, or read again when due) and its switch. */
  pluginsCatalogue: 'msm:v1:plugins:catalogue',
  /** One picture of a listed plugin, read by main (a PNG as base64). */
  pluginsCataloguePicture: 'msm:v1:plugins:cataloguePicture',
  /** Downloads a listed version, checks it against the signed index and stages it. */
  pluginsStageFromCatalogue: 'msm:v1:plugins:stageFromCatalogue',
  /** Downloads a package from an `https:` link and stages it ("Not checked by MCSuperMods"). */
  pluginsStageFromLink: 'msm:v1:plugins:stageFromLink',
  /** Settings > Plugins > Look for plugin updates (at most once a day, ADR 0137 D9). */
  pluginsSetLookForUpdates: 'msm:v1:plugins:setLookForUpdates',
  // ADR 0161 D4, D5, D8 (B1456): My templates in `<msmHome>/templates/` and the templates
  // catalogue, both main's; the window sends and gets packages as entries, never a folder.
  templatesList: 'msm:v1:templates:list',
  templatesPicture: 'msm:v1:templates:picture',
  templatesRead: 'msm:v1:templates:read',
  templatesSave: 'msm:v1:templates:save',
  templatesRemove: 'msm:v1:templates:remove',
  templatesSaveAsFile: 'msm:v1:templates:saveAsFile',
  /** Share it…: the `.zip` written and the issue form opened in the browser; no request. */
  templatesShare: 'msm:v1:templates:share',
  templatesOpenFile: 'msm:v1:templates:openFile',
  templatesOpenedEntries: 'msm:v1:templates:openedEntries',
  templatesKeep: 'msm:v1:templates:keep',
  templatesCatalogue: 'msm:v1:templates:catalogue',
  templatesCataloguePicture: 'msm:v1:templates:cataloguePicture',
  templatesFromCatalogue: 'msm:v1:templates:fromCatalogue',
  // ADR 0162 D1, D2, D6, D7 (B1475): working together, main's half. The relay's password leaves
  // main only in `link`'s answer; a guest's working folder and received bytes are written here.
  togetherSettings: 'msm:v1:together:settings',
  togetherSetSettings: 'msm:v1:together:setSettings',
  togetherSetRelayPassword: 'msm:v1:together:setRelayPassword',
  togetherClearRelayPassword: 'msm:v1:together:clearRelayPassword',
  togetherBegin: 'msm:v1:together:begin',
  togetherLink: 'msm:v1:together:link',
  togetherEnd: 'msm:v1:together:end',
  togetherFolderCreate: 'msm:v1:together:folderCreate',
  togetherFolderWrite: 'msm:v1:together:folderWrite',
  togetherFolderOpen: 'msm:v1:together:folderOpen',
  togetherBytesBegin: 'msm:v1:together:bytesBegin',
  togetherBytesChunk: 'msm:v1:together:bytesChunk',
  togetherBytesEnd: 'msm:v1:together:bytesEnd',
  togetherBytesAbort: 'msm:v1:together:bytesAbort',
  togetherKeepCopy: 'msm:v1:together:keepCopy',
  aiKeyStatus: 'msm:v1:ai:keyStatus',
  aiSetKey: 'msm:v1:ai:setKey',
  aiClearKey: 'msm:v1:ai:clearKey',
  aiTestKey: 'msm:v1:ai:testKey',
  aiStart: 'msm:v1:ai:start',
  aiCancel: 'msm:v1:ai:cancel',
  aiToolResult: 'msm:v1:ai:toolResult',
  aiNewConversation: 'msm:v1:ai:newConversation',
  aiDropConversation: 'msm:v1:ai:dropConversation',
  // ADR 0093: AI pictures (keys stay in main).
  aiPicturesStatus: 'msm:v1:aiPictures:status',
  aiPicturesSetService: 'msm:v1:aiPictures:setService',
  aiPicturesSetKey: 'msm:v1:aiPictures:setKey',
  aiPicturesClearKey: 'msm:v1:aiPictures:clearKey',
  aiPicturesTestKey: 'msm:v1:aiPictures:testKey',
  aiPicturesGenerate: 'msm:v1:aiPictures:generate',
  aiPicturesCancel: 'msm:v1:aiPictures:cancel',
  aiPicturesCost: 'msm:v1:aiPictures:cost',
  // ADR 0084: one-click Play and Reload.
  playStatus: 'msm:v1:play:status',
  playPlay: 'msm:v1:play:play',
  playReload: 'msm:v1:play:reload',
  playRestart: 'msm:v1:play:restart',
  playNewWorld: 'msm:v1:play:newWorld',
  playRunFunction: 'msm:v1:play:runFunction',
  // ADR 0154 D7: Measure in Minecraft.
  playMeasure: 'msm:v1:play:measure',
  playMeasureResult: 'msm:v1:play:measureResult',
  // ADR 0087: Try it's worlds, read-only.
  tryItListWorlds: 'msm:v1:tryit:listWorlds',
  tryItReadArea: 'msm:v1:tryit:readArea',
  // ADR 0145 D10, D11: Copy a building. The heavy work runs in main's worker.
  copyBuildingReadFile: 'msm:v1:copyBuilding:readFile',
  copyBuildingListWorldBox: 'msm:v1:copyBuilding:listWorldBox',
  copyBuildingReadWorldBox: 'msm:v1:copyBuilding:readWorldBox',
  copyBuildingReadHeights: 'msm:v1:copyBuilding:readHeights',
  copyBuildingVoxelise: 'msm:v1:copyBuilding:voxelise',
  copyBuildingBuildPlan: 'msm:v1:copyBuilding:buildPlan',
  copyBuildingBlockColours: 'msm:v1:copyBuilding:blockColours',
  copyBuildingMesh: 'msm:v1:copyBuilding:mesh',
  copyBuildingMakePieces: 'msm:v1:copyBuilding:makePieces',
  copyBuildingPlaceInSave: 'msm:v1:copyBuilding:placeInSave',
  copyBuildingTakeBackOut: 'msm:v1:copyBuilding:takeBackOut',
  copyBuildingInstallForGame: 'msm:v1:copyBuilding:installForGame',
  copyBuildingExportMcstructure: 'msm:v1:copyBuilding:exportMcstructure',
  copyBuildingCancel: 'msm:v1:copyBuilding:cancel',
  // ADR 0146 D8: Convert a world. Main does every step; its heavy reads run in a process.
  convertWorldListSources: 'msm:v1:convertWorld:listSources',
  convertWorldPlan: 'msm:v1:convertWorld:plan',
  convertWorldStart: 'msm:v1:convertWorld:start',
  convertWorldProgress: 'msm:v1:convertWorld:progress',
  convertWorldCancel: 'msm:v1:convertWorld:cancel',
  convertWorldReport: 'msm:v1:convertWorld:report',
  convertWorldOpenResult: 'msm:v1:convertWorld:openResult',
  // ADR 0151 D1 to D3, D7, D10 (B1240): Bring in a pack or mod, read in a utility process.
  bringInOpen: 'msm:v1:bringIn:open',
  bringInRead: 'msm:v1:bringIn:read',
  bringInClose: 'msm:v1:bringIn:close',
  bringInWriteProject: 'msm:v1:bringIn:writeProject',
  bringInGameSources: 'msm:v1:bringIn:gameSources',
  bringInRegistered: 'msm:v1:bringIn:registered',
  // ADR 0151 R2 (B1258): the changed copy of a mod's jar for the user's own game.
  changedJarMake: 'msm:v1:changedJar:make',
  changedJarFolders: 'msm:v1:changedJar:folders',
  changedJarPutInGame: 'msm:v1:changedJar:putInGame',
  changedJarPlaced: 'msm:v1:changedJar:placed',
  changedJarPutBack: 'msm:v1:changedJar:putBack',
  changedJarSave: 'msm:v1:changedJar:save',
  onlinePacksSearch: 'msm:v1:onlinePacks:search',
  onlinePacksProject: 'msm:v1:onlinePacks:project',
  onlinePacksVersions: 'msm:v1:onlinePacks:versions',
  onlinePacksDownload: 'msm:v1:onlinePacks:download',
  onlinePacksByHash: 'msm:v1:onlinePacks:byHash',
  // ADR 0152 D2, D8, D11, D13 (B1263): Publish to Modrinth; the token stays in main.
  publishTokenStatus: 'msm:v1:publish:tokenStatus',
  publishSetToken: 'msm:v1:publish:setToken',
  publishClearToken: 'msm:v1:publish:clearToken',
  publishCheckToken: 'msm:v1:publish:checkToken',
  publishFindProject: 'msm:v1:publish:findProject',
  publishSlugFree: 'msm:v1:publish:slugFree',
  publishGameVersions: 'msm:v1:publish:gameVersions',
  publishLoaders: 'msm:v1:publish:loaders',
  publishCategories: 'msm:v1:publish:categories',
  publishDryRun: 'msm:v1:publish:dryRun',
  publishSend: 'msm:v1:publish:send',
  publishCancel: 'msm:v1:publish:cancel',
  publishScreenshots: 'msm:v1:publish:screenshots',
  publishScreenshot: 'msm:v1:publish:screenshot',
  // ADR 0153 D2, D8, D9, D11 (B1276): project history in the open mod's `.msm/history/`.
  historyRecord: 'msm:v1:history:record',
  historyList: 'msm:v1:history:list',
  historyRead: 'msm:v1:history:read',
  historyName: 'msm:v1:history:name',
  historyDelete: 'msm:v1:history:delete',
  historySize: 'msm:v1:history:size',
  historyPrune: 'msm:v1:history:prune',
  historyGitLog: 'msm:v1:history:gitLog',
  historyGitRead: 'msm:v1:history:gitRead',
  historySetEnabled: 'msm:v1:history:setEnabled',
  // ADR 0155 D8 (B1311): Export for Bedrock; the assembler runs in main, no path crosses.
  bedrockExportFacts: 'msm:v1:bedrockExport:facts',
  bedrockExportPlan: 'msm:v1:bedrockExport:plan',
  bedrockExportBuild: 'msm:v1:bedrockExport:build',
  bedrockExportPreviewElement: 'msm:v1:bedrockExport:previewElement',
  bedrockExportOpenInMinecraft: 'msm:v1:bedrockExport:openInMinecraft',
  bedrockExportShowInFolder: 'msm:v1:bedrockExport:showInFolder',
  // ADR 0160 D3, D7 (B1432): the editor's plan of a Bedrock or Both project.
  bedrockExportProjectPlan: 'msm:v1:bedrockExport:projectPlan',
  // ADR 0160 D5 (B1434): Test in Bedrock; main writes the development packs, no path crosses.
  bedrockDevStatus: 'msm:v1:bedrockDev:status',
  bedrockDevTest: 'msm:v1:bedrockDev:test',
  bedrockDevReload: 'msm:v1:bedrockDev:reload',
  bedrockDevWorlds: 'msm:v1:bedrockDev:worlds',
  bedrockDevPutInWorld: 'msm:v1:bedrockDev:putInWorld',
  bedrockDevChooseFolder: 'msm:v1:bedrockDev:chooseFolder',
  bedrockDevUseFoundFolder: 'msm:v1:bedrockDev:useFoundFolder',
  /** World backups (ADR 0102 D3). */
  worldBackupsList: 'msm:v1:worldBackups:list',
  worldBackupsRestore: 'msm:v1:worldBackups:restore',
  worldBackupsOpenFolder: 'msm:v1:worldBackups:openFolder',
  /** My style (ADR 0140 D4): `<msmHome>/art/my-style.json`'s text, or `null`, and a notice. */
  artStyleRead: 'msm:v1:artStyle:read',
  /** Checks a style's text with `parseArtStyle` and stores it; problems when refused. */
  artStyleWrite: 'msm:v1:artStyle:write',
  /** Forgets My style (Settings > Pictures > **Forget my style**). */
  artStyleForget: 'msm:v1:artStyle:forget',
  // ADR 0116 D2, D3: Export as a map and builds from the game.
  mapsListWorlds: 'msm:v1:maps:listWorlds',
  mapsExport: 'msm:v1:maps:export',
  mapsListStructureSaves: 'msm:v1:maps:listStructureSaves',
  mapsReadStructureSave: 'msm:v1:maps:readStructureSave',
  guideIndex: 'msm:v1:guide:index',
  guidePage: 'msm:v1:guide:page',
  // ADR 0133: instances for anything (B763; `playPlain`, `openMap` and `curseForgeProfile`
  // answer "not yet" until B766, B767 and B768).
  instancesPlan: 'msm:v1:instances:plan',
  instancesEnsure: 'msm:v1:instances:ensure',
  instancesList: 'msm:v1:instances:list',
  instancesRemove: 'msm:v1:instances:remove',
  instancesShowInFolder: 'msm:v1:instances:showInFolder',
  instancesLaunch: 'msm:v1:instances:launch',
  instancesPlayPlain: 'msm:v1:instances:playPlain',
  instancesOpenMap: 'msm:v1:instances:openMap',
  instancesCurseForgeProfile: 'msm:v1:instances:curseForgeProfile',
  // ADR 0133 D7, D8: the local server.
  localServerStatus: 'msm:v1:localServer:status',
  localServerPrepare: 'msm:v1:localServer:prepare',
  localServerAcceptEula: 'msm:v1:localServer:acceptEula',
  localServerStart: 'msm:v1:localServer:start',
  localServerStop: 'msm:v1:localServer:stop',
  localServerRestart: 'msm:v1:localServer:restart',
  localServerLog: 'msm:v1:localServer:log',
} as const;

/**
 * One-way channels: main to renderer (`menu`, `minecraftProgress`, `updatesStatus`) and
 * renderer to main (the others).
 */
export const EventChannels = {
  /** Main to renderer: a menu command, payload {@link MenuCommand}. */
  menu: 'msm:v1:menu',
  /** Main to renderer: "Open Recent" in the application menu, payload {@link MenuOpenRecent}. */
  menuOpenRecent: 'msm:v1:menu:openRecent',
  /**
   * Main to renderer: a plugin exporter chosen under File > More Exports, payload
   * {@link MenuPluginExport}.
   */
  menuPluginExport: 'msm:v1:menu:pluginExport',
  /**
   * Renderer to main: the plugin exporters File > More Exports lists, payload
   * {@link MenuPluginExports}.
   */
  setMenuPluginExports: 'msm:v1:menu:setPluginExports',
  /** Main to renderer: asset extraction progress, payload {@link MinecraftProgress}. */
  minecraftProgress: 'msm:v1:minecraft:progress',
  /** Renderer to main: the renderer has rendered its first frame (used by smoke mode). */
  smokeReady: 'msm:v1:app:smokeReady',
  /**
   * Renderer to main: the page has started its third-party plugins (none is fine), no payload.
   * Safe mode's start mark is cleared once the page still answers 3 s after this (ADR 0137 D8).
   */
  pluginsStarted: 'msm:v1:plugins:started',
  /**
   * Main to renderer: a folder loaded in dev mode changed (B859; debounced by
   * `PLUGIN_DEV_DEBOUNCE_MS`), payload `DevPluginChange`; the page starts that plugin again.
   */
  pluginsDevChanged: 'msm:v1:plugins:devChanged',
  /** Renderer to main: whether the open project has unsaved changes, payload `boolean`. */
  setDirty: 'msm:v1:app:setDirty',
  /**
   * Main to renderer: the window is closing; report held-back edits and whether anything is
   * unsaved (`op: 'report'`), or save (`op: 'save'`). Payload `{ id: number, op }`.
   */
  closeRequest: 'msm:v1:app:closeRequest',
  /** Renderer to main: the answer to a close request, payload `{ id: number, value: boolean }`. */
  closeAnswer: 'msm:v1:app:closeAnswer',
  /** Main to renderer: the auto-updater's state changed, payload {@link UpdateStatus}. */
  updatesStatus: 'msm:v1:updates:status',
  /** Main to renderer: an event of an AI helper run, payload {@link AiEventPayload}. */
  aiEvent: 'msm:v1:ai:event',
  /** Main to renderer: the Play status changed (ADR 0084 D7), payload `PlayStatus`. */
  playStatusChanged: 'msm:v1:play:statusChanged',
  /** Main to renderer: the local server's status changed (ADR 0133 D7), payload `LocalServerStatus`. */
  localServerStatusChanged: 'msm:v1:localServer:statusChanged',
  /**
   * Main to renderer: a conversion's or a plan's survey's progress (ADR 0146 D8, at most ten a
   * second), payload `ConvertWorldProgress`.
   */
  convertWorldProgress: 'msm:v1:convertWorld:progressChanged',
  /**
   * Main to renderer: how far an open or a write of Bring in a pack or mod is (ADR 0151, B1240;
   * at most ten a second), payload `BringInProgress`.
   */
  bringInProgress: 'msm:v1:bringIn:progressChanged',
  /**
   * Main to renderer: a step of a publish to Modrinth (ADR 0152 D9, B1263), payload
   * `PublishProgress`; never the token.
   */
  publishProgress: 'msm:v1:publish:progress',
  /**
   * Main to renderer: the open mod's history changed (ADR 0153 D5, B1276), payload
   * `HistoryChanged`; the timeline reads the list again.
   */
  historyChanged: 'msm:v1:history:changed',
} as const;

/** The name of an invoke channel. */
export type InvokeChannel = (typeof InvokeChannels)[keyof typeof InvokeChannels];

/** Commands the application menu sends to the renderer. */
export const MENU_COMMANDS = [
  'new',
  'newProjectFromStarter',
  'open',
  'save',
  'undo',
  'redo',
  'importAssets',
  'importStructure',
  'importBlockbench',
  // ADR 0145 D1: File > "Copy a building…".
  'copyBuilding',
  // ADR 0146 D1: File > "Convert a world…".
  'convertWorld',
  // ADR 0151 D1: File > "Bring in a pack or mod…".
  'bringIn',
  // ADR 0151 R3 (B1343): File > "Bring in a modpack…", in the Modpack Studio.
  'bringInModpack',
  // ADR 0161 D4 (B1460): File > "Open a template…".
  'openTemplate',
  'exportResourcePack',
  'exportDataPack',
  'exportCombined',
  'installResourcePack',
  'installDataPack',
  // ADR 0116 D2: File > "Export as a Map…".
  'exportMap',
  // ADR 0155 D1: File > Export > "Export for Bedrock…".
  'exportForBedrock',
  // ADR 0152 D1: File > Export > "Publish to Modrinth…".
  'publishToModrinth',
  // ADR 0153 D4: File > "History…".
  'history',
  // ADR 0162 D1, D3: File > "Work together…" and "Join a mod…".
  'workTogether',
  'joinMod',
  'exportStructures',
  'exportSchematics',
  'exportFabricJar',
  'exportJavaProject',
  'testInMinecraft',
  'settings',
  'renameElement',
  'commandPalette',
  // ADR 0124 D10: Edit > "Search…" (Ctrl/Cmd+K, handled in the renderer).
  'search',
  'checkForUpdates',
  'whatsNew',
  'firstMod',
  'modpacks',
  'newWithAi',
  'pictureToTexture',
  'wishlist',
  'examples',
  'clearRecentProjects',
  'upgradeTarget',
  // ADR 0041 D8: View > "AI Helper".
  'toggleAiHelper',
  // ADR 0043: File > "Create…" opens the Creator.
  'creator',
  // ADR 0086: File > "Surprise Me…" rolls a random mod.
  'surpriseMe',
  // ADR 0084 D1, D6: File > "Play" (F5) and "Reload in Game" (Ctrl/Cmd+R).
  'play',
  'reloadGame',
  // ADR 0085 D13: View > "Try it" (F6), also in File after Play and Reload in Game.
  'tryIt',
  // ADR 0083 D2: View > "Home".
  'home',
  // ADR 0124 D14: Help > "Guide…", the user guide read in the app (as the toolbar's Help).
  'guide',
] as const;

/** A command the application menu sends to the renderer. */
export type MenuCommand = (typeof MENU_COMMANDS)[number];

/** Whether a value is a known menu command. */
export function isMenuCommand(value: unknown): value is MenuCommand {
  return typeof value === 'string' && (MENU_COMMANDS as readonly string[]).includes(value);
}

/** One plugin exporter File > More Exports lists; `enabled` is false while problems block it. */
export interface MenuPluginExportEntry {
  id: string;
  label: string;
  enabled: boolean;
}

/** The payload of {@link EventChannels.setMenuPluginExports}. */
export type MenuPluginExports = MenuPluginExportEntry[];

/** The most plugin exporters the menu lists. */
export const MENU_PLUGIN_EXPORTS_MAX = 32;

/** Whether a value is a well-formed {@link MenuPluginExports} payload. */
export function isMenuPluginExports(value: unknown): value is MenuPluginExports {
  return (
    Array.isArray(value) &&
    value.length <= MENU_PLUGIN_EXPORTS_MAX &&
    value.every((entry) => {
      if (typeof entry !== 'object' || entry === null) return false;
      const { id, label, enabled } = entry as Record<string, unknown>;
      return (
        typeof id === 'string' &&
        id.length > 0 &&
        id.length <= 200 &&
        typeof label === 'string' &&
        label.length > 0 &&
        label.length <= 120 &&
        typeof enabled === 'boolean'
      );
    })
  );
}

/** The payload of {@link EventChannels.menuPluginExport}: the exporter id. */
export interface MenuPluginExport {
  id: string;
}

/** Whether a value is a well-formed {@link MenuPluginExport} payload. */
export function isMenuPluginExport(value: unknown): value is MenuPluginExport {
  if (typeof value !== 'object' || value === null) return false;
  const id = (value as Record<string, unknown>).id;
  return typeof id === 'string' && id.length > 0 && id.length <= 200;
}

/** The payload of {@link EventChannels.menuOpenRecent}: the recent project's root. */
export interface MenuOpenRecent {
  root: string;
}

/** Whether a value is a well-formed {@link MenuOpenRecent} payload. */
export function isMenuOpenRecent(value: unknown): value is MenuOpenRecent {
  if (typeof value !== 'object' || value === null) return false;
  const root = (value as Record<string, unknown>).root;
  return typeof root === 'string' && root.length > 0 && root.length <= 4096;
}

/** The `type` of every AI helper run event (`AiEvent` in `@msm/ai`, ADR 0041 D3). */
export const AI_EVENT_TYPES = [
  'turn_start',
  'text_delta',
  'thinking_delta',
  'tool_request',
  'tool_done',
  'usage',
  'fallback',
  'done',
] as const;

/**
 * The payload of {@link EventChannels.aiEvent}: one event of the run `runId`. `event` is an
 * `AiEvent` of `@msm/ai`; this file stays free of that dependency for the preload.
 */
export interface AiEventPayload<E extends { type: string } = { type: string }> {
  runId: string;
  event: E;
}

/**
 * A cheap shape check of an {@link AiEventPayload} for the preload: a run id and an event
 * whose `type` is known. Main builds the events itself, so the full schema is not repeated.
 */
export function isAiEventPayload(value: unknown): value is AiEventPayload {
  if (typeof value !== 'object' || value === null) return false;
  const record = value as Record<string, unknown>;
  if (typeof record.runId !== 'string' || record.runId === '') return false;
  const event = record.event;
  if (typeof event !== 'object' || event === null) return false;
  const type = (event as Record<string, unknown>).type;
  return typeof type === 'string' && (AI_EVENT_TYPES as readonly string[]).includes(type);
}

/** The Play status states (`PlayGameState` in `platform.ts`, ADR 0084 D7). */
export const PLAY_GAME_STATES = [
  'no-prism',
  'not-running',
  'starting',
  'test-world',
  'game-world',
  'other-world',
] as const;

/**
 * A cheap shape check of a Play status push for the preload: the fields the chip reads. Main
 * builds the status itself, so the full schema is not repeated.
 */
export function isPlayStatusPayload(value: unknown): value is {
  targetId: string;
  state: (typeof PLAY_GAME_STATES)[number];
  label: string;
} {
  if (typeof value !== 'object' || value === null) return false;
  const record = value as Record<string, unknown>;
  return (
    typeof record.targetId === 'string' &&
    typeof record.label === 'string' &&
    typeof record.state === 'string' &&
    (PLAY_GAME_STATES as readonly string[]).includes(record.state) &&
    typeof record.canReload === 'boolean' &&
    Array.isArray(record.restartNeeded)
  );
}

/** The local server's states (`LocalServerState` in `platform.ts`, ADR 0133 D7). */
export const LOCAL_SERVER_STATES = [
  'stopped',
  'preparing',
  'starting',
  'downloading',
  'running',
  'stopping',
  'eula-needed',
  'port-taken',
  'crashed',
] as const;

/**
 * A cheap shape check of a local server status push for the preload: the fields the panel
 * reads first. Main builds the status itself, so the full schema is not repeated.
 */
export function isLocalServerStatusPayload(value: unknown): value is {
  state: (typeof LOCAL_SERVER_STATES)[number];
  label: string;
  logSeq: number;
} {
  if (typeof value !== 'object' || value === null) return false;
  const record = value as Record<string, unknown>;
  return (
    typeof record.state === 'string' &&
    (LOCAL_SERVER_STATES as readonly string[]).includes(record.state) &&
    typeof record.label === 'string' &&
    typeof record.logSeq === 'number' &&
    Number.isInteger(record.logSeq) &&
    record.logSeq >= 0 &&
    Array.isArray(record.addresses)
  );
}

/**
 * Whether a convert-world progress payload has the fields the window reads (main builds it;
 * the preload checks it before handing it on).
 */
export function isConvertWorldProgressPayload(value: unknown): value is {
  id: string;
  step: string;
  message: string;
  percent: number | null;
  beat: number;
} {
  if (typeof value !== 'object' || value === null) return false;
  const record = value as Record<string, unknown>;
  return (
    typeof record.id === 'string' &&
    typeof record.step === 'string' &&
    typeof record.message === 'string' &&
    (record.percent === null || typeof record.percent === 'number') &&
    (record.run === null || typeof record.run === 'number') &&
    typeof record.elapsedMs === 'number' &&
    typeof record.quietMs === 'number' &&
    typeof record.beat === 'number'
  );
}

/**
 * Whether a bring-in progress payload has the fields the window reads (main builds it; the
 * preload checks it before handing it on).
 */
export function isBringInProgressPayload(value: unknown): value is {
  id: string;
  step: 'reading' | 'copying';
  done: number;
  total: number;
} {
  if (typeof value !== 'object' || value === null) return false;
  const record = value as Record<string, unknown>;
  return (
    typeof record.id === 'string' &&
    (record.step === 'reading' || record.step === 'copying') &&
    typeof record.done === 'number' &&
    typeof record.total === 'number'
  );
}

/**
 * Whether a publish progress payload has the fields the window reads (main builds it; the
 * preload checks it before handing it on).
 */
export function isPublishProgressPayload(value: unknown): value is {
  hash: string;
  index: number;
  total: number;
  kind: string;
  route: string | null;
  bodyLength: number;
  state: 'sending' | 'sent' | 'waiting';
} {
  if (typeof value !== 'object' || value === null) return false;
  const record = value as Record<string, unknown>;
  return (
    typeof record.hash === 'string' &&
    typeof record.index === 'number' &&
    typeof record.total === 'number' &&
    typeof record.kind === 'string' &&
    (record.route === null || typeof record.route === 'string') &&
    typeof record.bodyLength === 'number' &&
    (record.state === 'sending' || record.state === 'sent' || record.state === 'waiting')
  );
}

/**
 * The vendored data files of a target that the renderer may read. The last three are a change
 * set kept as vendored data (ADR 0158 A6), which only a target whose `loadChanges` reads them
 * has; asking another target for one is an error.
 */
export const VENDORED_KEYS = [
  'vanillaMcdocSymbols',
  'mcmetaRegistries',
  'mcmetaVersion',
  'mcmetaCommands',
  'mcmetaBlocks',
  'changesGenerated',
  'changesCurated',
  'changesVanillaFiles',
] as const;

/** A vendored data file key. */
export type VendoredKeyName = (typeof VENDORED_KEYS)[number];

/** The phases of client-jar asset extraction, in order. */
export const MINECRAFT_PROGRESS_PHASES = ['reading', 'extracting', 'writing', 'done'] as const;

/** Asset extraction progress, sent on {@link EventChannels.minecraftProgress}. */
export interface MinecraftProgress {
  /** The Minecraft version being extracted. */
  mcVersion: string;
  phase: (typeof MINECRAFT_PROGRESS_PHASES)[number];
  /** Units done so far in this phase (files written in `writing`, otherwise 0 or 1). */
  done: number;
  /** Units in this phase. */
  total: number;
}

/** Whether a value is a well-formed {@link MinecraftProgress} payload. */
export function isMinecraftProgress(value: unknown): value is MinecraftProgress {
  if (typeof value !== 'object' || value === null) return false;
  const record = value as Record<string, unknown>;
  return (
    typeof record.mcVersion === 'string' &&
    typeof record.phase === 'string' &&
    (MINECRAFT_PROGRESS_PHASES as readonly string[]).includes(record.phase) &&
    typeof record.done === 'number' &&
    typeof record.total === 'number'
  );
}

/** Why the auto-updater is inactive in this run. */
export const UPDATE_DISABLED_REASONS = [
  /** Running from source (`app.isPackaged` is false). */
  'not-packaged',
  /** Only the Windows installer updates itself (releases are Windows only, ADR 0013). */
  'unsupported-platform',
  /** Smoke and end-to-end runs (`MSM_SMOKE`, `MSM_E2E_*`). */
  'test-run',
] as const;

/** Why the auto-updater is inactive. */
export type UpdateDisabledReason = (typeof UPDATE_DISABLED_REASONS)[number];

/**
 * The longest `error` status message that may cross IPC. Main sends short, sanitised text
 * only; the full error goes to the updater log file.
 */
export const UPDATE_STATUS_MESSAGE_MAX = 300;

/**
 * The longest release notes text that may cross IPC (Markdown made in main from the update
 * feed; longer notes are cut).
 */
export const UPDATE_NOTES_MAX = 20_000;

/** The auto-updater's state (ADR 0018), sent on {@link EventChannels.updatesStatus}. */
export type UpdateStatus =
  | { state: 'idle' }
  | { state: 'checking' }
  | { state: 'available'; version: string; notes?: string }
  | { state: 'not-available'; reason?: UpdateNotAvailableReason }
  | { state: 'downloading'; percent: number; version?: string }
  | { state: 'downloaded'; version: string; notes?: string }
  | { state: 'error'; message: string }
  | { state: 'disabled'; reason: UpdateDisabledReason };

/**
 * Why a check found nothing newer, when it is not simply "up to date":
 * `no-published-release` means the update feed has no published (non-draft) release at all.
 */
export type UpdateNotAvailableReason = 'no-published-release';

/** Whether a value is a well-formed {@link UpdateStatus} payload. */
export function isUpdateStatus(value: unknown): value is UpdateStatus {
  if (typeof value !== 'object' || value === null) return false;
  const record = value as Record<string, unknown>;
  switch (record.state) {
    case 'idle':
    case 'checking':
      return true;
    case 'not-available':
      return record.reason === undefined || record.reason === 'no-published-release';
    case 'available':
    case 'downloaded':
      return (
        typeof record.version === 'string' &&
        (record.notes === undefined ||
          (typeof record.notes === 'string' && record.notes.length <= UPDATE_NOTES_MAX))
      );
    case 'downloading':
      return (
        typeof record.percent === 'number' &&
        Number.isFinite(record.percent) &&
        (record.version === undefined || typeof record.version === 'string')
      );
    case 'error':
      return (
        typeof record.message === 'string' && record.message.length <= UPDATE_STATUS_MESSAGE_MAX
      );
    case 'disabled':
      return (
        typeof record.reason === 'string' &&
        (UPDATE_DISABLED_REASONS as readonly string[]).includes(record.reason)
      );
    default:
      return false;
  }
}

/**
 * The contribution points an external plugin may declare in `msm-plugin.json`
 * (`capabilities`, ADR 0035 D2).
 */
export const PLUGIN_CAPABILITIES = [
  'elementKinds',
  'elementTemplates',
  'projectStarters',
  'examples',
  'validators',
  'exporters',
  'importers',
] as const;

/** A capability an external plugin may declare. */
export type PluginCapability = (typeof PLUGIN_CAPABILITIES)[number];

/**
 * Contribution points external plugins cannot use in 1.0 (ADR 0035 D2): they are host-side
 * (`editors`, `commands`) or carry vendored data (`targets`). The host ignores them with a
 * `plugin.capability-unsupported` warning.
 */
export const UNSUPPORTED_PLUGIN_CAPABILITIES = ['editors', 'commands', 'targets'] as const;

/** The largest plugin bundle (`main`) main reads, in bytes (ADR 0035 D1). */
export const PLUGIN_MAIN_MAX_BYTES = 4 * 1024 * 1024;

/** The largest schema file (`schemas[]`) main reads, in bytes (ADR 0035 D1). */
export const PLUGIN_SCHEMA_MAX_BYTES = 8 * 1024 * 1024;

/** The most schema files one manifest may list. */
export const PLUGIN_SCHEMAS_MAX = 16;

/** The most plugin folders main lists. */
export const PLUGINS_MAX = 64;

/** The largest manifest `data` file (Tier 1 points, ADR 0137 D1) main reads, in bytes. */
export const PLUGIN_DATA_MAX_BYTES = 1024 * 1024;

/** The largest `locales/<language>.json` file main reads, in bytes. */
export const PLUGIN_LOCALE_MAX_BYTES = 256 * 1024;

/** The most locale files one manifest may list (as `MANIFEST_LIMITS.locales`). */
export const PLUGIN_LOCALES_MAX = 32;

/** The file extension of a plugin package (ADR 0137 D8, D9): a zip with the manifest at its root. */
export const PLUGIN_PACKAGE_EXTENSION = 'msmplugin';

/** The largest package, packed, in bytes. */
export const PLUGIN_PACKAGE_MAX_BYTES = 20 * 1024 * 1024;

/** The largest package, unpacked (every file together), in bytes. */
export const PLUGIN_PACKAGE_UNPACKED_MAX_BYTES = 60 * 1024 * 1024;

/** The most files (and folders) one package may hold. */
export const PLUGIN_PACKAGE_FILES_MAX = 2000;

/** The largest request body a plugin may send through the broker, in bytes. */
export const PLUGIN_FETCH_BODY_MAX_BYTES = 256 * 1024;

/** The largest answer the broker hands back, in bytes (as `APP_PLUGIN_LIMITS.fetchResponseBytes`). */
export const PLUGIN_FETCH_RESPONSE_MAX_BYTES = 10 * 1024 * 1024;

/** The most request headers a plugin may send through the broker. */
export const PLUGIN_FETCH_HEADERS_MAX = 32;

/** The longest URL the broker takes, in characters. */
export const PLUGIN_FETCH_URL_MAX = 2048;

/**
 * Where a plugin came from: a package file, a link, the catalogue, or a folder copied into
 * `<msmHome>/plugins/` by hand (not pinned and granted no permissions; how plugins were added
 * before ADR 0137), or a folder loaded in `dev` mode (ADR 0137 D11: a plugin being built,
 * watched, not in the lock file and never offered updates).
 */
export const PLUGIN_SOURCES = ['file', 'link', 'catalogue', 'folder', 'dev'] as const;

/**
 * How long main waits after the last file event of a folder loaded in dev mode before it tells
 * the page (ADR 0137 D11, B859): one save can come as several events (Windows' `fs.watch`
 * reports a save more than once; verify at implementation), and a build writes several files.
 */
export const PLUGIN_DEV_DEBOUNCE_MS = 50;

/** Folders that can be loaded in dev mode at once. */
export const PLUGIN_DEV_FOLDERS_MAX = 8;

/** Whether a payload of `pluginsDevChanged` has the shape of a `DevPluginChange`. */
export function isPluginDevChangePayload(value: unknown): boolean {
  if (typeof value !== 'object' || value === null) return false;
  const record = value as Record<string, unknown>;
  const plugin = record.plugin as Record<string, unknown> | null | undefined;
  return (
    typeof record.id === 'string' &&
    typeof record.changedAt === 'number' &&
    typeof record.events === 'number' &&
    typeof plugin === 'object' &&
    plugin !== null &&
    typeof plugin.id === 'string' &&
    typeof plugin.path === 'string'
  );
}

/** One of {@link PLUGIN_SOURCES}. */
export type PluginSource = (typeof PLUGIN_SOURCES)[number];

/**
 * A plugin's state as main sees it: `on`, or the first reason it does not start: turned `off`
 * by the user, `all-off`, `safe-mode`, `off-for-this-run` (the window stopped twice), `changed`
 * since it was installed, `recalled` by the catalogue (B858), `invalid` (its manifest), or
 * `missing` (in the lock file, but its folder is gone).
 */
export const PLUGIN_STATUSES = [
  'on',
  'off',
  'all-off',
  'safe-mode',
  'off-for-this-run',
  'changed',
  'recalled',
  'invalid',
  'missing',
] as const;

/** One of {@link PLUGIN_STATUSES}. */
export type PluginStatus = (typeof PLUGIN_STATUSES)[number];

/**
 * Why safe mode is on: the `--safe-mode` flag, two `failed-starts` in a row (ADR 0137 D8), or
 * the window `stopped-twice` in this run (B870's crash recovery).
 */
export const SAFE_MODE_REASONS = ['flag', 'failed-starts', 'stopped-twice'] as const;

/** One of {@link SAFE_MODE_REASONS}. */
export type SafeModeReason = (typeof SAFE_MODE_REASONS)[number];

/**
 * Why the broker refused a request (ADR 0137 D6), beside its `PluginCallErrorCode`:
 * `not-https`, `bad-url`, `address-literal`, `host-not-approved`, `private-address` (a name that
 * resolves to loopback, a private range and the like), `redirect-other-host`, `too-many-redirects`,
 * `bad-header`, `body-too-large`, `response-too-large`, `rate-limit`, `timeout`, `network-error`,
 * `plugin-off` (the plugin is not running or has no `network` permission).
 */
export const BROKER_REFUSALS = [
  'not-https',
  'bad-url',
  'address-literal',
  'host-not-approved',
  'private-address',
  'redirect-other-host',
  'too-many-redirects',
  'bad-header',
  'body-too-large',
  'response-too-large',
  'rate-limit',
  'timeout',
  'network-error',
  'plugin-off',
] as const;

/** One of {@link BROKER_REFUSALS}. */
export type BrokerRefusal = (typeof BROKER_REFUSALS)[number];

/** Problem codes of external plugin loading and calls (ADR 0035; Phase 7 plan). */
export const PluginProblemCodes = {
  /** `msm-plugin.json` is missing, not JSON, or breaks the manifest rules. */
  manifestInvalid: 'plugin.manifest-invalid',
  /** The manifest's `apiVersion` range excludes this build's plugin API version. */
  apiIncompatible: 'plugin.api-incompatible',
  /** The bundle or a schema file is over its size limit. */
  tooLarge: 'plugin.too-large',
  /** An id of the plugin uses the `minecraft` or `msm` namespace. */
  reservedNamespace: 'plugin.reserved-namespace',
  /** The bundle contributes a point the manifest does not declare. */
  capabilityMissing: 'plugin.capability-missing',
  /** The bundle contributes `editors`, `commands` or `targets` (ignored; a warning). */
  capabilityUnsupported: 'plugin.capability-unsupported',
  /** The plugin was not loaded: an id clashes, its schemas leave its namespace, or similar. */
  refused: 'plugin.refused',
  /** The plugin's worker threw, failed to start, or a call threw. */
  crashed: 'plugin.crashed',
  /** The plugin did not start or answer within its deadline. */
  timeout: 'plugin.timeout',
  /** An element's kind belongs to a plugin that is not running (blocks export). */
  unavailable: 'plugin.unavailable',
  /** A plugin function returned something other than JSON or `Uint8Array`. */
  badResult: 'plugin.bad-result',
  /** A `.msmplugin` is not a package main accepts (ADR 0137 D8: paths, links, limits, manifest). */
  packageInvalid: 'plugin.package-invalid',
  /** An installed plugin's files differ from those recorded at install (it stays off). */
  changedSinceInstall: 'plugin.changed-since-install',
  /** The user turned the plugin off, or all plugins off. */
  off: 'plugin.off',
  /** Safe mode is on: every third-party plugin is off for this run. */
  safeMode: 'plugin.safe-mode',
  /** The catalogue recalled this version (ADR 0137 D8, B858): it stays off, nothing is removed. */
  recalled: 'plugin.recalled',
} as const;

/** One of the `plugin.*` problem codes. */
export type PluginProblemCode = (typeof PluginProblemCodes)[keyof typeof PluginProblemCodes];

/** Whether a history change payload has the fields the window reads (B1276). */
export function isHistoryChangedPayload(value: unknown): value is {
  reason: 'recorded' | 'named' | 'deleted' | 'pruned' | 'enabled';
  id?: string;
} {
  if (typeof value !== 'object' || value === null) return false;
  const { reason, id } = value as Record<string, unknown>;
  return (
    (reason === 'recorded' ||
      reason === 'named' ||
      reason === 'deleted' ||
      reason === 'pruned' ||
      reason === 'enabled') &&
    (id === undefined || (typeof id === 'string' && id.length <= 128))
  );
}
