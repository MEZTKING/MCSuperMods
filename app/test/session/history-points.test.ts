/**
 * Points made by themselves (ADR 0153 D3, D4, D11; B1277): a session over a made-up mod in a
 * temporary folder and main's real history service. A save makes a point labelled with what
 * changed and an identical save none; each named caller makes a point before its change from
 * the mod as it was; a failing history never fails a save; a point on open when the folder
 * changed outside MCSuperMods; history off makes none.
 */

import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createMemoryFileSystem, projectFilesOf } from '@msm/core';
import { builtInTargets } from '@msm/targets';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createHistoryService, type HistoryService } from '../../src/main/history/service';
import { createScopedFileSystem } from '../../src/main/platform/scoped-fs';
import { PendingChangeset } from '../../src/renderer/src/changeset/changeset';
import { applyCreatorPlan } from '../../src/renderer/src/changeset/creator-sets';
import { applyPluginChange } from '../../src/renderer/src/changeset/plugin-changeset';
import { builtInPlugins } from '../../src/renderer/src/plugins/built-in';
import { HISTORY_SETTING } from '../../src/renderer/src/session/history-points';
import {
  FIRST_POINT_LABEL,
  failureWords,
  OUTSIDE_POINT_LABEL,
} from '../../src/renderer/src/session/history-run';
import { ProjectSession } from '../../src/renderer/src/session/project-session';
import { useUiStore } from '../../src/renderer/src/store/ui-store';
import type {
  HistoryPlatform,
  HistoryRecordAnswer,
  HistoryRecordRequest,
} from '../../src/shared/history';
import { makePng } from '../helpers/synthetic-jar';
import { next } from '../helpers/upgrade-pair';
import { fakePlatform, now } from '../session-fixture';

const ME = { pid: 4242, startedAt: 1_000, host: 'made-up-host' };

let base: string;
let services: HistoryService[];
let sessions: ProjectSession[];

beforeEach(async () => {
  base = await mkdtemp(join(tmpdir(), 'msm-history-points-'));
  services = [];
  sessions = [];
  useUiStore.getState().setMessage(null);
});

afterEach(async () => {
  for (const session of sessions) session.dispose();
  for (const service of services) await service.dispose();
  await rm(base, { recursive: true, force: true });
});

/** What the history was asked and answered. */
interface Recorded {
  requests: HistoryRecordRequest[];
  answers: HistoryRecordAnswer[];
}

/** A session over `root` with main's history service, recording each point asked for. */
function sessionAt(root: string, history?: (service: HistoryService) => HistoryPlatform) {
  const service = createHistoryService({
    currentRoot: async () => root,
    owner: ME,
    alive: () => true,
    log: () => undefined,
  });
  services.push(service);
  const recorded: Recorded = { requests: [], answers: [] };
  const recording: HistoryPlatform = {
    ...service,
    record: async (request) => {
      recorded.requests.push(request);
      const answer = await service.record(request);
      recorded.answers.push(answer);
      return answer;
    },
  };
  const { platform } = fakePlatform(createMemoryFileSystem(), { directory: root });
  const session = new ProjectSession(
    {
      ...platform,
      fs: createScopedFileSystem(root),
      history: history === undefined ? recording : history(service),
    },
    { plugins: builtInPlugins, targets: builtInTargets, now },
  );
  sessions.push(session);
  return { session, service, recorded };
}

/** A new mod in `<base>/ruby_mod` (namespace `ruby_mod`) once its first point is made. */
async function newMod() {
  const root = join(base, 'ruby_mod');
  await mkdir(root, { recursive: true });
  const made = sessionAt(root);
  const opened = await made.session.newProject({ folder: root });
  expect(opened).toEqual({ ok: true });
  await vi.waitFor(() => expect(made.recorded.answers).toHaveLength(1));
  return { root, ...made };
}

function labels(recorded: Recorded): string[] {
  return recorded.answers.map((answer, index) =>
    answer.ok && answer.made
      ? (answer.point?.label ?? '')
      : `(none: ${recorded.requests[index]?.label})`,
  );
}

async function points(service: HistoryService) {
  const list = await service.list();
  if (!list.ok) throw new Error(list.message);
  return list.points;
}

const fn = (lines: string[]) => ({ lines });

describe('points made by themselves', () => {
  it('makes the first point on open, a point after a save labelled with what changed, and none for a second identical save', async () => {
    const { session, service, recorded } = await newMod();
    expect(labels(recorded)).toEqual([FIRST_POINT_LABEL]);

    session.addElement({
      id: 'ruby_mod:ruby_block',
      kind: 'minecraft:function',
      data: fn(['say hi']),
    });
    await session.save();
    await vi.waitFor(() => expect(recorded.answers).toHaveLength(2));
    expect(labels(recorded)[1]).toBe('Ruby block added');
    expect(recorded.requests[1]?.kind).toBe('save');

    await session.save();
    await vi.waitFor(() => expect(recorded.answers).toHaveLength(3));
    expect(recorded.answers[2]).toMatchObject({ ok: true, made: false });
    expect((await points(service)).map((point) => point.label)).toEqual([
      'Ruby block added',
      FIRST_POINT_LABEL,
    ]);

    // A picture the session wrote is named, and an element changed beside it.
    await session.importAssets(
      'ruby_mod',
      [{ name: 'ruby.png', data: makePng(2, 2) }],
      'textures/item',
    );
    await session.flushAssetFiles();
    session.setElementData('ruby_mod:ruby_block', fn(['say more']));
    await session.save();
    await vi.waitFor(() => expect(recorded.answers).toHaveLength(4));
    expect(labels(recorded)[3]).toBe('Ruby block changed, Ruby picture added');
  });

  it('saves the files a save writes, byte for byte, and the pictures from disk', async () => {
    const { root, session, service, recorded } = await newMod();
    session.addElement({ id: 'ruby_mod:greet', kind: 'minecraft:function', data: fn(['say hi']) });
    await session.save();
    await vi.waitFor(() => expect(recorded.answers).toHaveLength(2));
    const newest = (await points(service))[0];
    const read = await service.read({ id: newest?.id ?? '' });
    if (!read.ok) throw new Error(read.message);
    for (const file of read.files) {
      expect(new Uint8Array(await readFile(join(root, ...file.path.split('/'))))).toEqual(
        file.bytes,
      );
    }
    expect(read.files.map((file) => file.path)).toContain('content/ruby_mod/function/greet.json');
  });

  it('makes a point before a change asked with the history option, of the mod as it was, unsaved edits included', async () => {
    const { session, service, recorded } = await newMod();
    session.addElement({ id: 'ruby_mod:unsaved', kind: 'minecraft:function', data: fn([]) });
    const items = new PendingChangeset().add({
      op: 'create',
      elementId: 'ruby_mod:from_helper',
      kind: 'minecraft:function',
      after: fn(['say helper']),
    });
    const applied = await session.applyChangeset(items, 'Apply AI helper changes', {
      history: { before: "Before the AI helper's changes" },
    });
    expect(applied.applied).toHaveLength(1);
    expect(recorded.requests[1]).toMatchObject({
      kind: 'before',
      label: "Before the AI helper's changes",
      reason: 'Apply AI helper changes',
    });
    const point = (await points(service))[0];
    expect(point?.label).toBe("Before the AI helper's changes");
    const read = await service.read({ id: point?.id ?? '', paths: [] });
    if (!read.ok) throw new Error(read.message);
    const paths = Object.keys(read.point.files);
    expect(paths).toContain('content/ruby_mod/function/unsaved.json');
    expect(paths).not.toContain('content/ruby_mod/function/from_helper.json');
    // The change itself is unsaved and one undo step, as before.
    expect(session.snapshot.dirty).toBe(true);
    expect(session.snapshot.undoLabel).toBe('Apply AI helper changes');
  });

  it("makes a point before a plugin's changes, labelled with the plugin's undo label", async () => {
    const { session, service, recorded } = await newMod();
    session.addElement({ id: 'ruby_mod:greet', kind: 'minecraft:function', data: fn(['say hi']) });
    const words = await applyPluginChange(
      {
        get snapshot() {
          return session.snapshot;
        },
        knownKind: (kind) => session.registry.get(kind) !== undefined,
        applyChangeset: (items, label, options) => session.applyChangeset(items, label, options),
        review: async () => true,
      },
      {
        pluginId: 'tools.board',
        pluginName: 'Board tools',
        changeset: {
          title: 'Tidy up',
          changes: [
            { op: 'set', elementId: 'ruby_mod:greet', path: ['lines', 0], value: 'say bye' },
          ],
        },
        openElementId: 'ruby_mod:greet' as never,
      },
    );
    expect(words.undo).toBe(true);
    expect(recorded.requests[1]).toMatchObject({
      kind: 'before',
      label: 'Before Board tools: Tidy up',
      reason: 'Board tools: Tidy up',
    });
    expect((await points(service))[0]?.label).toBe('Before Board tools: Tidy up');
  });

  it("makes a point before the Creator's Update of a set, and none before a Create", async () => {
    const { session, service, recorded } = await newMod();
    session.addElement({ id: 'ruby_mod:ruby', kind: 'minecraft:function', data: fn(['say old']) });
    const create = {
      op: 'create' as const,
      elementId: 'ruby_mod:gem' as const,
      kind: 'minecraft:function',
      after: fn(['say gem']),
    };
    await applyCreatorPlan(session, { items: [create], writes: [] }, 'Create Gem');
    expect(recorded.requests).toHaveLength(1);
    const update = {
      op: 'update' as const,
      elementId: 'ruby_mod:ruby' as const,
      kind: 'minecraft:function',
      before: fn(['say old']),
      after: fn(['say new']),
    };
    await applyCreatorPlan(
      session,
      { items: [update], writes: [], update: true },
      'Update Ruby block',
    );
    expect(recorded.requests[1]).toMatchObject({
      kind: 'before',
      label: 'Before updating Ruby block',
      reason: 'Update Ruby block',
    });
    expect((await points(service))[0]?.label).toBe('Before updating Ruby block');
  });

  it('makes a point before moving to another Minecraft version', async () => {
    const { session, service, recorded } = await newMod();
    session.addElement({ id: 'ruby_mod:greet', kind: 'minecraft:function', data: fn(['say hi']) });
    const from = session.snapshot.project?.targets;
    await session.upgradeTarget(next.id, { changes: [], problems: [] }, { keepCopy: false });
    expect(recorded.requests[1]).toMatchObject({
      kind: 'before',
      label: `Before moving to Minecraft ${next.mcVersion}`,
      reason: `Move to Minecraft ${next.mcVersion}`,
    });
    const point = (await points(service))[0];
    expect(point?.project.targets).toEqual(from);
    expect(session.snapshot.project?.targets).toEqual([next.id]);
  });

  it('makes the point before a change from the pictures as they were, before its bytes are written', async () => {
    const { session, service } = await newMod();
    await session.importAssets(
      'ruby_mod',
      [{ name: 'ruby.png', data: makePng(2, 2) }],
      'textures/item',
    );
    await session.flushAssetFiles();
    await session.applyChangeset([], 'Paint Ruby', {
      writes: [{ namespace: 'ruby_mod', path: 'textures/item/ruby.png', bytes: makePng(5, 5) }],
      history: { before: 'Before painting Ruby' },
    });
    const point = (await points(service))[0];
    expect(point?.label).toBe('Before painting Ruby');
    const read = await service.read({
      id: point?.id ?? '',
      paths: ['assets/ruby_mod/textures/item/ruby.png'],
    });
    if (!read.ok) throw new Error(read.message);
    expect(read.files[0]?.bytes).toEqual(makePng(2, 2));
    expect(await session.readAsset('ruby_mod', 'textures/item/ruby.png')).toEqual(makePng(5, 5));
  });

  it('never fails a save when history fails, and says so once in the status line', async () => {
    const root = join(base, 'ruby_mod');
    await mkdir(root, { recursive: true });
    let calls = 0;
    const { session } = sessionAt(root, (service) => ({
      ...service,
      record: async () => {
        calls += 1;
        throw new Error('The disk is full.');
      },
    }));
    expect(await session.newProject({ folder: root })).toEqual({ ok: true });
    session.addElement({ id: 'ruby_mod:greet', kind: 'minecraft:function', data: fn([]) });
    await session.save();
    expect(session.snapshot.dirty).toBe(false);
    await vi.waitFor(() => expect(calls).toBe(2));
    expect(useUiStore.getState().message).toEqual({
      kind: 'error',
      text: 'History could not save a point: The disk is full.',
    });
    // A history that answers a failure: the save goes ahead too.
    session.setElementData('ruby_mod:greet', fn(['say again']));
    await session.save();
    expect(session.snapshot.dirty).toBe(false);
  });

  it('puts failures in words and keeps quiet for history turned off', () => {
    expect(failureWords({ code: 'off', message: 'x' })).toBeNull();
    expect(failureWords({ code: 'no-project', message: 'x' })).toBeNull();
    expect(failureWords({ code: 'failed', message: 'History could not finish that.' })).toEqual({
      kind: 'error',
      text: 'History could not save a point.',
    });
    expect(
      failureWords({
        code: 'failed',
        message: "This mod's history folder leads outside the mod, so history does not use it.",
      })?.text,
    ).toBe(
      "History could not save a point: this mod's history folder leads outside the mod, so history does not use it.",
    );
    expect(failureWords({ code: 'locked', message: 'Kept elsewhere.' })).toEqual({
      kind: 'info',
      text: 'Kept elsewhere.',
    });
  });

  it('makes a point on open when the folder changed outside MCSuperMods, and none when it did not', async () => {
    const { root, session, service, recorded } = await newMod();
    session.addElement({ id: 'ruby_mod:greet', kind: 'minecraft:function', data: fn(['say hi']) });
    await session.save();
    await vi.waitFor(() => expect(recorded.answers).toHaveLength(2));
    session.dispose();
    await service.dispose();

    // Opened again unchanged: no point.
    const again = sessionAt(root);
    expect(await again.session.openPath(root)).toEqual({ ok: true });
    await vi.waitFor(() => expect(again.recorded.answers).toHaveLength(1));
    expect(again.recorded.answers[0]).toMatchObject({ ok: true, made: false });
    again.session.dispose();
    await again.service.dispose();

    // A file changed by hand (a pull, a copy): a point of what is on disk.
    const file = join(root, 'content', 'ruby_mod', 'function', 'greet.json');
    const text = (await readFile(file, 'utf8')).replace('say hi', 'say pulled');
    await writeFile(file, text);
    const third = sessionAt(root);
    expect(await third.session.openPath(root)).toEqual({ ok: true });
    await vi.waitFor(() => expect(third.recorded.answers).toHaveLength(1));
    expect(labels(third.recorded)).toEqual([OUTSIDE_POINT_LABEL]);
    expect(third.recorded.requests[0]?.kind).toBe('outside');
  });

  it('makes no outside point after a point from memory that was never saved', async () => {
    const { root, session, service, recorded } = await newMod();
    session.addElement({ id: 'ruby_mod:greet', kind: 'minecraft:function', data: fn(['say hi']) });
    // A named point of unsaved edits; the mod is then closed without saving.
    const named = await session.savePoint('Before the new mob');
    expect(named).toMatchObject({
      kind: 'named',
      name: 'Before the new mob',
      label: 'Greet added',
    });
    expect(recorded.answers).toHaveLength(2);
    session.dispose();
    await service.dispose();

    const again = sessionAt(root);
    expect(await again.session.openPath(root)).toEqual({ ok: true });
    await again.session.savePoint('settle');
    expect(again.recorded.requests.map((request) => request.kind)).toEqual(['named']);
  });

  it('marks a publish as a kept point', async () => {
    const { session, service } = await newMod();
    const point = await session.markPublished('1.2.0', 'Modrinth');
    expect(point).toMatchObject({ kind: 'published', label: 'Published 1.2.0 to Modrinth' });
    expect((await points(service))[0]?.id).toBe(point?.id);
  });

  it('makes no point while history is off for the mod, and tells main', async () => {
    const root = join(base, 'ruby_mod');
    await mkdir(root, { recursive: true });
    const { session, service, recorded } = sessionAt(root);
    expect(await session.newProject({ folder: root })).toEqual({ ok: true });
    await vi.waitFor(() => expect(recorded.answers).toHaveLength(1));
    session.setHistoryEnabled(false);
    expect(session.snapshot.project?.settings[HISTORY_SETTING]).toEqual({ enabled: false });
    session.addElement({ id: 'ruby_mod:greet', kind: 'minecraft:function', data: fn([]) });
    await session.save();
    expect(await session.savePoint('Off')).toBeNull();
    await session.applyChangeset([], 'Nothing', { history: { before: 'Before nothing' } });
    expect(recorded.requests).toHaveLength(1);
    const list = await service.list();
    expect(list).toMatchObject({ ok: true, enabled: false });
  });

  it('makes no point for a scratch session over other files', async () => {
    const { session, recorded } = await newMod();
    const files = createMemoryFileSystem();
    const project = session.snapshot.project;
    if (project === null) throw new Error('No mod');
    for (const [path, bytes] of projectFilesOf(project, session.registry)) {
      await files.writeFile(path, bytes);
    }
    const scratch = session.createScratch(files);
    sessions.push(scratch);
    expect(await scratch.loadSnapshot('member')).toEqual({ ok: true });
    scratch.addElement({ id: 'ruby_mod:member', kind: 'minecraft:function', data: fn([]) });
    await scratch.applyChangeset([], 'Nothing', { history: { before: 'Before nothing' } });
    await scratch.save();
    expect(recorded.requests).toHaveLength(1);
  });
});
