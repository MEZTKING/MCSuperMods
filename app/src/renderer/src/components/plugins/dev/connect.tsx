/**
 * Dev mode in the page (ADR 0137 D11, B859), a lazy chunk loaded only when a folder is loaded
 * in dev mode (`main.tsx` asks main for the folders once the plugins started; Settings >
 * Plugins > More options loads it when the user picks one): one {@link DevMode} a page
 * ({@link connectDevMode}), with the inspector panel drawn in a root of its own, beside the
 * app's.
 *
 * @packageDocumentation
 */

import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import {
  DevMode,
  type DevModeOptions,
  type DevModePlatform,
  type DevModeRegistry,
} from './dev-mode';
import { InspectorPanel } from './Inspector';

export type {
  DevModeOptions,
  DevModePlatform,
  DevModeRegistry,
  DevModeSnapshot,
  DevQuestion,
} from './dev-mode';
export { DevMode } from './dev-mode';

/** Draws the panel in a root of its own, removed when dev mode stops. */
function mountPanel(devMode: DevMode): void {
  if (typeof document === 'undefined') return;
  const host = document.createElement('div');
  host.dataset.pluginInspector = '';
  document.body.append(host);
  const root = createRoot(host);
  root.render(
    <StrictMode>
      <InspectorPanel devMode={devMode} />
    </StrictMode>,
  );
  devMode.onDispose(() => {
    root.unmount();
    host.remove();
  });
}

let current: DevMode | null = null;

/**
 * Turns dev mode on for this page (once; later calls return the same {@link DevMode}) and reads
 * main's folders. `mount: false` leaves the panel to the caller (tests draw it themselves).
 */
export function connectDevMode(
  registry: DevModeRegistry,
  platform: DevModePlatform,
  options: DevModeOptions & { mount?: boolean } = {},
): DevMode {
  if (current !== null && current.registry === registry) return current;
  current?.dispose();
  const devMode = new DevMode(registry, platform, options);
  current = devMode;
  if (options.mount !== false) mountPanel(devMode);
  void devMode.refresh().then(
    () => {
      if (devMode.snapshot.question !== null) devMode.open(devMode.snapshot.question.pluginId);
    },
    () => undefined,
  );
  return devMode;
}

/** The page's dev mode, if it is on. */
export function currentDevMode(): DevMode | null {
  return current;
}
