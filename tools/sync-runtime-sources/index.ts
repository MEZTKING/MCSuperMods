/**
 * Copies the runtime's script engine (B1013) and client classes (B1014) into the Java project eject
 * (ADR 0142 D10 as amended; ADR 0157 D4).
 *
 * Usage:
 *   node tools/sync-runtime-sources/index.ts [--check] [--root <repo-root>]
 *
 * Reads `engine-mod/src/main/java/dev/mcsupermods/runtime/scripting/*.java`, the seven script
 * Mixins in `mixin/` ({@link SCRIPT_MIXINS}), the client batch's classes ({@link CLIENT_SOURCES})
 * and each target's overlay copies of its version seams ({@link CLIENT_SEAMS} under
 * {@link SEAMS_BY_TARGET}), `engine-mod/gradle.properties` (`mod_version`, `rhino_version`) and
 * the repository's `LICENSE`, and writes these TypeScript modules:
 *
 * - `packages/targets/java-project/src/runtime-sources.generated.ts`: the script sources as
 *   template literals, byte for byte, with the runtime version they come from. The shared Java
 *   generator copies them into an ejected project with only the runtime's package names
 *   rewritten (`ScriptingClosureTest` in `engine-mod` keeps them free of any other runtime name).
 * - `packages/exporters/src/java-project/runtime-facts.generated.ts`: the Rhino version the
 *   eject nests and the MIT notice its copies carry.
 * - `packages/targets/java-project/src/runtime-client-sources.generated.ts` (B1014): the client
 *   batch's classes, the same on every version, byte for byte, which the generator copies with the
 *   eject's own names.
 * - `packages/targets/mc-<version>/src/java-project/runtime-client-seams.generated.ts`, one a
 *   target (ADR 0157 D4): that version's copies of the client seams, byte for byte, the target's
 *   `JavaSeams.clientSeams`.
 *
 * The two modules in the shared package are the only files there that may carry a version
 * literal (copied from the runtime's comments): `tools/check-deps` knows them by the first two
 * lines this tool writes ({@link GENERATED_HEADER}), not by their paths.
 *
 * With `--check` nothing is written: it exits 1 when any file differs from what it would write
 * (run it after changing `scripting/`, the seven Mixins, a copied client class or seam, the Rhino
 * version or the runtime's `mod_version`). `sync-runtime-sources.test.ts` makes the same check.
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

/** The version seams the eject copies with them, relative to each target's overlay. */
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

/** Each target with a Java generator, and the runtime overlay its client seams are copied from. */
export const SEAMS_BY_TARGET: Readonly<Record<string, string>> = {
  'mc-26.3': SEAMS_26_3,
};

/** Where the generated modules go, relative to the repository. */
export const OUTPUTS = {
  sources: 'packages/targets/java-project/src/runtime-sources.generated.ts',
  facts: 'packages/exporters/src/java-project/runtime-facts.generated.ts',
  client: 'packages/targets/java-project/src/runtime-client-sources.generated.ts',
} as const;

/** Where a target's client seams go, relative to the repository. */
export function seamsOutput(targetId: string): string {
  return `packages/targets/${targetId}/src/java-project/runtime-client-seams.generated.ts`;
}

/**
 * The first two lines of the modules this tool writes into the shared package: `tools/check-deps`
 * exempts a file there from its version check only when it starts with them.
 */
export const GENERATED_HEADER = '/**\n * Generated by `node tools/sync-runtime-sources/index.ts`';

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

/** The generated modules for the repository at `root`. */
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
    " * The runtime's `scripting/` sources and its seven script Mixins, byte for byte: the Java",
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
  const sorted = (names: readonly string[]): string[] =>
    [...names].sort((a, b) => (a < b ? -1 : a > b ? 1 : 0));
  const client = [
    '/**',
    ' * Generated by `node tools/sync-runtime-sources/index.ts` from `engine-mod/`; do not edit (B1014).',
    ' * The runtime classes of the client batch the eject copies, the same on every version, byte for',
    " * byte, by their path under the runtime's package: `runtime-copies.ts` rewrites their package",
    ' * names and the names the eject gives its own classes (ADR 0142 D10). The version seams they',
    " * name are each target's (`runtime-client-seams.generated.ts`, ADR 0157 D4).",
    ' *',
    ' * @packageDocumentation',
    ' */',
    '',
    "/** The runtime's root package. */",
    "export const RUNTIME_PACKAGE = 'dev.mcsupermods.runtime';",
    '',
    '/** The copied sources by path under the runtime package, sorted. */',
    'export const RUNTIME_CLIENT_SOURCES: Readonly<Record<string, string>> = {',
    ...sorted(CLIENT_SOURCES).map(
      (name) => `  ${quotedPath(name)}: ${templateLiteral(read(root, `${RUNTIME_JAVA}/${name}`))},`,
    ),
    '};',
    '',
  ].join('\n');
  const seams = Object.entries(SEAMS_BY_TARGET).map(([targetId, overlay]) => ({
    path: seamsOutput(targetId),
    text: [
      '/**',
      ' * Generated by `node tools/sync-runtime-sources/index.ts` from `engine-mod/`; do not edit (B1014,',
      ` * ADR 0157 D4). The runtime's version seams of the client batch in this target's overlay`,
      ` * (\`${overlay.slice(0, overlay.indexOf('/java/'))}/\`), byte for byte, by their path under the runtime's`,
      " * package: this target's `JavaSeams.clientSeams`, which the eject copies with the client batch.",
      ' *',
      ' * @packageDocumentation',
      ' */',
      '',
      '/** The copied seams by path under the runtime package, sorted. */',
      'export const RUNTIME_CLIENT_SEAMS: Readonly<Record<string, string>> = {',
      ...sorted(CLIENT_SEAMS).map(
        (name) => `  ${quotedPath(name)}: ${templateLiteral(read(root, `${overlay}/${name}`))},`,
      ),
      '};',
      '',
    ].join('\n'),
  }));
  return [
    { path: OUTPUTS.sources, text: sources },
    { path: OUTPUTS.facts, text: facts },
    { path: OUTPUTS.client, text: client },
    ...seams,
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
