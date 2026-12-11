/**
 * The AI helper's `whats_in_mod` (ADR 0151 D14, D16; B1255): the page What this mod does read
 * part by part, over the made-up brought-in mod of B1248's tests and the clash fixture (its
 * function for What runs when); names and words only, never a file's bytes, the original copy's
 * file name or its hash. And ADR 0156 D7: the tools that read or change an element take a kind,
 * and given a shared id without one they answer with the kinds that hold it instead of guessing.
 */

import type { AiToolResult } from '@msm/ai';
import { createMemoryFileSystem, saveProject } from '@msm/core';
import { describe, expect, it } from 'vitest';
import { createToolExecutor, type DecisionHost } from '../../src/renderer/src/ai/tool-executor';
import {
  runsOfGraph,
  WHATS_IN_MOD_PAGE,
  WHATS_IN_MOD_PART_LABELS,
  type WhatsInModRuns,
} from '../../src/renderer/src/ai/whats-in-mod-tool';
import { PendingChangeset } from '../../src/renderer/src/changeset/changeset';
import { functionGraph } from '../../src/renderer/src/liveviews/functions/graph';
import { RUNS_GROUP_LABELS } from '../../src/renderer/src/liveviews/functions/starters';
import type { ProjectSession } from '../../src/renderer/src/session/project-session';
import {
  functionSentence,
  sessionRunsSource,
} from '../../src/renderer/src/whats-in-mod/parts/runs.part';
import { builtInKindRegistry, sharedIdsProject } from '../helpers/shared-ids-fixture';
import { defaultTarget, newSession } from '../session-fixture';
import { MADE_UP_SOURCE, writeMadeUpMod } from './made-up-mod';

const host: DecisionHost = {
  proposePlan: async (plan) => ({ decision: 'build_all', items: plan.items, comments: '' }),
  checkpoint: async () => 'continue',
};

/** What runs when, read in the test's own thread as the worker's lane reads it. */
const runsHere =
  (session: ProjectSession) =>
  async (saved: Parameters<typeof sessionRunsSource>[1]): Promise<WhatsInModRuns> => {
    const found = await sessionRunsSource(session, saved);
    return runsOfGraph(functionGraph(found.input, session.target), found.owners, functionSentence);
  };

function executor(
  session: ProjectSession,
  whatsInModRuns: (
    project: Parameters<typeof sessionRunsSource>[1],
  ) => Promise<WhatsInModRuns> = runsHere(session),
) {
  const changeset = new PendingChangeset();
  const execute = createToolExecutor(session, changeset, host, { whatsInModRuns });
  let next = 0;
  const call = async (
    name: string,
    input: unknown = {},
    // biome-ignore lint/suspicious/noExplicitAny: tool results are parsed JSON, read loosely in tests
  ): Promise<{ result: AiToolResult; value: any }> => {
    next += 1;
    const result = await execute(
      { requestId: `r${next}`, toolUseId: `toolu_${next}`, name, input },
      new AbortController().signal,
    );
    return { result, value: JSON.parse(result.content) };
  };
  return { call, changeset };
}

async function madeUpSession() {
  const fs = createMemoryFileSystem();
  await writeMadeUpMod(fs, defaultTarget.id);
  const { session } = newSession(fs);
  const outcome = await session.openProject();
  if (!outcome.ok) throw new Error(`The made-up mod did not open: ${JSON.stringify(outcome)}`);
  await session.schemas();
  await session.flushValidation();
  return session;
}

/** The clash fixture (ADR 0156) opened from its files, as `helpers/shared-ids-project.ts` does. */
async function openSharedIdsProject() {
  const fs = createMemoryFileSystem();
  await saveProject(fs, sharedIdsProject(defaultTarget.id), builtInKindRegistry());
  const { session } = newSession(fs);
  const outcome = await session.openProject();
  if (!outcome.ok) throw new Error(`The clash fixture did not open: ${JSON.stringify(outcome)}`);
  await session.schemas();
  await session.flushValidation();
  return { session };
}

describe('whats_in_mod over a brought-in mod (ADR 0151 D16)', () => {
  it('gives the page’s name, the mod’s sentence and each part with its count and first names', async () => {
    const session = await madeUpSession();
    const { value, result } = await executor(session).call('whats_in_mod');
    expect(result.isError, result.content).toBeFalsy();
    expect(value.page).toBe(WHATS_IN_MOD_PAGE);
    expect(value.name).toBe('Amber Woods');
    expect(value.summary).toMatch(/^It /);
    const parts = value.parts.map((part: { part: string }) => part.part);
    expect(parts).toEqual(expect.arrayContaining(['adds', 'changes_minecraft', 'kept', 'credit']));
    for (const part of value.parts) {
      expect(part.label).toBe(
        WHATS_IN_MOD_PART_LABELS[part.part as keyof typeof WHATS_IN_MOD_PART_LABELS],
      );
      expect(part.count).toBeGreaterThan(0);
      expect(part.first.length).toBeLessThanOrEqual(8);
    }
  });

  it('lists a part in full with the things each line opens', async () => {
    const session = await madeUpSession();
    const { value } = await executor(session).call('whats_in_mod', { part: 'adds' });
    expect(value.label).toBe('Adds');
    expect(value.items.length).toBeGreaterThan(0);
    const log = value.items.find((item: { opens?: { kind: string }[] }) =>
      item.opens?.some((ref) => ref.kind === 'minecraft:item_definition'),
    );
    expect(log?.opens.map((ref: { kind: string }) => ref.kind).sort()).toEqual([
      'minecraft:block_definition',
      'minecraft:item_definition',
    ]);
  });

  it('gives credit in words and never the original copy’s file name or hash', async () => {
    const session = await madeUpSession();
    const { call } = executor(session);
    const { value } = await call('whats_in_mod', { part: 'credit' });
    expect(value.items).toEqual([
      expect.objectContaining({
        name: 'Amber Woods',
        authors: ['Made-up Maker'],
        version: '1.0.0',
        licence: 'MIT',
      }),
    ]);
    for (const part of ['credit', 'kept', undefined] as const) {
      const { result } = await call('whats_in_mod', part === undefined ? {} : { part });
      expect(result.content).not.toContain(MADE_UP_SOURCE.fileName);
      expect(result.content).not.toContain(MADE_UP_SOURCE.sha512);
      expect(result.content).not.toContain('original/');
      expect(result.content).not.toContain('MSM made-up file');
    }
  });

  it('says a kept file by its name and reason only', async () => {
    const session = await madeUpSession();
    const { value } = await executor(session).call('whats_in_mod', { part: 'kept' });
    expect(value.items.length).toBeGreaterThan(0);
    for (const item of value.items) {
      expect(Object.keys(item).sort()).toEqual(
        item.sentence === undefined ? ['name', 'what'] : ['name', 'sentence', 'what'],
      );
    }
  });

  it('pages a part with a cursor it returned and refuses one it did not', async () => {
    const session = await madeUpSession();
    const { call } = executor(session);
    const { value } = await call('whats_in_mod', { part: 'adds', cursor: '0' });
    expect(value.items.length).toBeGreaterThan(0);
    const bad = await call('whats_in_mod', { part: 'adds', cursor: 'nine' });
    expect(bad.result.isError).toBe(true);
    expect(bad.value.error.code).toBe('invalid_input');
  });
});

describe('whats_in_mod’s What runs when (ADR 0151 D9, D16)', () => {
  it('lists each function with what starts it and what it opens', async () => {
    const { session } = await openSharedIdsProject();
    const { value } = await executor(session).call('whats_in_mod', { part: 'runs' });
    expect(value.label).toBe('What runs when');
    expect(value.items).toEqual([
      expect.objectContaining({
        group: RUNS_GROUP_LABELS.nothing,
        function: 'demo:ruby_tools',
        name: 'Ruby tools',
        sentence: 'Names demo:ruby, which a block state and an item definition share.',
        opens: { id: 'demo:ruby_tools', kind: 'minecraft:function' },
        runs: [],
      }),
    ]);
  });

  it('says why when the functions cannot be read, and still gives the rest', async () => {
    const { session } = await openSharedIdsProject();
    const { call } = executor(session, async () => {
      throw new Error('The live views worker is not running.');
    });
    const overview = await call('whats_in_mod');
    expect(overview.result.isError).toBeFalsy();
    expect(overview.value.runsUnavailable).toBe('The live views worker is not running.');
    expect(overview.value.parts.length).toBeGreaterThan(0);
    const runs = await call('whats_in_mod', { part: 'runs' });
    expect(runs.value).toMatchObject({
      unavailable: 'The live views worker is not running.',
      items: [],
    });
  });
});

describe('the element tools over the clash fixture (ADR 0156 D7)', () => {
  it.each([
    ['read_element', { id: 'demo:ruby' }],
    ['update_element', { id: 'demo:ruby', data: {} }],
    ['delete_element', { id: 'demo:ruby' }],
    ['rename_element', { from: 'demo:ruby', to: 'demo:gem' }],
  ] as const)(
    '%s of a shared id without a kind answers with the kinds that hold it',
    async (name, input) => {
      const { session } = await openSharedIdsProject();
      const { call, changeset } = executor(session);
      const { result, value } = await call(name, input);
      expect(result.isError).toBe(true);
      expect(value.error.code).toBe('ambiguous');
      expect(value.error.choices).toEqual([
        'minecraft:block_definition',
        'minecraft:item_definition',
      ]);
      expect(changeset.items).toEqual([]);
    },
  );

  it('read_element with a kind reads that thing', async () => {
    const { session } = await openSharedIdsProject();
    const { value } = await executor(session).call('read_element', {
      id: 'demo:ruby',
      kind: 'minecraft:item_definition',
    });
    expect(value.kind).toBe('minecraft:item_definition');
    expect(value.data).toEqual({
      model: { model: 'minecraft:item/emerald', type: 'minecraft:model' },
    });
  });

  it('update_element and delete_element with a kind change only that thing', async () => {
    const { session } = await openSharedIdsProject();
    const { call, changeset } = executor(session);
    const data = { model: { model: 'minecraft:item/diamond', type: 'minecraft:model' } };
    const update = await call('update_element', {
      id: 'demo:ruby',
      kind: 'minecraft:item_definition',
      data,
    });
    expect(update.result.isError, update.result.content).toBeFalsy();
    const removed = await call('delete_element', { id: 'demo:ores', kind: 'minecraft:tag/item' });
    expect(removed.result.isError, removed.result.content).toBeFalsy();
    expect(changeset.items.map((item) => [item.op, item.kind, item.elementId])).toEqual([
      ['update', 'minecraft:item_definition', 'demo:ruby'],
      ['delete', 'minecraft:tag/item', 'demo:ores'],
    ]);
    // The other thing with the id reads as it was; the changed one as proposed.
    const block = await call('read_element', {
      id: 'demo:ruby',
      kind: 'minecraft:block_definition',
    });
    expect(block.value.pending).toBeUndefined();
    const item = await call('read_element', { id: 'demo:ruby', kind: 'minecraft:item_definition' });
    expect(item.value).toMatchObject({ pending: 'update', data });
  });

  it('rename_element with a kind renames that thing to a name its kind may share', async () => {
    const { session } = await openSharedIdsProject();
    const { call, changeset } = executor(session);
    const renamed = await call('rename_element', {
      from: 'demo:ruby_block',
      to: 'demo:ruby',
      kind: 'minecraft:recipe',
    });
    expect(renamed.result.isError, renamed.result.content).toBeFalsy();
    expect(changeset.items.map((item) => [item.op, item.kind, item.from, item.to])).toEqual([
      ['rename', 'minecraft:recipe', 'demo:ruby_block', 'demo:ruby'],
    ]);
    const free = await call('rename_element', {
      from: 'demo:ores',
      to: 'demo:ruby',
      kind: 'minecraft:tag/item',
    });
    expect(free.result.isError, free.result.content).toBeFalsy();
  });

  it('create_elements takes a shared name for a kind whose space is free, never a taken one', async () => {
    const { session } = await openSharedIdsProject();
    const { call } = executor(session);
    const { value } = await call('create_elements', {
      elements: [
        {
          id: 'demo:spring',
          kind: 'minecraft:loot_table',
          data: { type: 'minecraft:block', pools: [] },
        },
        {
          id: 'demo:ruby',
          kind: 'minecraft:item_definition',
          data: { model: { model: 'minecraft:item/emerald', type: 'minecraft:model' } },
        },
      ],
    });
    expect(value.results[0]).toMatchObject({ id: 'demo:spring', added: true });
    expect(value.results[1]).toMatchObject({ added: false, error: { code: 'duplicate_id' } });
  });
});
