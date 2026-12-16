/**
 * The Redstone showroom's contraptions (plan briefs B905, B1081 and B1092): 29 examples of a structure
 * template built from vanilla blocks, in the seven groups' order, each with its showroom entry
 * (B1081's from the B1076 spike's R32, each the last of its group). Every
 * block is a vanilla block whose redstone properties are the target's facts (B901), every part,
 * step and expectation names a block inside the template, every template fits Try it's area, and
 * the start button's command block runs the function its example brings.
 */

import { readdirSync, readFileSync } from 'node:fs';
import type { ContentBundle, JsonObject, RedstoneFacts, ShowroomPos } from '@msm/plugin-api';
import { builtInTargets } from '@msm/targets';
import { describe, expect, it, vi } from 'vitest';
import { redstoneExamples } from '../src/examples/redstone';
import { CONTRAPTION_BLOCKS } from '../src/redstone/blocks/index';
import {
  REDSTONE_CATEGORY,
  REDSTONE_CONTRAPTION_IDS,
  REDSTONE_CONTRAPTION_SOURCES,
  REDSTONE_CONTRAPTIONS,
  REDSTONE_PLACE_SENSITIVE_IDS,
  REDSTONE_SHOWROOM_GROUPS,
} from '../src/redstone/index';
import { flyingMachine } from '../src/redstone/movement';
import { REDSTONE_CONTRAPTION_KEYWORDS } from '../src/search/keywords';

/** Try it's area (`AREA_SIZE_X`, `_Y`, `_Z` in `@msm/sim`, which the library may not import). */
const AREA = [48, 32, 48] as const;

/** The listed contraptions (the flying machine among them since B1092). */
const CHECKED = [...redstoneExamples];

/** B1081's contraptions (the B1076 spike's R32). */
const B1081_IDS = [
  'redstone_powered_from_above',
  'redstone_slime_door',
  'redstone_twelve_and_no_more',
] as const;

interface Template {
  size: [number, number, number];
  palette: string[];
  blocks: [number, number, number, number][];
  block_entities?: { pos: [number, number, number]; nbt: string }[];
}

async function built(id: string, targetIndex = 0): Promise<ContentBundle> {
  const example = CHECKED.find((one) => one.id === id);
  if (example === undefined) throw new Error(id);
  const target = builtInTargets[targetIndex]?.target;
  if (target === undefined) throw new Error('no target');
  return example.build({ namespace: 'msm_examples', projectName: 'Test', target, values: {} });
}

function templateOf(bundle: ContentBundle): Template {
  const templates = bundle.elements.filter((one) => one.kind === 'minecraft:structure_template');
  expect(templates).toHaveLength(1);
  return templates[0]?.data as unknown as Template;
}

function stateAt(template: Template, pos: ShowroomPos): string | undefined {
  const found = template.blocks.find(([x, y, z]) => x === pos[0] && y === pos[1] && z === pos[2]);
  return found === undefined ? undefined : template.palette[found[3]];
}

function parse(state: string): { id: string; properties: Record<string, string> } {
  const open = state.indexOf('[');
  const id = open < 0 ? state : state.slice(0, open);
  const properties: Record<string, string> = {};
  if (open >= 0) {
    for (const pair of state.slice(open + 1, -1).split(',')) {
      const [key, value] = pair.split('=') as [string, string];
      properties[key] = value;
    }
  }
  return { id, properties };
}

const inside = (template: Template, pos: ShowroomPos): boolean =>
  pos.every((value, axis) => value >= 0 && value < (template.size[axis] as number));

describe("the Redstone showroom's contraptions (B905)", () => {
  it('are 29 structure templates in the groups order, with search words of their own', () => {
    expect(redstoneExamples.map((one) => one.id)).toEqual(REDSTONE_CONTRAPTION_IDS);
    expect(REDSTONE_CONTRAPTION_IDS).toHaveLength(29);
    const groups = REDSTONE_SHOWROOM_GROUPS.map((group) => group.id);
    const order = redstoneExamples.map((one) => groups.indexOf(one.showroom?.group ?? 'basics'));
    expect([...order].sort((a, b) => a - b)).toEqual(order);
    for (const group of groups) {
      expect(
        redstoneExamples.some((one) => one.showroom?.group === group),
        group,
      ).toBe(true);
    }
    for (const example of redstoneExamples) {
      expect(example.kind).toBe('minecraft:structure_template');
      expect(example.category).toBe(REDSTONE_CATEGORY);
      expect(example.requiresKinds).toContain('minecraft:structure_template');
      const name = example.id.replace(/^redstone_/, '');
      expect(REDSTONE_CONTRAPTION_KEYWORDS[name], name).toBeDefined();
      expect(example.tags).toEqual(expect.arrayContaining(['redstone', 'contraption']));
      const sentence = example.showroom?.sentence ?? '';
      expect(sentence.split(/(?<=\.) /).length, example.id).toBeLessThanOrEqual(3);
      expect(sentence).toMatch(/^[A-Z].*\.$/);
    }
    expect(Object.keys(REDSTONE_CONTRAPTION_KEYWORDS)).toEqual(
      REDSTONE_CONTRAPTION_IDS.map((id) => id.replace(/^redstone_/, '')),
    );
    const words = new Set(Object.values(REDSTONE_CONTRAPTION_KEYWORDS).flat());
    for (const query of [
      'piston door',
      't flip flop',
      'clock',
      'and gate',
      'item sorter',
      'doorbell',
      'slime',
      'honey',
      'push limit',
      'quasi-connectivity',
      'bud',
    ]) {
      expect(words.has(query), query).toBe(true);
    }
    expect(Object.keys(REDSTONE_CONTRAPTION_SOURCES)).toEqual(REDSTONE_CONTRAPTION_IDS);
    expect(REDSTONE_PLACE_SENSITIVE_IDS).toEqual(['redstone_daylight_lamp']);
    expect(REDSTONE_CONTRAPTIONS).toHaveLength(29);
    // B1081's are the last of their groups, from the B1076 spike's cases.
    const ids = REDSTONE_CONTRAPTION_IDS;
    const lastOf = (group: string): string | undefined =>
      redstoneExamples.filter((one) => one.showroom?.group === group).at(-1)?.id;
    expect(lastOf('logic')).toBe('redstone_powered_from_above');
    expect(lastOf('movement')).toBe('redstone_twelve_and_no_more');
    expect(
      ids.slice(ids.indexOf('redstone_sticky_piston') + 1, ids.indexOf('redstone_hopper_meter')),
    ).toEqual(['redstone_flying_machine', 'redstone_slime_door', 'redstone_twelve_and_no_more']);
    // The flying machine is listed after the sticky piston once the engine plays it (B1092).
    expect(ids).toContain(flyingMachine.example.id);
    expect(flyingMachine.source.spikeCase).toBe('contraption_flying_machine_a');
    for (const id of B1081_IDS) {
      expect(REDSTONE_CONTRAPTION_SOURCES[id]?.spikeCase, id).toMatch(/^contraption_/);
    }
  });

  it('are built from vanilla blocks with the facts’ properties, fit Try it’s area and name blocks in them', async () => {
    for (const [index, bundle] of builtInTargets.entries()) {
      // The parts' properties are the target's redstone facts (ADR 0158 D9: none on an older one).
      if (bundle.target.redstone === undefined) continue;
      const facts = bundle.target.redstone as RedstoneFacts;
      const families = Object.values(facts.parts);
      for (const example of CHECKED) {
        const template = templateOf(await built(example.id, index));
        template.size.forEach((value, axis) => {
          expect(value, example.id).toBeLessThanOrEqual(AREA[axis] as number);
        });
        for (const state of template.palette) {
          const { id, properties } = parse(state);
          expect(id, state).toMatch(/^minecraft:[a-z0-9_]+$/);
          const bare = id.slice('minecraft:'.length);
          const family = families.find((one) => one.blocks.includes(bare));
          if (family === undefined) continue;
          for (const [key, value] of Object.entries(properties)) {
            // Waterlogging and a chest's halves are not redstone properties.
            if (key === 'waterlogged' || key === 'type' || key === 'conditional') continue;
            expect(family.properties[key], `${state} ${key}`).toContain(value);
          }
        }
        const entry = example.showroom;
        expect(entry, example.id).toBeDefined();
        if (entry === undefined) continue;
        for (const part of entry.parts) {
          expect(inside(template, part.pos), `${example.id} ${part.name}`).toBe(true);
          expect(stateAt(template, part.pos), `${example.id} ${part.name}`).not.toBe(
            'minecraft:air',
          );
          expect(part.explanation).toMatch(/^[A-Z0-9].*\.$/);
        }
        for (const step of entry.steps) {
          if (!('pos' in step)) continue;
          expect(inside(template, step.pos), example.id).toBe(true);
          // A note block is played by hand (the flying machine's start, Powered from above).
          const usable = /lever|button|pressure_plate|tripwire|note_block/;
          expect(stateAt(template, step.pos), example.id).toMatch(usable);
        }
        expect(entry.expect?.length ?? 0, example.id).toBeGreaterThan(0);
        const placed = template.palette.map((one) => parse(one));
        for (const one of entry.expect ?? []) {
          expect(inside(template, one.pos), example.id).toBe(true);
          const state = parse(stateAt(template, one.pos) ?? 'minecraft:air');
          const keys = Object.keys(one.state);
          if (example.id === 'redstone_flying_machine') {
            // The machine flies: a block of the template moved there has every property the
            // expectation reads.
            expect(
              placed.some((block) => keys.every((key) => key in block.properties)),
              `${example.id} ${one.pos.join(',')}`,
            ).toBe(true);
            continue;
          }
          for (const key of keys) {
            expect(Object.keys(state.properties), `${example.id} ${key}`).toContain(key);
          }
        }
      }
    }
  });

  it('starts its containers filled and runs the function its start button brings', async () => {
    const meter = templateOf(await built('redstone_hopper_meter'));
    expect(meter.block_entities).toHaveLength(1);
    expect(meter.block_entities?.[0]?.nbt).toMatch(
      /^\{Items:\[\{Slot:0b,count:1,id:"minecraft:iron_sword"\}/,
    );
    const sorter = templateOf(await built('redstone_item_sorter'));
    expect(sorter.block_entities?.map((one) => one.pos)).toEqual([
      [1, 3, 0],
      [0, 4, 0],
    ]);
    for (const [index] of builtInTargets.entries()) {
      const bundle = await built('redstone_start_button', index);
      const template = templateOf(bundle);
      expect(template.block_entities).toHaveLength(1);
      const entity = template.block_entities?.[0];
      expect(stateAt(template, entity?.pos as ShowroomPos)).toMatch(/^minecraft:command_block\[/);
      expect(entity?.nbt).toContain('Command:"function msm_examples:redstone/start_round"');
      expect(entity?.nbt).toContain('auto:0b');
      const fn = bundle.elements.find((one) => one.kind === 'minecraft:function');
      expect(fn?.id).toBe('msm_examples:redstone/start_round');
      expect((fn?.data as JsonObject | undefined)?.lines).toContain('say The round starts!');
    }
  });

  it('labels the daylight lamp, the only contraption that runs differently by place (RL2)', async () => {
    const lamp = redstoneExamples.find((one) => one.id === 'redstone_daylight_lamp');
    expect(lamp?.showroom?.sentence).toMatch(/follows the clock/);
    expect(lamp?.showroom?.steps.filter((step) => step.do === 'set_time')).toHaveLength(2);
    expect(REDSTONE_CONTRAPTION_SOURCES.redstone_daylight_lamp?.notCompared).toMatch(/RL2/);
    const xor = redstoneExamples.find((one) => one.id === 'redstone_xor_switch');
    expect(xor?.showroom?.sentence).toMatch(/starts lit/);
  });

  it('loads the block lists only when a contraption is built, one list a contraption (B1081)', () => {
    // Only `contraption.ts` reaches `blocks/`, and only by a dynamic import, so the lists stay
    // out of the app's first paint.
    const folder = new URL('../src/redstone/', import.meta.url);
    // `blocks-eager.ts` is the Node target of `#contraption-blocks`; the browser gets
    // `blocks-lazy.ts`.
    const files = readdirSync(folder).filter((name) => name.endsWith('.ts'));
    for (const file of files.filter((name) => name !== 'blocks-eager.ts')) {
      const source = readFileSync(new URL(file, folder), 'utf8');
      expect(source, file).not.toMatch(/from '\.\/blocks/);
    }
    const contraption = readFileSync(new URL('contraption.ts', folder), 'utf8');
    expect(contraption).toContain("import('./blocks/index')");
    const pkg = JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8')) as {
      imports: Record<string, Record<string, string>>;
    };
    expect(pkg.imports['#contraption-blocks']?.browser).toBe('./src/redstone/blocks-lazy.ts');
    expect(readFileSync(new URL('blocks-lazy.ts', folder), 'utf8')).not.toMatch(/from '\.\/blocks/);
    expect(Object.keys(CONTRAPTION_BLOCKS).sort()).toEqual(
      REDSTONE_CONTRAPTION_IDS.map((id) => id.replace(/^redstone_/, '')).sort(),
    );
  });

  it('builds in the browser after loading the block lists, the same template as in Node (B1081)', async () => {
    const target = builtInTargets[0]?.target;
    if (target === undefined) throw new Error('no target');
    const context = { namespace: 'msm_examples', projectName: 'Test', target, values: {} };
    const eager = await built('redstone_slime_door');
    vi.resetModules();
    vi.doMock('#contraption-blocks', () => import('../src/redstone/blocks-lazy'));
    try {
      const { slimeDoor } = await import('../src/redstone/movement');
      const first = slimeDoor.example.build(context);
      expect(first).toBeInstanceOf(Promise);
      expect(templateOf(await first)).toEqual(templateOf(eager));
      // Loaded once, later builds answer at once.
      const second = slimeDoor.example.build(context);
      expect(second).not.toBeInstanceOf(Promise);
      expect(slimeDoor.example.requiresKinds).toEqual(
        redstoneExamples.find((one) => one.id === 'redstone_slime_door')?.requiresKinds,
      );
    } finally {
      vi.doUnmock('#contraption-blocks');
      vi.resetModules();
    }
  });
});
