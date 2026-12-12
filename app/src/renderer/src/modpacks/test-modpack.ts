/**
 * Test modpack in its own instance (ADR 0133 D2, D3; B767, B751): the offer card before
 * `MCSuperMods Pack <name> (<mc>)` is made, the status line of a finished test, and the
 * modpack's instance as Settings' "Instances MSM made" lists it. Moved here from the Modpacks
 * dialog with the Modpack Studio (B750). Nothing here reaches the shared test instance: the
 * only instance the Studio finds, shows or removes is one of kind `pack` named after the modpack.
 *
 * @packageDocumentation
 */

import type { TargetFacts } from '@msm/plugin-api';
import type {
  InstanceJar,
  InstancePlanRequest,
  InstancesPlatform,
  ManagedThing,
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
  // A brought-in modpack's kept files (ADR 0151 R3, B1343) go only into its own instance.
  const kept =
    result.kept === undefined
      ? ''
      : result.kept.installed > 0
        ? ` Put ${result.kept.installed} kept file(s) in with them.`
        : result.kept.notInstalled > 0
          ? ` The ${result.kept.notInstalled} kept file(s) go only into the modpack's own instance, which needs Prism Launcher, so they were left out.`
          : '';
  if (result.instanceName !== undefined) {
    return `Put ${result.installed.length} mod(s) and Fabric's mod library into ${result.instanceName}, the modpack's own instance.${kept}${removed} ${started}`.trim();
  }
  return `Put ${result.installed.length} mod(s) and Fabric's mod library in Minecraft's mods folder.${kept}${removed} ${started}`.trim();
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

/**
 * The modpack's own instance among the things MSM made (B751): the one of kind `pack` whose
 * owner is the modpack's name, for its Minecraft version; `null` when it is not made yet. Never
 * the test instance, the Plain instance, a map's or a server.
 */
export function modpackInstanceOf(
  things: readonly ManagedThing[],
  modpackName: string,
  mcVersion: string | null,
): ManagedThing | null {
  return (
    things.find(
      (thing) =>
        thing.kind === 'pack' &&
        thing.owner === modpackName &&
        (mcVersion === null || thing.mcVersion === mcVersion),
    ) ?? null
  );
}
