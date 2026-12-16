/**
 * Furnaces, smokers, blast furnaces and the sample machines over time (B1165, ADR 0147 A7): each
 * of the B1156 spike's eleven cases (`cook.json`) played through the working screens tick for
 * tick, its states equal to the game's log on both targets, from the first state to tick 1,700.
 * The vanilla cooking recipes and item tags come from the Loom cache's jar (the cases that need
 * them skip without one); fuel times from the target's measured facts.
 */
import type { Target } from '@msm/plugin-api';
import { beforeAll, describe, expect, it } from 'vitest';
import type { SimFiles } from '../../src/index.js';
import { containerItems, machineCooker, vanillaCooker } from '../../src/index.js';
import { lowerFixture } from '../lower-fixture.js';
import { previewFactsOf, targetsWith } from '../targets-with.js';
import { screenArea, shown, spikeResult, vanillaFromJar } from './helpers.js';

/** Each case's block, input and fuel, as the spike set them (its `Screens.java`). */
const CASES: Readonly<Record<string, readonly [string, string, string]>> = {
  furnace_raw_iron_coal: ['minecraft:furnace', 'raw_iron*9', 'coal*1'],
  furnace_raw_iron_planks: ['minecraft:furnace', 'raw_iron*3', 'oak_planks*1'],
  furnace_cobblestone_lava_bucket: ['minecraft:furnace', 'cobblestone*64', 'lava_bucket*1'],
  smoker_beef_coal: ['minecraft:smoker', 'beef*9', 'coal*1'],
  blast_furnace_raw_iron_coal: ['minecraft:blast_furnace', 'raw_iron*9', 'coal*1'],
  blast_furnace_beef_coal: ['minecraft:blast_furnace', 'beef*2', 'coal*1'],
  fast_furnace_raw_iron_coal: ['msm_sample_machines:fast_furnace', 'raw_iron*9', 'coal*1'],
  grinder_cobblestone_coal: ['msm_sample_machines:grinder', 'cobblestone*4', 'coal*1'],
  grinder_gravel_coal: ['msm_sample_machines:grinder', 'gravel*4', 'coal*1'],
  grinder_wool_coal: ['msm_sample_machines:grinder', 'white_wool*5', 'coal*1'],
  grinder_bone_no_fuel: ['msm_sample_machines:grinder', 'bone*2', ''],
};

/** Cases that need only the project's files (no vanilla recipe, no vanilla tag). */
const PROJECT_ONLY = new Set([
  'grinder_cobblestone_coal',
  'grinder_gravel_coal',
  'grinder_bone_no_fuel',
]);

interface CookLog {
  readonly log: readonly { case: string; t?: number; state?: string }[];
}

const stack = (token: string) => {
  if (token === '') return null;
  const [id, count] = token.split('*');
  return { id: `minecraft:${id}`, count: Number(count ?? 1) };
};

let targets: readonly Target[] = [];
const machines = new Map<string, SimFiles>();

beforeAll(async () => {
  targets = await targetsWith(previewFactsOf);
  for (const target of targets) {
    machines.set(target.id, (await lowerFixture('sample-machines', target)).files);
  }
}, 120_000);

describe('cooking over time (B1165)', () => {
  it("plays the spike's eleven cases tick for tick on both targets", async () => {
    for (const target of targets) {
      const jar = vanillaFromJar(target);
      const spike = spikeResult<CookLog>(target, 'cook.json');
      for (const [name, [block, input, fuel]] of Object.entries(CASES)) {
        if (jar === undefined && !PROJECT_ONLY.has(name)) continue;
        const area = await screenArea(target, machines.get(target.id) as SimFiles);
        const pos = { x: 4, y: 1, z: 4 };
        area.world.set(pos, { name: block, properties: { facing: 'north', lit: 'false' } });
        const items = [stack(input), stack(fuel)].flatMap((one, slot) =>
          one === null ? [] : [{ Slot: slot, id: one.id, count: one.count }],
        );
        area.world.setBlockEntity(pos, { Items: items });
        const seen: { t: number; state: string }[] = [];
        let last = '';
        for (let t = 0; t <= 1700; t += 1) {
          if (t > 0) area.tick();
          const data = containerItems(area.world.blockEntity(pos));
          const at = (slot: number) => data.find((one) => one.slot === slot)?.stack;
          const state = `in=${shown(at(0))} fuel=${shown(at(1))} out=${shown(at(2))} lit=${area.world.get(pos)?.properties.lit}`;
          if (state !== last) {
            seen.push({ t, state });
            last = state;
          }
        }
        const expected = spike.log
          .filter((entry) => entry.case === name && entry.state !== undefined)
          .map((entry) => ({ t: entry.t as number, state: entry.state as string }));
        expect(seen, `${target.mcVersion} ${name}`).toEqual(expected);
      }
    }
  });

  it('reads the cookers: three vanilla ones, machines by their component', () => {
    expect(vanillaCooker('minecraft:furnace')).toMatchObject({
      types: ['minecraft:smelting'],
      burnRate: 1,
    });
    expect(vanillaCooker('minecraft:smoker')).toMatchObject({
      types: ['minecraft:smoking'],
      speed: 2,
      burnRate: 2,
    });
    expect(vanillaCooker('minecraft:blast_furnace')).toMatchObject({
      types: ['minecraft:blasting'],
    });
    expect(vanillaCooker('minecraft:chest')).toBeUndefined();
    expect(machineCooker('demo:grinder', { default_time: 40 })).toMatchObject({
      types: ['demo:grinder'],
      defaultTime: 40,
      speed: 1,
      power: 'fuel',
    });
    expect(machineCooker('demo:fast', { recipe_types: ['smelting'], speed: 2 })).toMatchObject({
      types: ['minecraft:smelting'],
      speed: 2,
    });
    expect(machineCooker('demo:big', { slots: { inputs: 2 } }).said).toContain('several');
  });

  it("runs a redstone machine only while powered, and fires a machine's start and finish", async () => {
    const target = targets[0] as Target;
    const files = machines.get(target.id) as SimFiles;
    for (const powered of [false, true]) {
      const area = await screenArea(target, files, { powered, vanilla: false });
      const pos = { x: 4, y: 1, z: 4 };
      area.world.set(pos, {
        name: 'msm_sample_machines:redstone_grinder',
        properties: { facing: 'north', lit: 'false' },
      });
      area.world.setBlockEntity(pos, { Items: [{ Slot: 0, id: 'minecraft:gravel', count: 1 }] });
      area.tick(20);
      const out = containerItems(area.world.blockEntity(pos)).find((one) => one.slot === 2);
      expect(out?.stack.id, String(powered)).toBe(powered ? 'minecraft:flint' : undefined);
    }
    const area = await screenArea(target, files, { vanilla: false });
    const pos = { x: 4, y: 1, z: 4 };
    area.world.set(pos, {
      name: 'msm_sample_machines:grinder',
      properties: { facing: 'north', lit: 'false' },
    });
    area.world.setBlockEntity(pos, {
      Items: [
        { Slot: 0, id: 'minecraft:gravel', count: 1 },
        { Slot: 1, id: 'minecraft:coal', count: 1 },
      ],
    });
    area.tick(25);
    expect(area.machineEvents).toEqual([
      'msm_sample_machines:grinder on_start',
      'msm_sample_machines:grinder on_finish',
    ]);
    expect(area.changed.length).toBeGreaterThan(0);
  });
});
