import type { ContentBundle, Json } from '@msm/plugin-api';
import type { SchemaField, SchemaNode } from '@msm/schemas';
import { describe, expect, it } from 'vitest';
import {
  buildReferenceIndex,
  collectTextReferences,
  createElement,
  createEmptyProject,
  type Element,
  type Project,
  type Reference,
  type ResourceLocation,
} from '../../src/index';
import {
  fromPlaceholders,
  readTemplateEntries,
  TemplateFormatError,
  templateDisplayName,
  templateEntries,
  toPlaceholders,
} from '../../src/template/index';
import { fixedNow } from '../helpers/kinds';
import { manifestFor, oggBytes, pngBytes, rubyBundle } from './helpers';

const decode = (bytes: Uint8Array): string => new TextDecoder().decode(bytes);
const elementById = (bundle: ContentBundle, id: string) => {
  const found = bundle.elements.find((element) => element.id === id);
  if (found === undefined) throw new Error(`no ${id} in ${bundle.elements.map((e) => e.id)}`);
  return found;
};
const dataOf = (bundle: ContentBundle, id: string) =>
  elementById(bundle, id).data as Record<string, Json>;
const linesOf = (bundle: ContentBundle, id: string) =>
  (dataOf(bundle, id).lines as string[]).join('\n');
const assetText = (bundle: ContentBundle, path: string): string => {
  const found = bundle.assets.find((asset) => asset.path === path);
  if (found === undefined) throw new Error(`no asset ${path}`);
  return decode(found.bytes);
};

describe('toPlaceholders (ADR 0161 D3 as found, KQ6)', () => {
  const placed = toPlaceholders(rubyBundle(), 'gems', 'ruby');

  it('writes the namespace and base name into the element ids', () => {
    expect(placed.elements.map((element) => element.id)).toEqual([
      '{{namespace}}:{{name}}_ore',
      '{{namespace}}:{{name}}',
      '{{namespace}}:block/{{name}}_ore',
      '{{namespace}}:en_us',
      '{{namespace}}:{{name}}/start',
      '{{namespace}}:{{name}}/reward',
      '{{namespace}}:{{name}}_chime',
      '{{namespace}}:chests/{{name}}_hoard',
      '{{namespace}}:{{name}}_from_ore',
    ]);
  });

  it("writes a model's texture ids, and a base name inside ns:block/name_top", () => {
    expect(dataOf(placed, '{{namespace}}:block/{{name}}_ore').textures).toEqual({
      all: '{{namespace}}:block/{{name}}_ore',
      top: '{{namespace}}:block/{{name}}_top',
    });
  });

  it('writes the lang keys, and the display name as {{Name}}', () => {
    expect(dataOf(placed, '{{namespace}}:en_us')).toEqual({
      'block.{{namespace}}.{{name}}_ore': '{{Name}} Ore',
      'block.minecraft.stone': 'Stone',
      'item.{{namespace}}.{{name}}': '{{Name}}',
    });
  });

  it("writes a function's team join ns.x and function ns:y, and an SNBT LootTable", () => {
    expect(linesOf(placed, '{{namespace}}:{{name}}/start')).toBe(
      [
        'team add {{namespace}}.{{name}}_guard',
        'team join {{namespace}}.{{name}}_guard @s',
        'function {{namespace}}:{{name}}/reward',
        'summon minecraft:chest_minecart ~ ~ ~ {LootTable:"{{namespace}}:chests/{{name}}_hoard"}',
        'give @s minecraft:stone 1',
      ].join('\n'),
    );
  });

  it('writes the ids inside a script\'s text, as "ns:chime"', () => {
    const script = linesOf(placed, '{{namespace}}:{{name}}_chime');
    expect(script).toContain('e.world.playSound("{{namespace}}:chime", e.player.pos);');
    expect(script).toContain('msm.actions.define("{{namespace}}:{{name}}_ore_broken"');
    expect(script).toContain('import { msm } from "msm:runtime";');
  });

  it('leaves vanilla references as written', () => {
    const block = dataOf(placed, '{{namespace}}:{{name}}_ore');
    expect(block.tool).toBe('#minecraft:mineable/pickaxe');
    expect(block.sounds).toBe('minecraft:stone');
    expect(dataOf(placed, '{{namespace}}:block/{{name}}_ore').parent).toBe(
      'minecraft:block/cube_all',
    );
    expect(dataOf(placed, '{{namespace}}:{{name}}_from_ore').type).toBe('minecraft:smelting');
  });

  it('writes the notes and keeps the tags and kinds', () => {
    const block = elementById(placed, '{{namespace}}:{{name}}_ore');
    expect(block.notes).toBe('{{Name}} Ore drops a {{Name}} when mined.');
    expect(block.tags).toEqual(['ores']);
    expect(block.kind).toBe('msm:block');
  });

  it('writes asset paths and text assets, and keeps binary bytes as they are', () => {
    expect(placed.assets.map((asset) => `${asset.namespace}/${asset.path}`)).toEqual([
      '{{namespace}}/textures/block/{{name}}_ore.png',
      '{{namespace}}/textures/block/{{name}}_top.png',
      '{{namespace}}/textures/item/{{name}}.png',
      '{{namespace}}/textures/trims/{{name}}.png.mcmeta',
      '{{namespace}}/sounds/chime.ogg',
    ]);
    expect(assetText(placed, 'textures/trims/{{name}}.png.mcmeta')).toContain(
      '"base_palette": "{{namespace}}:item/{{name}}"',
    );
    expect(placed.assets[0]?.bytes).toEqual(pngBytes(2));
  });

  it('leaves a base name inside minecraft:name untouched', () => {
    const bundle: ContentBundle = {
      elements: [
        {
          id: 'gems:stone_pillar' as ResourceLocation,
          kind: 'msm:block',
          data: {
            like: 'minecraft:stone',
            model: 'gems:block/stone_pillar',
            key: 'block.gems.stone',
          },
        },
      ],
      assets: [{ namespace: 'minecraft', path: 'textures/block/stone.png', bytes: pngBytes() }],
    };
    const out = toPlaceholders(bundle, 'gems', 'stone');
    expect(out.elements[0]?.id).toBe('{{namespace}}:{{name}}_pillar');
    expect(out.elements[0]?.data).toEqual({
      key: 'block.{{namespace}}.{{name}}',
      like: 'minecraft:stone',
      model: '{{namespace}}:block/{{name}}_pillar',
    });
    expect(out.assets[0]).toMatchObject({
      namespace: 'minecraft',
      path: 'textures/block/stone.png',
    });
  });

  it('does not replace a namespace that is an ordinary word inside polished_ruby', () => {
    const bundle: ContentBundle = {
      elements: [
        {
          id: 'ruby:polished_ruby' as ResourceLocation,
          kind: 'msm:block',
          data: {
            also: ['polished_ruby', 'ruby_block', 'minecraft:polished_ruby', 'rubyx:thing'],
            sound: 'ruby.chime',
          },
        },
      ],
      assets: [],
    };
    const out = toPlaceholders(bundle, 'ruby', 'gem');
    expect(out.elements[0]?.id).toBe('{{namespace}}:polished_ruby');
    expect(out.elements[0]?.data).toEqual({
      also: ['polished_ruby', 'ruby_block', 'minecraft:polished_ruby', 'rubyx:thing'],
      sound: '{{namespace}}.chime',
    });
  });

  it('writes {{name}} only as a whole part: ruby_ore yes, rubyx no', () => {
    const bundle: ContentBundle = {
      elements: [
        {
          id: 'gems:rubyx' as ResourceLocation,
          kind: 'msm:item',
          data: { a: 'gems:ruby_ore', b: 'gems:rubyx', c: 'gems:xruby', d: 'gems:big-ruby.x' },
        },
      ],
      assets: [],
    };
    const out = toPlaceholders(bundle, 'gems', 'ruby');
    expect(out.elements[0]?.id).toBe('{{namespace}}:rubyx');
    expect(out.elements[0]?.data).toEqual({
      a: '{{namespace}}:{{name}}_ore',
      b: '{{namespace}}:rubyx',
      c: '{{namespace}}:xruby',
      d: '{{namespace}}:big-{{name}}.x',
    });
  });

  it('writes only the namespace when the template has no base name', () => {
    const out = toPlaceholders(rubyBundle(), 'gems', null);
    expect(out.elements[0]?.id).toBe('{{namespace}}:ruby_ore');
    expect(dataOf(out, '{{namespace}}:en_us')['block.{{namespace}}.ruby_ore']).toBe('Ruby Ore');
  });

  it('does not write {{Name}} for a display name under three characters', () => {
    const bundle: ContentBundle = {
      elements: [
        {
          id: 'gems:ab' as ResourceLocation,
          kind: 'msm:item',
          data: { display_name: 'Ab', text: 'A bag' },
        },
      ],
      assets: [],
    };
    const out = toPlaceholders(bundle, 'gems', 'ab');
    expect(out.elements[0]?.data).toEqual({ display_name: 'Ab', text: 'A bag' });
  });

  it('refuses the pack metadata kinds', () => {
    for (const kind of ['msm:mod', 'minecraft:pack_mcmeta']) {
      const bundle: ContentBundle = {
        elements: [{ id: 'gems:pack' as ResourceLocation, kind, data: {} }],
        assets: [],
      };
      expect(() => toPlaceholders(bundle, 'gems', 'ruby')).toThrow(/mod's own settings/);
    }
  });

  it('refuses a source that already holds a placeholder', () => {
    const bundle = rubyBundle();
    (bundle.elements[1] as { data: Json }).data = { display_name: 'My {{name}}' };
    expect(() => toPlaceholders(bundle, 'gems', 'ruby')).toThrow(TemplateFormatError);
  });

  it('refuses minecraft as the namespace and a name that is not one', () => {
    expect(() => toPlaceholders(rubyBundle(), 'minecraft', 'ruby')).toThrow(/Minecraft's/);
    expect(() => toPlaceholders(rubyBundle(), 'gems', 'Ruby')).toThrow(TemplateFormatError);
    expect(() => toPlaceholders(rubyBundle(), 'gems', 'ruby_')).toThrow(TemplateFormatError);
  });

  it('gives the same result for the same input', () => {
    expect(toPlaceholders(rubyBundle(), 'gems', 'ruby')).toEqual(
      toPlaceholders(rubyBundle(), 'gems', 'ruby'),
    );
  });
});

describe('fromPlaceholders', () => {
  const placed = toPlaceholders(rubyBundle(), 'gems', 'ruby');
  const entries = templateEntries(placed, manifestFor(placed), pngBytes());

  it("puts another mod's names back, from the entries", () => {
    const added = fromPlaceholders(entries, 'newmod', 'opal');
    expect(added.elements.map((element) => element.id).sort()).toEqual([
      'newmod:block/opal_ore',
      'newmod:chests/opal_hoard',
      'newmod:en_us',
      'newmod:opal',
      'newmod:opal/reward',
      'newmod:opal/start',
      'newmod:opal_chime',
      'newmod:opal_from_ore',
      'newmod:opal_ore',
    ]);
    expect(dataOf(added, 'newmod:en_us')).toEqual({
      'block.minecraft.stone': 'Stone',
      'block.newmod.opal_ore': 'Opal Ore',
      'item.newmod.opal': 'Opal',
    });
    expect(linesOf(added, 'newmod:opal/start')).toContain('team join newmod.opal_guard @s');
    expect(linesOf(added, 'newmod:opal/start')).toContain('{LootTable:"newmod:chests/opal_hoard"}');
    expect(linesOf(added, 'newmod:opal_chime')).toContain('playSound("newmod:chime"');
    expect(elementById(added, 'newmod:opal_ore').notes).toBe('Opal Ore drops a Opal when mined.');
    expect(added.assets.map((asset) => `${asset.namespace}/${asset.path}`).sort()).toEqual([
      'newmod/sounds/chime.ogg',
      'newmod/textures/block/opal_ore.png',
      'newmod/textures/block/opal_top.png',
      'newmod/textures/item/opal.png',
      'newmod/textures/trims/opal.png.mcmeta',
    ]);
    expect(assetText(added, 'textures/trims/opal.png.mcmeta')).toContain(
      '"base_palette": "newmod:item/opal"',
    );
    expect(added.assets.find((asset) => asset.path === 'sounds/chime.ogg')?.bytes).toEqual(
      oggBytes(),
    );
  });

  it('takes a bundle as well as entries', () => {
    expect(fromPlaceholders(readTemplateEntries(entries).bundle, 'newmod', 'opal')).toEqual(
      fromPlaceholders(entries, 'newmod', 'opal'),
    );
  });

  it('gives back the source when added with the same names', () => {
    const back = fromPlaceholders(placed, 'gems', 'ruby');
    expect(back).toEqual(rubyBundle());
  });

  it('refuses names that become the same id twice', () => {
    const bundle: ContentBundle = {
      elements: [
        { id: 'gems:ruby_x' as ResourceLocation, kind: 'msm:item', data: {} },
        { id: 'gems:opal_x' as ResourceLocation, kind: 'msm:item', data: {} },
      ],
      assets: [],
    };
    const out = toPlaceholders(bundle, 'gems', 'ruby');
    expect(() => fromPlaceholders(out, 'gems', 'opal')).toThrow(/another of its things/);
  });

  it('refuses a namespace or name that is not one', () => {
    expect(() => fromPlaceholders(placed, 'New Mod', 'opal')).toThrow(TemplateFormatError);
    expect(() => fromPlaceholders(placed, 'newmod', 'Opal Ore')).toThrow(TemplateFormatError);
  });
});

describe('templateDisplayName', () => {
  it('title-cases the parts of a base name', () => {
    expect(templateDisplayName('ruby_ore')).toBe('Ruby Ore');
    expect(templateDisplayName('big-ruby')).toBe('Big Ruby');
    expect(templateDisplayName('ruby')).toBe('Ruby');
  });
});

// ---- The round trip, checked by rebuilding the reference index (as B1458 does) --------------

const str: SchemaNode = { kind: 'string' };
const ref = (idRegistry: string): SchemaNode => ({ kind: 'string', idRegistry });
const field = (key: string, type: SchemaNode): SchemaField => ({ key, type, optional: true });
const struct = (fields: SchemaField[]): SchemaNode => ({ kind: 'struct', fields, spreads: [] });
const list = (item: SchemaNode): SchemaNode => ({ kind: 'list', item });
const schemas: Record<string, SchemaNode> = {
  'msm:block': struct([field('drops', ref('item')), field('model', ref('model'))]),
  'minecraft:recipe': struct([
    field('ingredient', ref('item')),
    field('result', struct([field('id', ref('item'))])),
    field('type', str),
  ]),
  'minecraft:loot_table': struct([
    field('pools', list(struct([field('entries', list(struct([field('name', ref('item'))])))]))),
  ]),
  'minecraft:function': struct([field('lines', list(str))]),
};

function projectOf(bundle: ContentBundle, namespace: string): Project {
  const project = createEmptyProject('Template');
  project.namespaces = [
    {
      name: namespace,
      elements: bundle.elements.map((element) =>
        createElement({ id: element.id, kind: element.kind, data: element.data, now: fixedNow }),
      ),
      assets: [],
    },
  ];
  return project;
}

function ownReferences(bundle: ContentBundle, namespace: string): Reference[] {
  const project = projectOf(bundle, namespace);
  const ids = new Set(bundle.elements.map((element) => element.id as string));
  const text = (element: Element): Reference[] =>
    element.kind === 'minecraft:function'
      ? collectTextReferences(element, (element.data as { lines: string[] }).lines, ids)
      : [];
  return buildReferenceIndex(project, (kind) => schemas[kind], text)
    .all()
    .filter((reference) => reference.to.startsWith(`${namespace}:`));
}

describe('a template added to a mod of another namespace and name', () => {
  it('keeps every reference between its own elements resolved', () => {
    const source = rubyBundle();
    const placed = toPlaceholders(source, 'gems', 'ruby');
    const added = fromPlaceholders(
      templateEntries(placed, manifestFor(placed), pngBytes()),
      'newmod',
      'opal',
    );
    const before = ownReferences(source, 'gems');
    const after = ownReferences(added, 'newmod');
    const resolves = (bundle: ContentBundle) => (reference: Reference) =>
      bundle.elements.some((element) => element.id === reference.to);
    expect(before.length).toBeGreaterThanOrEqual(6);
    expect(before.every(resolves(source))).toBe(true);
    expect(after).toHaveLength(before.length);
    expect(after.every(resolves(added))).toBe(true);
    expect(after.map((reference) => reference.to).sort()).toEqual(
      before
        .map((reference) => reference.to.replace('gems:', 'newmod:').replace('ruby', 'opal'))
        .sort(),
    );
  });

  it('keeps every texture and sound it names among its own assets', () => {
    const placed = toPlaceholders(rubyBundle(), 'gems', 'ruby');
    const added = fromPlaceholders(placed, 'newmod', 'opal');
    const paths = new Set(added.assets.map((asset) => `${asset.namespace}:${asset.path}`));
    const textures = [
      ...Object.values(dataOf(added, 'newmod:block/opal_ore').textures as Record<string, string>),
      dataOf(added, 'newmod:opal').texture as string,
    ];
    for (const texture of textures) {
      const [namespace, path] = texture.split(':') as [string, string];
      expect(paths.has(`${namespace}:textures/${path}.png`)).toBe(true);
    }
    expect(paths.has('newmod:sounds/chime.ogg')).toBe(true);
  });
});
