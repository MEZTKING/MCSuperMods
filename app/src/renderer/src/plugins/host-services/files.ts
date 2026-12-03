/**
 * Files the user chooses for a plugin (ADR 0137 D4 `files:pick`, B842), through the app's own
 * dialogs (`platform.dialogs.pickFiles` and `saveFile`). The plugin gets only the chosen file's
 * name and bytes, never its path; it hands bytes to be saved and learns only whether they were.
 * Both need a user action (checked in `sandbox/host.ts`), so a plugin cannot open a dialog by
 * itself.
 *
 * @packageDocumentation
 */

import type { ImportedFile, PickFileOptions, SaveFileOptions } from '@msm/plugin-api';
import type { PlatformAdapter } from '../../../../shared/platform';
import { HostCallError } from '../sandbox/host';

/** The largest file a plugin may save, in bytes. */
export const SAVE_FILE_MAX_BYTES = 32 * 1024 * 1024;

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

const bad = (message: string) => new HostCallError('plugin.bad-request', message);

/** A dialog title: at most 120 characters, the plugin's name in front (so it cannot pass for the app's). */
function titleOf(value: unknown, pluginName: string, fallback: string): string {
  const text = typeof value === 'string' && value.trim() !== '' ? value.trim() : fallback;
  return `${pluginName}: ${text}`.slice(0, 160);
}

function extensionsOf(value: unknown): string[] | undefined {
  if (value === undefined) return undefined;
  if (
    !Array.isArray(value) ||
    value.length > 20 ||
    !value.every((entry) => typeof entry === 'string' && /^[a-z0-9]{1,16}$/.test(entry))
  ) {
    throw bad('extensions are at most 20 lower-case extensions without the dot.');
  }
  return value as string[];
}

/** The answers of `files.pick` and `files.save` over the app's dialogs. */
export function createFilesService(
  dialogs: Pick<PlatformAdapter['dialogs'], 'pickFiles' | 'saveFile'>,
) {
  return {
    async pick(pluginName: string, args: unknown[]): Promise<ImportedFile | null> {
      const options = (args[0] ?? {}) as PickFileOptions;
      if (!isRecord(options)) throw bad('The options must be an object.');
      const extensions = extensionsOf(options.extensions);
      const picked = await dialogs.pickFiles({
        title: titleOf(options.title, pluginName, 'Choose a file'),
        ...(extensions === undefined ? {} : { filters: [{ name: 'Files', extensions }] }),
      });
      const first = picked[0];
      // The name and bytes only: the plugin never learns where the file is.
      return first === undefined ? null : { name: first.name, bytes: first.data };
    },

    async save(pluginName: string, args: unknown[]): Promise<boolean> {
      const options = args[0] as SaveFileOptions | undefined;
      if (!isRecord(options)) throw bad('saveFile needs its options.');
      const name = options.suggestedName;
      if (
        typeof name !== 'string' ||
        name.length === 0 ||
        name.length > 128 ||
        /[\\/:*?"<>|]/.test(name) ||
        [...name].some((char) => char.charCodeAt(0) < 0x20) ||
        name === '.' ||
        name === '..'
      ) {
        throw bad('suggestedName must be a plain file name.');
      }
      if (!(options.bytes instanceof Uint8Array)) throw bad('bytes must be a Uint8Array.');
      if (options.bytes.byteLength > SAVE_FILE_MAX_BYTES) {
        throw new HostCallError('plugin.too-large', 'A plugin may save at most 32 MB at once.');
      }
      const extensions = extensionsOf(options.extensions);
      const saved = await dialogs.saveFile({
        title: titleOf(options.title, pluginName, 'Save a file'),
        defaultName: name,
        ...(extensions === undefined ? {} : { filters: [{ name: 'Files', extensions }] }),
        data: options.bytes,
      });
      return saved !== null;
    },
  };
}
