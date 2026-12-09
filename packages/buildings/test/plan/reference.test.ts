import { mkdirSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { blockCount, checkLimits } from '../../src';
import { buildPlan, checkBuildingPlan } from '../../src/plan';
import { picture } from './picture';
import { REFERENCE_PLANS } from './reference-plans';
import { BUILDING_BLOCKS, COLOURS, fingerprint, pictureColour, STATES } from './target';

/**
 * The reference plans as this generator builds them on the tests' made-up target: blocks, box and
 * a fingerprint of the blocks and palette. A change of the generator changes these on purpose;
 * the pictures in `docs/reference/copy-a-building/plans/` are then drawn again with
 * `UPDATE_PLAN_PICTURES=1 pnpm --filter @msm/buildings exec vitest run test/plan/reference.test.ts`.
 */
const PINNED: Record<string, readonly [blocks: number, size: string, fingerprint: string]> = {
  '01-gabled-cottage': [260, '11 by 10 by 8', '83da3191'],
  '02-l-farmhouse': [907, '16 by 13 by 17', '0107c85c'],
  '03-terrace': [1952, '24 by 18 by 9', 'dcc7fdff'],
  '04-round-tower': [903, '11 by 32 by 11', '12c6b009'],
  '05-church': [1589, '11 by 29 by 27', 'ffc5b5e5'],
  '05b-church-with-spire': [1673, '11 by 35 by 27', 'ebc2d5e7'],
  '06-modern-box': [731, '14 by 10 by 10', '511ad39f'],
  '07-gambrel-barn': [828, '12 by 12 by 18', 'c17b2943'],
  '08-lighthouse': [713, '7 by 32 by 7', '880c485e'],
  '09-castle-keep': [1902, '14 by 23 by 14', 'ed0fcec6'],
  '10-pagoda': [1278, '15 by 24 by 15', 'f5fecec2'],
  '11-office-block': [5251, '16 by 62 by 12', 'f5f7f280'],
  '12-windmill-tower': [719, '11 by 24 by 11', '6752209f'],
  '12b-windmill-with-sails': [813, '19 by 24 by 12', '737a667d'],
};

const build = (id: string) => {
  const reference = REFERENCE_PLANS.find((entry) => entry.id === id);
  if (reference === undefined) throw new Error(`No reference plan ${id}.`);
  return buildPlan(reference.plan, STATES, COLOURS, BUILDING_BLOCKS);
};

describe('the reference plans', () => {
  it('are the twelve buildings, the church with a spire and the windmill with sails', () => {
    expect(REFERENCE_PLANS.map((entry) => entry.id)).toEqual(Object.keys(PINNED));
    expect(REFERENCE_PLANS).toHaveLength(14);
  });

  for (const reference of REFERENCE_PLANS) {
    it(`${reference.id} passes the check and builds the pinned blocks`, () => {
      const checked = checkBuildingPlan(reference.plan);
      expect(checked).toEqual({ ok: true, value: reference.plan });
      const built = build(reference.id);
      expect(checkLimits(built)).toEqual([]);
      expect([blockCount(built.blocks), built.size.join(' by '), fingerprint(built)]).toEqual(
        PINNED[reference.id],
      );
      expect(fingerprint(build(reference.id))).toBe(fingerprint(built));
    });
  }

  it('rebuilds the largest of them inside 300 ms', () => {
    let largest = REFERENCE_PLANS[0] as (typeof REFERENCE_PLANS)[number];
    let most = 0;
    for (const reference of REFERENCE_PLANS) {
      const count = blockCount(build(reference.id).blocks);
      if (count > most) {
        most = count;
        largest = reference;
      }
    }
    const times: number[] = [];
    for (let run = 0; run < 7; run += 1) {
      const started = performance.now();
      build(largest.id);
      times.push(performance.now() - started);
    }
    times.sort((a, b) => a - b);
    const median = times[3] as number;
    console.log(
      `B1120 largest reference plan: ${largest.id}, ${most} blocks, rebuilt in ${median.toFixed(1)} ms (median of 7; slowest ${(times[6] as number).toFixed(1)} ms)`,
    );
    expect(largest.id).toBe('11-office-block');
    expect(times[6] as number).toBeLessThan(300);
  });

  it.runIf(process.env.UPDATE_PLAN_PICTURES === '1')(
    'draws its pictures',
    { timeout: 120_000 },
    () => {
      const folder =
        process.env.PLAN_PICTURES_DIR ??
        fileURLToPath(
          new URL('../../../../docs/reference/copy-a-building/plans/', import.meta.url),
        );
      mkdirSync(folder, { recursive: true });
      for (const reference of REFERENCE_PLANS) {
        const built = build(reference.id);
        for (const view of ['front_right', 'back_left'] as const) {
          writeFileSync(
            `${folder}/${reference.id}-${view}.png`,
            picture(built, pictureColour, view),
          );
        }
        console.log(
          `| ${reference.id} | ${blockCount(built.blocks)} | ${built.size.join(' by ')} | ${fingerprint(built)} |`,
        );
      }
    },
  );
});
