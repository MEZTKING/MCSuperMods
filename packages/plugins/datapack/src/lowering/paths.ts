/**
 * Output path helpers for data pack lowering. Folder names always come from the target
 * (`target.folders.data`), never from this plugin.
 */
import type {
  DataFolderKey,
  ResourceLocation,
  Target,
  TargetFacts,
  VersionedDataFolderKey,
} from '@msm/plugin-api';

/** Thrown by lowering when an element cannot be turned into an output file. */
export class DataPackLoweringError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'DataPackLoweringError';
  }
}

const NAMESPACE_PATTERN = /^[a-z0-9_.-]+$/;
const PATH_PATTERN = /^[a-z0-9_.-]+(\/[a-z0-9_.-]+)*$/;

/**
 * Splits a resource location into its namespace and path, rejecting anything that would not
 * form a safe vanilla resource path (no empty segments, no `..`, lower case only).
 *
 * @param id - The element id, such as `example:gameplay/ruby`.
 * @returns The namespace and path.
 * @throws {@link DataPackLoweringError} If `id` is not a valid resource location.
 */
export function splitResourceLocation(id: ResourceLocation | string): {
  namespace: string;
  path: string;
} {
  const colon = id.indexOf(':');
  const namespace = colon < 0 ? '' : id.slice(0, colon);
  const path = colon < 0 ? '' : id.slice(colon + 1);
  if (!NAMESPACE_PATTERN.test(namespace) || !PATH_PATTERN.test(path)) {
    throw new DataPackLoweringError(
      `Invalid element id ${JSON.stringify(id)}: expected <namespace>:<path> in lower case.`,
    );
  }
  if (path.split('/').some((segment) => segment === '.' || segment === '..')) {
    throw new DataPackLoweringError(
      `Invalid element id ${JSON.stringify(id)}: path segments may not be "." or "..".`,
    );
  }
  return { namespace, path };
}

const SUBFOLDER_PATTERN = PATH_PATTERN;

/** A data folder every target has, or one only some targets have (plugin API 1.49.0). */
export type AnyDataFolderKey = DataFolderKey | VersionedDataFolderKey;

/**
 * The data folders only some targets have (`folders.dataSince`, ADR 0149 D4): dispense
 * behaviours, and the fifteen folders an older version lacks (plugin API 1.54.0, ADR 0158 A4).
 * The twelve of them that are also `DataFolderKey` members keep their `folders.data` name on
 * every target; `folders.dataSince` says whether the game reads one.
 */
export const VERSIONED_DATA_FOLDERS: readonly VersionedDataFolderKey[] = [
  'dispense_behavior',
  'villager_trade',
  'trade_set',
  'cat_sound_variant',
  'pig_sound_variant',
  'cow_sound_variant',
  'chicken_sound_variant',
  'world_clock',
  'decorated_pot_pattern',
  'block_transformer',
  'sulfur_cube_archetype',
  'context_int_provider',
  'context_float_provider',
  'worldgen/block_state_provider',
  'worldgen/material_condition',
  'worldgen/material_rule',
];

/** Whether `key` names a folder only some targets have. */
export function isVersionedDataFolder(key: AnyDataFolderKey): key is VersionedDataFolderKey {
  return (VERSIONED_DATA_FOLDERS as readonly string[]).includes(key);
}

/**
 * The target's folder name for `key`: from `folders.data`, or for a folder only some targets have
 * from `folders.dataSince` (ADR 0149 D4), `undefined` where the target's game has no such folder.
 *
 * @param target - The target supplying the folder name.
 * @param key - Which data folder.
 * @returns The folder name, or `undefined` for a versioned folder the target lacks.
 */
export function dataFolder(
  target: Pick<TargetFacts, 'folders'>,
  key: AnyDataFolderKey,
): string | undefined {
  return isVersionedDataFolder(key) ? target.folders.dataSince?.[key] : target.folders.data[key];
}

/**
 * The output path of a data file under `data/<namespace>/<folder>[/<subfolder>]/<path><ext>`.
 *
 * @param target - The target supplying the folder name.
 * @param key - Which data folder; a versioned one must exist on the target.
 * @param namespace - The resource namespace.
 * @param path - The resource path without extension.
 * @param extension - The file extension including the dot, `.json` by default.
 * @param subfolder - An optional folder below the target's folder, such as a tag registry.
 * @returns The output-relative path.
 * @throws {@link DataPackLoweringError} If `subfolder` is not a safe relative path, or the target
 *   has no folder for a versioned `key`.
 */
export function dataPath(
  target: Target,
  key: AnyDataFolderKey,
  namespace: string,
  path: string,
  extension = '.json',
  subfolder?: string,
): string {
  const folder = dataFolder(target, key);
  if (folder === undefined) {
    throw new DataPackLoweringError(
      `The target ${target.id} has no data folder for ${JSON.stringify(key)}.`,
    );
  }
  if (subfolder === undefined) return `data/${namespace}/${folder}/${path}${extension}`;
  if (
    !SUBFOLDER_PATTERN.test(subfolder) ||
    subfolder.split('/').some((segment) => segment === '.' || segment === '..')
  ) {
    throw new DataPackLoweringError(`Invalid data subfolder ${JSON.stringify(subfolder)}.`);
  }
  return `data/${namespace}/${folder}/${subfolder}/${path}${extension}`;
}
