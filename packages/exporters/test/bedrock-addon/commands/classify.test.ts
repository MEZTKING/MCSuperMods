/**
 * How much of MSM's own command text goes to Bedrock (ADR 0155 D13 and A10, B1309): each of the
 * command forms MSM's lowerings write (`CommandFacts.forms`), filled with plain values, and every
 * function of the library's starters and examples, classified by the real translator. B1300's
 * counts were upper bounds (94 of 154 forms with a root of the same name; 23 of 91 library
 * functions left out); the counts here are the translator's.
 */
import { requireSyncResult } from '@msm/core';
import type { Element, ExampleProject, ProjectStarter } from '@msm/plugin-api';
import { libraryExamples, libraryStarters } from '@msm/plugin-library';
import { beforeAll, describe, expect, it } from 'vitest';
import { translateFunction } from '../../../src/bedrock-addon/parts/commands/index';
import { bedrockTargets, targetsWithout } from '../../targets-with';
import { inputOf, settingOf, translate } from './support';

/** The built-in targets Export for Bedrock runs on (an older target has no add-on facts). */
const TARGETS = bedrockTargets().map((bundle) => bundle.target.id);
/** The built-in targets without add-on facts, where Export for Bedrock is not offered. */
const WITHOUT = targetsWithout((target) => target.loadBedrockAddonFacts).map(
  (bundle) => bundle.target.id,
);

/** Plain values for the placeholders of MSM's command forms, by name. */
const VALUES: Readonly<Record<string, string>> = {
  advancement: 'demo:goal',
  amount: '1',
  amplifier: '0',
  anchor: '@s',
  attribute: 'minecraft:max_health',
  block: 'minecraft:stone',
  block_data: '{}',
  block_path: 'Items',
  block_predicate: 'minecraft:stone',
  block_slot: 'container.0',
  boolean: 'true',
  bossbar: 'demo:bar',
  bossbar_colour: 'red',
  bossbar_style: 'progress',
  collision: 'never',
  colour: 'red',
  command: 'say hi',
  comparison: '<',
  count: '1',
  criterion: 'dummy',
  damage: '1',
  death_messages: 'never',
  dialog: 'demo:talk',
  difficulty: 'easy',
  dimension: 'minecraft:overworld',
  display_name: '"Shown"',
  distance: '5',
  effect: 'minecraft:speed',
  entities: '@e',
  entity: '@s',
  entity_data: '{}',
  entity_type: 'minecraft:pig',
  function: 'demo:run',
  game_mode: 'survival',
  hide_particles: 'true',
  holder: '@s',
  holders: '@a',
  item: 'minecraft:stone',
  item_modifier: 'demo:change',
  item_predicate: 'minecraft:stone',
  item_slot: 'weapon.mainhand',
  item_slots: 'weapon.*',
  loot_table: 'demo:loot',
  max: '10',
  max_count: '1',
  members: '@a',
  min: '1',
  modifier: 'demo:boost',
  name_tags: 'never',
  nbt: '{}',
  nbt_path: 'value',
  number_format: 'blank',
  objective: 'points',
  operation: 'add_value',
  particle: 'minecraft:flame',
  players: '@a',
  predicate: 'demo:check',
  profession: 'minecraft:farmer',
  range: '1..5',
  render_type: 'integer',
  rule: 'pvp',
  rule_value: 'true',
  scale: '1',
  score: '1',
  score_operation: '+=',
  seconds: '10',
  slot: 'sidebar',
  sound: 'minecraft:entity.pig.ambient',
  source: 'master',
  source_path: 'Pos',
  speed: '0',
  storage: 'demo:store',
  structure: 'minecraft:village_plains',
  tag: 'playing',
  team: 'red',
  template: 'demo:house',
  text: '"Hi"',
  ticks: '20',
  value: '1',
  villager_type: 'minecraft:plains',
  weather: 'clear',
  width: '10',
};

/** A form filled: required placeholders with plain values, optional ones left out. */
function fill(form: string): string {
  return form
    .replace(/\s*\[\w+\]/g, '')
    .replace(/<(\w+)>/g, (_whole, name: string) => {
      const base = name.replace(/_\d+$/, '');
      if (/^(x|y|z|dx|dy|dz)\d?$/.test(base)) return '0';
      return VALUES[base] ?? '';
    })
    .replace(/<offers>/g, '');
}

/** Builds a starter or example with every parameter at its default. */
function build(
  entry: ProjectStarter | ExampleProject,
  target: Parameters<ProjectStarter['build']>[0]['target'],
) {
  const parameters = 'parameters' in entry ? (entry.parameters ?? []) : [];
  const values = Object.fromEntries(parameters.map((one) => [one.id, one.default]));
  return requireSyncResult(
    entry.build({ namespace: 'demo', projectName: 'Demo', target, values }),
    entry.id,
  );
}

describe("MSM's own command text on Bedrock (ADR 0155 D13, A10)", () => {
  it.each(TARGETS)("classifies each of MSM's command forms on %s", async (id) => {
    const setting = await settingOf(id);
    const forms = Object.entries(setting.target.commands?.forms ?? {});
    expect(forms).toHaveLength(154);
    const carried = forms.filter(([, form]) => 'text' in translate(setting, fill(form)));
    const missing = forms.filter(
      ([, form]) => /<\w+>/.test(fill(form)) || fill(form).includes('  '),
    );
    expect(missing.map(([name]) => name)).toEqual([]);
    // B1300: 94 forms have a Bedrock root of the same name, an upper bound.
    expect(carried.length).toBeLessThanOrEqual(94);
    expect(carried.length).toBe(CARRIED_FORMS);
  });

  /**
   * The counts are made once in `beforeAll`: building the whole library takes several seconds
   * on a busy machine, and a test should not be timed with it.
   */
  const counts = new Map<string, { total: number; leftOut: number }>();
  beforeAll(async () => {
    for (const id of TARGETS) counts.set(id, await libraryCounts(id));
  }, 180_000);

  it.each(TARGETS)("classifies the library's functions on %s", (id) => {
    expect(counts.get(id)).toEqual(LIBRARY_FUNCTIONS);
  });

  it.runIf(WITHOUT.length > 0).each(WITHOUT)(
    'classifies nothing on %s, which has no Bedrock add-on facts to read the forms by',
    async (id) => {
      await expect(settingOf(id)).rejects.toThrow(`no conversion facts on ${id}`);
    },
  );
});

/** The library's functions on one target, and how many of them are left out. */
async function libraryCounts(id: string): Promise<{ total: number; leftOut: number }> {
  const setting = await settingOf(id);
  let total = 0;
  let leftOut = 0;
  for (const entry of [...libraryStarters, ...libraryExamples]) {
    if (entry.supports !== undefined && !entry.supports(setting.target)) continue;
    const bundle = build(entry, setting.target);
    const elements: Element[] = bundle.elements.map((one) => ({
      formatVersion: 1,
      id: one.id,
      kind: one.kind,
      data: one.data,
      meta: { createdAt: '2026-12-11T00:00:00.000Z' },
    }));
    const functions = elements.filter((one) => one.kind === 'minecraft:function');
    if (functions.length === 0) continue;
    const input = await inputOf(setting, functions);
    for (const one of functions) {
      total += 1;
      const out = translateFunction((one.data as { lines: string[] }).lines, input, {
        path: one.id,
        resolve: setting.resolve,
      });
      if ('leftOut' in out) leftOut += 1;
    }
  }
  return { total, leftOut };
}

/**
 * MSM's forms the translator carries (of 154): the rest name a root Bedrock lacks (`team`,
 * `bossbar`, `data`, `worldborder`, `attribute`, `forceload`, `trigger`, `advancement`,
 * `random`, `return`, `dialog`, `item`, `defaultgamemode`), a part of `/execute` it lacks
 * (`store`, `on`, `if predicate`, `if data`, `if items`, `if loaded`), NBT, Java's `/loot`,
 * `/particle`, `/playsound` and `/gamerule` names, objective settings, or a timed weather.
 */
const CARRIED_FORMS = 58;
/**
 * The library's functions and those left out, by the first line that does not carry: 12 place
 * a template, 10 give an item with components, 6 pick a team in a selector, 5 use a part of
 * `/execute` Bedrock lacks, 3 count a statistic, 3 play a sound, 2 each a team, a score with a
 * dotted name in a selector, an advancement and `/return`, 1 each a predicate, a particle, a
 * dialog and a macro.
 */
const LIBRARY_FUNCTIONS = { total: 91, leftOut: 51 };
