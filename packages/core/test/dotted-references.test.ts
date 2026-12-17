/**
 * Dotted references (ADR 0163 D10, B1504): ids written in their dotted form inside language and
 * other dotted keys, found by `collectDottedReferences` and rewritten by `renameElement`.
 */

import { describe, expect, it } from 'vitest';
import {
  buildReferenceIndex,
  CommandStack,
  commands,
  createElement,
  createEmptyProject,
  type Element,
  type Json,
  type Project,
  type Reference,
  type ResourceLocation,
  stableStringify,
} from '../src/index';
import { dottedId, rewriteDotted } from '../src/refs/dotted';
import { collectDottedReferences, dottedForms } from '../src/refs/dotted-references';
import { fixedNow } from './helpers/kinds';

const element = (elementId: string, kind: string, data: Json): Element =>
  createElement({ id: elementId as ResourceLocation, kind, data, now: fixedNow });

const short = (references: readonly Reference[]): string[] =>
  references.map(
    (r) =>
      `${r.path} ${r.to}${r.key ? ' key' : ''} ${r.range?.start}-${r.range?.end}${
        r.dotted ? ' dotted' : ''
      }`,
  );

describe('dottedId', () => {
  it('writes the namespace and every path part with dots', () => {
    expect(dottedId('ns:ruby')).toBe('ns.ruby');
    expect(dottedId('ns:block/ruby_pillar')).toBe('ns.block.ruby_pillar');
    expect(dottedId('stone')).toBe('minecraft.stone');
  });

  it("is the finder's dotted form", () => {
    const ids = ['ns:ruby', 'ns:block/ruby_pillar', 'gems:a/b/c', '#ns:tagged'];
    expect([...dottedForms(ids).ids.entries()]).toEqual(
      ids.map((written) => [dottedId(written.replace('#', '')), written.replace('#', '')]),
    );
  });
});

describe('collectDottedReferences', () => {
  const forms = dottedForms(['ns:ruby', 'ns:ruby/chime', 'ns:dawn', 'minecraft:stone', 'ns:mob']);

  it('finds known ids as whole runs of parts in keys and string values', () => {
    const lang = element('ns:en_us', 'test:lang', {
      'item.ns.ruby': 'Ruby',
      'painting.ns.dawn.title': 'Dawn',
      'subtitles.ns.ruby.chime': 'Chimes',
      'item.ns.ruby_block': 'Not a known id',
      'item.xns.ruby': 'Not the namespace',
      'block.minecraft.stone': 'Vanilla',
      'ns.message.hi': 'No id',
    });
    expect(short(collectDottedReferences(lang, forms))).toEqual([
      '/item.ns.ruby ns:ruby key 5-12 dotted',
      '/painting.ns.dawn.title ns:dawn key 9-16 dotted',
      '/subtitles.ns.ruby.chime ns:ruby/chime key 10-23 dotted',
    ]);
    const recipe = element('ns:title', 'test:recipe', {
      result: { components: { name: { translate: 'entity.ns.mob' } } },
      lines: ['give @s ns.mob', 'ns:mob'],
      deep: [{ 'a/b': 'effect.ns.mob.desc' }],
    });
    expect(short(collectDottedReferences(recipe, forms))).toEqual([
      '/result/components/name/translate ns:mob 7-13 dotted',
      '/deep/0/a~1b ns:mob 7-13 dotted',
    ]);
  });

  it('finds nothing without known ids, and never a vanilla id', () => {
    const lang = element('ns:en_us', 'test:lang', { 'block.minecraft.stone': 'Stone' });
    expect(collectDottedReferences(lang, dottedForms([]))).toEqual([]);
    expect(collectDottedReferences(lang, dottedForms(['minecraft:stone']))).toEqual([]);
  });

  it('rewrites the dotted form at its range only when it still names the old id', () => {
    expect(
      rewriteDotted('item.ns.ruby.desc', { start: 5, end: 12 }, 'ns:ruby', 'gems:opal/a'),
    ).toBe('item.gems.opal.a.desc');
    expect(rewriteDotted('item.ns.opal', { start: 5, end: 12 }, 'ns:ruby', 'ns:gem')).toBe(
      undefined,
    );
  });
});

describe('commands.renameElement with dotted references', () => {
  function project(): Project {
    const made = createEmptyProject('Dotted');
    made.namespaces = [
      {
        name: 'ns',
        elements: [
          element('ns:en_us', 'test:lang', {
            'block.ns.ruby': 'Ruby',
            'block.ns.ruby.desc': 'Shines',
            'item.ns.ruby_shard': 'Shard',
          }),
          element('ns:ruby', 'test:block', {}),
          element('ns:title', 'test:recipe', { translate: 'item.ns.ruby', note: 'ns.ruby' }),
        ],
        assets: [],
      },
      { name: 'other', elements: [], assets: [] },
    ];
    return made;
  }
  const indexOf = (state: Project) => {
    const forms = dottedForms(
      state.namespaces.flatMap((namespace) => namespace.elements.map((item) => item.id)),
    );
    return buildReferenceIndex(
      state,
      () => undefined,
      (item) => collectDottedReferences(item, forms),
    );
  };
  const dataOf = (state: Project, of: string) =>
    state.namespaces.flatMap((namespace) => namespace.elements).find((item) => item.id === of)
      ?.data;

  it('rewrites dotted keys in place and dotted strings, as one undo step', () => {
    const before = project();
    const saved = stableStringify(before as unknown as Json);
    const stack = new CommandStack(before);
    const references = indexOf(before).referencesTo('ns:ruby');
    expect(references).toHaveLength(4);
    stack.execute(commands.renameElement('ns:ruby', 'other:gem/opal', references));
    expect(Object.keys(dataOf(stack.state, 'ns:en_us') as object)).toEqual([
      'block.other.gem.opal',
      'block.other.gem.opal.desc',
      'item.ns.ruby_shard',
    ]);
    expect(dataOf(stack.state, 'ns:title')).toEqual({
      translate: 'item.other.gem.opal',
      note: 'other.gem.opal',
    });
    expect(stack.undo()).toBe(true);
    expect(stableStringify(stack.state as unknown as Json)).toBe(saved);
  });

  it('skips a dotted reference whose text changed, and refuses a key that is taken', () => {
    const state = project();
    const references = indexOf(state).referencesTo('ns:ruby');
    const lang = state.namespaces[0]?.elements[0] as Element;
    lang.data = { 'block.ns.ruby': 'Ruby', 'block.ns.ruby.desc': 'Shines', 'block.ns.gem': 'x' };
    const stale = new CommandStack(structuredClone(state));
    stale.execute(
      commands.renameElement(
        'ns:ruby',
        'ns:opal',
        references.map((reference) =>
          reference.path === '/note' ? { ...reference, range: { start: 1, end: 8 } } : reference,
        ),
      ),
    );
    expect(dataOf(stale.state, 'ns:title')).toEqual({
      translate: 'item.ns.opal',
      note: 'ns.ruby',
    });
    const taken = new CommandStack(state);
    expect(() => taken.execute(commands.renameElement('ns:ruby', 'ns:gem', references))).toThrow(
      /already has a key "block\.ns\.gem"/,
    );
    expect(taken.state).toBe(state);
  });
});
