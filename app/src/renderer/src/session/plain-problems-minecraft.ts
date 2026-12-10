/**
 * The plain words of the changes to Minecraft's own files (ADR 0150 D8; codes of
 * `minecraft-changes.ts`, B1225). Each problem's own message already names the thing and the
 * version in plain words, so the entries show it (`own`); `words` is the line without them. A
 * chunk of its own, merged into `PLAIN_PROBLEMS` by `plain-problems.ts` once that module loads,
 * so it stays out of the first paint (ADR 0126 D4).
 *
 * @packageDocumentation
 */

import type { PlainProblemEntry } from './plain-problems';

/** An entry whose problem's message is the sentence to show. */
const own = (words: (thing: string) => string): PlainProblemEntry => ({ words, own: true });

/** The entries of the changes to Minecraft, keyed by problem code. */
export const MINECRAFT_PLAIN_PROBLEMS: Readonly<Record<string, PlainProblemEntry>> = {
  'minecraft.change-same': own(
    (t) =>
      `${t} is the same as Minecraft's own, so it changes nothing: Put Minecraft's back takes it out.`,
  ),
  'minecraft.change-not-in-version': own(
    (t) =>
      `This Minecraft has no ${t} of its own, so this adds a new file rather than changing one of Minecraft's.`,
  ),
  'minecraft.change-new-land-only': own(
    (t) =>
      `${t} changes how Minecraft makes the world: only land made from now on follows it, and land already made stays as it is.`,
  ),
  'minecraft.tag-takes-out': own(
    (t) =>
      `${t} takes some of Minecraft's own entries out, so it also leaves out what other mods add to this list.`,
  ),
};
