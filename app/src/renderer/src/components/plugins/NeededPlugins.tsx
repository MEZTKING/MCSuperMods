/**
 * "This mod uses the plugin X. **Get it**" (ADR 0137 D9; B858): shown when a mod is open whose
 * `plugins` list names a plugin that is not installed. The mod opens as it always does; the
 * things made with the plugin wait until it is added. **Get it** opens Settings > Plugins at Get
 * more, on that plugin's page; a plugin the catalogue does not list can still be added from a
 * file or a link.
 *
 * A lazy chunk of its own, loaded only when the open mod names a plugin.
 *
 * @packageDocumentation
 */

import { useEffect, useState } from 'react';
import type { CatalogueIndex, PluginsOverview, PluginsPlatform } from '../../../../shared/platform';
import { Button } from '../ui/Button';
import { type MissingPlugin, missingPlugins } from './catalogue-model';
import { requestGetMore } from './get-more-request';

/** Props of {@link NeededPlugins}. */
export interface NeededPluginsProps {
  /** The open mod's `plugins` list. */
  list: readonly string[];
  /** Main's plugin service; nothing is shown without its state. */
  platform: PluginsPlatform | undefined;
  /** Opens Settings at the Get more line. */
  onGetIt(): void;
  /** Read again when the running plugins change (one added). */
  revision?: unknown;
}

/** The bar. */
export function NeededPlugins(props: NeededPluginsProps) {
  const { list, platform, revision } = props;
  const [missing, setMissing] = useState<MissingPlugin[]>([]);
  const [hidden, setHidden] = useState(false);
  // B754: **Get it** shows only when the catalogue is open (it has its key).
  const [catalogueOpen, setCatalogueOpen] = useState(false);

  useEffect(() => {
    let live = true;
    void revision;
    void (async () => {
      if (platform?.state === undefined) return;
      let overview: PluginsOverview | null = null;
      let index: CatalogueIndex | null = null;
      let open = false;
      try {
        overview = await platform.state();
      } catch {
        return;
      }
      try {
        const view = await platform.catalogue?.('never');
        index = view?.index ?? null;
        open = view?.open === true;
      } catch {
        index = null;
      }
      if (live) setCatalogueOpen(open);
      if (live) setMissing(missingPlugins(list, overview, index));
    })();
    return () => {
      live = false;
    };
  }, [list, platform, revision]);

  if (hidden || missing.length === 0) return null;
  return (
    <div
      className="flex flex-col gap-0.5 border-b border-border bg-panel px-3 py-1.5 text-sm"
      role="status"
      data-testid="needed-plugins"
    >
      {missing.map((plugin) => (
        <span
          key={plugin.id}
          className="flex flex-wrap items-center gap-1.5"
          data-testid={`needed-plugin-${plugin.id}`}
        >
          <span>
            This mod uses the plugin {plugin.name}. What was made with it waits until you add it.
          </span>
          {catalogueOpen && (
            <Button
              data-testid={`needed-plugin-${plugin.id}-get`}
              onClick={() => {
                requestGetMore(plugin.id);
                props.onGetIt();
              }}
            >
              Get it
            </Button>
          )}
        </span>
      ))}
      <span>
        <Button data-testid="needed-plugins-hide" onClick={() => setHidden(true)}>
          Not now
        </Button>
      </span>
    </div>
  );
}

export default NeededPlugins;
