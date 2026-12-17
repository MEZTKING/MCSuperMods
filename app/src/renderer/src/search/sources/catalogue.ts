/**
 * The catalogue's plugins in the search (ADR 0161 D9; ADR 0137 reserve B869; B1453): one row for
 * each plugin the kept catalogue index lists ("Get: Ruby tools, a plugin"), sent to the search
 * worker as a layer of its own. Choosing one opens Settings > Plugins at **Get more** on that
 * plugin's page (`requestGetMore`). The templates join the same layer (B1461): one row for each
 * template the kept templates index lists ("Get: Ruby tiles, a template"), opening Get more's
 * **Templates** at its page (`requestGetMoreTemplates`); one in My templates already, or recalled
 * whole, is not listed.
 *
 * The rows come only from the index main already keeps: the feed asks main with `refresh: 'never'`
 * (a read of the kept file, never a request to the catalogue) each time search is opened, so a
 * refresh made by Get more shows at the next opening, and typing never asks anything. With the
 * catalogue not open, or no index kept yet, there are no rows. A plugin already installed (on or
 * off) is not listed again, nor one the catalogue recalled whole.
 *
 * @packageDocumentation
 */

import type { TemplateIndex } from '@msm/core/template';
import type { SearchEntry } from '@msm/search';
import type { CatalogueIndex, CatalogueView } from '../../../../shared/platform';
import type { TemplateCatalogueView } from '../../../../shared/templates';
import {
  asAction,
  asPreview,
  type SearchActionDescriptor,
  sentenceField,
  wordsField,
} from './shared';

/** The layer the rows go to (template rows join it, B1461). */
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

/** The entry id of a listed template. */
export function catalogueTemplateEntryId(templateId: string): string {
  return `catalogue-template:${templateId}`;
}

/** What choosing a listed template does: Get more's Templates opened at its page. */
export type GetTemplateAction = Extract<SearchActionDescriptor, { type: 'get-template' }>;

/** Words every listed template is found by. */
const TEMPLATE_WORDS = ['template', 'get', 'download', 'catalogue', 'get more', 'community'];

/**
 * The rows of a kept templates index: one per listed template with a version, less those in My
 * templates (`kept`, by id) and those recalled whole.
 */
export function catalogueTemplateEntries(
  index: TemplateIndex | null,
  kept: ReadonlySet<string> = new Set(),
): SearchEntry[] {
  if (index === null) return [];
  const recalledWhole = new Set(
    index.recalled.filter((recall) => recall.version === '*').map((recall) => recall.id),
  );
  const out = new Map<string, SearchEntry>();
  for (const template of index.templates) {
    if (template.versions.length === 0) continue;
    if (kept.has(template.id) || recalledWhole.has(template.id)) continue;
    const id = catalogueTemplateEntryId(template.id);
    if (out.has(id)) continue;
    const action: GetTemplateAction = { type: 'get-template', template: template.id };
    out.set(id, {
      id,
      source: 'setting',
      title: `Get: ${template.title}, a template`,
      ...sentenceField(template.description),
      ...wordsField([template.title, template.category, ...TEMPLATE_WORDS]),
      available: true,
      action: asAction(action),
      preview: asPreview({ type: 'text' }),
    });
  }
  return [...out.values()];
}

/** What the layer reads: main's kept indexes, the plugins installed and My templates. */
export interface CatalogueReader {
  /** The kept index, read with `refresh: 'never'` (no request), or `null` with no bridge. */
  keptIndex(): Promise<CatalogueView | null>;
  /** The ids of every installed plugin, on or off. */
  installed(): Promise<readonly string[]>;
  /**
   * The kept templates index, read with `refresh: 'never'` (no request), or `null` with no
   * bridge (B1461).
   */
  keptTemplates?(): Promise<TemplateCatalogueView | null>;
  /** The ids in My templates (B1461). */
  myTemplates?(): Promise<readonly string[]>;
}

type Bridge = {
  plugins?: {
    catalogue?(refresh: 'never'): Promise<CatalogueView>;
    list?(): Promise<readonly { readonly id: string }[]>;
  };
  templates?: {
    catalogue?(request: { refresh: 'never' }): Promise<TemplateCatalogueView>;
    list?(): Promise<readonly { readonly id: string }[]>;
  };
};

/** The reader through the window's bridge, or `null` when it has no catalogue. */
export function bridgeCatalogue(): CatalogueReader | null {
  const msm = (globalThis as { msm?: Bridge }).msm;
  const plugins = msm?.plugins;
  const templates = msm?.templates;
  const { catalogue, list } = plugins ?? {};
  if (catalogue === undefined) return null;
  const keptTemplates = templates?.catalogue;
  const myTemplates = templates?.list;
  return {
    keptIndex: () => catalogue.call(plugins, 'never'),
    installed: async () => ((await list?.call(plugins)) ?? []).map((entry) => entry.id),
    ...(keptTemplates === undefined
      ? {}
      : { keptTemplates: () => keptTemplates.call(templates, { refresh: 'never' }) }),
    ...(myTemplates === undefined
      ? {}
      : {
          myTemplates: async () => (await myTemplates.call(templates)).map((entry) => entry.id),
        }),
  };
}

/** The layer's rows: none when the catalogue is not open or nothing is kept. */
export async function catalogueLayer(
  reader: CatalogueReader,
  registered: readonly string[] = [],
): Promise<SearchEntry[]> {
  const view = await reader.keptIndex();
  const plugins: SearchEntry[] = [];
  if (view?.open && view.index !== null) {
    const listed = await reader.installed().catch((): readonly string[] => []);
    const installed = new Set([...registered, ...listed]);
    plugins.push(...cataloguePluginEntries(view.index, installed));
  }
  const templates = await reader.keptTemplates?.().catch(() => null);
  if (templates == null || !templates.open || templates.index === null) return plugins;
  const mine = await (reader.myTemplates?.() ?? Promise.resolve([])).catch(
    (): readonly string[] => [],
  );
  return [...plugins, ...catalogueTemplateEntries(templates.index, new Set(mine))];
}
