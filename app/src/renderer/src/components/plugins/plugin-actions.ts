/**
 * What Settings > Plugins and the window's drop target do with main's plugin service (B843) and
 * the running plugins (`plugins/registry.ts`, B842): the card of each plugin worked out from
 * both, its state line in plain words, and the steps of adding, turning on or off and removing
 * a plugin, each taking effect at once (ADR 0137 D7, D8, D9).
 *
 * @packageDocumentation
 */

import type { PluginPermission, Problem } from '@msm/plugin-api';
import type {
  InstalledPlugin,
  PluginChangeResult,
  PluginManifest,
  PluginsOverview,
  PluginsPlatform,
  SafeModeInfo,
  StagedPluginPackage,
} from '../../../../shared/platform';
import type { ExternalPluginState } from '../../plugins/external-plugins';
import type { DeniedCall } from '../../plugins/host-services/permissions';
import type { PluginWords } from '../../plugins/text';

/** What the page needs of the running plugins (`PluginRegistry`). */
export interface PluginRegistryLike {
  /** Starts one plugin; a running one is left as it is. */
  load(pluginId: string): Promise<unknown>;
  /** Stops one plugin for this run. */
  unload(pluginId: string): Promise<void>;
  /** Stops one plugin and starts it again. */
  reload(pluginId: string): Promise<unknown>;
  /** Starts every plugin that may run and is not running. */
  loadAll(): Promise<void>;
  /** Follows the plugins off for the open mod again (`force`: even when the mod is the same). */
  setProject(root: string | null, force?: boolean): Promise<void>;
  /** The calls the plugin made without its permission. */
  permissionLog(pluginId: string): { readonly recent: readonly DeniedCall[] } | undefined;
  /** The running plugins' Settings pages (B849); absent: no plugin's settings are shown. */
  appPoints?(point: 'settingsPages'): readonly {
    pluginId: string;
    entry: { data: Readonly<Record<string, unknown>> };
  }[];
  /** A plugin's own words (B849). */
  words?(pluginId: string): PluginWords;
}

/** The badge of a card (the e2e reads its words). */
export type PluginBadge = 'Loaded' | 'Starting' | 'Off' | 'Refused' | 'Failed';

/** Everything one card shows. */
export interface PluginCardModel {
  id: string;
  name: string;
  /** The manifest from main, or from the running plugin; `null` when unusable. */
  manifest: PluginManifest | null;
  /** Main's record (switches, grants, where it came from); absent without main's state. */
  installed?: InstalledPlugin;
  /** The running plugin's state; absent while it has not started. */
  running?: ExternalPluginState;
}

/** Joins main's overview and the running plugins' states by id, in main's order. */
export function cardModels(
  overview: PluginsOverview | null,
  states: readonly ExternalPluginState[],
): PluginCardModel[] {
  const byId = new Map(states.map((state) => [state.id, state]));
  if (overview === null) {
    return states.map((state) => ({
      id: state.id,
      name: state.name,
      manifest: null,
      running: state,
    }));
  }
  return overview.plugins.map((installed) => {
    const running = byId.get(installed.id);
    return {
      id: installed.id,
      name: installed.manifest?.name ?? running?.name ?? installed.folder,
      manifest: installed.manifest,
      installed,
      ...(running === undefined ? {} : { running }),
    };
  });
}

const has = (problems: readonly Problem[] | undefined, code: string): boolean =>
  (problems ?? []).some((problem) => problem.code === code);

/** Whether the plugin needs a newer MCSuperMods (its plugin API range excludes this one). */
export function needsNewer(model: PluginCardModel): boolean {
  return (
    has(model.running?.problems, 'plugin.api-incompatible') ||
    has(model.installed?.problems, 'plugin.api-incompatible')
  );
}

/** Whether the user's own switch for the plugin is on (not counting all off or safe mode). */
export function switchedOn(model: PluginCardModel): boolean {
  return model.installed?.status !== 'off';
}

/** Whether the plugin is off for the mod in `root`. */
export function offForMod(model: PluginCardModel, root: string | null): boolean {
  return root !== null && (model.installed?.offForProjects.includes(root) ?? false);
}

/** The words of the badge. */
export function pluginBadge(model: PluginCardModel, root: string | null): PluginBadge {
  const status = model.installed?.status;
  if (status === 'changed' || status === 'invalid' || status === 'missing') return 'Refused';
  if (status !== undefined && status !== 'on') return 'Off';
  const running = model.running;
  if (running?.state === 'loaded') return 'Loaded';
  if (running?.state === 'refused' || needsNewer(model)) return 'Refused';
  if (running?.stopped?.reason === 'off' || offForMod(model, root)) return 'Off';
  if (running?.state === 'failed') return 'Failed';
  return 'Starting';
}

/** A state line: what the card says about the plugin, and whether it is a problem. */
export interface StateLine {
  text: string;
  tone: 'info' | 'problem';
  /** The line offers "Turn it back on" (the plugin stopped by itself in this run). */
  again?: boolean;
}

/** The state line of a card in plain words (ADR 0137 D8), or `null` for a plugin that is on. */
export function stateLine(
  model: PluginCardModel,
  root: string | null,
  safeMode: SafeModeInfo | null = null,
): StateLine | null {
  switch (model.installed?.status) {
    case 'changed':
      return {
        text: 'This plugin changed since you added it, so it stays off. Add it again from its file to use it.',
        tone: 'problem',
      };
    case 'invalid':
      return needsNewer(model)
        ? { text: 'This plugin needs a newer MCSuperMods.', tone: 'problem' }
        : {
            text: 'Something in this plugin is not right, so it cannot start. More options says what.',
            tone: 'problem',
          };
    case 'missing':
      return {
        text: 'Its files are gone. Remove it, or add it again from its file.',
        tone: 'problem',
      };
    case 'recalled':
      return {
        text: `MCSuperMods turned this version off: ${
          model.installed?.recall?.reason ?? 'it was recalled.'
        } Nothing was removed. Update it, or go back to the version before, when one is offered.`,
        tone: 'problem',
      };
    case 'safe-mode':
      return {
        text:
          safeMode?.reason === 'flag'
            ? 'Off: MCSuperMods was started with plugins off.'
            : 'Off: MCSuperMods could not start twice in a row with plugins on.',
        tone: 'info',
      };
    case 'off-for-this-run':
      return {
        text: 'Off for now: MCSuperMods had to start its window again. It comes back on the next time you start MCSuperMods.',
        tone: 'info',
      };
    case 'all-off':
      return { text: 'Off: all plugins are off.', tone: 'info' };
    case 'off':
      return { text: 'Off. Turn it on to use it.', tone: 'info' };
    default:
      break;
  }
  if (needsNewer(model)) return { text: 'This plugin needs a newer MCSuperMods.', tone: 'problem' };
  if (offForMod(model, root)) return { text: 'Off for this mod.', tone: 'info' };
  const running = model.running;
  if (running === undefined) return null;
  if (running.state === 'refused') {
    return {
      text: 'MCSuperMods did not start this plugin. More options says why.',
      tone: 'problem',
    };
  }
  switch (running.stopped?.reason) {
    case 'crashed':
      return {
        text: 'This plugin stopped working, so it is off for now.',
        tone: 'problem',
        again: true,
      };
    case 'timeout':
      return {
        text: 'This plugin took too long to answer, so it is off for now.',
        tone: 'problem',
        again: true,
      };
    case 'busy':
      return {
        text: 'This plugin was busy for too long, so it is off for now.',
        tone: 'problem',
        again: true,
      };
    case 'off':
      return { text: 'Off for now.', tone: 'info', again: true };
    default:
      break;
  }
  if (running.state === 'failed') {
    return {
      text: 'This plugin could not start. More options says why.',
      tone: 'problem',
      again: true,
    };
  }
  return null;
}

/** The permissions a card lists under "What it may do": what was granted, else none. */
export function grantedOf(model: PluginCardModel): PluginPermission[] {
  return model.installed?.granted ?? [];
}

/** The permissions the manifest asks for (version 2 only). */
export function askedOf(manifest: PluginManifest | null): PluginPermission[] {
  return manifest?.manifestVersion === 2 ? [...(manifest.permissions ?? [])] : [];
}

/** The service's calls this page uses, all present (older doubles may lack some). */
export type FullPluginsPlatform = Required<
  Pick<
    PluginsPlatform,
    | 'state'
    | 'pickPackage'
    | 'stagePackage'
    | 'discardStaged'
    | 'install'
    | 'remove'
    | 'setEnabled'
    | 'setAllOff'
    | 'setOffForProject'
    | 'leaveSafeMode'
  >
> &
  Pick<PluginsPlatform, 'openFolder' | 'pathForFile' | 'safeMode'>;

/** Whether main offers everything Settings > Plugins needs (B843). */
export function isFullPlatform(
  platform: PluginsPlatform | undefined,
): platform is PluginsPlatform & FullPluginsPlatform {
  return (
    platform !== undefined &&
    platform.state !== undefined &&
    platform.pickPackage !== undefined &&
    platform.stagePackage !== undefined &&
    platform.discardStaged !== undefined &&
    platform.install !== undefined &&
    platform.remove !== undefined &&
    platform.setEnabled !== undefined &&
    platform.setAllOff !== undefined &&
    platform.setOffForProject !== undefined &&
    platform.leaveSafeMode !== undefined
  );
}

/**
 * Adds a checked package (the user said **Add it**) and starts it at once: a new plugin is
 * loaded, an update stops the version before and starts the new one.
 */
export async function installStaged(
  platform: Pick<FullPluginsPlatform, 'install'>,
  registry: PluginRegistryLike | undefined,
  staged: StagedPluginPackage,
): Promise<PluginChangeResult> {
  const result = await platform.install(staged.stageId);
  if (result.ok && registry !== undefined) {
    if (staged.replaces === null) await registry.load(result.id);
    else await registry.reload(result.id);
  }
  return result;
}

/**
 * Goes back to the version before the last update (B858): main puts back its files, its lock
 * entry and its grants, and the plugin starts again as that version.
 */
export async function goBackPlugin(
  platform: Required<Pick<PluginsPlatform, 'restorePrevious'>>,
  registry: PluginRegistryLike | undefined,
  model: PluginCardModel,
): Promise<PluginChangeResult> {
  await registry?.unload(model.id);
  const result = await platform.restorePrevious(model.id);
  await registry?.load(model.id);
  return result;
}

/**
 * Turns off the running plugins whose version the catalogue recalled (ADR 0137 D8; B858): the
 * daily look for updates reads the index, main's state marks them `recalled`, and they stop at
 * once. Nothing is removed. Resolves with the ids stopped.
 */
export async function stopRecalled(
  platform: Pick<PluginsPlatform, 'catalogue' | 'state'>,
  registry: Pick<PluginRegistryLike, 'unload'> | undefined,
  running: readonly { id: string; state: string }[],
): Promise<string[]> {
  if (platform.catalogue === undefined || platform.state === undefined) return [];
  await platform.catalogue('auto');
  const overview = await platform.state();
  const stopped: string[] = [];
  for (const plugin of overview.plugins) {
    if (plugin.status !== 'recalled') continue;
    if (!running.some((state) => state.id === plugin.id && state.state === 'loaded')) continue;
    await registry?.unload(plugin.id);
    stopped.push(plugin.id);
  }
  return stopped;
}

/** Turns one plugin on or off, at once. */
export async function setPluginOn(
  platform: Pick<FullPluginsPlatform, 'setEnabled'>,
  registry: PluginRegistryLike | undefined,
  model: PluginCardModel,
  on: boolean,
  root: string | null,
): Promise<PluginsOverview> {
  if (!on) await registry?.unload(model.id);
  const overview = await platform.setEnabled(model.id, on);
  if (on && !offForMod(model, root)) await registry?.load(model.id);
  return overview;
}

/** Turns one plugin off for the open mod, or back on for it, at once. */
export async function setPluginOffForMod(
  platform: Pick<FullPluginsPlatform, 'setOffForProject'>,
  registry: PluginRegistryLike | undefined,
  model: PluginCardModel,
  root: string,
  off: boolean,
): Promise<PluginsOverview> {
  const overview = await platform.setOffForProject(model.id, root, off);
  await registry?.setProject(root, true);
  return overview;
}

/** All plugins off, or back on, at once. */
export async function setAllPluginsOff(
  platform: Pick<FullPluginsPlatform, 'setAllOff'>,
  registry: PluginRegistryLike | undefined,
  running: readonly ExternalPluginState[],
  off: boolean,
): Promise<PluginsOverview> {
  if (off) {
    for (const state of running) if (state.state === 'loaded') await registry?.unload(state.id);
  }
  const overview = await platform.setAllOff(off);
  if (!off) await registry?.loadAll();
  return overview;
}

/** Turns the plugins back on after a start with them off (safe mode), at once. */
export async function leaveSafeMode(
  platform: Pick<FullPluginsPlatform, 'leaveSafeMode'>,
  registry: PluginRegistryLike | undefined,
): Promise<SafeModeInfo> {
  const info = await platform.leaveSafeMode();
  if (!info.on) await registry?.loadAll();
  return info;
}

/**
 * Removes a plugin: it stops, its files go, and (when asked) what it kept on this computer is
 * forgotten. Things made with it stay in the mods; they cannot be used until it is added again.
 */
export async function removePlugin(
  platform: Pick<FullPluginsPlatform, 'remove'>,
  registry: PluginRegistryLike | undefined,
  model: PluginCardModel,
  forget?: (pluginId: string) => Promise<void>,
): Promise<PluginChangeResult> {
  await registry?.unload(model.id);
  const result = await platform.remove(model.id);
  if (result.ok && forget !== undefined) await forget(model.id);
  return result;
}

/** Whether a dropped file is a plugin package (`.msmplugin`). */
export function isPluginPackage(file: { name: string }): boolean {
  return /\.msmplugin$/i.test(file.name);
}
