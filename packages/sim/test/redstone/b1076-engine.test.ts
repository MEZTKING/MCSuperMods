/**
 * The B1076 spike's cases for the engine after the spike (plan brief B1092), played tick for tick
 * on both targets through `b1076.ts`: quasi-connectivity (R25, R26), sticking and structures
 * (R27 to R29), attached parts (R31), the torch burnout (R33), priorities (R34), a part set by a
 * command (R39) and the four contraptions (R32). Each case matches, or is named with its cause in
 * `not-matched/pistons.ts` ({@link PISTONS_B1076}, {@link PISTONS_B1076_ON}); a named case that
 * starts to match fails, so the names stay true. `command_lever` is also played turned 90
 * degrees.
 */

import type { RedstoneFacts, Target } from '@msm/plugin-api';
import { beforeAll, describe, expect, it } from 'vitest';
import { redstoneOf, targetsWith } from '../targets-with.js';
import { type B1076Case, type B1076Subject, loadB1076Cases, playB1076Case } from './b1076.js';
import { type PlayResult, turnCase } from './harness.js';
import { PISTONS_B1076, PISTONS_B1076_ON } from './not-matched/pistons.js';

/** The cases B1092 plays, by subject (all of `contraptions`). */
const CASES: Readonly<Partial<Record<B1076Subject, readonly string[] | 'all'>>> = {
  qc: ['qc_sources', 'qc_wakes', 'qc_others'],
  sticking: [
    'stick_faces',
    'stick_pairs',
    'stick_kinds',
    'stick_ground',
    'limit_column',
    'limit_mixed',
    'limit_in_the_way',
    'pistons_in_structure',
    'structures_meet',
  ],
  attached: ['attached_stone', 'attached_slime', 'attached_honey'],
  timing: ['burnout_window', 'burnout_recovery', 'priority_race'],
  commands: ['command_lever'],
  contraptions: 'all',
};

/** Played turned 90 degrees too (with their commands turned). */
const TURNED = new Set(['command_lever']);

let targets: readonly { id: string; facts: RedstoneFacts }[] = [];
beforeAll(async () => {
  targets = ((await targetsWith(redstoneOf)) as Target[]).map((target) => ({
    id: target.id,
    facts: target.redstone as RedstoneFacts,
  }));
});

function casesOf(id: string): B1076Case[] {
  const out: B1076Case[] = [];
  for (const [subject, names] of Object.entries(CASES) as [B1076Subject, readonly string[]][]) {
    const all = loadB1076Cases(id, subject);
    if ((names as unknown) === 'all') out.push(...all);
    else
      for (const name of names) {
        const one = all.find((c) => c.name === name);
        expect(one, `${id} ${name}`).toBeDefined();
        if (one !== undefined) out.push(one);
      }
  }
  return out;
}

function firstDifference(result: PlayResult): string | undefined {
  const first = result.mismatches[0];
  if (first !== undefined)
    return `tick ${first.tick} at ${first.pos}: game ${first.game}, engine ${first.engine}`;
  if (result.unplayable.length > 0) return `cannot play ${result.unplayable.join(', ')}`;
  return undefined;
}

describe('the B1076 spike’s cases through the engine (B1092)', () => {
  // Some seconds alone, more beside the other test files on a busy machine (5 s timed out).
  it('plays every case tick for tick on both targets, but the named ones', {
    timeout: 30_000,
  }, () => {
    const report: string[] = [];
    let played = 0;
    let matched = 0;
    for (const { id, facts } of targets) {
      const version = id.replace(/^mc-/, '');
      for (const one of casesOf(id)) {
        const named = PISTONS_B1076[one.name] ?? PISTONS_B1076_ON[version]?.[one.name];
        const runs: [string, B1076Case][] = [['as recorded', one]];
        if (TURNED.has(one.name)) {
          const turned = turnCase(one, { commands: true });
          expect(turned, one.name).toBeDefined();
          runs.push(['turned 90', { ...one, ...turned } as B1076Case]);
        }
        for (const [how, run] of runs) {
          played++;
          const difference = firstDifference(playB1076Case(run, id, facts));
          if (difference === undefined) {
            matched++;
            if (named !== undefined) report.push(`${id} ${one.name} ${how} is named but matches`);
          } else if (named === undefined) {
            report.push(`${id} ${one.name} ${how}: ${difference}`);
          }
        }
      }
    }
    console.log(`B1076 engine cases: ${matched} of ${played} runs match tick for tick`);
    expect(report).toEqual([]);
  });

  it('names only cases it plays', () => {
    for (const { id } of targets) {
      const names = new Set(casesOf(id).map((one) => one.name));
      const version = id.replace(/^mc-/, '');
      for (const name of [
        ...Object.keys(PISTONS_B1076),
        ...Object.keys(PISTONS_B1076_ON[version] ?? {}),
      ]) {
        expect(names.has(name), `${id} ${name}`).toBe(true);
      }
    }
  });
});
