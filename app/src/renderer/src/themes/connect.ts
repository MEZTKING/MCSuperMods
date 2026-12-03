/**
 * Follows the plugin registry for Settings > Looks (B848): every running plugin's `themes`
 * entries go through the host's check (`contrast.ts`); those that pass are offered, the others
 * are listed with their reason. Loaded by `main.tsx` after the first paint, with the plugins.
 *
 * @packageDocumentation
 */

import type { RefusedThemeLine, ThemeOption } from './apply';
import { setOfferedThemes } from './choose';
import { checkTheme } from './contrast';

/** The most themes one plugin may offer; the rest are refused. */
export const MAX_THEMES_PER_PLUGIN = 8;

/** What {@link connectLooks} reads of the plugin registry. */
export interface LooksSource {
  appPoints(point: 'themes'): readonly {
    pluginId: string;
    entry: { data: Readonly<Record<string, unknown>> };
  }[];
  readonly states: readonly { id: string; name: string }[];
  subscribe(listener: () => void): () => void;
}

/** The offered and refused themes of the registry's running plugins. */
export function themesFrom(source: Omit<LooksSource, 'subscribe'>): {
  themes: ThemeOption[];
  refused: RefusedThemeLine[];
} {
  const names = new Map(source.states.map((state) => [state.id, state.name]));
  const themes: ThemeOption[] = [];
  const refused: RefusedThemeLine[] = [];
  const counts = new Map<string, number>();
  const ids = new Set<string>();
  for (const { pluginId, entry } of source.appPoints('themes')) {
    const pluginName = names.get(pluginId) ?? pluginId;
    const check = checkTheme(entry.data, pluginId, pluginName);
    if (!check.ok) {
      refused.push(check.refused);
      continue;
    }
    const count = (counts.get(pluginId) ?? 0) + 1;
    counts.set(pluginId, count);
    if (count > MAX_THEMES_PER_PLUGIN) {
      refused.push({
        pluginId,
        pluginName,
        name: check.theme.name,
        reason: `A plugin may bring at most ${MAX_THEMES_PER_PLUGIN} themes.`,
      });
      continue;
    }
    if (ids.has(check.theme.id)) {
      refused.push({
        pluginId,
        pluginName,
        name: check.theme.name,
        reason: 'Another theme of this plugin has the same id.',
      });
      continue;
    }
    ids.add(check.theme.id);
    themes.push(check.theme);
  }
  return { themes, refused };
}

/** Offers the registry's themes now and whenever its plugins change. Returns the undo. */
export function connectLooks(source: LooksSource): () => void {
  const update = (): void => {
    const { themes, refused } = themesFrom(source);
    setOfferedThemes(themes, refused);
  };
  update();
  const stop = source.subscribe(update);
  return () => {
    stop();
    setOfferedThemes([], []);
  };
}

/** No theme is offered: safe mode, or the plugins could not start. */
export function offerNoThemes(): void {
  setOfferedThemes([], []);
}
