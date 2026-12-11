/**
 * The structures part (B1310; ADR 0155 D6, D8, A2, EL14): made-up structure jobs through the
 * assembler with the real part and a fake writer that records what it is given.
 */

import type { BedrockLowering, BedrockStructureJob } from '@msm/plugin-api';
import { beforeAll, describe, expect, it } from 'vitest';
import { build, plan } from '../../src/bedrock-addon/assemble';
import type { BedrockAddonInput } from '../../src/bedrock-addon/index';
import { buildStructures } from '../../src/bedrock-addon/parts/structures';
import {
  element,
  inputOf,
  loadAddons,
  type TargetAddon,
  targetAddon,
  versionWords,
} from './helpers';

beforeAll(...loadAddons);

/** A building's lowering holding one structure job (what the structures plugin gives). */
function structureLowering(
  addon: TargetAddon,
  name: string,
  job: BedrockStructureJob,
): BedrockLowering {
  return {
    files: [
      {
        pack: 'behaviour',
        path: `${addon.facts.paths.behaviour.structures}/ruby_mod/${name}${addon.facts.paths.extensions.structure}`,
        contents: { structure: job },
      },
    ],
    entries: [],
    leftOut: [],
  };
}

/** A job of one row along x: the palette index of each position (-1 for nothing). */
function row(palette: string[], indices: number[]): BedrockStructureJob {
  return { size: [indices.length, 1, 1], palette, blocks: Int32Array.from(indices) };
}

/** An input whose writer records each job and answers its size as bytes. */
function recording(
  addon: TargetAddon,
  jobs: BedrockStructureJob[],
  elements: Parameters<typeof inputOf>[1],
): BedrockAddonInput {
  return inputOf(addon, elements, {
    writeMcstructure: (job) => {
      jobs.push(job);
      return Uint8Array.from(job.size);
    },
  });
}

/** Only this part is real; the others answer nothing and are not asked. */
const parts = { structures: buildStructures };

describe('the structures part', () => {
  it('writes a made-up template through the writer, whole', async () => {
    const addon = await targetAddon('plain');
    const jobs: BedrockStructureJob[] = [];
    const job = row(['minecraft:stone', 'minecraft:oak_stairs[facing=east]'], [0, 1, -1, 0]);
    const input = recording(addon, jobs, [
      element('minecraft:structure_template', 'ruby_mod:hut', structureLowering(addon, 'hut', job)),
    ]);
    const result = build(input, { parts });
    expect(result.plan.goes).toEqual([
      { id: 'ruby_mod:hut', kind: 'minecraft:structure_template' },
    ]);
    expect(result.plan.leftOut).toEqual([]);
    expect(result.plan.counts.structures).toBe(1);
    expect(jobs).toHaveLength(1);
    expect(jobs[0]?.palette).toEqual(job.palette);
    expect([...(jobs[0]?.blocks ?? [])]).toEqual([0, 1, -1, 0]);
    expect(result.origins).toContainEqual({
      pack: 'behaviour',
      path: 'structures/ruby_mod/hut.mcstructure',
      from: { element: { id: 'ruby_mod:hut', kind: 'minecraft:structure_template' } },
    });
  });

  it('writes nothing in plan mode, and says the same', async () => {
    const addon = await targetAddon('plain');
    const jobs: BedrockStructureJob[] = [];
    const input = recording(addon, jobs, [
      element(
        'msm:building',
        'ruby_mod:tower',
        structureLowering(addon, 'tower', row(['minecraft:stone'], [0, 0])),
      ),
    ]);
    const planned = plan(input, { parts });
    expect(planned.goes).toEqual([{ id: 'ruby_mod:tower', kind: 'msm:building' }]);
    expect(jobs).toEqual([]);
  });

  it('leaves out a structure larger than Bedrock takes', async () => {
    const addon = await targetAddon('plain');
    const [mx, my, mz] = addon.facts.structures.maxSize;
    const jobs: BedrockStructureJob[] = [];
    const big: BedrockStructureJob = {
      size: [(mx ?? 0) + 1, 1, 1],
      palette: ['minecraft:stone'],
      blocks: new Int32Array((mx ?? 0) + 1),
    };
    const input = recording(addon, jobs, [
      element('msm:building', 'ruby_mod:wall', structureLowering(addon, 'wall', big)),
    ]);
    const result = build(input, { parts });
    expect(result.plan.goes).toEqual([]);
    expect(result.plan.leftOut).toEqual([
      {
        element: { id: 'ruby_mod:wall', kind: 'msm:building' },
        reason: 'too-large',
        words: `It is ${(mx ?? 0) + 1} by 1 by 1 blocks, and Bedrock takes structures of at most ${mx} by ${my} by ${mz}.`,
      },
    ]);
    expect(jobs).toEqual([]);
  });

  it('writes a block Bedrock has only in a newer version as air and names it (A2)', async () => {
    const addon = await targetAddon('ahead');
    const jobs: BedrockStructureJob[] = [];
    const job = row(
      ['minecraft:stone', 'minecraft:calcite_slab[type=top]', 'minecraft:calcite_slab'],
      [0, 1, 2, 2],
    );
    const input = recording(addon, jobs, [
      element('minecraft:structure_template', 'ruby_mod:hut', structureLowering(addon, 'hut', job)),
    ]);
    const result = build(input, { parts });
    expect(result.plan.goesWithChanges).toEqual([
      { id: 'ruby_mod:hut', kind: 'minecraft:structure_template' },
    ]);
    expect(result.plan.leftOut).toEqual([
      {
        element: { id: 'ruby_mod:hut', kind: 'minecraft:structure_template' },
        part: 'its blocks of minecraft:calcite_slab',
        reason: 'not-in-paired-version',
        words: `3 blocks of minecraft:calcite_slab become air: Bedrock ${versionWords(addon)} has no block called minecraft:calcite_slab.`,
      },
    ]);
    expect(jobs[0]?.palette).toEqual(['minecraft:stone', 'minecraft:air', 'minecraft:air']);
    expect([...(jobs[0]?.blocks ?? [])]).toEqual([0, 1, 2, 2]);
  });

  it("counts blocks that come back as the table's nearest block", async () => {
    const addon = await targetAddon('plain');
    const jobs: BedrockStructureJob[] = [];
    const job = row(
      ['minecraft:melon_stem[age=7]', 'minecraft:melon_stem', 'minecraft:moving_piston'],
      [0, 1, 2],
    );
    const result = build(
      recording(addon, jobs, [
        element('msm:building', 'ruby_mod:den', structureLowering(addon, 'den', job)),
      ]),
      { parts },
    );
    expect(result.plan.leftOut.map((line) => [line.part, line.reason, line.words])).toEqual([
      [
        'its blocks of minecraft:melon_stem',
        'block-state',
        '1 block of minecraft:melon_stem becomes minecraft:attached_melon_stem on Bedrock, its nearest block.',
      ],
      [
        'its blocks of minecraft:moving_piston',
        'missing-name',
        '1 block of minecraft:moving_piston becomes air: Bedrock has no block called minecraft:moving_piston.',
      ],
    ]);
    // The writer is given the Java state; the table stands in for it.
    expect(jobs[0]?.palette).toEqual([
      'minecraft:melon_stem[age=7]',
      'minecraft:melon_stem',
      'minecraft:air',
    ]);
  });

  it("writes the project's own blocks as air and says why", async () => {
    const addon = await targetAddon('plain');
    const jobs: BedrockStructureJob[] = [];
    const job = row(['ruby_mod:ruby_block', 'minecraft:air'], [0, 0, 1]);
    const result = build(
      recording(addon, jobs, [
        element('msm:building', 'ruby_mod:den', structureLowering(addon, 'den', job)),
      ]),
      { parts },
    );
    expect(result.plan.leftOut.map((line) => [line.part, line.reason, line.words])).toEqual([
      [
        'its blocks of ruby_mod:ruby_block',
        'missing-name',
        '2 blocks of ruby_mod:ruby_block become air: Bedrock has no block called ruby_mod:ruby_block.',
      ],
    ]);
    expect(jobs[0]?.palette).toEqual(['minecraft:air', 'minecraft:air']);
  });

  it('gives the same jobs twice', async () => {
    const addon = await targetAddon('ahead');
    const run = () => {
      const jobs: BedrockStructureJob[] = [];
      const job = row(['minecraft:icicle', 'minecraft:snow_bricks', 'minecraft:stone'], [0, 1, 2]);
      const result = build(
        recording(addon, jobs, [
          element('msm:building', 'ruby_mod:den', structureLowering(addon, 'den', job)),
        ]),
        { parts },
      );
      return { jobs, report: result.report };
    };
    const first = run();
    expect(first).toEqual(run());
    expect(first.jobs[0]?.palette).toEqual([
      'minecraft:icicle',
      'minecraft:air',
      'minecraft:stone',
    ]);
  });
});
