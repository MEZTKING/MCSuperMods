/**
 * `@msm/plugin-kit`: what a plugin maker installs to build, check, pack and test an
 * MCSuperMods plugin (ADR 0137 D11). The `msm-plugin` command does the first three; this module
 * offers them as functions, and `createTestHost` for Vitest tests that speak the app's plugin
 * protocol in process.
 *
 * @packageDocumentation
 */

export type { ApiUse } from './api-use.ts';
export { apiUseOf, importedApiNames } from './api-use.ts';
export type { BuildOptions, BuildResult } from './build.ts';
export { BuildError, buildPlugin } from './build.ts';
export { BundleError, loadBundle } from './bundle.ts';
export type { CheckOptions, CheckProblem, CheckReport, CheckSeverity } from './check.ts';
export { checkPlugin, looksLikeId } from './check.ts';
export { formatReport, KIT_VERSION, main, pluginFolders } from './cli.ts';
export type { StoredValues } from './harness/services.ts';
export { HostCallError } from './harness/services.ts';
export type {
  CallOptions,
  ExchangeEntry,
  HeldView,
  RecordedCall,
  RenderOptions,
  SendOptions,
  TestBundle,
  TestElement,
  TestHost,
  TestHostOptions,
  TestViewEvent,
} from './harness/test-host.ts';
export { createTestHost, PluginTestError, testProject } from './harness/test-host.ts';
export type { ContributionDescription, PluginDescription } from './harness/worker.ts';
export type { PackOptions, PackResult } from './pack.ts';
export { PackError, packageFileName, packPlugin, sha256Hex } from './pack.ts';
export {
  HOST_CALL_DEADLINES_MS,
  PLUGIN_FILE_LIMITS,
  SANDBOX_DEADLINES,
  type SandboxMethod,
  USER_ACTION_CALLS,
} from './rules.ts';
export type { ZipEntry } from './zip.ts';
export { writeZip } from './zip.ts';
