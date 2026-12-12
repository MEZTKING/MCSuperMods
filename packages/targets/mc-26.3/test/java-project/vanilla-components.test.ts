/**
 * The ejected `VanillaComponents.DELAYED` (`templates/vanilla-components-java.ts`) is the
 * runtime's `ComponentPassthrough.DELAYED` (ADR 0044 D1, ADR 0127 D2, ADR 0117 Y16): an ejected
 * mod decodes the same components once data packs are loaded as the runtime does. Nothing is left
 * out; a component left out on purpose would be listed in `LEFT_OUT` with its reason.
 */
import { readFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { vanillaComponentsJava } from '@msm/target-java-project/internals';
import { describe, expect, it } from 'vitest';
import { seams } from '../../src/java-project/seams';

const here = dirname(fileURLToPath(import.meta.url));
const passthrough = join(
  here,
  '../../../../../engine-mod/src/main/java/dev/mcsupermods/runtime/registry/ComponentPassthrough.java',
);

/** Components of the runtime's list the eject leaves out on purpose, with the reason. */
const LEFT_OUT: Readonly<Record<string, string>> = {
  dispense_behavior:
    'New in Minecraft 26.4 (ADR 0149 D4, B1212): the 26.3 eject builds for a game without the component.',
};

/** The ids in a Java `DELAYED = Set.of(...)` declaration. */
function delayedIds(java: string): string[] {
  const start = java.indexOf('DELAYED = Set.of(');
  expect(start, 'DELAYED = Set.of( not found').toBeGreaterThan(-1);
  const body = java.slice(start, java.indexOf(');', start));
  return [...body.matchAll(/withDefaultNamespace\("([a-z_/]+)"\)/g)].map((match) => match[1] ?? '');
}

describe('VanillaComponents.DELAYED (26.3 eject)', () => {
  it('mirrors the runtime list of late passthrough components', async () => {
    const runtime = delayedIds(await readFile(passthrough, 'utf8'));
    const ejected = delayedIds(vanillaComponentsJava('msm_test', 'msm_test', seams));
    expect(runtime).toContain('can_break');
    expect(runtime).toContain('can_place_on');
    expect(runtime).toContain('enchantments');
    expect([...ejected].sort()).toEqual(runtime.filter((id) => !(id in LEFT_OUT)).sort());
    // The same order as the runtime, so the two sources read alike.
    expect(ejected).toEqual(runtime.filter((id) => !(id in LEFT_OUT)));
  });
});
