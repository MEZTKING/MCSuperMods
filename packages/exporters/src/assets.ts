/**
 * Passes project assets (textures, sounds, fonts, texts, shaders) through to the export, and
 * writes kept files (`kept/<layer>/<path>`, ADR 0151 D4 and D7) byte for byte at their own
 * path in their own layer.
 *
 * @packageDocumentation
 */

import {
  isProjectRelativePath,
  type OutputFile,
  type OutputLayer,
  type Problem,
  type Project,
} from '@msm/plugin-api';
import { ExportProblemCodes } from './problem-codes';
import { comparePaths } from './zip';

/**
 * The first path segments of assets that are copied into the resource pack. Anything else is
 * reported as `export.asset-skipped` (info) and left out.
 */
export const EXPORTED_ASSET_FOLDERS: readonly string[] = Object.freeze([
  'textures',
  'sounds',
  'font',
  'texts',
  'shaders',
]);

/**
 * The schema reference given to texture animation sidecars (`*.png.mcmeta`), so the export
 * gate validates them like lowered JSON.
 */
export const TEXTURE_META_SCHEMA = 'resource:texture_meta';

/**
 * The schema reference given to shader program JSON assets (`shaders/<path>.json`), so the
 * export gate validates them like a lowered `minecraft:shader` element (ADR 0106 D2).
 */
export const SHADER_PROGRAM_SCHEMA = 'resource:shader';

/**
 * The text language given to GLSL shader sources (`.vsh`, `.fsh`, `.glsl` under `shaders/`).
 * No checker exists for it, so an export without one reports `export.language-unchecked`
 * (ADR 0106 D2); the bytes pass through unchanged.
 */
export const SHADER_SOURCE_LANGUAGE = 'glsl';

const SHADER_SOURCE_EXTENSIONS: readonly string[] = ['.vsh', '.fsh', '.glsl'];

/** True for a shader program definition such as `shaders/post/tint.json`. */
export function isShaderProgramPath(path: string): boolean {
  return path.startsWith('shaders/') && path.endsWith('.json');
}

/** True for a GLSL shader source such as `shaders/post/tint.fsh` or `shaders/include/fog.glsl`. */
export function isShaderSourcePath(path: string): boolean {
  return path.startsWith('shaders/') && SHADER_SOURCE_EXTENSIONS.some((ext) => path.endsWith(ext));
}

/**
 * The reserved first folder of a kept file: a file of a brought-in pack that MSM has no kind
 * for (ADR 0151 D4), held as a project asset at `kept/<layer>/<path>` in any namespace.
 */
export const KEPT_FOLDER = 'kept';

/**
 * The layers a kept file may name, as {@link OutputLayer} names them. The `msm` layer is
 * MSM's own and never holds a brought-in file.
 */
export const KEPT_LAYERS: readonly OutputLayer[] = Object.freeze(['resourcepack', 'datapack']);

/** True for a project asset below the reserved {@link KEPT_FOLDER}. */
export function isKeptPath(path: string): boolean {
  return path.startsWith(`${KEPT_FOLDER}/`);
}

/**
 * Where a kept asset is written: its layer and its path at the root of that layer, or
 * `undefined` when the asset is not a kept file, names no layer of {@link KEPT_LAYERS}, has
 * nothing after the layer or is not a safe relative path.
 *
 * @example
 * ```ts
 * keptPlace('kept/datapack/data/lostcities/profiles/default.json');
 * // { layer: 'datapack', path: 'data/lostcities/profiles/default.json' }
 * keptPlace('kept/resourcepack/LICENSE'); // { layer: 'resourcepack', path: 'LICENSE' }
 * ```
 *
 * @param assetPath - The asset's path within its namespace.
 */
export function keptPlace(assetPath: string): { layer: OutputLayer; path: string } | undefined {
  if (!isKeptPath(assetPath) || !isProjectRelativePath(assetPath)) return undefined;
  const rest = assetPath.slice(KEPT_FOLDER.length + 1);
  const slash = rest.indexOf('/');
  if (slash === -1) return undefined;
  const layer = rest.slice(0, slash) as OutputLayer;
  const path = rest.slice(slash + 1);
  if (!KEPT_LAYERS.includes(layer) || !isProjectRelativePath(path)) return undefined;
  return { layer, path };
}

/**
 * The asset path of a file kept at `path` of `layer` (the inverse of {@link keptPlace}).
 *
 * @param layer - `resourcepack` or `datapack`.
 * @param path - The file's path at the root of that layer, such as `optifine/sky/world0/sky1.properties`.
 */
export function keptAssetPath(layer: OutputLayer, path: string): string {
  return `${KEPT_FOLDER}/${layer}/${path}`;
}

/** True for a texture animation sidecar such as `textures/block/lava.png.mcmeta`. */
export function isTextureMetaPath(path: string): boolean {
  return path.startsWith('textures/') && path.endsWith('.png.mcmeta');
}

/**
 * Reads every exportable project asset and returns it as a `resourcepack` output file at
 * `assets/<namespace>/<asset path>`, in namespace and then path order. Texture animation
 * sidecars (`.png.mcmeta` files under `textures/`) carry `schema: 'resource:texture_meta'`,
 * so the validation gate checks them; only project-authored sidecars are exported. Shader
 * program JSON under `shaders/` carries {@link SHADER_PROGRAM_SCHEMA}, and GLSL sources carry
 * the language {@link SHADER_SOURCE_LANGUAGE}, so they are counted as unchecked text.
 *
 * A kept asset (`kept/<layer>/<path>`, {@link keptPlace}) is written at `<path>` of its layer,
 * byte for byte, with no schema and no language, whatever its namespace; it meets the other
 * files at that layer and path like any asset (two at one path are `export.conflict`). One
 * that names no kept layer, or has an unsafe path, is an `export.asset-skipped` info or an
 * `export.unsafe-path` error.
 *
 * Other assets outside {@link EXPORTED_ASSET_FOLDERS} yield an `export.asset-skipped` info; an
 * unsafe asset path yields an `export.unsafe-path` error and a failed read an
 * `export.asset-read-failed` error, and neither contributes a file.
 *
 * @param project - The project whose assets are exported.
 * @param readAsset - Reads one asset's bytes, given its namespace and asset path.
 * @returns The asset files and the problems found.
 */
export async function assetOutputFiles(
  project: Project,
  readAsset: (namespace: string, path: string) => Promise<Uint8Array>,
): Promise<{ files: OutputFile[]; problems: Problem[] }> {
  const files: OutputFile[] = [];
  const problems: Problem[] = [];
  const namespaces = [...project.namespaces].sort((a, b) => comparePaths(a.name, b.name));
  for (const namespace of namespaces) {
    const assets = [...namespace.assets].sort((a, b) => comparePaths(a.path, b.path));
    for (const asset of assets) {
      if (isKeptPath(asset.path)) {
        const kept = await keptOutputFile(namespace.name, asset.path, readAsset);
        if (kept.file !== undefined) files.push(kept.file);
        if (kept.problem !== undefined) problems.push(kept.problem);
        continue;
      }
      const outputPath = `assets/${namespace.name}/${asset.path}`;
      if (!isProjectRelativePath(asset.path) || !isProjectRelativePath(outputPath)) {
        problems.push({
          severity: 'error',
          code: ExportProblemCodes.unsafePath,
          file: outputPath,
          message: `Asset ${JSON.stringify(asset.path)} in namespace ${namespace.name} does not have a safe relative path.`,
        });
        continue;
      }
      const folder = asset.path.split('/')[0] as string;
      if (!EXPORTED_ASSET_FOLDERS.includes(folder) || !asset.path.includes('/')) {
        problems.push({
          severity: 'info',
          code: ExportProblemCodes.assetSkipped,
          file: outputPath,
          message: `Asset ${asset.path} in namespace ${namespace.name} is not under ${EXPORTED_ASSET_FOLDERS.map((f) => `${f}/`).join(', ')} and was not exported.`,
        });
        continue;
      }
      let contents: Uint8Array;
      try {
        contents = await readAsset(namespace.name, asset.path);
      } catch (error) {
        problems.push({
          severity: 'error',
          code: ExportProblemCodes.assetReadFailed,
          file: outputPath,
          message: `Could not read asset ${asset.path} in namespace ${namespace.name}: ${error instanceof Error ? error.message : String(error)}`,
        });
        continue;
      }
      const file: OutputFile = { path: outputPath, contents, layer: 'resourcepack' };
      if (isTextureMetaPath(asset.path)) file.schema = TEXTURE_META_SCHEMA;
      else if (isShaderProgramPath(asset.path)) file.schema = SHADER_PROGRAM_SCHEMA;
      else if (isShaderSourcePath(asset.path)) file.language = SHADER_SOURCE_LANGUAGE;
      files.push(file);
    }
  }
  return { files, problems };
}

/** The output file of one kept asset, or the problem that keeps it out. */
async function keptOutputFile(
  namespace: string,
  assetPath: string,
  readAsset: (namespace: string, path: string) => Promise<Uint8Array>,
): Promise<{ file?: OutputFile; problem?: Problem }> {
  if (!isProjectRelativePath(assetPath)) {
    return {
      problem: {
        severity: 'error',
        code: ExportProblemCodes.unsafePath,
        file: assetPath,
        message: `Kept file ${JSON.stringify(assetPath)} in namespace ${namespace} does not have a safe relative path.`,
      },
    };
  }
  const place = keptPlace(assetPath);
  if (place === undefined) {
    return {
      problem: {
        severity: 'info',
        code: ExportProblemCodes.assetSkipped,
        file: assetPath,
        message: `Kept file ${assetPath} in namespace ${namespace} is not under ${KEPT_LAYERS.map((layer) => `${KEPT_FOLDER}/${layer}/`).join(' or ')} and was not exported.`,
      },
    };
  }
  try {
    const contents = await readAsset(namespace, assetPath);
    return { file: { path: place.path, contents, layer: place.layer } };
  } catch (error) {
    return {
      problem: {
        severity: 'error',
        code: ExportProblemCodes.assetReadFailed,
        file: assetPath,
        message: `Could not read kept file ${assetPath} in namespace ${namespace}: ${error instanceof Error ? error.message : String(error)}`,
      },
    };
  }
}
