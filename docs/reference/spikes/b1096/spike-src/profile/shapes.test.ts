/**
 * B1096 throwaway (copied into packages/plugins/rules/test/ only for the run, then removed): every
 * sample of `samples.ts` compiled as written and again on the script-only triggers that run on
 * Paper (`player_joined`, `any_mob_used` with a vanilla cow, `command_used`), so the generated
 * scripts name every member a rule can reach on the script route. The scripts go to
 * $B1096_SHAPES for `collect.ts`.
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { builtInTargets } from '@msm/targets';
import { it } from 'vitest';
import { compileRuleBook } from '../src/compile';
import { SAMPLES } from './samples';
import { book, PROJECT } from './support';

const OUT = process.env.B1096_SHAPES ?? '/tmp/b1096-shapes';
const WHENS: Record<string, Record<string, unknown>> = {
  asis: {},
  joined: { trigger: 'player_joined' },
  mob: { subject: 'minecraft:cow', trigger: 'any_mob_used' },
  command: { subject: 'demo:hello', trigger: 'command_used' },
};

it('writes the shapes', () => {
  mkdirSync(OUT, { recursive: true });
  const target = builtInTargets[0]?.target;
  if (target === undefined) return;
  let written = 0;
  for (const sample of SAMPLES) {
    for (const [name, when] of Object.entries(WHENS)) {
      const rules = sample.rules.map((r) =>
        name === 'asis' ? r : { ...(r as Record<string, unknown>), when },
      );
      const result = compileRuleBook(book(rules as never, sample.counters ?? []), PROJECT, target);
      if (result.script === null) continue;
      writeFileSync(join(OUT, `${sample.name}--${name}.ts`), `${result.script.join('\n')}\n`);
      written++;
    }
  }
  console.log(`B1096 shapes: ${written}`);
});
