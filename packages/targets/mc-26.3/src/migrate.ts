/**
 * `migrateFrom` of this target (ADR 0136 D3, ADR 0158 A6): the shared engine
 * (`@msm/target-migrate`) over this target's change set from `mc-1.21.11`. The set is vendored
 * data read on first use (`target.loadChanges`), so the hook works once the host has loaded it,
 * as `@msm/core`'s `loadChainChanges` does before a move runs; before that it says so in one
 * error and changes nothing.
 *
 * A move up from 1.21.11 reports every id 1.21.11 had and this version does not (whole strings in
 * element data as errors, ids inside text as warnings, never rewritten) and applies the confirmed
 * renames whose shape is the same (none of them: every confirmed rename is reported, never
 * applied). The formats 1.21.11 wrote differently are the older target's to convert, in its
 * `migrateTo`, which the host runs first. The curated half and the vendored files are read in
 * `changes/load.ts`, a chunk of its own, so neither is in a host's start-up bundle. Pure: the
 * project is never changed; the host applies the report.
 */

import type {
  MigrationReport,
  Project,
  Target,
  TargetChangeSet,
  VanillaFileChanges,
} from '@msm/plugin-api';
import {
  type CuratedChangeSet,
  createMigration,
  idSteps,
  mergeChangeSet,
} from '@msm/target-migrate';
import { removedIdTables } from './removed-ids';

/** The code of the one problem this module reports itself: the change set was not loaded first. */
export const CHANGES_NOT_LOADED = 'target.changes-not-loaded';

let loaded: ((previous: Target, project: Project) => MigrationReport) | undefined;

/**
 * Merges the curated half over the generated half, builds the engine's hook over the merged set
 * and keeps it for {@link migrateFrom}. Called by the target's `loadChanges` each time it reads
 * the parts (`changes/load.ts`). The engine is used here, beside the other targets' hooks, so the
 * lazily loaded chunk that holds the curated half imports nothing from the start-up bundle.
 *
 * @param generated - The generated half from `mc-1.21.11`, as vendored.
 * @param curated - The curated half laid over it.
 * @param vanillaFiles - The vanilla files changed between the two versions.
 * @returns The merged change set, with its vanilla files.
 */
export function useChangeSet(
  generated: TargetChangeSet,
  curated: CuratedChangeSet,
  vanillaFiles: VanillaFileChanges,
): TargetChangeSet {
  const set: TargetChangeSet = { ...mergeChangeSet(generated, curated), vanillaFiles };
  loaded = createMigration({
    from: 'mc-1.21.11',
    to: 'mc-26.3',
    version: '26.3',
    steps: idSteps(removedIdTables(set)),
    changes: set.changes,
  });
  return set;
}

/**
 * Works out how to move `project` from `previous` (1.21.11) to this target, once the change set
 * is loaded. A project already on this target needs nothing.
 *
 * @param previous - The target the project was written for.
 * @param project - The project; read only.
 */
export function migrateFrom(previous: Target, project: Project): MigrationReport {
  if (previous.id === 'mc-26.3') return { changes: [], problems: [] };
  if (loaded !== undefined) return loaded(previous, project);
  return {
    changes: [],
    problems: [
      {
        severity: 'error',
        code: CHANGES_NOT_LOADED,
        message: 'MCSuperMods has not yet read what changed in Minecraft 26.3. Try again.',
      },
    ],
  };
}
