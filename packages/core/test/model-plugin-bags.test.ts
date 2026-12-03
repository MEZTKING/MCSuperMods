import { describe, expect, it } from 'vitest';
import {
  CommandStack,
  commands,
  createElement,
  createEmptyProject,
  createMemoryFileSystem,
  type Element,
  loadProject,
  type Project,
  saveProject,
  utf8,
} from '../src/index';
import { fixedNow, testRegistry } from './helpers/kinds';

/** `meta.plugins` (ADR 0137 D2, B850): plugins' own bags, kept through load and save. */
const projectWith = (): Project => {
  const project = createEmptyProject('Bags', { targets: ['mc-1.0'] });
  project.namespaces = [
    {
      name: 'alpha',
      elements: [
        createElement({ id: 'alpha:ruby', kind: 'test:thing', data: { size: 1 }, now: fixedNow }),
      ],
      assets: [],
    },
  ];
  return project;
};

const PATH = 'content/alpha/thing/ruby.json';
const elementOf = (stack: CommandStack): Element =>
  stack.state.namespaces[0]?.elements[0] as Element;

describe('commands.setElementPluginValue', () => {
  it('writes the bag, keeps other bags, removes an empty bag and the map, and undoes', () => {
    const stack = new CommandStack(projectWith());
    stack.execute(commands.setElementPluginValue('alpha:ruby', 'sample.notes', '/note', 'Hi'));
    stack.execute(commands.setElementPluginValue('alpha:ruby', 'other.tool', '/x/y', 2));
    expect(elementOf(stack).meta.plugins).toEqual({
      'other.tool': { x: { y: 2 } },
      'sample.notes': { note: 'Hi' },
    });
    expect(elementOf(stack).data).toEqual({ size: 1 });
    stack.execute(commands.setElementPluginValue('alpha:ruby', 'other.tool', '/x', undefined));
    expect(elementOf(stack).meta.plugins).toEqual({ 'sample.notes': { note: 'Hi' } });
    stack.execute(commands.setElementPluginValue('alpha:ruby', 'sample.notes', '/note', undefined));
    expect('plugins' in elementOf(stack).meta).toBe(false);
    stack.undo();
    expect(elementOf(stack).meta.plugins).toEqual({ 'sample.notes': { note: 'Hi' } });
  });

  it('coalesces typing into one undo step', () => {
    const stack = new CommandStack(projectWith());
    for (const text of ['H', 'Hi', 'Hi!']) {
      stack.execute(
        commands.setElementPluginValue('alpha:ruby', 'sample.notes', '/note', text, {
          coalesce: 'typing:/note',
        }),
      );
    }
    stack.undo();
    expect('plugins' in elementOf(stack).meta).toBe(false);
  });

  it('replaces a whole bag and refuses one that is not an object', () => {
    const stack = new CommandStack(projectWith());
    stack.execute(commands.setElementPluginValue('alpha:ruby', 'sample.notes', '', { a: 1 }));
    expect(elementOf(stack).meta.plugins).toEqual({ 'sample.notes': { a: 1 } });
    expect(() => commands.setElementPluginValue('alpha:ruby', 'sample.notes', '', 3)).toThrow();
    expect(() => commands.setElementPluginValue('alpha:ruby', '', '/a', 3)).toThrow();
  });
});

describe('ElementMeta.plugins', () => {
  it('round-trips through save and load with sorted keys', async () => {
    const registry = testRegistry();
    const stack = new CommandStack(projectWith());
    stack.execute(commands.setElementPluginValue('alpha:ruby', 'zeta.tool', '/b', true));
    stack.execute(commands.setElementPluginValue('alpha:ruby', 'sample.notes', '/z', 'last'));
    stack.execute(commands.setElementPluginValue('alpha:ruby', 'sample.notes', '/a', 'first'));
    const fs = createMemoryFileSystem();
    await saveProject(fs, stack.state, registry);
    const text = utf8.decode(fs.snapshot()[PATH] as Uint8Array);
    const document = JSON.parse(text) as { meta: { plugins: Record<string, object> } };
    expect(Object.keys(document.meta.plugins)).toEqual(['sample.notes', 'zeta.tool']);
    expect(Object.keys(document.meta.plugins['sample.notes'] as object)).toEqual(['a', 'z']);
    const { project: loaded, problems } = await loadProject(fs, registry);
    expect(problems).toEqual([]);
    expect(loaded).toEqual(stack.state);
    const again = createMemoryFileSystem();
    await saveProject(again, loaded, registry);
    expect(again.snapshot()).toEqual(fs.snapshot());
  });

  it('writes nothing for an element without bags, and drops malformed bags on load', async () => {
    const registry = testRegistry();
    const fs = createMemoryFileSystem();
    await saveProject(fs, projectWith(), registry);
    const document = JSON.parse(utf8.decode(fs.snapshot()[PATH] as Uint8Array)) as {
      meta: Record<string, unknown>;
    };
    expect('plugins' in document.meta).toBe(false);
    for (const bad of [
      'notes',
      { 'sample.notes': 'x' },
      { 'sample.notes': {} },
      { '': { a: 1 } },
    ]) {
      document.meta.plugins = bad;
      await fs.writeFile(PATH, utf8.encode(JSON.stringify(document)));
      const { project, problems } = await loadProject(fs, registry);
      expect(problems).toEqual([]);
      expect(project.namespaces[0]?.elements[0]?.meta).toEqual({ createdAt: fixedNow() });
    }
    document.meta.plugins = { good: { a: 1 }, bad: [1] };
    await fs.writeFile(PATH, utf8.encode(JSON.stringify(document)));
    const { project } = await loadProject(fs, registry);
    expect(project.namespaces[0]?.elements[0]?.meta.plugins).toEqual({ good: { a: 1 } });
  });
});
