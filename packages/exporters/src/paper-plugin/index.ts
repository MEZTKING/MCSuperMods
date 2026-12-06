/**
 * The `paper-plugin` exporter (ADR 0134 D2, B786): one self-contained Paper plugin jar a server
 * owner drops into `plugins/`, built by pure TypeScript from the prebuilt Paper runtime
 * (`msm_paper`, `engine-paper/`), the mod's data pack, its commands, the games' Paper settings and
 * a written `paper-plugin.yml`. Nothing is compiled on the user's machine.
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
import { DEFAULT_MOD_VERSION, sanitiseModId } from '../fabric-content-jar/index';
import { EXPORT_MANIFEST_FILE, exportManifest } from '../manifest';
import { ExportProblemCodes } from '../problem-codes';
import { defaultDataPackMcmeta, PACK_MCMETA_FILE } from '../vanilla-packs/index';
import type { ModOnlyIds } from '../vanilla-packs/mod-only';
import { comparePaths } from '../zip';
import { PAPER_INDEX_PATH, PAPER_PACK_FOLDER, paperIndexJson, paperNamespaces } from './index-json';
import { PAPER_PLUGIN_YML, paperPluginYml } from './plugin-yml';
import { checkPaperPlugin, type PaperCheck } from './refusals';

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
  FABRIC_MOD_JSON_PATH,
  fabricOnlyMessage,
  type PaperCheck,
  type PaperCheckInput,
  type PaperCommand,
  type PaperCommandArgument,
  PLAIN_ARGUMENT_TYPES,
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

async function loadRuntime(
  load: PaperPluginOptions['loadPaperRuntimeJar'],
): Promise<{ entries: { path: string; data: Uint8Array }[] } | { reason: string }> {
  if (load === undefined) return { reason: 'this copy of MCSuperMods has no Paper runtime' };
  let bytes: Uint8Array | undefined;
  try {
    bytes = await load();
  } catch (error) {
    return {
      reason: `the Paper runtime could not be read (${error instanceof Error ? error.message : String(error)})`,
    };
  }
  if (bytes === undefined || bytes.length === 0) {
    return { reason: 'the Paper runtime was not found' };
  }
  let files: Record<string, Uint8Array>;
  try {
    files = unzipSync(bytes);
  } catch {
    return { reason: 'the Paper runtime file is not a jar' };
  }
  const entries = Object.entries(files)
    .filter(([path]) => !skipRuntimeEntry(path))
    .map(([path, data]) => ({ path, data }));
  if (entries.length === 0) return { reason: 'the Paper runtime file is empty' };
  return { entries };
}

/**
 * Builds the `paper-plugin` exporter (layers `resourcepack`, `datapack`, `msm`; ADR 0134 D2, D4).
 *
 * - Without `Target.paper`: `export.no-paper-target`, nothing written.
 * - Anything only MSM's Fabric mod can carry ({@link checkPaperPlugin}): one
 *   `export.paper.fabric-only` error per element, nothing written.
 * - Without the runtime's bytes: `export.paper.runtime-missing`, nothing written.
 * - Warnings, and the export goes ahead: `export.paper.rules-not-run`,
 *   `export.paper.resource-pack-apart`, `export.paper.plain-argument`.
 *
 * The jar holds the runtime's entries (but its own `paper-plugin.yml`, directories and signature
 * files), the data pack under `msm_pack/` with a `pack.mcmeta` (synthesised from the target's data
 * pack format when the project has none), `msm/paper/index.json`, the games' `msm/<ns>/paper/`
 * files, `paper-plugin.yml`, `LICENSE-MSM.txt` and `msm.export.json` last.
 *
 * @param options - Where the runtime jar comes from, and the host's mod-only ids.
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
      });
      for (const problem of check.problems) input.problems.report(problem);
      if (!check.ok || paper === undefined) return;

      const runtime = await loadRuntime(options.loadPaperRuntimeJar);
      if ('reason' in runtime) {
        input.problems.report({
          severity: 'error',
          code: ExportProblemCodes.paperRuntimeMissing,
          message: `The Paper plugin cannot be built: ${runtime.reason}. Install a copy of MCSuperMods that includes it.`,
        });
        return;
      }

      const identity = paperPluginIdentity({ projectName: input.projectName, files: input.files });
      const entries: { path: string; data: Uint8Array }[] = [...runtime.entries];
      const pack = check.pack.map((file) => ({
        ...file,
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
        ]),
        commands: check.commands,
        games: check.games.map((file) => file.path),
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
