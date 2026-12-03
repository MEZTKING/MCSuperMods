/**
 * The plugin inspector (ADR 0137 D11, B859): a panel of dev mode only, beside the app, for one
 * plugin at a time: contributions found and refused with the reason, every message with its
 * time against its deadline, permissions used and denied, the current view trees, storage,
 * problems, the experimental and deprecated members used, and **Copy as a report**. Closed, it
 * is one small button at the window's lower left.
 *
 * @packageDocumentation
 */

import { useCallback, useEffect, useState, useSyncExternalStore } from 'react';
import { Button } from '../../ui/Button';
import { DevQuestionBlock } from './DevQuestion';
import type { DevMode } from './dev-mode';
import { InspectorSections } from './parts';
import { type InspectorReport, inspectorReport, reportText } from './report';

/** Props of {@link InspectorPanel}. */
export interface InspectorPanelProps {
  devMode: DevMode;
  /** Writes the clipboard (default the page's). */
  copy?: (text: string) => Promise<void>;
}

const pageCopy = (text: string): Promise<void> => navigator.clipboard.writeText(text);

/** Re-renders on `subscribe`'s changes, reading `version()` as the snapshot. */
function useVersion<T>(subscribe: (listener: () => void) => () => void, version: () => T): T {
  return useSyncExternalStore(subscribe, version);
}

/** The inspector's panel, or its button while closed. */
export function InspectorPanel({ devMode, copy = pageCopy }: InspectorPanelProps) {
  const snapshot = useSyncExternalStore(
    useCallback((listener: () => void) => devMode.subscribe(listener), [devMode]),
    () => devMode.snapshot,
  );
  const registry = devMode.registry;
  const states = useVersion(
    useCallback((listener: () => void) => registry.subscribe(listener), [registry]),
    () => registry.states,
  );
  const traceVersion = useVersion(
    useCallback((listener: () => void) => devMode.trace.subscribe(listener), [devMode]),
    () => devMode.trace.version,
  );
  const hookLog = registry.inspectorSources.hookLog;
  const [hookVersion, setHookVersion] = useState(0);
  useEffect(() => hookLog?.subscribe(() => setHookVersion((value) => value + 1)), [hookLog]);

  const choices = [
    ...snapshot.plugins.map((plugin) => ({
      id: plugin.id,
      name: plugin.manifest?.name ?? plugin.id,
      dev: true,
    })),
    ...states
      .filter((state) => !snapshot.plugins.some((plugin) => plugin.id === state.id))
      .map((state) => ({ id: state.id, name: state.name, dev: false })),
  ];
  const selected =
    choices.find((choice) => choice.id === snapshot.selected)?.id ?? choices[0]?.id ?? null;

  const [storage, setStorage] = useState<InspectorReport['storage']>(null);
  const [storageError, setStorageError] = useState<string | null>(null);
  const readStorage = useCallback(async () => {
    if (selected === null) return;
    try {
      setStorage(await registry.storedValues(selected));
      setStorageError(null);
    } catch (problem) {
      setStorageError(problem instanceof Error ? problem.message : String(problem));
    }
  }, [registry, selected]);
  // Read what it keeps when the plugin shown changes.
  useEffect(() => {
    setStorage(null);
    if (snapshot.open) void readStorage();
  }, [readStorage, snapshot.open]);

  const [copied, setCopied] = useState<string | null>(null);

  if (!snapshot.open) {
    return (
      <button
        type="button"
        className="fixed bottom-2 left-2 z-40 rounded border border-border bg-panel px-2 py-1 text-xs shadow"
        data-testid="plugin-inspector-open"
        onClick={() => devMode.open()}
      >
        Plugin inspector
        {snapshot.question !== null && ' (a question)'}
      </button>
    );
  }

  const dev = snapshot.plugins.find((plugin) => plugin.id === selected);
  const report =
    selected === null
      ? null
      : inspectorReport({
          pluginId: selected,
          registry,
          trace: devMode.trace,
          ...(dev === undefined ? {} : { dev }),
          storage,
          hookLines: hookLog?.linesOf(selected) ?? [],
        });
  // The trace's and the hook log's versions only make the panel read again.
  void traceVersion;
  void hookVersion;

  return (
    <aside
      aria-label="Plugin inspector"
      data-testid="plugin-inspector"
      className="fixed right-2 bottom-2 z-40 flex max-h-[75vh] w-[min(34rem,calc(100vw-1rem))] flex-col gap-2 overflow-hidden rounded border border-border bg-panel p-2 text-sm shadow-lg"
    >
      <div className="flex flex-wrap items-center gap-1.5">
        <h2 className="m-0 font-semibold text-sm">Plugin inspector</h2>
        {choices.length > 0 && (
          <select
            aria-label="Plugin"
            data-testid="plugin-inspector-plugin"
            className="rounded border border-border bg-bg px-1 py-0.5 text-xs"
            value={selected ?? ''}
            onChange={(event) => devMode.select(event.target.value)}
          >
            {choices.map((choice) => (
              <option key={choice.id} value={choice.id}>
                {choice.name}
                {choice.dev ? ' (being built)' : ''}
              </option>
            ))}
          </select>
        )}
        <span className="flex-1" />
        <Button
          data-testid="plugin-inspector-copy"
          disabled={report === null}
          onClick={() => {
            if (report === null) return;
            copy(reportText(report)).then(
              () => setCopied('Copied.'),
              (problem: unknown) =>
                setCopied(
                  `Not copied: ${problem instanceof Error ? problem.message : String(problem)}`,
                ),
            );
          }}
        >
          Copy as a report
        </Button>
        <Button
          data-testid="plugin-inspector-clear"
          disabled={selected === null}
          onClick={() => {
            if (selected !== null) devMode.trace.clear(selected);
          }}
        >
          Clear
        </Button>
        <Button data-testid="plugin-inspector-close" onClick={() => devMode.close()}>
          Close
        </Button>
      </div>
      {copied !== null && (
        <p role="status" className="m-0 text-muted text-xs" data-testid="plugin-inspector-copied">
          {copied}
        </p>
      )}
      {snapshot.question !== null && <DevQuestionBlock devMode={devMode} />}
      <div className="flex min-h-0 flex-col gap-2 overflow-auto">
        {report === null ? (
          <p className="m-0 text-muted">No plugin is running.</p>
        ) : (
          <InspectorSections
            report={report}
            storageError={storageError}
            onReadStorage={() => void readStorage()}
          />
        )}
      </div>
    </aside>
  );
}
