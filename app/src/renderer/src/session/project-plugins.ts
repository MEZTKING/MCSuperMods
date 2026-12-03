/**
 * A project's `plugins` map (ADR 0137 D9; B858): the third-party plugins a mod uses, written by
 * the host when one of a plugin's kinds or its section data (`meta.plugins.<id>`) is in the mod,
 * so that opening the mod without the plugin can say "This mod uses the plugin X" and offer it.
 * A project never carries plugin code.
 *
 * Kept in `msm.project.json`'s existing `plugins` list of text (`Project.plugins: string[]`, a
 * stable member of the plugin API since 1.0) as `"<id>@<range>"` entries, sorted by id, so that
 * every MCSuperMods that reads projects today reads these too; a bare `"<id>"` means any version.
 * The range is `^<version>` of the plugin that was running when the entry was first written (or
 * when a bare id of a plugin in use was first saved), and stays as it was afterwards.
 *
 * Pure: no session, no platform.
 *
 * @packageDocumentation
 */

/** One plugin a mod uses. */
export interface ProjectPluginEntry {
  /** The plugin's id. */
  id: string;
  /** The versions it works with (a semver range), or `null` for any. */
  range: string | null;
}

const PLUGIN_ID = /^[a-z][a-z0-9.-]*$/;

/** Reads one entry; `null` for text that is not one (kept as it is, never dropped). */
export function parseProjectPlugin(text: string): ProjectPluginEntry | null {
  const at = text.indexOf('@');
  const id = at < 0 ? text : text.slice(0, at);
  if (!PLUGIN_ID.test(id) || id.length > 64) return null;
  const range = at < 0 ? '' : text.slice(at + 1).trim();
  return { id, range: range === '' ? null : range };
}

/** Writes one entry. */
export function formatProjectPlugin(entry: ProjectPluginEntry): string {
  return entry.range === null ? entry.id : `${entry.id}@${entry.range}`;
}

/** Every plugin a project's list names, in its order (text that is not an entry left out). */
export function projectPlugins(list: readonly string[]): ProjectPluginEntry[] {
  const out: ProjectPluginEntry[] = [];
  for (const text of list) {
    const entry = parseProjectPlugin(text);
    if (entry !== null && !out.some((other) => other.id === entry.id)) out.push(entry);
  }
  return out;
}

/** What {@link pluginsInUse} needs of the project. */
export interface ProjectPluginsInput {
  /** Every element's kind and the plugins whose own data it holds (`meta.plugins`). */
  elements: Iterable<{ kind: string; meta: { plugins?: Readonly<Record<string, unknown>> } }>;
  /** The project's list as it was. */
  list: readonly string[];
}

/** What {@link pluginsInUse} needs of the running app. */
export interface ProjectPluginsHost {
  /** Which plugin registered each kind (built-in plugins included). */
  kindPlugins: ReadonlyMap<string, string>;
  /** The third-party plugins registered in this run (running or not). */
  externalIds: ReadonlySet<string>;
  /** Each third-party plugin's version (its manifest's), `''` when unknown. */
  versionOf(id: string): string;
}

/** The range a new entry gets: the plugin's version and anything newer in that major. */
export function rangeFor(version: string): string | null {
  return /^\d+\.\d+\.\d+(?:-[0-9A-Za-z.-]+)?$/.test(version) ? `^${version}` : null;
}

/**
 * The project's `plugins` list to save: the list as it was, in its order, less the third-party
 * plugins of this run whose kinds and section data are no longer in the mod; then each plugin
 * newly in use, sorted by id, with `^<version>`. An entry for a plugin this run does not know (not
 * installed, never started, or one of the app's own) is kept as it was, since its things may
 * still be in the mod; so is anything in the list that is not an entry.
 *
 * @param project - The elements and the list as it was.
 * @param host - The kinds' plugins and the third-party plugins of this run.
 */
export function pluginsInUse(project: ProjectPluginsInput, host: ProjectPluginsHost): string[] {
  // The app's own plugins are never named: only third-party ones can be missing.
  const builtIn = new Set([...host.kindPlugins.values()].filter((id) => !host.externalIds.has(id)));
  const thirdParty = (id: string): boolean =>
    PLUGIN_ID.test(id) && !builtIn.has(id) && !/^(?:msm|minecraft)(?:\.|$)/.test(id);
  const used = new Set<string>();
  for (const element of project.elements) {
    const owner = host.kindPlugins.get(element.kind);
    if (owner !== undefined && host.externalIds.has(owner)) used.add(owner);
    for (const id of Object.keys(element.meta.plugins ?? {})) {
      if (thirdParty(id)) used.add(id);
    }
  }
  const out: string[] = [];
  const kept = new Set<string>();
  for (const text of project.list) {
    const entry = parseProjectPlugin(text);
    if (entry === null) out.push(text);
    else if (kept.has(entry.id)) continue;
    else if (!host.externalIds.has(entry.id)) {
      out.push(text);
      kept.add(entry.id);
    } else if (used.has(entry.id)) {
      // A bare id of a plugin in use gets the range of the version running (a new mod lists
      // every plugin with kinds by its id alone); a range once written stays as it is.
      const range = entry.range ?? rangeFor(host.versionOf(entry.id));
      out.push(formatProjectPlugin({ id: entry.id, range }));
      kept.add(entry.id);
    }
  }
  const added = [...used].filter((id) => !kept.has(id)).sort();
  for (const id of added)
    out.push(formatProjectPlugin({ id, range: rangeFor(host.versionOf(id)) }));
  return out;
}
