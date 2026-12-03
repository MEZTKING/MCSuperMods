/**
 * Settings > Plugins (ADR 0137 D8, D9, D14; B845): **All plugins off**, **Yours** with a card
 * per plugin, **Add a plugin from a file…** (or dropping a `.msmplugin` on the window) with the
 * question before install, and **Open plugins folder**. Every change takes effect at once: main
 * keeps the switches, the grants and the packages (B843), and the running plugins start and
 * stop through the registry (B842).
 *
 * A lazy chunk of its own: Settings shows its heading at once and the page when it has loaded.
 * Each line carries `data-setting` for the settings catalogue's search words.
 *
 * @packageDocumentation
 */

import {
  lazy,
  Suspense,
  useCallback,
  useEffect,
  useId,
  useState,
  useSyncExternalStore,
} from 'react';
import type {
  PluginChangeResult,
  PluginsOverview,
  PluginsPlatform,
  SafeModeInfo,
  StagedPluginPackage,
} from '../../../../shared/platform';
import { pluginAiToolNotes, subscribePluginAiToolNotes } from '../../ai/plugin-tool-source';
import type { ExternalPluginState } from '../../plugins/external-plugins';
import { appStorageBackend, createStorageService } from '../../plugins/host-services/storage';
import {
  type PluginSettingsStore,
  pluginSettingsPages,
  pluginSettingsStore,
} from '../../plugins/settings-values';
import { pluginLanguage, translate } from '../../plugins/text';
import { usePluginHomeNotes } from '../home/plugin-rows-store';
import { Button } from '../ui/Button';
import { MoreOptions } from '../ui/MoreOptions';
import { InstallQuestion } from './InstallQuestion';
import { PluginCard } from './PluginCard';
import { PluginSettingsPage } from './PluginSettingsPage';
import {
  cardModels,
  installStaged,
  isFullPlatform,
  leaveSafeMode,
  type PluginRegistryLike,
  removePlugin,
  setAllPluginsOff,
  setPluginOffForMod,
  setPluginOn,
} from './plugin-actions';
import { SAFE_MODE_WORDS } from './SafeModeBar';

/** Dev mode (B859): its own chunk, loaded when More options opens. */
const DevSection = lazy(() => import('./dev/DevSection'));

/** Props of {@link PluginsPage}. */
export interface PluginsPageProps {
  /** Main's plugin service (`window.msm.plugins`). */
  platform: PluginsPlatform | undefined;
  /** The running plugins; absent while they have not started. */
  registry?: PluginRegistryLike | undefined;
  /** The running plugins' states (the session's `externalPlugins`). */
  states: readonly ExternalPluginState[];
  /** The open mod's folder, or `null` with no mod open. */
  projectRoot: string | null;
  /** Opens the plugins folder. */
  onOpenFolder?: (() => Promise<void>) | undefined;
  /** Forgets what a plugin kept on this computer (default: its app-wide store). */
  forget?: (pluginId: string) => Promise<void>;
  /** Where the plugins' Settings values are kept (default the app's store, B849). */
  settingsStore?: PluginSettingsStore;
  /** The language of the plugins' words (default the system's, B849). */
  language?: string;
}

/** Forgets a plugin's app-wide store (the per-mod store goes with each mod's folder). */
const forgetAppStore = (pluginId: string): Promise<void> =>
  createStorageService({ app: appStorageBackend(), project: () => null }).clear(pluginId);

const errorText = (problem: unknown): string =>
  problem instanceof Error ? problem.message : String(problem);

/** Settings > Plugins. */
export function PluginsPage(props: PluginsPageProps) {
  const { platform, registry, states, projectRoot } = props;
  const full = isFullPlatform(platform) ? platform : null;
  const allOffId = useId();
  const [overview, setOverview] = useState<PluginsOverview | null>(null);
  const [staged, setStaged] = useState<StagedPluginPackage | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const refresh = useCallback(async (): Promise<void> => {
    if (full === null) return;
    try {
      setOverview(await full.state());
    } catch (problem) {
      setError(`The plugins could not be read. ${errorText(problem)}`);
    }
  }, [full]);

  // Again whenever the running plugins change (one added from a dropped file, one stopping).
  useEffect(() => {
    void refresh();
  }, [refresh, states]);

  /** Runs one change, then reads main's state again. */
  const change = async (task: () => Promise<PluginsOverview | unknown>): Promise<void> => {
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      const answer = await task();
      if (answer !== null && typeof answer === 'object' && 'plugins' in answer) {
        setOverview(answer as PluginsOverview);
      } else {
        await refresh();
      }
    } catch (problem) {
      setError(`That did not work. ${errorText(problem)}`);
    }
    setBusy(false);
  };

  const pick = async (): Promise<void> => {
    if (full === null) return;
    setError(null);
    setNotice(null);
    try {
      const answer = await full.pickPackage();
      if (answer === null) return;
      if (answer.ok) setStaged(answer.staged);
      else setError(`This file cannot be added as a plugin. ${answer.message}`);
    } catch (problem) {
      setError(`This file cannot be added as a plugin. ${errorText(problem)}`);
    }
  };

  const settingsStore = props.settingsStore ?? pluginSettingsStore();
  const language = props.language ?? pluginLanguage();
  const homeNotes = usePluginHomeNotes();
  const aiNotes = useSyncExternalStore(subscribePluginAiToolNotes, pluginAiToolNotes);
  /** A plugin's Settings pages, its Home notes and its skills left out of the AI helper (B854). */
  const extraOf = (pluginId: string, name: string) => {
    const points = registry?.appPoints?.bind(registry);
    const pages = points === undefined ? [] : pluginSettingsPages({ appPoints: points }, pluginId);
    const notes = homeNotes.filter((note) => note.pluginId === pluginId);
    const skills = aiNotes.filter((note) => note.pluginId === pluginId);
    if (pages.length === 0 && notes.length === 0 && skills.length === 0) {
      return { pages, extra: undefined };
    }
    const words = registry?.words?.(pluginId);
    return {
      pages,
      extra: (
        <div className="flex flex-col gap-1.5">
          {pages.length > 0 && (
            <div className="flex flex-col gap-1" data-testid={`plugin-${pluginId}-settings`}>
              <h4 className="text-xs font-semibold">Its settings</h4>
              <PluginSettingsPage
                pluginId={pluginId}
                pluginName={words === undefined ? name : translate(words, language, name)}
                pages={pages}
                {...(words === undefined ? {} : { words })}
                language={language}
                store={settingsStore}
              />
            </div>
          )}
          {notes.length > 0 && (
            <div className="flex flex-col gap-0.5" data-testid={`plugin-${pluginId}-home-notes`}>
              <h4 className="text-xs font-semibold">On Home</h4>
              {notes.map((note) => (
                <p key={note.text} className="text-xs text-muted">
                  {note.text}
                </p>
              ))}
            </div>
          )}
          {skills.length > 0 && (
            <div className="flex flex-col gap-0.5" data-testid={`plugin-${pluginId}-ai-notes`}>
              <h4 className="text-xs font-semibold">For the AI helper</h4>
              {skills.map((note) => (
                <p key={`${note.tool}\u0000${note.reason}`} className="text-xs text-muted">
                  {`“${note.tool.replace(/_/g, ' ')}”: ${note.reason}`}
                </p>
              ))}
            </div>
          )}
        </div>
      ),
    };
  };
  /** Forgets a plugin's store and its settings (Remove's "also forget", B849). */
  const forgetAll = async (pluginId: string): Promise<void> => {
    await (props.forget ?? forgetAppStore)(pluginId);
    await settingsStore.forget(pluginId);
  };

  const safeMode: SafeModeInfo | null = overview?.safeMode ?? null;
  const models = cardModels(full === null ? null : overview, states);
  const canChange = full !== null && overview !== null;

  return (
    <div className="flex flex-col gap-2" data-testid="plugins-page">
      <p className="text-xs text-muted">
        Plugins are made by other people. Each one runs on its own and can reach only what it asked
        for when you added it. Add plugins only from people you trust.
      </p>

      <div className="flex flex-col gap-1" data-setting="plugins-all-off">
        <span className="flex items-center gap-1.5">
          <input
            id={allOffId}
            type="checkbox"
            data-testid="plugins-all-off"
            checked={overview?.allOff ?? false}
            disabled={!canChange || busy}
            onChange={(event) => {
              const off = event.target.checked;
              if (full !== null) {
                void change(() => setAllPluginsOff(full, registry, states, off));
              }
            }}
          />
          <label htmlFor={allOffId}>All plugins off</label>
        </span>
        <p className="text-xs text-muted">
          Turns every plugin off at once, for every mod. Your own things are not changed.
        </p>
        {safeMode?.on === true && (
          <div
            className="flex flex-wrap items-center gap-1.5 text-sm"
            data-testid="plugins-safe-mode"
          >
            <span>
              Plugins are off for this start.{' '}
              {safeMode.reason === null ? '' : SAFE_MODE_WORDS[safeMode.reason]}
            </span>
            <Button
              data-testid="plugins-safe-mode-turn-on"
              disabled={busy || full === null}
              onClick={() => {
                if (full !== null) void change(() => leaveSafeMode(full, registry));
              }}
            >
              Turn them back on
            </Button>
          </div>
        )}
      </div>

      <div className="flex flex-col gap-1.5" data-setting="plugins-add-file">
        <h4 className="text-sm font-semibold">Yours</h4>
        <div className="flex flex-wrap items-center gap-1.5">
          <Button
            data-setting-label
            data-testid="plugins-add-file"
            disabled={full === null || busy}
            onClick={() => void pick()}
          >
            Add a plugin from a file…
          </Button>
          <span className="text-xs text-muted">Or drop its file on this window.</span>
        </div>
        {models.length === 0 ? (
          <p className="text-sm text-muted" data-testid="settings-plugins-empty">
            You have no plugins yet.
          </p>
        ) : (
          <ul className="m-0 flex list-none flex-col gap-1.5 p-0" data-testid="plugins-yours">
            {models.map((model) => {
              const { pages, extra } = extraOf(model.id, model.name);
              return (
                <PluginCard
                  key={model.id}
                  model={model}
                  extra={extra}
                  remembersSettings={pages.length > 0}
                  root={projectRoot}
                  safeMode={safeMode}
                  denied={registry?.permissionLog(model.id)?.recent ?? []}
                  busy={busy}
                  canChange={canChange}
                  onSwitch={(on) => {
                    if (full !== null) {
                      void change(() => setPluginOn(full, registry, model, on, projectRoot));
                    }
                  }}
                  onOffForMod={(off) => {
                    if (full !== null && projectRoot !== null) {
                      void change(() =>
                        setPluginOffForMod(full, registry, model, projectRoot, off),
                      );
                    }
                  }}
                  onAgain={() => void change(async () => registry?.reload(model.id))}
                  onRemove={(forget) => {
                    if (full === null) return;
                    void change(async () => {
                      const result: PluginChangeResult = await removePlugin(
                        full,
                        registry,
                        model,
                        forget ? forgetAll : undefined,
                      );
                      if (!result.ok) throw new Error(result.message);
                      setNotice(`${model.name} is removed.`);
                      return null;
                    });
                  }}
                />
              );
            })}
          </ul>
        )}
      </div>

      <div data-setting="plugins-folder">
        <Button
          data-setting-label
          data-testid="settings-open-plugins"
          disabled={props.onOpenFolder === undefined}
          onClick={() => {
            const open = props.onOpenFolder;
            if (open === undefined) return;
            setError(null);
            open().catch((problem: unknown) => setError(errorText(problem)));
          }}
        >
          Open plugins folder
        </Button>
      </div>

      <MoreOptions storageKey="plugins-page" autoOpen={false}>
        <Suspense fallback={null}>
          <DevSection platform={platform} registry={registry} onChanged={() => void refresh()} />
        </Suspense>
      </MoreOptions>

      {notice !== null && (
        <p className="text-sm" role="status" data-testid="plugins-notice">
          {notice}
        </p>
      )}
      {error !== null && (
        <p role="alert" className="text-sm text-error" data-testid="plugins-error">
          {error}
        </p>
      )}

      {staged !== null && full !== null && (
        <InstallQuestion
          staged={staged}
          onAdd={() => installStaged(full, registry, staged)}
          onNotNow={() => {
            void full.discardStaged(staged.stageId);
            setStaged(null);
          }}
          onAdded={() => {
            setNotice(`${staged.manifest.name} is added and on.`);
            setStaged(null);
            void refresh();
          }}
        />
      )}
    </div>
  );
}

export default PluginsPage;
