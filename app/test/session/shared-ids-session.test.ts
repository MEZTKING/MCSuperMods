/**
 * The session over the clash fixture (ADR 0156 D4 to D7, B1242c): every edit names its element
 * by id and kind, so of two things that share a name only the one meant changes.
 */

import { AmbiguousElementError, type Project, stableStringify } from '@msm/core';
import { describe, expect, it } from 'vitest';
import { PendingChangeset, planChangeItems } from '../../src/renderer/src/changeset/changeset';
import { useUiStore } from '../../src/renderer/src/store/ui-store';
import { elementOf, openSharedIdsProject, SHARED_IDS_ENTRIES } from '../helpers/shared-ids-project';

const BLOCK_STATE = 'minecraft:block_definition';
const ITEM_DEFINITION = 'minecraft:item_definition';

const count = (project: Project | null) =>
  (project?.namespaces ?? []).reduce((sum, namespace) => sum + namespace.elements.length, 0);

const saved = (project: Project | null) => stableStringify(project as never);

describe('the clash fixture in the session (ADR 0156)', () => {
  it('opens with every element and no duplicate-id problem', async () => {
    const { session } = await openSharedIdsProject();
    expect(count(session.snapshot.project)).toBe(SHARED_IDS_ENTRIES.length);
    expect(
      session.snapshot.problems.filter((problem) => problem.code === 'element.duplicate-id'),
    ).toEqual([]);
  });

  it('changes each element of each pair alone, with undo and redo', async () => {
    const { session } = await openSharedIdsProject();
    for (const entry of SHARED_IDS_ENTRIES) {
      const before = session.snapshot.project;
      const others = SHARED_IDS_ENTRIES.filter((other) => other !== entry).map((other) =>
        elementOf(before, other.id, other.kind),
      );
      session.setElementValue(entry.id as never, '/msm_test', 'changed', { kind: entry.kind });
      const after = session.snapshot.project;
      expect(elementOf(after, entry.id, entry.kind)?.data).toMatchObject({ msm_test: 'changed' });
      SHARED_IDS_ENTRIES.filter((other) => other !== entry).forEach((other, index) => {
        expect(elementOf(after, other.id, other.kind)).toBe(others[index]);
      });
      expect(session.undo()).toBe(true);
      expect(saved(session.snapshot.project)).toBe(saved(before));
      expect(session.redo()).toBe(true);
      expect(saved(session.snapshot.project)).toBe(saved(after));
      expect(session.undo()).toBe(true);
    }
  });

  it('replaces data and plugin values of one of a pair by kind', async () => {
    const { session } = await openSharedIdsProject();
    session.setElementData(
      'demo:ores',
      { values: ['minecraft:gold_ore'] },
      {
        kind: 'minecraft:tag/block',
      },
    );
    session.setElementPluginValue('demo:ores', 'test.plugin', '/note', 'mine', {
      kind: 'minecraft:tag/item',
    });
    const project = session.snapshot.project;
    expect(elementOf(project, 'demo:ores', 'minecraft:tag/block')?.data).toEqual({
      values: ['minecraft:gold_ore'],
    });
    expect(elementOf(project, 'demo:ores', 'minecraft:tag/item')?.data).toEqual({
      values: ['minecraft:emerald', 'minecraft:emerald_block'],
    });
    expect(elementOf(project, 'demo:ores', 'minecraft:tag/item')?.meta.plugins).toEqual({
      'test.plugin': { note: 'mine' },
    });
    expect(elementOf(project, 'demo:ores', 'minecraft:tag/block')?.meta.plugins).toBeUndefined();
  });

  it('refuses an id-only edit of a shared name and changes nothing', async () => {
    const { session } = await openSharedIdsProject();
    const before = saved(session.snapshot.project);
    expect(() => session.setElementData('demo:ruby', {})).toThrow(AmbiguousElementError);
    expect(() => session.setElementValue('demo:ruby', '/x', 1)).toThrow(AmbiguousElementError);
    expect(() => session.removeElement('demo:ruby')).toThrow(AmbiguousElementError);
    expect(() => session.renameElement('demo:ruby', 'demo:gem')).toThrow(AmbiguousElementError);
    expect(saved(session.snapshot.project)).toBe(before);
    // A name held once still takes an id alone, as before.
    session.setElementValue('demo:ruby_tools', '/lines/0', '# changed');
    expect(
      elementOf(session.snapshot.project, 'demo:ruby_tools', 'minecraft:function')?.data,
    ).toMatchObject({ lines: ['# changed', expect.any(String), expect.any(String)] });
  });

  it('deletes one of a pair, and undo puts it back', async () => {
    const { session } = await openSharedIdsProject();
    const before = saved(session.snapshot.project);
    session.removeElement('demo:spring', { kind: 'minecraft:worldgen/placed_feature' });
    const project = session.snapshot.project;
    expect(elementOf(project, 'demo:spring', 'minecraft:worldgen/placed_feature')).toBeUndefined();
    expect(
      elementOf(project, 'demo:spring', 'minecraft:worldgen/configured_feature'),
    ).toBeDefined();
    expect(session.undo()).toBe(true);
    expect(saved(session.snapshot.project)).toBe(before);
  });

  it('renames one of a pair; the other stays, and the function lines are set apart', async () => {
    const { session } = await openSharedIdsProject();
    const project = session.snapshot.project as Project;
    const found = session.renameReferencesFor(project, 'demo:ruby', ITEM_DEFINITION);
    // `demo:ruby` is named by the function only as text, which may mean the block state.
    expect(found.references).toEqual([]);
    expect(found.textApart.length).toBeGreaterThan(0);
    expect(
      found.textApart.every(
        (reference) => reference.from === 'demo:ruby_tools' && reference.registry === '',
      ),
    ).toBe(true);
    expect(session.referencesForRename(project, 'demo:ruby', ITEM_DEFINITION)).toEqual([]);

    const result = session.renameElement('demo:ruby', 'demo:gem', { kind: ITEM_DEFINITION });
    expect(result).toEqual({ renamed: true, references: 0 });
    const after = session.snapshot.project;
    expect(elementOf(after, 'demo:gem', ITEM_DEFINITION)).toBeDefined();
    expect(elementOf(after, 'demo:ruby', ITEM_DEFINITION)).toBeUndefined();
    expect(elementOf(after, 'demo:ruby', BLOCK_STATE)?.data).toEqual(
      elementOf(project, 'demo:ruby', BLOCK_STATE)?.data,
    );
    // The unticked function line still names demo:ruby.
    expect(
      JSON.stringify(elementOf(after, 'demo:ruby_tools', 'minecraft:function')?.data),
    ).toContain('say demo:ruby');
    expect(session.undo()).toBe(true);
    expect(saved(session.snapshot.project)).toBe(saved(project));
  });

  it('rewrites a function line the user ticked when renaming one of a pair', async () => {
    const { session } = await openSharedIdsProject();
    const project = session.snapshot.project as Project;
    const { textApart } = session.renameReferencesFor(project, 'demo:ruby', BLOCK_STATE);
    const result = session.renameElement('demo:ruby', 'demo:gem', {
      kind: BLOCK_STATE,
      textReferences: textApart,
    });
    expect(result).toEqual({ renamed: true, references: textApart.length });
    expect(
      JSON.stringify(elementOf(session.snapshot.project, 'demo:ruby_tools', 'minecraft:function')),
    ).toContain('say demo:gem');
  });

  it('allows a name another space holds, and refuses a clash in one space', async () => {
    const { session } = await openSharedIdsProject();
    // A recipe may share the block state's and item definition's name: their spaces do not meet.
    session.addElement({
      id: 'demo:ruby',
      kind: 'minecraft:recipe',
      data: elementOf(session.snapshot.project, 'demo:ruby_block', 'minecraft:recipe')
        ?.data as never,
    });
    expect(elementOf(session.snapshot.project, 'demo:ruby', 'minecraft:recipe')).toBeDefined();
    // A rename onto a name its own kind holds is still refused.
    const result = session.renameElement('demo:ruby', 'demo:ruby_block', {
      kind: 'minecraft:recipe',
    });
    expect(result.renamed).toBe(false);
    expect(
      session.snapshot.problems.some((problem) => problem.code === 'refs.rename-conflict'),
    ).toBe(true);
  });

  it('applies a changeset that adds the second of a pair, as one undo step', async () => {
    const { session } = await openSharedIdsProject();
    session.removeElement('demo:ruby', { kind: ITEM_DEFINITION });
    const before = saved(session.snapshot.project);
    const changeset = new PendingChangeset();
    changeset.add({
      op: 'create',
      elementId: 'demo:ruby',
      kind: ITEM_DEFINITION,
      after: { model: { type: 'minecraft:model', model: 'minecraft:item/diamond' } },
    });
    // Without the spaces, the planner keeps the rule before ADR 0156: the name is taken.
    expect(
      planChangeItems(session.snapshot.project as Project, changeset.items).skipped,
    ).toHaveLength(1);
    const result = await session.applyChangeset(changeset.items);
    expect(result.applied).toHaveLength(1);
    expect(elementOf(session.snapshot.project, 'demo:ruby', ITEM_DEFINITION)).toBeDefined();
    expect(elementOf(session.snapshot.project, 'demo:ruby', BLOCK_STATE)).toBeDefined();
    expect(session.undo()).toBe(true);
    expect(saved(session.snapshot.project)).toBe(before);
  });

  it('updates and deletes one of a pair through a changeset by its kind', async () => {
    const { session } = await openSharedIdsProject();
    const project = session.snapshot.project as Project;
    const tag = elementOf(project, 'demo:ores', 'minecraft:tag/item');
    const changeset = new PendingChangeset();
    changeset.proposeUpdate('demo:ores', 'minecraft:tag/item', tag?.data as never, {
      values: ['minecraft:diamond'],
    });
    changeset.proposeDelete(
      'demo:ruby_block',
      'minecraft:loot_table',
      elementOf(project, 'demo:ruby_block', 'minecraft:loot_table')?.data as never,
    );
    // An update of the other tag stays its own item.
    changeset.proposeUpdate(
      'demo:ores',
      'minecraft:tag/block',
      elementOf(project, 'demo:ores', 'minecraft:tag/block')?.data as never,
      { values: [] },
    );
    expect(changeset.items).toHaveLength(3);
    await session.applyChangeset(changeset.items);
    const after = session.snapshot.project;
    expect(elementOf(after, 'demo:ores', 'minecraft:tag/item')?.data).toEqual({
      values: ['minecraft:diamond'],
    });
    expect(elementOf(after, 'demo:ores', 'minecraft:tag/block')?.data).toEqual({ values: [] });
    expect(elementOf(after, 'demo:ruby_block', 'minecraft:loot_table')).toBeUndefined();
    expect(elementOf(after, 'demo:ruby_block', 'minecraft:recipe')).toBeDefined();
  });

  it('refuses a changeset item without a kind on a shared name', async () => {
    const { session } = await openSharedIdsProject();
    const project = session.snapshot.project as Project;
    const plan = planChangeItems(project, [
      {
        itemId: 'x',
        op: 'delete',
        elementId: 'demo:spring',
        accepted: true,
        problems: [],
      },
    ]);
    expect(plan.skipped).toEqual([
      {
        itemId: 'x',
        reason: 'Two things are named demo:spring; this change does not say which one.',
      },
    ]);
  });

  it('keeps the problems of two things of one name apart', async () => {
    const { session } = await openSharedIdsProject();
    session.setElementValue('demo:ruby_block', '/type', 42, { kind: 'minecraft:recipe' });
    await session.flushValidation();
    const recipe = session.problemsFor('demo:ruby_block', 'minecraft:recipe');
    expect(recipe.length).toBeGreaterThan(0);
    expect(recipe.every((problem) => problem.elementKind === 'minecraft:recipe')).toBe(true);
    const loot = session.problemsFor('demo:ruby_block', 'minecraft:loot_table');
    expect(loot.every((problem) => problem.elementKind === 'minecraft:loot_table')).toBe(true);
    // Without a kind, both elements' problems.
    expect(session.problemsFor('demo:ruby_block')).toHaveLength(recipe.length + loot.length);
  });

  it('lists the files of each of a pair', async () => {
    const { session } = await openSharedIdsProject();
    const block = await session.filesOf('demo:ruby', BLOCK_STATE);
    const item = await session.filesOf('demo:ruby', ITEM_DEFINITION);
    expect(block).toHaveLength(1);
    expect(item).toHaveLength(1);
    expect(block[0]).not.toBe(item[0]);
  });
});

describe('the selection names an element (ADR 0156 D7)', () => {
  it('selects by id and kind, and an id alone takes the first by kind order', async () => {
    const { session } = await openSharedIdsProject();
    const store = useUiStore.getState();
    store.setSnapshot(session.snapshot);
    store.select({ id: 'demo:ruby', kind: ITEM_DEFINITION });
    expect(useUiStore.getState().selectedKind).toBe(ITEM_DEFINITION);
    store.select('demo:ruby');
    expect(useUiStore.getState().selectedKind).toBe(BLOCK_STATE);
    store.navigateTo({ id: 'demo:ruby', kind: ITEM_DEFINITION }, '/model');
    expect(useUiStore.getState()).toMatchObject({
      selectedId: 'demo:ruby',
      selectedKind: ITEM_DEFINITION,
      selectedPointer: '/model',
    });
    // Removing the selected one of a pair clears the selection; the other is not taken instead.
    session.removeElement('demo:ruby', { kind: ITEM_DEFINITION });
    useUiStore.getState().setSnapshot(session.snapshot);
    expect(useUiStore.getState()).toMatchObject({ selectedId: null, selectedKind: null });
    // An id selected before its element is in the project takes its kind when it comes.
    useUiStore.getState().select('demo:fresh');
    expect(useUiStore.getState().selectedKind).toBeNull();
    session.addElement({ id: 'demo:fresh', kind: 'minecraft:function', data: { lines: [] } });
    useUiStore.getState().setSnapshot(session.snapshot);
    expect(useUiStore.getState()).toMatchObject({
      selectedId: 'demo:fresh',
      selectedKind: 'minecraft:function',
    });
    useUiStore.getState().select(null);
  });
});
