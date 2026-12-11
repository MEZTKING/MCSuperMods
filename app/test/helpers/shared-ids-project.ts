/**
 * The app's in-memory twin of core's clash fixture (`packages/core/test/fixtures/shared-ids/`,
 * ADR 0156): MSM's own made-up project in which two things of different kinds share a name, as
 * they do in Minecraft. A block state and an item definition `demo:ruby`, a block tag and an
 * item tag `demo:ores`, a feature and a placed feature `demo:spring`, a loot table and a
 * recipe `demo:ruby_block`, and a function naming `demo:ruby`. The kinds are the built-in
 * plugins' own, each holding its registry as its id space (B1242b).
 */

import { createMemoryFileSystem, type MemoryFileSystem, saveProject } from '@msm/core';
import { defaultTarget, newSession } from '../session-fixture';
import { builtInKindRegistry, sharedIdsProject } from './shared-ids-fixture';

export * from './shared-ids-fixture';

/** Writes the fixture's files into `fs` (each element in its own kind's folder). */
export async function writeSharedIdsProject(
  fs: MemoryFileSystem,
  targetId: string = defaultTarget.id,
): Promise<void> {
  await saveProject(fs, sharedIdsProject(targetId), builtInKindRegistry());
}

/**
 * A session with the fixture open from its files, its schemas loaded and the first validation
 * pass done.
 */
export async function openSharedIdsProject() {
  const fs = createMemoryFileSystem();
  await writeSharedIdsProject(fs);
  const { session, calls, platform } = newSession(fs);
  const outcome = await session.openProject();
  if (!outcome.ok) throw new Error(`The clash fixture did not open: ${JSON.stringify(outcome)}`);
  await session.schemas();
  await session.flushValidation();
  return { session, fs, calls, platform };
}
