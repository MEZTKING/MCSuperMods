/**
 * Test in Minecraft on NeoForge (ADR 0159 D6, B1414), loaded on first use so the window's first
 * paint does not carry it: the NeoForge mod jar built through the session's pipeline
 * (`export-mod.ts`), an add-on's changed copy beside it, and main's run on NeoForge, which puts
 * no Fabric API in.
 *
 * @packageDocumentation
 */

import type { Project } from '@msm/core';
import type { Target } from '@msm/plugin-api';
import { buildNeoForgeJar, type ModJarHost } from './export-mod';
import type { TestInMinecraftOutcome } from './project-session';

/** What the session lends the NeoForge test besides its mod jar host. */
export interface NeoForgeTestHooks {
  /** Told once the game was started. */
  started(): void;
  /** Records the export in the project's history. */
  record(project: Project, target: Target): Promise<void>;
}

/** Builds the NeoForge mod jar and hands it to main's Test in Minecraft on NeoForge. */
export async function testOnNeoForge(
  host: ModJarHost,
  hooks: NeoForgeTestHooks,
): Promise<TestInMinecraftOutcome> {
  const built = await buildNeoForgeJar(host, {});
  const { report, project, target, data } = built;
  if (data === undefined || project === undefined || target === undefined) return report;
  const copy =
    'msm.addOn' in project.settings
      ? await (await import('../bring-in/add-on-play')).testChangedCopyOf(project)
      : undefined;
  const test = await host.platform.testInMinecraft.run(
    target.id,
    built.modId,
    data,
    copy,
    'neoforge',
  );
  if (test.launched) hooks.started();
  await hooks.record(project, target);
  return { ...report, test };
}
