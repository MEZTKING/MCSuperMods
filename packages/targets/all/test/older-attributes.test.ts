/**
 * The environment attributes an older target lacks (ADR 0158 A5, B1377c): every attribute a
 * current target names (`worldgen.environmentAttributes`) that an older target does not is left
 * out of a dimension type by the older target's conversion, with its sentence, so a dimension
 * type made on a current version comes with no attribute its game would refuse. The attribute
 * ids are the targets' own facts; the dimension type is made up.
 */
import type { Json, Problem } from '@msm/plugin-api';
import { describe, expect, it } from 'vitest';
import { builtInTargets } from '../src/index';

const current = builtInTargets.filter((bundle) => bundle.target.support !== 'older');
const older = builtInTargets.filter((bundle) => bundle.target.convertLowered !== undefined);

describe.each(older.map((bundle) => [bundle.target.id, bundle] as const))(
  'environment attributes on %s',
  (_id, { target }) => {
    const own = new Set(target.worldgen.environmentAttributes ?? []);
    const newer = [
      ...new Set(current.flatMap((bundle) => bundle.target.worldgen.environmentAttributes ?? [])),
    ]
      .filter((id) => !own.has(id))
      .sort();

    it('leaves out every attribute only a current target has, each with a sentence', () => {
      expect(newer.length).toBeGreaterThan(0);
      const attributes: Record<string, Json> = Object.fromEntries(newer.map((id) => [id, 1]));
      const convert = target.convertLowered;
      if (convert === undefined) throw new Error('filtered on convertLowered');
      const { files, problems } = convert([
        {
          path: 'data/demo/dimension_type/made_up.json',
          layer: 'datapack',
          contents: { ambient_light: 0, attributes },
        },
      ]);
      const left = ((files[0]?.contents ?? {}) as { attributes?: Record<string, Json> }).attributes;
      expect(Object.keys(left ?? {}).filter((id) => !own.has(id))).toEqual([]);
      expect(problems.map((problem: Problem) => problem.severity)).toEqual(
        newer.map(() => 'warning'),
      );
      for (const id of newer) {
        expect(problems.map((problem) => problem.message).join('\n')).toContain(
          id.replace(/^minecraft:/, ''),
        );
      }
    });
  },
);
