import { type AiModelId, type AiSettings, DEFAULT_AI_SETTINGS } from '@msm/ai';
import { Dialog } from 'radix-ui';
import {
  type KeyboardEvent,
  lazy,
  Suspense,
  useCallback,
  useEffect,
  useId,
  useRef,
  useState,
} from 'react';
import type { AiPicturesPlatform } from '../../../shared/ai-pictures';
import type { BedrockDevPlatform } from '../../../shared/bedrock-dev';
import type { HistoryPlatform } from '../../../shared/history';
import type { MinecraftProgress } from '../../../shared/ipc-channels';
import type {
  AiPlatform,
  AppSettingsPatch,
  AppSettingsView,
  InstancesPlatform,
  MinecraftStatus,
  PluginsPlatform,
  WorldBackupsPlatform,
} from '../../../shared/platform';
import type { PublishPlatform } from '../../../shared/publish';
import type { TemplatesPlatform } from '../../../shared/templates';
import type { TogetherPlatform } from '../../../shared/together';
import type { ExternalPluginState } from '../plugins/external-plugins';
import { type CheckedSettingsPage, pluginSettingsPages } from '../plugins/settings-values';
import { pluginLanguage, translate } from '../plugins/text';
import { usePreferences } from '../store/preferences';
import { useUiStore } from '../store/ui-store';
import { AiSettingsSection } from './ai/AiSettingsSection';
import { AiPicturesSettingsSection } from './ai-pictures/AiPicturesSettingsSection';
import type { MyStyleStore } from './art/use-my-style';
import { BedrockSettingsSection } from './bedrock-test/BedrockSettingsSection';
import {
  type InstallTargetOption,
  installTargetName,
  launcherLabel,
  loaderLabel,
  type ManualLauncher,
  type ManualLauncherRoot,
} from './install-target';
import { InstanceList } from './instances/InstanceList';
import { fieldClass } from './NewElementDialog';
import type { PluginRegistryLike } from './plugins/plugin-actions';
import { ModrinthTokenSection } from './publish/ModrinthTokenSection';
import { SETTINGS_CATALOGUE } from './settings-catalogue';
import { Button } from './ui/Button';
import { DialogContent, DialogRoot } from './ui/DialogContent';
import { WorldBackupsSection } from './WorldBackupsSection';

/** Props of {@link SettingsDialog}. */
export interface SettingsDialogProps {
  /** The Minecraft version the open project (or the default target) uses. */
  mcVersion: string;
  status: MinecraftStatus | null;
  progress: MinecraftProgress | null;
  load(): Promise<AppSettingsView>;
  /** Merges a settings change into the stored settings. */
  save(settings: AppSettingsPatch): Promise<void>;
  /** Shows a folder picker; resolves to the chosen folder or `null`. */
  browse(): Promise<string | null>;
  /** Extracts vanilla assets; resolves to an error message, or `null` on success. */
  extract(): Promise<string | null>;
  onClose(): void;
  /**
   * Where the focus goes once Settings has closed (Radix's `onCloseAutoFocus`): Settings opens
   * over any open dialog (ADR 0131 D5), so the host sends it back to the control that opened it.
   */
  onCloseAutoFocus?(event: Event): void;
  /**
   * Every detected game location (ADR 0019), or `null` while they load. When omitted, the
   * Game locations section shows only the official folder override.
   */
  locations?: readonly InstallTargetOption[] | null;
  /** The id of the location installs go to, or `null` when none is chosen. */
  selectedId?: string | null;
  /** Makes the location with this id the install target. */
  onSelectTarget?(id: string): void;
  /** `true` when the stored target no longer exists and the official folder is used instead. */
  targetMissing?: boolean;
  /** Lets the user add a launcher folder (the host shows the folder picker and saves it). */
  onAddLauncherRoot?(kind: ManualLauncher): Promise<void>;
  /** Launcher folders the user added by hand. */
  manualRoots?: readonly ManualLauncherRoot[];
  /** Removes a launcher folder the user added. */
  onRemoveLauncherRoot?(kind: ManualLauncher, path: string): void | Promise<void>;
  /** Which launcher's client jar extraction reads, such as "Prism Launcher — x.y", or `null`. */
  jarSource?: string | null;
  /**
   * The running third-party plugins' states (ADR 0035 D4, B842). When omitted, and without
   * {@link pluginsPlatform}, the Plugins section lists none.
   */
  plugins?: readonly ExternalPluginState[];
  /** Opens the plugins folder (`<msmHome>/plugins/`, created when missing). */
  onOpenPluginsFolder?: (() => Promise<void>) | undefined;
  /**
   * Main's plugin service (B843): the switches, adding from a file, removing and safe mode in
   * Settings > Plugins (B845). Without it the page only lists {@link plugins}.
   */
  pluginsPlatform?: PluginsPlatform | undefined;
  /** The running plugins (B842), so turning one on, off or removing it takes effect at once. */
  pluginRegistry?: PluginRegistryLike | undefined;
  /** The open mod's folder, for **Off for this mod**; `null` or absent with no mod open. */
  projectRoot?: string | null;
  /** Main's AI helper services; the "AI helper" section is shown only with them (ADR 0041). */
  ai?: AiPlatform | undefined;
  /** Called after the AI settings or the key changed. */
  onAiChanged?: (() => void) | undefined;
  /** The model the open AI conversation started with, or `null` without one. */
  aiConversationModel?: AiModelId | null;
  /** Main's AI pictures services; the "AI pictures" section is shown only with them (ADR 0093). */
  aiPictures?: AiPicturesPlatform | undefined;
  /** Called after the image service or its key changed. */
  onAiPicturesChanged?: (() => void) | undefined;
  /**
   * My style's store (ADR 0140 D4) for Settings > Pictures > **My style**. Defaults to the
   * window's over `window.msm.artStyle`; without either the part is not shown.
   */
  myStyle?: MyStyleStore | undefined;
  /**
   * Main's publish services (ADR 0152 D2); the page "Modrinth" is shown only with them. Defaults
   * to the preload's `window.msm.publish` when the host passes none.
   */
  publish?: PublishPlatform | undefined;
  /**
   * Test in Bedrock's channels (ADR 0160 D5; B1434); the page "Bedrock" is shown only with them.
   * Defaults to the preload's `window.msm.bedrockDev` when the host passes none.
   */
  bedrockDev?: BedrockDevPlatform | undefined;
  /**
   * Main's project history (ADR 0153 D9); the page "History" is shown only with it. Defaults to
   * the preload's `window.msm.history` when the host passes none.
   */
  history?: HistoryPlatform | undefined;
  /**
   * My templates (ADR 0161 D4, D5; B1460); the page "Templates" is shown only with them. Defaults
   * to the preload's `window.msm.templates` when the host passes none.
   */
  templates?: TemplatesPlatform | undefined;
  /**
   * Working together's settings (ADR 0162 D2; B1478); the page "Working together" is shown only
   * with them. Defaults to the preload's `window.msm.together` when the host passes none.
   */
  together?: TogetherPlatform | undefined;
  /** The open mod's session, for **Turn history off for this mod** (one undo step). */
  historySession?: { setHistoryEnabled(enabled: boolean): void } | undefined;
  /** Main's world backups (ADR 0102 D3); the "World backups" section is shown only with them. */
  worldBackups?: WorldBackupsPlatform | undefined;
  /**
   * Main's instances (ADR 0133); "Instances MSM made" is shown only with them. Defaults to the
   * preload's `window.msm.instances` when the host passes none.
   */
  instances?: InstancesPlatform | undefined;
  /**
   * `'ai'`: opened from the AI helper (ADR 0125 D5): the dialog opens scrolled to the helper's
   * section with its key field focused, and keeps it in view while the sections above load,
   * until the user scrolls, clicks or types.
   */
  focus?: 'ai' | undefined;
  /**
   * A line of the settings catalogue (`settings-catalogue.ts`, its `data-setting` id): the
   * dialog opens scrolled to it, focuses its first control and marks it for a moment, and keeps
   * it in view while the sections above load, until the user scrolls, clicks or types.
   */
  focusSetting?: string | undefined;
}

/** Settings > Plugins (B845), in a chunk of its own: loaded when Settings opens. */
const PluginsPage = lazy(() => import('./plugins/PluginsPage'));

/** A plugin's Settings page shown from the page list (B1499), in the Plugins page's chunk. */
const PluginSettingsPage = lazy(() => import('./plugins/PluginSettingsPage'));

/** Settings > Looks (B848), in a chunk of its own: loaded when Settings opens. */
const LooksSection = lazy(() => import('../themes/LooksSection'));

/** Settings > Pictures > My style (ADR 0140 D4), in a chunk of its own with the taste code. */
const MyStyleSection = lazy(() => import('./art/MyStyleSection'));

/** Settings > History (ADR 0153 D9, B1282), in a chunk of its own with history's words. */
const HistorySettings = lazy(() => import('./history/HistorySettings'));

/** Settings > Templates (ADR 0161 D4, D5; B1460), in a chunk of its own. */
const TemplatesPage = lazy(() => import('./templates/TemplatesPage'));

/** Settings > Working together (ADR 0162 D2; B1478), in a chunk of its own. */
const WorkingTogetherPage = lazy(() => import('./settings/WorkingTogetherPage'));

/** How long a line opened by `focusSetting` stays marked, in milliseconds. */
export const SETTING_MARK_MS = 2000;

/** The classes that mark a line opened by `focusSetting`. */
const MARK_CLASSES = ['rounded', 'outline-2', 'outline-offset-2', 'outline-accent'] as const;

/** The motion of the mark, left out under reduced motion. */
const MARK_MOTION = 'transition-[outline-color]';

const prefersReducedMotion = (): boolean =>
  globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches === true;

/** The first enabled control of a settings line. */
function firstControl(line: Element): HTMLElement | null {
  return line.querySelector<HTMLElement>(
    'input:not([disabled]), select:not([disabled]), textarea:not([disabled]), button:not([disabled])',
  );
}

const ADD_ROOT_BUTTONS: readonly { kind: ManualLauncher; label: string }[] = [
  { kind: 'prism', label: 'Add Prism Launcher folder…' },
  { kind: 'multimc', label: 'Add MultiMC folder…' },
  { kind: 'curseforge', label: 'Add CurseForge folder…' },
];

const badgeClass =
  'inline-flex items-center rounded border border-border bg-bg px-1.5 py-px text-xs leading-4';

const errorText = (problem: unknown): string =>
  problem instanceof Error ? problem.message : String(problem);

/**
 * Lets long paths wrap at any character instead of widening the dialog; shown whole, at
 * `text-sm` (ADR 0143 D18), never cut.
 */
const pathClass = 'break-all font-mono text-sm [overflow-wrap:anywhere]';

/** Settings' pages (ADR 0143 D18), in the order of the page list; `label` is the page's heading. */
export const SETTINGS_PAGES = [
  { slug: 'game-locations', label: 'Game locations' },
  { slug: 'vanilla-assets', label: 'Vanilla assets' },
  { slug: 'updates', label: 'Updates' },
  { slug: 'looks', label: 'Looks' },
  { slug: 'showcase', label: 'Showcase' },
  { slug: 'pictures', label: 'Pictures' },
  { slug: 'search', label: 'Search' },
  { slug: 'world-backups', label: 'World backups' },
  { slug: 'history', label: 'History' },
  { slug: 'ai-helper', label: 'AI helper' },
  { slug: 'ai-pictures', label: 'AI pictures' },
  { slug: 'modrinth', label: 'Modrinth' },
  { slug: 'bedrock', label: 'Bedrock' },
  { slug: 'plugins', label: 'Plugins' },
  { slug: 'templates', label: 'Templates' },
  { slug: 'working-together', label: 'Working together' },
] as const;

/** One page's slug (`settings-page-<slug>` is its entry in the page list). */
export type SettingsPageSlug = (typeof SETTINGS_PAGES)[number]['slug'];

/**
 * A running plugin's Settings page in the page list (ADR 0143 D18, F10; B1499): listed by its
 * name after Plugins, it shows the same page as under the plugin's card in Settings > Plugins.
 */
export interface PluginPageEntry {
  /** `plugin:<plugin id>:<page id>` (`settings-page-<slug>` is its entry in the page list). */
  slug: string;
  /** The page's name in the plugin's words, with the plugin's name when another page has it. */
  label: string;
  pluginId: string;
  /** The plugin's name, in its own words. */
  pluginName: string;
  /** The page as the host checked it. */
  page: Extract<CheckedSettingsPage, { ok: true }>;
}

/**
 * The Settings pages of the running plugins, in the registry's order; a page the host refused is
 * not listed (its card in Settings > Plugins says why). `taken` are the labels already in the
 * list: a page named like one of them, or like another plugin's page, gets its plugin's name.
 */
export function pluginPageEntries(
  registry: Pick<PluginRegistryLike, 'appPoints' | 'words'> | undefined,
  states: readonly Pick<ExternalPluginState, 'id' | 'name'>[],
  language: string = pluginLanguage(),
  taken: readonly string[] = SETTINGS_PAGES.map((entry) => entry.label),
): PluginPageEntry[] {
  const points = registry?.appPoints?.bind(registry);
  if (points === undefined) return [];
  const pluginIds: string[] = [];
  for (const item of points('settingsPages')) {
    if (!pluginIds.includes(item.pluginId)) pluginIds.push(item.pluginId);
  }
  const found: PluginPageEntry[] = [];
  for (const pluginId of pluginIds) {
    const words = registry?.words?.(pluginId);
    const say = (text: string): string =>
      words === undefined ? text : translate(words, language, text);
    const name = say(states.find((state) => state.id === pluginId)?.name ?? pluginId);
    for (const entry of pluginSettingsPages({ appPoints: points }, pluginId)) {
      if (!entry.ok) continue;
      found.push({
        slug: `plugin:${pluginId}:${entry.page.id}`,
        label: say(entry.page.title),
        pluginId,
        pluginName: name,
        page: entry,
      });
    }
  }
  const count = (label: string): number =>
    found.filter((entry) => entry.label === label).length + (taken.includes(label) ? 1 : 0);
  return found.map((entry) =>
    count(entry.label) > 1 ? { ...entry, label: `${entry.label} (${entry.pluginName})` } : entry,
  );
}

/**
 * The page Settings opens at: the AI helper's when opened from the helper, the page of the
 * catalogue line `focusSetting` names (its section), else the first.
 */
export function startPage(
  focus: 'ai' | undefined,
  focusSetting: string | undefined,
): SettingsPageSlug {
  if (focus === 'ai') return 'ai-helper';
  const section = SETTINGS_CATALOGUE.find((line) => line.id === focusSetting)?.section;
  return SETTINGS_PAGES.find((page) => page.label === section)?.slug ?? 'game-locations';
}

/**
 * Settings' own rules (ADR 0143 D18, D7), scoped to the dialog and kept in this lazy chunk
 * rather than the first paint's stylesheet: checkboxes and radios 24 pixels (the smallest
 * target), a page's text at most 72 characters a line, a section's own heading as a dialog
 * section title (`text-lg` semibold, D3), and below 800 pixels of window the page list as a
 * select above the page.
 */
export const SETTINGS_CSS = [
  '[data-settings] input:is([type=checkbox],[type=radio]){width:24px;height:24px;flex-shrink:0}',
  '[data-settings-page] p{max-width:72ch}',
  '[data-settings-page]>section>h3{margin:0;font-size:var(--text-lg);line-height:var(--text-lg--line-height);font-weight:600}',
  '[data-settings-pages]{display:none}',
  '@media (width>=800px){[data-settings-body]{flex-direction:row}[data-settings-narrow]{display:none}[data-settings-pages]{display:flex}}',
].join('');

/** A shown page: a column of lines, no wider than 880 pixels. */
const pageClass = 'flex min-w-0 flex-col gap-2';
const pageStyle = { maxWidth: 880 } as const;

/** A page's own heading (`text-lg` semibold, D3's dialog section title). */
const pageHeadingClass = 'm-0 text-lg font-semibold';

/** An entry of the page list: 32 px high (D7), the current page marked by fill and an edge. */
const pageTabClass =
  'flex min-h-[32px] w-full cursor-pointer items-center rounded-control border-l-2 px-3 text-left text-base ';
const pageTabCurrent = 'border-accent bg-surface-raised font-semibold text-text';
const pageTabOther =
  'border-transparent text-muted hover:enabled:bg-surface-raised hover:enabled:text-text';

/**
 * A comparison key for a folder path: forward slashes, no trailing slash, and lower case for
 * Windows paths (a drive letter or a UNC prefix), whose file systems ignore case.
 */
export function pathKey(path: string): string {
  let key = path.trim().replace(/\\/g, '/');
  while (key.length > 1 && key.endsWith('/') && !/^[A-Za-z]:\/$/.test(key)) {
    key = key.slice(0, -1);
  }
  return /^[A-Za-z]:/.test(key) || key.startsWith('//') ? key.toLowerCase() : key;
}

/** `true` when `path` is `folder` or lies inside it (both already {@link pathKey}s). */
const within = (path: string, folder: string): boolean =>
  path === folder || path.startsWith(folder.endsWith('/') ? folder : `${folder}/`);

/**
 * The launcher instance whose folder holds `override` (the official launcher folder override),
 * or `null`. An instance's folder is its game folder, plus the folder above it when the game
 * folder is the instance's own `minecraft` or `.minecraft` subfolder.
 */
export function overrideInstance(
  override: string | null,
  locations: readonly InstallTargetOption[] | null | undefined,
): InstallTargetOption | null {
  if (override === null || override.trim() === '' || locations == null) return null;
  const key = pathKey(override);
  for (const location of locations) {
    if (location.launcher === 'official') continue;
    const gameDir = pathKey(location.gameDir);
    const folders = [gameDir];
    const slash = gameDir.lastIndexOf('/');
    const last = gameDir.slice(slash + 1);
    if (slash > 0 && (last === 'minecraft' || last === '.minecraft')) {
      folders.push(gameDir.slice(0, slash));
    }
    if (folders.some((folder) => within(key, folder))) return location;
  }
  return null;
}

/** Says the override belongs to a launcher instance, with a button that selects it. */
function OverrideHint(props: {
  instance: InstallTargetOption;
  onSelect: ((id: string) => void) | undefined;
  testId: string;
}) {
  const { instance } = props;
  return (
    <span className="flex flex-col items-start gap-1 text-sm" data-testid={props.testId}>
      <span>
        This folder belongs to the {launcherLabel(instance.launcher)} instance '
        {instance.displayName}'. Select that instance above instead, and click Use detected here.
      </span>
      {props.onSelect !== undefined && (
        <Button
          className="max-w-full text-left [overflow-wrap:anywhere]"
          data-testid={`${props.testId}-select`}
          onClick={() => props.onSelect?.(instance.id)}
        >
          Select {instance.displayName}
        </Button>
      )}
    </span>
  );
}

/** The radio list of game locations; the checked one is the install target. */
function LocationList(props: {
  locations: readonly InstallTargetOption[] | null;
  selectedId: string | null;
  onSelect: ((id: string) => void) | undefined;
  /** The instance that holds the official folder override, shown on the official row. */
  overrideInstance: InstallTargetOption | null;
}) {
  const baseId = useId();
  if (props.locations === null) {
    return (
      <p className="text-sm text-muted" data-testid="settings-locations-loading">
        Looking for game locations…
      </p>
    );
  }
  if (props.locations.length === 0) {
    return (
      <p className="text-sm text-muted" data-testid="settings-locations-empty">
        No game locations found. Start Minecraft once in your launcher, choose your Minecraft folder
        below, or add a Prism Launcher, MultiMC or CurseForge folder.
      </p>
    );
  }
  return (
    <fieldset
      data-testid="settings-locations"
      data-setting="install-target"
      className="m-0 flex min-w-0 flex-col gap-1 border-0 p-0"
    >
      <legend className="mb-1 text-sm">Install packs into</legend>
      {props.locations.map((location, index) => {
        const detailsId = `${baseId}-${index}`;
        const loader = loaderLabel(location.loader);
        const checked = location.id === props.selectedId;
        return (
          <label
            key={location.id}
            data-testid={`location-row-${location.id}`}
            className={
              'flex cursor-pointer items-start gap-2 rounded border px-2 py-1.5 ' +
              (checked ? 'border-accent bg-bg' : 'border-border')
            }
          >
            <input
              type="radio"
              name="install-target"
              className="mt-1"
              data-testid={`location-select-${location.id}`}
              value={location.id}
              checked={checked}
              disabled={props.onSelect === undefined}
              aria-label={installTargetName(location)}
              aria-describedby={detailsId}
              onChange={() => props.onSelect?.(location.id)}
            />
            <span className="flex min-w-0 flex-1 flex-col gap-0.5">
              <span className="flex min-w-0 flex-wrap items-center gap-1">
                <span className={badgeClass} data-testid={`location-launcher-${location.id}`}>
                  {launcherLabel(location.launcher)}
                </span>
                <span className="min-w-0 font-medium [overflow-wrap:anywhere]">
                  {location.displayName}
                </span>
                {location.mcVersion !== null && (
                  <span className={badgeClass} data-testid={`location-version-${location.id}`}>
                    MC {location.mcVersion}
                  </span>
                )}
                {loader !== null && (
                  <span className={badgeClass} data-testid={`location-loader-${location.id}`}>
                    {loader}
                  </span>
                )}
              </span>
              <span id={detailsId} className="flex min-w-0 flex-col gap-0.5">
                <span
                  className={`${pathClass} text-muted`}
                  data-testid={`location-path-${location.id}`}
                  title={location.gameDir}
                >
                  {location.gameDir}
                </span>
                {location.problems.map((problem) => (
                  <span key={problem} className="text-sm text-error">
                    {problem}
                  </span>
                ))}
                {location.warnings.map((warning) => (
                  <span key={warning} className="text-sm">
                    {warning}
                  </span>
                ))}
                {location.launcher === 'official' && props.overrideInstance !== null && (
                  <OverrideHint
                    instance={props.overrideInstance}
                    onSelect={props.onSelect}
                    testId="location-override-hint"
                  />
                )}
              </span>
            </span>
          </label>
        );
      })}
    </fieldset>
  );
}

const PHASE_LABELS: Record<MinecraftProgress['phase'], string> = {
  reading: 'Reading the client jar',
  extracting: 'Unpacking',
  writing: 'Writing files',
  done: 'Done',
};

/**
 * One line describing the asset cache and the installed game version, plus which launcher's
 * client jar extraction reads when the host knows it (`jarSource`).
 */
export function minecraftSummary(
  mcVersion: string,
  status: MinecraftStatus | null,
  jarSource: string | null = null,
): string {
  if (status === null) return 'Checking the Minecraft installation…';
  const jar = jarSource === null ? '' : ` Client jar: ${jarSource}.`;
  if (status.cache !== null) {
    return `Vanilla assets for Minecraft ${mcVersion} are extracted (${status.cache.fileCount} files).${jar}`;
  }
  if (jarSource === null) {
    if (status.minecraftDir === null) return 'No Minecraft folder found.';
    if (status.chosen === null) {
      return `Minecraft ${mcVersion} is not installed in this folder. Start it once in the launcher, then extract.`;
    }
  }
  return `Minecraft ${mcVersion} is installed; its vanilla assets are not extracted yet.${jar}`;
}

/**
 * Settings: game locations (the install target, the official folder override and launcher
 * folders added by hand, ADR 0019), vanilla asset extraction (ADR 0011) and automatic update
 * checks (ADR 0018).
 */
export function SettingsDialog(props: SettingsDialogProps) {
  const { load } = props;
  const [view, setView] = useState<AppSettingsView | null>(null);
  const [folder, setFolder] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [autoCheck, setAutoCheck] = useState(true);
  const folderId = useId();
  const progressId = useId();
  const autoCheckId = useId();
  const showcaseClipsId = useId();
  const showcaseClips = usePreferences((state) => state.showcaseClips);
  const testVersionsId = useId();
  const testVersions = usePreferences((state) => state.testVersions);
  const jarSource = props.jarSource ?? null;
  const manualRoots = props.manualRoots ?? [];
  const saveSettings = props.save;
  const loadAi = useCallback(
    async (): Promise<AiSettings> => (await load()).ai ?? DEFAULT_AI_SETTINGS,
    [load],
  );
  const saveAi = useCallback((ai: AiSettings) => saveSettings({ ai }), [saveSettings]);
  // Opened from the helper: its section is scrolled to the top of the view, and kept there
  // while what is above it loads (the detected folder, the game locations and the status lines
  // move it), until the user scrolls, clicks or types.
  const pinAi = useRef(props.focus === 'ai' && props.ai !== undefined);
  // Opened at a settings line: the same, for the line `focusSetting` names.
  const pinSetting = useRef(props.focusSetting !== undefined);
  const unpin = (): void => {
    pinAi.current = false;
    pinSetting.current = false;
  };
  // The page shown (ADR 0143 D18): the one opened at, then the one picked in the list.
  const [page, setPage] = useState<string>(() =>
    startPage(props.ai === undefined ? undefined : props.focus, props.focusSetting),
  );
  const pagesId = useId();
  // The portal mounts the content after the first render: held in state so the effect runs then.
  const [content, setContent] = useState<HTMLDivElement | null>(null);
  const rememberSearches = usePreferences((state) => state.rememberSearches);
  const searchHistory = usePreferences((state) => state.searchHistory);
  const rememberSearchesId = useId();
  const [searchesCleared, setSearchesCleared] = useState(false);
  const aiSection = useCallback((node: HTMLElement | null) => {
    if (node === null || !pinAi.current) return;
    const scroll = (): void => {
      if (pinAi.current) node.scrollIntoView?.({ block: 'start' });
    };
    scroll();
    const content = node.parentElement;
    if (content === null || typeof ResizeObserver === 'undefined') return;
    const observer = new ResizeObserver(scroll);
    observer.observe(content);
    return () => observer.disconnect();
  }, []);

  const focusSetting = props.focusSetting;
  useEffect(() => {
    if (focusSetting === undefined || content === null) return;
    const reduce = prefersReducedMotion();
    const selector = `[data-setting="${globalThis.CSS?.escape?.(focusSetting) ?? focusSetting}"]`;
    let marked: Element | null = null;
    let focused = false;
    const timers: ReturnType<typeof setTimeout>[] = [];
    const unmark = (line: Element): void => {
      line.classList.remove(...MARK_CLASSES, MARK_MOTION, 'outline-transparent');
      line.removeAttribute('data-marked');
    };
    const find = (): void => {
      const line = content.querySelector(selector);
      if (line === null) return;
      // A line the catalogue does not place (or not yet shown) opens its own page.
      const lineSlug = line.closest('[data-settings-page]')?.getAttribute('data-settings-page');
      if (line !== marked && lineSlug != null) setPage(lineSlug);
      if (line !== marked) {
        if (marked !== null) unmark(marked);
        marked = line;
        line.classList.add(...MARK_CLASSES);
        if (!reduce) line.classList.add(MARK_MOTION);
        line.setAttribute('data-marked', 'true');
        timers.push(
          setTimeout(() => {
            line.removeAttribute('data-marked');
            if (reduce) {
              unmark(line);
              return;
            }
            line.classList.remove('outline-accent');
            line.classList.add('outline-transparent');
            timers.push(setTimeout(() => unmark(line), 300));
          }, SETTING_MARK_MS),
        );
        line.scrollIntoView?.({ block: 'center', behavior: reduce ? 'auto' : 'smooth' });
      } else if (pinSetting.current) {
        line.scrollIntoView?.({ block: 'center', behavior: 'auto' });
      }
      if (!focused) {
        const control = firstControl(line);
        if (control !== null) {
          control.focus({ preventScroll: true });
          // A control on a page not shown yet takes no focus: tried again once it shows.
          focused = control.ownerDocument.activeElement === control;
        }
      }
    };
    find();
    if (!focused) content.focus?.({ preventScroll: true });
    const mutations =
      typeof MutationObserver === 'undefined' ? null : new MutationObserver(() => find());
    mutations?.observe(content, { childList: true, subtree: true, attributes: true });
    const form = content.querySelector('form');
    const sizes =
      typeof ResizeObserver === 'undefined' || form === null ? null : new ResizeObserver(find);
    if (form !== null) sizes?.observe(form);
    return () => {
      mutations?.disconnect();
      sizes?.disconnect();
      for (const timer of timers) clearTimeout(timer);
      if (marked !== null) unmark(marked);
    };
  }, [focusSetting, content]);

  useEffect(() => {
    let live = true;
    load().then(
      (settings) => {
        if (!live) return;
        setView(settings);
        setFolder(settings.minecraftDir ?? '');
        setAutoCheck(settings.updates.autoCheck);
      },
      (problem: unknown) => {
        if (live) setError(problem instanceof Error ? problem.message : String(problem));
      },
    );
    return () => {
      live = false;
    };
  }, [load]);

  const save = async (): Promise<void> => {
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      const trimmed = folder.trim();
      await props.save({ minecraftDir: trimmed === '' ? null : trimmed });
      setNotice('Saved.');
    } catch (problem) {
      setError(problem instanceof Error ? problem.message : String(problem));
    } finally {
      setBusy(false);
    }
  };

  const saveAutoCheck = async (next: boolean): Promise<void> => {
    setAutoCheck(next);
    setError(null);
    setNotice(null);
    try {
      await props.save({ updates: { autoCheck: next } });
    } catch (problem) {
      setAutoCheck(!next);
      setError(problem instanceof Error ? problem.message : String(problem));
    }
  };

  const addRoot = async (kind: ManualLauncher): Promise<void> => {
    if (props.onAddLauncherRoot === undefined) return;
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      await props.onAddLauncherRoot(kind);
    } catch (problem) {
      setError(errorText(problem));
    } finally {
      setBusy(false);
    }
  };

  const removeRoot = async (root: ManualLauncherRoot): Promise<void> => {
    if (props.onRemoveLauncherRoot === undefined) return;
    setError(null);
    setNotice(null);
    try {
      await props.onRemoveLauncherRoot(root.kind, root.path);
    } catch (problem) {
      setError(errorText(problem));
    }
  };

  const extract = async (): Promise<void> => {
    setError(null);
    setNotice(null);
    const failure = await props.extract();
    if (failure !== null) setError(failure);
    else setNotice('Vanilla assets extracted.');
  };

  const progress = props.progress;
  const status = props.status;
  const canExtract =
    progress === null &&
    status !== null &&
    ((status.chosen !== null && status.minecraftDir !== null) || jarSource !== null);
  const heldBy = overrideInstance(view?.minecraftDir ?? null, props.locations);
  const instances =
    props.instances ?? (globalThis as { msm?: { instances?: InstancesPlatform } }).msm?.instances;
  const hasMyStyle =
    props.myStyle !== undefined ||
    (globalThis as { msm?: { artStyle?: unknown } }).msm?.artStyle !== undefined;

  const publish =
    props.publish ?? (globalThis as { msm?: { publish?: PublishPlatform } }).msm?.publish;
  const history =
    props.history ?? (globalThis as { msm?: { history?: HistoryPlatform } }).msm?.history;
  const templates =
    props.templates ?? (globalThis as { msm?: { templates?: TemplatesPlatform } }).msm?.templates;
  const together =
    props.together ?? (globalThis as { msm?: { together?: TogetherPlatform } }).msm?.together;
  const bedrockDev =
    props.bedrockDev ??
    (globalThis as { msm?: { bedrockDev?: BedrockDevPlatform } }).msm?.bedrockDev;
  const openMod = useUiStore((state) => state.snapshot?.project ?? null);
  const shownPages = SETTINGS_PAGES.filter(
    (entry) =>
      (entry.slug !== 'pictures' || hasMyStyle) &&
      (entry.slug !== 'world-backups' || props.worldBackups !== undefined) &&
      (entry.slug !== 'history' || history !== undefined) &&
      (entry.slug !== 'ai-helper' || props.ai !== undefined) &&
      (entry.slug !== 'ai-pictures' || props.aiPictures !== undefined) &&
      (entry.slug !== 'modrinth' || publish !== undefined) &&
      (entry.slug !== 'bedrock' || bedrockDev !== undefined) &&
      (entry.slug !== 'templates' || templates !== undefined) &&
      (entry.slug !== 'working-together' || together !== undefined),
  );
  // The running plugins' pages by name, after Plugins (ADR 0143 D18, F10; B1499).
  const pluginPages = pluginPageEntries(props.pluginRegistry, props.plugins ?? []);
  const pluginsAt = shownPages.findIndex((entry) => entry.slug === 'plugins') + 1;
  const listed: readonly { slug: string; label: string }[] = [
    ...shownPages.slice(0, pluginsAt),
    ...pluginPages,
    ...shownPages.slice(pluginsAt),
  ];
  const current = listed.some((entry) => entry.slug === page) ? page : 'game-locations';
  const pluginPage = pluginPages.find((entry) => entry.slug === current);
  const pageBox = useRef<HTMLDivElement>(null);
  const pick = (slug: string): void => {
    if (slug === current) return;
    setPage(slug);
    if (pageBox.current !== null) pageBox.current.scrollTop = 0;
  };
  // The page list is one Tab stop (ADR 0143 D24): the arrows, Home and End move and show a page.
  const pagesKeyDown = (event: KeyboardEvent<HTMLDivElement>): void => {
    const index = listed.findIndex((entry) => entry.slug === current);
    const last = listed.length - 1;
    const next =
      event.key === 'ArrowDown'
        ? index === last
          ? 0
          : index + 1
        : event.key === 'ArrowUp'
          ? index === 0
            ? last
            : index - 1
          : event.key === 'Home'
            ? 0
            : event.key === 'End'
              ? last
              : -1;
    const target = listed[next];
    if (target === undefined) return;
    event.preventDefault();
    pick(target.slug);
    event.currentTarget
      .querySelector<HTMLElement>(`[data-settings-tab="${target.slug}"]`)
      ?.focus({ preventScroll: true });
  };
  /** The attributes of a page: shown when current, else out of the layout (but kept mounted). */
  const pageProps = (slug: string) => ({
    role: 'tabpanel',
    id: `${pagesId}-panel-${slug}`,
    'aria-labelledby': `${pagesId}-tab-${slug}`,
    'data-settings-page': slug,
    className: slug === current ? pageClass : 'hidden',
    ...(slug === current ? { style: pageStyle } : {}),
  });

  return (
    <DialogRoot
      open
      onOpenChange={(open) => {
        if (!open) props.onClose();
      }}
    >
      <Dialog.Portal>
        {/* z-50 like the dialogs' content, so the dialog Settings opened over is dimmed too. */}
        <Dialog.Overlay className="fixed inset-0 z-50 bg-black/40" />
        <DialogContent
          aria-describedby={undefined}
          data-testid="settings-dialog"
          ref={setContent}
          size="large"
          {...(props.onCloseAutoFocus === undefined
            ? {}
            : { onCloseAutoFocus: props.onCloseAutoFocus })}
          onOpenAutoFocus={(event) => {
            // The key field (or the line's first control) takes the focus instead of the first field.
            if (props.focus === 'ai' && props.ai !== undefined) event.preventDefault();
            if (props.focusSetting !== undefined) event.preventDefault();
          }}
          onWheel={unpin}
          onPointerDown={unpin}
          onKeyDown={unpin}
          data-settings=""
          style={{ height: 'min(90vh, 880px)' }}
          className="fixed top-1/2 left-1/2 z-50 flex flex-col overflow-hidden overflow-x-hidden -translate-x-1/2 -translate-y-1/2 rounded-md border border-border bg-panel text-text shadow-lg"
        >
          <style>{SETTINGS_CSS}</style>
          <Dialog.Title className="m-0 border-b border-border px-4 py-3 text-xl font-semibold">
            Settings
          </Dialog.Title>
          <form
            className="flex min-h-0 min-w-0 flex-1 flex-col"
            onSubmit={(event) => {
              event.preventDefault();
              void save();
            }}
          >
            <div className="flex min-h-0 min-w-0 flex-1 flex-col" data-settings-body="">
              {/* Below 800 px of window the page list is a select above the page (D18). */}
              <div className="border-b border-border px-4 py-2" data-settings-narrow="">
                <select
                  className={`${fieldClass} w-full`}
                  aria-label="Settings page"
                  data-testid="settings-page-select"
                  value={current}
                  onChange={(event) => pick(event.target.value)}
                >
                  {listed.map((entry) => (
                    <option key={entry.slug} value={entry.slug}>
                      {entry.label}
                    </option>
                  ))}
                </select>
              </div>
              <div
                role="tablist"
                aria-orientation="vertical"
                aria-label="Settings pages"
                data-testid="settings-pages"
                data-settings-pages=""
                style={{ width: 200 }}
                className="shrink-0 flex-col gap-0.5 overflow-y-auto border-r border-border p-2"
                onKeyDown={pagesKeyDown}
              >
                {listed.map((entry) => (
                  <button
                    key={entry.slug}
                    type="button"
                    role="tab"
                    id={`${pagesId}-tab-${entry.slug}`}
                    aria-controls={`${pagesId}-panel-${entry.slug}`}
                    aria-selected={entry.slug === current}
                    tabIndex={entry.slug === current ? 0 : -1}
                    data-settings-tab={entry.slug}
                    data-testid={`settings-page-${entry.slug}`}
                    className={
                      pageTabClass + (entry.slug === current ? pageTabCurrent : pageTabOther)
                    }
                    onClick={() => pick(entry.slug)}
                  >
                    {entry.label}
                  </button>
                ))}
              </div>
              <div
                ref={pageBox}
                className="min-h-0 min-w-0 flex-1 overflow-x-hidden overflow-y-auto px-4 py-3"
              >
                <div {...pageProps('game-locations')}>
                  <h3 className={pageHeadingClass}>Game locations</h3>
                  {props.targetMissing === true && (
                    <p
                      className="text-sm text-error"
                      role="alert"
                      data-testid="settings-target-missing"
                    >
                      The chosen instance was not found; using the official launcher folder.
                    </p>
                  )}
                  {props.locations !== undefined && (
                    <LocationList
                      locations={props.locations}
                      selectedId={props.selectedId ?? null}
                      onSelect={props.onSelectTarget}
                      overrideInstance={heldBy}
                    />
                  )}
                  <div className="flex min-w-0 flex-col gap-1.5" data-setting="minecraft-folder">
                    <h4 className="mt-2 text-base font-semibold" data-setting-label>
                      Official launcher folder
                    </h4>
                    <p
                      className="text-sm text-muted [overflow-wrap:anywhere]"
                      data-testid="settings-detected"
                    >
                      Detected:{' '}
                      {view === null
                        ? '…'
                        : (view.detectedMinecraftDir ?? 'no launcher folder found')}
                    </p>
                    <label htmlFor={folderId}>
                      Use this folder instead (leave empty for the detected one)
                    </label>
                    <div className="flex min-w-0 gap-1.5">
                      <input
                        id={folderId}
                        data-testid="settings-minecraft-folder"
                        className={`${fieldClass} min-w-0 flex-1`}
                        value={folder}
                        spellCheck={false}
                        placeholder={view?.detectedMinecraftDir ?? '/path/to/.minecraft'}
                        onChange={(event) => setFolder(event.target.value)}
                      />
                      <Button
                        className="shrink-0"
                        onClick={() =>
                          void props.browse().then((path) => {
                            if (path !== null) setFolder(path);
                          })
                        }
                      >
                        Browse…
                      </Button>
                      <Button
                        className="shrink-0"
                        onClick={() => setFolder('')}
                        disabled={folder === ''}
                      >
                        Use detected
                      </Button>
                    </div>
                    {heldBy !== null && (
                      <OverrideHint
                        instance={heldBy}
                        onSelect={props.onSelectTarget}
                        testId="settings-override-hint"
                      />
                    )}
                    <div className="flex gap-1.5">
                      <Button type="submit" disabled={busy} data-testid="settings-save">
                        Save folder
                      </Button>
                    </div>
                  </div>
                  {(props.onAddLauncherRoot !== undefined || manualRoots.length > 0) && (
                    <div className="flex min-w-0 flex-col gap-1.5" data-setting="launcher-folders">
                      <h4 className="mt-2 text-base font-semibold" data-setting-label>
                        Other launchers
                      </h4>
                      {props.onAddLauncherRoot !== undefined && (
                        <>
                          <p className="text-sm text-muted">
                            Prism Launcher and the CurseForge app are found in their usual folders.
                            Add a folder here if yours lives somewhere else, or for MultiMC and
                            PolyMC.
                          </p>
                          <div className="flex flex-wrap gap-1.5">
                            {ADD_ROOT_BUTTONS.map((entry) => (
                              <Button
                                key={entry.kind}
                                data-testid={`settings-add-${entry.kind}`}
                                disabled={busy}
                                onClick={() => void addRoot(entry.kind)}
                              >
                                {entry.label}
                              </Button>
                            ))}
                          </div>
                        </>
                      )}
                      {manualRoots.length > 0 && (
                        <ul
                          className="m-0 flex list-none flex-col gap-1 p-0"
                          aria-label="Added launcher folders"
                        >
                          {manualRoots.map((root, index) => (
                            <li
                              key={`${root.kind}:${root.path}`}
                              data-testid={`settings-root-${index}`}
                              className="flex items-center gap-1.5"
                            >
                              <span className={badgeClass}>{launcherLabel(root.kind)}</span>
                              <span className="flex min-w-0 flex-1 flex-col">
                                <span className={pathClass} title={root.path}>
                                  {root.path}
                                </span>
                                {root.found === 0 && (
                                  <span className="text-sm text-muted">
                                    No instances found in this folder.
                                  </span>
                                )}
                              </span>
                              <Button
                                data-testid={`settings-remove-root-${index}`}
                                aria-label={`Remove ${launcherLabel(root.kind)} folder ${root.path}`}
                                disabled={props.onRemoveLauncherRoot === undefined}
                                onClick={() => void removeRoot(root)}
                              >
                                Remove
                              </Button>
                            </li>
                          ))}
                        </ul>
                      )}
                    </div>
                  )}

                  {instances !== undefined && (
                    <InstanceList instances={instances} load={load} save={saveSettings} />
                  )}
                </div>

                <div {...pageProps('vanilla-assets')}>
                  <div className="flex min-w-0 flex-col gap-2" data-setting="vanilla-assets">
                    <h3 className={pageHeadingClass} data-setting-label>
                      Vanilla assets
                    </h3>
                    <p className="text-sm" role="status" data-testid="settings-status">
                      {minecraftSummary(props.mcVersion, status, jarSource)}
                    </p>
                    <p className="text-sm text-muted">
                      The preview uses models and textures from your own Minecraft client. MSM
                      copies them into its cache on this computer and never puts them into exports.
                    </p>
                    {progress !== null && (
                      <div className="flex flex-col gap-0.5">
                        <label htmlFor={progressId} className="text-sm">
                          {PHASE_LABELS[progress.phase]}
                          {progress.total > 1 ? ` (${progress.done} of ${progress.total})` : '…'}
                        </label>
                        <progress
                          id={progressId}
                          data-testid="settings-extract-progress"
                          max={Math.max(progress.total, 1)}
                          value={progress.done}
                          className="w-full"
                        />
                      </div>
                    )}
                    <div className="flex gap-1.5">
                      <Button
                        data-testid="settings-extract"
                        disabled={!canExtract}
                        onClick={() => void extract()}
                      >
                        {status?.cache != null ? 'Extract again' : 'Extract vanilla assets'}
                      </Button>
                    </div>
                  </div>
                </div>

                <div {...pageProps('updates')}>
                  <h3 className={pageHeadingClass}>Updates</h3>
                  <div className="flex items-center gap-2" data-setting="auto-update">
                    <input
                      id={autoCheckId}
                      type="checkbox"
                      data-testid="settings-auto-update"
                      checked={autoCheck}
                      disabled={view === null}
                      onChange={(event) => void saveAutoCheck(event.target.checked)}
                    />
                    <label htmlFor={autoCheckId}>Check for updates automatically</label>
                  </div>
                  <p className="text-sm text-muted">
                    The installed Windows app looks for a new release shortly after it starts and
                    downloads it in the background. It installs only when you choose Restart to
                    update. Help, Check for Updates works either way.
                  </p>

                  <div className="mt-2 flex items-center gap-2" data-setting="test-versions">
                    <input
                      id={testVersionsId}
                      type="checkbox"
                      data-testid="settings-test-versions"
                      checked={testVersions}
                      onChange={(event) =>
                        usePreferences.getState().setTestVersions(event.target.checked)
                      }
                    />
                    <label htmlFor={testVersionsId}>Tell me about test versions of Minecraft</label>
                  </div>
                  <p className="text-sm text-muted">
                    When a newer Minecraft is ready for your mod, MCSuperMods tells you. Off, it
                    tells you only about real releases; on, also about test versions, which can
                    change every week. You can always choose any version yourself.
                  </p>
                </div>

                <div {...pageProps('looks')}>
                  <section
                    className="flex flex-col gap-2"
                    data-testid="settings-looks"
                    aria-label="Looks"
                  >
                    <h3>Looks</h3>
                    <Suspense
                      fallback={
                        <p className="text-sm text-muted" data-testid="settings-looks-loading">
                          Loading…
                        </p>
                      }
                    >
                      <LooksSection />
                    </Suspense>
                    <p className="text-sm text-muted">
                      Changes at once. Plugins can bring more looks; MCSuperMods checks that their
                      text is easy to read before offering them.
                    </p>
                  </section>
                </div>

                <div {...pageProps('showcase')}>
                  <h3 className={pageHeadingClass}>Showcase</h3>
                  <div className="flex items-center gap-2" data-setting="showcase-clips">
                    <input
                      id={showcaseClipsId}
                      type="checkbox"
                      data-testid="settings-showcase-clips"
                      checked={showcaseClips}
                      onChange={(event) =>
                        usePreferences.getState().setShowcaseClips(event.target.checked)
                      }
                    />
                    <label htmlFor={showcaseClipsId}>Play showcase clips</label>
                  </div>
                  <p className="text-sm text-muted">
                    Moving pictures on Home and in New project. Off shows still pictures.
                  </p>
                </div>

                {hasMyStyle && (
                  <div {...pageProps('pictures')}>
                    <h3 className={pageHeadingClass}>Pictures</h3>
                    <Suspense
                      fallback={
                        <p className="text-sm text-muted" data-testid="settings-my-style-loading">
                          Loading…
                        </p>
                      }
                    >
                      <MyStyleSection store={props.myStyle} />
                    </Suspense>
                  </div>
                )}

                <div {...pageProps('search')}>
                  <h3 className={pageHeadingClass}>Search</h3>
                  <div className="flex items-center gap-2" data-setting="remember-searches">
                    <input
                      id={rememberSearchesId}
                      type="checkbox"
                      data-testid="settings-remember-searches"
                      checked={rememberSearches}
                      onChange={(event) => {
                        usePreferences.getState().setRememberSearches(event.target.checked);
                        setSearchesCleared(false);
                      }}
                    />
                    <label htmlFor={rememberSearchesId}>Remember my searches</label>
                  </div>
                  <p className="text-sm text-muted">
                    Your recent searches and the results you chose come first next time. They stay
                    on this computer. Off forgets them.
                  </p>
                  <div
                    className="flex flex-wrap items-center gap-1.5"
                    data-setting="clear-searches"
                  >
                    <Button
                      data-setting-label
                      data-testid="settings-clear-searches"
                      disabled={
                        searchHistory.chosen.length === 0 && searchHistory.searches.length === 0
                      }
                      onClick={() => {
                        usePreferences.getState().clearSearchHistory();
                        setSearchesCleared(true);
                      }}
                    >
                      Clear my searches
                    </Button>
                    {searchesCleared && (
                      <span
                        className="text-sm"
                        role="status"
                        data-testid="settings-searches-cleared"
                      >
                        Your searches are forgotten.
                      </span>
                    )}
                  </div>
                </div>

                {props.worldBackups !== undefined && (
                  <div {...pageProps('world-backups')}>
                    <WorldBackupsSection
                      backups={props.worldBackups}
                      load={load}
                      save={saveSettings}
                    />
                  </div>
                )}

                {history !== undefined && (
                  <div {...pageProps('history')}>
                    <Suspense
                      fallback={
                        <p className="text-sm text-muted" data-testid="settings-history-loading">
                          Loading…
                        </p>
                      }
                    >
                      <HistorySettings
                        history={history}
                        project={openMod}
                        setEnabled={
                          props.historySession === undefined
                            ? undefined
                            : (enabled) => props.historySession?.setHistoryEnabled(enabled)
                        }
                      />
                    </Suspense>
                  </div>
                )}

                {props.ai !== undefined && (
                  <div {...pageProps('ai-helper')}>
                    <AiSettingsSection
                      ref={aiSection}
                      focusKey={props.focus === 'ai'}
                      ai={props.ai}
                      load={loadAi}
                      save={saveAi}
                      onChanged={props.onAiChanged}
                      conversationModel={props.aiConversationModel ?? null}
                    />
                  </div>
                )}

                {props.aiPictures !== undefined && (
                  <div {...pageProps('ai-pictures')}>
                    <AiPicturesSettingsSection
                      aiPictures={props.aiPictures}
                      onChanged={props.onAiPicturesChanged}
                    />
                  </div>
                )}

                {publish !== undefined && (
                  <div {...pageProps('modrinth')}>
                    <ModrinthTokenSection publish={publish} />
                  </div>
                )}

                {bedrockDev !== undefined && (
                  <div {...pageProps('bedrock')}>
                    <BedrockSettingsSection platform={bedrockDev} />
                  </div>
                )}

                <div {...pageProps('plugins')}>
                  <section
                    className="flex flex-col gap-2"
                    data-testid="settings-plugins"
                    aria-label="Plugins"
                  >
                    <h3>Plugins</h3>
                    <Suspense
                      fallback={
                        <p className="text-sm text-muted" data-testid="settings-plugins-loading">
                          Loading…
                        </p>
                      }
                    >
                      <PluginsPage
                        platform={props.pluginsPlatform}
                        registry={props.pluginRegistry}
                        states={props.plugins ?? []}
                        projectRoot={props.projectRoot ?? null}
                        onOpenFolder={props.onOpenPluginsFolder}
                      />
                    </Suspense>
                  </section>
                </div>

                {pluginPage !== undefined && (
                  // Only the page shown is drawn, so its controls are never twice in the window.
                  <div {...pageProps(pluginPage.slug)} key={pluginPage.slug}>
                    <h3 className={pageHeadingClass}>{pluginPage.label}</h3>
                    <p className="text-sm text-muted">{`From the plugin ${pluginPage.pluginName}.`}</p>
                    <Suspense
                      fallback={
                        <p
                          className="text-sm text-muted"
                          data-testid="settings-plugin-page-loading"
                        >
                          Loading…
                        </p>
                      }
                    >
                      <PluginSettingsPage
                        pluginId={pluginPage.pluginId}
                        pluginName={pluginPage.pluginName}
                        pages={[pluginPage.page]}
                        {...(props.pluginRegistry?.words === undefined
                          ? {}
                          : { words: props.pluginRegistry.words(pluginPage.pluginId) })}
                      />
                    </Suspense>
                  </div>
                )}

                {templates !== undefined && (
                  <div {...pageProps('templates')}>
                    <Suspense
                      fallback={
                        <p className="text-sm text-muted" data-testid="settings-templates-loading">
                          Loading…
                        </p>
                      }
                    >
                      <TemplatesPage platform={templates} />
                    </Suspense>
                  </div>
                )}

                {together !== undefined && (
                  <div {...pageProps('working-together')}>
                    <Suspense
                      fallback={
                        <p className="text-sm text-muted" data-testid="settings-together-loading">
                          Loading…
                        </p>
                      }
                    >
                      <WorkingTogetherPage platform={together} />
                    </Suspense>
                  </div>
                )}
              </div>
            </div>

            <div className="flex min-w-0 items-center gap-3 border-t border-border px-4 py-3">
              <div className="flex min-w-0 flex-1 flex-col gap-0.5">
                {error !== null && (
                  <p role="alert" className="whitespace-pre-line text-error">
                    {error}
                  </p>
                )}
                {notice !== null && <p className="text-sm">{notice}</p>}
              </div>
              <Dialog.Close asChild>
                <Button data-testid="settings-close">Close</Button>
              </Dialog.Close>
            </div>
          </form>
        </DialogContent>
      </Dialog.Portal>
    </DialogRoot>
  );
}
