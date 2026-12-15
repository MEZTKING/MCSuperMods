/**
 * The `java-project` exporter (ADR 0033): ejects a project as a conventional Fabric Gradle
 * project with generated Java that does what `msm_runtime` would do, with no dependency on
 * the runtime. One-way: the generated README says edits do not flow back.
 *
 * This module is version-free. It reads the definitions from the `msm` layer, writes the
 * Gradle files, README, licence notes, wrapper, `fabric.mod.json`, the copied `assets/` and
 * `data/` files and the manifest, and calls the target's Java generator (`javaProject`, else
 * `loadJavaProject`; ADR 0126) for the Java sources. Scripts are ejected with the runtime's script
 * engine (ADR 0142 D10 as amended, B1013): transpiled by the factory's `transpileScript` and handed
 * to the generator, which copies the engine and writes them as resources; Rhino is nested. A host
 * without a transpiler leaves them out (`export.scripts-not-ejected`), as before B1013.
 *
 * @packageDocumentation
 */

import { isPaperOnlyFile, utf8 } from '@msm/core';
import type {
  DefinitionInput,
  Exporter,
  ExporterInput,
  GeneratedFile,
  JavaProjectGenerator,
  JavaProjectInput,
  Json,
  JsonObject,
  OutputFile,
} from '@msm/plugin-api';
import { outputFileBytes } from '../contents';
import {
  defaultFabricModJson,
  entityRenderers,
  FABRIC_MOD_JSON_FILE,
  MSM_RUNTIME_MOD_ID,
  type ScriptTranspileResult,
  transpiledScriptPath,
} from '../fabric-content-jar/index';
import { EXPORT_MANIFEST_FILE, exportManifest } from '../manifest';
import { filterKeeperTag, modPackMcmeta } from '../pack-filter';
import { ExportProblemCodes } from '../problem-codes';
import { comparePaths } from '../zip';
import {
  buildGradle,
  gitignore,
  gradleProperties,
  licenceNotes,
  type ProjectFacts,
  readme,
  settingsGradle,
  wrapperProperties,
} from './files';
import { RHINO_VERSION, RUNTIME_LICENCE, RUNTIME_VERSION } from './runtime-facts.generated';

/** The exporter's id. */
export const JAVA_PROJECT_EXPORTER_ID = 'java-project';

/** The Gradle wrapper files the host serves (ADR 0033 D2). */
export interface GradleWrapper {
  /** `gradle/wrapper/gradle-wrapper.jar`. */
  jar: Uint8Array;
  /** The `gradlew` shell script. */
  gradlew: string;
  /** The `gradlew.bat` script. */
  gradlewBat: string;
}

/** Factory options of {@link createJavaProjectExporter}. */
export interface JavaProjectOptions {
  /**
   * Returns the Gradle wrapper (from `engine-mod/gradle/wrapper/` in development, from the
   * packaged runtime resources in a release), or `undefined` when the host has none; the
   * project is then written without it and `export.gradle-wrapper-missing` (info) is
   * reported. A throw counts as missing.
   */
  loadGradleWrapper?: () => Promise<GradleWrapper | undefined>;
  /**
   * Transpiles one script to the ES5 CommonJS JavaScript Rhino runs, as the content jar's option
   * of the same name (ADR 0031 D5). With it, scripts and `run_script` actions are ejected with the
   * runtime's script engine (B1013); a script that does not transpile is an error and nothing is
   * written. Without it, scripts and `run_script` actions are left out with
   * `export.scripts-not-ejected`.
   */
  transpileScript?: (source: string, name: string) => Promise<ScriptTranspileResult>;
}

/**
 * A transpiled script as the generator receives it (the hidden `scripts` field of its input, not
 * yet a member of the plugin API's `JavaProjectInput`; the target generator's `EjectedScript`).
 */
interface EjectedScript {
  path: string;
  contents: string;
}

/** Where `fabric.mod.json` goes in the ejected project. */
export const JAVA_PROJECT_MOD_JSON = `src/main/resources/${FABRIC_MOD_JSON_FILE}`;

/** The version placeholder Loom's `processResources` expands in `fabric.mod.json`. */
// biome-ignore lint/suspicious/noTemplateCurlyInString: Gradle's placeholder, not a template
const VERSION_PLACEHOLDER = '${version}';

/** Definition folders the eject leaves out, with a warning each (`export.not-in-eject`). */
const NOT_IN_EJECT_KINDS: Readonly<Record<string, { label: string; reason: string }>> = {
  key_bind: { label: 'key bind', reason: "it needs the runtime's client code" },
  hud: { label: 'HUD element', reason: "it needs the runtime's client code" },
  vehicle: { label: 'vehicle', reason: "it needs the runtime's vehicle code" },
};

/**
 * The definition folders the eject passes to the generator in their own `JavaProjectInput` lists
 * (ADR 0112 D3; plugin API 1.20.0, B537), besides blocks, items and entities.
 */
const LISTED_KINDS = [
  'effect',
  'potion',
  'particle',
  'biome_addition',
  'loot_addition',
  'command',
  'creative_tab',
  'vanilla_block_rules',
  'villager_profession',
  'fluid',
  'villager_type',
  'game_rule',
  'stat',
  // Screens of a container's or machine's own (ADR 0142 D2; B1014b).
  'screen',
] as const;
type ListedKind = (typeof LISTED_KINDS)[number];

/**
 * The script events that need the runtime's Mixins (ADR 0096 D3, D6): when the scripts are left
 * out (no transpiler), a script subscribing to one also gets `export.not-in-eject`. Ejected scripts
 * bring the seven Mixins with them (B1013).
 */
export const MIXIN_EVENTS: Readonly<Record<string, string>> = {
  'block.place': 'block placement',
  'world.explosion': 'explosion',
  'item.crafted': 'crafting',
  'item.picked_up': 'item pick-up',
  'player.ate': 'eating',
  'player.advancement': 'advancement',
};

/** `msm.events.on("<event>"` (any quote) in a script's text. */
const MIXIN_EVENT_PATTERN =
  /\.on\(\s*["'`](block\.place|world\.explosion|item\.crafted|item\.picked_up|player\.ate|player\.advancement)["'`]/g;

/** The Mixin events a script's text subscribes to, sorted. */
export function mixinEventsOf(text: string): string[] {
  return [
    ...new Set([...text.matchAll(MIXIN_EVENT_PATTERN)].map((match) => match[1] as string)),
  ].sort();
}

const DEFINITION_PATTERN = /^msm\/([^/]+)\/([^/]+)\/(.+)\.json$/;
const SOUNDS_JSON_PATTERN = /^assets\/([^/]+)\/sounds\.json$/;
const SOUND_KEY_PATTERN = /^[a-z0-9_.-]+(?:\/[a-z0-9_.-]+)*$/;
const SCRIPT_PATTERN = /^msm\/([^/]+)\/script\/(.+)\.ts$/;

const JAVA_KEYWORDS = new Set([
  'abstract',
  'assert',
  'boolean',
  'break',
  'byte',
  'case',
  'catch',
  'char',
  'class',
  'const',
  'continue',
  'default',
  'do',
  'double',
  'else',
  'enum',
  'exports',
  'extends',
  'false',
  'final',
  'finally',
  'float',
  'for',
  'goto',
  'if',
  'implements',
  'import',
  'instanceof',
  'int',
  'interface',
  'long',
  'module',
  'native',
  'new',
  'null',
  'package',
  'private',
  'protected',
  'public',
  'requires',
  'return',
  'short',
  'static',
  'strictfp',
  'super',
  'switch',
  'synchronized',
  'this',
  'throw',
  'throws',
  'transient',
  'true',
  'try',
  'var',
  'void',
  'volatile',
  'while',
  'yield',
  'record',
  'sealed',
  'permits',
  '_',
]);

/**
 * The Java package of an ejected mod (ADR 0033 D2): the mod id with `-` (and any other
 * character a Java identifier cannot hold) as `_`, prefixed `mod_` when it starts with a
 * digit or is a Java keyword.
 *
 * @param modId - The mod id from `fabric.mod.json`.
 */
export function javaPackageFor(modId: string): string {
  let name = modId.toLowerCase().replace(/[^a-z0-9_]/g, '_');
  if (name === '') name = 'mod';
  if (/^[0-9]/.test(name) || JAVA_KEYWORDS.has(name)) name = `mod_${name}`;
  return name;
}

/**
 * The mod initialiser's class name: the mod id's words capitalised, with `Mod` appended
 * unless the name already ends with it (`msm_sample_mod` is `MsmSampleMod`, `ruby` is
 * `RubyMod`); a leading digit gains a `Mod` prefix.
 *
 * @param modId - The mod id from `fabric.mod.json`.
 */
export function modClassNameFor(modId: string): string {
  let name = modId
    .split(/[^A-Za-z0-9]+/)
    .filter((word) => word !== '')
    .map((word) => word.charAt(0).toUpperCase() + word.slice(1))
    .join('');
  if (name === '' || /^[0-9]/.test(name)) name = `Mod${name}`;
  return name.endsWith('Mod') ? name : `${name}Mod`;
}

function isObject(value: Json | undefined): value is JsonObject {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function jsonOf(file: OutputFile): Json | undefined {
  if (!(file.contents instanceof Uint8Array)) return file.contents;
  try {
    return JSON.parse(utf8.decode(file.contents)) as Json;
  } catch {
    return undefined;
  }
}

/** JSON with sorted keys, two-space indent, LF, a trailing newline, and `$` as `$`. */
function modJsonText(value: JsonObject): string {
  const sort = (json: Json): Json => {
    if (Array.isArray(json)) return json.map(sort);
    if (isObject(json)) {
      const out: JsonObject = {};
      for (const key of Object.keys(json).sort()) out[key] = sort(json[key] as Json);
      return out;
    }
    return json;
  };
  // Gradle's expand() treats every "$" as a template; escape them so only the version expands.
  const text = JSON.stringify(sort(value), null, 2).replaceAll('$', '\\u0024');
  const escaped = JSON.stringify(VERSION_PLACEHOLDER).replaceAll('$', '\\u0024');
  return `${text.replace(escaped, () => JSON.stringify(VERSION_PLACEHOLDER))}\n`;
}

/** A definition without its `run_script` actions; the dropped ones as `[event, handler]`. */
function withoutScripts(definition: JsonObject): {
  definition: JsonObject;
  dropped: [string, string][];
} {
  const events = definition.events;
  if (!isObject(events)) return { definition, dropped: [] };
  const dropped: [string, string][] = [];
  const kept: JsonObject = {};
  for (const id of Object.keys(events).sort()) {
    const event = events[id];
    if (!isObject(event) || !Array.isArray(event.actions)) {
      kept[id] = event as Json;
      continue;
    }
    const actions = event.actions.filter((action) => {
      if (isObject(action) && action.type === 'run_script') {
        dropped.push([id, typeof action.handler === 'string' ? action.handler : '?']);
        return false;
      }
      return true;
    });
    kept[id] = { ...event, actions };
  }
  return {
    definition: dropped.length === 0 ? definition : { ...definition, events: kept },
    dropped,
  };
}

/**
 * Transpiles every ejected script (path order) to `msm/<ns>/script/<path>.js`; returns them, or
 * `undefined` after reporting why the export must stop (a syntax error, a throwing transpiler).
 */
async function transpileScripts(
  scripts: readonly OutputFile[],
  transpile: JavaProjectOptions['transpileScript'],
  problems: ExporterInput['problems'],
): Promise<EjectedScript[] | undefined> {
  if (scripts.length === 0 || transpile === undefined) return [];
  const out: EjectedScript[] = [];
  let failed = false;
  for (const script of [...scripts].sort((a, b) => comparePaths(a.path, b.path))) {
    const source = utf8.decode(outputFileBytes(script));
    let result: ScriptTranspileResult;
    try {
      result = await transpile(source, script.path);
    } catch (error) {
      problems.report({
        severity: 'error',
        code: ExportProblemCodes.scriptTranspileFailed,
        file: script.path,
        message: `${script.path} could not be transpiled: ${error instanceof Error ? error.message : String(error)}`,
      });
      failed = true;
      continue;
    }
    if ('problems' in result) {
      for (const problem of result.problems) {
        problems.report({ ...problem, file: problem.file ?? script.path });
      }
      if (!result.problems.some((problem) => problem.severity === 'error')) {
        problems.report({
          severity: 'error',
          code: ExportProblemCodes.scriptTranspileFailed,
          file: script.path,
          message: `${script.path} could not be transpiled.`,
        });
      }
      failed = true;
      continue;
    }
    out.push({ path: transpiledScriptPath(script.path), contents: result.js });
  }
  return failed ? undefined : out;
}

/**
 * The sound event keys of every `assets/<ns>/sounds.json` in the resources, namespaced,
 * sorted, without `minecraft` (ADR 0057 D5). A file that is not a JSON object, and a key that
 * is not a valid sound id, is reported as a warning and skipped.
 */
function collectSoundEvents(
  resources: OutputFile[],
  problems: ExporterInput['problems'],
): string[] {
  const events = new Set<string>();
  for (const file of resources) {
    const match = SOUNDS_JSON_PATTERN.exec(file.path);
    if (match === null || file.layer !== 'resourcepack') continue;
    const namespace = match[1] as string;
    const json = jsonOf(file);
    if (!isObject(json)) {
      problems.report({
        severity: 'warning',
        code: ExportProblemCodes.javaGenerationFailed,
        file: file.path,
        message: `${file.path} is not a JSON object, so its sound events are not registered in the Java project.`,
      });
      continue;
    }
    if (namespace === 'minecraft') continue;
    for (const key of Object.keys(json)) {
      if (!/^[a-z0-9_.-]+$/.test(namespace) || !SOUND_KEY_PATTERN.test(key)) {
        problems.report({
          severity: 'warning',
          code: ExportProblemCodes.javaGenerationFailed,
          file: file.path,
          message: `${file.path}: "${namespace}:${key}" is not a valid sound id and is not registered in the Java project.`,
        });
        continue;
      }
      events.add(`${namespace}:${key}`);
    }
  }
  return [...events].sort(comparePaths);
}

async function loadWrapper(
  load: JavaProjectOptions['loadGradleWrapper'],
): Promise<GradleWrapper | undefined> {
  if (load === undefined) return undefined;
  try {
    const wrapper = await load();
    return wrapper === undefined || wrapper.jar.length === 0 ? undefined : wrapper;
  } catch {
    return undefined;
  }
}

/**
 * Builds the `java-project` exporter ("Fabric Java project (eject)", layers `resourcepack`,
 * `datapack` and `msm`, no options). The host writes into an empty folder named after the
 * mod id through a folder sink.
 *
 * Problems: `export.no-fabric-target` and `export.no-java-project-target` when the target
 * lacks Fabric facts or a generator, `export.no-geckolib-target` for entities without
 * GeckoLib facts, `export.invalid-mod-json`, `export.java-generation-failed` when the
 * generator throws (all write nothing); with a transpiler, the problems of a script that does not
 * transpile and `export.script-transpile-failed` (errors, nothing written); without one,
 * `export.scripts-not-ejected` (warning) per script and per definition event with `run_script`
 * actions; `export.java-generation-failed` is also a
 * warning for a malformed `assets/<ns>/sounds.json` or an invalid key (skipped; ADR 0057 D5); `export.gradle-wrapper-missing` (info);
 * `export.outside-jar-folders` (info) for pack files outside `assets/` and `data/` (but for
 * `src/main/resources/pack.mcmeta`, written when the pack settings take something out, as in the
 * content jar; ADR 0150 F5);
 * `export.not-in-eject` (warning) per key bind, HUD element and vehicle, which the eject leaves out
 * (ADR 0088 D10, ADR 0090 D14), and, when the scripts are left out, per script and
 * Mixin event it listens to (`block.place`, `world.explosion`; ADR 0096 D6); command, creative tab,
 * villager profession, fluid, villager type, game rule, statistic and vanilla block rules
 * definitions go to the generator (ADR 0096 D6, ADR 0112 D3; B537); every mob component is
 * generated (boats, mount storage, fish buckets, the habits, hovering, phasing and the dash since
 * B537b, traders and shoulder pets since eject 2c); where GeckoLib draws the project's mobs (on a
 * target with GeckoLib whose seam says so: every project, or only a project with a `geckolib` mob;
 * ADR 0157's amendment G2), `export.eject-uses-geckolib` (info) per entity with renderer
 * `vanilla`, which the eject then draws with GeckoLib (ADR 0072 D8); elsewhere `auto` and `vanilla`
 * entities are drawn by the runtime's own renderer copied into the project, and on a target without
 * GeckoLib a `geckolib` one stops the eject (ADR 0157 D5).
 *
 * @param options - Where the Gradle wrapper comes from, and the script transpiler.
 */
export function createJavaProjectExporter(options: JavaProjectOptions = {}): Exporter {
  return {
    id: JAVA_PROJECT_EXPORTER_ID,
    displayName: 'Fabric Java project (eject)',
    layers: ['resourcepack', 'datapack', 'msm'],
    async run(input: ExporterInput) {
      const { target, problems } = input;
      const fabric = target.fabric;
      if (fabric === undefined) {
        problems.report({
          severity: 'error',
          code: ExportProblemCodes.noFabricTarget,
          message: `Target ${target.id} has no Fabric versions, so no Java project can be generated for it.`,
        });
        return;
      }
      // A target without a synchronous generator may load one on first use (plugin API 1.24.0,
      // ADR 0126); the built-in release target does, so its code stays out of the app's
      // start-up bundle.
      let generator: JavaProjectGenerator | undefined;
      try {
        generator = target.javaProject ?? (await target.loadJavaProject?.());
      } catch (error) {
        problems.report({
          severity: 'error',
          code: ExportProblemCodes.javaGenerationFailed,
          message: `The Java generator of target ${target.id} could not be loaded: ${error instanceof Error ? error.message : String(error)}`,
        });
        return;
      }
      if (generator === undefined) {
        problems.report({
          severity: 'error',
          code: ExportProblemCodes.noJavaProjectTarget,
          message: `Target ${target.id} has no Java generator, so the project cannot be exported as a Java project for it.`,
        });
        return;
      }

      const blocks: DefinitionInput[] = [];
      const items: DefinitionInput[] = [];
      const entities: DefinitionInput[] = [];
      const lists = new Map<ListedKind, DefinitionInput[]>(LISTED_KINDS.map((kind) => [kind, []]));
      const transpile = options.transpileScript;
      const scripts: string[] = [];
      const scriptFiles: OutputFile[] = [];
      const resources: OutputFile[] = [];
      let provided: OutputFile | undefined;
      let packSettings: OutputFile | undefined;
      let outside = 0;
      const sorted = [...input.files].sort((a, b) => comparePaths(a.path, b.path));
      for (const file of sorted) {
        // A game's Paper settings are for the Paper plugin alone (ADR 0134 D10).
        if (isPaperOnlyFile(file)) continue;
        if (file.layer !== 'msm') {
          const prefix = file.layer === 'resourcepack' ? 'assets/' : 'data/';
          if (file.path.startsWith(prefix)) resources.push(file);
          else {
            if (file.layer === 'datapack' && file.path === 'pack.mcmeta') packSettings = file;
            outside++;
          }
          continue;
        }
        if (file.path === FABRIC_MOD_JSON_FILE) {
          provided = file;
          continue;
        }
        const script = SCRIPT_PATTERN.exec(file.path);
        if (script !== null || file.language === 'typescript') {
          const id = script === null ? file.path : `${script[1]}:${script[2]}`;
          scripts.push(id);
          // With a transpiler, a script in msm/<ns>/script/ is ejected (B1013).
          if (transpile !== undefined && script !== null) {
            scriptFiles.push(file);
            continue;
          }
          problems.report({
            severity: 'warning',
            code: ExportProblemCodes.scriptsNotEjected,
            file: file.path,
            message: `Script ${id} is not ejected; the Java project does without it (see its README).`,
          });
          const text =
            file.contents instanceof Uint8Array
              ? utf8.decode(file.contents)
              : typeof file.contents === 'string'
                ? file.contents
                : '';
          for (const event of mixinEventsOf(text)) {
            problems.report({
              severity: 'warning',
              code: ExportProblemCodes.notInEject,
              file: file.path,
              message: `Script ${id} listens to the ${MIXIN_EVENTS[event] ?? event} event (${event}), which only the Fabric mod jar has (the runtime's Mixins are not ejected, ADR 0096 D6). Export the Fabric mod jar to use it.`,
            });
          }
          continue;
        }
        const match = DEFINITION_PATTERN.exec(file.path);
        if (match === null) continue;
        const kind = match[2];
        const leftOut = NOT_IN_EJECT_KINDS[kind as string];
        if (leftOut !== undefined) {
          problems.report({
            severity: 'warning',
            code: ExportProblemCodes.notInEject,
            file: file.path,
            message: `${match[1]}:${match[3]} is a ${leftOut.label}, which the Java project does not include (${leftOut.reason}). Export the Fabric mod jar to use it.`,
          });
          continue;
        }
        if (
          kind !== 'block' &&
          kind !== 'item' &&
          kind !== 'entity' &&
          !(LISTED_KINDS as readonly string[]).includes(kind as string)
        ) {
          problems.report({
            severity: 'warning',
            code: ExportProblemCodes.javaGenerationFailed,
            file: file.path,
            message: `${file.path} is in the unknown definition folder msm/${match[1]}/${kind}/, so no Java is generated for it.`,
          });
          continue;
        }
        const json = jsonOf(file);
        if (!isObject(json)) {
          problems.report({
            severity: 'error',
            code: ExportProblemCodes.javaGenerationFailed,
            file: file.path,
            message: `${file.path} is not a JSON object, so no Java can be generated for it.`,
          });
          return;
        }
        const { definition, dropped } =
          transpile === undefined ? withoutScripts(json) : { definition: json, dropped: [] };
        for (const [event, handler] of dropped) {
          problems.report({
            severity: 'warning',
            code: ExportProblemCodes.scriptsNotEjected,
            file: file.path,
            message: `${file.path}: event ${event} runs script handler ${handler}; run_script actions are not ejected and were left out.`,
          });
        }
        const entry: DefinitionInput = {
          id: `${match[1]}:${match[3]}`,
          path: file.path,
          definition,
        };
        if (kind === 'block') blocks.push(entry);
        else if (kind === 'item') items.push(entry);
        else if (kind === 'entity') entities.push(entry);
        else lists.get(kind as ListedKind)?.push(entry);
      }
      const listed = (kind: ListedKind): DefinitionInput[] => lists.get(kind) ?? [];
      const optionalList = <K extends string>(key: K, kind: ListedKind) =>
        (listed(kind).length > 0 ? { [key]: listed(kind) } : {}) as Partial<
          Record<K, DefinitionInput[]>
        >;
      const soundEvents = collectSoundEvents(resources, problems);
      // ADR 0150 F5: the pack settings' filter goes with the mod (B1223 S6), as in the jar.
      const modMcmeta = modPackMcmeta(packSettings);
      if (modMcmeta !== undefined) outside--;
      if (outside > 0) {
        problems.report({
          severity: 'info',
          code: ExportProblemCodes.outsideJarFolders,
          message: `${outside} resource or data pack file(s) outside assets/ and data/ (such as pack.mcmeta) are not needed in a mod and were left out.`,
        });
      }

      // GeckoLib offered to the generator; its target's seam decides which projects it draws (ADR
      // 0157's amendment G2, B1219): every project's mobs, or only those of a project with a
      // `geckolib` mob. Whether it did is read from the generated files below.
      const offered = entities.length > 0 ? target.geckolib : undefined;
      if (entities.length > 0 && offered === undefined) {
        // ADR 0157 D5 as amended after B1340: without GeckoLib the eject draws `auto` and `vanilla`
        // entities with the runtime's own renderer, copied into the project; a `geckolib` one stops.
        let blocked = false;
        for (const entry of entityRenderers(input.files)) {
          if (entry.renderer !== 'geckolib') continue;
          blocked = true;
          problems.report({
            severity: 'error',
            code: ExportProblemCodes.noGeckolibTarget,
            file: entry.path,
            message: `Target ${target.id} has no GeckoLib version, so a Java project with entity ${entry.id} (renderer "geckolib") cannot be generated for it. Choose the renderer "auto" or "vanilla", or target a version with GeckoLib.`,
          });
        }
        if (blocked) return;
      }

      let modJson: JsonObject;
      if (provided === undefined) {
        modJson = defaultFabricModJson({
          projectName: input.projectName,
          files: input.files,
          fabric,
          runtimeVersion: input.meta.msmVersion,
        });
      } else {
        const parsed = jsonOf(provided);
        if (!isObject(parsed)) {
          problems.report({
            severity: 'error',
            code: ExportProblemCodes.invalidModJson,
            file: FABRIC_MOD_JSON_FILE,
            message: `${FABRIC_MOD_JSON_FILE} from the msm:mod element is not a JSON object.`,
          });
          return;
        }
        modJson = parsed;
      }
      // The scripts, transpiled for Rhino (ADR 0031 D2) before anything is generated.
      const ejected = await transpileScripts(scriptFiles, transpile, problems);
      if (ejected === undefined) return;

      const modId = typeof modJson.id === 'string' ? modJson.id : 'msm_mod';
      const modVersion = typeof modJson.version === 'string' ? modJson.version : '1.0.0';
      const javaPackage = javaPackageFor(modId);
      const modClassName = modClassNameFor(modId);

      let generated: GeneratedFile[];
      try {
        const generatorInput: JavaProjectInput & { scripts?: EjectedScript[] } = {
          modId,
          javaPackage,
          modClassName,
          blocks,
          items,
          entities,
          effects: listed('effect'),
          soundEvents,
          ...optionalList('potions', 'potion'),
          ...optionalList('particles', 'particle'),
          ...optionalList('biomeAdditions', 'biome_addition'),
          ...optionalList('lootAdditions', 'loot_addition'),
          // Commands and creative tabs (ADR 0096 D6; plugin API 1.18.0).
          ...optionalList('commands', 'command'),
          ...optionalList('creativeTabs', 'creative_tab'),
          // ADR 0112 D3 (plugin API 1.20.0, B537).
          ...optionalList('vanillaBlockRules', 'vanilla_block_rules'),
          ...optionalList('villagerProfessions', 'villager_profession'),
          ...optionalList('fluids', 'fluid'),
          ...optionalList('villagerTypes', 'villager_type'),
          ...optionalList('gameRules', 'game_rule'),
          ...optionalList('stats', 'stat'),
          ...optionalList('screens', 'screen'),
          geckolib: offered !== undefined,
          // The transpiled scripts (B1013), only when there are any.
          ...(ejected.length > 0 ? { scripts: ejected } : {}),
        };
        generated = generator.generate(generatorInput);
      } catch (error) {
        problems.report({
          severity: 'error',
          code: ExportProblemCodes.javaGenerationFailed,
          message: `The Java sources could not be generated: ${error instanceof Error ? error.message : String(error)}`,
        });
        return;
      }
      // The runtime's own entity renderer, copied where GeckoLib does not draw the mobs (ADR 0157 D5).
      const javaRoot = `src/main/java/${javaPackage.replaceAll('.', '/')}`;
      const mobRenderer = generated.some(
        (file) => file.path === `${javaRoot}/msm/client/vanilla/MsmVanillaRenderer.java`,
      );
      const geckolib = mobRenderer ? undefined : offered;
      if (geckolib !== undefined) {
        // ADR 0072 D8: where GeckoLib draws the project's mobs, it draws `vanilla` entities too.
        for (const entry of entityRenderers(input.files)) {
          if (entry.renderer !== 'vanilla') continue;
          problems.report({
            severity: 'info',
            code: ExportProblemCodes.ejectUsesGeckolib,
            file: entry.path,
            message: `Entity ${entry.id} asks for the vanilla renderer, but the Java project draws every entity with GeckoLib (same model, more animation features).`,
          });
        }
      }

      const wrapper = await loadWrapper(options.loadGradleWrapper);
      if (wrapper === undefined) {
        problems.report({
          severity: 'info',
          code: ExportProblemCodes.gradleWrapperMissing,
          message: `The Gradle wrapper is not available, so the project was written without it; run "gradle wrapper --gradle-version ${fabric.gradle}" in the project folder once.`,
        });
      }

      // fabric.mod.json: the lowered one without msm_runtime, with the entrypoints and GeckoLib.
      const clientClass = `${javaPackage}.client.${modClassName}Client`;
      const hasClient = generated.some(
        (file) => file.path === `${javaRoot}/client/${modClassName}Client.java`,
      );
      const depends: JsonObject = isObject(modJson.depends) ? { ...modJson.depends } : {};
      delete depends[MSM_RUNTIME_MOD_ID];
      if (geckolib !== undefined && !Object.hasOwn(depends, geckolib.modId))
        depends[geckolib.modId] = geckolib.dependency;
      const entrypoints: JsonObject = isObject(modJson.entrypoints)
        ? { ...modJson.entrypoints }
        : {};
      entrypoints.main = [`${javaPackage}.${modClassName}`];
      if (hasClient) entrypoints.client = [clientClass];
      // The Mixins' config: the script events' (B1013) and a version's own (C19, ADR 0157 D4).
      const mixinConfig = `${modId}.mixins.json`;
      const hasMixins = generated.some((file) => file.path === `src/main/resources/${mixinConfig}`);
      // The script engine, which nests Rhino (B1013).
      const hasScripting = generated.some((file) =>
        file.path.startsWith(`${javaRoot}/msm/scripting/`),
      );
      const mixins: Json[] = Array.isArray(modJson.mixins) ? [...modJson.mixins] : [];
      if (hasMixins && !mixins.includes(mixinConfig)) mixins.push(mixinConfig);
      // The client-only Mixin config of the copied client classes (B1014: a fluid's own fog), which a
      // dedicated server never loads.
      const clientMixinConfig = `${modId}.client.mixins.json`;
      if (generated.some((file) => file.path === `src/main/resources/${clientMixinConfig}`))
        mixins.push({ config: clientMixinConfig, environment: 'client' });
      // Client classes copied from the runtime (B1014): everything under msm/ but the script engine.
      const hasClientCopies = generated.some(
        (file) =>
          file.path.startsWith(`${javaRoot}/msm/`) &&
          !file.path.startsWith(`${javaRoot}/msm/scripting/`) &&
          !file.path.startsWith(`${javaRoot}/msm/mixin/`) &&
          file.path !== `${javaRoot}/msm/ModScriptServices.java`,
      );
      // The runtime's own Mixin that lets entities swim in water-like and lava-like fluids, on a
      // version that needs it (C19, ADR 0157 D4).
      const fluidMixin = generated.some(
        (file) => file.path === `${javaRoot}/msm/mixin/EntityFluidMixin.java`,
      );
      const finalModJson: JsonObject = {
        ...modJson,
        depends,
        entrypoints,
        ...(mixins.length > 0 ? { mixins } : {}),
        version: VERSION_PLACEHOLDER,
      };
      delete finalModJson.jars; // Loom writes the nested jar entries itself.

      const facts: ProjectFacts = {
        modId,
        modName:
          typeof modJson.name === 'string' && modJson.name.trim() !== '' ? modJson.name : modId,
        modVersion,
        javaPackage,
        modClassName,
        mcVersion: target.mcVersion,
        java: target.java,
        fabric,
        geckolib,
        msmVersion: input.meta.msmVersion,
        scripts: ejected.length > 0 ? [] : scripts,
        ejectedScripts: ejected.length > 0 ? scripts : [],
        runtimeCode:
          hasMixins || hasClientCopies
            ? {
                version: RUNTIME_VERSION,
                rhino: hasScripting ? RHINO_VERSION : undefined,
                licence: RUNTIME_LICENCE,
                client: hasClientCopies,
                ...(fluidMixin ? { fluidMixin } : {}),
                ...(mobRenderer ? { mobRenderer } : {}),
              }
            : undefined,
        wrapper: wrapper !== undefined,
      };

      const out = new Map<string, Uint8Array>();
      const conflicts = new Set<string>();
      const put = (path: string, data: Uint8Array | string): void => {
        if (out.has(path)) conflicts.add(path);
        out.set(path, typeof data === 'string' ? utf8.encode(data) : data);
      };
      put('settings.gradle.kts', settingsGradle(facts));
      put('build.gradle.kts', buildGradle(facts));
      put('gradle.properties', gradleProperties(facts));
      put('.gitignore', gitignore());
      put('README.md', readme(facts));
      put('LICENSE-NOTES.md', licenceNotes(facts));
      put('gradle/wrapper/gradle-wrapper.properties', wrapperProperties(facts));
      if (wrapper !== undefined) {
        put('gradlew', wrapper.gradlew);
        put('gradlew.bat', wrapper.gradlewBat);
        put('gradle/wrapper/gradle-wrapper.jar', wrapper.jar);
      }
      put(JAVA_PROJECT_MOD_JSON, modJsonText(finalModJson));
      for (const file of resources) put(`src/main/resources/${file.path}`, outputFileBytes(file));
      if (modMcmeta !== undefined) {
        put(
          'src/main/resources/pack.mcmeta',
          outputFileBytes({ path: 'pack.mcmeta', contents: modMcmeta, layer: 'datapack' }),
        );
        const keeper = filterKeeperTag(
          resources.map((file) => file.path),
          finalModJson,
        );
        if (keeper !== undefined) {
          put(`src/main/resources/${keeper.path}`, outputFileBytes(keeper));
        }
      }
      for (const file of generated) put(file.path, file.contents);
      if (out.has(EXPORT_MANIFEST_FILE)) conflicts.add(EXPORT_MANIFEST_FILE);
      if (conflicts.size > 0) {
        for (const path of [...conflicts].sort(comparePaths)) {
          problems.report({
            severity: 'error',
            code: ExportProblemCodes.conflict,
            file: path,
            message: `Two sources write ${path} in the Java project.`,
          });
        }
        return;
      }
      const manifest = exportManifest({
        target,
        meta: input.meta,
        exporterId: JAVA_PROJECT_EXPORTER_ID,
        fileCount: out.size,
      });
      out.set(
        EXPORT_MANIFEST_FILE,
        outputFileBytes({ path: EXPORT_MANIFEST_FILE, contents: manifest, layer: 'msm' }),
      );
      for (const path of [...out.keys()].sort(comparePaths)) {
        await input.sink.writeFile(path, out.get(path) as Uint8Array);
      }
    },
  };
}
