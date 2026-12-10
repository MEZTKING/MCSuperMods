/**
 * Ids unique within an id space (ADR 0156 D4 to D6): the commands, undo and redo, references and
 * renames, and the expansion, over the clash fixture `fixtures/shared-ids/`.
 */
import { definePlugin, type ElementPatch, type Json, type ProjectExpander } from '@msm/plugin-api';
import { describe, expect, it } from 'vitest';
import {
  AmbiguousElementError,
  buildReferenceIndex,
  CommandStack,
  collectTextReferences,
  commands,
  createElement,
  createMemoryFileSystem,
  DuplicateElementError,
  type Element,
  ElementNotFoundError,
  elementKey,
  expandProjectSync,
  expansionOriginKey,
  findElement,
  idSpacesOf,
  loadProject,
  mapProblemsToOrigins,
  ProblemCodes,
  type Project,
  type ProjectCommand,
  type Reference,
  type ResourceLocation,
} from '../src/index';
import { fixturePath, readFixture } from './helpers/disk';
import { fixedNow } from './helpers/kinds';
import { sharedIdRegistry } from './helpers/shared-ids';
import { testTarget } from './helpers/target';

const registry = sharedIdRegistry();
const spaces = (kind: string) => idSpacesOf(registry, kind);

async function fixtureProject(): Promise<Project> {
  const { project } = await loadProject(
    createMemoryFileSystem(readFixture(fixturePath('shared-ids'))),
    registry,
  );
  return project;
}

const BLOCK_STATE = 'minecraft:block_definition';
const ITEM_DEFINITION = 'minecraft:item_definition';

const dataOf = (project: Project, id: ResourceLocation, kind: string): Json | undefined =>
  findElement(project, id, kind)?.data;

const refsOf = (project: Project) =>
  project.namespaces.flatMap((namespace) => namespace.elements.map(elementKey));

/** Runs a command, then undo and redo, checking each state. */
function roundTrip(project: Project, command: ProjectCommand, check: (after: Project) => void) {
  const stack = new CommandStack(project);
  stack.execute(command);
  const after = stack.state;
  check(after);
  stack.undo();
  expect(stack.state).toEqual(project);
  stack.redo();
  expect(stack.state).toEqual(after);
}

describe('every id-taking command on a shared id (ADR 0156 D4)', () => {
  const cases: [string, (kind?: string) => ProjectCommand][] = [
    ['removeElement', (kind) => commands.removeElement('demo:ruby', kind ? { kind } : {})],
    [
      'setElementData',
      (kind) => commands.setElementData('demo:ruby', { changed: true }, kind ? { kind } : {}),
    ],
    [
      'setElementValue',
      (kind) => commands.setElementValue('demo:ruby', '/changed', true, kind ? { kind } : {}),
    ],
    [
      'setElementPluginValue',
      (kind) =>
        commands.setElementPluginValue('demo:ruby', 'p', '/changed', true, kind ? { kind } : {}),
    ],
    [
      'setElementNotes',
      (kind) => commands.setElementNotes('demo:ruby', 'changed', kind ? { kind } : {}),
    ],
    [
      'renameElement',
      (kind) => commands.renameElement('demo:ruby', 'demo:gem', [], kind ? { kind, spaces } : {}),
    ],
  ];

  it.each(cases)('%s throws AmbiguousElementError without a kind', async (_name, make) => {
    const project = await fixtureProject();
    const stack = new CommandStack(project);
    expect(() => stack.execute(make())).toThrow(AmbiguousElementError);
    expect(stack.state).toBe(project);
  });

  it.each(cases)(
    '%s edits the element of the kind given, with undo and redo',
    async (name, make) => {
      const project = await fixtureProject();
      const blockState = findElement(project, 'demo:ruby', BLOCK_STATE);
      roundTrip(project, make(ITEM_DEFINITION), (after) => {
        // The other element of the pair is untouched.
        expect(findElement(after, 'demo:ruby', BLOCK_STATE)).toEqual(blockState);
        const item = after.namespaces[0]?.elements.find(
          (element) => element.kind === ITEM_DEFINITION,
        );
        if (name === 'removeElement') expect(item).toBeUndefined();
        else if (name === 'renameElement') expect(item?.id).toBe('demo:gem');
        else expect(item).not.toEqual(findElement(project, 'demo:ruby', ITEM_DEFINITION));
      });
    },
  );

  it('refuses a kind that does not hold the id', async () => {
    const project = await fixtureProject();
    const stack = new CommandStack(project);
    expect(() =>
      stack.execute(commands.removeElement('demo:ruby', { kind: 'minecraft:recipe' })),
    ).toThrow(ElementNotFoundError);
  });

  it('works by id alone on an id held once, as before', async () => {
    const project = await fixtureProject();
    roundTrip(project, commands.setElementValue('demo:ruby_tools', '/lines/0', '# x'), (after) => {
      expect(dataOf(after, 'demo:ruby_tools', 'minecraft:function')).toEqual({
        lines: [
          '# x',
          'loot give @s loot demo:ruby_block',
          'execute if block ~ ~-1 ~ #demo:ores run say demo:ruby',
        ],
      });
    });
  });

  it('coalesces typing into one element only', async () => {
    let now = 0;
    const stack = new CommandStack(await fixtureProject(), { now: () => now });
    const type = (kind: string, value: string) =>
      stack.execute(commands.setElementValue('demo:ruby', '/note', value, { coalesce: 'k', kind }));
    type(BLOCK_STATE, 'a');
    now += 10;
    type(BLOCK_STATE, 'ab');
    now += 10;
    type(ITEM_DEFINITION, 'x');
    stack.undo();
    expect(dataOf(stack.state, 'demo:ruby', BLOCK_STATE)).toMatchObject({ note: 'ab' });
    expect(dataOf(stack.state, 'demo:ruby', ITEM_DEFINITION)).not.toHaveProperty('note');
    stack.undo();
    expect(dataOf(stack.state, 'demo:ruby', BLOCK_STATE)).not.toHaveProperty('note');
    expect(stack.canUndo).toBe(false);
  });
});

describe('addElement and renameElement with and without spaces', () => {
  const recipe = (id: ResourceLocation): Element =>
    createElement({ id, kind: 'minecraft:recipe', data: { type: 'x' }, now: fixedNow });

  it('without spaces refuses any element with the id, as before', async () => {
    const stack = new CommandStack(await fixtureProject());
    expect(() => stack.execute(commands.addElement(recipe('demo:ruby')))).toThrow(
      DuplicateElementError,
    );
  });

  it('with spaces adds beside elements whose spaces do not meet, sorted by id then kind', async () => {
    const project = await fixtureProject();
    roundTrip(project, commands.addElement(recipe('demo:ruby'), { spaces }), (after) => {
      expect(refsOf(after).filter((ref) => ref.endsWith(' demo:ruby'))).toEqual([
        'minecraft:block_definition demo:ruby',
        'minecraft:item_definition demo:ruby',
        'minecraft:recipe demo:ruby',
      ]);
    });
  });

  it('with spaces still refuses a clash, and `*` clashes with everything', async () => {
    const stack = new CommandStack(await fixtureProject());
    expect(() => stack.execute(commands.addElement(recipe('demo:ruby_block'), { spaces }))).toThrow(
      DuplicateElementError,
    );
    const whole = createElement({ id: 'demo:ruby', kind: 'test:whole', data: {}, now: fixedNow });
    expect(() => stack.execute(commands.addElement(whole, { spaces }))).toThrow(
      DuplicateElementError,
    );
    const unknown = createElement({ id: 'demo:ruby', kind: 'other:x', data: {}, now: fixedNow });
    expect(() => stack.execute(commands.addElement(unknown, { spaces }))).toThrow(
      DuplicateElementError,
    );
  });

  it('renames onto an id held only in another space with spaces, not without', async () => {
    const project = await fixtureProject();
    const stack = new CommandStack(project);
    expect(() =>
      stack.execute(
        commands.renameElement('demo:ruby_tools', 'demo:ruby', [], { kind: 'minecraft:function' }),
      ),
    ).toThrow(DuplicateElementError);
    roundTrip(
      project,
      commands.renameElement('demo:ruby_tools', 'demo:ruby', [], { spaces }),
      (after) => {
        expect(findElement(after, 'demo:ruby', 'minecraft:function')).toBeDefined();
      },
    );
    expect(() =>
      stack.execute(
        commands.renameElement('demo:ruby_block', 'demo:spring', [], {
          kind: 'minecraft:recipe',
          spaces,
        }),
      ),
    ).not.toThrow();
    expect(() =>
      stack.execute(
        commands.renameElement('demo:ores', 'demo:spring', [], {
          kind: 'minecraft:tag/item',
          spaces: () => ['worldgen/placed_feature'],
        }),
      ),
    ).toThrow(DuplicateElementError);
  });

  it('renames one of a pair and leaves the other where it is', async () => {
    const project = await fixtureProject();
    roundTrip(
      project,
      commands.renameElement('demo:ores', 'demo:gems', [], { kind: 'minecraft:tag/item', spaces }),
      (after) => {
        expect(findElement(after, 'demo:ores', 'minecraft:tag/block')).toBeDefined();
        expect(findElement(after, 'demo:ores', 'minecraft:tag/item')).toBeUndefined();
        expect(findElement(after, 'demo:gems', 'minecraft:tag/item')).toBeDefined();
      },
    );
  });
});

describe('references from two elements with one id (ADR 0156 D5)', () => {
  /** Text references in every element's `lines`, so the tags can refer too. */
  const textReferences = (element: Element): Reference[] => {
    const lines = (element.data as { lines?: string[] }).lines;
    return lines === undefined
      ? []
      : collectTextReferences(element, lines, new Set(['demo:gem', 'demo:ruby']));
  };

  async function withLines(): Promise<Project> {
    const project = await fixtureProject();
    const stack = new CommandStack(project);
    stack.execute(
      commands.setElementValue('demo:ores', '/lines', ['say demo:gem'], {
        kind: 'minecraft:tag/block',
      }),
    );
    stack.execute(
      commands.setElementValue('demo:ores', '/lines', ['say demo:gem'], {
        kind: 'minecraft:tag/item',
      }),
    );
    stack.execute(
      commands.addElement(
        createElement({ id: 'demo:gem', kind: 'minecraft:recipe', data: {}, now: fixedNow }),
        { spaces },
      ),
    );
    return stack.state;
  }

  it('records the referencing element’s kind and finds references by id and kind', async () => {
    const project = await withLines();
    const index = buildReferenceIndex(project, () => undefined, textReferences);
    const fromBlockTag = index.referencesFrom('demo:ores', 'minecraft:tag/block');
    expect(fromBlockTag).toEqual([
      {
        from: 'demo:ores',
        fromKind: 'minecraft:tag/block',
        path: '/lines/0',
        registry: '',
        to: 'demo:gem',
        range: { start: 4, end: 12 },
      },
    ]);
    expect(index.referencesFrom('demo:ores')).toHaveLength(2);
    expect(index.referencesTo('demo:gem').map((reference) => reference.fromKind)).toEqual([
      'minecraft:tag/block',
      'minecraft:tag/item',
    ]);
  });

  it('rewrites the reference in the element of its kind only', async () => {
    const project = await withLines();
    const index = buildReferenceIndex(project, () => undefined, textReferences);
    const references = index.referencesFrom('demo:ores', 'minecraft:tag/item');
    roundTrip(
      project,
      commands.renameElement('demo:gem', 'demo:jewel', references, { spaces }),
      (after) => {
        expect(dataOf(after, 'demo:ores', 'minecraft:tag/item')).toMatchObject({
          lines: ['say demo:jewel'],
        });
        expect(dataOf(after, 'demo:ores', 'minecraft:tag/block')).toMatchObject({
          lines: ['say demo:gem'],
        });
      },
    );
  });

  it('refuses a reference without a kind from a shared id', async () => {
    const project = await withLines();
    const [reference] = buildReferenceIndex(project, () => undefined, textReferences)
      .referencesFrom('demo:ores', 'minecraft:tag/item')
      .map(({ fromKind: _kind, ...rest }) => rest);
    const stack = new CommandStack(project);
    expect(() =>
      stack.execute(
        commands.renameElement('demo:gem', 'demo:jewel', [reference as Reference], { spaces }),
      ),
    ).toThrow(AmbiguousElementError);
  });
});

describe('expansion on a shared id (ADR 0156 D6)', () => {
  const pluginWith = (patches: ElementPatch[]) => {
    const expander: ProjectExpander = {
      id: 'test.expander',
      kinds: ['minecraft:function'],
      expand: () => ({ patches, problems: [] }),
    };
    return definePlugin({
      id: 'test.expanding',
      apiVersion: '^1.0.0',
      contributes: { projectExpanders: [expander] },
    });
  };
  const origin = { elementId: 'demo:ruby_tools', pointer: '/lines/1' };

  it('refuses an id-only patch on a shared id', async () => {
    const project = await fixtureProject();
    const result = expandProjectSync(
      project,
      [pluginWith([{ elementId: 'demo:ruby', path: ['note'], value: 1, origin }])],
      testTarget,
    );
    expect(result.problems).toEqual([
      {
        severity: 'error',
        code: ProblemCodes.expansionInvalidPatch,
        elementId: 'demo:ruby_tools',
        path: '/lines/1',
        message:
          'Project expander "test.expander" made a patch that cannot be applied: demo:ruby names a name two things share; say which kind.',
      },
    ]);
    expect(result.project).toEqual(project);
  });

  it('applies a patch with a kind to that element only, keying its origin with the kind', async () => {
    const project = await fixtureProject();
    const result = expandProjectSync(
      project,
      [
        pluginWith([
          {
            elementId: 'demo:ruby',
            elementKind: ITEM_DEFINITION,
            path: ['note'],
            value: 1,
            origin: { ...origin, elementKind: 'minecraft:function' },
          },
          { elementId: 'demo:ruby_tools', path: ['note'], value: 2, origin },
        ]),
      ],
      testTarget,
    );
    expect(result.problems).toEqual([]);
    expect(dataOf(result.project, 'demo:ruby', ITEM_DEFINITION)).toMatchObject({ note: 1 });
    expect(dataOf(result.project, 'demo:ruby', BLOCK_STATE)).not.toHaveProperty('note');
    expect([...result.origins.keys()]).toEqual([
      expansionOriginKey('demo:ruby', '/note', ITEM_DEFINITION),
      // An id held once keeps the key it had.
      expansionOriginKey('demo:ruby_tools', '/note'),
    ]);
    expect(expansionOriginKey('demo:ruby', '/note', ITEM_DEFINITION)).toBe(
      'minecraft:item_definition demo:ruby#/note',
    );

    const mapped = mapProblemsToOrigins(
      [
        {
          severity: 'error',
          code: 'x',
          message: 'm',
          elementId: 'demo:ruby',
          elementKind: ITEM_DEFINITION,
          path: '/note',
        },
        // Without a kind, a problem on a shared id is not mapped to a patch of either element.
        { severity: 'error', code: 'y', message: 'm', elementId: 'demo:ruby', path: '/note' },
        {
          severity: 'error',
          code: 'z',
          message: 'm',
          elementId: 'demo:ruby_tools',
          elementKind: 'minecraft:function',
          path: '/note',
        },
      ],
      result.origins,
    );
    expect(mapped).toEqual([
      {
        severity: 'error',
        code: 'x',
        message: 'm',
        elementId: 'demo:ruby_tools',
        elementKind: 'minecraft:function',
        path: '/lines/1',
      },
      { severity: 'error', code: 'y', message: 'm', elementId: 'demo:ruby', path: '/note' },
      {
        severity: 'error',
        code: 'z',
        message: 'm',
        elementId: 'demo:ruby_tools',
        path: '/lines/1',
      },
    ]);
  });

  it('refuses a patch naming a kind that does not hold the id', async () => {
    const result = expandProjectSync(
      await fixtureProject(),
      [
        pluginWith([
          {
            elementId: 'demo:ruby',
            elementKind: 'minecraft:recipe',
            path: ['note'],
            value: 1,
            origin,
          },
        ]),
      ],
      testTarget,
    );
    expect(result.problems.map((problem) => problem.message)).toEqual([
      'Project expander "test.expander" made a patch that cannot be applied: element demo:ruby of kind minecraft:recipe does not exist.',
    ]);
  });
});

describe('world designs with spaces (ADR 0156 D4)', () => {
  const design = createElement({
    id: 'demo:world',
    kind: 'test:whole',
    data: { design: true },
    now: fixedNow,
  });
  const recipeOf = (id: ResourceLocation) =>
    createElement({ id, kind: 'minecraft:recipe', data: { made: true }, now: fixedNow });

  async function withDesign(): Promise<Project> {
    const stack = new CommandStack(await fixtureProject());
    stack.execute(commands.addElement(design));
    return stack.state;
  }

  it('expands into an id another space holds only with spaces', async () => {
    const project = await withDesign();
    const stack = new CommandStack(project);
    expect(() =>
      stack.execute(commands.expandWorldDesign('demo:world', [recipeOf('demo:ruby')])),
    ).toThrow(DuplicateElementError);
    roundTrip(
      project,
      commands.expandWorldDesign('demo:world', [recipeOf('demo:ruby')], { spaces }),
      (after) => {
        expect(findElement(after, 'demo:world')).toBeUndefined();
        expect(dataOf(after, 'demo:ruby', 'minecraft:recipe')).toEqual({ made: true });
      },
    );
    expect(() =>
      commands.expandWorldDesign('demo:world', [recipeOf('demo:a'), recipeOf('demo:a')], {
        spaces,
      }),
    ).toThrow(/twice/);
  });

  it('collapses one of a pair by its kind', async () => {
    const project = await fixtureProject();
    roundTrip(
      project,
      commands.collapseIntoWorldDesign(
        { ...design, id: 'demo:spring' },
        [{ id: 'demo:spring', kind: 'minecraft:worldgen/placed_feature' }],
        [],
        {
          // As if the design held only the placed features' space.
          spaces: (kind) => (kind === 'test:whole' ? ['worldgen/placed_feature'] : spaces(kind)),
        },
      ),
      (after) => {
        expect(findElement(after, 'demo:spring', 'test:whole')).toBeDefined();
        expect(
          findElement(after, 'demo:spring', 'minecraft:worldgen/placed_feature'),
        ).toBeUndefined();
        expect(
          findElement(after, 'demo:spring', 'minecraft:worldgen/configured_feature'),
        ).toBeDefined();
      },
    );
    const stack = new CommandStack(project);
    expect(() =>
      stack.execute(
        commands.collapseIntoWorldDesign(
          { ...design, id: 'demo:spring' },
          [{ id: 'demo:spring', kind: 'minecraft:worldgen/placed_feature' }],
          [],
        ),
      ),
    ).toThrow(DuplicateElementError);
  });
});
