/**
 * The React side of the Minecraft files catalogue, apart from `use-minecraft-files.ts` so the
 * AI helper's tool and the node tests can use the catalogue without React.
 */

import { useEffect, useState } from 'react';
import {
  type CatalogueState,
  loadCatalogue,
  type MinecraftFilesHost,
  messageOf,
} from './use-minecraft-files';

/** The catalogue, loaded again whenever `retry` changes (the Minecraft folder was set up). */
export function useMinecraftCatalogue(host: MinecraftFilesHost, retry: unknown): CatalogueState {
  const [state, setState] = useState<CatalogueState>({ state: 'loading' });
  useEffect(() => {
    let live = true;
    loadCatalogue(host).then(
      (found) => {
        if (live) setState(found);
      },
      (caught: unknown) => {
        if (live) setState({ state: 'failed', message: messageOf(caught) });
      },
    );
    return () => {
      live = false;
    };
  }, [host.mcVersion, host.target, host.kinds, retry]);
  return state;
}
