/**
 * B907: the showroom's runner plays every contraption to its expectations on both targets, as
 * B905's `showroom-plays.test.ts` proves them from the lowered files: what the showroom shows is
 * what the tests prove.
 */
import type { RedstoneFacts, Target } from '@msm/plugin-api';
import { REDSTONE_CONTRAPTIONS } from '@msm/plugin-library';
import { describe, expect, it } from 'vitest';
import { ContraptionRun, templateOf } from '../../../src/renderer/src/redstone/contraption-run';
import { targetsWith } from '../../helpers/target-with';

/** The targets with redstone facts, which the signal engine runs on (ADR 0158 D9: none on an older one). */
const TARGETS: readonly Target[] = targetsWith((target) => target.redstone).map(
  (bundle) => bundle.target,
);

describe("the showroom's runner (B907)", () => {
  it.each(REDSTONE_CONTRAPTIONS.map((one) => [one.example.id, one] as const))(
    '%s plays its steps to its expectations on both targets',
    async (_id, contraption) => {
      const entry = contraption.example.showroom;
      if (entry === undefined) throw new Error('no showroom entry');
      for (const target of TARGETS) {
        const bundle = await contraption.example.build({
          namespace: 'showcase',
          projectName: 'showcase',
          target,
          values: {},
        });
        const template = templateOf(bundle);
        expect(template).not.toBeNull();
        const run = new ContraptionRun({
          facts: target.redstone as RedstoneFacts,
          data: template?.data,
          entry,
        });
        expect(run.tick).toBe(0);
        const expectations = entry.expect ?? [];
        const failed: string[] = [];
        const check = (tick: number): void => {
          for (const one of expectations) {
            if (one.tick !== tick) continue;
            const state = run.stateAt([...one.pos] as [number, number, number]);
            for (const [key, value] of Object.entries(one.state)) {
              if (state?.properties[key] !== value) {
                failed.push(
                  `tick ${tick} at ${one.pos.join(',')}: ${key} ${state?.properties[key]}`,
                );
              }
            }
          }
        };
        check(-1);
        const last = Math.max(0, ...expectations.map((one) => one.tick));
        while (run.tick <= last) {
          const now = run.tick;
          run.step();
          check(now);
        }
        expect(failed, `${contraption.example.id} on ${target.mcVersion}`).toEqual([]);
      }
    },
    60_000,
  );
});
