/**
 * The plain words of **Export as a mod…** on NeoForge (ADR 0159 D5, D6; B1412): one entry for each
 * `export.neoforge.*` code of `@msm/exporters` (B1409). The no-build, mod id, left-out and note
 * messages are already plain (they name the version, the id to use or the kind's own sentence), so they
 * are shown as they are; the missing runtime is said as the Fabric one is. Merged into
 * `PLAIN_PROBLEMS` by `export-mod.ts` when it loads, before any NeoForge jar is built, so it stays
 * out of the first paint (ADR 0126 D4).
 *
 * @packageDocumentation
 */

import { entry, type PlainProblemEntry } from './plain-problems';

/** An entry whose problem's message is the sentence to show. */
const own = (words: (thing: string) => string): PlainProblemEntry => ({ words, own: true });

/** The entries of the NeoForge mod jar's problems, keyed by problem code. */
export const NEOFORGE_PLAIN_PROBLEMS: Readonly<Record<string, PlainProblemEntry>> = {
  'export.neoforge.no-target': own(
    () => 'NeoForge has no build for this version of Minecraft yet, so no NeoForge jar was made.',
  ),
  'export.neoforge.runtime-missing': entry(
    () =>
      'MCSuperMods is missing the part it needs to make NeoForge mods. Reinstall MCSuperMods, or choose "Separate runtime and GeckoLib (for modpacks)" under More options.',
  ),
  'export.neoforge.bad-mod-id': own(
    (t) => `NeoForge does not take the mod id of ${t}. Change the mod id.`,
  ),
  'export.neoforge.left-out': own((t) => `${t} is left out of the NeoForge jar.`),
  'export.neoforge.note': own((t) => `${t} works on NeoForge with a difference.`),
};
