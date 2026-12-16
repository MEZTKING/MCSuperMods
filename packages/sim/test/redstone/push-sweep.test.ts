/**
 * The registry sweep (ADR 0138 D9; plan brief B1083): every block of each built-in target's
 * vendored block list, in its default state, gets from {@link RedstoneFactsIndex.pistonTreats},
 * `pullTreats` and `slimePullTreats` what the B1076 spike measured
 * (`docs/reference/spikes/b1076/results/<target>/push-sweep.json`), and every project block type
 * what `push-sweep-project.json` measured. The guess by name is gone: a block the facts get wrong
 * fails here by name.
 */

import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import type { RedstoneFacts, Target } from '@msm/plugin-api';
import { describe, expect, it } from 'vitest';
import { RedstoneFactsIndex } from '../../src/redstone/index.js';
import type { BlockState } from '../../src/types.js';
import { REPO_ROOT } from '../lower-fixture.js';
import { redstoneOf, targetsWith } from '../targets-with.js';

type Outcome = 'moves' | 'breaks' | 'stays' | 'stays (pops)' | 'air' | 'unplaced';

interface SweepFile {
  count: number;
  blocks: Record<string, { push: Outcome; pull: Outcome; slimePull: Outcome }>;
}

function readJson<T>(...path: string[]): T {
  return JSON.parse(readFileSync(join(REPO_ROOT, ...path), 'utf8')) as T;
}

function sweepFile(target: string, name: string): SweepFile {
  return readJson<SweepFile>('docs', 'reference', 'spikes', 'b1076', 'results', target, name);
}

/** The sweep counts a part that popped off as staying (R30). */
const AS_SWEEP: Readonly<Record<string, Outcome>> = { pops: 'stays (pops)' };

describe('the registry sweep (ADR 0138 D9)', () => {
  it('gives every vanilla block of each target its measured push, pull and slime pull', async () => {
    for (const target of await targetsWith(redstoneOf)) {
      const facts = (target as Target).redstone as RedstoneFacts;
      const index = new RedstoneFactsIndex(facts);
      const sweep = sweepFile(target.id, 'push-sweep.json');
      // The vendored block list: each block's properties and default state.
      const blocks = readJson<Record<string, [unknown, Record<string, string>]>>(
        'packages',
        'targets',
        target.id,
        'vendor',
        'mcmeta',
        'blocks.json',
      );
      expect(Object.keys(blocks).sort(), target.id).toEqual(Object.keys(sweep.blocks).sort());
      expect(facts.pistons.sweep?.tried, target.id).toBe(Object.keys(blocks).length);
      let tried = 0;
      for (const [id, [, defaults]] of Object.entries(blocks)) {
        const measured = sweep.blocks[id];
        if (measured === undefined || measured.push === 'air' || measured.push === 'unplaced') {
          expect(facts.pistons.sweep?.notTried, `${target.id}: ${id}`).toContain(id);
          continue;
        }
        tried++;
        const state: BlockState = { name: `minecraft:${id}`, properties: defaults };
        const pull = index.pullTreats(state);
        const slimePull = index.slimePullTreats(state);
        expect(
          {
            push: index.pistonTreats(state),
            pull: AS_SWEEP[pull] ?? pull,
            slimePull: AS_SWEEP[slimePull] ?? slimePull,
          },
          `${target.id}: ${id}`,
        ).toEqual({
          push: measured.push,
          pull:
            measured.pull === 'stays' && sweepPops(sweep, 'pull', id)
              ? 'stays (pops)'
              : measured.pull,
          slimePull:
            measured.slimePull === 'stays' && sweepPops(sweep, 'slimePull', id)
              ? 'stays (pops)'
              : measured.slimePull,
        });
      }
      expect(tried, target.id).toBeGreaterThan(1280);
    }
  });

  it('gives every project block type its measured outcomes', async () => {
    for (const target of await targetsWith(redstoneOf)) {
      const facts = (target as Target).redstone as RedstoneFacts;
      const index = new RedstoneFactsIndex(facts);
      const measured = sweepFile(target.id, 'push-sweep-project.json').blocks;
      // The spike's blocks: one `b1076:t_<type>` a runtime block type, and the R18 jar's crate
      // (a container) and press (a machine).
      const answers = {
        blockType: (state: BlockState) =>
          state.name.startsWith('b1076:t_') ? state.name.slice('b1076:t_'.length) : undefined,
        containerSlots: (state: BlockState) => (state.name === 'b900:crate' ? 9 : undefined),
        machine: (state: BlockState) => state.name === 'b900:press',
      };
      for (const [name, one] of Object.entries(measured)) {
        const state: BlockState = { name, properties: {} };
        const got = {
          push: index.pistonTreats(state, answers),
          pull: index.pullTreats(state, answers),
          slimePull: index.slimePullTreats(state, answers),
        };
        const want = {
          push: one.push,
          pull: one.pull === 'stays (pops)' ? 'pops' : one.pull,
          slimePull: one.slimePull === 'stays (pops)' ? 'pops' : one.slimePull,
        };
        expect(got, `${target.id}: ${name}`).toEqual(want);
      }
      // A project block the host says nothing of moves (D9), and so does one without answers.
      const plain: BlockState = { name: 'b1083:anything', properties: {} };
      expect(index.pistonTreats(plain, {})).toBe('moves');
      expect(index.pistonTreats(plain)).toBe('moves');
    }
  });

  it('keeps an extended piston in place, whatever the sweep says of the default state', async () => {
    for (const target of await targetsWith(redstoneOf)) {
      const index = new RedstoneFactsIndex((target as Target).redstone as RedstoneFacts);
      for (const name of ['minecraft:piston', 'minecraft:sticky_piston']) {
        expect(index.pistonTreats({ name, properties: { extended: 'false' } })).toBe('moves');
        expect(index.pistonTreats({ name, properties: { extended: 'true' } })).toBe('stays');
      }
    }
  });
});

/** Whether the sweep file lists `id` as popping off in `mode`. */
function sweepPops(sweep: SweepFile, mode: 'pull' | 'slimePull', id: string): boolean {
  const pops = (sweep as unknown as { pops: Record<string, string[]> }).pops;
  return pops[mode]?.includes(id) === true;
}
