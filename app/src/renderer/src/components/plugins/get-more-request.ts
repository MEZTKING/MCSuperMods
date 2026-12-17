/**
 * What Get more shows when Settings > Plugins next opens (B858): "This mod uses the plugin X.
 * **Get it**" asks for a plugin's page; search's row of a listed template asks for the
 * **Templates** tab at that template's page (B1461). Settings opens at the Get more line and the
 * page shows what was asked. Tiny, so the bar, search and the page share it without loading each
 * other.
 *
 * @packageDocumentation
 */

let pending: string | null = null;
let pendingTemplates: { readonly id: string | null } | null = null;

/** Asks Get more to open at one plugin's page. */
export function requestGetMore(pluginId: string): void {
  pending = pluginId;
  pendingTemplates = null;
}

/** The plugin asked for, once: the ask is forgotten. */
export function takeGetMoreRequest(): string | null {
  const id = pending;
  pending = null;
  return id;
}

/** Asks Get more to open on its **Templates** tab, at one template's page when `id` is given. */
export function requestGetMoreTemplates(id: string | null = null): void {
  pendingTemplates = { id };
  pending = null;
}

/** The Templates tab asked for (with the template, or `null` for the list), once. */
export function takeGetMoreTemplatesRequest(): { readonly id: string | null } | null {
  const asked = pendingTemplates;
  pendingTemplates = null;
  return asked;
}
