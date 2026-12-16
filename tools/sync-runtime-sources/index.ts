/**
 * Copies the runtime's script engine (B1013) and client classes (B1014) into the Java project eject
 * (ADR 0142 D10 as amended; ADR 0157 D4).
 *
 * Usage:
 *   node tools/sync-runtime-sources/index.ts [--check] [--root <repo-root>]
 *
 * Reads `engine-mod/src/main/java/dev/mcsupermods/runtime/scripting/*.java` with the Fabric seams
 * of `scripting/` (the same package in `engine-mod/src/loader/fabric/java/`, ADR 0159 D2), the
 * seven script Mixins in `mixin/` ({@link SCRIPT_MIXINS}), the client batch's classes
 * ({@link CLIENT_SOURCES}, with the two Fabric seams of `platform/` they call) and each target's
 * overlay copies of its version seams ({@link CLIENT_SEAMS} in the overlay its {@link OVERLAY_FILE}
 * names, or in the Fabric seams of that version, `engine-mod/src/loader/fabric/mc/<version>/`), `engine-mod/gradle.properties` (`mod_version`, `rhino_version`) and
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
 *   eject's own names; with them the runtime's mob renderer ({@link MOB_RENDERER_SOURCES}, ADR 0157
 *   D5 as amended after B1340), its links into the runtime cut by {@link MOB_RENDERER_EDITS}.
 * - `packages/targets/mc-<version>/src/java-project/runtime-client-seams.generated.ts`, one a
 *   target (ADR 0157 D4): that version's copies of the client seams, byte for byte, the target's
 *   `JavaSeams.clientSeams`, and the version-only Mixins of its overlay the eject copies
 *   ({@link TargetOverlay.versionMixins}).
 *
 * The two modules in the shared package are the only files there that may carry a version
 * literal (copied from the runtime's comments): `tools/check-deps` knows them by the first two
 * lines this tool writes ({@link GENERATED_HEADER}), not by their paths.
 *
 * With `--check` nothing is written: it exits 1 when any file differs from what it would write
 * (run it after changing `scripting/`, the seven Mixins, a copied client class or seam, the Rhino
 * version or the runtime's `mod_version`). `sync-runtime-sources.test.ts` makes the same check.
 */
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';
import { writeFileAtomic } from '../shared/download.ts';

export const REPO_ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..', '..');

/** The runtime's Java root, relative to the repository. */
export const RUNTIME_JAVA = 'engine-mod/src/main/java/dev/mcsupermods/runtime';

/**
 * The same package root in the runtime's Fabric seams (ADR 0159 D2, B1404): the classes that call
 * Fabric API, which the eject (a Fabric project) copies like the shared ones.
 */
export const FABRIC_JAVA = 'engine-mod/src/loader/fabric/java/dev/mcsupermods/runtime';

/** The runtime's loader seams package the eject copies from {@link FABRIC_JAVA}, by path. */
export const PLATFORM_PREFIX = 'platform/';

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
  'client/HudCanvas.java',
  'client/blockentity/BlockEntityClient.java',
  'client/blockentity/MsmDisplayRenderer.java',
  'client/emitter/EmitterClient.java',
  'client/emitter/EmitterMath.java',
  'client/fluid/FluidFogTable.java',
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
  // The Fabric seams the copied client classes call (ADR 0159 D2): they name nothing else of the
  // runtime, and the generator copies each one a copy imports.
  'platform/ClientLifecycle.java',
  'platform/Networking.java',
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
  'client/RenderCalls.java',
  'client/blockentity/BlockEntityRendererRegistration.java',
  'client/blockentity/VersionedBlockEntityRenderer.java',
  'client/fluid/FluidFog.java',
  'client/fog/FogRendererMixin.java',
  'client/screen/ScreenDraw.java',
  'client/screen/ScreenRegistration.java',
  'client/screen/VersionedContainerScreen.java',
  'client/vanilla/VersionedMobRenderer.java',
  'registry/container/SlotFactory.java',
  'registry/machine/Fuels.java',
  'registry/screen/ScreenMenus.java',
  'scripting/VersionedCalls.java',
] as const;

/**
 * Each target's record of where its client seams come from (ADR 0157 D4; F3), relative to the
 * target's folder: a data file, so a target `tools/new-target` makes from a base carries the base's
 * record under its own id (the copied folder) until a person points it at the target's own overlay.
 */
export const OVERLAY_FILE = 'src/java-project/runtime-overlay.json';

/** A target's {@link OVERLAY_FILE}. */
export interface TargetOverlay {
  /**
   * The runtime overlay its client seams are copied from, relative to the repository
   * (`engine-mod/src/mc/<version>/java/dev/mcsupermods/runtime`).
   */
  readonly overlay: string;
  /**
   * The version-only Mixins of the overlay that the eject copies (ADR 0157 D4, C19), relative to
   * the overlay: 26.4's `EntityFluidMixin`, which lets entities swim in a project's water-like and
   * lava-like fluids. A target without one copies none.
   */
  readonly versionMixins: readonly string[];
}

const OVERLAY_PATH = /^engine-mod\/src\/mc\/[A-Za-z0-9._-]+\/java\/dev\/mcsupermods\/runtime$/;

/** `text` as a {@link TargetOverlay}; throws, naming `path`, when it is not one. */
export function parseOverlay(path: string, text: string): TargetOverlay {
  const value = JSON.parse(text) as unknown;
  const record = (value ?? {}) as Record<string, unknown>;
  const keys = Object.keys(record).sort().join(',');
  if (typeof value !== 'object' || Array.isArray(value) || keys !== 'overlay,versionMixins') {
    throw new Error(`${path}: expected { "overlay", "versionMixins" }`);
  }
  if (typeof record.overlay !== 'string' || !OVERLAY_PATH.test(record.overlay)) {
    throw new Error(
      `${path}: overlay must be engine-mod/src/mc/<version>/java/dev/mcsupermods/runtime`,
    );
  }
  const mixins = record.versionMixins;
  if (
    !Array.isArray(mixins) ||
    mixins.some((m) => typeof m !== 'string' || !/^mixin\/[A-Za-z0-9_]+\.java$/.test(m))
  ) {
    throw new Error(`${path}: versionMixins must be paths mixin/<Name>.java`);
  }
  return { overlay: record.overlay, versionMixins: mixins as string[] };
}

/** A {@link TargetOverlay} as its file's text (two spaces, the list on one line, as Biome writes it). */
export function overlayText(record: TargetOverlay): string {
  const mixins = record.versionMixins.map((m) => JSON.stringify(m)).join(', ');
  return `{\n  "overlay": ${JSON.stringify(record.overlay)},\n  "versionMixins": [${mixins}]\n}\n`;
}

/**
 * Each target with a Java generator (a folder `packages/targets/mc-*` holding an
 * {@link OVERLAY_FILE}), sorted by id, with its record.
 */
export function targetOverlays(root: string = REPO_ROOT): Readonly<Record<string, TargetOverlay>> {
  const targets = join(root, 'packages', 'targets');
  const out: Record<string, TargetOverlay> = {};
  for (const id of readdirSync(targets)
    .filter((name) => name.startsWith('mc-'))
    .sort()) {
    const path = `packages/targets/${id}/${OVERLAY_FILE}`;
    if (!existsSync(join(root, path))) continue;
    out[id] = parseOverlay(path, read(root, path));
  }
  return out;
}

/**
 * The runtime's renderer of `auto` and `vanilla` mobs (ADR 0072; ADR 0157 D5 as amended after
 * B1340), relative to {@link RUNTIME_JAVA}: copied into the version-free client sources, for the
 * targets whose seams draw mobs without GeckoLib.
 */
export const MOB_RENDERER_SOURCES = [
  'client/mob/HandChain.java',
  'client/vanilla/MsmVanillaModel.java',
  'client/vanilla/MsmVanillaRenderState.java',
  'client/vanilla/MsmVanillaRenderer.java',
] as const;

/**
 * One exact replacement in a runtime source: its text, its replacement, and how many times the
 * text occurs (1 when not given). A count that differs fails the tool, so `--check` fails when
 * the runtime's file moves rather than ejecting a renderer that no longer fits.
 */
export type SourceEdit = readonly [from: string, to: string, count?: number];

/**
 * The cuts of the mob renderer's links into the runtime (the spike B1340's 42 places, JQ5): the
 * runtime's definition and mob driver become the generator's `MobLook` record (the mob's model,
 * texture, variants and animations, in `client/vanilla/`) and its `DrawnMob` interface (what the
 * renderer reads of a mob, in `mob/`), both written by the eject; `MsmRuntime` stays, as the
 * eject's stand-in. Applied in order.
 */
export const MOB_RENDERER_EDITS: Readonly<Record<string, readonly SourceEdit[]>> = {
  'client/vanilla/MsmVanillaRenderer.java': [
    [
      'import dev.mcsupermods.runtime.components.ClientComponents;\nimport dev.mcsupermods.runtime.components.EntityComponents;\nimport dev.mcsupermods.runtime.loader.EntityDefinition;\n',
      '',
    ],
    [
      'import dev.mcsupermods.runtime.registry.MsmMob;\nimport dev.mcsupermods.runtime.registry.mob.MobAnimations;\n',
      'import dev.mcsupermods.runtime.mob.DrawnMob;\n',
    ],
    ['EntityComponents.AnimatedModel', 'MobLook', 5],
    ['EntityDefinition definition', 'MobLook definition', 5],
    ['definition.components().animatedModel()', 'definition', 4],
    ['definition.components().variants()', 'definition.variants()'],
    ['Optional<EntityComponents.Variants>', 'Optional<MobLook.Variants>'],
    ['List<EntityComponents.Variant>', 'List<MobLook.Variant>'],
    ['EntityComponents.Variant variant', 'MobLook.Variant variant'],
    [
      'definition.components().rideable().flatMap(EntityComponents.Rideable::saddleBone)',
      'definition.saddleBone()',
    ],
    ['ClientComponents.HandBones', 'MobLook.HandBones', 3],
    ['MobAnimations.Triggered', 'DrawnMob.Triggered', 5],
    ['MobAnimations.index(value)', 'DrawnMob.index(value)'],
    ['entity instanceof MsmMob mob', 'entity instanceof DrawnMob mob'],
    [
      'mob.driver().variants().texture().ifPresent(id -> state.texture = textureLocation(id));',
      'mob.drawnTexture().ifPresent(id -> state.texture = id);',
    ],
    ['mob.driver().variants().variant()', 'mob.drawnVariant()'],
    ['mob.driver().movement().mode().flies()', 'mob.drawnFlies()'],
    ['mob.driver().riding().saddleBoneVisible()', 'mob.drawnSaddleVisible()'],
    ['entity.getEntityData().get(mob.roostingData())', 'mob.drawnRoosting()'],
    ['entity.getEntityData().get(mob.playingDeadData())', 'mob.drawnPlayingDead()'],
    ['triggered(Mob entity, MsmMob mob,', 'triggered(Mob entity, DrawnMob mob,'],
    ['mob.driver().animations().triggerable()', 'mob.triggerable()'],
    ['({@link MobAnimations})', '({@link DrawnMob})'],
    ['{@link MobAnimations#triggerable()}', '{@link DrawnMob#triggerable()}'],
  ],
};

/** `text` with `edits` applied in order; throws when an edit's text does not occur its count of times. */
export function applyEdits(path: string, text: string, edits: readonly SourceEdit[]): string {
  let out = text;
  for (const [from, to, count = 1] of edits) {
    const found = out.split(from).length - 1;
    if (found !== count) {
      throw new Error(
        `${path}: ${JSON.stringify(from)} occurs ${found} time(s), not ${count}: the runtime's file moved; update MOB_RENDERER_EDITS`,
      );
    }
    out = out.replaceAll(from, () => to);
  }
  return out;
}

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

/**
 * The path of the runtime's source `name` (under the runtime package): in the shared code, or else
 * in the Fabric seams (ADR 0159 D2), where the classes that call Fabric API live.
 */
export function runtimeSource(root: string, name: string): string {
  const shared = `${RUNTIME_JAVA}/${name}`;
  return existsSync(join(root, shared)) ? shared : `${FABRIC_JAVA}/${name}`;
}

/**
 * The path of the version seam `name` of `overlay` (`engine-mod/src/mc/<version>/java/...`): in
 * the overlay, or else in the Fabric seams of that version (`engine-mod/src/loader/fabric/mc/<version>/`),
 * where a version seam that calls Fabric API lives (ADR 0159 D2, B1404).
 */
export function overlaySource(root: string, overlay: string, name: string): string {
  const shared = `${overlay}/${name}`;
  return existsSync(join(root, shared))
    ? shared
    : `${overlay.replace(/^engine-mod\/src\/mc\//, 'engine-mod/src/loader/fabric/mc/')}/${name}`;
}

/** Throws when a copied `platform/` seam names a runtime class outside `platform/`: the eject copies it alone. */
function checkPlatformClosure(name: string, text: string): void {
  if (!name.startsWith(PLATFORM_PREFIX)) return;
  for (const match of text.matchAll(/dev\.mcsupermods\.runtime(?:\.[A-Za-z_][A-Za-z0-9_]*)*/g)) {
    if (!match[0].startsWith('dev.mcsupermods.runtime.platform')) {
      throw new Error(
        `${name} names ${match[0]}: a copied seam names nothing of the runtime outside platform/`,
      );
    }
  }
}

/** The generated modules for the repository at `root`. */
export function generateModules(root: string = REPO_ROOT): GeneratedModule[] {
  const scriptingDir = `${RUNTIME_JAVA}/scripting`;
  const javaIn = (dir: string): string[] =>
    existsSync(join(root, dir))
      ? readdirSync(join(root, dir)).filter((name) => name.endsWith('.java'))
      : [];
  const shared = javaIn(scriptingDir);
  const fabric = javaIn(`${FABRIC_JAVA}/scripting`);
  for (const name of fabric) {
    if (shared.includes(name)) throw new Error(`scripting/${name} is both shared and Fabric's`);
  }
  const scripting = [...shared, ...fabric].sort();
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
  const scriptingEntries = scripting.map(
    (name) =>
      `  ${quoted(name)}: ${templateLiteral(read(root, runtimeSource(root, `scripting/${name}`)))},`,
  );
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
    ...scriptingEntries,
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
    '/**',
    ' * The copied sources by path under the runtime package, sorted: the client batch byte for byte,',
    " * and the runtime's mob renderer with its links into the runtime cut (`MOB_RENDERER_EDITS` in the",
    ' * tool; ADR 0157 D5 as amended after B1340).',
    ' */',
    'export const RUNTIME_CLIENT_SOURCES: Readonly<Record<string, string>> = {',
    ...sorted([...CLIENT_SOURCES, ...MOB_RENDERER_SOURCES]).map((name) => {
      const text = read(root, runtimeSource(root, name));
      checkPlatformClosure(name, text);
      const edits = MOB_RENDERER_EDITS[name];
      return `  ${quotedPath(name)}: ${templateLiteral(edits === undefined ? text : applyEdits(name, text, edits))},`;
    }),
    '};',
    '',
  ].join('\n');
  const seams = Object.entries(targetOverlays(root)).map(([targetId, record]) =>
    seamsModule(root, targetId, record),
  );
  return [
    { path: OUTPUTS.sources, text: sources },
    { path: OUTPUTS.facts, text: facts },
    { path: OUTPUTS.client, text: client },
    ...seams,
  ];
}

/**
 * The client seams module of target `targetId` from the overlay `record` names, read from the
 * repository at `root` (also used by `tools/new-target` for a target it makes).
 */
export function seamsModule(
  root: string,
  targetId: string,
  record: TargetOverlay,
): GeneratedModule {
  const { overlay, versionMixins } = record;
  const sorted = (names: readonly string[]): string[] =>
    [...names].sort((a, b) => (a < b ? -1 : a > b ? 1 : 0));
  return {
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
        (name) =>
          `  ${quotedPath(name)}: ${templateLiteral(read(root, overlaySource(root, overlay, name)))},`,
      ),
      '};',
      '',
      "/** The version-only Mixins of this target's overlay the eject copies, by path under the runtime package (ADR 0157 D4). */",
      ...(versionMixins.length === 0
        ? ['export const RUNTIME_VERSION_MIXINS: Readonly<Record<string, string>> = {};']
        : [
            'export const RUNTIME_VERSION_MIXINS: Readonly<Record<string, string>> = {',
            ...sorted(versionMixins).map(
              (name) =>
                `  ${quotedPath(name)}: ${templateLiteral(read(root, `${overlay}/${name}`))},`,
            ),
            '};',
          ]),
      '',
    ].join('\n'),
  };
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
