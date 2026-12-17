/**
 * The session bridge of working together (ADR 0162, brief B1477): a real session over a
 * made-up mod in memory, with someone else's changes made as addressed operations on a copy of
 * its state. Remote changes with no undo step, undo translated at the moment of undo, marked
 * steps refused in words, bytes following every write under `assets/`, a guest's save, look-only
 * and missing-plugin refusals, big changes, the host's autosave and authors in history labels;
 * and a mod never shared exactly as before.
 */

import { createHash } from 'node:crypto';
import {
  CommandStack,
  commands,
  createElement,
  createMemoryFileSystem,
  type Json,
  type Project,
  type ProjectCommand,
  type ResourceLocation,
} from '@msm/core';
import { type AddressedOperation, address } from '@msm/core/together';
import { placeholderPng } from '@msm/plugin-library';
import { builtInTargets } from '@msm/targets';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { PendingChangeset } from '../../src/renderer/src/changeset/changeset';
import { replayModpackRepins } from '../../src/renderer/src/modpacks/upgrade';
import { builtInPlugins } from '../../src/renderer/src/plugins/built-in';
import {
  ASSET_UNDO_DIR,
  ASSET_WRITE_EFFECT,
  ProjectSession,
} from '../../src/renderer/src/session/project-session';
import {
  ASSET_WRITE,
  AUTOSAVE_MS,
  BYTES_LABEL,
  UNDO_DIR,
} from '../../src/renderer/src/session/together/bridge';
import {
  LOOK_ONLY,
  PUBLISH_HOST_ONLY,
  savedWords,
} from '../../src/renderer/src/session/together/guest-mode';
import type {
  LocalChange,
  TogetherOptions,
  TogetherSessionPort,
} from '../../src/renderer/src/session/together/port';
import type { HistoryPlatform, HistoryRecordRequest } from '../../src/shared/history';
import { fakePlatform, newSession, now } from '../session-fixture';

/** How many times the session built its reference index. */
const indexBuilds = vi.hoisted(() => ({ count: 0 }));
vi.mock('../../src/renderer/src/session/references', async (original) => {
  const actual = await original<typeof import('../../src/renderer/src/session/references')>();
  return {
    ...actual,
    buildSessionReferenceIndex: (...args: Parameters<typeof actual.buildSessionReferenceIndex>) => {
      indexBuilds.count += 1;
      return actual.buildSessionReferenceIndex(...args);
    },
  };
});

const FN = 'minecraft:function';
const RUBY = 'assets/demo/textures/item/ruby.png';

const sha = (bytes: Uint8Array) => createHash('sha256').update(bytes).digest('hex');

const lines = (project: Project, id: string): Json =>
  project.namespaces.flatMap((namespace) => namespace.elements).find((element) => element.id === id)
    ?.data as Json;

const ids = (project: Project) =>
  project.namespaces.flatMap((namespace) => namespace.elements.map((element) => element.id));

/** Someone else's change: the commands run on a copy of `state`, addressed. */
function elsewhere(state: Project, ...made: ProjectCommand[]): AddressedOperation[] {
  const copy = new CommandStack(state);
  for (const command of made) copy.execute(command);
  return address(state, copy.state);
}

const fn = (id: string, text: string) =>
  createElement({ id: id as ResourceLocation, kind: FN, data: { lines: [text] }, now });

const timers: (() => void)[] = [];
afterEach(() => {
  for (const undo of timers.splice(0)) undo();
});

/** A session with a new mod (namespace `demo`), shared with `options`; its changes and words. */
async function shared(
  options: Partial<TogetherOptions> = {},
  before?: (session: ProjectSession) => void | Promise<void>,
  history?: HistoryPlatform,
) {
  const fs = createMemoryFileSystem();
  const { platform } = fakePlatform(fs);
  const session = new ProjectSession(history === undefined ? platform : { ...platform, history }, {
    plugins: builtInPlugins,
    targets: builtInTargets,
    now,
  });
  await session.newProject();
  await before?.(session);
  const port = await session.shareTogether({
    role: 'host',
    you: 'host',
    name: 'Ann',
    ...options,
  });
  const sent: LocalChange[] = [];
  const words: string[] = [];
  port.onChange((change) => sent.push(change));
  port.onWords((text) => words.push(text));
  return { fs, session, port, sent, words };
}

/** Waits until the bridge has sent what it saw and the session's bytes have moved. */
async function settle(session: ProjectSession) {
  for (let round = 0; round < 4; round++) {
    await session.flushAssetFiles();
    await new Promise((resolve) => setTimeout(resolve, 0));
  }
}

function remote(port: TogetherSessionPort, ops: AddressedOperation[], name = 'Ben') {
  port.applyRemote({ author: 'g1', name, label: 'Their change', ops });
}

describe('the session bridge (ADR 0162, B1477)', () => {
  it('ties its constants to the session and the guest words to the plan', () => {
    expect(UNDO_DIR).toBe(ASSET_UNDO_DIR);
    expect(ASSET_WRITE).toBe(ASSET_WRITE_EFFECT);
    expect(AUTOSAVE_MS).toBe(60_000);
    expect(PUBLISH_HOST_ONLY).toBe('Only the person who shares the mod can publish it.');
    expect(savedWords('Ann', new Date(2026, 11, 17, 14, 2).getTime())).toBe(
      "Saved on Ann's computer at 14:02",
    );
  });

  it('applies a remote change with its asset write and no undo step', async () => {
    const { fs, session, port, sent } = await shared();
    session.addElement({ id: 'demo:b', kind: FN, data: { lines: ['say b'] } });
    const undoLabel = session.snapshot.undoLabel;
    const png = placeholderPng('gem');
    const ops = elsewhere(
      port.state(),
      commands.addAsset('demo', { path: 'textures/item/ruby.png', mediaType: 'image/png' }),
    );
    const staged = await port.stageBytes([{ path: RUBY, sha256: sha(png) }], async () => png);
    port.applyRemote({ author: 'g1', name: 'Ben', label: 'Add ruby', ops }, staged);
    await settle(session);

    expect(await fs.readFile(RUBY)).toEqual(png);
    expect(session.snapshot.undoLabel).toBe(undoLabel);
    expect(session.snapshot.canRedo).toBe(false);
    expect(session.snapshot.dirty).toBe(true);
    // The write was someone else's: nothing goes back out.
    expect(sent.filter((change) => change.assets.length > 0)).toEqual([]);
    // Undo still undoes the person's own last change.
    expect(session.undo()).toBe(true);
    expect(ids(port.state())).not.toContain('demo:b');
  });

  it('refuses bytes that do not match their SHA-256 or are not an asset of the mod', async () => {
    const { port } = await shared();
    const png = placeholderPng('gem');
    await expect(
      port.stageBytes([{ path: RUBY, sha256: sha(png) }], async () => new Uint8Array([1, 2])),
    ).rejects.toThrow(/do not match/);
    await expect(
      port.stageBytes([{ path: '.msm/history/x', sha256: sha(png) }], async () => png),
    ).rejects.toThrow(/Not a picture or sound/);
  });

  it("undoes one's own edit on the right element after someone else added one before it", async () => {
    const { session, port, sent } = await shared({}, (s) => {
      s.addElement({ id: 'demo:b', kind: FN, data: { lines: ['say b'] } });
    });
    session.setElementData('demo:b' as ResourceLocation, { lines: ['say mine'] });
    remote(port, elsewhere(port.state(), commands.addElement(fn('demo:a', 'say a'))));
    expect(ids(port.state()).indexOf('demo:a')).toBeLessThan(ids(port.state()).indexOf('demo:b'));

    await settle(session);
    sent.length = 0;
    expect(session.undo()).toBe(true);
    await settle(session);
    expect(lines(port.state(), 'demo:b')).toEqual({ lines: ['say b'] });
    expect(lines(port.state(), 'demo:a')).toEqual({ lines: ['say a'] });
    expect(sent).toHaveLength(1);
    expect(sent[0]?.label).toMatch(/^Undo /);
    expect(sent[0]?.ops.every((op) => op.op === 'el-set' && op.key.id === 'demo:b')).toBe(true);
    // Redo goes the same way.
    expect(session.redo()).toBe(true);
    expect(lines(port.state(), 'demo:b')).toEqual({ lines: ['say mine'] });
  });

  it("undoes one's own added element and keeps another person's edit after it", async () => {
    const { session, port } = await shared({}, (s) => {
      s.addElement({ id: 'demo:d', kind: FN, data: { lines: ['say d'] } });
    });
    session.addElement({ id: 'demo:c', kind: FN, data: { lines: ['say c'] } });
    remote(
      port,
      elsewhere(
        port.state(),
        commands.setElementData('demo:d' as ResourceLocation, { lines: ['theirs'] }),
      ),
    );
    expect(session.undo()).toBe(true);
    expect(ids(port.state())).not.toContain('demo:c');
    expect(lines(port.state(), 'demo:d')).toEqual({ lines: ['theirs'] });
  });

  it('refuses undo of a step someone else changed since, in words', async () => {
    const { session, port, words } = await shared({}, (s) => {
      s.addElement({ id: 'demo:b', kind: FN, data: { lines: ['say b'] } });
    });
    session.setElementData('demo:b' as ResourceLocation, { lines: ['mine'] });
    remote(
      port,
      elsewhere(
        port.state(),
        commands.setElementData('demo:b' as ResourceLocation, { lines: ['theirs'] }),
      ),
    );
    expect(port.undoRefusal()).toBe('Ben has changed this since; undo would lose their change');
    expect(session.undo()).toBe(false);
    expect(words).toEqual(['Ben has changed this since; undo would lose their change']);
    expect(lines(port.state(), 'demo:b')).toEqual({ lines: ['theirs'] });
  });

  it('undoes a step made before sharing began after a remote add', async () => {
    const { session, port } = await shared({}, (s) => {
      s.addElement({ id: 'demo:x', kind: FN, data: { lines: ['say x'] } });
    });
    remote(port, elsewhere(port.state(), commands.addElement(fn('demo:a', 'say a'))));
    expect(session.undo()).toBe(true);
    expect(ids(port.state())).not.toContain('demo:x');
    expect(ids(port.state())).toContain('demo:a');
  });

  it('does not rebuild the reference index for a remote change', async () => {
    const { session, port } = await shared();
    session.references.to('demo:b');
    const built = indexBuilds.count;
    remote(port, elsewhere(port.state(), commands.addElement(fn('demo:a', 'say a'))));
    await settle(session);
    expect(indexBuilds.count).toBe(built);
    // It is rebuilt as before, when asked.
    session.references.to('demo:a');
    expect(indexBuilds.count).toBe(built + 1);
  });

  it('sends the bytes of a picture added and replaced in place, with no operations', async () => {
    const { session, port, sent } = await shared();
    const first = placeholderPng('gem');
    // Bytes written before the command that records them, as Copy example writes them.
    await session.importAssets('demo', [{ name: 'ruby.png', data: first }], 'textures/item');
    await settle(session);
    const second = placeholderPng('gem', { colour: [32, 80, 224] });
    // Replaced in place: no command at all.
    await session.importAssets('demo', [{ name: 'ruby.png', data: second }], 'textures/item');
    await settle(session);

    const bytes = sent.filter((change) => change.ops.length === 0);
    expect(bytes.map((change) => change.label)).toEqual([BYTES_LABEL, BYTES_LABEL]);
    expect(bytes.map((change) => change.assets)).toEqual([
      [{ path: RUBY, sha256: sha(first), size: first.byteLength }],
      [{ path: RUBY, sha256: sha(second), size: second.byteLength }],
    ]);
    // The record's change went out after the first bytes.
    const record = sent.findIndex((change) => change.ops.some((op) => op.op === 'asset-add'));
    expect(record).toBeGreaterThan(sent.indexOf(bytes[0] as LocalChange));
    expect(port.bytes(sha(second))).toEqual(second);
    expect((await port.files()).files.find((file) => file.path === RUBY)?.sha256).toBe(sha(second));
  });

  it('ignores a remote modpack re-pin', async () => {
    const write = vi.fn(async () => undefined);
    const effect = {
      type: 'app.modpack-repin',
      data: { root: '/packs/one', before: { name: 'One' }, after: { name: 'One' } },
    };
    expect(await replayModpackRepins({ type: 'remote', effects: [effect] }, write)).toEqual([]);
    expect(write).not.toHaveBeenCalled();
    expect(await replayModpackRepins({ type: 'execute', effects: [effect] }, write)).toEqual([]);
    expect(write).toHaveBeenCalledTimes(1);
  });

  it("sends a guest's Save to the host and says when it saved", async () => {
    const { fs, session, port, words } = await shared({
      role: 'guest',
      you: 'g1',
      name: 'Ben',
      hostName: 'Ann',
    });
    session.addElement({ id: 'demo:b', kind: FN, data: { lines: ['say b'] } });
    const writesBefore = fs.list().length;
    await session.save();
    expect(words).toEqual(["Could not save on Ann's computer. Try again when you are joined."]);
    const at = new Date(2026, 11, 17, 14, 2).getTime();
    const request = vi.fn(async () => at);
    port.setSaveRequest(request);
    await session.save();
    expect(request).toHaveBeenCalledTimes(1);
    expect(words.at(-1)).toBe("Saved on Ann's computer at 14:02");
    expect(session.snapshot.dirty).toBe(false);
    // Nothing was written in the guest's folder.
    expect(fs.list().length).toBe(writesBefore);
  });

  it('changes nothing for a guest who only looks, nor a thing whose plugin it lacks', async () => {
    const { session, port, sent, words } = await shared({
      role: 'guest',
      you: 'g1',
      name: 'Ben',
      canChange: false,
      missingPlugin: (kind) => (kind === FN ? 'Ruby Tools' : undefined),
    });
    const before = port.state();
    session.addElement({ id: 'demo:b', kind: FN, data: { lines: ['say b'] } });
    expect(port.state()).toBe(before);
    expect(words).toEqual([LOOK_ONLY]);
    port.setCanChange(true);
    session.addElement({ id: 'demo:b', kind: FN, data: { lines: ['say b'] } });
    expect(port.state()).toBe(before);
    expect(words.at(-1)).toBe('Get the Ruby Tools plugin to change this.');
    // A setting of the mod is no plugin's thing.
    session.setHistoryEnabled(false);
    expect(port.state().settings['msm.history']).toEqual({ enabled: false });
    await settle(session);
    expect(sent).toHaveLength(1);
    // Stopping takes the door away.
    port.close();
    session.addElement({ id: 'demo:b', kind: FN, data: { lines: ['say b'] } });
    expect(ids(session.snapshot.project as Project)).toContain('demo:b');
  });

  it('marks the changes of a big change and tells the runner it runs', async () => {
    const { session, port, sent } = await shared({ role: 'guest', you: 'g1', name: 'Ben' });
    const big: (string | null)[] = [];
    port.onBig((label) => big.push(label));
    session.addElement({ id: 'demo:b', kind: FN, data: { lines: ['say b'] } });
    session.renameElement('demo:b' as ResourceLocation, 'demo:c' as ResourceLocation);
    await session.applyChangeset(
      new PendingChangeset().add({
        op: 'create',
        elementId: 'demo:greet',
        kind: FN,
        after: { lines: ['say hi'] },
      }),
      'Apply AI helper changes',
      { history: { before: 'Before the AI helper' } },
    );
    await settle(session);
    expect(big).toEqual(['Rename demo:b', null, 'Apply AI helper changes', null]);
    expect(sent.map((change) => change.big === true)).toEqual([false, true, true]);
  });

  it('saves the host by itself a minute after a change while someone is joined', async () => {
    const { session, port } = await shared();
    const save = vi.spyOn(session, 'save').mockResolvedValue(undefined);
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
    timers.push(() => vi.useRealTimers());
    session.addElement({ id: 'demo:b', kind: FN, data: { lines: ['say b'] } });
    vi.advanceTimersByTime(2 * AUTOSAVE_MS);
    expect(save).not.toHaveBeenCalled();

    port.setJoined(1);
    vi.advanceTimersByTime(2 * AUTOSAVE_MS);
    expect(save).not.toHaveBeenCalled();
    remote(port, elsewhere(port.state(), commands.addElement(fn('demo:a', 'say a'))));
    vi.advanceTimersByTime(AUTOSAVE_MS - 1);
    expect(save).not.toHaveBeenCalled();
    vi.advanceTimersByTime(1);
    expect(save).toHaveBeenCalledTimes(1);
  });

  it("names who changed what in the host's history labels", async () => {
    const requests: HistoryRecordRequest[] = [];
    const history = {
      setEnabled: async () => ({ ok: true }),
      list: async () => ({ ok: false, code: 'failed', message: 'none' }),
      record: async (request: HistoryRecordRequest) => {
        requests.push(request);
        return { ok: true, made: true, point: null, blobsWritten: 0, bytesWritten: 0 };
      },
      onChanged: () => () => {},
      prune: async () => ({ ok: true }),
    } as unknown as HistoryPlatform;
    const { session, port } = await shared({}, undefined, history);
    session.addElement({ id: 'demo:b', kind: FN, data: { lines: ['say b'] } });
    remote(port, elsewhere(port.state(), commands.addElement(fn('demo:a', 'say a'))));
    await session.save();
    await session.savePoint('Mine');
    const labels = requests.map((request) => request.label);
    expect(labels.at(-2)).toBe('Changes saved by Ann and Ben');
    expect(labels.at(-1)).toBe('Changes saved');
  });

  it('leaves a mod never shared as it was: undo, save and its files', async () => {
    const fs = createMemoryFileSystem();
    const { session } = newSession(fs);
    await session.newProject();
    expect(session.together).toBeNull();
    session.addElement({ id: 'demo:b', kind: FN, data: { lines: ['say b'] } });
    session.setElementData('demo:b' as ResourceLocation, { lines: ['say c'] });
    expect(session.undo()).toBe(true);
    expect(session.redo()).toBe(true);
    await session.save();
    expect(new TextDecoder().decode(await fs.readFile('content/demo/function/b.json'))).toContain(
      'say c',
    );
    expect(fs.list().some((path) => path.startsWith(`${UNDO_DIR}/together-`))).toBe(false);
  });
});
