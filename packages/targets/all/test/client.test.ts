import { readFile } from 'node:fs/promises';
import type { ClientArmRotation, ClientFacts } from '@msm/plugin-api';
import { describe, expect, it } from 'vitest';
import { builtInTargets, readVendoredJson, targetFacts } from '../src/index';

/**
 * `TargetFacts.client` (ADR 0142 D11 as amended; plugin API 1.39.0, plan brief B1002) against the
 * B1000 spike (`docs/reference/spikes/b1000/`): both built-in targets have it, every number is in
 * its range, `fluidFog` is `own` on both, the aim pose gives the arm rotations the spike read on
 * vanilla's skeleton (`results/<version>/cs16-aim.jsonl`, the bow-and-arrow rows) within 1e-4,
 * and the item properties are ids the target's vendored mcdoc knows.
 */

const nodeReadFile = async (url: URL): Promise<Uint8Array> => readFile(url);

const SPIKE_RESULTS = new URL('../../../../docs/reference/spikes/b1000/results/', import.meta.url);

/** The spike's results folder of a target. */
const SPIKE_VERSION: Readonly<Record<string, string>> = {
  'mc-26.3': '26.3',
  'mc-26.4': '26.4',
};

/** One posed row of `cs16-aim.jsonl`: the pose, the head's yaw and pitch, each part's rotation. */
interface AimRow {
  pose: string;
  headYawDeg: number;
  headPitchDeg: number;
  aggressive: boolean;
  parts: { rightArm: [number, number, number]; leftArm: [number, number, number] };
}

/** The spike's bow-and-arrow rows for a target. */
async function bowRows(id: string): Promise<AimRow[]> {
  const version = SPIKE_VERSION[id];
  if (version === undefined) throw new Error(`no B1000 results for ${id}`);
  const text = await readFile(new URL(`${version}/cs16-aim.jsonl`, SPIKE_RESULTS), 'utf8');
  const rows: AimRow[] = [];
  for (const line of text.split('\n')) {
    if (line.trim() === '') continue;
    // The crossbow charge rows hold bare `NaN` (a probe limitation the spike notes), which JSON
    // does not allow; they are not read here.
    const record = JSON.parse(line.replace(/\bNaN\b/g, 'null')) as { rows: AimRow[] };
    rows.push(...record.rows.filter((row) => row.pose === 'BOW_AND_ARROW'));
  }
  return rows;
}

/** An arm's rotation from the facts' offsets and the head's yaw and pitch in degrees. */
function posed(arm: ClientArmRotation, yawDeg: number, pitchDeg: number): number[] {
  const rad = Math.PI / 180;
  return [arm.x + pitchDeg * rad, arm.y + yawDeg * rad, arm.z];
}

// The current targets: an older one (ADR 0158 A1) leaves these measured facts out, as its own
// target test says.
const TARGETS = builtInTargets
  .filter((bundle) => bundle.target.support !== 'older')
  .map((bundle) => bundle.target);

/** A target's client facts, or a failure naming it. */
function clientOf(id: string): ClientFacts {
  const client = TARGETS.find((target) => target.id === id)?.client;
  if (client === undefined) throw new Error(`${id} has no client facts`);
  return client;
}

describe('TargetFacts.client', () => {
  it('is set on every built-in target, alike on all of them', () => {
    expect(TARGETS.map((target) => target.id).sort()).toEqual(Object.keys(SPIKE_VERSION).sort());
    const first = clientOf(TARGETS[0]?.id ?? '');
    for (const target of TARGETS) expect(clientOf(target.id), target.id).toEqual(first);
  });

  it('survives targetFacts', () => {
    for (const target of TARGETS) {
      expect(targetFacts(target.id)?.client, target.id).toEqual(target.client);
    }
  });

  describe.each(TARGETS.map((target) => [target.id] as const))('%s', (id) => {
    const client = clientOf(id);

    it('gives screens in range', () => {
      const { screens } = client;
      expect(screens.maxSize).toEqual({ width: 256, height: 256 });
      expect(screens.defaultSize).toEqual({ width: 176, height: 166 });
      expect(screens.slotSize).toBe(18);
      expect(screens.playerInventory).toEqual({ columns: 9, rows: 3, x: 8, y: 84 });
      expect(screens.hotbar).toEqual({ columns: 9, rows: 1, x: 8, y: 142 });
      expect(screens.barSources).toEqual(['progress', 'fuel']);
      expect(screens.maxSlots).toBe(54);
      expect(screens.dataValues).toEqual({ min: -(2 ** 15), max: 2 ** 15 - 1 });
      // The player's slots fit inside the default screen, and the default inside the largest.
      const { defaultSize, playerInventory: inv, hotbar, slotSize } = screens;
      expect(defaultSize.width).toBeLessThanOrEqual(screens.maxSize.width);
      expect(defaultSize.height).toBeLessThanOrEqual(screens.maxSize.height);
      for (const grid of [inv, hotbar]) {
        expect(grid.x + grid.columns * slotSize).toBeLessThanOrEqual(defaultSize.width);
        expect(grid.y + grid.rows * slotSize).toBeLessThanOrEqual(defaultSize.height);
      }
      expect(hotbar.y).toBeGreaterThanOrEqual(inv.y + inv.rows * slotSize);
      expect(hotbar.x).toBe(inv.x);
      expect(hotbar.columns).toBe(inv.columns);
    });

    it('gives the display, emitter and fog facts', () => {
      expect(client.displays).toEqual({ maxItems: 9, warnItemsInView: 200 });
      expect(client.displays.warnItemsInView).toBeGreaterThan(client.displays.maxItems);
      expect(client.emitters).toEqual({ maxPerTick: 250 });
      expect(client.fluidFog).toBe('own');
    });

    it('gives the portal overlay and its curve', () => {
      const { portalOverlay } = client;
      expect(portalOverlay.picture).toBe(true);
      expect(portalOverlay.sound).toBe(true);
      expect(portalOverlay.wobble).toBe(true);
      expect(portalOverlay.curve).toEqual({ risePerTick: 0.0125, fallPerTick: 0.05, max: 1 });
      // Rises from nothing to the maximum in 80 ticks and falls back in 20 (the maximum 1 measured by B1007).
      expect(portalOverlay.curve.max / portalOverlay.curve.risePerTick).toBeCloseTo(80, 9);
      expect(portalOverlay.curve.max / portalOverlay.curve.fallPerTick).toBeCloseTo(20, 9);
    });

    it("gives the aim pose the spike read on vanilla's skeleton (CS16) within 1e-4", async () => {
      const rows = await bowRows(id);
      expect(rows.length).toBeGreaterThanOrEqual(8);
      const { right, left } = client.heldItems.aimPose;
      for (const row of rows) {
        const label = `yaw ${row.headYawDeg}, pitch ${row.headPitchDeg}`;
        const pairs = [
          [posed(right, row.headYawDeg, row.headPitchDeg), row.parts.rightArm],
          [posed(left, row.headYawDeg, row.headPitchDeg), row.parts.leftArm],
        ] as const;
        for (const [facts, read] of pairs) {
          for (let axis = 0; axis < 3; axis += 1) {
            expect(
              Math.abs((facts[axis] ?? Number.NaN) - (read[axis] ?? Number.NaN)),
              label,
            ).toBeLessThan(1e-4);
          }
        }
      }
    });

    it('names item properties the vendored mcdoc knows, as items.rangedPull does', async () => {
      const bundle = builtInTargets.find((b) => b.target.id === id);
      if (bundle === undefined) throw new Error('unreachable');
      const symbols = (await readVendoredJson(bundle, 'vanillaMcdocSymbols', nodeReadFile)) as {
        mcdoc: Record<string, { values?: { value: string }[] }>;
      };
      const known = new Set(
        ['ConditionalPropertyType', 'NumericPropertyType'].flatMap(
          (name) =>
            symbols.mcdoc[`::java::assets::item_definition::${name}`]?.values?.map(
              ({ value }) => `minecraft:${value}`,
            ) ?? [],
        ),
      );
      const { itemProperties } = client.heldItems;
      expect(itemProperties).toEqual([
        'minecraft:using_item',
        'minecraft:use_duration',
        'minecraft:crossbow/pull',
      ]);
      for (const property of itemProperties) expect(known.has(property), property).toBe(true);
      const pull = bundle.target.items?.rangedPull;
      expect(itemProperties).toEqual([pull?.usingItem, pull?.bow.useDuration, pull?.crossbow.pull]);
    });
  });
});
