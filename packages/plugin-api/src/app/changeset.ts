/**
 * Changesets: the only way a plugin changes a project (ADR 0137 D5). A plugin never writes;
 * with `project:write` it returns a {@link Changeset} and the host applies it as one undo step
 * named "<plugin>: <title>". Since 1.31.0.
 *
 * @packageDocumentation
 */

import type { Json, JsonObject, ResourceLocation } from '../json';

/**
 * A place inside an element, as path segments: strings for object keys, numbers for array
 * indexes. An empty path is the whole value.
 *
 * @experimental
 */
export type ChangePath = readonly (string | number)[];

/**
 * Where a {@link Changeset} change's path starts: the element's `data` (the default), or the
 * plugin's own bag `meta.plugins.<pluginId>` ({@link ElementMeta.plugins}), which no other plugin
 * reads or writes.
 *
 * @experimental
 */
export type ChangeWhere = 'data' | 'meta';

/**
 * Add a new element. The host fills in the format version and `meta.createdAt`; an id that is
 * taken or a kind the host does not know refuses the whole changeset.
 *
 * @experimental
 */
export interface AddElementChange {
  /** Always `add`. */
  op: 'add';
  /** The new element's id. */
  id: ResourceLocation;
  /** The id of the element's kind. */
  kind: string;
  /** The element's data. */
  data: Json;
  /** The plugin's own bag on the new element, `meta.plugins.<pluginId>`. */
  pluginMeta?: JsonObject;
}

/**
 * Set a value inside an element. Missing parent objects are made.
 *
 * @experimental
 */
export interface SetValueChange {
  /** Always `set`. */
  op: 'set';
  /** The element changed. */
  elementId: ResourceLocation;
  /**
   * The kind of the element changed. Required when another element shares its id (ADR 0156): a
   * change without a kind on a shared id refuses the whole changeset. Since 1.51.0.
   */
  elementKind?: string;
  /** Where the path starts; `data` when absent. */
  where?: ChangeWhere;
  /** The place set; an empty path replaces the whole of `data` (or the plugin's bag). */
  path: ChangePath;
  /** The new value. */
  value: Json;
}

/**
 * Remove a value inside an element: an object key, or an array item (later items move up).
 * Removing a value that is not there changes nothing.
 *
 * @experimental
 */
export interface UnsetValueChange {
  /** Always `unset`. */
  op: 'unset';
  /** The element changed. */
  elementId: ResourceLocation;
  /**
   * The kind of the element changed. Required when another element shares its id (ADR 0156): a
   * change without a kind on a shared id refuses the whole changeset. Since 1.51.0.
   */
  elementKind?: string;
  /** Where the path starts; `data` when absent. */
  where?: ChangeWhere;
  /** The place removed; never empty. */
  path: ChangePath;
}

/**
 * Give an element a new id. The host updates references the way the user's own renames do.
 * Always shown to the user first (ADR 0137 D5).
 *
 * @experimental
 */
export interface RenameElementChange {
  /** Always `rename`. */
  op: 'rename';
  /** The element renamed. */
  elementId: ResourceLocation;
  /**
   * The kind of the element renamed. Required when another element shares its id (ADR 0156): a
   * change without a kind on a shared id refuses the whole changeset. Since 1.51.0.
   */
  elementKind?: string;
  /** Its new id. */
  to: ResourceLocation;
}

/**
 * Remove an element. Always shown to the user first (ADR 0137 D5).
 *
 * @experimental
 */
export interface RemoveElementChange {
  /** Always `remove`. */
  op: 'remove';
  /** The element removed. */
  elementId: ResourceLocation;
  /**
   * The kind of the element removed. Required when another element shares its id (ADR 0156): a
   * change without a kind on a shared id refuses the whole changeset. Since 1.51.0.
   */
  elementKind?: string;
}

/**
 * Write an asset (a picture, sound or model) through the undoable asset writes of ADR 0045.
 *
 * @experimental
 */
export interface WriteAssetChange {
  /** Always `write-asset`. */
  op: 'write-asset';
  /** The namespace the asset belongs to. */
  namespace: string;
  /** POSIX path under the namespace's asset root, for example `textures/item/ruby.png`. */
  path: string;
  /** IANA media type, for example `image/png`. */
  mediaType: string;
  /** The asset's bytes. */
  bytes: Uint8Array;
}

/**
 * Remove an asset. Always shown to the user first (ADR 0137 D5).
 *
 * @experimental
 */
export interface RemoveAssetChange {
  /** Always `remove-asset`. */
  op: 'remove-asset';
  /** The namespace the asset belongs to. */
  namespace: string;
  /** POSIX path under the namespace's asset root. */
  path: string;
}

/**
 * One change of a {@link Changeset}.
 *
 * @experimental
 */
export type ChangeSetChange =
  | AddElementChange
  | SetValueChange
  | UnsetValueChange
  | RenameElementChange
  | RemoveElementChange
  | WriteAssetChange
  | RemoveAssetChange;

/**
 * What a plugin wants to change in the open project, as plain data (ADR 0137 D5). Needs
 * `project:write`. The host:
 *
 * - applies it only as the answer to a user action on the plugin's own command, button, fix or
 *   tool (otherwise `plugin.change-not-asked`); hooks and background work can only suggest;
 * - applies it as one undo step named "<plugin>: <title>";
 * - shows it first ("<plugin> wants to change 4 things", with See it for each) when it touches
 *   more than the thing that is open, removes or renames anything, or touches more than ten
 *   things; otherwise applies it with an Undo toast;
 * - refuses it whole when the result does not validate as the project's own edits must (an
 *   unknown kind, a bad id, a path outside the project).
 *
 * @example
 * ```ts
 * const changeset: Changeset = {
 *   title: 'Add a greeting',
 *   changes: [{ op: 'add', id: 'sample:hello', kind: 'sample:greeting', data: { message: 'Hello' } }],
 * };
 * ```
 *
 * @experimental
 */
export interface Changeset {
  /** What the change does, in plain words; the undo step is named "<plugin>: <title>". */
  title: string;
  /** The changes, applied in order. */
  changes: readonly ChangeSetChange[];
}
