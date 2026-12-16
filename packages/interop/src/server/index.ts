/**
 * The local server (ADR 0133 D7 to D10): its folder layout and marker (`layout.ts`,
 * `ensureServer`, `acceptServerEula`, `planServerStart`, `listServers`), the Fabric server
 * launcher's download cache, start command and log states (`fabric-launcher.ts`), Paper's
 * pinned build from PaperMC's service and its start command (`paper.ts`, ADR 0134 D7), the Java
 * search (`java.ts`), `server.properties` (`properties.ts`) and the EULA (`eula.ts`). Pure over
 * an injected file system, downloader and hashers; the app's main process starts and stops the
 * server.
 */

export { ServerError, type ServerErrorCode } from './errors';
export {
  EULA_FILE,
  EULA_URL,
  type EulaAcceptance,
  type EulaState,
  eulaAccepted,
  eulaText,
  isEulaAcceptance,
  readEula,
  writeEulaAcceptance,
} from './eula';
export {
  cachedServerLauncher,
  DEFAULT_SERVER_MEMORY_MB,
  FABRIC_INSTALLER_VERSIONS_URL,
  FABRIC_META,
  latestStableInstaller,
  plainLogLine,
  SERVER_LAUNCHER_CACHE,
  SERVER_LAUNCHER_FILE,
  SERVER_LAUNCHER_RECORD,
  SERVER_STOP_LINE,
  type ServerLauncherCacheDeps,
  type ServerLauncherJar,
  type ServerLauncherWanted,
  type ServerLogState,
  type ServerStartCommand,
  serverLauncherUrl,
  serverLogState,
  serverStartCommand,
  serverStateAfter,
} from './fabric-launcher';
export {
  type FindJavaDeps,
  type FindJavaResult,
  findJava,
  type JavaCandidate,
  type JavaSearchEnv,
  type JavaSource,
  javaMajor,
  parseJavaVersionOutput,
  parseReleaseFile,
} from './java';
export {
  acceptServerEula,
  type EnsuredServer,
  type EnsureServerDeps,
  type EnsureServerOptions,
  ensureServer,
  isPluginFileName,
  listServers,
  type ManagedServerEntry,
  PAPER_BSTATS_CONFIG,
  PAPER_PLUGINS_FOLDER,
  type PaperServerSetup,
  parseServerMarker,
  placeServer,
  planServerStart,
  readServerMarker,
  SERVER_MARKER,
  SERVER_MARKER_FORMAT,
  SERVERS_FOLDER,
  type ServerKind,
  type ServerMarker,
  type ServerPlacement,
  type ServerStartPlan,
  serverDisplayName,
  serverFolderBase,
  serverMarkerText,
  serversFolder,
} from './layout';
export {
  isNeoForgeStartFailure,
  neoforgeArgsFile,
  neoforgeInstalledMarker,
  neoforgeServerInstalled,
  neoforgeStartCommand,
} from './neoforge';
export {
  cachedNeoForgeInstaller,
  NEOFORGE_INSTALLER_CACHE,
  NEOFORGE_INSTALLER_MAX_BYTES,
  type NeoForgeInstallerCacheDeps,
  neoforgeInstallerPath,
  neoforgeInstallServerArgs,
} from './neoforge-installer';
export {
  cachedPaperServer,
  isPaperUrl,
  MSM_REPOSITORY,
  PAPER_FILL,
  PAPER_HOSTS,
  PAPER_MAX_BYTES,
  PAPER_SERVER_CACHE,
  PAPER_SERVER_FILE,
  type PaperBuildWanted,
  type PaperDownload,
  type PaperFetch,
  type PaperServerCacheDeps,
  type PaperServerJar,
  paperBuildDir,
  paperBuildUrl,
  paperDownloader,
  paperJarPath,
  paperStartCommand,
  paperUserAgent,
  parsePaperBuild,
} from './paper';
export {
  type AppliedServerProperties,
  applyServerProperties,
  DEFAULT_SERVER_PORT,
  GAME_PROPERTY_DEFAULTS,
  MSM_SERVER_KEYS,
  type MsmServerKey,
  parseProperties,
  propertyLine,
  SERVER_PROPERTIES_FILE,
  type ServerSettings,
  serverPropertyValues,
  setProperties,
} from './properties';
