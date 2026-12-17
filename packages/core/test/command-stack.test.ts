import type { Json } from '@msm/plugin-api';
import { describe, expect, it } from 'vitest';
import {
  type CommandEffect,
  type CommandEvent,
  CommandStack,
  commands,
  createElement,
  createEmptyProject,
  DuplicateElementError,
  ElementNotFoundError,
  immerPatchesToJsonPatch,
  type JsonPatchOperation,
  type Project,
  type ProjectCommand,
  type StoredStep,
  toJsonPointer,
} from '../src/index';
import { fixedNow } from './helpers/kinds';

function projectWithElement(): Project {
  const project = createEmptyProject('P');
  project.namespaces.push({
    name: 'ns',
    elements: [createElement({ id: 'ns:a', kind: 'test:thing', data: { x: 1 }, now: fixedNow })],
    assets: [],
  });
  return project;
}

const setX = (value: number): ProjectCommand => ({
  id: 'test.set-x',
  label: `Set x to ${value}`,
  apply(draft) {
    const data = draft.namespaces[0]?.elements[0]?.data as { x: number };
    data.x = value;
  },
});

describe('toJsonPointer', () => {
  it('escapes ~ and / per RFC 6901', () => {
    expect(toJsonPointer([])).toBe('');
    expect(toJsonPointer(['a', 0, 'b'])).toBe('/a/0/b');
    expect(toJsonPointer(['a/b', '~c', '~/'])).toBe('/a~1b/~0c/~0~1');
    expect(toJsonPointer([''])).toBe('/');
  });

  it('converts Immer patches', () => {
    expect(
      immerPatchesToJsonPatch([
        { op: 'replace', path: ['a', 1], value: 2 },
        { op: 'remove', path: ['b/c'] },
        { op: 'add', path: ['d'], value: { e: null } },
      ]),
    ).toEqual([
      { op: 'replace', path: '/a/1', value: 2 },
      { op: 'remove', path: '/b~1c' },
      { op: 'add', path: '/d', value: { e: null } },
    ]);
  });
});

describe('CommandStack', () => {
  it('emits RFC 6902 patches and undoes and redoes them', () => {
    const initial = projectWithElement();
    const snapshot = structuredClone(initial);
    const stack = new CommandStack(initial);
    const patches = stack.execute(setX(5));
    expect(patches).toEqual([{ op: 'replace', path: '/namespaces/0/elements/0/data/x', value: 5 }]);
    expect(stack.canUndo).toBe(true);
    expect(stack.undoLabel()).toBe('Set x to 5');
    const after = structuredClone(stack.state);

    expect(stack.undo()).toBe(true);
    expect(stack.state).toEqual(snapshot);
    expect(stack.canRedo).toBe(true);
    expect(stack.redoLabel()).toBe('Set x to 5');

    expect(stack.redo()).toBe(true);
    expect(stack.state).toEqual(after);
    expect(stack.redo()).toBe(false);
  });

  it('returns false when there is nothing to undo or redo', () => {
    const stack = new CommandStack(createEmptyProject('P'));
    expect(stack.undo()).toBe(false);
    expect(stack.redo()).toBe(false);
    expect(stack.undoLabel()).toBeUndefined();
    expect(stack.redoLabel()).toBeUndefined();
  });

  it('freezes states', () => {
    const stack = new CommandStack(projectWithElement());
    expect(Object.isFrozen(stack.state)).toBe(true);
    stack.execute(setX(2));
    expect(Object.isFrozen(stack.state.namespaces[0]?.elements[0]?.data)).toBe(true);
  });

  it('tracks the dirty state against the saved version', () => {
    const stack = new CommandStack(projectWithElement());
    expect(stack.isDirty).toBe(false);
    stack.execute(setX(2));
    expect(stack.isDirty).toBe(true);
    stack.markSaved();
    expect(stack.isDirty).toBe(false);
    stack.execute(setX(3));
    expect(stack.isDirty).toBe(true);
    stack.undo();
    expect(stack.isDirty).toBe(false);
    stack.undo();
    expect(stack.isDirty).toBe(true);
    stack.redo();
    expect(stack.isDirty).toBe(false);
  });

  it('stays dirty when the saved state is discarded from the redo history', () => {
    const stack = new CommandStack(projectWithElement());
    stack.execute(setX(2));
    stack.markSaved();
    stack.undo();
    stack.execute(setX(2));
    expect(stack.isDirty).toBe(true);
  });

  it('drops the oldest entries beyond the limit', () => {
    const stack = new CommandStack(projectWithElement(), { limit: 2 });
    stack.execute(setX(2));
    stack.execute(setX(3));
    stack.execute(setX(4));
    expect(stack.undo()).toBe(true);
    expect(stack.undo()).toBe(true);
    expect(stack.undo()).toBe(false);
    expect(stack.state.namespaces[0]?.elements[0]?.data).toEqual({ x: 2 });
    expect(stack.isDirty).toBe(true);
  });

  it('rejects an invalid limit', () => {
    expect(() => new CommandStack(createEmptyProject('P'), { limit: 0 })).toThrow(RangeError);
  });

  it('reset clears history and marks the new state as saved', () => {
    const stack = new CommandStack(projectWithElement());
    stack.execute(setX(2));
    stack.reset(createEmptyProject('Other'));
    expect(stack.canUndo).toBe(false);
    expect(stack.canRedo).toBe(false);
    expect(stack.isDirty).toBe(false);
    expect(stack.state.name).toBe('Other');
  });

  it('escapes keys containing / and ~ in patches', () => {
    const stack = new CommandStack(createEmptyProject('P'));
    expect(stack.execute(commands.setSetting('a/b~c', 1))).toEqual([
      { op: 'add', path: '/settings/a~1b~0c', value: 1 },
    ]);
  });

  it('does not record commands that change nothing', () => {
    const stack = new CommandStack(createEmptyProject('P'));
    expect(stack.execute(commands.renameProject('P'))).toEqual([]);
    expect(stack.canUndo).toBe(false);
    expect(stack.isDirty).toBe(false);
  });

  it('leaves state unchanged when a command throws', () => {
    const stack = new CommandStack(createEmptyProject('P'));
    const before = stack.state;
    expect(() =>
      stack.execute({
        id: 'test.fail',
        label: 'Fail',
        apply(draft) {
          draft.name = 'changed';
          throw new Error('boom');
        },
      }),
    ).toThrow('boom');
    expect(stack.state).toBe(before);
    expect(stack.canUndo).toBe(false);
  });

  it('notifies subscribers and supports unsubscribing', () => {
    const stack = new CommandStack(projectWithElement());
    const events: CommandEvent[] = [];
    const unsubscribe = stack.subscribe((event) => events.push(event));
    stack.execute(setX(7));
    stack.undo();
    stack.redo();
    stack.reset(createEmptyProject('R'));
    unsubscribe();
    stack.execute(commands.renameProject('S'));
    expect(events.map((event) => [event.type, event.label])).toEqual([
      ['execute', 'Set x to 7'],
      ['undo', 'Set x to 7'],
      ['redo', 'Set x to 7'],
      ['reset', undefined],
    ]);
    expect(events[1]?.patches).toEqual([
      { op: 'replace', path: '/namespaces/0/elements/0/data/x', value: 1 },
    ]);
    expect(events[3]?.state.name).toBe('R');
    expect(events[3]?.patches).toEqual([]);
  });
});

describe('CommandStack effects (ADR 0045)', () => {
  const write = (token: string): CommandEffect => ({ type: 'test.write', data: { token } });

  it("hands a command's effects to subscribers on execute, undo and redo", () => {
    const stack = new CommandStack(projectWithElement());
    const events: CommandEvent[] = [];
    stack.subscribe((event) => events.push(event));
    stack.execute({ ...setX(2), effects: [write('a'), write('b')] });
    stack.undo();
    stack.redo();
    stack.execute(setX(3));
    expect(events.map((event) => [event.type, event.effects])).toEqual([
      ['execute', [write('a'), write('b')]],
      ['undo', [write('a'), write('b')]],
      ['redo', [write('a'), write('b')]],
      ['execute', []],
    ]);
  });

  it('records a command that only carries effects, as one undo step that makes the project dirty', () => {
    const stack = new CommandStack(projectWithElement());
    const events: CommandEvent[] = [];
    stack.subscribe((event) => events.push(event));
    const before = stack.state;
    expect(
      stack.execute({ id: 'test.bytes', label: 'Write bytes', apply() {}, effects: [write('x')] }),
    ).toEqual([]);
    expect(stack.state).toBe(before);
    expect(stack.canUndo).toBe(true);
    expect(stack.isDirty).toBe(true);
    expect(stack.undoLabel()).toBe('Write bytes');
    expect(stack.undo()).toBe(true);
    expect(stack.isDirty).toBe(false);
    expect(events.map((event) => [event.type, event.patches, event.effects])).toEqual([
      ['execute', [], [write('x')]],
      ['undo', [], [write('x')]],
    ]);
    // Without effects, a no-op is still not recorded.
    stack.execute({ id: 'test.noop', label: 'Nothing', apply() {} });
    expect(stack.canUndo).toBe(false);
  });

  it('merges the effects of coalesced commands in execution order', () => {
    let time = 0;
    const stack = new CommandStack(projectWithElement(), { now: () => time });
    const events: CommandEvent[] = [];
    stack.subscribe((event) => events.push(event));
    stack.execute({ ...setX(2), coalesce: 'x', effects: [write('a')] });
    time = 100;
    stack.execute({ ...setX(3), coalesce: 'x', effects: [write('b')] });
    expect(events[1]?.effects).toEqual([write('b')]);
    stack.undo();
    expect(events[2]?.effects).toEqual([write('a'), write('b')]);
    expect(stack.canUndo).toBe(false);
  });

  it('reset events carry no effects', () => {
    const stack = new CommandStack(projectWithElement());
    const events: CommandEvent[] = [];
    stack.subscribe((event) => events.push(event));
    stack.reset(createEmptyProject('R'));
    expect(events[0]?.effects).toEqual([]);
  });
});

describe('commands', () => {
  const element = (id: `${string}:${string}`) =>
    createElement({ id, kind: 'test:thing', data: { v: 1 }, now: fixedNow });

  it('adds and removes namespaces in sorted order', () => {
    const stack = new CommandStack(createEmptyProject('P'));
    stack.execute(commands.addNamespace('b'));
    stack.execute(commands.addNamespace('a'));
    expect(stack.state.namespaces.map((namespace) => namespace.name)).toEqual(['a', 'b']);
    expect(() => stack.execute(commands.addNamespace('a'))).toThrow(/already exists/);
    expect(() => commands.addNamespace('Bad')).toThrow(/Invalid namespace/);
    stack.execute(commands.removeNamespace('a'));
    expect(stack.state.namespaces.map((namespace) => namespace.name)).toEqual(['b']);
    expect(() => stack.execute(commands.removeNamespace('a'))).toThrow(/does not exist/);
  });

  it('adds elements sorted by id and rejects duplicates and missing namespaces', () => {
    const stack = new CommandStack(createEmptyProject('P'));
    stack.execute(commands.addNamespace('ns'));
    stack.execute(commands.addElement(element('ns:b')));
    stack.execute(commands.addElement(element('ns:a')));
    expect(stack.state.namespaces[0]?.elements.map((e) => e.id)).toEqual(['ns:a', 'ns:b']);
    expect(() => stack.execute(commands.addElement(element('ns:a')))).toThrow(
      DuplicateElementError,
    );
    expect(() => stack.execute(commands.addElement(element('other:a')))).toThrow(/does not exist/);
  });

  it('does not freeze or share the caller element', () => {
    const stack = new CommandStack(createEmptyProject('P'));
    stack.execute(commands.addNamespace('ns'));
    const mine = element('ns:a');
    stack.execute(commands.addElement(mine));
    expect(Object.isFrozen(mine)).toBe(false);
    expect(stack.state.namespaces[0]?.elements[0]).not.toBe(mine);
  });

  it('removes elements and edits data and notes', () => {
    const stack = new CommandStack(createEmptyProject('P'));
    stack.execute(commands.addNamespace('ns'));
    stack.execute(commands.addElement(element('ns:a')));
    stack.execute(commands.setElementData('ns:a', { v: 2 }));
    stack.execute(commands.setElementNotes('ns:a', 'Hello'));
    const loaded = stack.state.namespaces[0]?.elements[0];
    expect(loaded?.data).toEqual({ v: 2 });
    expect(loaded?.meta.notes).toBe('Hello');
    stack.execute(commands.setElementNotes('ns:a', undefined));
    expect('notes' in (stack.state.namespaces[0]?.elements[0]?.meta ?? {})).toBe(false);
    expect(() => stack.execute(commands.setElementData('ns:zz', 1))).toThrow(ElementNotFoundError);
    stack.execute(commands.removeElement('ns:a'));
    expect(stack.state.namespaces[0]?.elements).toEqual([]);
    expect(() => stack.execute(commands.removeElement('ns:a'))).toThrow(ElementNotFoundError);
  });

  it('renames the project and sets settings, undoably', () => {
    const stack = new CommandStack(createEmptyProject('P'));
    stack.execute(commands.renameProject('Q'));
    stack.execute(commands.setSetting('k', { a: [1] }));
    expect(stack.state.name).toBe('Q');
    expect(stack.state.settings).toEqual({ k: { a: [1] } });
    stack.undo();
    stack.undo();
    expect(stack.state).toEqual(createEmptyProject('P'));
  });
});

describe('CommandStack.applyRemote (ADR 0162 D6)', () => {
  const thing = (id: `${string}:${string}`, data: { v: number }) =>
    createElement({ id, kind: 'test:thing', data, now: fixedNow });
  /** An element as a patch's value. */
  const thingValue = (id: `${string}:${string}`, v: number) =>
    structuredClone(thing(id, { v })) as unknown as Json;

  /** A project with elements `ns:a` and `ns:c`, each `{ v: 1 }`. */
  function twoElements(): Project {
    const project = createEmptyProject('P');
    project.namespaces.push({
      name: 'ns',
      elements: [thing('ns:a', { v: 1 }), thing('ns:c', { v: 1 })],
      assets: [],
    });
    return project;
  }

  const ELEMENT = /^\/namespaces\/0\/elements\/(\d+)(.*)$/;

  /** Whether a stored step touches the element at `index`, by its paths before the change. */
  const touchesElement = (index: number) => (step: StoredStep) =>
    [...step.forwardJson, ...step.inverseJson].some(
      (patch) => Number(ELEMENT.exec(patch.path)?.[1] ?? -1) === index,
    );

  const values = (stack: CommandStack) =>
    Object.fromEntries(
      (stack.state.namespaces[0]?.elements ?? []).map((element) => [
        element.id,
        (element.data as { v: number }).v,
      ]),
    );

  it('leaves undo and redo as they were', () => {
    const stack = new CommandStack(projectWithElement());
    stack.execute(setX(2));
    stack.execute(setX(3));
    stack.undo();
    stack.applyRemote([{ op: 'add', path: '/namespaces/0/elements/0/data/y', value: 9 }]);
    expect(stack.state.namespaces[0]?.elements[0]?.data).toEqual({ x: 2, y: 9 });
    expect([stack.canUndo, stack.undoLabel(), stack.canRedo, stack.redoLabel()]).toEqual([
      true,
      'Set x to 2',
      true,
      'Set x to 3',
    ]);
    expect(stack.undo()).toBe(true);
    expect(stack.state.namespaces[0]?.elements[0]?.data).toEqual({ x: 1, y: 9 });
    expect(stack.canUndo).toBe(false);
    expect(stack.redo()).toBe(true);
    expect(stack.redo()).toBe(true);
    expect(stack.state.namespaces[0]?.elements[0]?.data).toEqual({ x: 3, y: 9 });
    expect(stack.canRedo).toBe(false);
  });

  it('ends coalescing, so the next local command is a new undo step', () => {
    let time = 0;
    const stack = new CommandStack(projectWithElement(), { now: () => time });
    stack.execute({ ...setX(2), coalesce: 'x' });
    time = 100;
    stack.applyRemote([{ op: 'add', path: '/settings/k', value: 1 }]);
    time = 200;
    stack.execute({ ...setX(3), coalesce: 'x' });
    expect(stack.undo()).toBe(true);
    expect(stack.state.namespaces[0]?.elements[0]?.data).toEqual({ x: 2 });
    expect(stack.undo()).toBe(true);
    expect(stack.state.namespaces[0]?.elements[0]?.data).toEqual({ x: 1 });
    expect(stack.state.settings).toEqual({ k: 1 });
  });

  it('marks the steps a remote change touched, and undo and redo refuse them', () => {
    const stack = new CommandStack(twoElements());
    const events: CommandEvent[] = [];
    stack.execute(commands.setElementData('ns:a', { v: 2 }));
    stack.execute(commands.setElementData('ns:c', { v: 2 }));
    stack.execute(commands.setElementData('ns:c', { v: 3 }));
    stack.undo();
    const seen: string[] = [];
    stack.applyRemote([{ op: 'replace', path: '/namespaces/0/elements/0/data/v', value: 7 }], [], {
      touches: (step) => {
        seen.push(step.label);
        return touchesElement(0)(step);
      },
    });
    expect(seen).toHaveLength(3);
    expect([stack.isMarked(), stack.isMarked('redo')]).toEqual([false, false]);
    stack.subscribe((event) => events.push(event));
    expect(stack.undo()).toBe(true);
    expect(stack.isMarked()).toBe(true);
    const before = stack.state;
    expect(stack.undo()).toBe(false);
    expect(stack.state).toBe(before);
    expect(stack.canUndo).toBe(true);
    expect(values(stack)).toEqual({ 'ns:a': 7, 'ns:c': 1 });
    expect(events.map((event) => event.type)).toEqual(['undo']);
    // A later change finds the marked step already marked and does not ask again.
    seen.length = 0;
    stack.applyRemote([{ op: 'add', path: '/settings/k', value: 1 }], [], {
      touches: (step) => {
        seen.push(step.label);
        return false;
      },
    });
    expect(seen).toHaveLength(2);
    expect(stack.isMarked()).toBe(true);
  });

  it('refuses to redo a marked step', () => {
    const stack = new CommandStack(twoElements());
    stack.execute(commands.setElementData('ns:a', { v: 2 }));
    stack.undo();
    stack.applyRemote([{ op: 'replace', path: '/namespaces/0/elements/0/data/v', value: 5 }], [], {
      touches: touchesElement(0),
    });
    expect(stack.isMarked('redo')).toBe(true);
    expect(stack.canRedo).toBe(true);
    expect(stack.redo()).toBe(false);
    expect(values(stack)).toEqual({ 'ns:a': 5, 'ns:c': 1 });
    // A new local command replaces the marked redo step as it would any other.
    stack.execute(commands.setElementData('ns:c', { v: 6 }));
    expect([stack.canRedo, stack.isMarked(), stack.isMarked('redo')]).toEqual([
      false,
      false,
      false,
    ]);
    stack.reset(twoElements());
    expect(stack.isMarked()).toBe(false);
  });

  it('makes the project dirty, and keeps dirty and saved true through undo and redo', () => {
    const stack = new CommandStack(projectWithElement());
    stack.applyRemote([{ op: 'add', path: '/settings/k', value: 1 }]);
    expect(stack.isDirty).toBe(true);
    stack.markSaved();
    expect(stack.isDirty).toBe(false);
    stack.execute(setX(2));
    stack.markSaved();
    stack.applyRemote([{ op: 'add', path: '/settings/m', value: 2 }]);
    expect(stack.isDirty).toBe(true);
    // No state in the history is the saved one any more, so none is clean.
    stack.undo();
    expect(stack.isDirty).toBe(true);
    stack.redo();
    expect(stack.isDirty).toBe(true);
    stack.markSaved();
    stack.undo();
    expect(stack.isDirty).toBe(true);
    stack.redo();
    expect(stack.isDirty).toBe(false);
  });

  it('carries the patches, effects, label and author in a remote event', () => {
    const stack = new CommandStack(projectWithElement());
    const events: CommandEvent[] = [];
    stack.subscribe((event) => events.push(event));
    const patches: JsonPatchOperation[] = [
      { op: 'replace', path: '/namespaces/0/elements/0/data/x', value: 4 },
    ];
    const effect: CommandEffect = { type: 'test.write', data: { file: 'a.png' } };
    stack.applyRemote(patches, [effect], { label: 'Ruby block changed', author: 'Ben' });
    expect(events).toHaveLength(1);
    expect(events[0]).toMatchObject({
      type: 'remote',
      label: 'Ruby block changed',
      author: 'Ben',
      patches,
      effects: [effect],
    });
    expect(events[0]?.state).toBe(stack.state);
    expect(Object.isFrozen(events[0]?.effects)).toBe(true);
    // Effects alone are a change; nothing at all is not.
    const state = stack.state;
    stack.applyRemote([], [effect]);
    expect(events).toHaveLength(2);
    expect(events[1]).toMatchObject({ type: 'remote', patches: [], effects: [effect] });
    expect('label' in (events[1] ?? {})).toBe(false);
    expect(stack.state).toBe(state);
    stack.markSaved();
    stack.applyRemote([]);
    expect(events).toHaveLength(2);
    expect(stack.isDirty).toBe(false);
  });

  it('freezes the state a remote change makes', () => {
    const stack = new CommandStack(twoElements());
    stack.applyRemote([
      { op: 'add', path: '/namespaces/0/elements/1', value: thingValue('ns:b', 3) },
    ]);
    const added = stack.state.namespaces[0]?.elements[1];
    expect(added?.id).toBe('ns:b');
    expect(Object.isFrozen(stack.state)).toBe(true);
    expect(Object.isFrozen(added)).toBe(true);
    expect(Object.isFrozen(added?.data)).toBe(true);
  });

  it('changes nothing when a patch does not apply or a given function throws', () => {
    const stack = new CommandStack(twoElements());
    stack.execute(commands.setElementData('ns:c', { v: 2 }));
    stack.markSaved();
    const events: CommandEvent[] = [];
    stack.subscribe((event) => events.push(event));
    const before = stack.state;
    expect(() =>
      stack.applyRemote([{ op: 'replace', path: '/namespaces/5/elements/0/data/v', value: 1 }]),
    ).toThrow();
    expect(() =>
      stack.applyRemote([{ op: 'add', path: '/settings/k', value: 1 }], [], {
        touches: () => {
          throw new Error('cannot mark');
        },
      }),
    ).toThrow('cannot mark');
    expect(stack.state).toBe(before);
    expect(events).toEqual([]);
    expect([stack.isDirty, stack.isMarked()]).toEqual([false, false]);
    expect(stack.undo()).toBe(true);
    expect(values(stack)).toEqual({ 'ns:a': 1, 'ns:c': 1 });
  });
});

describe('CommandStack step ids, stored steps and undo with a recipe (ADR 0162 D6 as found)', () => {
  const setV = (id: `${string}:${string}`, v: number): ProjectCommand =>
    commands.setElementData(id, { v });
  function twoElements(): Project {
    const project = createEmptyProject('P');
    project.namespaces.push({
      name: 'ns',
      elements: ['ns:a', 'ns:c'].map((id) =>
        createElement({
          id: id as `${string}:${string}`,
          kind: 'test:thing',
          data: { v: 1 },
          now: fixedNow,
        }),
      ),
      assets: [],
    });
    return project;
  }
  const values = (stack: CommandStack) =>
    Object.fromEntries(
      (stack.state.namespaces[0]?.elements ?? []).map((element) => [
        element.id,
        (element.data as { v: number }).v,
      ]),
    );
  /** A recipe setting one element's `v`, as a caller's translated undo would. */
  const recipeSetting = (index: number, v: number) => (draft: Project) => {
    (draft.namespaces[0]?.elements[index]?.data as { v: number }).v = v;
  };

  it('gives each step an id, carried in its events and kept while edits coalesce into it', () => {
    let time = 0;
    const stack = new CommandStack(projectWithElement(), { now: () => time });
    const events: CommandEvent[] = [];
    stack.subscribe((event) => events.push(event));
    stack.execute({ ...setX(2), coalesce: 'x' });
    time = 100;
    stack.execute({ ...setX(3), coalesce: 'x' });
    time = 2000;
    stack.execute({ ...setX(4), coalesce: 'x' });
    stack.undo();
    stack.redo();
    stack.applyRemote([{ op: 'add', path: '/settings/k', value: 1 }]);
    stack.reset(projectWithElement());
    expect(events.map((event) => [event.type, event.step])).toEqual([
      ['execute', 1],
      ['execute', 1],
      ['execute', 2],
      ['undo', 2],
      ['redo', 2],
      ['remote', undefined],
      ['reset', undefined],
    ]);
    // Ids are never given twice, not even after a reset.
    stack.execute(setX(5));
    expect(stack.steps().steps.map((step) => step.id)).toEqual([3]);
  });

  it('reads the stored steps with their patches, effects and the undo position', () => {
    const stack = new CommandStack(projectWithElement());
    expect(stack.steps()).toEqual({ steps: [], position: 0 });
    const effect: CommandEffect = { type: 'test.write', data: { file: 'a.png' } };
    const forward = stack.execute({ ...setX(2), effects: [effect] });
    stack.execute(setX(3));
    stack.undo();
    const { steps, position } = stack.steps();
    expect(position).toBe(1);
    expect(steps).toEqual([
      {
        id: 1,
        label: 'Set x to 2',
        forwardJson: forward,
        inverseJson: [{ op: 'replace', path: '/namespaces/0/elements/0/data/x', value: 1 }],
        effects: [effect],
      },
      {
        id: 2,
        label: 'Set x to 3',
        forwardJson: [{ op: 'replace', path: '/namespaces/0/elements/0/data/x', value: 3 }],
        inverseJson: [{ op: 'replace', path: '/namespaces/0/elements/0/data/x', value: 2 }],
        effects: [],
      },
    ]);
  });

  it('undoes and redoes with a recipe, moving the step and storing the patches it produced', () => {
    const stack = new CommandStack(twoElements());
    const events: CommandEvent[] = [];
    stack.execute(setV('ns:c', 2));
    // Someone else adds ns:b before ns:c: the stored inverse still names index 1.
    stack.applyRemote([
      {
        op: 'add',
        path: '/namespaces/0/elements/1',
        value: structuredClone(
          createElement({ id: 'ns:b', kind: 'test:thing', data: { v: 3 }, now: fixedNow }),
        ) as unknown as Json,
      },
    ]);
    stack.subscribe((event) => events.push(event));
    expect(stack.undo(recipeSetting(2, 1))).toBe(true);
    expect(values(stack)).toEqual({ 'ns:a': 1, 'ns:b': 3, 'ns:c': 1 });
    expect([stack.canUndo, stack.canRedo, stack.redoLabel()]).toEqual([false, true, 'Edit ns:c']);
    const undone = [{ op: 'replace', path: '/namespaces/0/elements/2/data/v', value: 1 }];
    expect(events[0]).toMatchObject({ type: 'undo', step: 1, patches: undone, effects: [] });
    expect(stack.steps().steps[0]).toMatchObject({
      inverseJson: undone,
      forwardJson: [{ op: 'replace', path: '/namespaces/0/elements/2/data/v', value: 2 }],
    });
    // The stored patches now name this copy's index, so a plain redo lands on ns:c.
    expect(stack.redo()).toBe(true);
    expect(values(stack)).toEqual({ 'ns:a': 1, 'ns:b': 3, 'ns:c': 2 });
    expect(stack.undo()).toBe(true);
    expect(values(stack)).toEqual({ 'ns:a': 1, 'ns:b': 3, 'ns:c': 1 });
    // A redo with a recipe stores its patches the same way.
    expect(stack.redo(recipeSetting(2, 5))).toBe(true);
    expect(values(stack)).toEqual({ 'ns:a': 1, 'ns:b': 3, 'ns:c': 5 });
    expect(events.at(-1)).toMatchObject({
      type: 'redo',
      step: 1,
      patches: [{ op: 'replace', path: '/namespaces/0/elements/2/data/v', value: 5 }],
    });
    expect(stack.undo()).toBe(true);
    expect(values(stack)).toEqual({ 'ns:a': 1, 'ns:b': 3, 'ns:c': 1 });
    expect(Object.isFrozen(stack.state)).toBe(true);
  });

  it('refuses a recipe for a marked step, and changes nothing when a recipe throws', () => {
    const stack = new CommandStack(twoElements());
    stack.execute(setV('ns:a', 2));
    stack.execute(setV('ns:c', 2));
    stack.applyRemote([{ op: 'replace', path: '/namespaces/0/elements/1/data/v', value: 7 }], [], {
      touches: (step) => step.label.includes('ns:c'),
    });
    let ran = false;
    expect(
      stack.undo(() => {
        ran = true;
      }),
    ).toBe(false);
    expect(ran).toBe(false);
    expect(values(stack)).toEqual({ 'ns:a': 2, 'ns:c': 7 });
    stack.execute(setV('ns:a', 3));
    const events: CommandEvent[] = [];
    stack.subscribe((event) => events.push(event));
    const before = stack.state;
    expect(() =>
      stack.undo(() => {
        throw new Error('does not fit');
      }),
    ).toThrow('does not fit');
    expect([stack.state, stack.canRedo, events.length]).toEqual([before, false, 0]);
    expect(stack.undo()).toBe(true);
    expect(values(stack)).toEqual({ 'ns:a': 2, 'ns:c': 7 });
  });

  it('undoes and redoes without a recipe exactly as before: the stored patches, in the events', () => {
    const stack = new CommandStack(twoElements());
    const events: CommandEvent[] = [];
    stack.subscribe((event) => events.push(event));
    stack.execute(
      commands.addElement(
        createElement({ id: 'ns:b', kind: 'test:thing', data: { v: 3 }, now: fixedNow }),
      ),
    );
    const [{ forwardJson, inverseJson }] = stack.steps().steps as [StoredStep];
    const added = stack.state;
    expect(stack.undo()).toBe(true);
    expect(stack.redo()).toBe(true);
    expect(stack.state).toEqual(added);
    expect(events.map((event) => [event.type, event.patches])).toEqual([
      ['execute', forwardJson],
      ['undo', inverseJson],
      ['redo', forwardJson],
    ]);
    expect(stack.steps().steps[0]).toMatchObject({ forwardJson, inverseJson });
  });
});
