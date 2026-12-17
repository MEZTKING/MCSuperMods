import type { Draft } from 'immer';
import { describe, expect, it } from 'vitest';
import {
  CommandStack,
  commands,
  type Project,
  type ProjectCommand,
  projectFilesOf,
} from '../../src/index';
import {
  AddressedFitError,
  type AddressedOperation,
  address,
  addressInverse,
  applyAddressed,
  applyTo,
  changeKeys,
  clash,
  clashKeys,
  HostOrder,
  patchesFor,
} from '../../src/together/index';
import { testRegistry } from '../helpers/kinds';
import { startProject, thing } from './sim';

const registry = testRegistry();
const decoder = new TextDecoder();
const saved = (project: Project) =>
  Object.fromEntries(
    [...projectFilesOf(project, registry)].map(([path, bytes]) => [path, decoder.decode(bytes)]),
  );

const edit = (label: string, apply: (draft: Draft<Project>) => void): ProjectCommand => ({
  id: 'test.edit',
  label,
  apply,
});
const data = (draft: Draft<Project>, id: string) =>
  draft.namespaces.flatMap((space) => space.elements).find((element) => element.id === id)
    ?.data as unknown as { x: number; list: number[]; nested: { y: number; z?: string } };

/** Every path form of B1471 TQ11's table, made by real commands. */
const FORMS: [string, ProjectCommand, AddressedOperation['op'][]][] = [
  ['the mod renamed', commands.renameProject('Ruby Mod'), ['project']],
  ['its targets set', commands.setTargets(['mc-99.0', 'mc-98.0']), ['project']],
  ['a setting added', commands.setSetting('fresh', { a: 1 }), ['project']],
  ['a setting changed', commands.setSetting('colour', 'blue'), ['project']],
  [
    'a setting removed',
    edit('Remove setting', (draft) => {
      delete draft.settings.colour;
    }),
    ['project'],
  ],
  ['a namespace added', commands.addNamespace('aaa'), ['ns-add']],
  [
    'a namespace removed',
    edit('Remove namespace', (draft) => {
      draft.namespaces.splice(
        draft.namespaces.findIndex((space) => space.name === 'other'),
        1,
      );
    }),
    ['ns-remove'],
  ],
  [
    'an element added in the middle',
    commands.addElement(thing('ns:e003a', { x: 9, list: [], ref: '', nested: { y: 1 } })),
    ['el-add'],
  ],
  ['an element removed', commands.removeElement('ns:e004'), ['el-remove']],
  [
    'an element renamed',
    edit('Rename', (draft) => {
      const space = draft.namespaces[0] as Project['namespaces'][number];
      const index = space.elements.findIndex((element) => element.id === 'ns:e002');
      const [old] = space.elements.splice(index, 1);
      space.elements.push({
        ...(old as Project['namespaces'][number]['elements'][number]),
        id: 'ns:e009',
      });
    }),
    ['el-remove', 'el-add'],
  ],
  [
    'a field set',
    commands.setElementData('ns:e005', { x: 50, list: [5, 6], ref: 'ns:e006', nested: { y: 0 } }),
    ['el-set'],
  ],
  [
    'a nested field added and removed',
    edit('Nested', (draft) => {
      data(draft, 'ns:e001').nested.z = 'z';
      delete (data(draft, 'ns:e006') as { ref?: string }).ref;
    }),
    ['el-set', 'el-set'],
  ],
  [
    'a list item changed',
    edit('List item', (draft) => {
      (data(draft, 'ns:e003').list as number[])[1] = 99;
    }),
    ['el-set'],
  ],
  [
    'a list grown, sent whole',
    edit('List push', (draft) => {
      data(draft, 'ns:e003').list.push(7);
    }),
    ['el-set'],
  ],
  [
    'the notes in meta',
    edit('Notes', (draft) => {
      const element = draft.namespaces[0]?.elements[0];
      if (element) element.meta.notes = 'A note';
    }),
    ['el-set'],
  ],
  [
    'an asset added',
    commands.addAsset('ns', { path: 'textures/c.png', mediaType: 'image/png' }),
    ['asset-add'],
  ],
  ['an asset removed', commands.removeAsset('ns', 'textures/a.png'), ['asset-remove']],
  [
    'an asset replaced',
    edit('Replace asset', (draft) => {
      const assets = draft.namespaces[0]?.assets ?? [];
      assets[0] = { path: 'textures/a.png', mediaType: 'image/webp' };
    }),
    ['asset-remove', 'asset-add'],
  ],
];

/** Two more elements, between the others on the other copy. */
const EXTRAS: AddressedOperation[] = ['ns:e002b', 'ns:e004b'].map((id) => ({
  op: 'el-add',
  key: { ns: 'ns', id, kind: 'test:thing' },
  value: thing(id, { x: -1, list: [], ref: '', nested: { y: -1 } }),
}));

function withExtraNamespace(project: Project): Project {
  return applyTo(project, [{ op: 'ns-add', ns: 'other' }]);
}

describe('changes addressed by id (ADR 0162 D4 and D-c as found)', () => {
  it.each(FORMS)('round-trips %s on a copy with elements in another order', (_, command, forms) => {
    const start = withExtraNamespace(startProject(8));
    const mine = new CommandStack(start);
    const before = mine.state;
    mine.execute(command);
    const ops = address(before, mine.state);
    expect(ops.map((op) => op.op)).toEqual(forms);
    // The other copy has two more elements in between, and its namespace's elements reversed.
    const other = new CommandStack(applyTo(start, EXTRAS));
    other.applyRemote(patchesFor(other.state, ops));
    const reversed = produceReversed(applyTo(start, EXTRAS));
    const third = new CommandStack(reversed);
    third.applyRemote(patchesFor(third.state, ops));
    const expected = saved(applyTo(mine.state, EXTRAS));
    expect(saved(other.state)).toEqual(expected);
    expect(saved(third.state)).toEqual(expected);
    // The inverse undoes it on both.
    const inverse = addressInverse(before, mine.state);
    expect(saved(applyTo(other.state, inverse))).toEqual(saved(applyTo(start, EXTRAS)));
    expect(saved(applyTo(third.state, inverse))).toEqual(saved(applyTo(start, EXTRAS)));
  });

  it('visits only what Immer did not share: nothing for the same state', () => {
    const state = startProject(8);
    expect(address(state, state)).toEqual([]);
    const stack = new CommandStack(state);
    const before = stack.state;
    stack.execute(commands.setSetting('colour', 'red'));
    expect(address(before, stack.state)).toEqual([]);
  });

  it('refuses what does not fit a copy, changing nothing', () => {
    const state = startProject(4);
    const key = { ns: 'ns', id: 'ns:gone', kind: 'test:thing' };
    const fits = (ops: AddressedOperation[]) => {
      try {
        applyTo(state, ops);
        return 'fits';
      } catch (error) {
        expect(error).toBeInstanceOf(AddressedFitError);
        return (error as Error).message;
      }
    };
    expect(fits([{ op: 'el-set', key, path: ['data', 'x'], value: 1 }])).toBe(
      'The change does not fit this copy: no element ns:gone (test:thing).',
    );
    const real = { ns: 'ns', id: 'ns:e001', kind: 'test:thing' };
    expect(fits([{ op: 'el-set', key: real, path: ['data', 'list', '5'], value: 1 }])).toMatch(
      /past the list/,
    );
    expect(fits([{ op: 'el-set', key: real, path: ['data', 'list', '2'], value: 1 }])).toBe('fits');
    expect(fits([{ op: 'el-set', key: real, path: ['data', 'list', '1e3'], value: 1 }])).toMatch(
      /not a list position/,
    );
    expect(fits([{ op: 'el-set', key: real, path: ['data', 'missing', 'y'], value: 1 }])).toMatch(
      /nothing at data\/missing/,
    );
    expect(
      fits([{ op: 'el-add', key: real, value: state.namespaces[0]?.elements[1] as never }]),
    ).toMatch(/already there/);
    expect(fits([{ op: 'ns-add', ns: 'ns' }])).toMatch(/already there/);
    expect(fits([{ op: 'asset-remove', ns: 'ns', path: 'nope.png' }])).toMatch(/no asset/);
    expect(
      fits([
        {
          op: 'asset-add',
          ns: 'zz',
          path: 'a.png',
          value: { path: 'a.png', mediaType: 'image/png' },
        },
      ]),
    ).toMatch(/no namespace zz/);
    expect(() => patchesFor(state, [{ op: 'el-remove', key }])).toThrow(AddressedFitError);
  });

  it('applies several operations on one namespace in one recipe', () => {
    const state = startProject(4);
    const value = (id: string) => thing(id, { x: 0, list: [], ref: '', nested: { y: 0 } });
    const ops: AddressedOperation[] = [
      {
        op: 'el-add',
        key: { ns: 'ns', id: 'ns:e000a', kind: 'test:thing' },
        value: value('ns:e000a'),
      },
      { op: 'el-remove', key: { ns: 'ns', id: 'ns:e002', kind: 'test:thing' } },
      {
        op: 'el-set',
        key: { ns: 'ns', id: 'ns:e003', kind: 'test:thing' },
        path: ['data', 'x'],
        value: 7,
      },
      {
        op: 'el-add',
        key: { ns: 'ns', id: 'ns:e005', kind: 'test:thing' },
        value: value('ns:e005'),
      },
    ];
    const next = applyTo(state, ops);
    expect(next.namespaces[0]?.elements.map((element) => element.id)).toEqual([
      'ns:e000',
      'ns:e000a',
      'ns:e001',
      'ns:e003',
      'ns:e005',
    ]);
    expect(next.namespaces[0]?.elements[3]?.data).toMatchObject({ x: 7 });
    expect(Object.isFrozen(next.namespaces[0]?.elements[1])).toBe(true);
    // The draft recipe is the same when run by hand.
    const stack = new CommandStack(state);
    stack.execute({ id: 'x', label: 'x', apply: (draft) => applyAddressed(draft, ops) });
    expect(saved(stack.state)).toEqual(saved(next));
  });
});

/** The project with its first namespace's elements in reversed order. */
function produceReversed(project: Project): Project {
  const copy = structuredClone(project);
  copy.namespaces[0]?.elements.reverse();
  return copy;
}

describe('the clash rule (ADR 0162 D5, paths cut at the first array index)', () => {
  const key = (id: string) => ({ ns: 'ns', id, kind: 'test:thing' });
  const set = (id: string, ...path: string[]): AddressedOperation => ({
    op: 'el-set',
    key: key(id),
    path,
    value: 1,
  });
  const meets = (a: AddressedOperation[], b: AddressedOperation[]) =>
    clash(clashKeys(a), clashKeys(b));

  it('clashes on the same field, and on anything in the same list', () => {
    expect(meets([set('ns:a', 'data', 'x')], [set('ns:a', 'data', 'x')])).toBe(true);
    expect(meets([set('ns:a', 'data', 'list', '0')], [set('ns:a', 'data', 'list', '3', 'y')])).toBe(
      true,
    );
    expect(meets([set('ns:a', 'data', 'list')], [set('ns:a', 'data', 'list', '1')])).toBe(true);
    expect(clashKeys([set('ns:a', 'data', 'list', '2', 'y')])).toEqual([
      'n/ns/e/test:thing/ns:a/data/list',
    ]);
  });

  it('does not clash on different fields of one element, or on different elements', () => {
    expect(meets([set('ns:a', 'data', 'x')], [set('ns:a', 'data', 'y')])).toBe(false);
    expect(meets([set('ns:a', 'data', 'x')], [set('ns:b', 'data', 'x')])).toBe(false);
    expect(meets([set('ns:a', 'data', 'nested', 'y')], [set('ns:a', 'data', 'nested', 'z')])).toBe(
      false,
    );
    // An id that starts with another's is not inside it: each part is escaped.
    expect(meets([{ op: 'el-remove', key: key('ns:a') }], [set('ns:a/b', 'data', 'x')])).toBe(
      false,
    );
    expect(meets([set('ns:a', 'data', 'a/b')], [set('ns:a', 'data', 'a', 'b')])).toBe(false);
    expect(
      meets(
        [{ op: 'project', path: ['settings', 'a'], value: 1 }],
        [{ op: 'project', path: ['settings', 'b'], value: 1 }],
      ),
    ).toBe(false);
  });

  it('clashes when an element is removed, renamed or its namespace goes', () => {
    expect(meets([{ op: 'el-remove', key: key('ns:a') }], [set('ns:a', 'data', 'x')])).toBe(true);
    const rename: AddressedOperation[] = [
      { op: 'el-remove', key: key('ns:a') },
      {
        op: 'el-add',
        key: key('ns:z'),
        value: thing('ns:z', { x: 0, list: [], ref: '', nested: { y: 0 } }),
      },
      set('ns:b', 'data', 'ref'),
    ];
    expect(meets(rename, [set('ns:a', 'meta', 'notes')])).toBe(true);
    expect(meets(rename, [set('ns:b', 'data', 'ref')])).toBe(true);
    expect(meets(rename, [set('ns:b', 'data', 'x')])).toBe(false);
    expect(meets([{ op: 'ns-remove', ns: 'ns' }], [set('ns:c', 'data', 'x')])).toBe(true);
    expect(
      meets(
        [{ op: 'project', path: ['settings', 'a'], value: 1 }],
        [{ op: 'project', path: ['settings', 'a', 'b'], value: 1 }],
      ),
    ).toBe(true);
    expect(
      meets(
        [{ op: 'project', path: ['targets'], value: [] }],
        [{ op: 'project', path: ['targets', '0'], value: 'x' }],
      ),
    ).toBe(true);
  });

  it('clashes a written file with its record removed, and with another write', () => {
    const write = [{ path: 'assets/ns/textures/a.png', sha256: 'a'.repeat(64), size: 1 }];
    expect(
      clash(
        changeKeys([], write),
        changeKeys([{ op: 'asset-remove', ns: 'ns', path: 'textures/a.png' }]),
      ),
    ).toBe(true);
    expect(clash(changeKeys([], write), changeKeys([], write))).toBe(true);
    expect(
      clash(
        changeKeys([], write),
        changeKeys([{ op: 'asset-remove', ns: 'ns', path: 'textures/b.png' }]),
      ),
    ).toBe(false);
  });

  it('addresses, re-addresses and checks one change within 2 ms together on 300 elements', () => {
    const state = startProject(300);
    const host = new CommandStack(state);
    const guest = new CommandStack(applyTo(state, EXTRAS));
    const order = new HostOrder();
    for (let index = 0; index < 50; index++) {
      order.commit({
        author: 'g2',
        ops: [set(`ns:e${String(index).padStart(3, '0')}`, 'data', 'x')],
        assets: [],
      });
    }
    const times: number[] = [];
    for (let round = 0; round < 200; round++) {
      const id = `ns:e${String(100 + (round % 150)).padStart(3, '0')}`;
      const before = guest.state;
      guest.execute(
        edit('Set x', (draft) => {
          data(draft, id).x = round;
        }),
      );
      const after = guest.state;
      const started = performance.now();
      const ops = address(before, after);
      const verdict = order.check(
        { type: 'change', base: 0, id: `g1-${round}`, author: 'g1', label: 'x', ops, assets: [] },
        'g1',
      );
      const patches = patchesFor(host.state, ops);
      times.push(performance.now() - started);
      expect(verdict.verdict).toBe('accept');
      host.applyRemote(patches);
    }
    times.sort((a, b) => a - b);
    const median = times[100] as number;
    expect(median).toBeLessThan(2);
    expect(saved(applyTo(host.state, EXTRAS))).toEqual(saved(guest.state));
  });
});
