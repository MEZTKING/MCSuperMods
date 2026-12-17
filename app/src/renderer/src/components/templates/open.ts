/**
 * **Open a template…** from the window (ADR 0161 D4 as found; B1460): which dropped files are
 * templates, taken before Bring in's `.zip`, and what the card starts on. Tiny on purpose: the
 * window's drop reads it in the first paint; the card (`OpenTemplateCard.tsx`) is a lazy chunk
 * that Settings > Templates and Bring in's dialog (for a template saved as `.zip`) show too.
 *
 * @packageDocumentation
 */

/** What the card starts on: main's file picker, or a file the window holds the path of. */
export type OpenTemplateStart =
  | { readonly type: 'pick' }
  | { readonly type: 'path'; readonly path: string };

/** Whether a file dropped on the window is a template (taken before Bring in's `.zip`). */
export function isTemplateFile(name: string): boolean {
  return /\.msmtemplate$/i.test(name);
}
