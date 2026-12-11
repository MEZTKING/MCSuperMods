/**
 * Plugin commands (ADR 0137 D2 `commands` and `shortcuts`, D5, D7, D14; B846): the commands of
 * the running third-party plugins, where each one appears (the palette, the host's named menus,
 * the toolbar's More menu, an element's menu), the keys they get, and running one.
 *
 * - **Collecting** ({@link collectPluginCommands}) reads the registry's `commands` and
 *   `shortcuts` app points: at most {@link APP_PLUGIN_LIMITS}`.commandsPerPlugin` commands a
 *   plugin, every one in the palette, a menu name the host does not have dropped. A shortcut is
 *   given only when the app does not use the keys itself, they are not reserved
 *   (`shortcuts.ts`), the user did not choose them for something else and no plugin before it
 *   took them; a clash is dropped and said as a note, which Settings > Plugins lists on the
 *   plugin's card.
 * - **Running** ({@link PluginCommandRunner}) sends `command` with a fresh user action token,
 *   gives it {@link APP_PLUGIN_DEADLINES_MS}`.command` of the plugin's time, shows "Working…
 *   Stop" after {@link APP_PLUGIN_DEADLINES_MS}`.commandStopShown`, and on the deadline or Stop
 *   drops the request without stopping the plugin (a plugin that is really busy is stopped by
 *   the idle heartbeat). A returned changeset goes to one named seam,
 *   {@link PluginCommandRunnerOptions.applyChangeset}: checked whole, shown first in the review
 *   sheet when ADR 0137 D5 says so, and applied as one undo step (B847,
 *   `changeset/plugin-changeset.ts`).
 *
 * Pure but for the runner's timers; no React, no DOM.
 *
 * @packageDocumentation
 */

import type { ResourceLocation } from '@msm/core';
import {
  APP_PLUGIN_DEADLINES_MS,
  APP_PLUGIN_LIMITS,
  type CallContextData,
  type Changeset,
} from '@msm/plugin-api';
import {
  applyPluginChange,
  isChangesetShape,
  type PluginChangeHost,
  type PluginChangeMessage,
  pluginChangeItems as planPluginChangeItems,
} from '../changeset/plugin-changeset';
import { keysLabel, normaliseKeys, shortcutRefusal } from '../shortcuts';

// Collecting ---------------------------------------------------------------------------------

/**
 * The host's named menus a command may name as `menu:<name>`, with their words: `help` is the
 * toolbar's Help menu, `export` More > Export (after the app's own exports).
 */
export const PLUGIN_MENUS = Object.freeze({ help: 'Help', export: 'Export' } as const);

/** A named menu of {@link PLUGIN_MENUS}. */
export type PluginMenuName = keyof typeof PLUGIN_MENUS;

/** One app point entry as the registry lists it (`registry.appPoints(point)`). */
export interface PluginPointEntry {
  readonly pluginId: string;
  readonly entry: { readonly data: Readonly<Record<string, unknown>> };
}

/** One plugin command as the app shows it. */
export interface PluginCommand {
  readonly pluginId: string;
  /** The plugin's name, shown beside the command everywhere (ADR 0137 D14). */
  readonly pluginName: string;
  readonly id: string;
  readonly title: string;
  /** One plain sentence, for the search. */
  readonly description?: string;
  /** More words the search finds it by. */
  readonly words: readonly string[];
  /** The host's named menus it is in. */
  readonly menus: readonly PluginMenuName[];
  /** In the toolbar's More menu. */
  readonly toolbarMore: boolean;
  /** The kinds whose elements' menus show it (empty: in no element's menu). */
  readonly elementKinds: readonly string[];
  /** Its keys as `shortcuts.ts` writes them (`Mod+Shift+H`), when it got them. */
  readonly keys?: string;
}

/** Something of a plugin's commands the app left out, for the plugin's card. */
export interface PluginCommandNote {
  readonly pluginId: string;
  /** A `plugin.*` problem code (More options shows it). */
  readonly code: string;
  /** What was left out and why, in plain words. */
  readonly message: string;
}

/** What {@link collectPluginCommands} reads. */
export interface PluginCommandsInput {
  /** `registry.appPoints('commands')`. */
  readonly commands: readonly PluginPointEntry[];
  /** `registry.appPoints('shortcuts')`. */
  readonly shortcuts: readonly PluginPointEntry[];
  /** The plugins' names by id. */
  readonly names: ReadonlyMap<string, string>;
  /**
   * Keys the user chose for something, with what (they win over a plugin's). There is no screen
   * to choose keys yet, so the app passes none.
   */
  readonly userKeys?: Readonly<Record<string, string>>;
  /** `Ctrl` or `Cmd`, for the notes. */
  readonly modKey?: string;
}

/** What {@link collectPluginCommands} gives. */
export interface PluginCommandList {
  readonly commands: readonly PluginCommand[];
  readonly notes: readonly PluginCommandNote[];
}

const stringOf = (value: unknown): string | undefined =>
  typeof value === 'string' && value.trim() !== '' ? value : undefined;

const stringsOf = (value: unknown): string[] =>
  Array.isArray(value) ? value.filter((item): item is string => typeof item === 'string') : [];

/** The commands of the running plugins and what was left out of them. */
export function collectPluginCommands(input: PluginCommandsInput): PluginCommandList {
  const modKey = input.modKey ?? 'Ctrl';
  const notes: PluginCommandNote[] = [];
  const note = (pluginId: string, code: string, message: string): void => {
    notes.push({ pluginId, code, message });
  };
  const nameOf = (pluginId: string): string => input.names.get(pluginId) ?? pluginId;
  const counts = new Map<string, number>();
  const seen = new Set<string>();
  const out: PluginCommand[] = [];
  for (const { pluginId, entry } of input.commands) {
    const data = entry.data;
    const id = stringOf(data.id);
    const title = stringOf(data.title);
    if (id === undefined || title === undefined || seen.has(id)) continue;
    const count = (counts.get(pluginId) ?? 0) + 1;
    counts.set(pluginId, count);
    if (count > APP_PLUGIN_LIMITS.commandsPerPlugin) {
      if (count === APP_PLUGIN_LIMITS.commandsPerPlugin + 1) {
        note(
          pluginId,
          'plugin.too-large',
          `It has more than ${APP_PLUGIN_LIMITS.commandsPerPlugin} commands; only the first ${APP_PLUGIN_LIMITS.commandsPerPlugin} are shown.`,
        );
      }
      continue;
    }
    seen.add(id);
    const menus: PluginMenuName[] = [];
    let toolbarMore = false;
    let elementMenu = false;
    for (const placement of stringsOf(data.placement)) {
      if (placement === 'palette') continue;
      if (placement === 'toolbar-more') toolbarMore = true;
      else if (placement === 'element-menu') elementMenu = true;
      else if (placement.startsWith('menu:')) {
        const menu = placement.slice('menu:'.length);
        if (Object.hasOwn(PLUGIN_MENUS, menu)) {
          if (!menus.includes(menu as PluginMenuName)) menus.push(menu as PluginMenuName);
        } else {
          note(
            pluginId,
            'plugin.capability-unsupported',
            `Its command ${title} asks for a menu called ${menu}, which MCSuperMods does not have; it is in the command palette.`,
          );
        }
      } else {
        note(
          pluginId,
          'plugin.capability-unsupported',
          `Its command ${title} asks for a place called ${placement}, which MCSuperMods does not have; it is in the command palette.`,
        );
      }
    }
    const description = stringOf(data.description);
    out.push({
      pluginId,
      pluginName: nameOf(pluginId),
      id,
      title,
      ...(description === undefined ? {} : { description }),
      words: stringsOf(data.words),
      menus,
      toolbarMore,
      elementKinds: elementMenu ? stringsOf(data.kinds) : [],
    });
  }
  // Keys: the app's own, the reserved ones and the user's choices win; then folder order.
  const byId = new Map(out.map((command, index) => [command.id, index]));
  const taken = new Map<string, string>();
  const keysOf = new Map<string, string>();
  for (const { pluginId, entry } of input.shortcuts) {
    const commandId = stringOf(entry.data.command);
    const written = stringOf(entry.data.keys);
    if (commandId === undefined || written === undefined) continue;
    const index = byId.get(commandId);
    const command = index === undefined ? undefined : out[index];
    if (command === undefined || command.pluginId !== pluginId) {
      note(
        pluginId,
        'plugin.refused',
        `It asks for ${written} for a command it does not have (${commandId}); no key is given.`,
      );
      continue;
    }
    if (keysOf.has(commandId)) continue;
    const keys = normaliseKeys(written);
    if (keys === null) {
      note(
        pluginId,
        'plugin.refused',
        `Its command ${command.title} asks for ${written}, which are not keys MCSuperMods knows; it has no key.`,
      );
      continue;
    }
    const shown = keysLabel(keys, modKey);
    const refusal = shortcutRefusal(keys);
    const user = input.userKeys?.[keys];
    const other = taken.get(keys);
    const reason =
      refusal ??
      (user === undefined ? undefined : `you chose it for ${user}`) ??
      (other === undefined ? undefined : `${other} has it already`);
    if (reason !== undefined) {
      note(
        pluginId,
        'plugin.refused',
        `Its command ${command.title} asks for ${shown}, but ${reason}; it has no key.`,
      );
      continue;
    }
    taken.set(keys, command.pluginName);
    keysOf.set(commandId, keys);
  }
  const commands = out.map((command) => {
    const keys = keysOf.get(command.id);
    return keys === undefined ? command : { ...command, keys };
  });
  return { commands, notes };
}

/** The commands an element's menu shows: those naming its kind. */
export function elementMenuCommands(
  commands: readonly PluginCommand[],
  kind: string,
): PluginCommand[] {
  return commands.filter((command) => command.elementKinds.includes(kind));
}

/** The command of a key press (as `keysOfEvent` writes it), or `undefined`. */
export function commandForKeys(
  commands: readonly PluginCommand[],
  keys: string | null,
): PluginCommand | undefined {
  if (keys === null) return undefined;
  return commands.find((command) => command.keys === keys);
}

// The changeset seam (ADR 0137 D5; B847) -----------------------------------------------------

export type { PluginChangeItems } from '../changeset/plugin-changeset';

/**
 * A plugin's changeset as the session's changeset items, refused whole when a change does not
 * fit (`changeset/plugin-changeset.ts`).
 */
export const pluginChangeItems = planPluginChangeItems;

/** What {@link applyPluginChangeset} needs of the session (and the review sheet). */
export type PluginChangesetSession = PluginChangeHost;

/**
 * The seam's body (B847): the changeset checked whole against the mod, shown first in the
 * review sheet by ADR 0137 D5's rule, and applied as one undo step named "<plugin>: <title>"
 * with an Undo toast; or refused whole. The host already refused a changeset without
 * `project:write` or a user action; `mayWrite` is checked again here.
 *
 * @param mayWrite - Whether the user granted the plugin `project:write`.
 */
export async function applyPluginChangeset(
  session: PluginChangesetSession,
  request: PluginChangesetRequest,
  mayWrite: boolean,
): Promise<PluginCommandMessage> {
  const { command, changeset } = request;
  const name = command.pluginName;
  if (!mayWrite) {
    return {
      kind: 'error',
      text: `${name} wanted to change your mod, but it was not allowed to when it was added. Nothing was changed.`,
    };
  }
  return applyPluginChange(session, {
    pluginId: command.pluginId,
    pluginName: name,
    changeset,
    openElementId: request.openElementId,
    openElementKind: request.openElementKind,
  });
}

/** Whether `value` looks like a {@link Changeset} (the worker's answer is only cloneable data). */
export const isChangeset = isChangesetShape;

// Running ------------------------------------------------------------------------------------

/** What the runner needs of the registry (`PluginRegistry`). */
export interface PluginCommandCaller {
  callApp(
    pluginId: string,
    method: 'command',
    args: [commandId: string, context: CallContextData],
    options: { hooks?: { signal?: AbortSignal; keepOnDeadline?: boolean }; deadlineMs?: number },
  ): Promise<unknown>;
  /** A fresh user action token. */
  userAction(): string;
}

/** A changeset a command returned, for the seam. */
export interface PluginChangesetRequest {
  readonly command: PluginCommand;
  readonly changeset: Changeset;
  /** The thing that was open, or the element of the menu the command came from (D5's rule). */
  readonly openElementId?: ResourceLocation | undefined;
  /** Its kind, when another thing shares its id (ADR 0156 D7). */
  readonly openElementKind?: string | undefined;
}

/** The runner's words after a command, for the app's message line (`undo`: offer Undo). */
export type PluginCommandMessage = PluginChangeMessage;

/** Options of {@link PluginCommandRunner}. */
export interface PluginCommandRunnerOptions {
  readonly caller: PluginCommandCaller;
  /**
   * The context's data for a run: the target's facts, the plugin's settings, the language and
   * the selection; `null` when no command can run now (nothing to run it on).
   */
  context(command: PluginCommand): Omit<CallContextData, 'action' | 'elementId'> | null;
  /**
   * **The changeset seam** (ADR 0137 D5; B847: the review sheet and the Undo toast). Takes the changeset a
   * command returned as the answer to the user's action, after the runner checked its shape;
   * resolves with the words to show. Rejects (or resolves with an error message) when it is
   * refused; nothing is changed then.
   */
  applyChangeset(request: PluginChangesetRequest): Promise<PluginCommandMessage>;
  /** Shows the runner's words. */
  say(message: PluginCommandMessage): void;
  /**
   * Opens one of the plugin's views a command named (`CommandResult.openView`, B852): a dialog
   * or a right-dock panel. Resolves with the words to say when nothing was opened, `null` when
   * it was. Called only for a command the user ran, whose answer the host let through (a command
   * answering no user action may not open anything). Without it the runner says the window
   * cannot be shown.
   */
  openView?(
    command: PluginCommand,
    viewId: string,
  ): PluginCommandMessage | null | Promise<PluginCommandMessage | null>;
  /** The plugin's time a command has (default {@link APP_PLUGIN_DEADLINES_MS}`.command`). */
  readonly deadlineMs?: number;
  /** When "Working… Stop" shows (default {@link APP_PLUGIN_DEADLINES_MS}`.commandStopShown`). */
  readonly stopShownMs?: number;
}

/** The command running now. */
export interface RunningPluginCommand {
  readonly command: PluginCommand;
  /** Whether "Working… Stop" shows (after one second). */
  readonly showStop: boolean;
  /** Stops it; the plugin stays on. */
  stop(): void;
}

/** How a run ended. */
export type PluginCommandOutcome =
  | 'done'
  | 'changed'
  | 'stopped'
  | 'too-slow'
  | 'failed'
  | 'refused'
  | 'busy';

/**
 * Runs plugin commands one at a time: a user action token, the deadline, "Working… Stop", the
 * changeset seam and the words after. Subscribe to follow {@link running}.
 */
export class PluginCommandRunner {
  readonly #options: PluginCommandRunnerOptions;
  readonly #listeners = new Set<() => void>();
  #running: RunningPluginCommand | null = null;

  constructor(options: PluginCommandRunnerOptions) {
    this.#options = options;
  }

  /** The command running now, or `null`. */
  get running(): RunningPluginCommand | null {
    return this.#running;
  }

  subscribe(listener: () => void): () => void {
    this.#listeners.add(listener);
    return () => {
      this.#listeners.delete(listener);
    };
  }

  #set(next: RunningPluginCommand | null): void {
    this.#running = next;
    for (const listener of this.#listeners) listener();
  }

  /**
   * Runs `command` as the answer to a user action; `elementId` when it was chosen from that
   * element's menu, with `elementKind` when another thing shares its id (ADR 0156 D7). Never
   * rejects.
   */
  async run(
    command: PluginCommand,
    elementId?: ResourceLocation,
    elementKind?: string,
  ): Promise<PluginCommandOutcome> {
    const options = this.#options;
    const name = `${command.pluginName}: ${command.title}`;
    if (this.#running !== null) {
      options.say({
        kind: 'error',
        text: `${this.#running.command.title} is still working. Wait for it or stop it first.`,
      });
      return 'busy';
    }
    const data = options.context(command);
    if (data === null) {
      options.say({ kind: 'error', text: `${name} cannot run now. Open a mod first.` });
      return 'refused';
    }
    const abort = new AbortController();
    let stoppedByUser = false;
    const stop = (): void => {
      stoppedByUser = true;
      abort.abort();
    };
    this.#set({ command, showStop: false, stop });
    const timer = setTimeout(() => {
      if (this.#running?.command === command) this.#set({ command, showStop: true, stop });
    }, options.stopShownMs ?? APP_PLUGIN_DEADLINES_MS.commandStopShown);
    const deadlineMs = options.deadlineMs ?? APP_PLUGIN_DEADLINES_MS.command;
    const context: CallContextData = {
      ...data,
      action: options.caller.userAction(),
      ...(elementId === undefined ? {} : { elementId }),
    };
    let answer: unknown;
    try {
      answer = await options.caller.callApp(command.pluginId, 'command', [command.id, context], {
        hooks: { signal: abort.signal, keepOnDeadline: true },
        deadlineMs,
      });
    } catch (error) {
      const code = (error as { code?: unknown }).code;
      if (stoppedByUser) {
        options.say({
          kind: 'info',
          text: `${name} was stopped. ${command.pluginName} is still on.`,
        });
        return this.#end(timer, 'stopped');
      }
      if (code === 'plugin.timeout') {
        options.say({
          kind: 'error',
          text: `${name} took longer than ${Math.round(deadlineMs / 1000)} seconds and was stopped. ${command.pluginName} is still on.`,
        });
        return this.#end(timer, 'too-slow');
      }
      const message = error instanceof Error ? error.message : String(error);
      options.say({ kind: 'error', text: `${name} did not work. ${message}` });
      return this.#end(timer, 'failed');
    }
    clearTimeout(timer);
    const result =
      typeof answer === 'object' && answer !== null
        ? (answer as { changeset?: unknown; openView?: unknown })
        : {};
    if (result.changeset !== undefined) {
      if (!isChangeset(result.changeset)) {
        options.say({ kind: 'error', text: `${name} gave back a change MCSuperMods cannot read.` });
        return this.#end(timer, 'refused');
      }
      try {
        const words = await options.applyChangeset({
          command,
          changeset: result.changeset,
          openElementId: elementId ?? data.selection?.openElementId,
          openElementKind: elementId === undefined ? data.selection?.openElementKind : elementKind,
        });
        options.say(words);
        return this.#end(timer, words.kind === 'error' ? 'refused' : 'changed');
      } catch (error) {
        const message = error instanceof Error ? error.message : String(error);
        options.say({ kind: 'error', text: `${name} could not change your mod. ${message}` });
        return this.#end(timer, 'refused');
      }
    }
    if (typeof result.openView === 'string') {
      const words =
        options.openView === undefined
          ? {
              kind: 'info' as const,
              text: `${name} wants to open a window of its own, which this version cannot show yet.`,
            }
          : await options.openView(command, result.openView);
      if (words !== null) {
        options.say(words);
        return this.#end(timer, 'refused');
      }
    }
    return this.#end(timer, 'done');
  }

  #end(timer: ReturnType<typeof setTimeout>, outcome: PluginCommandOutcome): PluginCommandOutcome {
    clearTimeout(timer);
    this.#set(null);
    return outcome;
  }
}
