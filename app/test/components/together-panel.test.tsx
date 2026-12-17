// @vitest-environment happy-dom
/**
 * Working together's screens (ADR 0162 D1, D3, D7; brief B1481): the panel's host and guest
 * sides, the codes with **Copy**, "Ann wants to join with these words:", **Let them in** and
 * **No**, **Can change things** or **Can only look**, **Send them out**, **Allow**, **Stop
 * sharing**, **Leave**, **Try again**, **Put mine back**, "Ann has stopped sharing" with **Keep a
 * copy…**, the status bar's line, the toolbar's button, Publish's words for a guest and the
 * credit Keep a copy writes. The runners are fakes: the link and the runners have their own
 * tests (B1476, B1479), and the two-instance path is the e2e spec.
 */

import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import type { Json, Project } from '@msm/core';
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Tooltip } from 'radix-ui';
import type { ReactNode } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { KEEP_COPY_CREDIT_LABEL } from '../../src/renderer/src/bring-in/credit';
import { licenceShareLines, sourceRecordsIn } from '../../src/renderer/src/bring-in/licences';
import {
  readSourceRecord,
  SOURCE_SETTING,
  sourceRecordJson,
} from '../../src/renderer/src/bring-in/source-record';
import { StatusBar } from '../../src/renderer/src/components/StatusBar';
import { Toolbar } from '../../src/renderer/src/components/Toolbar';
import {
  keptCopyRecord,
  TogetherController,
  type TogetherDeps,
  type TogetherSession,
  workingFolderKey,
} from '../../src/renderer/src/components/together/controller';
import { TogetherPanel } from '../../src/renderer/src/components/together/TogetherPanel';
import {
  isSavedWords,
  namesInWords,
  TOGETHER_WORDS,
  wantsToJoinWords,
  workingWithWords,
} from '../../src/renderer/src/components/together/words';
import { licenceChecks } from '../../src/renderer/src/publish/checks-licence';
import type { SessionSnapshot } from '../../src/renderer/src/session/project-session';
import type { GuestEvent, GuestRunner } from '../../src/renderer/src/session/together/guest';
import { PUBLISH_HOST_ONLY, savedWords } from '../../src/renderer/src/session/together/guest-mode';
import type {
  HostEvent,
  HostGuestView,
  HostRunner,
} from '../../src/renderer/src/session/together/host';
import type { TogetherSessionPort } from '../../src/renderer/src/session/together/port';
import { isMenuCommand } from '../../src/shared/ipc-channels';
import type { TogetherPlatform } from '../../src/shared/together';
import { sampleProject } from './fixtures';

afterEach(() => {
  cleanup();
});

const INVITE = 'MSM-INVITE-1:abc';
const ANSWER = 'MSM-ANSWER-1:def';
const WORDS = ['river', 'lantern', 'copper'] as const;

/** A host runner that does what the panel asks and says what the test makes it say. */
class FakeHost {
  readonly calls: string[] = [];
  readonly listeners = new Set<(event: HostEvent) => void>();
  list: HostGuestView[] = [];
  readonly options: { name: string };
  constructor(options: { name: string }) {
    this.options = options;
  }
  on(listener: (event: HostEvent) => void) {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }
  emit(event: HostEvent) {
    for (const listener of this.listeners) listener(event);
  }
  guests() {
    return this.list;
  }
  async invite() {
    this.calls.push('invite');
    return {
      ok: true as const,
      invite: { code: INVITE, madeAt: 0, answer: vi.fn(), close: () => this.calls.push('close') },
    };
  }
  async answer(_invite: unknown, code: string) {
    this.calls.push(`answer ${code}`);
    if (code !== ANSWER) return { ok: false as const, failure: 'code-is-invite' as const };
    const guest: HostGuestView = {
      id: 'g1',
      name: 'Ben',
      stage: 'checking',
      words: undefined,
      can: 'change',
      missingPlugins: [],
    };
    this.list = [guest];
    return { ok: true as const, guest };
  }
  set(guest: Partial<HostGuestView>) {
    this.list = this.list.map((each) => ({ ...each, ...guest }));
    this.emit({ type: 'guests' });
  }
  letIn(id: string, can: string) {
    this.calls.push(`let-in ${id} ${can}`);
  }
  turnAway(id: string) {
    this.calls.push(`no ${id}`);
  }
  setCan(id: string, can: string) {
    this.calls.push(`can ${id} ${can}`);
  }
  sendOut(id: string) {
    this.calls.push(`send-out ${id}`);
  }
  allow(id: string, change: string) {
    this.calls.push(`allow ${id} ${change}`);
  }
  refuseBig(id: string, change: string) {
    this.calls.push(`refuse ${id} ${change}`);
  }
  async stop() {
    this.calls.push('stop');
  }
}

/** A guest runner of the same kind. */
class FakeGuest {
  readonly calls: string[] = [];
  readonly listeners = new Set<(event: GuestEvent) => void>();
  stage = 'linking';
  can: 'change' | 'look' = 'change';
  port: TogetherSessionPort | null = null;
  sessionId: string | null = 'a'.repeat(32);
  readonly options: { name: string };
  constructor(options: { name: string }) {
    this.options = options;
  }
  on(listener: (event: GuestEvent) => void) {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }
  emit(event: GuestEvent) {
    if (event.type === 'stage') this.stage = event.stage;
    for (const listener of this.listeners) listener(event);
  }
  async join(code: string) {
    this.calls.push(`join ${code}`);
    if (code !== INVITE) return { ok: false as const, failure: 'code-damaged' as const };
    return { ok: true as const, answerCode: ANSWER, hostName: 'Ann' };
  }
  tryAgain() {
    this.calls.push('try-again');
  }
  putBack() {
    this.calls.push('put-back');
    return true;
  }
  async leave(options: { keepFolder?: boolean }) {
    this.calls.push(`leave ${options.keepFolder === true ? 'keep' : 'delete'}`);
  }
  async end() {
    this.calls.push('end');
  }
}

function fakePlatform(name = ''): TogetherPlatform & { calls: string[] } {
  const calls: string[] = [];
  const view = {
    name,
    stun: 'none' as const,
    stunDefault: 'stun:example.invalid',
    relay: null,
    relayPassword: { set: false, encryptionAvailable: true },
  };
  return {
    calls,
    settings: async () => ({ ...view }),
    setSettings: async (patch: { name?: string }) => {
      calls.push(`name ${patch.name}`);
      if (patch.name !== undefined) view.name = patch.name;
      return { ok: true, settings: { ...view } };
    },
    setRelayPassword: vi.fn(),
    clearRelayPassword: vi.fn(),
    begin: vi.fn(),
    link: vi.fn(),
    end: vi.fn(),
    folderCreate: vi.fn(),
    folderWrite: vi.fn(),
    folderOpen: async () => ({ ok: true }),
    bytesBegin: vi.fn(),
    bytesChunk: vi.fn(),
    bytesEnd: vi.fn(),
    bytesAbort: vi.fn(),
    keepCopy: async () => {
      calls.push('keep-copy');
      return { ok: true, root: '/kept/copy' };
    },
  } as unknown as TogetherPlatform & { calls: string[] };
}

function fakeSession(project: Project | null = sampleProject()) {
  const calls: string[] = [];
  const port = { role: 'host' } as unknown as TogetherSessionPort;
  const snapshot = { project } as unknown as SessionSnapshot;
  const session = {
    calls,
    snapshot,
    registry: { get: (kind: string) => (kind === 'unknown:kind' ? undefined : {}) },
    externalPlugins: [
      { id: 'ruby.tools', version: '1.2.0', state: 'loaded' },
      { id: 'other.plugin', version: '0.1.0', state: 'loaded' },
    ],
    targetChoices: [{ id: 'mc-99.0' }, { id: 'mc-98.0' }],
    shareTogether: async (options: { role: string; autosaveMs?: number }) => {
      calls.push(`share ${options.role}`);
      if (options.autosaveMs !== undefined) calls.push(`autosave ${options.autosaveMs}`);
      return port;
    },
    stopTogether: () => calls.push('stop-together'),
    save: async () => {
      calls.push('save');
    },
    openWorkingFolder: async (root: string, open: () => Promise<{ ok: boolean }>) => {
      calls.push(`open ${root}`);
      await open();
      return { ok: true };
    },
    closeWithoutSaving: () => calls.push('close'),
    openPath: async (root: string) => {
      calls.push(`open-path ${root}`);
      return { ok: true };
    },
    applyChangeset: async (
      _items: unknown[],
      label: string,
      options: { settings: Record<string, unknown> },
    ) => {
      calls.push(`changeset ${label}`);
      (session as { lastSettings?: unknown }).lastSettings = options.settings;
      return { applied: 0 };
    },
  };
  return session as typeof session & TogetherSession & { lastSettings?: Record<string, unknown> };
}

function controllerWith(
  session = fakeSession(),
  platform = fakePlatform('Ann'),
  extra: Partial<TogetherDeps> = {},
) {
  let host: FakeHost | null = null;
  let guest: FakeGuest | null = null;
  const helloes: unknown[] = [];
  const controller = new TogetherController({
    session,
    platform,
    appVersion: async () => '9.9.0',
    makeHost: (options) => {
      helloes.push(options.hello);
      host = new FakeHost(options);
      return host as unknown as HostRunner;
    },
    makeGuest: (options) => {
      helloes.push(options.hello);
      guest = new FakeGuest(options);
      return guest as unknown as GuestRunner;
    },
    now: () => Date.UTC(2026, 11, 17, 14, 2),
    ...extra,
  });
  return {
    controller,
    session,
    platform,
    helloes,
    host: () => host as unknown as FakeHost,
    guest: () => guest as unknown as FakeGuest,
  };
}

describe('the words', () => {
  it('names people and the line in plain words', () => {
    expect(namesInWords(['Ann'])).toBe('Ann');
    expect(namesInWords(['Ann', 'Ben', 'Cy'])).toBe('Ann, Ben and Cy');
    expect(workingWithWords(['Ann', 'Ben'])).toBe('Working together with Ann and Ben');
    expect(workingWithWords([])).toBe('Working together: nobody has joined yet');
    expect(wantsToJoinWords('Ann')).toBe('Ann wants to join with these words:');
  });

  it('knows a guest’s save on the host by its words', () => {
    expect(isSavedWords(savedWords('Ann', Date.UTC(2026, 11, 17, 14, 2)))).toBe(true);
    expect(isSavedWords('Ann has stopped sharing')).toBe(false);
  });

  it('keeps Publish’s door for a guest in App the same as guest mode’s words', () => {
    const app = readFileSync(join(__dirname, '../../src/renderer/src/App.tsx'), 'utf8');
    expect(app).toContain(`'${PUBLISH_HOST_ONLY}'`);
    expect(app).toContain("session.together?.role === 'guest'");
  });
});

describe('the host', () => {
  it('asks for a name, then shares the mod and makes an invite code', async () => {
    const made = controllerWith(fakeSession(), fakePlatform(''));
    await made.controller.invite();
    expect(made.controller.view().error).toBe(TOGETHER_WORDS.needName);
    made.controller.setName('Ann');
    await made.controller.invite();
    expect(made.session.calls).toEqual(['share host']);
    expect(made.platform.calls).toEqual(['name Ann']);
    expect(made.controller.view()).toMatchObject({ role: 'host', invite: INVITE, error: null });
    expect(made.controller.view().status).toBe('Working together: nobody has joined yet');
  });

  it('fills the name from main’s default without saving it, and takes the e2e autosave', async () => {
    // B1497 (ADR 0162 F13, F8): main answers the computer's user name when none is saved.
    const platform = fakePlatform('rakib');
    const answered = platform.settings;
    platform.settings = async () => ({ ...(await answered()), autosaveMs: 3_000 });
    const made = controllerWith(fakeSession(), platform);
    await made.controller.loadName();
    expect(made.controller.view().name).toBe('rakib');
    await made.controller.invite();
    // The default is the name already answered: nothing is saved, and the seam reaches the port.
    expect(made.platform.calls).toEqual([]);
    expect(made.session.calls).toEqual(['share host', 'autosave 3000']);
  });

  it('refuses to share without a mod open', async () => {
    const made = controllerWith(fakeSession(null));
    await made.controller.loadName();
    await made.controller.invite();
    expect(made.controller.view().error).toBe(TOGETHER_WORDS.needMod);
    expect(made.session.calls).toEqual([]);
  });

  it('says the hello’s facts: the version, the mod’s targets and the plugins it uses', async () => {
    const project = { ...sampleProject(), targets: ['mc-99.0'], plugins: ['ruby.tools@^1.2.0'] };
    const made = controllerWith(fakeSession(project));
    await made.controller.loadName();
    await made.controller.invite();
    expect(made.helloes).toEqual([
      { app: '9.9.0', targets: ['mc-99.0'], plugins: [{ id: 'ruby.tools', version: '1.2.0' }] },
    ]);
  });

  it('takes the answer, shows the guest connecting, then asking with the words', async () => {
    const made = controllerWith();
    await made.controller.loadName();
    await made.controller.invite();
    await made.controller.answer('MSM-INVITE-1:wrong');
    expect(made.controller.view().error).toBe(
      'This is an invite code. Paste the answer code your friend sent back.',
    );
    await made.controller.answer(` ${ANSWER} `);
    expect(made.controller.view().invite).toBeNull();
    expect(made.controller.view().guests[0]?.stage).toBe('checking');
    act(() => made.host().set({ stage: 'asking', words: WORDS }));
    expect(made.controller.view().guests[0]).toMatchObject({ stage: 'asking', words: WORDS });
    made.controller.letIn('g1', 'look');
    act(() => made.host().set({ stage: 'in', can: 'look' }));
    expect(made.controller.view().status).toBe('Working together with Ben');
    expect(made.host().calls).toContain('let-in g1 look');
  });

  it('shows a guest’s big change for Allow, and a guest gone with the host’s words', async () => {
    const made = controllerWith();
    await made.controller.loadName();
    await made.controller.invite();
    await made.controller.answer(ANSWER);
    const guest = made.controller.view().guests[0] as HostGuestView;
    made.host().emit({ type: 'big-request', guest, change: 'c1', label: 'Go back' });
    const ask = made.controller.view().asks[0];
    expect(ask).toEqual({ guest: 'g1', name: 'Ben', change: 'c1', label: 'Go back' });
    made.controller.answerBig(ask as NonNullable<typeof ask>, true);
    expect(made.host().calls).toContain('allow g1 c1');
    expect(made.controller.view().asks).toEqual([]);
    made.host().list = [];
    made.host().emit({ type: 'gone', guest, reason: 'left', words: 'Ben has left.' });
    expect(made.controller.view().lines).toEqual(['Ben has left.']);
  });

  it('tells a guest who just joined where the host is (presence is sent only on a change)', async () => {
    const made = controllerWith();
    await made.controller.loadName();
    await made.controller.invite();
    const sent: unknown[] = [];
    const options = made.host().options as unknown as {
      onLocalPresence(send: (message: unknown) => void): () => void;
    };
    options.onLocalPresence((message) => sent.push(message));
    expect(sent).toHaveLength(1);
    await made.controller.answer(ANSWER);
    made.host().set({ stage: 'in' });
    made.host().emit({ type: 'joined', guest: made.host().list[0] as HostGuestView });
    expect(sent).toEqual([
      { type: 'presence', who: 'host', name: 'Ann', colour: expect.any(String) },
      { type: 'presence', who: 'host', name: 'Ann', colour: expect.any(String) },
    ]);
  });

  it('Stop sharing tells the runner, stops the session’s sharing and clears the line', async () => {
    const made = controllerWith();
    await made.controller.loadName();
    await made.controller.invite();
    await made.controller.stopSharing();
    expect(made.host().calls).toEqual(['invite', 'close', 'stop']);
    expect(made.session.calls).toEqual(['share host', 'stop-together']);
    expect(made.controller.view()).toMatchObject({ role: null, status: null, invite: null });
    expect(made.controller.view().name).toBe('Ann');
  });
});

describe('the guest', () => {
  async function joined() {
    const made = controllerWith(fakeSession(), fakePlatform('Ben'));
    await made.controller.loadName();
    await made.controller.join(INVITE);
    return made;
  }

  it('says why a pasted code is not an invite', async () => {
    const made = controllerWith(fakeSession(), fakePlatform('Ben'));
    await made.controller.loadName();
    await made.controller.join('nonsense');
    expect(made.controller.view()).toMatchObject({
      role: null,
      error: 'This code is not complete or has been changed. Copy all of it again.',
    });
  });

  it('shows the answer code, the words, the join and the line', async () => {
    const made = await joined();
    expect(made.helloes).toEqual([
      {
        app: '9.9.0',
        targets: ['mc-99.0', 'mc-98.0'],
        plugins: [
          { id: 'ruby.tools', version: '1.2.0' },
          { id: 'other.plugin', version: '0.1.0' },
        ],
      },
    ]);
    expect(made.controller.view()).toMatchObject({
      role: 'guest',
      stage: 'linking',
      answerCode: ANSWER,
      hostName: 'Ann',
    });
    made.guest().emit({ type: 'stage', stage: 'waiting' });
    made.guest().emit({ type: 'words', words: WORDS });
    expect(made.controller.view().words).toEqual(WORDS);
    made.guest().emit({ type: 'stage', stage: 'joining' });
    made.guest().emit({ type: 'progress', done: 5, total: 10 });
    expect(made.controller.view().progress).toEqual({ done: 5, total: 10 });
    made.guest().emit({ type: 'stage', stage: 'joined' });
    made.guest().emit({ type: 'joined', port: {} as TogetherSessionPort });
    expect(made.controller.view().status).toBe('Working together with Ann');
    const saved = savedWords('Ann', Date.UTC(2026, 11, 17, 14, 2));
    made.guest().emit({ type: 'say', words: saved });
    expect(made.controller.view().status).toBe(`Working together with Ann. ${saved}`);
  });

  it('opens the working folder as the guest’s copy, never by its path, and starts presence', async () => {
    const made = await joined();
    const options = made.guest().options as unknown as {
      openCopy(sessionId: string, options: unknown): Promise<unknown>;
    };
    const missingPlugin = (kind: string) => (kind === 'ruby:gem' ? 'ruby.tools' : undefined);
    await options.openCopy('b'.repeat(32), {
      role: 'guest',
      you: 'g1',
      name: 'Ben',
      hostName: 'Ann',
      missingPlugin,
    });
    expect(made.session.calls).toEqual([`open ${workingFolderKey('b'.repeat(32))}`, 'share guest']);
    const store = made.controller.view().presence;
    expect(store?.you).toBe('g1');
    expect(store?.readOnly('ruby:gem')).toBe('Get the ruby.tools plugin to change this.');
  });

  it('keeps presence that arrives before the copy opens, and shows it once it does', async () => {
    const made = await joined();
    const options = made.guest().options as unknown as {
      presence: { receive(from: string, message: unknown): void; left(person: string): void };
      openCopy(sessionId: string, options: unknown): Promise<unknown>;
    };
    options.presence.receive('host', {
      type: 'presence',
      who: 'host',
      name: 'Ann',
      colour: '#2f6f4e',
    });
    options.presence.receive('host', {
      type: 'presence',
      who: 'g2',
      name: 'Cy',
      colour: '#7b3fa0',
    });
    options.presence.left('g2');
    await options.openCopy('b'.repeat(32), { role: 'guest', you: 'g1', name: 'Ben' });
    expect(
      made.controller
        .view()
        .presence?.people()
        .map((person) => person.name),
    ).toEqual(['Ann']);
  });

  it('wires text holds: early holds kept, own holds sent, not-kept changes to the field', async () => {
    const made = await joined();
    const options = made.guest().options as unknown as {
      presence: { receive(from: string, message: unknown): void };
      holds: { receive(from: string, message: unknown): void };
      openCopy(sessionId: string, options: unknown): Promise<unknown>;
    };
    const start = { ns: 'demo', id: 'demo:start', kind: 'minecraft:function' };
    // Before the copy opens, not-kept words have no field: the panel says them.
    made.guest().emit({ type: 'not-kept', change: {} as never, words: 'Not kept.', putBack: true });
    expect(made.controller.view().lines).toEqual(['Not kept.']);
    options.presence.receive('host', {
      type: 'presence',
      who: 'host',
      name: 'Ann',
      colour: '#2f6f4e',
    });
    options.holds.receive('host', {
      type: 'hold',
      who: 'host',
      element: start,
      path: ['data', 'lines'],
    });
    await options.openCopy('b'.repeat(32), { role: 'guest', you: 'g1', name: 'Ben' });
    expect(made.controller.holds?.text('demo:start', 'minecraft:function', 'data/lines').by).toBe(
      'Ann',
    );
    const sent: unknown[] = [];
    (made.guest() as unknown as { sendHold(message: unknown): void }).sendHold = (message) =>
      sent.push(message);
    made.controller.holds?.text('demo:other', 'minecraft:function', 'data/lines').typing();
    expect(sent).toEqual([
      {
        type: 'hold',
        element: { ns: 'demo', id: 'demo:other', kind: 'minecraft:function' },
        path: ['data', 'lines'],
      },
    ]);
    // Undo's words with no field focused go to the panel.
    made
      .guest()
      .emit({ type: 'say', words: 'Ann has changed this since; undo would lose their change' });
    expect(made.controller.view().lines).toContain(
      'Ann has changed this since; undo would lose their change',
    );
    made.guest().emit({ type: 'ended', reason: 'stopped', words: 'Ann has stopped sharing' });
    expect(made.controller.holds).toBeNull();
  });

  it('Keep a copy… credits the host, saves the copy, has main copy it and opens it', async () => {
    const made = await joined();
    made.guest().port = {} as TogetherSessionPort;
    made.guest().emit({ type: 'ended', reason: 'stopped', words: 'Ann has stopped sharing' });
    expect(made.controller.view().ended).toEqual({ words: 'Ann has stopped sharing', keep: true });
    expect(await made.controller.keepCopy()).toBe(true);
    expect(made.session.calls).toEqual([
      `changeset ${KEEP_COPY_CREDIT_LABEL}`,
      'save',
      'open-path /kept/copy',
    ]);
    expect(made.platform.calls).toContain('keep-copy');
    expect(made.guest().calls).toEqual([`join ${INVITE}`, 'end']);
    const settings = made.session.lastSettings as Record<string, unknown>;
    const list = settings[SOURCE_SETTING] as unknown[];
    const read = readSourceRecord({ [SOURCE_SETTING]: list[list.length - 1] as never });
    expect(read.state).toBe('ok');
    expect(read.state === 'ok' && read.record.authors).toEqual(['Ann']);
    expect(made.controller.view()).toMatchObject({ role: null, ended: null });
  });

  it('Close after the end deletes the working folder and closes the copy', async () => {
    const made = await joined();
    made.guest().port = {} as TogetherSessionPort;
    made.guest().emit({ type: 'ended', reason: 'sent-out', words: 'Ann sent you out of the mod.' });
    await made.controller.closeEnded();
    expect(made.guest().calls).toEqual([`join ${INVITE}`, 'end']);
    expect(made.session.calls).toEqual(['close']);
    expect(made.controller.view()).toMatchObject({ role: null, ended: null, status: null });
  });

  it('offers no copy when the mod never reached this computer', async () => {
    const made = await joined();
    made.guest().emit({ type: 'ended', reason: 'turned-away', words: 'Ann did not let you in.' });
    expect(made.controller.view().ended).toEqual({ words: 'Ann did not let you in.', keep: false });
    expect(await made.controller.keepCopy()).toBe(false);
    // Closing leaves the person's own open mod alone: the copy never opened.
    await made.controller.closeEnded();
    expect(made.guest().calls).toEqual([`join ${INVITE}`, 'end']);
    expect(made.session.calls).toEqual([]);
  });
});

describe('Keep a copy’s credit', () => {
  it('is a record Pack settings reads, with the mod’s own licence when it names one', async () => {
    const project = sampleProject();
    project.namespaces[0]?.elements.push({
      formatVersion: 1,
      id: 'demo:mod',
      kind: 'msm:mod',
      data: { licence: 'MIT', version: '1.0.0' },
      meta: { createdAt: '2000-01-01T00:00:00.000Z' },
    });
    const record = await keptCopyRecord(project, 'Ann', '2026-12-17T14:02:00.000Z');
    expect(record).toMatchObject({
      name: 'Demo',
      authors: ['Ann'],
      version: '1.0.0',
      licence: { id: 'MIT' },
      broughtIn: '2026-12-17T14:02:00.000Z',
    });
    expect(record.sha512).toMatch(/^[0-9a-f]{128}$/);
  });

  it('is kept under the shared-mod kind, read by Credit, the licence lines and Publish', async () => {
    // ADR 0163 D8, ADR 0162 F12 (B1497): no licence named, so every reader has something to say.
    const project = sampleProject();
    project.name = 'Ruby Tools';
    const record = await keptCopyRecord(project, 'Ann', '2026-12-17T14:02:00.000Z');
    expect(record.kind).toBe('shared-mod');
    // The host's shown name, the mod's name and the time; no address of any kind.
    expect(Object.keys(record).sort()).toEqual(
      ['authors', 'broughtIn', 'fileName', 'kind', 'licence', 'name', 'sha512'].sort(),
    );
    expect(record.link).toBeUndefined();
    const settings = { [SOURCE_SETTING]: [sourceRecordJson(record)] } as Record<string, Json>;
    expect(readSourceRecord({ [SOURCE_SETTING]: sourceRecordJson(record) })).toEqual({
      state: 'ok',
      record,
    });
    // Credit lists it; the licence lines and Publish's check name it with Ann.
    expect(sourceRecordsIn(settings)).toEqual([record]);
    expect(licenceShareLines({ settings })).toEqual([
      expect.stringContaining('This mod holds files from Ruby Tools by Ann'),
    ]);
    const checks = licenceChecks({ settings });
    expect(checks).toHaveLength(1);
    expect(checks[0]).toMatchObject({
      level: 'blocks',
      confirm: 'I have Ann’s permission to share this',
    });
  });
});

describe('the panel', () => {
  function renderPanel(made = controllerWith(), start: 'share' | 'join' = 'share') {
    const onStatus = vi.fn();
    const copy = vi.fn(async () => undefined);
    render(
      <TogetherPanel
        session={made.session}
        bridge={{ app: { info: vi.fn() } } as never}
        open
        start={start}
        onOpenChange={vi.fn()}
        onStatus={onStatus}
        controller={made.controller}
        copy={copy}
      />,
    );
    return { ...made, onStatus, copy };
  }

  it('lets the host invite, copy the code and paste the answer, all by keyboard', async () => {
    const user = userEvent.setup();
    const made = renderPanel();
    await waitFor(() =>
      expect(screen.getByTestId<HTMLInputElement>('together-name').value).toBe('Ann'),
    );
    screen.getByTestId('together-name').focus();
    await user.tab();
    expect(document.activeElement).toBe(screen.getByTestId('together-invite'));
    await user.keyboard('{Enter}');
    await screen.findByTestId('together-invite-code');
    expect(screen.getByTestId<HTMLTextAreaElement>('together-invite-code').value).toBe(INVITE);
    await user.click(screen.getByTestId('together-invite-code-copy'));
    expect(made.copy).toHaveBeenCalledWith(INVITE);
    expect(await screen.findByText(TOGETHER_WORDS.copied)).toBeTruthy();
    await user.type(screen.getByTestId('together-answer'), ANSWER);
    await user.click(screen.getByTestId('together-answer-submit'));
    expect(await screen.findByTestId('together-guest-g1-connecting')).toBeTruthy();
    expect(made.onStatus).toHaveBeenLastCalledWith('Working together: nobody has joined yet');
  });

  it('shows the words with Let them in and No, then the guest’s row', async () => {
    const user = userEvent.setup();
    const made = renderPanel();
    await act(async () => {
      await made.controller.loadName();
      await made.controller.invite();
      await made.controller.answer(ANSWER);
    });
    act(() => made.host().set({ stage: 'asking', words: WORDS }));
    expect(screen.getByTestId('together-guest-g1-asking').textContent).toBe(
      'Ben wants to join with these words:',
    );
    expect(screen.getByTestId('together-guest-g1-words').textContent).toBe(
      'river, lantern, copper',
    );
    await user.click(screen.getByTestId('together-guest-g1-look'));
    await user.click(screen.getByTestId('together-guest-g1-let-in'));
    expect(made.host().calls).toContain('let-in g1 look');
    act(() => made.host().set({ stage: 'in', can: 'look' }));
    expect(screen.getByTestId<HTMLInputElement>('together-guest-g1-look').checked).toBe(true);
    await user.click(screen.getByTestId('together-guest-g1-change'));
    expect(made.host().calls).toContain('can g1 change');
    await user.click(screen.getByTestId('together-guest-g1-send-out'));
    expect(made.host().calls).toContain('send-out g1');
    expect(screen.getByTestId('who-is-here')).toBeTruthy();
    await user.click(screen.getByTestId('together-stop'));
    await waitFor(() => expect(made.host().calls).toContain('stop'));
  });

  it('No turns a guest away', async () => {
    const made = renderPanel();
    await act(async () => {
      await made.controller.loadName();
      await made.controller.invite();
      await made.controller.answer(ANSWER);
    });
    act(() => made.host().set({ stage: 'asking', words: WORDS }));
    fireEvent.click(screen.getByTestId('together-guest-g1-no'));
    expect(made.host().calls).toContain('no g1');
  });

  it('walks a guest from the invite to the same words, then Leave and Try again', async () => {
    const user = userEvent.setup();
    const made = renderPanel(controllerWith(fakeSession(), fakePlatform('Ben')), 'join');
    await waitFor(() =>
      expect(screen.getByTestId<HTMLInputElement>('together-join-name').value).toBe('Ben'),
    );
    await user.type(screen.getByTestId('together-join-code'), INVITE);
    await user.click(screen.getByTestId('together-join-code-submit'));
    expect((await screen.findByTestId<HTMLTextAreaElement>('together-answer-code')).value).toBe(
      ANSWER,
    );
    expect(screen.getByText('Send this answer code back to Ann.')).toBeTruthy();
    act(() => {
      made.guest().emit({ type: 'stage', stage: 'waiting' });
      made.guest().emit({ type: 'words', words: WORDS });
    });
    expect(screen.getByTestId('together-join-words').textContent).toBe('river, lantern, copper');
    act(() => {
      made.guest().emit({ type: 'stage', stage: 'joined' });
      made.guest().emit({ type: 'joined', port: {} as TogetherSessionPort });
      made.guest().emit({ type: 'stage', stage: 'dropped' });
    });
    await user.click(screen.getByTestId('together-try-again'));
    expect(made.guest().calls).toContain('try-again');
    await user.click(screen.getByTestId('together-leave'));
    expect(made.guest().calls).toContain('leave keep');
  });

  it('shows "Ann has stopped sharing" with Keep a copy… and Close', async () => {
    const user = userEvent.setup();
    const made = renderPanel(controllerWith(fakeSession(), fakePlatform('Ben')), 'join');
    await act(async () => {
      await made.controller.loadName();
      await made.controller.join(INVITE);
    });
    act(() => {
      made.guest().port = {} as TogetherSessionPort;
      made.guest().emit({ type: 'ended', reason: 'stopped', words: 'Ann has stopped sharing' });
    });
    expect(screen.getByTestId('together-ended-words').textContent).toBe('Ann has stopped sharing');
    expect(screen.getByTestId('together-keep-copy').textContent).toBe(TOGETHER_WORDS.keepCopy);
    await user.click(screen.getByTestId('together-ended-close'));
    await waitFor(() => expect(made.guest().calls).toEqual([`join ${INVITE}`, 'end']));
    expect(screen.queryByTestId('together-ended')).toBeNull();
  });
});

describe('the doors', () => {
  it('the toolbar’s button opens the panel and shows as pressed while working together', () => {
    const onWorkTogether = vi.fn();
    const props = {
      hasProject: true,
      canUndo: false,
      canRedo: false,
      undoLabel: undefined,
      redoLabel: undefined,
      saveDisabledReason: null,
      canAddElement: true,
      onNew: vi.fn(),
      onOpen: vi.fn(),
      onSave: vi.fn(),
      onUndo: vi.fn(),
      onRedo: vi.fn(),
      onAddElement: vi.fn(),
    };
    const wrap = (node: ReactNode) => <Tooltip.Provider>{node}</Tooltip.Provider>;
    const { rerender } = render(wrap(<Toolbar {...props} onWorkTogether={onWorkTogether} />));
    fireEvent.click(screen.getByTestId('toolbar-together'));
    expect(onWorkTogether).toHaveBeenCalled();
    expect(screen.getByTestId('toolbar-together').getAttribute('aria-pressed')).toBe('false');
    rerender(wrap(<Toolbar {...props} onWorkTogether={onWorkTogether} together />));
    expect(screen.getByTestId('toolbar-together').getAttribute('aria-pressed')).toBe('true');
    rerender(wrap(<Toolbar {...props} />));
    expect(screen.queryByTestId('toolbar-together')).toBeNull();
  });

  it('the status bar shows the line, and nothing when not working together', () => {
    const snapshot = { project: sampleProject(), problems: [], dirty: false } as never;
    const { rerender } = render(<StatusBar snapshot={snapshot} />);
    expect(screen.queryByTestId('status-together')).toBeNull();
    rerender(<StatusBar snapshot={snapshot} together="Working together with Ann and Ben" />);
    expect(screen.getByTestId('status-together').textContent).toBe(
      'Working together with Ann and Ben',
    );
  });

  it('File has Work together… and Join a mod…, sent as menu commands the window knows', () => {
    const menu = readFileSync(join(__dirname, '../../src/main/menu.ts'), 'utf8');
    expect(menu).toContain("{ label: 'Work together…', click: () => send('workTogether') }");
    expect(menu).toContain("{ label: 'Join a mod…', click: () => send('joinMod') }");
    expect(isMenuCommand('workTogether') && isMenuCommand('joinMod')).toBe(true);
  });
});
