/**
 * The catalogue's plugins in the search (ADR 0161 D9; ADR 0137 reserve B869; B1453): one row for
 * each plugin the kept catalogue index lists ("Get: Ruby tools, a plugin"), sent to the search
 * worker as a layer of its own. Choosing one opens Settings > Plugins at **Get more** on that
 * plugin's page (`requestGetMore`).
 *
 * The rows come only from the index main already keeps: the feed asks main with `refresh: 'never'`
 * (a read of the kept file, never a request to the catalogue) each time search is opened, so a
 * refresh made by Get more shows at the next opening, and typing never asks anything. With the
 * catalogue not open, or no index kept yet, there are no rows. A plugin already installed (on or
 * off) is not listed again, nor one the catalogue recalled whole.
 *
 * @packageDocumentation
 */

import type { SearchEntry } from '@msm/search';
import type { CatalogueIndex, CatalogueView } from '../../../../shared/platform';
import {
  asAction,
  asPreview,
  type SearchActionDescriptor,
  sentenceField,
  wordsField,
} from './shared';

/** The layer the rows go to (template rows join it with B1461). */
export const CATALOGUE_LAYER = 'catalogue';

/** The Settings line Get more sits on (`components/settings-catalogue.ts`). */
export const GET_MORE_SETTING = 'plugins-get-more';

/** The entry id of a listed plugin. */
export function cataloguePluginEntryId(pluginId: string): string {
  return `catalogue-plugin:${pluginId}`;
}

/** What choosing a listed plugin does: Get more opened at its page. */
export type GetPluginAction = Extract<SearchActionDescriptor, { type: 'get-plugin' }>;

/** Words every listed plugin is found by. */
const PLUGIN_WORDS = ['plugin', 'get', 'add-on', 'addon', 'download', 'catalogue', 'get more'];

/**
 * The rows of a kept index: one per listed plugin with a version, less those `installed` holds
 * and those recalled whole.
 */
export function cataloguePluginEntries(
  index: CatalogueIndex | null,
  installed: ReadonlySet<string> = new Set(),
): SearchEntry[] {
  if (index === null) return [];
  const recalledWhole = new Set(
    index.recalled.filter((recall) => recall.version === '*').map((recall) => recall.id),
  );
  const out = new Map<string, SearchEntry>();
  for (const plugin of index.plugins) {
    if (plugin.versions.length === 0) continue;
    if (installed.has(plugin.id) || recalledWhole.has(plugin.id)) continue;
    const id = cataloguePluginEntryId(plugin.id);
    if (out.has(id)) continue;
    const action: GetPluginAction = { type: 'get-plugin', plugin: plugin.id };
    out.set(id, {
      id,
      source: 'setting',
      title: `Get: ${plugin.name}, a plugin`,
      ...sentenceField(plugin.sentence),
      ...wordsField([plugin.name, ...PLUGIN_WORDS]),
      available: true,
      action: asAction(action),
      preview: asPreview({ type: 'text' }),
    });
  }
  return [...out.values()];
}

/** What the layer reads: main's kept index and the plugins installed. */
export interface CatalogueReader {
  /** The kept index, read with `refresh: 'never'` (no request), or `null` with no bridge. */
  keptIndex(): Promise<CatalogueView | null>;
  /** The ids of every installed plugin, on or off. */
  installed(): Promise<readonly string[]>;
}

type Bridge = {
  plugins?: {
    catalogue?(refresh: 'never'): Promise<CatalogueView>;
    list?(): Promise<readonly { readonly id: string }[]>;
  };
};

/** The reader through the window's bridge, or `null` when it has no catalogue. */
export function bridgeCatalogue(): CatalogueReader | null {
  const plugins = (globalThis as { msm?: Bridge }).msm?.plugins;
  const { catalogue, list } = plugins ?? {};
  if (catalogue === undefined) return null;
  return {
    keptIndex: () => catalogue.call(plugins, 'never'),
    installed: async () => ((await list?.call(plugins)) ?? []).map((entry) => entry.id),
  };
}

/** The layer's rows: none when the catalogue is not open or nothing is kept. */
export async function catalogueLayer(
  reader: CatalogueReader,
  registered: readonly string[] = [],
): Promise<SearchEntry[]> {
  const view = await reader.keptIndex();
  if (view === null || !view.open || view.index === null) return [];
  const listed = await reader.installed().catch((): readonly string[] => []);
  const installed = new Set([...registered, ...listed]);
  return cataloguePluginEntries(view.index, installed);
}
