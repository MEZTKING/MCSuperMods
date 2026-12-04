/**
 * A practice player's pick in a dialog (B745, ADR 0132 D10; the spike's K28): the dialog's
 * buttons and inputs read as the game sends them, the value picked filled into a button's
 * template (`minecraft:dynamic/run_command`, `$(<key>)` for each input) or a button's own command
 * (`minecraft:run_command`), and the line the client would send. A player may run only the
 * commands every player may (`/trigger` above all: K28 saw `/function` and `/dialog` refused), so
 * any other command is refused here as the server refuses it.
 *
 * Pure.
 */

import type { Json, JsonObject } from '@msm/plugin-api';

/** The commands a player without operator rights may run (the ones a dialog button can use). */
export const PLAYER_COMMANDS: readonly string[] = Object.freeze([
  'trigger',
  'me',
  'msg',
  'tell',
  'w',
  'teammsg',
  'tm',
  'list',
  'help',
  'random',
]);

/** One button of a dialog. */
export interface DialogButton {
  /** Its label in words. */
  readonly label: string;
  /** Its click action. */
  readonly action: JsonObject | undefined;
}

/** What a pick comes to: the line the player sends, or why there is none. */
export type DialogPick =
  | { readonly ok: true; readonly line: string; readonly label: string; readonly value?: string }
  | { readonly ok: false; readonly why: string };

const isRecord = (value: Json | undefined): value is JsonObject =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

/** A text component's own words (no scores: a dialog shows them unfilled, K28). */
export function plainText(value: Json | undefined): string {
  if (typeof value === 'string') return value;
  if (typeof value === 'number' || typeof value === 'boolean') return String(value);
  if (Array.isArray(value)) return value.map(plainText).join('');
  if (!isRecord(value)) return '';
  const own =
    typeof value.text === 'string'
      ? value.text
      : typeof value.translate === 'string'
        ? value.translate
        : '';
  const extra = Array.isArray(value.extra) ? value.extra.map(plainText).join('') : '';
  return own + extra;
}

/** A dialog's buttons in order: a list's `actions`, a notice's `action`, `yes` and `no`. */
export function dialogButtons(dialog: JsonObject): DialogButton[] {
  const button = (value: Json | undefined): DialogButton[] =>
    isRecord(value)
      ? [
          {
            label: plainText(value.label),
            action: isRecord(value.action) ? value.action : undefined,
          },
        ]
      : [];
  const list = Array.isArray(dialog.actions) ? dialog.actions.flatMap(button) : [];
  return [...list, ...button(dialog.action), ...button(dialog.yes), ...button(dialog.no)];
}

/** The value an input takes when the player leaves it as it is. */
function initialOf(input: JsonObject): string {
  const type = String(input.type ?? '').replace(/^minecraft:/, '');
  if (type === 'single_option' && Array.isArray(input.options)) {
    const options = input.options.map((one) => (isRecord(one) ? one : { id: one }));
    const picked = options.find((one) => one.initial === true) ?? options[0];
    return picked === undefined ? '' : String(picked.id ?? '');
  }
  if (type === 'boolean') return String(input.initial === true);
  if (type === 'number_range') {
    return String(input.initial ?? input.start ?? 0);
  }
  return typeof input.initial === 'string' ? input.initial : '';
}

/** Whether `value` is one the input takes (an option's id, a number in range, a boolean). */
function takes(input: JsonObject, value: string): boolean {
  const type = String(input.type ?? '').replace(/^minecraft:/, '');
  if (type === 'single_option' && Array.isArray(input.options)) {
    return input.options.some((one) => String(isRecord(one) ? one.id : one) === value);
  }
  if (type === 'boolean') return value === 'true' || value === 'false';
  if (type === 'number_range') {
    const n = Number(value);
    const start = typeof input.start === 'number' ? input.start : Number.NEGATIVE_INFINITY;
    const end = typeof input.end === 'number' ? input.end : Number.POSITIVE_INFINITY;
    return Number.isFinite(n) && n >= Math.min(start, end) && n <= Math.max(start, end);
  }
  return true;
}

/**
 * The line a pick sends: `choice` goes into the dialog's first input (the others keep their
 * starting values), and `button` (an index or a label; the first that runs a command when absent)
 * is pressed.
 */
export function pickInDialog(
  dialog: JsonObject,
  choice: string | number | undefined,
  button?: number | string,
): DialogPick {
  const buttons = dialogButtons(dialog);
  const runs = (one: DialogButton): boolean => {
    const type = String(one.action?.type ?? '').replace(/^minecraft:/, '');
    return type === 'run_command' || type === 'dynamic/run_command';
  };
  const pressed =
    typeof button === 'number'
      ? buttons[button]
      : typeof button === 'string'
        ? buttons.find((one) => one.label === button)
        : (buttons.find(runs) ??
          (choice === undefined ? undefined : buttons.find((one) => one.label === String(choice))));
  if (pressed === undefined) return { ok: false, why: 'The dialog has no such button.' };
  const inputs = Array.isArray(dialog.inputs) ? dialog.inputs.filter(isRecord) : [];
  const values = new Map<string, string>();
  inputs.forEach((input, at) => {
    if (typeof input.key !== 'string') return;
    values.set(input.key, at === 0 && choice !== undefined ? String(choice) : initialOf(input));
  });
  const first = inputs[0];
  if (first !== undefined && choice !== undefined && !takes(first, String(choice))) {
    return { ok: false, why: `${String(choice)} is not one of the dialog’s choices.` };
  }
  const action = pressed.action;
  const type = String(action?.type ?? '').replace(/^minecraft:/, '');
  let line: string;
  if (type === 'run_command' && typeof action?.command === 'string') line = action.command;
  else if (type === 'dynamic/run_command' && typeof action?.template === 'string') {
    line = action.template.replace(/\$\(([A-Za-z0-9_]+)\)/g, (_all, key: string) => {
      return values.get(key) ?? '';
    });
  } else {
    return {
      ok: false,
      why: `The button "${pressed.label}" does not run a command (${type || 'nothing'}); only Minecraft does that.`,
    };
  }
  line = line.trim().replace(/^\//, '');
  const command = line.split(/\s+/)[0] ?? '';
  if (!PLAYER_COMMANDS.includes(command)) {
    return {
      ok: false,
      why: `A player cannot run /${command} from a dialog button (only an operator can); a button uses /trigger.`,
    };
  }
  const value = first === undefined || choice === undefined ? undefined : String(choice);
  return { ok: true, line, label: pressed.label, ...(value === undefined ? {} : { value }) };
}
