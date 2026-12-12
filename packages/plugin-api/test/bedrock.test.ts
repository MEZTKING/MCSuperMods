import { describe, expect, expectTypeOf, it } from 'vitest';
import {
  API_VERSION,
  type BedrockAddonFacts,
  type BedrockFacts,
  type BedrockFile,
  type BedrockItem,
  type BedrockItemTables,
  type BedrockLeftOut,
  type BedrockLowerContext,
  type BedrockLowering,
  type BedrockReadingFacts,
  type BedrockRef,
  bedrockRef,
  definePlugin,
  type ElementKind,
  isBedrockRef,
  type Json,
  type MaybePromise,
  type Plugin,
  type Target,
  type TargetFacts,
} from '../src/index';
import { testTarget } from './target-fixture';

describe('1.52.0 additions (ADR 0155 D4)', () => {
  it('builds and tells references, which are plain JSON', () => {
    const web = bedrockRef('item', 'minecraft:cobweb');
    expect(web).toEqual({ $msm: { ref: 'item', java: 'minecraft:cobweb' } });
    expect(bedrockRef('item', 'minecraft:red_bed', 'data')).toEqual({
      $msm: { ref: 'item', java: 'minecraft:red_bed', as: 'data' },
    });
    expectTypeOf<BedrockRef>().toMatchTypeOf<Json>();
    const asJson: Json = web;
    expect(isBedrockRef(asJson)).toBe(true);
    expect(isBedrockRef(JSON.parse(JSON.stringify(web)))).toBe(true);
  });

  it.each([
    ['a string', 'minecraft:cobweb'],
    ['null', null],
    ['an array', [{ $msm: { ref: 'item', java: 'x' } }]],
    ['an object with another key', { $msm: { ref: 'item', java: 'x' }, extra: 1 }],
    ['a body without ref', { $msm: { java: 'x' } }],
    ['a body that is no object', { $msm: 'item' }],
  ])('tells %s from a reference', (_name, value) => {
    expect(isBedrockRef(value)).toBe(false);
  });

  it('lets a kind lower to Bedrock or say why it is left out, both optional', async () => {
    type Lower = NonNullable<ElementKind['lowerBedrock']>;
    expectTypeOf<Lower>().parameter(1).toEqualTypeOf<BedrockLowerContext>();
    expectTypeOf<Lower>().returns.toEqualTypeOf<MaybePromise<BedrockLowering>>();
    expectTypeOf<ElementKind['bedrockLeftOut']>().toEqualTypeOf<string | undefined>();
    const leftOut: BedrockLeftOut = {
      element: { id: 'demo:thing', kind: 'demo:thing' },
      reason: 'not-yet',
      words: 'Not yet.',
    };
    const file: BedrockFile = {
      pack: 'behaviour',
      path: 'items/demo/thing.json',
      contents: { json: { item: bedrockRef('item', 'minecraft:stick') } },
    };
    const kind: ElementKind = {
      id: 'demo:thing',
      schema: '::demo::Thing',
      folder: 'thing',
      lower: () => [],
      lowerBedrock: async (element, context) => ({
        files: [file],
        entries: [
          { kind: 'language', pack: 'resources', code: 'en_US', key: context.bedrockId, text: '' },
        ],
        leftOut: [{ ...leftOut, element: { id: element.id, kind: element.kind } }],
      }),
    };
    const other: ElementKind = {
      id: 'demo:other',
      schema: '::demo::Other',
      folder: 'other',
      lower: () => [],
      bedrockLeftOut: 'Bedrock has no such thing in an add-on.',
    };
    const context = {
      facts: {} as BedrockAddonFacts,
      target: testTarget as TargetFacts,
      bedrockId: 'demo:thing',
      pictureOf: () => undefined,
      projectElement: () => undefined,
    } satisfies BedrockLowerContext;
    const lowered = await kind.lowerBedrock?.(
      {
        formatVersion: 1,
        id: 'demo:thing',
        kind: 'demo:thing',
        data: {},
        meta: { createdAt: '2026-12-11T00:00:00.000Z' },
      },
      context,
    );
    expect(lowered?.files).toEqual([file]);
    expect(lowered?.leftOut[0]?.element).toEqual({ id: 'demo:thing', kind: 'demo:thing' });
    expect(other.lowerBedrock).toBeUndefined();
  });

  it('lets a target load its add-on facts on first use, outside the plugin-facing facts', async () => {
    expectTypeOf<Target['loadBedrockAddonFacts']>().toEqualTypeOf<
      (() => Promise<BedrockAddonFacts>) | undefined
    >();
    expectTypeOf<TargetFacts>().not.toHaveProperty('loadBedrockAddonFacts');
    const facts = { version: [1, 0, 0, 0, 0] } as unknown as BedrockAddonFacts;
    const target: Target = { ...testTarget, loadBedrockAddonFacts: async () => facts };
    expect(await target.loadBedrockAddonFacts?.()).toBe(facts);
    const bare: Target = testTarget;
    expect(bare.loadBedrockAddonFacts).toBeUndefined();
  });

  it('gives the item tables beside the block tables, optional', async () => {
    expectTypeOf<BedrockFacts['loadItemTables']>().toEqualTypeOf<
      (() => Promise<BedrockItemTables>) | undefined
    >();
    expectTypeOf<BedrockItemTables['toBedrock'][string]>().toEqualTypeOf<BedrockItem>();
    const tables: BedrockItemTables = {
      toBedrock: { 'minecraft:cobweb': { name: 'minecraft:web', data: 0 } },
      toJava: { 'minecraft:web': 'minecraft:cobweb' },
      back: { 'minecraft:cobweb': 'minecraft:cobweb' },
      notCarried: [],
    };
    const load: BedrockFacts['loadItemTables'] = async () => tables;
    expect(await load?.()).toBe(tables);
  });

  it('loads a plugin declaring ^1.0.0 with a Bedrock lowering', () => {
    const plugin: Plugin = {
      id: 'msm.bedrock-example',
      apiVersion: '^1.0.0',
      contributes: {
        elementKinds: [
          {
            id: 'demo:thing',
            schema: '::demo::Thing',
            folder: 'thing',
            lower: () => [],
            lowerBedrock: () => ({ files: [], entries: [], leftOut: [] }),
          },
        ],
      },
    };
    expect(definePlugin(plugin)).toBe(plugin);
    // A caret range of 1.0.0 takes every 1.x: the major is 1 and the version is not below it.
    const [major] = API_VERSION.split('.').map(Number);
    expect(major).toBe(1);
  });
});

describe('1.53.0 additions (ADR 0151 R4)', () => {
  it('is 1.53.0', () => {
    expect(API_VERSION).toBe('1.53.0');
  });

  it('gives the add-on facts an optional reading part of plain data', () => {
    expectTypeOf<BedrockAddonFacts['reading']>().toEqualTypeOf<BedrockReadingFacts | undefined>();
    const reading: BedrockReadingFacts = {
      moduleTypes: { data: 'behaviour', resources: 'resources' },
      pictureForms: ['.png'],
      javaPictureForm: '.png',
      javaSoundForms: ['.ogg'],
      pictureFolders: { blockTextures: 'a', itemTextures: 'b', entityTextures: 'c' },
      javaKeys: { block: 'b.<namespace>.<path>', item: 'i', entity: 'e', spawnEgg: 's' },
      langComment: '#',
      javaAnimation: { field: 'animation', ticksPerFrame: 'time' },
      behaviourFolders: { scripts: 'scripts' },
    };
    expect(structuredClone(reading)).toEqual(reading);
  });
});
