/**
 * Changes by plugins (ADR 0137 D5; B847): a plugin's changeset is checked whole, shown first in
 * the review sheet by D5's rule or applied with an Undo toast, and undone in one step with its
 * pictures; the host's gate on returned changesets; a plugin's fix clears its problem; hooks'
 * suggestions wait for Do it or No thanks.
 */

import { createMemoryFileSystem, type Problem, type Project, stableStringify } from '@msm/core';
import type { ChangeSetChange, Changeset, Plugin, PluginManifest } from '@msm/plugin-api';
import { describe, expect, it, vi } from 'vitest';
import {
  applyPluginChange,
  changeThings,
  collectPluginFixes,
  doSuggestion,
  needsReview,
  type PluginChangeHost,
  type PluginChangeReview,
  PluginSuggestions,
  pluginChangeItems,
  reviewHeading,
  runPluginFix,
  suggestionLine,
} from '../src/renderer/src/changeset/plugin-changeset';
import { builtInPlugins } from '../src/renderer/src/plugins/built-in';
import { memoryStorageBackend } from '../src/renderer/src/plugins/host-services/storage';
import { startPluginRegistry } from '../src/renderer/src/plugins/registry';
import {
  CHANGESET_MAX_CHANGES,
  returnedChangesetRefusal,
} from '../src/renderer/src/plugins/sandbox/host';
import { stubPluginsPlatform, vmWorkers } from './helpers/plugins-fixtures';
import { makePng } from './helpers/synthetic-jar';
import { newSession } from './session-fixture';

/** A session with `demo:greet` and the picture `demo/textures/item/a.png`. */
async function openMod(sessionPlugins?: readonly Plugin[]) {
  const fs = createMemoryFileSystem();
  const { session } = newSession(
    fs,
    {},
    sessionPlugins === undefined ? {} : { plugins: [...builtInPlugins, ...sessionPlugins] },
  );
  await session.newProject();
  session.addElement({ id: 'demo:greet', kind: 'minecraft:function', data: { lines: ['say hi'] } });
  session.addElement({ id: 'demo:old', kind: 'minecraft:function', data: { lines: [] } });
  await session.importAssets('demo', [{ name: 'a.png', data: makePng(2, 2) }], 'textures/item');
  await session.flushAssetFiles();
  const reviews: PluginChangeReview[] = [];
  let answer = true;
  const host: PluginChangeHost = {
    get snapshot() {
      return session.snapshot;
    },
    knownKind: (kind) => session.registry.get(kind) !== undefined,
    kindOwner: (kind) =>
      kind.startsWith('tools:')
        ? { pluginId: 'tools.board', pluginName: 'Board tools' }
        : undefined,
    applyChangeset: (items, label, options) => session.applyChangeset(items, label, options),
    review: async (review) => {
      reviews.push(review);
      return answer;
    },
  };
  return {
    fs,
    session,
    host,
    reviews,
    answer(next: boolean) {
      answer = next;
    },
  };
}

const request = (changes: Changeset['changes'], openElementId?: string) => ({
  pluginId: 'tools.board',
  pluginName: 'Board tools',
  changeset: { title: 'Tidy up', changes },
  ...(openElementId === undefined ? {} : { openElementId: openElementId as never }),
});

const ids = (project: Project | null) =>
  (project?.namespaces ?? []).flatMap((namespace) => namespace.elements.map((entry) => entry.id));

describe('a plugin’s changeset, one undo step', () => {
  it('applies everything as one step named for the plugin, and one Undo restores it all, pictures included', async () => {
    const { fs, session, host, reviews } = await openMod();
    const before = stableStringify(session.snapshot.project as never);
    const oldPicture = await fs.readFile('assets/demo/textures/item/a.png');
    const words = await applyPluginChange(
      host,
      request([
        { op: 'set', elementId: 'demo:greet', path: ['lines', 1], value: 'say more' },
        { op: 'add', id: 'demo:new', kind: 'minecraft:function', data: { lines: ['say new'] } },
        { op: 'rename', elementId: 'demo:old', to: 'demo:older' },
        {
          op: 'write-asset',
          namespace: 'demo',
          path: 'textures/item/a.png',
          mediaType: 'image/png',
          bytes: makePng(4, 4),
        },
        {
          op: 'write-asset',
          namespace: 'demo',
          path: 'textures/item/b.png',
          mediaType: 'image/png',
          bytes: makePng(3, 3),
        },
      ]),
    );
    // It renames, so it was shown first.
    expect(reviews).toHaveLength(1);
    expect(words).toEqual({ kind: 'info', text: 'Board tools: Tidy up.', undo: true });
    await session.flushAssetFiles();
    expect(session.snapshot.undoLabel).toBe('Board tools: Tidy up');
    expect(ids(session.snapshot.project)).toEqual(
      expect.arrayContaining(['demo:greet', 'demo:new', 'demo:older']),
    );
    expect(await fs.readFile('assets/demo/textures/item/a.png')).toEqual(makePng(4, 4));
    expect(await fs.readFile('assets/demo/textures/item/b.png')).toEqual(makePng(3, 3));

    expect(session.undo()).toBe(true);
    await session.flushAssetFiles();
    expect(stableStringify(session.snapshot.project as never)).toBe(before);
    expect(await fs.readFile('assets/demo/textures/item/a.png')).toEqual(oldPicture);
    expect(await fs.exists('assets/demo/textures/item/b.png')).toBe(false);
    // The step before it is still its own.
    expect(session.snapshot.undoLabel).toBe('Add asset demo:textures/item/a.png');
  });

  it('applies a small change of the open thing at once, with Undo in the words', async () => {
    const { session, host, reviews } = await openMod();
    const words = await applyPluginChange(
      host,
      request(
        [{ op: 'set', elementId: 'demo:greet', path: ['lines', 0], value: 'say bye' }],
        'demo:greet',
      ),
    );
    expect(reviews).toHaveLength(0);
    expect(words.undo).toBe(true);
    expect(session.snapshot.undoLabel).toBe('Board tools: Tidy up');
  });

  it('shows a large changeset first, and Not now changes nothing', async () => {
    const { session, host, reviews, answer } = await openMod();
    answer(false);
    const before = session.snapshot.project;
    const changes: Changeset['changes'] = Array.from({ length: 12 }, (_, index) => ({
      op: 'add',
      id: `demo:extra_${index}`,
      kind: 'minecraft:function',
      data: { lines: [] },
    }));
    const words = await applyPluginChange(host, request(changes));
    expect(reviews).toHaveLength(1);
    expect(reviewHeading(reviews[0] as PluginChangeReview)).toBe(
      'Board tools wants to change 12 things',
    );
    expect(reviews[0]?.items).toHaveLength(12);
    expect(words.kind).toBe('info');
    expect(words.undo).toBeUndefined();
    expect(session.snapshot.project).toBe(before);
  });

  it('refuses a change that must be shown first when there is no sheet to show it in', async () => {
    const { session, host } = await openMod();
    const before = session.snapshot.project;
    const { review: _review, ...noSheet } = host;
    const words = await applyPluginChange(
      { ...noSheet, snapshot: host.snapshot },
      request([{ op: 'remove', elementId: 'demo:old' }]),
    );
    expect(words.kind).toBe('error');
    expect(session.snapshot.project).toBe(before);
  });

  it('checks again when the mod changed while the sheet was open', async () => {
    const { session, host } = await openMod();
    const late: PluginChangeHost = {
      ...host,
      get snapshot() {
        return session.snapshot;
      },
      review: async () => {
        session.removeElement('demo:old');
        return true;
      },
    };
    const words = await applyPluginChange(late, request([{ op: 'remove', elementId: 'demo:old' }]));
    expect(words).toMatchObject({ kind: 'error', code: 'plugin.refused' });
    expect(words.text).toContain('demo:old is not in the mod');
  });
});

describe('D5’s rule: shown first or applied', () => {
  const set = (elementId: `${string}:${string}`): ChangeSetChange => ({
    op: 'set',
    elementId,
    path: ['x'],
    value: 1,
  });
  it('shows first what touches more than the open thing, removes, renames or touches over ten', () => {
    const one = { title: 'T', changes: [set('demo:a'), set('demo:a')] };
    expect(needsReview(one, 'demo:a' as never)).toBe(false);
    expect(needsReview(one)).toBe(true);
    expect(needsReview(one, 'demo:b' as never)).toBe(true);
    expect(
      needsReview(
        { title: 'T', changes: [{ op: 'remove', elementId: 'demo:a' }] },
        'demo:a' as never,
      ),
    ).toBe(true);
    expect(
      needsReview(
        { title: 'T', changes: [{ op: 'rename', elementId: 'demo:a', to: 'demo:b' }] },
        'demo:a' as never,
      ),
    ).toBe(true);
    const eleven = {
      title: 'T',
      changes: Array.from({ length: 11 }, (_, index) => set(`demo:t${index}`)),
    };
    expect(changeThings(eleven)).toHaveLength(11);
    expect(needsReview(eleven, 'demo:t0' as never)).toBe(true);
  });

  it('lists each thing once, an added thing staying an addition', () => {
    expect(
      changeThings({
        title: 'T',
        changes: [
          { op: 'add', id: 'demo:n', kind: 'k', data: {} },
          set('demo:n'),
          set('demo:greet'),
          { op: 'remove', elementId: 'demo:greet' },
          {
            op: 'write-asset',
            namespace: 'demo',
            path: 'textures/item/a.png',
            mediaType: 'image/png',
            bytes: new Uint8Array(1),
          },
        ],
      }).map((thing) => [thing.what, thing.elementId ?? thing.file]),
    ).toEqual([
      ['add', 'demo:n'],
      ['remove', 'demo:greet'],
      ['picture', 'demo/textures/item/a.png'],
    ]);
  });
});

describe('refused whole', () => {
  it('refuses a bad id, another plugin’s kind, and a file outside the mod or not a picture', async () => {
    const { session } = await openMod();
    const project = session.snapshot.project as Project;
    const plan = (changes: Changeset['changes']) =>
      pluginChangeItems(
        project,
        'hostile.probe',
        { title: 'T', changes },
        () => true,
        (kind) =>
          kind.startsWith('tools:')
            ? { pluginId: 'tools.board', pluginName: 'Board tools' }
            : undefined,
      );
    const reason = (changes: Changeset['changes']) => {
      const planned = plan(changes);
      return planned.ok ? 'ok' : planned.reason;
    };
    expect(
      reason([{ op: 'add', id: '../evil:x', kind: 'minecraft:function', data: {} }]),
    ).toContain('is not a name');
    expect(reason([{ op: 'add', id: 'demo:x', kind: 'tools:board', data: {} }])).toContain(
      'belong to Board tools',
    );
    expect(
      reason([
        {
          op: 'write-asset',
          namespace: 'demo',
          path: '../../outside.png',
          mediaType: 'image/png',
          bytes: makePng(),
        },
      ]),
    ).toContain('not a safe relative folder');
    expect(
      reason([
        {
          op: 'write-asset',
          namespace: 'demo',
          path: 'textures/item/c.png',
          mediaType: 'image/png',
          bytes: new Uint8Array([1, 2, 3]),
        },
      ]),
    ).not.toBe('ok');
    expect(reason([{ op: 'add', id: 'demo:x', kind: 'minecraft:function', data: {} }])).toBe('ok');
    // A plugin may change its own kind's things.
    expect(
      pluginChangeItems(
        project,
        'tools.board',
        { title: 'T', changes: [{ op: 'add', id: 'demo:x', kind: 'tools:board', data: {} }] },
        () => true,
        () => ({ pluginId: 'tools.board', pluginName: 'Board tools' }),
      ).ok,
    ).toBe(true);
  });
});

describe('the host’s gate on returned changesets', () => {
  const write = { codes: new Set(['project:write'] as const), hosts: new Set<string>() } as never;
  const none = { codes: new Set(), hosts: new Set<string>() } as never;
  const add = { op: 'add', id: 'demo:a', kind: 'minecraft:function', data: {} };
  it('refuses without project:write, without the user’s action, past the limit and outside the mod', () => {
    const answer = (changes: unknown[]) => ({ changeset: { title: 'T', changes } });
    expect(returnedChangesetRefusal('command', answer([add]), write, 'token')).toBeNull();
    expect(returnedChangesetRefusal('command', answer([add]), none, 'token')?.code).toBe(
      'plugin.permission-denied',
    );
    expect(returnedChangesetRefusal('command', answer([add]), write, undefined)?.code).toBe(
      'plugin.change-not-asked',
    );
    expect(
      returnedChangesetRefusal('fix', { title: 'F', changes: [add] }, write, undefined)?.code,
    ).toBe('plugin.change-not-asked');
    expect(
      returnedChangesetRefusal(
        'command',
        answer(Array.from({ length: CHANGESET_MAX_CHANGES + 1 }, () => add)),
        write,
        'token',
      )?.code,
    ).toBe('plugin.too-large');
    expect(
      returnedChangesetRefusal(
        'command',
        answer([
          { op: 'write-asset', namespace: 'demo', path: '/etc/x', bytes: new Uint8Array(1) },
        ]),
        write,
        'token',
      )?.code,
    ).toBe('plugin.bad-request');
    // A hook's suggestion needs no action (it is never applied by itself), but needs the permission.
    const hook = { suggestions: [{ sentence: 'Tidy', changeset: { title: 'S', changes: [add] } }] };
    expect(returnedChangesetRefusal('hook', hook, write, undefined)).toBeNull();
    expect(returnedChangesetRefusal('hook', hook, none, undefined)?.code).toBe(
      'plugin.permission-denied',
    );
  });
});

/** A plugin with a fix for its own problem `tools.empty-function`. */
const FIX_MANIFEST = {
  manifestVersion: 2,
  id: 'tools.board',
  name: 'Board tools',
  version: '1.0.0',
  apiVersion: '^1.31.0',
  main: 'main.js',
  schemas: [],
  capabilities: ['fixes'],
  experimental: ['fixes'],
  permissions: ['project:write'],
} as unknown as PluginManifest;

const FIX_BUNDLE = `
defineMsmPlugin({
  id: 'tools.board',
  apiVersion: '^1.31.0',
  contributes: {
    fixes: [
      { code: 'tools.empty-function', sentence: 'This function does nothing yet.', button: 'Add a line',
        fix(problem) {
          return { title: 'Add a line', changes: [
            { op: 'set', elementId: problem.elementId, path: ['lines', 0], value: 'say hello' },
          ] };
        } },
    ],
  },
});
`;

/** The validator the plugin's problem comes from (in the session, as a plugin's would be). */
const EMPTY_FUNCTIONS: Plugin = {
  id: 'tools.board.check',
  apiVersion: '^1.0.0',
  contributes: {
    validators: [
      {
        id: 'tools.empty-functions',
        kinds: ['minecraft:function'],
        validate: (input) =>
          input.elements
            .filter(
              (element) =>
                element.kind === 'minecraft:function' &&
                Array.isArray((element.data as { lines?: unknown }).lines) &&
                (element.data as { lines: unknown[] }).lines.length === 0,
            )
            .map(
              (element): Problem => ({
                severity: 'error',
                code: 'tools.empty-function',
                message: `${element.id} is empty.`,
                elementId: element.id,
                path: '/lines',
              }),
            ),
      },
    ],
  },
};

describe('a plugin’s fix', () => {
  it('gives its own codes its words, and its Fix it clears its problem in one undo step', async () => {
    const { session, host } = await openMod([EMPTY_FUNCTIONS]);
    await session.flushValidation();
    const problem = session.snapshot.problems.find(
      (entry) => entry.code === 'tools.empty-function',
    );
    expect(problem?.elementId).toBe('demo:old');

    const { platform } = stubPluginsPlatform([
      { manifest: FIX_MANIFEST, main: FIX_BUNDLE, schemas: [] },
    ]);
    const registry = await startPluginRegistry(platform, {
      builtIns: builtInPlugins,
      spawn: vmWorkers().spawn,
      appStorage: memoryStorageBackend(),
      heartbeat: false,
    });
    const fixes = collectPluginFixes(
      registry.appPoints('fixes'),
      new Map([['tools.board', 'Board tools']]),
    );
    expect([...fixes.keys()]).toEqual(['tools.empty-function']);
    // Only codes of its own namespace, and the first plugin to name a code keeps it.
    const entry = (pluginId: string, code: string) => ({
      pluginId,
      entry: { data: { code, sentence: 'S.', button: 'B' } },
    });
    expect(
      [
        ...collectPluginFixes(
          [
            entry('tools.board', 'minecraft.missing'),
            entry('tools.board', 'tools.a'),
            entry('tools.other', 'tools.a'),
            entry('gems.x', 'tools.b'),
          ],
          new Map(),
        ).entries(),
      ].map(([code, words]) => [code, words.pluginId]),
    ).toEqual([['tools.a', 'tools.board']]);
    const fix = fixes.get('tools.empty-function');
    expect(fix).toMatchObject({
      sentence: 'This function does nothing yet.',
      button: 'Add a line',
    });

    const userAction = vi.fn(() => registry.userAction());
    const words = await runPluginFix(
      { callApp: (id, method, args) => registry.callApp(id, method, args), userAction },
      host,
      fix as NonNullable<typeof fix>,
      problem as Problem,
      { target: session.target as never, settings: {}, language: 'en-GB' },
    );
    expect(userAction).toHaveBeenCalledTimes(1);
    expect(words).toEqual({ kind: 'info', text: 'Board tools: Add a line.', undo: true });
    await session.flushValidation();
    expect(session.snapshot.problems.map((entry) => entry.code)).not.toContain(
      'tools.empty-function',
    );
    expect(session.snapshot.undoLabel).toBe('Board tools: Add a line');
    session.undo();
    await session.flushValidation();
    expect(session.snapshot.problems.map((entry) => entry.code)).toContain('tools.empty-function');
    registry.terminate();
  });

  it('is refused by the host when it answers no user action', async () => {
    const { platform } = stubPluginsPlatform([
      { manifest: FIX_MANIFEST, main: FIX_BUNDLE, schemas: [] },
    ]);
    const registry = await startPluginRegistry(platform, {
      builtIns: builtInPlugins,
      spawn: vmWorkers().spawn,
      appStorage: memoryStorageBackend(),
      heartbeat: false,
    });
    await expect(
      registry.callApp('tools.board', 'fix', [
        'tools.empty-function',
        { severity: 'error', code: 'tools.empty-function', message: 'x', elementId: 'demo:old' },
        { target: { id: 'mc-test' }, settings: {}, language: 'en' } as never,
      ]),
    ).rejects.toMatchObject({ code: 'plugin.change-not-asked' });
    registry.terminate();
  });
});

describe('suggestions', () => {
  it('wait for Do it or No thanks and are never applied by themselves', async () => {
    const { session, host } = await openMod();
    const suggestions = new PluginSuggestions();
    const listener = vi.fn();
    suggestions.subscribe(listener);
    const before = session.snapshot.project;
    const [first, second] = suggestions.add('tools.board', 'Board tools', [
      {
        sentence: 'Add a line to the greeting.',
        changeset: {
          title: 'Add a line',
          changes: [{ op: 'set', elementId: 'demo:greet', path: ['lines', 1], value: 'say more' }],
        },
      },
      { sentence: 'Remove the old function.', changeset: { title: 'Remove', changes: [] } },
      { sentence: '', changeset: { title: 'x', changes: [] } },
      { sentence: 'Not a changeset.', changeset: 'nonsense' },
    ]);
    expect(suggestions.list).toHaveLength(2);
    expect(listener).toHaveBeenCalledTimes(1);
    expect(suggestionLine(first as never)).toBe('Board tools suggests add a line to the greeting.');
    // Nothing happened by itself.
    expect(session.snapshot.project).toBe(before);

    suggestions.remove((second as { id: string }).id);
    expect(suggestions.list.map((entry) => entry.sentence)).toEqual([
      'Add a line to the greeting.',
    ]);
    const words = await doSuggestion(
      suggestions,
      (first as { id: string }).id,
      host,
      'demo:greet' as never,
    );
    expect(words).toMatchObject({ kind: 'info', undo: true });
    expect(suggestions.list).toEqual([]);
    expect(session.snapshot.undoLabel).toBe('Board tools: Add a line');
  });

  it('replace the same sentence of the same plugin and give way past the limit', () => {
    const suggestions = new PluginSuggestions();
    const changeset = { title: 'T', changes: [] };
    suggestions.add('a.b', 'A', [{ sentence: 'Same.', changeset }]);
    suggestions.add('a.b', 'A', [{ sentence: 'Same.', changeset }]);
    expect(suggestions.list).toHaveLength(1);
    suggestions.add(
      'a.b',
      'A',
      Array.from({ length: 30 }, (_, index) => ({ sentence: `S${index}.`, changeset })),
    );
    expect(suggestions.list).toHaveLength(20);
    suggestions.removePlugin('a.b');
    expect(suggestions.list).toEqual([]);
  });
});
