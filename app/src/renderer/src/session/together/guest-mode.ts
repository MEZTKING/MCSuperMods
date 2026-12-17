/**
 * A guest's copy (ADR 0162 D1, D6, D7 and D-e, brief B1477): Save is a request to the host,
 * history is off, Publish is the host's, a guest who only looks changes nothing, and things whose
 * plugin the guest lacks are read-only. The words and checks; the bridge (`bridge.ts`) applies
 * them. The working folder itself is opened by the runner through main's guest open (B1475,
 * B1479), never from Recent.
 *
 * @packageDocumentation
 */

import type { AddressedOperation } from '@msm/core/together';

/** Publish's door for a guest (D7). */
export const PUBLISH_HOST_ONLY = 'Only the person who shares the mod can publish it.';

/** A change refused because the guest may only look (D1). */
export const LOOK_ONLY = 'You can only look at this mod.';

/** A guest's Save when no host can be asked (the link is down). */
export function saveUnreachable(host: string): string {
  return `Could not save on ${host}'s computer. Try again when you are joined.`;
}

/** A guest's Save, done on the host: "Saved on Ann's computer at 14:02" (D6). */
export function savedWords(host: string, at: number): string {
  const time = new Date(at);
  const two = (value: number) => String(value).padStart(2, '0');
  return `Saved on ${host}'s computer at ${two(time.getHours())}:${two(time.getMinutes())}`;
}

/** Undo (or redo) refused because someone else changed the same thing since (D6). */
export function changedSinceWords(name: string, redo = false): string {
  return `${name} has changed this since; ${redo ? 'redo' : 'undo'} would lose their change`;
}

/** Undo (or redo) whose change no longer fits the mod. */
export function cannotUndoWords(redo = false): string {
  return `That cannot be ${redo ? 'redone' : 'undone'} now: the mod has changed since.`;
}

/** A change to a thing whose plugin the guest lacks (D7 as found). */
export function missingPluginWords(plugin: string): string {
  return `Get the ${plugin} plugin to change this.`;
}

/**
 * Why a guest may not make a change, in words, or `null` when it may (D1, D7).
 *
 * @param ops - The change, addressed.
 * @param canChange - Whether the guest may change things.
 * @param missingPlugin - The name of the plugin the guest lacks for a kind, if it lacks one.
 * @param kindsIn - The kinds of the elements in a namespace (a namespace removed whole).
 */
export function guestRefusal(
  ops: readonly AddressedOperation[],
  canChange: boolean,
  missingPlugin: ((kind: string) => string | undefined) | undefined,
  kindsIn: (namespace: string) => readonly string[],
): string | null {
  if (ops.length === 0) return null;
  if (!canChange) return LOOK_ONLY;
  if (missingPlugin === undefined) return null;
  for (const op of ops) {
    const kinds =
      op.op === 'el-add' || op.op === 'el-remove' || op.op === 'el-set'
        ? [op.key.kind]
        : op.op === 'ns-remove'
          ? kindsIn(op.ns)
          : [];
    for (const kind of kinds) {
      const plugin = missingPlugin(kind);
      if (plugin !== undefined) return missingPluginWords(plugin);
    }
  }
  return null;
}
