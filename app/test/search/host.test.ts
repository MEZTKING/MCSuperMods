/**
 * The search host over the real built-in registry (B660): the static, vanilla and project layers
 * built on this thread as the worker builds them, queries reaching the plugins' words, the jar's
 * made-up names, the open mod's things and the answer reader; folding of tiles and cards; the
 * build timings within generous multiples of ADR 0124 D3's budgets.
 *
 * The timings are the fastest of up to three runs against the same limits (B1355, the plan's
 * D-i): a run on a loaded machine is built again rather than given a longer limit, and a run
 * within the limits ends the measure at once, so a quiet machine builds each layer once.
 */

import type { SearchAnswer, SearchHitSlim } from '@msm/search';
import { beforeAll, describe, expect, it } from 'vitest';
import type { SearchOutbound, SlimAnswer, StaticSpec } from '../../src/renderer/src/search/client';
import { validateAnswer } from '../../src/renderer/src/search/host';
import { gatherSearchData } from '../../src/renderer/src/search/plugin-data';
import { collectStatic } from '../../src/renderer/src/search/sources';
import { projectEntries, projectThings } from '../../src/renderer/src/search/sources/project';
import { vanillaLayer } from '../../src/renderer/src/search/sources/vanilla';
import {
  appLists,
  builtInPlugins,
  factsOf,
  madeUpNames,
  projectWith,
  registriesOf,
  syncHost,
  TARGET_IDS,
} from './fixtures';

const TARGET = TARGET_IDS[TARGET_IDS.length - 1] as string;
let spec: StaticSpec;
let run: ReturnType<typeof syncHost>;
const built: Record<string, number> = {};
let token = 1;

/** The limits (generous multiples of the budgets: 150 ms static, 250 ms vanilla, an answer). */
const LIMITS = { static: 1500, vanilla: 2500, answer: 500 } as const;
/** How many runs a timing may take before its fastest is held to the limit. */
const RUNS = 3;

/**
 * The fastest of up to `RUNS` readings of `measure`, stopping at the first within `limit`; the
 * limit itself is never changed.
 */
const fastest = (limit: number, measure: () => number): number => {
  let best = Number.POSITIVE_INFINITY;
  for (let attempt = 0; attempt < RUNS && best >= limit; attempt++) {
    best = Math.min(best, measure());
  }
  return best;
};

const ask = (text: string, mode: 'very-easy' | 'easy' | 'advanced' = 'easy'): SlimAnswer => {
  const asked = token++;
  run.send({ type: 'query', token: asked, request: { text, mode } });
  const answer = run.out.find(
    (message): message is Extract<SearchOutbound, { type: 'answer' }> =>
      message.type === 'answer' && message.token === asked,
  );
  if (answer === undefined) throw new Error(`No answer to ${text}`);
  return answer.answer;
};
const ranked = (answer: SlimAnswer): SearchHitSlim[] => [
  ...answer.best,
  ...answer.sections.flatMap((section) => section.hits),
];
const topIds = (answer: SlimAnswer, n = 3): string[] =>
  ranked(answer)
    .slice(0, n)
    .map((hit) => hit.id);

beforeAll(async () => {
  const lists = await appLists();
  const data = await gatherSearchData(builtInPlugins);
  spec = collectStatic({ plugins: builtInPlugins, target: factsOf(TARGET), data, lists });
  run = syncHost();
  run.send({ type: 'static', spec });
  const vanilla = vanillaLayer(registriesOf(TARGET), madeUpNames());
  const vanillaMessage = {
    type: 'layer',
    layer: 'vanilla',
    entries: vanilla.entries,
    things: vanilla.things,
    protect: vanilla.protect,
  } as const;
  run.send(vanillaMessage);
  const project = projectWith([
    { id: 'gems:ruby_sword', kind: 'msm:item', data: { display_name: 'Ruby Sword' } },
    { id: 'gems:ruby_block', kind: 'msm:block', data: { display_name: 'Block of Ruby' } },
  ]);
  run.send({
    type: 'layer',
    layer: 'project',
    entries: projectEntries({ project, problems: [] }),
    things: projectThings(project),
  });
  for (const message of run.out) if (message.type === 'built') built[message.layer] = message.ms;
  // A layer over its limit on this run is built again on a fresh host, up to `RUNS` in all.
  const rebuilt = (layer: 'static' | 'vanilla'): number => {
    const again = syncHost();
    again.send({ type: 'static', spec });
    if (layer === 'vanilla') again.send(vanillaMessage);
    const message = again.out.find((m) => m.type === 'built' && m.layer === layer);
    return message?.type === 'built' ? message.ms : Number.POSITIVE_INFINITY;
  };
  for (const layer of ['static', 'vanilla'] as const) {
    const first = built[layer];
    if (first === undefined) continue;
    let runs = 0;
    built[layer] = fastest(LIMITS[layer], () => (runs++ === 0 ? first : rebuilt(layer)));
  }
});

describe('the search host', () => {
  it('builds every layer and reports how long each took', () => {
    expect(Object.keys(built).sort()).toEqual(['project', 'static', 'vanilla']);
    // Generous multiples of the budgets, each the fastest of up to three runs (see the top).
    expect(built.static).toBeLessThan(LIMITS.static);
    expect(built.vanilla).toBeLessThan(LIMITS.vanilla);
    expect(run.out.some((message) => message.type === 'failed')).toBe(false);
  });

  it('finds a flow through the plugins’ words in either spelling', () => {
    for (const text of ['armour', 'armor']) {
      const top = topIds(ask(text));
      expect(
        top.some((id) => id === 'flow:gear-set' || id === 'tile:armour'),
        `${text}: ${top}`,
      ).toBe(true);
    }
  });

  it('reads answers from the words into the flow', () => {
    const answer = ask('a blue sword');
    const weapon = ranked(answer).find((hit) => hit.id === 'flow:weapon');
    expect(weapon, topIds(answer, 6).join()).toBeDefined();
    expect(Object.keys(weapon?.answers ?? {}).length).toBeGreaterThan(0);
  });

  it('finds Minecraft’s own things by the jar’s names, by id and with a typo', () => {
    expect(topIds(ask('minecraft:iron_ingot'), 1)).toEqual(['vanilla:thing:iron_ingot']);
    expect(topIds(ask('Test Metal Bar'))).toContain('vanilla:thing:iron_ingot');
    expect(topIds(ask('creper', 'advanced'), 5)).toContain('vanilla:mob:creeper');
  });

  it('finds the open mod’s things', () => {
    expect(topIds(ask('ruby sword'))).toContain('project:element:gems:ruby_sword');
  });

  it('shows a one-flow tile, its card and its flow as one result', () => {
    for (const text of ['wood set', 'vehicle', 'make a car']) {
      const hits = ranked(ask(text, 'very-easy')).map((hit) => hit.id);
      expect(
        hits.filter((id) => id === 'flow:wood-set' || id === 'card:wood-set').length,
      ).toBeLessThanOrEqual(1);
      expect(
        hits.filter((id) => id === 'tile:vehicle' || id === 'card:vehicle').length,
      ).toBeLessThanOrEqual(1);
    }
  });

  it('answers a query quickly once built (the dictionary is warm)', () => {
    const answers = run.out.filter((message) => message.type === 'answer');
    const last = answers[answers.length - 1];
    if (last?.type !== 'answer') throw new Error('no answer yet');
    let runs = 0;
    // The first reading is the last answer so far; a reading again asks the earlier test's last
    // query, as warm as it was.
    const ms = fastest(LIMITS.answer, () => {
      if (runs++ === 0) return last.ms;
      ask('make a car', 'very-easy');
      const again = run.out[run.out.length - 1];
      return again?.type === 'answer' ? again.ms : Number.POSITIVE_INFINITY;
    });
    expect(ms).toBeLessThan(LIMITS.answer);
  });

  it('never throws on odd text', () => {
    for (const text of ['', '   ', '>', '#', '@@@', 'a'.repeat(400), '\u0000', 'minecraft:']) {
      const answer: SlimAnswer | SearchAnswer = ask(text);
      expect(Array.isArray(answer.best)).toBe(true);
    }
  });
});

describe('the wizard’s check of an answer', () => {
  it('passes answers in range and refuses others', () => {
    const flows = spec.flows;
    const [starter, flow] = Object.entries(flows).find(([, f]) =>
      f.parameters.some((p) => p.type === 'number' && p.max !== undefined),
    ) as [string, (typeof flows)[string]];
    const number = flow.parameters.find((p) => p.type === 'number' && p.max !== undefined);
    if (number?.type !== 'number' || number.max === undefined)
      throw new Error('no number question');
    expect(validateAnswer(flows, starter, number.id, number.max)).toBe(true);
    expect(validateAnswer(flows, starter, number.id, number.max + 1000)).toBe(false);
    expect(validateAnswer(flows, starter, number.id, 'ten')).toBe(false);
    expect(validateAnswer(flows, starter, 'no-such-question', 1)).toBe(true);
    const name = flows.weapon?.parameters.find((p) => p.type === 'string');
    if (name?.type === 'string' && name.maxLength !== undefined) {
      expect(validateAnswer(flows, 'weapon', name.id, 'x'.repeat(name.maxLength + 1))).toBe(false);
    }
  });
});
