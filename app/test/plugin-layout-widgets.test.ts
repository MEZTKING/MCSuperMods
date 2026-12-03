/**
 * B850: the logic of Studio layouts from data (`studios/plugin/widgets.ts`): the seven additions
 * of spike B840 S12, reading a plugin's untrusted layout, paths against a schema, and which
 * entries of the registry count (`plugin-studio-host.ts`).
 */

import type { SchemaNode } from '@msm/schemas';
import { describe, expect, it } from 'vitest';
import { pluginStudioDataFrom } from '../src/renderer/src/studios/plugin/plugin-studio-host';
import {
  checkLayout,
  conditionHolds,
  fillText,
  LAYOUT_LIMITS,
  missingPath,
  nodesAt,
  pointerOf,
  pointerSegments,
  readDataSection,
  readLayout,
  resolveChoices,
  shapeIndex,
  shownValue,
  storedChange,
  ticksWords,
  valueAt,
} from '../src/renderer/src/studios/plugin/widgets';

const str: SchemaNode = { kind: 'string' };
const num: SchemaNode = { kind: 'number', numberKind: 'int' };
const struct = (fields: Record<string, SchemaNode>): SchemaNode => ({
  kind: 'struct',
  fields: Object.entries(fields).map(([key, type]) => ({ key, type, optional: true })),
  spreads: [],
});
const SCHEMA = struct({
  name: str,
  rows: { kind: 'list', item: struct({ label: str, count: num }) },
  extra: struct({ note: str }),
  format: {
    kind: 'union',
    members: [struct({ type: str }), struct({ type: str, text: str })],
  },
  map: { kind: 'struct', fields: [{ key: '*', type: num, optional: true }], spreads: [] },
});

describe('pointers', () => {
  it('splits, escapes and reads', () => {
    expect(pointerSegments('/a~1b/~0c')).toEqual(['a/b', '~c']);
    expect(pointerOf(['a/b', 0])).toBe('/a~1b/0');
    expect(valueAt({ a: [{ b: 2 }] }, '/a/0/b')).toBe(2);
    expect(valueAt({ a: [1] }, '/a/x')).toBeUndefined();
    expect(valueAt({ a: 1 }, '')).toEqual({ a: 1 });
  });
});

describe('addition 1: shown when', () => {
  const data = { type: 'crop', on: true, list: [1] };
  it('holds equals, oneOf, present and combinations', () => {
    expect(conditionHolds({ path: '/type', equals: 'crop' }, data)).toBe(true);
    expect(conditionHolds({ path: '/type', oneOf: ['vine', 'crop'] }, data)).toBe(true);
    expect(conditionHolds({ path: '/missing', present: false }, data)).toBe(true);
    expect(conditionHolds({ path: '/list', equals: [1] }, data)).toBe(true);
    expect(
      conditionHolds(
        { all: [{ path: '/on', equals: true }, { not: { path: '/type', equals: 'vine' } }] },
        data,
      ),
    ).toBe(true);
    expect(conditionHolds({ any: [{ path: '/on', equals: false }] }, data)).toBe(false);
    expect(conditionHolds(undefined, data)).toBe(true);
  });
});

describe('addition 2: choices from somewhere', () => {
  const sources = {
    facts: { scoreboard: { criteria: ['dummy', 'deathCount'] }, colours: { red: 1, blue: 2 } },
    elementIds: (kind: string) => (kind === 'msm:stat' ? ['demo:jumps'] : []),
    wordsOf: (id: string) => `words of ${id}`,
    root: { events: { 'demo:glow': {} }, list: ['a', 'b'] },
  };
  it('reads a list, the facts, the elements and the data, keeping an unknown value', () => {
    expect(
      resolveChoices(
        { from: 'facts', fact: 'scoreboard.criteria', labels: { dummy: 'Only rules' } },
        'dummy',
        sources,
      ),
    ).toEqual([
      { value: 'dummy', label: 'Only rules' },
      { value: 'deathCount', label: 'deathCount' },
    ]);
    expect(
      resolveChoices({ from: 'facts', fact: 'colours' }, undefined, sources).map((c) => c.value),
    ).toEqual(['red', 'blue']);
    expect(resolveChoices({ from: 'elements', kind: 'msm:stat' }, undefined, sources)).toEqual([
      { value: 'demo:jumps', label: 'words of demo:jumps' },
    ]);
    expect(
      resolveChoices({ from: 'data', path: '/events', keys: true }, undefined, sources),
    ).toEqual([{ value: 'demo:glow', label: 'words of demo:glow' }]);
    expect(resolveChoices({ from: 'data', path: '/list' }, 'z', sources)[0]).toEqual({
      value: 'z',
      label: 'z (as the game writes it)',
    });
    expect(
      resolveChoices(
        { from: 'list', choices: [{ value: 1, label: 'One', help: 'The first' }] },
        1,
        sources,
      ),
    ).toEqual([{ value: 1, label: 'One', help: 'The first' }]);
    expect(resolveChoices({ from: 'facts', fact: 'no.such' }, undefined, sources)).toEqual([]);
  });
});

describe('addition 3: one of several shapes', () => {
  it('chooses the first shape that matches', () => {
    const shapes = [
      { matches: { path: '/type', equals: 'fixed' } },
      { matches: { path: '/type', present: true } },
    ];
    expect(shapeIndex(shapes, { type: 'fixed' })).toBe(0);
    expect(shapeIndex(shapes, { type: 'styled' })).toBe(1);
    expect(shapeIndex(shapes, undefined)).toBe(-1);
  });
});

describe('addition 5: shown differently from stored', () => {
  it('maps each display both ways', () => {
    expect(shownValue({ type: 'offset', by: 1 }, 2)).toBe(3);
    expect(storedChange({ type: 'offset', by: 1 }, '/a', 3)).toEqual({ path: '/a', value: 2 });
    expect(shownValue({ type: 'ticks' }, 3600)).toBe(180);
    expect(storedChange({ type: 'ticks' }, '/t', 1.5)).toEqual({ path: '/t', value: 30 });
    expect(shownValue({ type: 'unit', words: '%', scale: 100 }, 0.25)).toBe(25);
    expect(storedChange({ type: 'unit', words: '%', scale: 100 }, '/c', 50)).toEqual({
      path: '/c',
      value: 0.5,
    });
    expect(shownValue({ type: 'defaultLeftOut', default: true }, undefined)).toBe(true);
    expect(storedChange({ type: 'defaultLeftOut', default: true }, '/p', true)).toEqual({
      path: '/p',
      value: undefined,
    });
    expect(storedChange({ type: 'defaultLeftOut', default: true }, '/p', false)).toEqual({
      path: '/p',
      value: false,
    });
    expect(
      storedChange({ type: 'emptyRemoves', path: '/brewing' }, '/brewing/reagent', ''),
    ).toEqual({
      path: '/brewing',
      value: undefined,
    });
    expect(
      storedChange({ type: 'emptyRemoves', path: '/brewing' }, '/brewing/reagent', 'x'),
    ).toEqual({
      path: '/brewing/reagent',
      value: 'x',
    });
    expect(ticksWords(1800)).toBe('1 min 30 s');
    expect(ticksWords(30)).toBe('1.5 s');
    expect(ticksWords(2400)).toBe('2 min');
  });
});

describe('addition 7: text with values', () => {
  it('fills the id, its parts and values, and keeps the rest', () => {
    const values = { id: 'demo:points/best', root: { name: 'Points', n: 3, o: { a: 1 } } };
    expect(fillText('{id} {namespace} {name}', values)).toBe('demo:points/best demo points/best');
    expect(fillText('"{/name}" {/n} [{/o}] [{/none}]', values)).toBe('"Points" 3 [] []');
    expect(fillText('{{literal} {other}', values)).toBe('{literal} {other}');
  });
});

describe('reading a plugin layout', () => {
  const field = { type: 'field', path: '/name', label: 'Name', widget: 'text' };
  it('accepts a good layout and refuses bad ones, saying where', () => {
    expect(
      readLayout({ kind: 'a:b', sections: [{ id: 's', title: 'S', items: [field] }] }).ok,
    ).toBe(true);
    const bad = (items: unknown[]) => {
      const read = readLayout({ kind: 'a:b', sections: [{ id: 's', title: 'S', items }] });
      return read.ok ? 'ok' : read.message;
    };
    expect(bad([{ ...field, path: 'name' }])).toContain('sections[0].items[0].path');
    expect(bad([{ ...field, widget: 'script' }])).toContain('widget');
    expect(bad([{ type: 'frame' }])).toContain('sections[0].items[0].type');
    expect(bad([{ ...field, type: 'field', widget: 'choice' }])).toContain('without choices');
    expect(bad([{ ...field, shownWhen: { path: '/a' } }])).toContain('shownWhen');
    expect(
      bad([{ type: 'list', path: '/rows', label: 'R', items: [], newItem: () => 1 }]),
    ).toContain('newItem');
    expect(bad(Array.from({ length: LAYOUT_LIMITS.parts + 1 }, () => field))).toContain(
      'more than',
    );
    expect(readLayout({ kind: 'a:b', sections: [] }).ok).toBe(false);
    expect(
      readLayout({
        kind: 'a:b',
        sections: [
          { id: 's', title: 'S', items: [] },
          { id: 's', title: 'T', items: [] },
        ],
      }).ok,
    ).toBe(false);
  });

  it('reads a data section with where, defaulting to the data', () => {
    const read = readDataSection({ id: 'p:x', kind: 'msm:block', title: 'X', items: [field] });
    expect(read.ok && read.value.where).toBe('data');
    expect(
      readDataSection({ id: 'p:x', kind: 'k', title: 'X', where: 'elsewhere', items: [] }).ok,
    ).toBe(false);
  });
});

describe('paths against the schema', () => {
  it('finds fields, wildcards, union members, list rows and refuses the rest', () => {
    expect(nodesAt([SCHEMA], '/rows/0/label')).toHaveLength(1);
    expect(nodesAt([SCHEMA], '/map/anything')).toHaveLength(1);
    expect(nodesAt([SCHEMA], '/format/text')).toHaveLength(1);
    expect(nodesAt([SCHEMA], '/nope')).toEqual([]);
    expect(
      missingPath(
        [
          {
            type: 'list',
            path: '/rows',
            label: 'R',
            newItem: {},
            items: [{ type: 'field', path: '/label', label: 'L', widget: 'text' }],
          },
          {
            type: 'optional',
            path: '/extra',
            label: 'E',
            template: {},
            items: [{ type: 'field', path: '/note', label: 'N', widget: 'text' }],
          },
        ],
        [SCHEMA],
      ),
    ).toBeNull();
    expect(
      missingPath(
        [
          {
            type: 'list',
            path: '/rows',
            label: 'R',
            newItem: {},
            items: [{ type: 'field', path: '/colour', label: 'C', widget: 'text' }],
          },
        ],
        [SCHEMA],
      ),
    ).toBe('/rows/0/colour');
    expect(
      missingPath(
        [
          {
            type: 'oneOf',
            path: '/format',
            label: 'F',
            shapes: [{ label: 'A', value: {}, matches: { path: '/kind', equals: 'a' } }],
          },
        ],
        [SCHEMA],
      ),
    ).toBe('/format/kind');
    const checked = checkLayout(
      {
        kind: 'a:b',
        sections: [
          { id: 's', title: 'S', shownWhen: { path: '/ghost', present: true }, items: [] },
        ],
      },
      SCHEMA,
    );
    expect(checked.ok ? 'ok' : checked.message).toContain('/ghost');
  });
});

describe('the registry entries that count', () => {
  it("keeps layouts for a plugin's own kinds and Tier 1 sections, with the plugin names", () => {
    const data = pluginStudioDataFrom({
      appPoints: (point) =>
        point === 'studioLayouts'
          ? [
              { pluginId: 'a.one', entry: { data: { kind: 'a:thing', sections: [] } } },
              { pluginId: 'a.one', entry: { data: { kind: 'msm:block', sections: [] } } },
              { pluginId: 'b.two', entry: { data: { kind: 'a:thing', sections: [] } } },
            ]
          : [
              { pluginId: 'a.one', entry: { data: { id: 'a:s', kind: 'msm:block', items: [] } } },
              { pluginId: 'a.one', entry: { data: { id: 'a:v', kind: 'msm:block', view: 'a:v' } } },
            ],
      states: [{ id: 'a.one', name: 'One' }],
      plugins: [
        { id: 'a.one', contributes: { elementKinds: [{ id: 'a:thing' }] } },
        { id: 'b.two', contributes: {} },
      ],
    });
    expect(data.layouts.map((entry) => [entry.pluginId, entry.kind, entry.pluginName])).toEqual([
      ['a.one', 'a:thing', 'One'],
    ]);
    expect(data.sections.map((entry) => entry.data.id)).toEqual(['a:s']);
    expect(data.setPluginValue).toBeUndefined();
  });
});
