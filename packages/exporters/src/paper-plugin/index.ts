/**
 * The `paper-plugin` exporter (ADR 0134 D2, B786; Rules by ADR 0144, B1102): one self-contained
 * Paper plugin jar a server owner drops into `plugins/`, built by pure TypeScript from the
 * prebuilt Paper runtime (`msm_paper`, `engine-paper/`), the mod's data pack with the Rules'
 * no-mod overlay applied, its commands, the Rules' Paper scripts and the project's own scripts
 * that name only what the Paper host has (ADR 0144 A8, B1109; transpiled, with the script engine
 * Rhino beside them only then), the games' Paper settings and a written `paper-plugin.yml`.
 * Nothing is compiled on the user's machine.
 *
 * This is the package entry `@msm/exporters/paper-plugin`, loaded by `import()` only: it is never
 * re-exported from `src/index.ts`, which the app's first paint reaches (ADR 0134,
 * "Rules the briefs kept").
 *
 * The exporter writes jar entries to its sink; the host passes a zip sink (`createZipSink`), whose
 * archive is deterministic (sorted entries, fixed timestamps, no directory entries, ADR 0013). It
 * never reads files itself: the runtime jar's bytes come from the factory's `loadPaperRuntimeJar`.
 *
 * @packageDocumentation
 */

import { utf8 } from '@msm/core';
import type {
  Exporter,
  ExporterInput,
  Json,
  JsonObject,
  OutputFile,
  ResourceLocation,
} from '@msm/plugin-api';
import { unzipSync } from 'fflate';
import { outputFileBytes } from '../contents';
import {
  DEFAULT_MOD_VERSION,
  type ScriptTranspileResult,
  sanitiseModId,
} from '../fabric-content-jar/index';
import { EXPORT_MANIFEST_FILE, exportManifest } from '../manifest';
import { packMcmetaWithAnchoredFilter } from '../pack-filter';
import { ExportProblemCodes } from '../problem-codes';
import { paperScriptTarget } from '../rules-overlay';
import { defaultDataPackMcmeta, PACK_MCMETA_FILE } from '../vanilla-packs/index';
import type { ModOnlyIds } from '../vanilla-packs/mod-only';
import { comparePaths } from '../zip';
import { PAPER_INDEX_PATH, PAPER_PACK_FOLDER, paperIndexJson, paperNamespaces } from './index-json';
import { PAPER_PLUGIN_YML, paperPluginYml } from './plugin-yml';
import { checkPaperPlugin, checkPaperScripts, type PaperCheck } from './refusals';

export {
  PAPER_INDEX_FORMAT,
  PAPER_INDEX_PATH,
  PAPER_PACK_FOLDER,
  paperIndexJson,
  paperNamespaces,
} from './index-json';
export {
  PAPER_BOOTSTRAPPER_CLASS,
  PAPER_MAIN_CLASS,
  PAPER_PLUGIN_YML,
  PAPER_PLUGIN_YML_KEYS,
  type PaperPluginYml,
  paperPluginYml,
} from './plugin-yml';
export {
  checkPaperPlugin,
  checkPaperScripts,
  FABRIC_MOD_JSON_PATH,
  fabricOnlyMessage,
  PAPER_COMMAND_EVENT_ACTIONS,
  type PaperCheck,
  type PaperCheckInput,
  type PaperCommand,
  type PaperCommandArgument,
  type PaperCommandRuns,
  type PaperRule,
  PLAIN_ARGUMENT_TYPES,
  paperOwnScripts,
  paperScriptNeedsModMessage,
  paperScriptNeedsModSentence,
  paperScriptRequires,
  paperScriptVerdicts,
} from './refusals';

/** The exporter's id. */
export const PAPER_PLUGIN_EXPORTER_ID = 'paper-plugin';

/** MSM's MIT notice in every exported jar (ADR 0134 D9). */
export const PAPER_LICENCE_FILE = 'LICENSE-MSM.txt';

/**
 * The notice's text: the runtime is MSM's own code under MIT; nothing of Paper or Mojang is in
 * the jar (ADR 0134 D9, B780 P17).
 */
export const PAPER_LICENCE_TEXT = `This plugin was made with MCSuperMods. It carries the MCSuperMods Paper runtime
(the classes under dev/mcsupermods/paper/), which is under the MIT License below.
The rest of the plugin (its data pack, commands and settings) belongs to its maker.
Nothing of Paper or of Minecraft is in this file.

MIT License

Copyright (c) 2026 MEZTKING and MCSuperMods contributors

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.
`;

/** Factory options of {@link createPaperPluginExporter}. */
export interface PaperPluginOptions {
  /**
   * Returns the Paper runtime jar's bytes (`runtime/msm_paper-mc-<mc>.jar` in the app), or
   * `undefined` when the host has none. A throw counts as missing.
   */
  loadPaperRuntimeJar?: () => Promise<Uint8Array | undefined>;
  /**
   * Returns the staged Rhino jar's bytes (`runtime/rhino-<version>.jar` in the app, built by
   * `engine-paper`: Rhino's classes without its manifest and module descriptor, with the
   * MPL-2.0 text at `META-INF/licenses/rhino-LICENSE.txt`; ADR 0144 A7), or `undefined` when
   * the host has none. Called only when the jar carries a script; its entries are copied as
   * they are. A throw counts as missing (`export.paper.rhino-missing`).
   */
  loadRhinoJar?: () => Promise<Uint8Array | undefined>;
  /**
   * Transpiles one script to the ES5 JavaScript the runtime's Rhino runs, as for the Fabric
   * content jar (ADR 0031 D5). Called once per carried script, in path order; `name` is the
   * script's TypeScript path as the Fabric jar has it (`msm/<ns>/script/rules/<book path>.ts`
   * for a rule book, `msm/<ns>/script/<path>.ts` for a script of the project's own).
   * Without it, a project with a script to carry reports `export.transpiler-missing` and
   * writes nothing.
   */
  transpileScript?: (source: string, name: string) => Promise<ScriptTranspileResult>;
  /**
   * Checks one script of the project's own against the Paper typings (ADR 0144 A8, B1109):
   * `path` is its TypeScript path (`msm/<ns>/script/<path>.ts`) and `source` its text; the
   * answer names the Script API globals, members and events it uses that a Paper server does
   * not have, in source order, and is empty for a script that may be carried. Called once per
   * such script, in path order, before anything else. Without it (and for a script whose check
   * throws) every script of the project's own is refused as before B1109.
   */
  checkPaperScript?: (path: string, source: string) => Promise<string[]>;
  /**
   * The project's mod-only ids, as the host computes them for the vanilla data pack
   * (`modOnlyIdsOf`): data pack files naming one are refused (ADR 0134 D4).
   */
  modOnly?: ModOnlyIds;
  /** The element that made a file, if known, so each refusal names its element. */
  elementOf?: (path: string) => ResourceLocation | undefined;
}

/** The plugin's name and version, from the `msm:mod` element or the project. */
export interface PaperPluginIdentity {
  /** The mod id: the plugin's `name` and the index's `mod`. */
  id: string;
  version: string;
  description: string;
  authors: string[];
}

const isObject = (value: Json | undefined): value is JsonObject =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

function parsed(file: OutputFile | undefined): JsonObject | undefined {
  if (file === undefined) return undefined;
  let value: Json;
  if (file.contents instanceof Uint8Array) {
    try {
      value = JSON.parse(utf8.decode(file.contents)) as Json;
    } catch {
      return undefined;
    }
  } else value = file.contents;
  return isObject(value) ? value : undefined;
}

/**
 * The plugin's identity: the `msm:mod` element's `fabric.mod.json` (its id, version, description
 * and authors) when there is one, else the mod id the Fabric content jar would take (the project
 * name, else the first namespace, else `msm_mod`) and version 1.0.0.
 *
 * @param input - The project name and the lowered files.
 */
export function paperPluginIdentity(input: {
  projectName: string;
  files: readonly OutputFile[];
}): PaperPluginIdentity {
  const modJson = parsed(
    input.files.find((file) => file.layer === 'msm' && file.path === 'fabric.mod.json'),
  );
  const namespace = input.files
    .map((file) => /^(?:data|msm)\/([^/]+)\//.exec(file.path)?.[1])
    .find((ns) => ns !== undefined && ns !== 'minecraft');
  const id =
    (typeof modJson?.id === 'string' ? sanitiseModId(modJson.id) : undefined) ??
    sanitiseModId(input.projectName) ??
    (namespace === undefined ? undefined : sanitiseModId(namespace)) ??
    'msm_mod';
  const version =
    typeof modJson?.version === 'string' && modJson.version.trim() !== ''
      ? modJson.version
      : DEFAULT_MOD_VERSION;
  const name =
    typeof modJson?.name === 'string' && modJson.name.trim() !== ''
      ? modJson.name
      : input.projectName.trim() === ''
        ? id
        : input.projectName;
  const description =
    typeof modJson?.description === 'string' && modJson.description.trim() !== ''
      ? modJson.description
      : `${name}, made with MCSuperMods.`;
  const authors: string[] = [];
  for (const author of Array.isArray(modJson?.authors) ? modJson.authors : []) {
    if (typeof author === 'string' && author.trim() !== '') authors.push(author);
    else if (isObject(author) && typeof author.name === 'string' && author.name.trim() !== '') {
      authors.push(author.name);
    }
  }
  return { id, version, description, authors };
}

/**
 * The plugin jar's file name: `<mod id>-<version>-paper.jar`, characters a file name cannot hold
 * in the version replaced by `_`.
 */
export function paperPluginFileName(identity: Pick<PaperPluginIdentity, 'id' | 'version'>): string {
  return `${identity.id}-${identity.version.replace(/[^A-Za-z0-9._+-]/g, '_')}-paper.jar`;
}

/** A runtime jar entry the plugin does not carry: its own plugin file, directories, signatures. */
function skipRuntimeEntry(path: string): boolean {
  if (path.endsWith('/')) return true;
  if (path === PAPER_PLUGIN_YML || path === 'plugin.yml' || path === EXPORT_MANIFEST_FILE) {
    return true;
  }
  return /^META-INF\/(?:[^/]+\.(?:SF|RSA|DSA|EC)|SIG-[^/]+)$/i.test(path);
}

/** A jar's entries, or why it cannot be used; `what` names the jar in the reason. */
async function loadJar(
  load: (() => Promise<Uint8Array | undefined>) | undefined,
  what: string,
  skip: (path: string) => boolean,
): Promise<{ entries: { path: string; data: Uint8Array }[] } | { reason: string }> {
  if (load === undefined) return { reason: `this copy of MCSuperMods has no ${what}` };
  let bytes: Uint8Array | undefined;
  try {
    bytes = await load();
  } catch (error) {
    return {
      reason: `the ${what} could not be read (${error instanceof Error ? error.message : String(error)})`,
    };
  }
  if (bytes === undefined || bytes.length === 0) {
    return { reason: `the ${what} was not found` };
  }
  let files: Record<string, Uint8Array>;
  try {
    files = unzipSync(bytes);
  } catch {
    return { reason: `the ${what} file is not a jar` };
  }
  const entries = Object.entries(files)
    .filter(([path]) => !skip(path))
    .map(([path, data]) => ({ path, data }));
  if (entries.length === 0) return { reason: `the ${what} file is empty` };
  return { entries };
}

/**
 * Transpiles the Paper scripts to the `.js` files the jar carries; `undefined` after reporting
 * why the export must stop (no transpiler, a throw, a syntax error).
 */
async function transpilePaperScripts(
  check: PaperCheck,
  transpile: PaperPluginOptions['transpileScript'],
  problems: ExporterInput['problems'],
): Promise<{ path: string; data: Uint8Array }[] | undefined> {
  if (check.scriptSources.length === 0) return [];
  if (transpile === undefined) {
    problems.report({
      severity: 'error',
      code: ExportProblemCodes.transpilerMissing,
      message: `The project has ${check.scriptSources.length} script(s) for the Paper server, but this host cannot transpile scripts, so no Paper plugin was built.`,
    });
    return undefined;
  }
  const out: { path: string; data: Uint8Array }[] = [];
  let failed = false;
  for (const [index, script] of check.scriptSources.entries()) {
    const name = paperScriptTarget(script.path) ?? script.path;
    let result: ScriptTranspileResult;
    try {
      result = await transpile(utf8.decode(outputFileBytes(script)), name);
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
    out.push({ path: check.scripts[index] as string, data: utf8.encode(result.js) });
  }
  return failed ? undefined : out;
}

/**
 * Builds the `paper-plugin` exporter (layers `resourcepack`, `datapack`, `msm`; ADR 0134 D2, D4).
 *
 * - Without `Target.paper`: `export.no-paper-target`, nothing written.
 * - Anything only MSM's Fabric mod can carry ({@link checkPaperPlugin}): one
 *   `export.paper.fabric-only` error per element, nothing written. A script of the project's
 *   own is among them unless `checkPaperScript` finds it names only what a Paper server has
 *   (ADR 0144 A8); its refusal then names the first thing it uses beyond that.
 * - Without the runtime's bytes: `export.paper.runtime-missing`, nothing written.
 * - With a script to carry (ADR 0144 D7): without `transpileScript`,
 *   `export.transpiler-missing`; without Rhino's bytes, `export.paper.rhino-missing`; a script
 *   that does not transpile stops the export with its problems. Nothing written.
 * - Warnings, and the export goes ahead: `export.paper.rule-needs-mod` (one a rule left out),
 *   `export.paper.resource-pack-apart`, `export.paper.plain-argument`; the info
 *   `export.paper.rules-run` counts the rules that run.
 *
 * The jar holds the runtime's entries (but its own `paper-plugin.yml`, directories and signature
 * files), the data pack under `msm_pack/` with the Rules' no-mod overlay applied and a
 * `pack.mcmeta` (synthesised from the target's data pack format when the project has none),
 * `msm/paper/index.json` (format 2), the games' `msm/<ns>/paper/` files, the Rules' Paper
 * scripts as `msm/<ns>/script/rules/<book path>.js`, the project's own scripts that passed as
 * `msm/<ns>/script/<path>.js` and, only with a script, Rhino's entries as the staged jar has
 * them, `paper-plugin.yml`, `LICENSE-MSM.txt` and `msm.export.json` last. The books' sidecars
 * and Fabric's own rule scripts are never in the jar.
 *
 * @param options - Where the runtime and Rhino jars come from, the script transpiler, the
 *   check of the project's own scripts, and the host's mod-only ids.
 */
export function createPaperPluginExporter(options: PaperPluginOptions = {}): Exporter {
  return {
    id: PAPER_PLUGIN_EXPORTER_ID,
    displayName: 'Paper plugin',
    layers: ['resourcepack', 'datapack', 'msm'],
    async run(input: ExporterInput) {
      const paper = input.target.paper;
      const check: PaperCheck = checkPaperPlugin({
        files: input.files,
        target: input.target,
        ...(options.modOnly === undefined ? {} : { modOnly: options.modOnly }),
        ...(options.elementOf === undefined ? {} : { elementOf: options.elementOf }),
        // ADR 0144 A8: the project's own scripts, checked against the Paper typings first.
        ...(options.checkPaperScript === undefined || paper === undefined
          ? {}
          : { scriptChecks: await checkPaperScripts(input.files, options.checkPaperScript) }),
      });
      for (const problem of check.problems) input.problems.report(problem);
      if (!check.ok || paper === undefined) return;

      // Scripts first: a syntax error stops the export before any jar is read.
      const scripts = await transpilePaperScripts(check, options.transpileScript, input.problems);
      if (scripts === undefined) return;

      const runtime = await loadJar(options.loadPaperRuntimeJar, 'Paper runtime', skipRuntimeEntry);
      if ('reason' in runtime) {
        input.problems.report({
          severity: 'error',
          code: ExportProblemCodes.paperRuntimeMissing,
          message: `The Paper plugin cannot be built: ${runtime.reason}. Install a copy of MCSuperMods that includes it.`,
        });
        return;
      }

      const entries: { path: string; data: Uint8Array }[] = [...runtime.entries, ...scripts];
      if (scripts.length > 0) {
        // ADR 0144 D7, A7: Rhino goes only into a jar that carries a script, as it was staged.
        const rhino = await loadJar(options.loadRhinoJar, 'script engine (Rhino)', (path) =>
          path.endsWith('/'),
        );
        if ('reason' in rhino) {
          input.problems.report({
            severity: 'error',
            code: ExportProblemCodes.paperRhinoMissing,
            message: `The Paper plugin cannot be built: your rules or scripts need a script engine on the server, and ${rhino.reason}. Install a copy of MCSuperMods that includes it.`,
          });
          return;
        }
        entries.push(...rhino.entries);
      }

      const identity = paperPluginIdentity({ projectName: input.projectName, files: input.files });
      const pack = check.pack.map((file) => ({
        ...(file.path === PACK_MCMETA_FILE ? packMcmetaWithAnchoredFilter(file) : file),
        path: `${PAPER_PACK_FOLDER}/${file.path}`,
      }));
      if (!check.pack.some((file) => file.path === PACK_MCMETA_FILE)) {
        pack.push({
          path: `${PAPER_PACK_FOLDER}/${PACK_MCMETA_FILE}`,
          contents: defaultDataPackMcmeta(input.projectName, input.target),
          layer: 'datapack',
        });
      }
      for (const file of [...pack, ...check.games]) {
        entries.push({ path: file.path, data: outputFileBytes(file) });
      }
      const index = paperIndexJson({
        mod: identity.id,
        minBuild: paper.minBuild,
        namespaces: paperNamespaces([
          ...check.pack,
          ...check.games,
          ...check.commands.map((c) => ({ path: c.file })),
          ...check.scripts.map((path) => ({ path })),
        ]),
        commands: check.commands,
        games: check.games.map((file) => file.path),
        scripts: check.scripts,
      });
      entries.push(
        {
          path: PAPER_INDEX_PATH,
          data: outputFileBytes({ path: PAPER_INDEX_PATH, contents: index, layer: 'msm' }),
        },
        {
          path: PAPER_PLUGIN_YML,
          data: utf8.encode(
            paperPluginYml({
              name: identity.id,
              version: identity.version,
              apiVersion: paper.apiVersion,
              description: identity.description,
              authors: identity.authors,
            }),
          ),
        },
        { path: PAPER_LICENCE_FILE, data: utf8.encode(PAPER_LICENCE_TEXT) },
      );

      const seen = new Set<string>();
      const conflicts = new Set<string>();
      for (const entry of entries) {
        if (seen.has(entry.path) || entry.path === EXPORT_MANIFEST_FILE) conflicts.add(entry.path);
        seen.add(entry.path);
      }
      if (conflicts.size > 0) {
        for (const path of [...conflicts].sort(comparePaths)) {
          input.problems.report({
            severity: 'error',
            code: ExportProblemCodes.conflict,
            file: path,
            message: `Two files would be written at ${path} in the Paper plugin; a jar can hold only one.`,
          });
        }
        return;
      }

      entries.sort((a, b) => comparePaths(a.path, b.path));
      for (const entry of entries) await input.sink.writeFile(entry.path, entry.data);
      const manifest = exportManifest({
        target: input.target,
        meta: input.meta,
        exporterId: PAPER_PLUGIN_EXPORTER_ID,
        fileCount: entries.length,
      });
      await input.sink.writeFile(
        EXPORT_MANIFEST_FILE,
        outputFileBytes({ path: EXPORT_MANIFEST_FILE, contents: manifest, layer: 'msm' }),
      );
    },
  };
}
