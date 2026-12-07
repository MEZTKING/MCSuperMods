/**
 * Copies the runtime's script engine (B1013) and client classes (B1014) into the Java project eject
 * (ADR 0142 D10 as amended).
 *
 * Usage:
 *   node tools/sync-runtime-sources/index.ts [--check] [--root <repo-root>]
 *
 * Reads `engine-mod/src/main/java/dev/mcsupermods/runtime/scripting/*.java`, the seven script
 * Mixins in `mixin/` ({@link SCRIPT_MIXINS}), `engine-mod/gradle.properties` (`mod_version`,
 * `rhino_version`) and the repository's `LICENSE`, and writes two TypeScript modules:
 *
 * - `packages/targets/mc-26.3/src/java-project/runtime-sources.generated.ts`: the sources as
 *   template literals, byte for byte, with the runtime version they come from. The 26.3 Java
 *   generator copies them into an ejected project with only the runtime's package names
 *   rewritten (`ScriptingClosureTest` in `engine-mod` keeps them free of any other runtime name).
 * - `packages/exporters/src/java-project/runtime-facts.generated.ts`: the Rhino version the
 *   eject nests and the MIT notice its copies carry.
 *
 * - `packages/targets/mc-26.3/src/java-project/runtime-client-sources.generated.ts` (B1014): the
 *   client batch's classes and their 26.3 seams ({@link CLIENT_SOURCES}, {@link CLIENT_SEAMS}),
 *   byte for byte, which the generator copies with the eject's own names.
 *
 * With `--check` nothing is written: it exits 1 when either file differs from what it would
 * write (run it after changing `scripting/`, the seven Mixins, the Rhino version or the
 * runtime's `mod_version`). `sync-runtime-sources.test.ts` makes the same check.
 */
import { readdirSync, readFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';
import { writeFileAtomic } from '../shared/download.ts';

export const REPO_ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..', '..');

/** The runtime's Java root, relative to the repository. */
export const RUNTIME_JAVA = 'engine-mod/src/main/java/dev/mcsupermods/runtime';

/**
 * The Mixins that feed script events (ADR 0111 D3, ADR 0096 D3): they call only `scripting/`,
 * so the eject copies them with it. The order of `msm_runtime.mixins.json`.
 */
export const SCRIPT_MIXINS = [
  'AdvancementMixin',
  'AdvancementRewardsMixin',
  'BlockItemPlaceMixin',
  'ConsumeMixin',
  'CraftedMixin',
  'ItemPickupMixin',
  'ServerExplosionMixin',
] as const;

/**
 * The runtime classes the eject copies for the client batch, key binds and the HUD (ADR 0142 D10,
 * B1014), relative to {@link RUNTIME_JAVA}. The 26.3 Java generator rewrites their package names
 * and the few names the eject gives its own classes (`java-project/runtime-copies.ts`).
 */
export const CLIENT_SOURCES = [
  'client/blockentity/BlockEntityClient.java',
  'client/blockentity/MsmDisplayRenderer.java',
  'client/emitter/EmitterClient.java',
  'client/emitter/EmitterMath.java',
  'client/fluid/FluidFogTable.java',
  'client/fog/FogRendererMixin.java',
  'client/mob/AimPose.java',
  'client/portal/PortalClient.java',
  'client/portal/PortalCurve.java',
  'client/screen/DrawnSlot.java',
  'client/screen/MsmScreen.java',
  'client/screen/ScreenClient.java',
  'client/screen/ScreenGeometry.java',
  'client/screen/ScreenPictures.java',
  'client/vanilla/GeoAnimationBaker.java',
  'client/vanilla/GeoModelBaker.java',
  'components/ClientComponents.java',
  'loader/MsmCodecs.java',
  'loader/ScreenDefinition.java',
  'model/GeoAnimationClip.java',
  'model/GeoAnimationReader.java',
  'model/GeoMesh.java',
  'model/GeoMeshReader.java',
  'registry/container/SlotMaker.java',
  'registry/container/SlotRole.java',
  'registry/display/BlockAnimPayload.java',
  'registry/display/BlockDisplays.java',
  'registry/display/DisplayPose.java',
  'registry/display/DisplaySync.java',
  'registry/display/MsmDisplayBlockEntity.java',
  'registry/machine/MachineRecipeFormat.java',
  'registry/mob/MobHeldItems.java',
  'registry/screen/MsmScreenMenu.java',
  'registry/screen/MsmScreens.java',
  'registry/screen/QuickMoveOrder.java',
  'registry/screen/ScreenLayout.java',
  'registry/screen/ScreenOpening.java',
  'registry/screen/ScreenResultSlot.java',
  'registry/screen/ScreenSlot.java',
] as const;

/** The 26.3 version seams the eject copies with them, relative to {@link SEAMS_26_3}. */
export const CLIENT_SEAMS = [
  'client/HudRegistration.java',
  'client/blockentity/BlockEntityRendererRegistration.java',
  'client/fluid/FluidFog.java',
  'client/screen/ScreenDraw.java',
  'client/screen/ScreenRegistration.java',
  'client/screen/VersionedContainerScreen.java',
  'registry/container/SlotFactory.java',
] as const;

/** The runtime's 26.3 overlay, relative to the repository. */
export const SEAMS_26_3 = 'engine-mod/src/mc/26.3/java/dev/mcsupermods/runtime';

/** Where the generated modules go, relative to the repository. */
export const OUTPUTS = {
  sources: 'packages/targets/mc-26.3/src/java-project/runtime-sources.generated.ts',
  facts: 'packages/exporters/src/java-project/runtime-facts.generated.ts',
  client: 'packages/targets/mc-26.3/src/java-project/runtime-client-sources.generated.ts',
} as const;

/** One generated module. */
export interface GeneratedModule {
  /** Relative to the repository. */
  path: string;
  text: string;
}

/** `text` as a template literal: backslashes, backticks and `${` escaped. */
export function templateLiteral(text: string): string {
  return `\`${text.replaceAll('\\', '\\\\').replaceAll('`', '\\`').replaceAll('${', '\\${')}\``;
}

/** A single-quoted TypeScript string of a plain value (letters, digits, dots, dashes). */
function quoted(value: string): string {
  if (!/^[A-Za-z0-9._+-]+$/.test(value)) throw new Error(`unexpected value '${value}'`);
  return `'${value}'`;
}

/** The value of `key` in a Java properties file's text. */
export function propertyOf(text: string, key: string): string {
  for (const line of text.split(/\r?\n/)) {
    const match = /^\s*([^#!=:\s]+)\s*[=:]\s*(.*?)\s*$/.exec(line);
    if (match !== null && match[1] === key) return match[2] as string;
  }
  throw new Error(`${key} is missing`);
}

function read(root: string, path: string): string {
  const text = readFileSync(join(root, path), 'utf8');
  if (text.includes('\r')) throw new Error(`${path} has CR line endings`);
  return text;
}

/** The two generated modules for the repository at `root`. */
export function generateModules(root: string = REPO_ROOT): GeneratedModule[] {
  const scriptingDir = `${RUNTIME_JAVA}/scripting`;
  const scripting = readdirSync(join(root, scriptingDir))
    .filter((name) => name.endsWith('.java'))
    .sort();
  if (scripting.length === 0) throw new Error(`no sources in ${scriptingDir}`);
  const config = read(root, 'engine-mod/src/main/resources/msm_runtime.mixins.json');
  for (const mixin of SCRIPT_MIXINS) {
    if (!config.includes(`"${mixin}"`))
      throw new Error(`${mixin} is not in msm_runtime.mixins.json`);
  }
  const properties = read(root, 'engine-mod/gradle.properties');
  const runtimeVersion = propertyOf(properties, 'mod_version');
  const rhinoVersion = propertyOf(properties, 'rhino_version');
  const licence = read(root, 'LICENSE');

  const entries = (names: readonly string[], dir: string): string[] =>
    names.map((name) => `  ${quoted(name)}: ${templateLiteral(read(root, `${dir}/${name}`))},`);
  const sources = [
    '/**',
    ' * Generated by `node tools/sync-runtime-sources/index.ts` from `engine-mod/`; do not edit (B1013).',
    " * The runtime's `scripting/` sources and its seven script Mixins, byte for byte: the 26.3 Java",
    " * generator copies them into an ejected project with the runtime's package names rewritten",
    ' * (ADR 0142 D10 as amended).',
    ' *',
    ' * @packageDocumentation',
    ' */',
    '',
    "/** The runtime's `mod_version` the sources come from (`msm.runtime.version` in an ejected project). */",
    `export const RUNTIME_VERSION = ${quoted(runtimeVersion)};`,
    '',
    "/** The runtime's package of `scripting/`. */",
    "export const RUNTIME_SCRIPTING_PACKAGE = 'dev.mcsupermods.runtime.scripting';",
    '',
    "/** The runtime's package of its Mixins. */",
    "export const RUNTIME_MIXIN_PACKAGE = 'dev.mcsupermods.runtime.mixin';",
    '',
    '/** `scripting/*.java` by file name, sorted. */',
    'export const SCRIPTING_SOURCES: Readonly<Record<string, string>> = {',
    ...entries(scripting, scriptingDir),
    '};',
    '',
    "/** The script Mixins by file name, in `msm_runtime.mixins.json`'s order. */",
    'export const SCRIPT_MIXIN_SOURCES: Readonly<Record<string, string>> = {',
    ...entries(
      SCRIPT_MIXINS.map((name) => `${name}.java`),
      `${RUNTIME_JAVA}/mixin`,
    ),
    '};',
    '',
  ].join('\n');
  const facts = [
    '/**',
    ' * Generated by `node tools/sync-runtime-sources/index.ts`; do not edit (B1013). What the Java',
    " * project eject needs to know about the runtime code it copies (ADR 0142 D10 as amended): Rhino's",
    " * version (`engine-mod/gradle.properties`) and the repository's MIT notice (`LICENSE`).",
    ' *',
    ' * @packageDocumentation',
    ' */',
    '',
    '/** The Rhino the runtime nests (`rhino_version`); an eject with scripts nests the same. */',
    `export const RHINO_VERSION = ${quoted(rhinoVersion)};`,
    '',
    "/** The runtime's `mod_version` the copied sources come from. */",
    `export const RUNTIME_VERSION = ${quoted(runtimeVersion)};`,
    '',
    "/** MCSuperMods' licence, which the copied runtime sources carry. */",
    `export const RUNTIME_LICENCE = ${templateLiteral(licence)};`,
    '',
  ].join('\n');
  const clientEntries = [
    ...CLIENT_SOURCES.map((name) => [name, `${RUNTIME_JAVA}/${name}`] as const),
    ...CLIENT_SEAMS.map((name) => [name, `${SEAMS_26_3}/${name}`] as const),
  ].sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0));
  const client = [
    '/**',
    ' * Generated by `node tools/sync-runtime-sources/index.ts` from `engine-mod/`; do not edit (B1014).',
    ' * The runtime classes of the client batch the 26.3 eject copies (its 26.3 seams among them), byte',
    " * for byte, by their path under the runtime's package: `java-project/runtime-copies.ts` rewrites",
    ' * their package names and the names the eject gives its own classes (ADR 0142 D10).',
    ' *',
    ' * @packageDocumentation',
    ' */',
    '',
    "/** The runtime's root package. */",
    "export const RUNTIME_PACKAGE = 'dev.mcsupermods.runtime';",
    '',
    '/** The copied sources by path under the runtime package, sorted. */',
    'export const RUNTIME_CLIENT_SOURCES: Readonly<Record<string, string>> = {',
    ...clientEntries.map(
      ([name, path]) => `  ${quotedPath(name)}: ${templateLiteral(read(root, path))},`,
    ),
    '};',
    '',
  ].join('\n');
  return [
    { path: OUTPUTS.sources, text: sources },
    { path: OUTPUTS.facts, text: facts },
    { path: OUTPUTS.client, text: client },
  ];
}

/** A single-quoted TypeScript string of a relative source path. */
function quotedPath(value: string): string {
  if (!/^[A-Za-z0-9_/]+\.java$/.test(value)) throw new Error(`unexpected path '${value}'`);
  return `'${value}'`;
}

/** The modules whose committed text differs from {@link generateModules}' (paths). */
export function staleModules(root: string = REPO_ROOT): string[] {
  return generateModules(root)
    .filter((module) => {
      try {
        return readFileSync(join(root, module.path), 'utf8') !== module.text;
      } catch {
        return true;
      }
    })
    .map((module) => module.path);
}

async function main(): Promise<void> {
  const { values } = parseArgs({
    options: { check: { type: 'boolean', default: false }, root: { type: 'string' } },
  });
  const root = values.root === undefined ? REPO_ROOT : resolve(values.root);
  if (values.check) {
    const stale = staleModules(root);
    if (stale.length > 0) {
      console.error(
        `sync-runtime-sources: out of date: ${stale.join(', ')} (run node tools/sync-runtime-sources/index.ts)`,
      );
      process.exit(1);
    }
    console.log('sync-runtime-sources: up to date');
    return;
  }
  for (const module of generateModules(root)) {
    await writeFileAtomic(join(root, module.path), module.text);
    console.log(`sync-runtime-sources: wrote ${module.path}`);
  }
}

const invokedPath = process.argv[1];
if (invokedPath !== undefined && resolve(invokedPath) === fileURLToPath(import.meta.url)) {
  await main();
}
