/**
 * B1162's exit criterion (ADR 0147 A3): the light layouts B1156 measured on the game give the
 * game's block and sky light on both targets, read after a settle (two ticks with no change).
 * Every cell of all 65 layouts' slices is compared, with the wall broken and the lamp switched;
 * the lava layout is laid with the lava as it had flowed when read (see `LAVA_FLOWED`).
 */
import type { PreviewFacts } from '@msm/plugin-api';
import { describe, expect, it } from 'vitest';
import {
  factsLightRules,
  fromPreviewFacts,
  VanillaLight,
  type VanillaStateFacts,
} from '../../src/index.js';
import { previewFactsOf, targetsWith } from '../targets-with.js';
import {
  type LayoutWorld,
  layoutWorld,
  readSpikeLight,
  sliceDifferences,
  sliceOf,
  stateFromGame,
} from './spike-layouts.js';

/**
 * The game's lava source flowed before the spike read it (40 ticks: one step of lava's flow, to
 * the four cells beside it, each of which gives light too), and the spike lists only the source
 * it set. Try it does not flow a placed vanilla lava source by itself, so this layout is compared
 * with the flowed lava laid as the game had it when read.
 */
const LAVA_FLOWED: readonly (readonly [number, number, number])[] = [
  [1, 0, 0],
  [-1, 0, 0],
  [0, 0, 1],
  [0, 0, -1],
];

/** The project blocks of B1156's run B, with their `msm:light_emitter` levels (the fixtures'). */
const PROJECT_LIGHT: Readonly<Record<string, number>> = {
  'msm_sample_mod:glow_stone': 15,
  'msm_sample_portals:sky_stone': 5,
};

/** The two ticks of a settle (A3): the light read after them. */
function settle(light: VanillaLight): void {
  light.endOfTick();
  light.endOfTick();
}

function engineFor(layout: LayoutWorld, facts: VanillaStateFacts): VanillaLight {
  const light = new VanillaLight({
    cells: () => layout.world,
    rules: factsLightRules(
      () => facts,
      (state) => PROJECT_LIGHT[state.name],
    ),
  });
  layout.world.onChange((change) => light.changed(change.pos));
  return light;
}

function slice(layout: LayoutWorld, light: VanillaLight): string[] {
  return sliceOf(
    layout,
    (pos) => light.blockLight(pos),
    (pos) => light.skyLight(pos),
  );
}

/** The line of block light the spike read through the lamp (x 0 to 8 at y 0). */
function lampLine(layout: LayoutWorld, light: VanillaLight): string {
  const out: number[] = [];
  for (let x = 0; x <= 8; x += 1) out.push(light.blockLight(layout.cell(x, 0, 0)));
  return out.join(' ');
}

describe('the light layouts of B1156 (TQ3) on both targets', async () => {
  // B1375c: the targets with preview facts (an older target leaves them out, ADR 0158 D9).
  const targets = await targetsWith(previewFactsOf);

  it('has every target with its facts and its spike results', () => {
    for (const target of targets) {
      expect(Object.keys(readSpikeLight(target.id).builds).length, target.id).toBeGreaterThan(0);
    }
    expect(targets.length).toBeGreaterThanOrEqual(2);
  });

  for (const target of targets) {
    describe(target.id, async () => {
      const loaded = await (
        target as unknown as { loadPreviewFacts: () => Promise<PreviewFacts> }
      ).loadPreviewFacts();
      const facts = fromPreviewFacts(loaded);
      const spike = readSpikeLight(target.id);
      const names = Object.keys(spike.builds);

      it('reads every layout the spike built', () => {
        expect(names.length).toBe(65);
        expect(Object.keys(spike.reads).sort()).toEqual(
          [...names, 'broken_wall_after', 'lamp_switched'].sort(),
        );
      });

      for (const name of names) {
        it(`gives the game's light in ${name}`, () => {
          const layout = layoutWorld(spike.builds[name] ?? []);
          if (name === 'lava_open') {
            const flowing = stateFromGame('Block{minecraft:lava}[level=2]');
            for (const [x, y, z] of LAVA_FLOWED) layout.world.set(layout.cell(x, y, z), flowing);
          }
          const light = engineFor(layout, facts);
          settle(light);
          const game = spike.reads[name] as readonly string[];
          expect(sliceDifferences(game, slice(layout, light))).toEqual([]);
        });
      }

      it('lets the light out and the sky in when a wall of the closed room is broken', () => {
        const layout = layoutWorld(spike.builds.broken_wall ?? []);
        const light = engineFor(layout, facts);
        settle(light);
        layout.world.set(layout.cell(2, 0, 0), null);
        settle(light);
        const game = spike.reads.broken_wall_after as readonly string[];
        expect(sliceDifferences(game, slice(layout, light))).toEqual([]);
      });

      it('lights the lamp switched on and darkens it switched off, settled', () => {
        const layout = layoutWorld(spike.builds.lamp ?? []);
        const light = engineFor(layout, facts);
        settle(light);
        const reads = spike.reads.lamp_switched as Readonly<Record<string, string>>;
        const line = (key: string): string => (reads[key] ?? '').replace(/ lit=.*$/, '');
        layout.world.set(layout.cell(0, -1, 0), stateFromGame('Block{minecraft:redstone_block}'));
        layout.world.set(
          layout.cell(0, 0, 0),
          stateFromGame('Block{minecraft:redstone_lamp}[lit=true]'),
        );
        settle(light);
        expect(lampLine(layout, light)).toBe(line('on+20'));
        layout.world.set(layout.cell(0, -1, 0), null);
        layout.world.set(
          layout.cell(0, 0, 0),
          stateFromGame('Block{minecraft:redstone_lamp}[lit=false]'),
        );
        settle(light);
        expect(lampLine(layout, light)).toBe(line('off+20'));
      });
    });
  }
});
