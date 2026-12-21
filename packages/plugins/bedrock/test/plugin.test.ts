/**
 * `@msm/plugin-bedrock` (ADR 0160 D4, B1433): its kinds, their schemas on every built-in target,
 * the Java lowering (nothing), the Bedrock lowering (the data passed to the assembler) and the
 * templates.
 */
import { readFile } from 'node:fs/promises';
import type {
  BedrockAddonFacts,
  BedrockLowerContext,
  Element,
  ElementTemplate,
  Json,
  ResourceLocation,
  TargetFacts,
} from '@msm/plugin-api';
import {
  createRegistryIndex,
  createSchemaIndex,
  parseVanillaMcdocSymbols,
  type SchemaIndex,
  validateJson,
} from '@msm/schemas';
import { builtInTargets, readVendoredJson, type TargetBundle } from '@msm/targets';
import { beforeAll, describe, expect, it } from 'vitest';
import plugin, {
  BEDROCK_EXTRAS_KIND,
  BEDROCK_FILE_KIND,
  bedrockExtrasKind,
  bedrockFileKind,
  bedrockTemplates,
} from '../src/index';

const nodeReadFile = async (url: URL): Promise<Uint8Array> => readFile(url);

const context: BedrockLowerContext = {
  facts: {} as BedrockAddonFacts,
  target: {} as TargetFacts,
  bedrockId: 'demo:thing',
  pictureOf: () => undefined,
  projectElement: () => undefined,
};

function element(kind: string, data: Json, id = 'demo:thing'): Element {
  return {
    formatVersion: 1,
    id: id as ResourceLocation,
    kind,
    data,
    meta: { createdAt: '2026-12-17T00:00:00.000Z' },
  };
}

/** The schema problems of `data` that stop a clean load. */
function errors(index: SchemaIndex, schema: string, data: Json): string[] {
  const registries = createRegistryIndex({ vanilla: {}, project: {} });
  return validateJson(data, index.resolveSchemaRef(schema), { registries })
    .filter((problem) => problem.severity === 'error')
    .map((problem) => `${problem.path ?? ''} ${problem.code}`);
}

describe('@msm/plugin-bedrock', () => {
  it('declares its id, its API range and its two kinds, both full on Bedrock', () => {
    expect(plugin.id).toBe('msm.bedrock');
    expect(plugin.apiVersion).toBe('^1.56.0');
    expect(Object.isFrozen(plugin)).toBe(true);
    const kinds = plugin.contributes.elementKinds ?? [];
    expect(kinds.map((kind) => kind.id)).toEqual([BEDROCK_EXTRAS_KIND, BEDROCK_FILE_KIND]);
    for (const kind of kinds) {
      expect(kind.bedrockSupport).toBe('full');
      expect(kind.lowerBedrock).toBeTypeOf('function');
    }
    expect(bedrockExtrasKind.idSpaces).toEqual([BEDROCK_EXTRAS_KIND]);
    expect(bedrockFileKind.idSpaces).toEqual([BEDROCK_FILE_KIND]);
  });

  it.each(builtInTargets.map((bundle) => bundle.target.id))(
    'lowers both kinds to nothing for Java on %s',
    async (targetId) => {
      const bundle = builtInTargets.find((one) => one.target.id === targetId) as TargetBundle;
      for (const kind of [bedrockExtrasKind, bedrockFileKind]) {
        expect(await kind.lower(element(kind.id, kind.defaultData ?? {}), bundle.target)).toEqual(
          [],
        );
      }
    },
  );
});

describe('the schemas (bedrock.mcdoc)', () => {
  const indexes = new Map<string, SchemaIndex>();
  beforeAll(async () => {
    for (const bundle of builtInTargets) {
      const symbols = parseVanillaMcdocSymbols(
        await readVendoredJson(bundle, 'vanillaMcdocSymbols', nodeReadFile),
      );
      indexes.set(
        bundle.target.id,
        createSchemaIndex(symbols, { mcVersion: bundle.target.mcVersion }),
      );
    }
  });

  it.each(builtInTargets.map((bundle) => bundle.target.id))(
    'takes the default data and every template on %s',
    async (targetId) => {
      const index = indexes.get(targetId) as SchemaIndex;
      const bundle = builtInTargets.find((one) => one.target.id === targetId) as TargetBundle;
      for (const kind of [bedrockExtrasKind, bedrockFileKind]) {
        expect(errors(index, kind.schema, kind.defaultData ?? {}), kind.id).toEqual([]);
      }
      for (const template of bedrockTemplates) {
        const kind = template.kind === BEDROCK_EXTRAS_KIND ? bedrockExtrasKind : bedrockFileKind;
        const data = await template.data({
          id: 'demo:my_trades' as ResourceLocation,
          namespace: 'demo',
          path: 'my_trades',
          projectNamespace: 'demo',
          namespaces: ['demo'],
          kindDefault: kind.defaultData,
          target: bundle.target,
          edition: 'bedrock',
        });
        expect(errors(index, kind.schema, data), template.id).toEqual([]);
      }
    },
  );

  it('refuses a pack or a file type it does not know, and extras that are not fields', () => {
    const index = indexes.values().next().value as SchemaIndex;
    expect(
      errors(index, bedrockFileKind.schema, { pack: 'world', path: 'a.json', text: '' }),
    ).not.toEqual([]);
    expect(
      errors(index, bedrockExtrasKind.schema, { file: 'advancement', for: 'demo:a', merge: {} }),
    ).not.toEqual([]);
    expect(
      errors(index, bedrockExtrasKind.schema, {
        file: 'function',
        for: 'demo:a',
        merge: {},
        append: ['say hi'],
      }),
    ).toEqual([]);
    expect(
      errors(index, bedrockExtrasKind.schema, {
        file: 'function',
        for: 'demo:a',
        merge: {},
        append: [1],
      }),
    ).not.toEqual([]);
    for (const file of ['recipe', 'loot_table']) {
      expect(errors(index, bedrockExtrasKind.schema, { file, for: 'demo:a', merge: {} })).toEqual(
        [],
      );
    }
    expect(
      errors(index, bedrockExtrasKind.schema, { file: 'block', for: 'demo:a', merge: [] }),
    ).not.toEqual([]);
    expect(
      errors(index, bedrockExtrasKind.schema, {
        file: 'client_entity',
        for: 'demo:a',
        merge: { 'minecraft:client_entity': { description: { materials: { default: 'x' } } } },
      }),
    ).toEqual([]);
  });
});

describe('the Bedrock lowering (passed to the assembler)', () => {
  it('gives a Bedrock file of your own as its text, in its pack', async () => {
    const text = '{\n  // a trade table\n  "tiers": []\n}\n';
    const lowering = await bedrockFileKind.lowerBedrock?.(
      element(BEDROCK_FILE_KIND, { pack: 'behaviour', path: 'trading/demo/a.json', text }),
      context,
    );
    expect(lowering).toEqual({
      files: [{ pack: 'behaviour', path: 'trading/demo/a.json', contents: { text } }],
      entries: [],
      leftOut: [],
    });
  });

  it('leaves out a file whose pack is neither, at the pack field', async () => {
    const lowering = await bedrockFileKind.lowerBedrock?.(
      element(BEDROCK_FILE_KIND, { pack: 'world', path: 'a.json', text: '{}' }),
      context,
    );
    expect(lowering?.files).toEqual([]);
    expect(lowering?.leftOut).toEqual([
      {
        element: { id: 'demo:thing', kind: BEDROCK_FILE_KIND },
        reason: 'not-checked',
        words: 'It says neither the behaviour pack nor the resource pack.',
        at: '/pack',
      },
    ]);
  });

  it('passes extras as { for, file, merge }, a mob look in the resource pack', async () => {
    const merge = { 'minecraft:block': { components: { 'minecraft:light_emission': 4 } } };
    const block = await bedrockExtrasKind.lowerBedrock?.(
      element(BEDROCK_EXTRAS_KIND, { for: 'demo:lamp', file: 'block', merge }),
      context,
    );
    expect(block?.files).toEqual([
      {
        pack: 'behaviour',
        path: 'extras.json',
        contents: { json: { file: 'block', for: 'demo:lamp', merge } },
      },
    ]);
    expect(block?.leftOut).toEqual([]);
    const look = await bedrockExtrasKind.lowerBedrock?.(
      element(BEDROCK_EXTRAS_KIND, { for: 'demo:boar', file: 'client_entity', merge: {} }),
      context,
    );
    expect(look?.files[0]?.pack).toBe('resources');
  });

  it("passes a function's lines as append (B1446)", async () => {
    const lowering = await bedrockExtrasKind.lowerBedrock?.(
      element(BEDROCK_EXTRAS_KIND, {
        for: 'demo:greet',
        file: 'function',
        merge: {},
        append: ['say Bedrock'],
      }),
      context,
    );
    expect(lowering?.files).toEqual([
      {
        pack: 'behaviour',
        path: 'extras.json',
        contents: {
          json: { append: ['say Bedrock'], file: 'function', for: 'demo:greet', merge: {} },
        },
      },
    ]);
  });
});

describe('the templates', () => {
  it('are one of each kind, in the category Bedrock, with ids of their own', () => {
    expect(
      bedrockTemplates.map((template: ElementTemplate) => [template.id, template.kind]),
    ).toEqual([
      ['msm_bedrock_extras', BEDROCK_EXTRAS_KIND],
      ['msm_bedrock_file', BEDROCK_FILE_KIND],
    ]);
    for (const template of bedrockTemplates) expect(template.category).toBe('Bedrock');
  });

  it("starts a file of your own as a trade table at its id's path", async () => {
    const file = bedrockTemplates[1] as ElementTemplate;
    const data = (await file.data({
      id: 'demo:villager/trades' as ResourceLocation,
      namespace: 'demo',
      path: 'villager/trades',
      projectNamespace: 'demo',
      namespaces: ['demo'],
      kindDefault: undefined,
      target: builtInTargets[0]?.target as TargetFacts,
    })) as { path: string; text: string };
    expect(data.path).toBe('trading/demo/villager/trades.json');
    expect(JSON.parse(data.text)).toEqual({ tiers: [] });
  });
});
