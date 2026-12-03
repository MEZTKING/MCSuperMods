/**
 * Commands and their keys (ADR 0137 D2 `commands` and `shortcuts`): where a plugin's command
 * appears, what its `run` receives and returns, and the default keys a plugin suggests. The
 * command itself is {@link Command}, which gains these members in 1.31.0.
 *
 * @packageDocumentation
 */

import type { Changeset } from './changeset';
import type { PluginContext } from './context';

/**
 * Where a command appears; the plugin's name is shown beside it everywhere.
 *
 * - `palette`: the command palette (every command is there even when not listed).
 * - `menu:<name>`: one of the host's named menus (the names are the host's; an unknown name is
 *   dropped with a line on the plugin's card).
 * - `toolbar-more`: the toolbar's More menu.
 * - `element-menu`: the menu of an element of one of {@link Command.kinds}.
 *
 * @experimental
 */
export type CommandPlacement = 'palette' | `menu:${string}` | 'toolbar-more' | 'element-menu';

/**
 * What a command's `run` receives: the {@link PluginContext}, with
 * {@link PluginContext.selection} always set, and the element the command was run on from an
 * element's menu.
 *
 * @experimental
 */
export interface CommandContext extends PluginContext {
  /** The element whose menu the command was chosen from, for `element-menu`. */
  elementId?: string;
}

/**
 * What a command's `run` may return.
 *
 * @experimental
 */
export interface CommandResult {
  /** Changes to the open project (`project:write`), applied by ADR 0137 D5's rules. */
  changeset?: Changeset;
  /** The id of one of the plugin's own views with place `dialog`, opened for the user. */
  openView?: string;
}

/**
 * A default key for one of the plugin's own commands (ADR 0137 D2 `shortcuts`). The host owns
 * the key map: its reserved keys, the app's own keys and the user's choices win, and a clash is
 * dropped and listed on the plugin's card in Settings.
 *
 * @example
 * ```ts
 * const shortcut: ShortcutContribution = { command: 'sample.greetings.say-hello', keys: 'Mod+Shift+H' };
 * ```
 *
 * @experimental
 */
export interface ShortcutContribution {
  /** The {@link Command.id} of one of the plugin's own commands. */
  command: string;
  /**
   * The keys as `+`-joined names: modifiers first (`Mod` is Ctrl on Windows and Linux and Cmd
   * on macOS, then `Alt`, `Shift`), then one key (`A` to `Z`, `0` to `9`, `F1` to `F12` or a
   * name such as `Enter`).
   */
  keys: string;
}
