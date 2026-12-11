/**
 * The session's half of the screens over the clash fixture (ADR 0156 D5 and D7, B1242f): search
 * results for two things with one name each open their own, and the rename dialog's function
 * lines come from the session unticked and are rewritten only when ticked.
 */

import type { ResourceLocation } from '@msm/core';
import { describe, expect, it } from 'vitest';
import { sharedNameLines } from '../../src/renderer/src/components/shared-name-lines';
import type { SearchActionHost } from '../../src/renderer/src/search/actions';
import { runSearchAction } from '../../src/renderer/src/search/run-action';
import { problemEntries } from '../../src/renderer/src/search/sources/problems';
import { projectEntries } from '../../src/renderer/src/search/sources/project';
import { elementOf, openSharedIdsProject } from '../helpers/shared-ids-project';

const BLOCK_STATE = 'minecraft:block_definition';
const ITEM_DEFINITION = 'minecraft:item_definition';

/** A search host recording every call it gets. */
function recordingHost(session: SearchActionHost['session']) {
  const calls: unknown[][] = [];
  const base = { session, rememberChoice: () => undefined, notify: () => undefined };
  const host = new Proxy(base, {
    get: (target, name) =>
      name in target
        ? target[name as keyof typeof target]
        : (...args: unknown[]) => calls.push([name, ...args]),
  }) as unknown as SearchActionHost;
  return { host, calls };
}

describe('search results for two things with one name', () => {
  it('give each its own result, said in words, opening its own', async () => {
    const { session } = await openSharedIdsProject();
    const own = projectEntries({ project: session.snapshot.project, problems: [] }).filter(
      (entry) =>
        entry.ids?.includes('demo:ruby') &&
        (entry.action as { type?: string } | undefined)?.type === 'element',
    );
    expect(own.map((entry) => entry.title).sort()).toEqual([
      'Ruby: how the block looks',
      'Ruby: how the item looks',
    ]);
    expect(new Set(own.map((entry) => entry.id)).size).toBe(2);
    const { host, calls } = recordingHost(session);
    for (const entry of own) await runSearchAction(host, { entry, score: 1, why: [] }, 'open');
    for (const entry of own) await runSearchAction(host, { entry, score: 1, why: [] }, 'rename');
    expect(calls.map((call) => call.join(' ')).sort()).toEqual([
      `openElement demo:ruby ${BLOCK_STATE}`,
      `openElement demo:ruby ${ITEM_DEFINITION}`,
      `renameElement demo:ruby ${BLOCK_STATE}`,
      `renameElement demo:ruby ${ITEM_DEFINITION}`,
    ]);
  });

  it('keeps a name held once as it was', async () => {
    const { session } = await openSharedIdsProject();
    const tools = projectEntries({ project: session.snapshot.project, problems: [] }).find(
      (entry) => entry.ids?.includes('demo:ruby_tools'),
    );
    expect(tools).toMatchObject({
      id: 'project:element:demo:ruby_tools',
      title: 'Ruby tools',
      action: { type: 'element', element: 'demo:ruby_tools' },
    });
    expect(tools?.action).not.toHaveProperty('kind');
  });

  it('keeps one problem on each of two things, each showing its own', async () => {
    const { session } = await openSharedIdsProject();
    const problem = {
      severity: 'error' as const,
      code: 'schema.type',
      elementId: 'demo:ruby' as ResourceLocation,
      path: '/x',
      message: 'Expected an object.',
    };
    const entries = problemEntries(session.snapshot.project, [
      { ...problem, elementKind: BLOCK_STATE },
      { ...problem, elementKind: ITEM_DEFINITION },
    ]);
    expect(entries).toHaveLength(2);
    expect(entries.map((entry) => entry.title).sort()).toEqual([
      'Something in Ruby (how the block looks) needs fixing.',
      'Something in Ruby (how the item looks) needs fixing.',
    ]);
    const { host, calls } = recordingHost(session);
    for (const entry of entries) await runSearchAction(host, { entry, score: 1, why: [] }, 'open');
    expect(calls.map((call) => (call[1] as { elementKind?: string }).elementKind).sort()).toEqual([
      BLOCK_STATE,
      ITEM_DEFINITION,
    ]);
  });
});

describe('the rename of one of two things with one name (ADR 0156 D5)', () => {
  it('sets the function lines apart, and rewrites only those ticked', async () => {
    const { session } = await openSharedIdsProject();
    const project = session.snapshot.project;
    if (project === null) throw new Error('no project');
    const block = elementOf(project, 'demo:ruby', BLOCK_STATE);
    if (block === undefined) throw new Error('no block state');
    const found = session.renameReferencesFor(project, 'demo:ruby', BLOCK_STATE);
    const apart = sharedNameLines(project, block, found.textApart);
    // The comment and the command both name it.
    expect(apart.lines.map((line) => line.where)).toEqual([
      'Ruby tools, line 1',
      'Ruby tools, line 3',
    ]);

    // Nothing ticked: the line keeps the old name.
    session.renameElement('demo:ruby', 'demo:garnet' as ResourceLocation, {
      kind: BLOCK_STATE,
      textReferences: [],
    });
    const toolLines = (): string[] =>
      (
        elementOf(session.snapshot.project, 'demo:ruby_tools', 'minecraft:function')?.data as
          | { lines?: string[] }
          | undefined
      )?.lines ?? [];
    const lines = () => toolLines()[2];
    expect(lines()).toContain('say demo:ruby');
    expect(elementOf(session.snapshot.project, 'demo:garnet', BLOCK_STATE)).toBeDefined();
    expect(elementOf(session.snapshot.project, 'demo:ruby', ITEM_DEFINITION)).toBeDefined();
    session.undo();

    // Ticked: the line follows the rename.
    session.renameElement('demo:ruby', 'demo:garnet' as ResourceLocation, {
      kind: BLOCK_STATE,
      textReferences: apart.lines.slice(1).map((line) => line.reference),
    });
    expect(lines()).toContain('say demo:garnet');
    // The comment was not ticked: it keeps the old name.
    expect(toolLines()[0]).toContain('demo:ruby,');
    expect(elementOf(session.snapshot.project, 'demo:ruby', ITEM_DEFINITION)).toBeDefined();
  });
});
