/**
 * Test modpack in its own instance (ADR 0133 D2, D3; B767): the offer card before
 * `MCSuperMods Pack <name> (<mc>)` is made and the status line of a finished test. Moved here from the Modpacks
 * dialog with the Modpack Studio (B750).
 *
 * @packageDocumentation
 */

import type { TargetFacts } from '@msm/plugin-api';
import type {
  InstanceJar,
  InstancePlanRequest,
  InstancesPlatform,
  ModpackTestResult,
} from '../../../shared/platform';
import { targetLabel } from '../components/wizard/wizard-model';
import {
  type InstanceOfferInput,
  type InstanceOfferOutcome,
  needsOffer,
} from '../store/instances-store';

/** The words of Test modpack in its own instance (B767). */
export const MODPACK_TEST_WORDS = {
  makeLabel: 'Make it and test',
  installing: 'Installing…',
} as const;

/** The status line of a finished modpack test, in plain words. */
export function modpackTestMessage(result: ModpackTestResult): string {
  const removed =
    result.removed.length === 0
      ? ''
      : ` Removed ${result.removed.length} jar(s) from earlier tests.`;
  const started = result.launched ? 'The launcher is starting.' : (result.note ?? '');
  if (result.instanceName !== undefined) {
    return `Put ${result.installed.length} mod(s) and Fabric's mod library into ${result.instanceName}, the modpack's own instance.${removed} ${started}`.trim();
  }
  return `Installed ${result.installed.length} mod(s) and Fabric API into ${result.modsDir}.${removed} ${started}`.trim();
}

/** The instances service the preload gives, or `null` (a browser preview, an old test double). */
export function bridgeInstances(): InstancesPlatform | null {
  return (globalThis as { msm?: { instances?: InstancesPlatform } }).msm?.instances ?? null;
}

/**
 * The offer card before a modpack's own instance is made (ADR 0133 D3, B767): `instances.plan`
 * for `MCSuperMods Pack <name> (<mc>)`, and the card when it is not there yet and the ask
 * setting says so. `true` to go on (made, there already, or no Prism Launcher: main then uses
 * the selected location); `false` when the user closed the card. Throws main's words on a failure.
 */
export async function offerModpackInstance(
  instances: Pick<InstancesPlatform, 'plan'> | null,
  offer: (input: InstanceOfferInput) => Promise<InstanceOfferOutcome>,
  targetId: string,
  name: string,
  jars: readonly InstanceJar[],
): Promise<boolean> {
  const first = jars[0];
  if (instances === null || first === undefined) return true;
  const request: InstancePlanRequest = {
    targetId,
    action: { kind: 'modpack', name, modIds: jars.map((jar) => jar.modId) },
    project: { namespace: first.modId, modId: first.modId, playsWithoutMods: false },
  };
  const plan = await instances.plan(request);
  if (!plan.ok) throw new Error(plan.message);
  if (plan.launcher === null || !needsOffer(plan)) return true;
  const outcome = await offer({
    plan,
    request,
    jars: async () => [...jars],
    makeLabel: MODPACK_TEST_WORDS.makeLabel,
  });
  if (outcome.kind === 'failed') throw new Error(outcome.failure.message);
  return outcome.kind === 'made';
}

/** "made for Minecraft <version>", or for another version when the target is not known. */
export function madeForText(targets: readonly TargetFacts[], targetId: string | null): string {
  const target = targets.find((entry) => entry.id === targetId);
  return target === undefined
    ? 'made for another Minecraft version'
    : `made for ${targetLabel(target)}`;
}
