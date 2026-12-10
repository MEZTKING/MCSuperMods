/**
 * The context a plugin's app functions receive (ADR 0137 D2 and D4): what `run`, `fix`,
 * `render`, the hooks and the other app points may reach, each part behind its permission.
 * Every part is a call to the host, which checks the permission, a deadline and a size limit
 * and answers `plugin.permission-denied` when the permission was not granted. Since 1.31.0.
 *
 * @packageDocumentation
 */

import type { ImportedFile } from '../contributions';
import type { Json, ResourceLocation } from '../json';
import type { Element } from '../model';
import type { Problem } from '../problems';
import type { TargetFacts } from '../target';

/**
 * Where the next page of a paged read starts and how long it is.
 *
 * @experimental
 */
export interface PageRequest {
  /** The `next` of the page before; absent or `null` for the first page. */
  after?: string | null;
  /** Items in the page, 1 to 100 ({@link APP_PLUGIN_LIMITS}`.projectPageSize`); 100 when absent. */
  limit?: number;
}

/**
 * One page of a paged read (ADR 0137 D4; spike B840 S5: pages of 100 elements cost 0.7 ms and
 * drop no frame, where the whole project in one message blocks the window).
 *
 * @typeParam T - The item type.
 * @experimental
 */
export interface Page<T> {
  /** The items, in a stable order. */
  items: T[];
  /** Pass as {@link PageRequest.after} for the next page; `null` on the last page. */
  next: string | null;
  /** How many items the whole read has. */
  total: number;
}

/**
 * The open project in short.
 *
 * @experimental
 */
export interface ProjectInfo {
  /** The project's name. */
  name: string;
  /** Its namespaces' names, sorted. */
  namespaces: string[];
  /** The ids of the targets it exports for, such as `mc-<version>`. */
  targets: string[];
  /** How many elements it has. */
  elementCount: number;
  /** How many assets it has. */
  assetCount: number;
}

/**
 * An element by its id and kind only, as listed by {@link ProjectReader.list}.
 *
 * @experimental
 */
export interface ElementSummary {
  /** The element's id. */
  id: ResourceLocation;
  /** The id of its kind. */
  kind: string;
}

/**
 * Which elements {@link ProjectReader.list} lists.
 *
 * @experimental
 */
export interface ElementQuery extends PageRequest {
  /** Only elements of these kinds. */
  kinds?: readonly string[];
  /** Only elements in this namespace. */
  namespace?: string;
}

/**
 * Reads the open project (permission `project:read`). Elements come as ids and pages of at
 * most 100, never the whole project in one message.
 *
 * @experimental
 */
export interface ProjectReader {
  /** The project in short. */
  info(): Promise<ProjectInfo>;
  /**
   * The elements' ids and kinds, one page at a time.
   *
   * @param query - Which elements and which page.
   */
  list(query?: ElementQuery): Promise<Page<ElementSummary>>;
  /**
   * Whole elements by id, at most 100 at once; an unknown id is left out.
   *
   * @param ids - The ids.
   */
  get(ids: readonly ResourceLocation[]): Promise<Element[]>;
  /**
   * The project's problems, one page at a time.
   *
   * @param query - The page, and only the problems of these elements when given.
   */
  problems(
    query?: PageRequest & { elementIds?: readonly ResourceLocation[] },
  ): Promise<Page<Problem>>;
}

/**
 * An asset by its place, as listed by {@link AssetReader.list}.
 *
 * @experimental
 */
export interface AssetSummary {
  /** The namespace it belongs to. */
  namespace: string;
  /** POSIX path under the namespace's asset root, for example `textures/item/ruby.png`. */
  path: string;
  /** IANA media type. */
  mediaType: string;
  /** Its size in bytes. */
  size: number;
}

/**
 * Lists the open project's assets (permission `project:read`) and reads their bytes
 * (permission `assets:read`).
 *
 * @experimental
 */
export interface AssetReader {
  /**
   * The assets, one page at a time (`project:read`).
   *
   * @param query - The page, and only this namespace when given.
   */
  list(query?: PageRequest & { namespace?: string }): Promise<Page<AssetSummary>>;
  /**
   * One asset's bytes (`assets:read`); `null` when there is no such asset.
   *
   * @param namespace - The namespace.
   * @param path - The path under the namespace's asset root.
   */
  read(namespace: string, path: string): Promise<Uint8Array | null>;
}

/**
 * Where a stored value lives: for every mod (`app`) or with the open project (`project`).
 *
 * @experimental
 */
export type StorageScope = 'app' | 'project';

/**
 * The plugin's own key-value store (permission `storage`): JSON values, at most 5 MB a plugin
 * in all ({@link APP_PLUGIN_LIMITS}`.storageBytes`). The only thing a plugin keeps between
 * runs. Removed with the plugin when the user also asks to remove what it remembered.
 *
 * @experimental
 */
export interface PluginStorage {
  /**
   * The value of a key, or `null`.
   *
   * @param key - The key, 1 to 256 characters.
   * @param scope - `app` when absent.
   */
  get(key: string, scope?: StorageScope): Promise<Json | null>;
  /**
   * Sets a key.
   *
   * @param key - The key, 1 to 256 characters.
   * @param value - The value.
   * @param scope - `app` when absent.
   */
  set(key: string, value: Json, scope?: StorageScope): Promise<void>;
  /**
   * Removes a key.
   *
   * @param key - The key.
   * @param scope - `app` when absent.
   */
  remove(key: string, scope?: StorageScope): Promise<void>;
  /**
   * Every key, sorted.
   *
   * @param scope - `app` when absent.
   */
  keys(scope?: StorageScope): Promise<string[]>;
}

/**
 * A request through the host's network broker (permission `network`, ADR 0137 D6).
 *
 * @experimental
 */
export interface PluginFetchRequest {
  /** An `https:` URL on one of the hosts the user approved. */
  url: string;
  /** `GET` when absent. */
  method?: 'GET' | 'HEAD' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';
  /** Request headers; cookies and credentials are never sent. */
  headers?: Readonly<Record<string, string>>;
  /** The request body. */
  body?: string | Uint8Array;
}

/**
 * The answer to a {@link PluginFetchRequest}.
 *
 * @experimental
 */
export interface PluginFetchResponse {
  /** The URL answered (a redirect on the same host is followed as a new, checked request). */
  url: string;
  /** The HTTP status. */
  status: number;
  /** Response headers, names in lower case. */
  headers: Record<string, string>;
  /** The body, at most 10 MB. */
  body: Uint8Array;
}

/**
 * What the host's open-file dialog offers (permission `files:pick`).
 *
 * @experimental
 */
export interface PickFileOptions {
  /** The dialog's title, in plain words. */
  title?: string;
  /** File extensions offered, lower case without the dot. */
  extensions?: readonly string[];
}

/**
 * What the host's save-file dialog saves (permission `files:pick`).
 *
 * @experimental
 */
export interface SaveFileOptions {
  /** The dialog's title, in plain words. */
  title?: string;
  /** The name offered, with its extension. */
  suggestedName: string;
  /** The file's bytes. */
  bytes: Uint8Array;
  /** File extensions offered, lower case without the dot. */
  extensions?: readonly string[];
}

/**
 * The element the user has open and the ones selected, when a call comes from a user action.
 *
 * @experimental
 */
export interface PluginSelection {
  /** The element open in its Studio, if any. */
  openElementId?: ResourceLocation;
  /**
   * The kind of the element open in its Studio, set with {@link PluginSelection.openElementId}:
   * two elements of different kinds may share an id (ADR 0156). Since 1.51.0.
   */
  openElementKind?: string;
  /** The elements selected in the element list, in order. */
  elementIds: readonly ResourceLocation[];
  /**
   * The kinds of the selected elements, parallel to {@link PluginSelection.elementIds} (the same
   * length and order). Since 1.51.0 (ADR 0156).
   */
  elementKinds?: readonly string[];
}

/**
 * What a plugin's app functions receive. Data members come with every call; functions are calls
 * to the host, each behind the permission named on it, and fail with `plugin.permission-denied`
 * without it.
 *
 * @example
 * ```ts
 * run: async (context) => {
 *   const page = await context.project.list({ kinds: ['sample:greeting'] });
 *   await context.copyText(page.items.map((item) => item.id).join('\n'));
 * },
 * ```
 *
 * @experimental
 */
export interface PluginContext {
  /** The plugin's own id. */
  pluginId: string;
  /** The facts of the open project's target. */
  target: TargetFacts;
  /** The user's choices on the plugin's Settings pages, by field key ({@link SettingsPage}). */
  settings: Readonly<Record<string, Json>>;
  /** The language the plugin's words are shown in, a BCP 47 tag such as `en-GB`. */
  language: string;
  /** The open and selected elements, when the call comes from a user action. */
  selection?: PluginSelection;
  /** The open project (`project:read`). */
  project: ProjectReader;
  /** The project's assets (`project:read` to list, `assets:read` to read). */
  assets: AssetReader;
  /** The plugin's own store (`storage`). */
  storage: PluginStorage;
  /**
   * Sends a request through the host's broker (`network`).
   *
   * @param request - The request.
   */
  fetch(request: PluginFetchRequest): Promise<PluginFetchResponse>;
  /**
   * Asks the user for a file with the host's dialog (`files:pick`); `null` when they cancel.
   *
   * @param options - The dialog's title and extensions.
   */
  pickFile(options?: PickFileOptions): Promise<ImportedFile | null>;
  /**
   * Asks the user where to save bytes with the host's dialog (`files:pick`); `false` when they
   * cancel.
   *
   * @param options - The name offered and the bytes.
   */
  saveFile(options: SaveFileOptions): Promise<boolean>;
  /**
   * Copies text to the clipboard (`clipboard:write`), only during a user action. There is no
   * clipboard read.
   *
   * @param text - The text.
   */
  copyText(text: string): Promise<void>;
  /**
   * One of the plugin's own words in {@link PluginContext.language} ({@link PluginLocale}),
   * with `{name}` replaced by `values.name`; the key itself when no locale has it. Needs no
   * permission.
   *
   * @param key - The word's key.
   * @param values - Values put into the text.
   */
  text(key: string, values?: Readonly<Record<string, string | number>>): string;
}
