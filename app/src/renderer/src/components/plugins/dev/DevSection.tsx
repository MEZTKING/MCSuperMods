/**
 * Settings > Plugins > More options > **Load a plugin I am building…** (ADR 0137 D11, B859): the
 * folders loaded in dev mode, each with **Open the inspector** and **Stop loading it**, and the
 * question about what a folder asks for. A lazy chunk of its own: nothing of dev mode loads until
 * More options opens; the rest of dev mode (`connect.tsx`) loads when a folder is loaded.
 *
 * @packageDocumentation
 */

import { useCallback, useEffect, useState, useSyncExternalStore } from 'react';
import type { DevPlugin, PluginsPlatform } from '../../../../../shared/platform';
import { Button } from '../../ui/Button';
import { DevQuestionBlock } from './DevQuestion';
import type { DevMode, DevModeRegistry } from './dev-mode';

/** Props of {@link DevSection}. */
export interface DevSectionProps {
  /** Main's plugin service. */
  platform: PluginsPlatform | undefined;
  /** The running plugins (`PluginRegistry`); absent while they have not started. */
  registry?: object | undefined;
  /** Called after a folder was loaded or stopped (the page reads main's state again). */
  onChanged?(): void;
}

const NO_PLUGINS: readonly DevPlugin[] = [];

/** Whether `value` is the running registry (Settings' doubles in tests may be less). */
function isDevModeRegistry(value: object | undefined): value is DevModeRegistry {
  const registry = value as Partial<Record<keyof DevModeRegistry, unknown>> | undefined;
  return (
    typeof registry?.setTrace === 'function' &&
    typeof registry.restart === 'function' &&
    typeof registry.storedValues === 'function'
  );
}
const noSubscribe = () => () => undefined;

/** The dev mode part of Settings > Plugins' More options. */
export function DevSection({ platform, registry: given, onChanged }: DevSectionProps) {
  const registry = isDevModeRegistry(given) ? given : undefined;
  const [devMode, setDevMode] = useState<DevMode | null>(null);
  const [listed, setListed] = useState<readonly DevPlugin[]>(NO_PLUGINS);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const available = platform?.devAdd !== undefined && registry !== undefined;

  /** Turns dev mode on (its chunk) for this page. */
  const connect = useCallback(async (): Promise<DevMode | null> => {
    if (platform === undefined || registry === undefined) return null;
    const { connectDevMode } = await import('./connect');
    const mode = connectDevMode(registry, platform);
    setDevMode(mode);
    return mode;
  }, [platform, registry]);

  // Folders loaded earlier: dev mode is on already (main.tsx), or comes on now.
  useEffect(() => {
    let live = true;
    void platform
      ?.devList?.()
      .then((plugins) => {
        if (!live) return;
        setListed(plugins);
        if (plugins.length > 0) void connect();
      })
      .catch(() => undefined);
    return () => {
      live = false;
    };
  }, [platform, connect]);

  const snapshot = useSyncExternalStore(
    useCallback((listener: () => void) => devMode?.subscribe(listener) ?? noSubscribe(), [devMode]),
    () => devMode?.snapshot ?? null,
  );
  const plugins = snapshot?.plugins ?? listed;

  const load = async (): Promise<void> => {
    setBusy(true);
    setError(null);
    const mode = await connect();
    const problem = mode === null ? 'Plugins have not started yet.' : await mode.load();
    setError(problem);
    setBusy(false);
    onChanged?.();
  };

  return (
    <div className="flex flex-col gap-1.5" data-testid="plugins-dev">
      <h4 className="m-0 font-semibold text-sm">Plugins you are building</h4>
      <p className="m-0 text-muted text-xs">
        Loads a plugin from the folder you build it in. Each time its files change it starts again
        and what you had open stays. It is not checked by MCSuperMods; load only your own work.
      </p>
      <div>
        <Button
          data-testid="plugins-dev-load"
          disabled={!available || busy}
          onClick={() => void load()}
        >
          Load a plugin I am building…
        </Button>
      </div>
      {error !== null && (
        <p role="alert" className="m-0 text-error text-sm" data-testid="plugins-dev-error">
          {error}
        </p>
      )}
      {devMode !== null && snapshot !== null && snapshot.question !== null && (
        <DevQuestionBlock devMode={devMode} />
      )}
      {plugins.length > 0 && (
        <ul className="m-0 flex list-none flex-col gap-1 p-0" data-testid="plugins-dev-list">
          {plugins.map((plugin) => (
            <li
              key={plugin.path}
              className="flex flex-wrap items-center gap-1.5 text-sm"
              data-testid={`plugins-dev-${plugin.id}`}
            >
              <span className="font-medium">{plugin.manifest?.name ?? plugin.id}</span>
              <span className="rounded border border-border bg-bg px-1.5 py-px text-xs">
                Being built
              </span>
              <span className="break-all font-mono text-muted text-xs">{plugin.path}</span>
              <Button
                data-testid={`plugins-dev-${plugin.id}-inspect`}
                onClick={() => {
                  void connect().then((mode) => mode?.open(plugin.id));
                }}
              >
                Open the inspector
              </Button>
              <Button
                data-testid={`plugins-dev-${plugin.id}-remove`}
                disabled={busy}
                onClick={() => {
                  setBusy(true);
                  void connect()
                    .then((mode) => mode?.stopLoading(plugin.id))
                    .then(() => platform?.devList?.())
                    .then((list) => setListed(list ?? NO_PLUGINS))
                    .catch((problem: unknown) =>
                      setError(problem instanceof Error ? problem.message : String(problem)),
                    )
                    .finally(() => {
                      setBusy(false);
                      onChanged?.();
                    });
                }}
              >
                Stop loading it
              </Button>
              {plugin.problems.length > 0 && (
                <p className="m-0 w-full text-error text-xs">
                  {plugin.problems.map((problem) => problem.message).join(' ')}
                </p>
              )}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

export default DevSection;
