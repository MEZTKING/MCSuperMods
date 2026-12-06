/**
 * The Redstone showroom's contraptions (ADR 0138; plan `docs/PLAN-game-studio.md` section 6d, F3):
 * examples of `minecraft:structure_template` built from vanilla block names, each with its
 * `showroom` entry (plugin API 1.35.0). B901 made this file as an empty stub, spread by
 * `index.ts` only while `REDSTONE_SHOWROOM_LISTED` is `true`, so the index never changes again;
 * B905 adds the contraptions from the B900 spike's builds.
 */
import type { ExampleProject } from '@msm/plugin-api';

/** The showroom's contraptions, in the showroom's order (none until B905). */
export const redstoneExamples: readonly ExampleProject[] = Object.freeze([]);
