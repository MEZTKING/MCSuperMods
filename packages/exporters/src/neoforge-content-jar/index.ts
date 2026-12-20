/**
 * The `neoforge-content-jar` exporter (ADR 0159 D5; the spike B1400's NQ7, S7): one NeoForge mod
 * jar of the `lowcodefml` kind (no code) holding the project's `assets/`, `data/` and `msm/` files
 * byte for byte as the Fabric content jar holds them (the same file assembly,
 * `assembleContentFiles`), `META-INF/neoforge.mods.toml`, and by default the NeoForge
 * `msm_runtime` jar (and GeckoLib's NeoForge jar where a mob needs it) nested under
 * `META-INF/jarjar/` and listed in `META-INF/jarjar/metadata.json`.
 *
 * Its own entry, `@msm/exporters/neoforge-content-jar`, loaded by `import()` only, never
 * re-exported from the package's index, so a host keeps it out of its start-up bundle. It never
 * reads files itself: the jars come from the factory's loaders, the facts from
 * `Target.loadNeoForgeFacts`. Lowering is unchanged: the files are the ones the Fabric jar gets.
 *
 * Owner: B1409.
 *
 * @packageDocumentation
 */

import { utf8 } from '@msm/core';
import type {
  Element,
  ElementKind,
  Exporter,
  ExporterInput,
  JsonObject,
  NeoForgeFacts,
  OutputFile,
  OutputLayer,
  Project,
  ResourceLocation,
  Target,
} from '@msm/plugin-api';
import {
  DEFAULT_MOD_VERSION,
  defaultModIdentity,
  type FabricContentJarOptions,
  MSM_RUNTIME_MOD_ID,
  RESERVED_MOD_IDS,
  runContentJar,
  SEPARATE_RUNTIME_EXPORTER_OPTION,
} from '../fabric-content-jar/index';
import { ExportProblemCodes } from '../problem-codes';
import {
  GECKOLIB_GROUP,
  JARJAR_FOLDER,
  JARJAR_METADATA_FILE,
  jarJarEntry,
  MSM_RUNTIME_GROUP,
  NEOFORGE_MOD_ID_PATTERN,
  NEOFORGE_MODS_TOML_FILE,
  neoforgeModsToml,
  UNNAMED_LICENCE,
} from './mods-toml';
import { villagerTypesDataMap } from './villager-types';

/** The exporter's id. */
export const NEOFORGE_CONTENT_JAR_EXPORTER_ID = 'neoforge-content-jar';

/** Mod ids NeoForge itself holds, beside the ones Fabric's rule reserves. */
const NEOFORGE_RESERVED_IDS: readonly string[] = ['neoforge', ...RESERVED_MOD_IDS];

/** One element a NeoForge jar leaves out, as {@link neoforgeLeftOut} finds it. */
export interface NeoForgeLeftOut {
  /** The element. */
  elementId: ResourceLocation;
  /** Its kind. */
  elementKind: string;
  /** The kind's sentence for it (`ElementKind.neoforgeLeftOut`). */
  sentence: string;
  /** The files its lowering writes alone (merged files, such as tags, are kept). */
  files: readonly { layer: OutputLayer; path: string }[];
}

/**
 * One note a NeoForge jar gives on an element it still carries whole, as {@link neoforgeNotes}
 * finds it (ADR 0159 F13, answered in ADR 0163; FX14).
 */
export interface NeoForgeNote {
  /** The element. */
  elementId: ResourceLocation;
  /** Its kind. */
  elementKind: string;
  /** The kind's sentence for it (`ElementKind.neoforgeNote`). */
  sentence: string;
}

/** Factory options of {@link createNeoForgeContentJarExporter}. */
export interface NeoForgeContentJarOptions extends FabricContentJarOptions {
  /**
   * Returns the NeoForge `msm_runtime` jar's bytes, or `undefined` when the host has none (a
   * build without the NeoForge runtime). Called only when the runtime is nested. A throw counts
   * as missing.
   */
  loadRuntimeJar?: () => Promise<Uint8Array | undefined>;
  /**
   * Returns GeckoLib's NeoForge jar (`NeoForgeFacts.geckolib.file`), or `undefined` when the host
   * has none. Called only when a mob needs GeckoLib and the runtime is nested. A throw counts as
   * missing.
   */
  loadGeckolibJar?: () => Promise<Uint8Array | undefined>;
  /**
   * The elements left out of the jar ({@link neoforgeLeftOut}, computed by the host from the
   * project): their own files are not written, and each gives one `export.neoforge.left-out`
   * warning with its kind's sentence.
   */
  leftOut?: readonly NeoForgeLeftOut[];
  /**
   * The notes on elements the jar still carries ({@link neoforgeNotes}, computed by the host from
   * the project): each gives one `export.neoforge.note` problem of severity `info` with its
   * kind's sentence; nothing is left out and the jar's files do not change.
   */
  notes?: readonly NeoForgeNote[];
}

/** Anything that gives a kind by its id, such as `@msm/core`'s `ElementKindRegistry`. */
export interface KindLookup {
  get(kindId: string): ElementKind | undefined;
}

/**
 * The project's elements a NeoForge jar for `target` leaves out (ADR 0159 D5): those whose kind's
 * `neoforgeLeftOut` gives a sentence (a fixed one, or one from the element and the target's
 * facts), each with the files its lowering writes alone. Empty when no kind says so, which is
 * every built-in kind's case (S9). Lowers only the elements left out.
 *
 * @param input - The project, the kinds and the target.
 */
export async function neoforgeLeftOut(input: {
  project: Project;
  kinds: KindLookup;
  target: Target;
}): Promise<NeoForgeLeftOut[]> {
  const out: NeoForgeLeftOut[] = [];
  const elements: Element[] = input.project.namespaces.flatMap((namespace) => namespace.elements);
  for (const element of elements) {
    const kind = input.kinds.get(element.kind);
    const rule = kind?.neoforgeLeftOut;
    if (kind === undefined || rule === undefined) continue;
    const sentence = typeof rule === 'string' ? rule : rule(element, input.target);
    if (!sentence) continue;
    let lowered: OutputFile[] = [];
    try {
      lowered = await kind.lower(element, input.target);
    } catch {
      // A kind that cannot lower here writes nothing to leave out; the export says why itself.
    }
    out.push({
      elementId: element.id,
      elementKind: element.kind,
      sentence,
      files: lowered
        .filter((file) => file.merge === undefined)
        .map((file) => ({ layer: file.layer, path: file.path })),
    });
  }
  return out;
}

/**
 * The notes a NeoForge jar for `target` gives on the project's elements (ADR 0159 F13, answered in
 * ADR 0163; FX14): those whose kind's `neoforgeNote` gives a sentence (a fixed one, or one from the
 * element, the target's facts and its NeoForge facts). Empty when the target has no NeoForge facts
 * or no kind says anything. Lowers nothing.
 *
 * @param input - The project, the kinds and the target.
 */
export async function neoforgeNotes(input: {
  project: Project;
  kinds: KindLookup;
  target: Target;
}): Promise<NeoForgeNote[]> {
  const elements: Element[] = input.project.namespaces.flatMap((namespace) => namespace.elements);
  const ruled = elements.flatMap((element) => {
    const kind = input.kinds.get(element.kind);
    return kind?.neoforgeNote === undefined ? [] : [{ element, rule: kind.neoforgeNote }];
  });
  if (ruled.length === 0) return [];
  const found = await neoforgeFactsOf(input.target);
  if ('reason' in found) return [];
  const out: NeoForgeNote[] = [];
  for (const { element, rule } of ruled) {
    const sentence = typeof rule === 'string' ? rule : rule(element, input.target, found.facts);
    if (!sentence) continue;
    out.push({ elementId: element.id, elementKind: element.kind, sentence });
  }
  return out;
}

/** The facts, or why there are none. */
async function neoforgeFactsOf(
  target: Target,
): Promise<{ facts: NeoForgeFacts } | { reason: string }> {
  if (target.neoforge === undefined || target.loadNeoForgeFacts === undefined) {
    return { reason: `NeoForge has no build for Minecraft ${target.mcVersion} yet` };
  }
  try {
    return { facts: await target.loadNeoForgeFacts() };
  } catch (error) {
    return {
      reason: `MCSuperMods could not read the NeoForge facts of Minecraft ${target.mcVersion} (${error instanceof Error ? error.message : String(error)})`,
    };
  }
}

function stringOf(value: unknown): string | undefined {
  return typeof value === 'string' && value.trim() !== '' ? value : undefined;
}

/**
 * A NeoForge mod id made from a Fabric one: `-` becomes `_`, and an id NeoForge does not take (or
 * holds itself) gains a `mod_` prefix, cut to 64 characters.
 *
 * @param id - A Fabric mod id.
 */
export function neoforgeModIdOf(id: string): string {
  const candidate = id.replaceAll('-', '_');
  return NEOFORGE_MOD_ID_PATTERN.test(candidate) && !NEOFORGE_RESERVED_IDS.includes(candidate)
    ? candidate
    : `mod_${candidate.replace(/^[^a-z]+/, '')}`.slice(0, 64);
}

/** GeckoLib's NeoForge build as the shared run takes it: its version and file name. */
type Geckolib = NonNullable<NeoForgeFacts['geckolib']> & { fileName: string };

/**
 * Builds the `neoforge-content-jar` exporter (layers `resourcepack`, `datapack`, `msm`).
 *
 * It writes what the Fabric content jar writes under `assets/`, `data/` and `msm/` (and its
 * `pack.mcmeta` when the pack settings take something out), plus NeoForge's villager types data
 * map where the project has villager types (`./villager-types`), with
 * `META-INF/neoforge.mods.toml` in place of `fabric.mod.json`: the content mod `lowcodefml`, the
 * licence (`All Rights Reserved` when the mod names none), the mod's id, version, name,
 * description and authors, and dependencies on `neoforge`, `minecraft` and `msm_runtime` (and
 * GeckoLib where a mob needs it) with ranges from the target's NeoForge facts. Unless
 * `separateRuntime` is set, the runtime jar (and GeckoLib's) is nested under `META-INF/jarjar/`
 * and listed in `META-INF/jarjar/metadata.json`; `msm.export.json` comes last.
 *
 * A project without an `msm:mod` element takes the Fabric jar's derived id with `-` made `_`
 * ({@link neoforgeModIdOf}); an element's own id NeoForge does not take is refused. Refusals, each
 * writing nothing: `export.neoforge.no-target` (no NeoForge build for the version),
 * `export.neoforge.runtime-missing`, `export.neoforge.bad-mod-id`, and the Fabric jar's
 * (`export.geckolib-missing`, `export.no-geckolib-target`, the assembly's). Elements in
 * {@link NeoForgeContentJarOptions.leftOut} are left out, each with an `export.neoforge.left-out`
 * warning; each of {@link NeoForgeContentJarOptions.notes} gives an `export.neoforge.note` of
 * severity `info`, the files unchanged.
 *
 * @param options - Where the jars come from, the runtime version and what is left out.
 */
export function createNeoForgeContentJarExporter(
  options: NeoForgeContentJarOptions = {},
): Exporter {
  return {
    id: NEOFORGE_CONTENT_JAR_EXPORTER_ID,
    displayName: 'NeoForge mod jar',
    layers: ['resourcepack', 'datapack', 'msm'],
    options: [SEPARATE_RUNTIME_EXPORTER_OPTION],
    async run(input: ExporterInput) {
      const { mcVersion } = input.target;
      const found = await neoforgeFactsOf(input.target);
      if ('reason' in found) {
        input.problems.report({
          severity: 'error',
          code: ExportProblemCodes.neoforgeNoTarget,
          message: `${found.reason}, so no NeoForge mod jar can be built for it.`,
        });
        return;
      }
      const { facts } = found;

      // What the kinds say NeoForge cannot carry: their own files are not written.
      const leftOut = new Set<string>();
      for (const entry of options.leftOut ?? []) {
        for (const file of entry.files) leftOut.add(`${file.layer}\0${file.path}`);
        input.problems.report({
          severity: 'warning',
          code: ExportProblemCodes.neoforgeLeftOut,
          elementId: entry.elementId,
          elementKind: entry.elementKind,
          message: entry.sentence,
        });
      }
      // What the kinds say of an element the jar still carries whole: a note, the files unchanged.
      for (const entry of options.notes ?? []) {
        input.problems.report({
          severity: 'info',
          code: ExportProblemCodes.neoforgeNote,
          elementId: entry.elementId,
          elementKind: entry.elementKind,
          message: entry.sentence,
        });
      }
      const kept = input.files.filter((file) => !leftOut.has(`${file.layer}\0${file.path}`));
      // NeoForge's villager types data map for the project's types (ADR 0159 F7; B1493): the one
      // data file the NeoForge jar holds that the Fabric jar does not.
      const dataMap = villagerTypesDataMap(kept);
      const files = dataMap === undefined ? kept : [...kept, dataMap];
      const provided = files.some(
        (file) => file.layer === 'msm' && file.path === 'fabric.mod.json',
      );

      await runContentJar({ ...input, files }, options, {
        exporterId: NEOFORGE_CONTENT_JAR_EXPORTER_ID,
        folder: JARJAR_FOLDER,
        geckolib:
          facts.geckolib === undefined
            ? undefined
            : { ...facts.geckolib, fileName: facts.geckolib.file.fileName },
        noGeckolib: `GeckoLib has no NeoForge build for Minecraft ${mcVersion}`,
        runtime: ['The NeoForge msm_runtime', ExportProblemCodes.neoforgeRuntimeMissing],
        // The Fabric jar's identity, so the filter's keeper tag is named alike in both.
        defaultModJson: () => defaultModIdentity(input.projectName, input.files),
        files: (modJson, jar) => {
          const id = typeof modJson.id === 'string' ? modJson.id : '';
          const modId = provided ? id : neoforgeModIdOf(id);
          if (modId !== neoforgeModIdOf(modId)) {
            input.problems.report({
              severity: 'error',
              code: ExportProblemCodes.neoforgeBadModId,
              message: `NeoForge does not take the mod id "${id}", so no NeoForge mod jar was built. Change the mod id, for example to "${neoforgeModIdOf(id)}".`,
            });
            return undefined;
          }
          const geckolib = jar.geckolib as Geckolib | undefined;
          const dependencies: [string, string][] = [
            ['neoforge', facts.modsToml.neoforge],
            ['minecraft', facts.modsToml.minecraft],
            [MSM_RUNTIME_MOD_ID, `[${jar.dependsVersion},)`],
          ];
          if (geckolib !== undefined) dependencies.push([geckolib.modId, geckolib.dependency]);
          const toml = neoforgeModsToml({
            loaderVersion: facts.modsToml.loaderVersion,
            licence: stringOf(modJson.license) ?? UNNAMED_LICENCE,
            modId,
            version: stringOf(modJson.version) ?? DEFAULT_MOD_VERSION,
            displayName: stringOf(modJson.name) ?? modId,
            description: stringOf(modJson.description),
            authors: Array.isArray(modJson.authors) ? modJson.authors : [],
            dependencies,
            // NeoForge's data pack first, so the villager types data map's entries replace its own.
            ...(dataMap === undefined ? {} : { after: ['neoforge'] }),
          });
          const out: OutputFile[] = [
            { path: NEOFORGE_MODS_TOML_FILE, contents: utf8.encode(toml), layer: 'msm' },
          ];
          const nested: JsonObject[] = [];
          if (jar.runtimePath !== undefined) {
            const version = jar.runtimeVersion;
            nested.push(
              jarJarEntry(
                MSM_RUNTIME_GROUP,
                MSM_RUNTIME_MOD_ID,
                version,
                `[${version},)`,
                jar.runtimePath,
              ),
            );
          }
          if (geckolib !== undefined && jar.geckolibPath !== undefined) {
            const { fileName, version } = geckolib;
            nested.push(
              jarJarEntry(
                GECKOLIB_GROUP,
                // The file name less its version: `geckolib-neoforge-<mc>` from GeckoLib's own.
                fileName.replace(`-${version}.jar`, '').replace(/\.jar$/, ''),
                version,
                geckolib.dependency,
                jar.geckolibPath,
              ),
            );
          }
          if (nested.length > 0) {
            out.push({ path: JARJAR_METADATA_FILE, contents: { jars: nested }, layer: 'msm' });
          }
          return out;
        },
      });
    },
  };
}
