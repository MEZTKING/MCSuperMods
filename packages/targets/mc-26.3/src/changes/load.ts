/**
 * This target's change set from `mc-1.21.11`, read on first use (ADR 0158 A6): the generated
 * half and the vanilla files are vendored JSON (`vendor/changes/`, written only by
 * `tools/diff-targets` and tied to the vendored data by `test/changes.test.ts`), read through the
 * host's reader, with `curated.ts` to lay over the generated half. A chunk of its own: the target
 * imports it with `import()` from `loadChanges` and merges the parts with `useChangeSet`
 * (`../migrate.ts`). This module imports nothing a host's start-up bundle holds, so a bundler
 * keeps that bundle as it is and puts only this module and the curated half in the chunk.
 */

import type { TargetChangeSet, TargetChangeSetFile, VanillaFileChanges } from '@msm/plugin-api';
import type { CuratedChangeSet } from '@msm/target-migrate';
import { curatedFor } from './curated';

/** The three parts `useChangeSet` merges. */
export interface ChangeSetParts {
  generated: TargetChangeSet;
  curated: CuratedChangeSet;
  vanillaFiles: VanillaFileChanges;
}

/**
 * Reads the generated half and the vanilla files and works out the curated half over them.
 * Every call reads again; it rejects when a file cannot be read.
 *
 * @param readJson - Reads one file of the set, already parsed.
 * @returns The generated half, the curated half and the vanilla files.
 */
export async function readChangeSetParts(
  readJson: (file: TargetChangeSetFile) => Promise<unknown>,
): Promise<ChangeSetParts> {
  const [generated, vanillaFiles] = await Promise.all([
    readJson('generated') as Promise<TargetChangeSet>,
    readJson('vanillaFiles') as Promise<VanillaFileChanges>,
  ]);
  return { generated, curated: curatedFor(generated), vanillaFiles };
}
