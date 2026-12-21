/**
 * The checks of `@msm/plugin-bedrock` that need no Bedrock facts (B1433): the codes, their words
 * and their fields; the checks against the facts are the assembler's (`@msm/exporters`).
 */
import type {
  Element,
  Json,
  ResourceLocation,
  TargetFacts,
  ValidationInput,
} from '@msm/plugin-api';
import { describe, expect, it } from 'vitest';
import { BEDROCK_EXTRAS_KIND, BEDROCK_FILE_KIND, bedrockValidators } from '../src/index';
import { BEDROCK_PROBLEM_CODES, parseBedrockJson, plainPackPath } from '../src/validate';

function element(kind: string, id: string, data: Json): Element {
  return {
    formatVersion: 1,
    id: id as ResourceLocation,
    kind,
    data,
    meta: { createdAt: '2026-12-17T00:00:00.000Z' },
  };
}

async function check(elements: Element[]) {
  const input: ValidationInput = {
    elements,
    target: {} as TargetFacts,
    registry: { has: () => false, ids: () => [] } as unknown as ValidationInput['registry'],
  };
  const problems = [];
  for (const validator of bedrockValidators) problems.push(...(await validator.validate(input)));
  return problems.map((problem) => ({
    code: problem.code,
    id: problem.elementId,
    path: problem.path,
    severity: problem.severity,
    message: problem.message,
  }));
}

const lamp = element('msm:block', 'demo:lamp', {});
const boar = element('msm:entity', 'demo:boar', {});

describe('msm.bedrock.own', () => {
  it('lists its codes', () => {
    expect(BEDROCK_PROBLEM_CODES).toEqual([
      'bedrock.extras-for',
      'bedrock.extras-file',
      'bedrock.extras-lines',
      'bedrock.file-path',
      'bedrock.file-json',
    ]);
  });

  it('says nothing of extras for a block of the mod and a file a pack takes', async () => {
    expect(
      await check([
        lamp,
        boar,
        element(BEDROCK_EXTRAS_KIND, 'demo:lamp', { for: 'demo:lamp', file: 'block', merge: {} }),
        element(BEDROCK_EXTRAS_KIND, 'demo:boar', {
          for: 'demo:boar',
          file: 'client_entity',
          merge: {},
        }),
        element(BEDROCK_FILE_KIND, 'demo:trades', {
          pack: 'behaviour',
          path: 'trading/demo/trades.json',
          text: '// trades\n{ "tiers": [] }\n',
        }),
      ]),
    ).toEqual([]);
  });

  it('warns at the field of extras that name nothing, something missing or the wrong file', async () => {
    expect(
      await check([
        lamp,
        element(BEDROCK_EXTRAS_KIND, 'demo:a', { for: '', file: 'block', merge: {} }),
        element(BEDROCK_EXTRAS_KIND, 'demo:b', { for: 'demo:nothing', file: 'block', merge: {} }),
        element(BEDROCK_EXTRAS_KIND, 'demo:c', {
          for: 'demo:lamp',
          file: 'spawn_rules',
          merge: {},
        }),
      ]),
    ).toEqual([
      {
        code: 'bedrock.extras-for',
        id: 'demo:a',
        path: '/for',
        severity: 'warning',
        message: 'It names no block, item, mob, recipe, loot table or function.',
      },
      {
        code: 'bedrock.extras-for',
        id: 'demo:b',
        path: '/for',
        severity: 'warning',
        message:
          'This mod has no block, item, mob, recipe, loot table or function called demo:nothing.',
      },
      {
        code: 'bedrock.extras-file',
        id: 'demo:c',
        path: '/file',
        severity: 'warning',
        message: 'demo:lamp is a block, which has no Bedrock spawn rules.',
      },
    ]);
  });

  it('takes a recipe, a loot table and a function (B1446), and warns of fields or lines given wrongly', async () => {
    const recipe = element('minecraft:recipe', 'demo:ruby', { type: 'minecraft:crafting_shaped' });
    const loot = element('minecraft:loot_table', 'demo:blocks/lamp', { pools: [] });
    const greet = element('minecraft:function', 'demo:greet', { lines: ['say hi'] });
    expect(
      await check([
        recipe,
        loot,
        greet,
        lamp,
        element(BEDROCK_EXTRAS_KIND, 'demo:r', {
          for: 'demo:ruby',
          file: 'recipe',
          merge: { 'minecraft:recipe_shaped': { tags: ['stonecutter'] } },
        }),
        element(BEDROCK_EXTRAS_KIND, 'demo:l', {
          for: 'demo:blocks/lamp',
          file: 'loot_table',
          merge: {},
        }),
        element(BEDROCK_EXTRAS_KIND, 'demo:f', {
          for: 'demo:greet',
          file: 'function',
          merge: {},
          append: ['say Bedrock'],
        }),
      ]),
    ).toEqual([]);
    expect(
      await check([
        recipe,
        greet,
        lamp,
        element(BEDROCK_EXTRAS_KIND, 'demo:a', { for: 'demo:ruby', file: 'loot_table', merge: {} }),
        element(BEDROCK_EXTRAS_KIND, 'demo:b', { for: 'demo:lamp', file: 'recipe', merge: {} }),
        element(BEDROCK_EXTRAS_KIND, 'demo:c', {
          for: 'demo:greet',
          file: 'function',
          merge: { a: 1 },
        }),
        element(BEDROCK_EXTRAS_KIND, 'demo:d', {
          for: 'demo:ruby',
          file: 'recipe',
          merge: {},
          append: ['say hi'],
        }),
      ]),
    ).toEqual([
      {
        code: 'bedrock.extras-file',
        id: 'demo:a',
        path: '/file',
        severity: 'warning',
        message: 'demo:ruby is a recipe, which has no Bedrock loot table.',
      },
      {
        code: 'bedrock.extras-file',
        id: 'demo:b',
        path: '/file',
        severity: 'warning',
        message: 'demo:lamp is a block, which has no Bedrock recipe.',
      },
      {
        code: 'bedrock.extras-lines',
        id: 'demo:c',
        path: '/merge',
        severity: 'warning',
        message:
          'A function is lines, not fields: what it changes as fields is not used. Give the lines to add at its end instead.',
      },
      {
        code: 'bedrock.extras-lines',
        id: 'demo:d',
        path: '/append',
        severity: 'warning',
        message: 'Only a function takes lines added at its end, so these lines are not used.',
      },
    ]);
  });

  it('warns at the path of a file no pack can hold, and at the text of JSON that is not', async () => {
    const file = (id: string, path: string, text = '{}') =>
      element(BEDROCK_FILE_KIND, id, { pack: 'behaviour', path, text });
    expect(
      (
        await check([
          file('demo:a', '../escape.json'),
          file('demo:b', '/root.json'),
          file('demo:c', 'trading/a b.json'),
          file('demo:d', ''),
          file('demo:e', 'trading/demo/e.json', '{ "tiers": [ }'),
          file('demo:f', 'functions/demo/f.mcfunction', 'say { not json'),
        ])
      ).map((problem) => `${problem.id} ${problem.code} ${problem.path}`),
    ).toEqual([
      'demo:a bedrock.file-path /path',
      'demo:b bedrock.file-path /path',
      'demo:c bedrock.file-path /path',
      'demo:d bedrock.file-path /path',
      'demo:e bedrock.file-json /text',
    ]);
  });

  it('reads JSON as Bedrock does, comments allowed and strings kept whole', () => {
    expect(parseBedrockJson('{ /* a */ "a": "// not a comment", // b\n "b": 1 }')).toEqual({
      a: '// not a comment',
      b: 1,
    });
    expect(parseBedrockJson('{ "a": "\\" /* still a string */" }')).toEqual({
      a: '" /* still a string */',
    });
    expect(parseBedrockJson('{ "a": 1 /* never closed')).toBeUndefined();
    expect(plainPackPath('blocks/demo/a-b.c_d.json')).toBe(true);
    expect(plainPackPath('blocks//a.json')).toBe(false);
  });
});
