/**
 * Intermediate representation (IR) types: the in-memory shape of an MSM project.
 *
 * Only the types live here so that plugins can read and produce them without depending on
 * `@msm/core`. Serialisation, load/save, the command stack and the registry are behaviour
 * and live in `@msm/core`, which re-exports these types (ADR 0008).
 *
 * @packageDocumentation
 */

import type { Json, JsonObject, ResourceLocation } from './json';

/**
 * Bookkeeping information attached to every {@link Element}. It never affects lowering.
 *
 * @stable
 */
export interface ElementMeta {
  /** Creation time as an ISO 8601 UTC timestamp, for example `2026-11-04T12:00:00.000Z`. */
  createdAt: string;
  /** Free-form notes written by the user. */
  notes?: string;
  /** User-defined tags used for searching and grouping in the editor. */
  tags?: string[];
  /**
   * Set on elements the host's Creator made (ADR 0043 D4), so "Edit in Creator" can reopen the
   * flow with the values it was built from. Since 1.1.0.
   */
  creator?: ElementCreatorMeta;
  /**
   * Plugins' own bags on this element, by plugin id (ADR 0137 D2 `studioSections`): a plugin
   * reads and writes only its own, through a section with `where: 'meta'` or a changeset with
   * `where: 'meta'`. Saved with the element, sorted keys; a bag left empty is removed. Never
   * affects lowering by itself (an expander of the same plugin may read it). Since 1.31.0.
   *
   * @experimental
   */
  plugins?: Record<string, JsonObject>;
}

/**
 * Where a Creator-made element came from (ADR 0043 D4). Since 1.1.0.
 *
 * @stable
 */
export interface ElementCreatorMeta {
  /** The `ProjectStarter.id` of the flow that built the element. */
  flowId: string;
  /** Shared by every element of one Create (a UUID). */
  setId: string;
  /** The flow's parameter values at that Create, keyed by parameter id. */
  values: Record<string, string | number | boolean | string[]>;
  /**
   * The element id the flow produced, so the set still recognises the element after the user
   * renamed it.
   */
  generatedId: string;
}

/**
 * One piece of content in a project, such as a recipe, a block or a loot table.
 *
 * Each element is stored as one JSON file under `content/<namespace>/<kind-folder>/` and is
 * turned into output files by its kind's {@link ElementKind.lower} function.
 *
 * @typeParam D - The shape of the element's data, as described by its kind's schema.
 *
 * @stable
 */
export interface Element<D extends Json = Json> {
  /** Version of the element file format, used by `@msm/core` to migrate old files. */
  formatVersion: number;
  /** The element's resource location, unique within the project. */
  id: ResourceLocation;
  /** The id of the {@link ElementKind} that owns this element, for example `minecraft:recipe`. */
  kind: string;
  /** The element's content, shaped by the kind's schema. */
  data: D;
  /** Bookkeeping information; see {@link ElementMeta}. */
  meta: ElementMeta;
}

/**
 * A binary file stored in a project, such as a texture, a sound or a model.
 *
 * The bytes are held by the project storage, not by this record.
 *
 * @stable
 */
export interface Asset {
  /** POSIX path relative to the namespace's asset root, for example `textures/block/ruby.png`. */
  path: string;
  /** IANA media type, for example `image/png`. */
  mediaType: string;
}

/**
 * A namespace groups elements and assets that share the same resource-location namespace.
 *
 * @stable
 */
export interface Namespace {
  /** The namespace name, for example `my_mod`. Lower-case. */
  name: string;
  /** Every element in this namespace. */
  elements: Element[];
  /** Every asset in this namespace. */
  assets: Asset[];
}

/**
 * A whole MSM project as held in memory.
 *
 * @stable
 */
export interface Project {
  /** Version of the project file format, used by `@msm/core` to migrate old projects. */
  formatVersion: number;
  /** Human-readable project name. */
  name: string;
  /** The project's namespaces. */
  namespaces: Namespace[];
  /** Ids of the targets the project exports for, such as `mc-<version>`. */
  targets: string[];
  /** Ids of the plugins the project requires. */
  plugins: string[];
  /** Project-wide settings, keyed by setting id. */
  settings: Record<string, Json>;
}
