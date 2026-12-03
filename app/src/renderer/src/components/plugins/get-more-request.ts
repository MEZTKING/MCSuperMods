/**
 * A plugin to show in Get more when Settings > Plugins next opens (B858): "This mod uses the
 * plugin X. **Get it**" asks for it, Settings opens at the Get more line, and the page shows
 * that plugin's page. Tiny, so the bar and the page share it without loading each other.
 *
 * @packageDocumentation
 */

let pending: string | null = null;

/** Asks Get more to open at one plugin's page. */
export function requestGetMore(pluginId: string): void {
  pending = pluginId;
}

/** The plugin asked for, once: the ask is forgotten. */
export function takeGetMoreRequest(): string | null {
  const id = pending;
  pending = null;
  return id;
}
