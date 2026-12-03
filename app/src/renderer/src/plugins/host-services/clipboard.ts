/**
 * Copying text for a plugin (ADR 0137 D4 `clipboard:write`, B842): only during a user action
 * (checked in `sandbox/host.ts`), through the app page's own clipboard, which main allows for
 * the app's page only (`main/permissions.ts`). There is no clipboard read for plugins.
 *
 * @packageDocumentation
 */

import { HostCallError } from '../sandbox/host';

/** The longest text a plugin may copy, in characters. */
export const COPY_TEXT_MAX = 1024 * 1024;

/** Writes text to the clipboard: the page's `navigator.clipboard.writeText` by default. */
export type ClipboardWriter = (text: string) => Promise<void>;

/** The page's clipboard. */
export function pageClipboard(): ClipboardWriter | undefined {
  const clipboard = (globalThis as { navigator?: { clipboard?: { writeText?: ClipboardWriter } } })
    .navigator?.clipboard;
  return typeof clipboard?.writeText === 'function'
    ? (text) => (clipboard.writeText as ClipboardWriter).call(clipboard, text)
    : undefined;
}

/** The answer of `clipboard.copyText`. */
export function createClipboardService(writer: ClipboardWriter | undefined = pageClipboard()) {
  return {
    async copyText(args: unknown[]): Promise<null> {
      const text = args[0];
      if (typeof text !== 'string') {
        throw new HostCallError('plugin.bad-request', 'copyText needs text.');
      }
      if (text.length > COPY_TEXT_MAX) {
        throw new HostCallError('plugin.too-large', 'A plugin may copy at most 1 MB of text.');
      }
      if (writer === undefined) {
        throw new HostCallError('plugin.unavailable', 'The clipboard cannot be reached here.');
      }
      await writer(text);
      return null;
    },
  };
}
