import { describe, expect, expectTypeOf, it } from 'vitest';
import {
  API_VERSION,
  type BedrockAddonFacts,
  type BedrockBehaviourFileFacts,
  type BedrockComponentFacts,
  type BedrockLeftOut,
  type BedrockRef,
  type BedrockSupport,
  bedrockRef,
  bedrockSupportOf,
  type ElementKind,
  isBedrockRef,
  type Json,
  type ProjectEdition,
  type TemplateContext,
  type ValidationInput,
} from '../src/index';

/**
 * Plugin API 1.56.0: Bedrock projects (ADR 0160 D6). The names here are made up for the test
 * (`glow_rate`, `cheese_level`), never Bedrock's own.
 */

describe('1.56.0 additions (ADR 0160 D6)', () => {
  it('is version 1.56.0 or a later minor of 1', () => {
    const [major, minor] = API_VERSION.split('.').map(Number);
    expect(major).toBe(1);
    expect(minor).toBeGreaterThanOrEqual(56);
  });

  it("keeps a reference's place, still a plain JSON reference", () => {
    const ref = bedrockRef('item', 'minecraft:cobweb', undefined, '/drops/0/item');
    expect(ref).toEqual({ $msm: { ref: 'item', java: 'minecraft:cobweb', at: '/drops/0/item' } });
    expect(bedrockRef('item', 'minecraft:red_bed', 'data', '/item')).toEqual({
      $msm: { ref: 'item', java: 'minecraft:red_bed', as: 'data', at: '/item' },
    });
    expect(isBedrockRef(JSON.parse(JSON.stringify(ref)) as Json)).toBe(true);
    expectTypeOf<BedrockRef['$msm']['at']>().toEqualTypeOf<string | undefined>();
  });

  it('writes a reference without a place exactly as 1.52.0 did', () => {
    expect(JSON.stringify(bedrockRef('item', 'minecraft:cobweb'))).toBe(
      '{"$msm":{"ref":"item","java":"minecraft:cobweb"}}',
    );
    expect(JSON.stringify(bedrockRef('item', 'minecraft:red_bed', 'data'))).toBe(
      '{"$msm":{"ref":"item","java":"minecraft:red_bed","as":"data"}}',
    );
  });

  it('gives a left-out part a field or a section, both optional', () => {
    const field: BedrockLeftOut = {
      element: { id: 'demo:ruby_block', kind: 'msm:block' },
      part: 'its glow rate',
      reason: 'no-component',
      words: 'Bedrock has no glow rate.',
      at: '/components/demo:glow_rate',
    };
    const name: BedrockLeftOut = {
      element: { id: 'demo:Ruby-Block', kind: 'msm:block' },
      part: 'its name',
      reason: 'identifier-changed',
      words: 'Bedrock takes only lower case letters, digits and _ in a name.',
      section: 'name',
    };
    const head: BedrockLeftOut = {
      element: { id: 'demo:ruby_block', kind: 'msm:block' },
      reason: 'needs-code',
      words: 'Bedrock makes this kind of block only with code.',
    };
    expect([field.at, name.section, head.at ?? head.section]).toEqual([
      '/components/demo:glow_rate',
      'name',
      undefined,
    ]);
  });

  it("reads a kind's Bedrock support, with the documented default", () => {
    const lowers = (): never => {
      throw new Error('not called');
    };
    expect(bedrockSupportOf({})).toBe('none');
    expect(bedrockSupportOf({ lowerBedrock: lowers })).toBe('partial');
    expect(bedrockSupportOf({ lowerBedrock: lowers, bedrockSupport: 'full' })).toBe('full');
    expect(bedrockSupportOf({ bedrockSupport: 'none', lowerBedrock: lowers })).toBe('none');
    expectTypeOf<ElementKind['bedrockSupport']>().toEqualTypeOf<BedrockSupport | undefined>();
    // An ElementKind is what the helper is given in a host.
    const kind = { lowerBedrock: lowers } as Pick<ElementKind, 'bedrockSupport' | 'lowerBedrock'>;
    expect(bedrockSupportOf(kind)).toBe('partial');
  });

  it('gives templates and validators the edition, optional for older hosts', () => {
    expectTypeOf<ProjectEdition>().toEqualTypeOf<'java' | 'bedrock' | 'both'>();
    expectTypeOf<TemplateContext['edition']>().toEqualTypeOf<ProjectEdition | undefined>();
    expectTypeOf<ValidationInput['edition']>().toEqualTypeOf<ProjectEdition | undefined>();
  });

  it('describes components and behaviour files as plain data, both optional in the facts', () => {
    const components: BedrockComponentFacts = {
      blocks: {
        cheese_level: {
          kinds: ['object'],
          fields: { level: { kinds: ['int'] }, rind: { kinds: ['stringEnum'], values: ['hard'] } },
        },
      },
      items: { glow_rate: { kinds: ['float'] } },
      entities: ['behavior.nibble', 'nibbler'],
    };
    const behaviourFiles: BedrockBehaviourFileFacts = {
      folders: [
        { path: 'cheeses', endings: ['.json'], fromElements: true },
        { path: 'functions', endings: ['.mcfunction'], files: ['tick.json'], fromElements: true },
        {
          path: 'texts',
          endings: ['.lang'],
          files: ['languages.json'],
          flat: true,
          fromElements: true,
        },
      ],
      rootFiles: ['manifest.json', 'pack_icon.png'],
      written: ['functions/tick.json', 'manifest.json', 'pack_icon.png', 'texts/'],
      refused: ['scripts'],
      binary: ['.mcstructure'],
    };
    expect(structuredClone({ components, behaviourFiles })).toEqual({ components, behaviourFiles });
    expectTypeOf<BedrockAddonFacts['components']>().toEqualTypeOf<
      BedrockComponentFacts | undefined
    >();
    expectTypeOf<BedrockAddonFacts['behaviourFiles']>().toEqualTypeOf<
      BedrockBehaviourFileFacts | undefined
    >();
  });
});
