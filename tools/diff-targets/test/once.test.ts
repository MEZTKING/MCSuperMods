/**
 * ADR 0136 F8, F9 and F13 (B1209): a change to a named type is reported once, at the type that
 * changed; the argument type renames, splits and merges of the command report adapter's tables
 * are renames, not removals; the key types' merge in command arguments is one change; and a
 * registry member split in two keeps both new names as its candidates.
 */
import { describe, expect, it } from 'vitest';
import {
  createSchemaIndex,
  parseVanillaMcdocSymbols,
} from '../../../packages/schemas/src/index.ts';
import { attachRenameCandidates } from '../candidates.ts';
import { diffCommands, MERGED_ARGUMENTS_SUBJECT, mergedParser } from '../commands.ts';
import { applyKnownRenames, knownRenames, MERGED_KEY_TYPES } from '../known-renames.ts';
import { diffMcdoc, type McdocSide } from '../mcdoc.ts';
import { diffRegistries, type Registries } from '../registries.ts';

const ref = (path: string) => ({ kind: 'reference', path });
const enumOf = (...values: string[]) => ({
  kind: 'enum',
  enumKind: 'string',
  values: values.map((value) => ({ identifier: value.toUpperCase(), value })),
});

/**
 * A text component tree: `Key` (an enum) is reached by `Obj` (a field), `Text` (a union),
 * `Arg` (a union), `Lines` (a list) and three data components (an alias, an alias and a list):
 * seven places besides the enum itself.
 */
function textTree(keys: string[], version: string, refName: string): McdocSide {
  const symbols = parseVanillaMcdocSymbols({
    ref: refName.repeat(40).slice(0, 40),
    mcdoc: {
      '::java::t::Key': enumOf(...keys),
      '::java::t::Obj': {
        kind: 'struct',
        fields: [
          { kind: 'pair', key: 'keybind', optional: true, type: ref('::java::t::Key') },
          { kind: 'pair', key: 'text', optional: true, type: { kind: 'string' } },
        ],
      },
      '::java::t::Text': {
        kind: 'union',
        members: [ref('::java::t::Obj'), { kind: 'string' }],
      },
      '::java::t::Arg': {
        kind: 'union',
        members: [ref('::java::t::Text'), { kind: 'int' }],
      },
      '::java::t::Lines': { kind: 'list', item: ref('::java::t::Text') },
    },
    'mcdoc/dispatcher': {
      'minecraft:data_component': {
        custom_name: ref('::java::t::Text'),
        item_name: ref('::java::t::Text'),
        lore: { kind: 'list', item: ref('::java::t::Text') },
      },
    },
  });
  return { symbols, index: createSchemaIndex(symbols, { mcVersion: version }) };
}

describe('a nested type change (F8)', () => {
  it('is one change, at the enum that changed, though seven types reach it', () => {
    const before = textTree(['key.a', 'key.fps_charts'], '98.0', 'a');
    const after = textTree(['key.a', 'key.fps'], '99.0', 'b');
    const changes = diffMcdoc(before, after, new Map());
    expect(changes.map((c) => [c.what, c.subject, c.field ?? ''])).toEqual([
      ['type-changed', '::java::t::Key', ''],
    ]);
    expect(changes[0]).toMatchObject({
      from: 'enum(key.a|key.fps_charts)',
      to: 'enum(key.a|key.fps)',
      handling: 'manual',
    });
  });

  it('still reports a place whose own shape changed', () => {
    const before = textTree(['key.a'], '98.0', 'a');
    const after = textTree(['key.a'], '99.0', 'b');
    const changed = after.symbols.mcdoc['::java::t::Arg'];
    if (changed?.kind !== 'union') throw new Error('fixture');
    changed.members.push({ kind: 'boolean' } as never);
    const index = createSchemaIndex(after.symbols, { mcVersion: '99.0' });
    const changes = diffMcdoc(before, { symbols: after.symbols, index }, new Map());
    expect(changes.map((c) => [c.what, c.subject])).toEqual([['type-changed', '::java::t::Arg']]);
  });

  it('reports nothing when nothing changed', () => {
    expect(
      diffMcdoc(textTree(['key.a'], '98.0', 'a'), textTree(['key.a'], '99.0', 'b'), new Map()),
    ).toEqual([]);
  });
});

/** The command argument types as the vendored registries name them before and after 26.4. */
const ARGUMENTS_BEFORE = [
  'angle',
  'brigadier:bool',
  'brigadier:double',
  'brigadier:float',
  'brigadier:integer',
  'brigadier:long',
  'brigadier:string',
  'resource',
  'resource_key',
  'resource_or_tag',
  'resource_or_tag_key',
];
const ARGUMENTS_AFTER = [
  'angle',
  'bool',
  'double',
  'float',
  'greedy_string',
  'integer',
  'long',
  'pattern',
  'quoted_string',
  'resource',
  'resource_or_tag',
  'word',
];

function idChanges(before: Registries, after: Registries) {
  const registries = diffRegistries(before, after);
  const changes = [...registries.changes];
  const empty = parseVanillaMcdocSymbols({
    ref: 'c'.repeat(40),
    mcdoc: {},
    'mcdoc/dispatcher': {},
  });
  const side: McdocSide = {
    symbols: empty,
    index: createSchemaIndex(empty, { mcVersion: '99.0' }),
  };
  attachRenameCandidates(changes, registries, side, side);
  const known = applyKnownRenames(changes, registries, after);
  return { changes, known };
}

describe('renames the candidate finder cannot see (F9)', () => {
  it('reads every one from the command report adapter tables', () => {
    expect(knownRenames().map((k) => [k.kind, k.from, k.to.join(' ')])).toEqual([
      ['rename', 'brigadier:bool', 'bool'],
      ['rename', 'brigadier:double', 'double'],
      ['rename', 'brigadier:float', 'float'],
      ['rename', 'brigadier:integer', 'integer'],
      ['rename', 'brigadier:long', 'long'],
      ['split', 'brigadier:string', 'greedy_string quoted_string word'],
      ['merge', 'resource_key', 'resource'],
      ['merge', 'resource_or_tag_key', 'resource_or_tag'],
    ]);
  });

  it('makes the eight argument types renames handled none, each with its kind, not removals', () => {
    const { changes, known } = idChanges(
      { command_argument_type: ARGUMENTS_BEFORE },
      { command_argument_type: ARGUMENTS_AFTER },
    );
    expect(known).toHaveLength(8);
    const ids = changes.filter((c) => c.area === 'ids');
    expect(ids.map((c) => [c.from, c.what, c.handling, c.to, c.candidate?.kind])).toEqual([
      ['brigadier:bool', 'member-renamed', 'none', 'bool', 'rename'],
      ['brigadier:double', 'member-renamed', 'none', 'double', 'rename'],
      ['brigadier:float', 'member-renamed', 'none', 'float', 'rename'],
      ['brigadier:integer', 'member-renamed', 'none', 'integer', 'rename'],
      ['brigadier:long', 'member-renamed', 'none', 'long', 'rename'],
      [
        'brigadier:string',
        'member-renamed',
        'none',
        ['greedy_string', 'quoted_string', 'word'],
        'split',
      ],
      ['resource_key', 'member-renamed', 'none', 'resource', 'merge'],
      ['resource_or_tag_key', 'member-renamed', 'none', 'resource_or_tag', 'merge'],
    ]);
    expect(ids.every((c) => c.candidate?.ambiguous === undefined)).toBe(true);
  });

  it('leaves a removal alone when the newer registry lacks a new name', () => {
    const { changes, known } = idChanges(
      { command_argument_type: ['brigadier:bool', 'resource_key'] },
      { command_argument_type: ['angle'] },
    );
    expect(known).toEqual([]);
    expect(changes.map((c) => [c.from, c.what, c.handling])).toEqual([
      ['brigadier:bool', 'member-removed', 'manual'],
      ['resource_key', 'member-removed', 'manual'],
    ]);
  });

  /** One command tree with a key argument, a key-or-tag argument and a real change. */
  const tree = (key: string, keyOrTag: string, effect: string) => ({
    type: 'root',
    children: {
      advancement: {
        type: 'literal',
        children: {
          grant: {
            type: 'literal',
            children: {
              only: {
                type: 'argument',
                parser: key,
                properties: { registry: 'minecraft:advancement' },
                executable: true,
              },
              from: {
                type: 'argument',
                parser: key,
                properties: { registry: 'minecraft:advancement' },
                executable: true,
              },
            },
          },
        },
      },
      locate: {
        type: 'literal',
        children: {
          structure: {
            type: 'argument',
            parser: keyOrTag,
            properties: { registry: 'minecraft:worldgen/structure' },
            executable: true,
          },
        },
      },
      effect: {
        type: 'literal',
        children: {
          effect: {
            type: 'argument',
            parser: effect,
            properties: { registry: 'minecraft:mob_effect' },
            executable: true,
          },
        },
      },
    },
  });

  it("folds the key types' merge in command arguments into one change, and keeps a real one", () => {
    const diff = diffCommands(
      tree('minecraft:resource_key', 'minecraft:resource_or_tag_key', 'minecraft:resource'),
      tree('minecraft:resource', 'minecraft:resource_or_tag', 'minecraft:resource_or_tag'),
    );
    expect(diff.changes.map((c) => [c.subject, c.what, c.handling, c.from, c.to])).toEqual([
      [
        'effect <effect>',
        'argument-changed',
        'none',
        'minecraft:resource{"registry":"minecraft:mob_effect"} exec',
        'minecraft:resource_or_tag{"registry":"minecraft:mob_effect"} exec',
      ],
      [
        MERGED_ARGUMENTS_SUBJECT,
        'argument-changed',
        'none',
        ['minecraft:resource_key', 'minecraft:resource_or_tag_key'],
        ['minecraft:resource', 'minecraft:resource_or_tag'],
      ],
    ]);
    expect(diff.merged).toEqual([
      'advancement grant <from>',
      'advancement grant <only>',
      'locate <structure>',
    ]);
  });

  it('counts as the merge only a description equal but for the merged parser', () => {
    expect(Object.keys(MERGED_KEY_TYPES)).toHaveLength(2);
    expect(
      mergedParser(
        'minecraft:resource_key{"registry":"a"} exec',
        'minecraft:resource{"registry":"a"} exec',
      ),
    ).toBe('minecraft:resource_key');
    expect(
      mergedParser('minecraft:resource_key{"registry":"a"}', 'minecraft:resource{"registry":"b"}'),
    ).toBeUndefined();
    expect(mergedParser('minecraft:resource', 'minecraft:resource_or_tag')).toBeUndefined();
  });
});

describe('a registry member split in two (F13)', () => {
  it('names both new members as its candidates', () => {
    const { changes } = idChanges(
      { context_key_set: ['chest', 'command', 'entity'] },
      { context_key_set: ['chest', 'command_modifier', 'command_predicate', 'entity'] },
    );
    expect(changes).toHaveLength(1);
    expect(changes[0]).toMatchObject({
      id: 'ids:context_key_set/command',
      what: 'member-removed',
      handling: 'manual',
      to: ['command_modifier', 'command_predicate'],
      candidate: { kind: 'rename', to: 'command_modifier', ambiguous: true },
    });
  });
});
