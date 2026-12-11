/**
 * Timings of bringing a pack in (ADR 0151 D17; B1246): made-up packs of 2,000 and 8,000 files,
 * opened and read through main's service run in place, mapped, written by main and opened by a
 * session. The budget is 10 s and 30 s on the CI machine; a miss is a finding for the report, not
 * a failure, so the times are printed and only what came in is checked.
 */

import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { newModFiles, writeNewMod } from '../../src/renderer/src/bring-in/write';
import { DEFAULT_TARGET, type MadeUpFile, makePng, packMcmeta } from './fixture';
import { type BringInRig, bringInRig, newModPlugins } from './write-session';

/** A made-up pack of `count` files: recipes, tags, functions, models and pictures. */
function madeUpPack(count: number): Record<string, MadeUpFile> {
  const files: Record<string, MadeUpFile> = {
    'pack.mcmeta': packMcmeta(DEFAULT_TARGET.packFormats.data),
  };
  const picture = makePng(16, 16);
  for (let index = 0; Object.keys(files).length < count; index += 1) {
    switch (index % 5) {
      case 0:
        files[`data/msm_test/recipe/thing_${index}.json`] = {
          json: {
            type: 'minecraft:crafting_shapeless',
            ingredients: ['minecraft:stick'],
            result: { id: 'minecraft:stick', count: (index % 64) + 1 },
          },
        };
        break;
      case 1:
        files[`data/msm_test/tags/item/thing_${index}.json`] = {
          json: { values: ['minecraft:stick'] },
        };
        break;
      case 2:
        files[`data/msm_test/function/thing_${index}.mcfunction`] = `say Made-up line ${index}\n`;
        break;
      case 3:
        files[`assets/msm_test/models/item/thing_${index}.json`] = {
          json: {
            parent: 'minecraft:item/generated',
            textures: { layer0: `msm_test:item/thing_${index}` },
          },
        };
        break;
      default:
        files[`assets/msm_test/textures/item/thing_${index}.png`] = picture;
    }
  }
  return files;
}

let rig: BringInRig;

beforeAll(async () => {
  rig = await bringInRig();
});

afterAll(async () => {
  await rig.dispose();
});

describe('bringing in a large pack (ADR 0151 D17)', () => {
  for (const [count, budget] of [
    [2_000, 10],
    [8_000, 30],
  ] as const) {
    it(`brings in and opens ${count.toLocaleString('en-GB')} files`, {
      timeout: 300_000,
    }, async () => {
      const files = madeUpPack(count);
      const started = performance.now();
      const opened = await rig.openPack(files);
      const afterOpen = performance.now();
      const plan = await rig.map(opened);
      const afterMap = performance.now();
      const session = rig.session();
      const layOut = performance.now();
      const laid = newModFiles({
        plan,
        name: 'Large pack',
        folderName: 'Large pack',
        registry: session.registry,
        plugins: newModPlugins(),
        source: null,
      });
      const afterLayOut = performance.now();
      const outcome = await writeNewMod(
        { bringIn: rig.service, open: (root) => session.openPath(root) },
        {
          handle: opened.handle,
          parent: await rig.parent(),
          folderName: 'Large pack',
          keepOriginal: true,
          plan,
          name: 'Large pack',
          registry: session.registry,
          plugins: newModPlugins(),
          source: null,
        },
      );
      const done = performance.now();
      if (!outcome.ok) throw new Error(outcome.reason);
      const elements = session.snapshot.project?.namespaces.reduce(
        (sum, namespace) => sum + namespace.elements.length,
        0,
      );
      const seconds = (ms: number) => (ms / 1000).toFixed(2);
      // The report's numbers (B1246): printed, not asserted, as the budget says.
      console.log(
        `[B1246 timing] ${count} files: open ${seconds(afterOpen - started)} s, map ${seconds(afterMap - afterOpen)} s, ` +
          `lay out ${seconds(afterLayOut - layOut)} s, write and open ${seconds(done - afterLayOut)} s, ` +
          `in all ${seconds(done - started)} s (budget ${budget} s)`,
      );
      expect(laid.notWritten).toEqual([]);
      // Every file but the pictures is an element (the pack settings among them).
      expect(elements).toBe(Object.keys(files).filter((path) => !path.endsWith('.png')).length);
    });
  }
});
