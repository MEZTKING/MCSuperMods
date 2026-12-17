/**
 * The host and guest runners of working together (ADR 0162, brief B1479): two real sessions over
 * made-up mods in memory, joined by an in-memory link that carries every message as JSON and
 * every chunk as a copy, in order, a task later (no network, no ICE server, E11). Joining a
 * 300-element mod with 20 MB of generated pictures, a change each way, a clash, a guest who only
 * looks, a big change held for **Allow**, a malformed and an oversized change, a dropped link and
 * **Try again**, another version, a missing plugin's things, the mod's own files only, a guest's
 * Save, presence relayed, leaving and stopping.
 */

import { createHash } from 'node:crypto';
import {
  createMemoryFileSystem,
  type Json,
  type MemoryFileSystem,
  type Project,
  type ResourceLocation,
} from '@msm/core';
import { isSharedFile as inPoint } from '@msm/core/together';
import { placeholderPng } from '@msm/plugin-library';
import { afterEach, describe, expect, it } from 'vitest';
import type { ProjectSession } from '../../src/renderer/src/session/project-session';
import {
  type GuestEvent,
  type GuestPlatform,
  GuestRunner,
} from '../../src/renderer/src/session/together/guest';
import {
  type HostEvent,
  HostRunner,
  sentOutInvalidWords,
} from '../../src/renderer/src/session/together/host';
import type {
  LinkEvent,
  LinkState,
  TogetherLink,
} from '../../src/renderer/src/session/together/link/link';
import type { HelloFacts } from '../../src/renderer/src/session/together/transfer';
import { newSession } from '../session-fixture';

const FN = 'minecraft:function';
const APP = '9.9.0';
const HELLO: HelloFacts = { app: APP, targets: [], plugins: [] };

const sha = (bytes: Uint8Array) => createHash('sha256').update(bytes).digest('hex');

const lines = (project: Project, id: string): Json | undefined =>
  project.namespaces.flatMap((namespace) => namespace.elements).find((element) => element.id === id)
    ?.data as Json | undefined;

const ids = (project: Project) =>
  project.namespaces.flatMap((namespace) => namespace.elements.map((element) => element.id)).sort();

/** A seeded source of bytes, so the pictures are the same each run. */
function noise(seed: number, size: number): Uint8Array {
  const out = new Uint8Array(size);
  let state = seed >>> 0 || 1;
  for (let index = 0; index < size; index++) {
    state ^= state << 13;
    state ^= state >>> 17;
    state ^= state << 5;
    out[index] = state & 0xff;
  }
  return out;
}

/** A PNG made of a generated placeholder with seeded bytes after its end, `size` bytes long. */
function picture(seed: number, size: number): Uint8Array {
  const head = placeholderPng('gem');
  const out = new Uint8Array(size);
  out.set(head, 0);
  out.set(noise(seed, size - head.length), head.length);
  return out;
}

// The in-memory link ----------------------------------------------------------------------

/** One end of an in-memory link: JSON messages and copied bytes, in order, a task later. */
class MemoryLink implements TogetherLink {
  readonly role: 'host' | 'guest';
  readonly otherName: string;
  readonly path = { stun: false, relay: false, relayOnly: false };
  readonly words = ['river', 'lantern', 'copper'] as const;
  state: LinkState = 'open';
  other!: MemoryLink;
  /** Every message this end received, as sent. */
  readonly received: unknown[] = [];
  readonly #listeners = new Set<(event: LinkEvent) => void>();
  readonly #queue: LinkEvent[] = [];
  #scheduled = false;

  constructor(role: 'host' | 'guest', otherName: string) {
    this.role = role;
    this.otherName = otherName;
  }

  on(listener: (event: LinkEvent) => void): () => void {
    this.#listeners.add(listener);
    return () => this.#listeners.delete(listener);
  }

  async send(message: unknown): Promise<void> {
    if (this.state !== 'open') throw new Error('not open');
    this.other.deliver({ type: 'message', message: JSON.parse(JSON.stringify(message)) });
  }

  async sendBytes(head: unknown, bytes: Uint8Array): Promise<void> {
    if (this.state !== 'open') throw new Error('not open');
    this.other.deliver({
      type: 'bytes',
      head: JSON.parse(JSON.stringify(head)),
      bytes: new Uint8Array(bytes),
    });
  }

  tryAgain(): void {
    restart(this);
  }

  close(): void {
    if (this.state === 'closed') return;
    this.state = 'closed';
    this.emit({ type: 'close' });
    if (this.other.state !== 'closed') {
      this.other.state = 'closed';
      this.other.deliver({ type: 'close', failure: 'closed-by-other' });
    }
  }

  deliver(event: LinkEvent): void {
    if (event.type === 'message') this.received.push(event.message);
    this.#queue.push(event);
    if (this.#scheduled) return;
    this.#scheduled = true;
    setTimeout(() => {
      this.#scheduled = false;
      for (const next of this.#queue.splice(0)) this.emit(next);
    }, 0);
  }

  emit(event: LinkEvent): void {
    for (const listener of [...this.#listeners]) listener(event);
  }
}

function linked(hostName: string, guestName: string): [MemoryLink, MemoryLink] {
  const host = new MemoryLink('host', guestName);
  const guest = new MemoryLink('guest', hostName);
  host.other = guest;
  guest.other = host;
  return [host, guest];
}

function drop(link: MemoryLink): void {
  for (const end of [link, link.other]) {
    end.state = 'dropped';
    end.emit({ type: 'drop' });
  }
}

function restart(link: MemoryLink): void {
  for (const end of [link, link.other]) {
    if (end.state !== 'dropped') continue;
    end.state = 'open';
    end.emit({ type: 'restart' });
  }
}

// Main's half for the guest, over the guest's memory file system ---------------------------

function fakeTogether(fs: MemoryFileSystem) {
  const calls = { ended: [] as string[], written: [] as string[] };
  const receives = new Map<string, { path: string; sha256: string; parts: Uint8Array[] }>();
  let handles = 0;
  const platform: GuestPlatform = {
    begin: async () => ({ sessionId: 'a'.repeat(32) }),
    link: async () => ({ ok: true, config: { iceServers: [], iceTransportPolicy: 'all' } }),
    end: async ({ sessionId }) => {
      calls.ended.push(sessionId);
    },
    folderCreate: async () => ({ ok: true }),
    folderWrite: async ({ path, data }) => {
      if (!inPoint(path) || path.startsWith('assets/')) {
        return { ok: false, code: 'bad-path', message: 'Not a file of a mod.' };
      }
      if (path.includes('/')) await fs.mkdirp(path.slice(0, path.lastIndexOf('/')));
      await fs.writeFile(path, data);
      calls.written.push(path);
      return { ok: true };
    },
    bytesBegin: async ({ path, sha256 }) => {
      const handle = String(++handles).padStart(24, '0');
      receives.set(handle, { path, sha256, parts: [] });
      return { ok: true, handle };
    },
    bytesChunk: async ({ handle, data }) => {
      receives.get(handle)?.parts.push(new Uint8Array(data));
      return { ok: true };
    },
    bytesEnd: async ({ handle }) => {
      const receive = receives.get(handle);
      receives.delete(handle);
      if (receive === undefined) return { ok: false, code: 'failed', message: 'No receive.' };
      const all = Buffer.concat(receive.parts);
      if (sha(all) !== receive.sha256) return { ok: false, code: 'hash', message: 'No match.' };
      await fs.mkdirp(receive.path.slice(0, receive.path.lastIndexOf('/')));
      await fs.writeFile(receive.path, new Uint8Array(all));
      calls.written.push(receive.path);
      return { ok: true, path: receive.path };
    },
    bytesAbort: async ({ handle }) => {
      receives.delete(handle);
    },
  };
  return { platform, calls };
}

// The two people --------------------------------------------------------------------------

const stops: (() => Promise<void>)[] = [];
afterEach(async () => {
  for (const stop of stops.splice(0)) await stop();
});

interface Setup {
  elements?: number;
  pictures?: number;
  pictureBytes?: number;
  guestHello?: HelloFacts;
  hostHello?: HelloFacts;
  knownKind?: (kind: string) => boolean;
  guestName?: string;
  beforeShare?: (session: ProjectSession, fs: MemoryFileSystem) => Promise<void>;
}

async function hostWith(setup: Setup) {
  const fs = createMemoryFileSystem();
  const { session } = newSession(fs);
  await session.newProject();
  for (let index = 0; index < (setup.elements ?? 8); index++) {
    session.addElement({
      id: `demo:fn_${index}` as ResourceLocation,
      kind: FN,
      data: { lines: [`say ${index}`] },
    });
  }
  const pictures = setup.pictures ?? 2;
  if (pictures > 0) {
    const files = Array.from({ length: pictures }, (_, index) => ({
      name: `p${index}.png`,
      data: picture(index + 1, setup.pictureBytes ?? 4096),
    }));
    const imported = await session.importAssets('demo', files, 'textures/item');
    expect(imported.rejected).toEqual([]);
  }
  await setup.beforeShare?.(session, fs);
  await session.save();
  const port = await session.shareTogether({ role: 'host', you: 'host', name: 'Ann' });
  const events: HostEvent[] = [];
  const presence: [string, unknown][] = [];
  const local: { send?: (message: unknown) => void } = {};
  const runner = new HostRunner({
    port,
    name: 'Ann',
    hello: setup.hostHello ?? HELLO,
    save: () => session.save(),
    presence: { receive: (from, message) => presence.push([from, message]), left: () => {} },
    onLocalPresence: (send) => {
      local.send = send;
      return () => {
        delete local.send;
      };
    },
  });
  runner.on((event) => events.push(event));
  stops.push(() => runner.stop());
  return { fs, session, port, runner, events, presence, local };
}

async function guestWith(setup: Setup) {
  const fs = createMemoryFileSystem();
  const { session } = newSession(fs);
  const together = fakeTogether(fs);
  const events: GuestEvent[] = [];
  const presence: [string, unknown][] = [];
  const holds: [string, unknown][] = [];
  const local: { send?: (message: unknown) => void } = {};
  const runner = new GuestRunner({
    name: setup.guestName ?? 'Ben',
    hello: setup.guestHello ?? HELLO,
    platform: together.platform,
    openCopy: async (_sessionId, options) => {
      const opened = await session.openPath('/together/session/project');
      if (!opened.ok) throw new Error('reason' in opened ? opened.reason : 'not opened');
      return session.shareTogether(options);
    },
    ...(setup.knownKind === undefined ? {} : { knownKind: setup.knownKind }),
    presence: { receive: (from, message) => presence.push([from, message]), left: () => {} },
    holds: { receive: (from, message) => holds.push([from, message]), left: () => {} },
    onLocalPresence: (send) => {
      local.send = send;
      return () => {
        delete local.send;
      };
    },
  });
  runner.on((event) => events.push(event));
  return { fs, session, runner, events, together, presence, holds, local };
}

/** Waits (real time) until `done()` holds. */
async function until(done: () => boolean, limitMs = 30_000): Promise<number> {
  const start = performance.now();
  while (!done()) {
    if (performance.now() - start > limitMs) throw new Error('Timed out.');
    await new Promise((resolve) => setTimeout(resolve, 1));
  }
  return performance.now() - start;
}

/** A host and a guest joined: the words checked and the guest let in. */
async function joined(setup: Setup = {}, can: 'change' | 'look' = 'change') {
  const host = await hostWith(setup);
  const guest = await guestWith(setup);
  const [hostLink, guestLink] = linked('Ann', 'Ben');
  const start = performance.now();
  guest.runner.attach(guestLink, 'Ann');
  const view = host.runner.addGuest(hostLink);
  await until(() => host.events.some((event) => event.type === 'asking'));
  host.runner.letIn(view.id, can);
  await until(
    () => guest.runner.stage === 'joined' || guest.events.some((event) => event.type === 'ended'),
    60_000,
  );
  const joinMs = performance.now() - start;
  if (guest.runner.stage !== 'joined') {
    throw new Error(
      `Not joined: ${JSON.stringify(guest.events.filter((event) => event.type !== 'progress'))}`,
    );
  }
  stops.push(async () => {
    await guest.runner.leave();
  });
  return { host, guest, hostLink, guestLink, id: view.id, joinMs };
}

/** Both copies hold the same things with the same data. */
function sameMod(a: ProjectSession, b: ProjectSession): void {
  const left = a.snapshot.project as Project;
  const right = b.snapshot.project as Project;
  expect(ids(right)).toEqual(ids(left));
  for (const id of ids(left)) expect(lines(right, id)).toEqual(lines(left, id));
}

const portOf = (session: ProjectSession) => {
  const port = session.together;
  if (port === null) throw new Error('not shared');
  return port;
};

describe('the host and guest runners (ADR 0162, B1479)', () => {
  it('joins a 300-element mod with 20 MB of pictures within 30 s, its own files only', async () => {
    const { host, guest, joinMs } = await joined({
      elements: 300,
      pictures: 40,
      pictureBytes: 512 * 1024,
      beforeShare: async (_session, fs) => {
        await fs.mkdirp('.msm/undo');
        await fs.writeFile('.msm/undo/secret', new Uint8Array([1, 2, 3]));
        await fs.mkdirp('original');
        await fs.writeFile('original/brought-in.jar', new Uint8Array([4, 5, 6]));
      },
    });
    console.log(`B1479 join: 300 elements, 20 MB of pictures in ${Math.round(joinMs)} ms`);
    expect(joinMs).toBeLessThan(30_000);
    sameMod(host.session, guest.session);
    // The pictures arrived byte for byte.
    for (let index = 0; index < 40; index += 13) {
      const path = `assets/demo/textures/item/p${index}.png`;
      expect(sha(await guest.fs.readFile(path))).toBe(sha(await host.fs.readFile(path)));
    }
    // Only the mod's own files travelled.
    const files = guest.together.calls.written;
    expect(files.length).toBeGreaterThan(300);
    expect(files.every((path) => inPoint(path))).toBe(true);
    expect(await guest.fs.exists('original/brought-in.jar')).toBe(false);
    expect(await guest.fs.exists('.msm/undo/secret')).toBe(false);
  }, 120_000);

  it('carries a change each way within 300 ms', async () => {
    const { host, guest } = await joined();
    let start = performance.now();
    host.session.setElementData('demo:fn_1' as ResourceLocation, { lines: ['say ann'] });
    await until(() =>
      JSON.stringify(lines(portOf(guest.session).state(), 'demo:fn_1')).includes('ann'),
    );
    const hostToGuest = performance.now() - start;
    start = performance.now();
    guest.session.setElementData('demo:fn_2' as ResourceLocation, { lines: ['say ben'] });
    await until(() =>
      JSON.stringify(lines(portOf(host.session).state(), 'demo:fn_2')).includes('ben'),
    );
    const guestToHost = performance.now() - start;
    console.log(
      `B1479 changes: host to guest ${hostToGuest.toFixed(1)} ms, guest to host ${guestToHost.toFixed(1)} ms`,
    );
    expect(hostToGuest).toBeLessThan(300);
    expect(guestToHost).toBeLessThan(300);
    // The guest's change is answered; nothing waits.
    await until(() => guest.runner.unanswered === 0);
    sameMod(host.session, guest.session);
    // And the guest's own undo goes back as a change too.
    expect(guest.session.undo()).toBe(true);
    await until(() =>
      JSON.stringify(lines(portOf(host.session).state(), 'demo:fn_2')).includes('say 2'),
    );
  });

  it('settles a clash for the host, with the guest told and Put mine back', async () => {
    const { host, guest } = await joined();
    host.session.setElementData('demo:fn_3' as ResourceLocation, { lines: ['say ann'] });
    guest.session.setElementData('demo:fn_3' as ResourceLocation, { lines: ['say ben'] });
    await until(() => guest.events.some((event) => event.type === 'not-kept'));
    await until(() => guest.runner.unanswered === 0);
    const notKept = guest.events.find((event) => event.type === 'not-kept');
    expect(notKept?.type === 'not-kept' && notKept.words).toBe(
      'Ann changed this at the same moment; your change was not kept',
    );
    expect(lines(portOf(guest.session).state(), 'demo:fn_3')).toEqual({ lines: ['say ann'] });
    expect(lines(portOf(host.session).state(), 'demo:fn_3')).toEqual({ lines: ['say ann'] });
    // Put mine back sends it again on the newest version, and it is kept.
    if (notKept?.type !== 'not-kept') throw new Error('no clash');
    expect(notKept.putBack).toBe(true);
    expect(guest.runner.putBack(notKept.change)).toBe(true);
    await until(() =>
      JSON.stringify(lines(portOf(host.session).state(), 'demo:fn_3')).includes('ben'),
    );
    await until(() => guest.runner.unanswered === 0);
    sameMod(host.session, guest.session);
  });

  it("brings a guest's new picture to the host's folder, byte for byte (B1483)", async () => {
    const { host, guest } = await joined();
    const bytes = picture(99, 2048);
    const imported = await guest.session.importAssets(
      'demo',
      [{ name: 'ruby.png', data: bytes }],
      'textures/item',
    );
    expect(imported.rejected).toEqual([]);
    const path = 'assets/demo/textures/item/ruby.png';
    await until(() => guest.runner.unanswered === 0);
    // The host writes it as the remote change's effect, a moment after ordering it.
    for (let tries = 0; tries < 500 && !(await host.fs.exists(path)); tries++) {
      await new Promise((resolve) => setTimeout(resolve, 2));
    }
    expect(sha(await host.fs.readFile(path))).toBe(sha(bytes));
    expect(sha(await guest.fs.readFile(path))).toBe(sha(bytes));
  });

  it('refuses a guest who only looks, in their session and on the host', async () => {
    const { host, guest, guestLink } = await joined({}, 'look');
    guest.session.setElementData('demo:fn_4' as ResourceLocation, { lines: ['say ben'] });
    expect(lines(portOf(guest.session).state(), 'demo:fn_4')).toEqual({ lines: ['say 4'] });
    // A change sent anyway (a copy that ignores the window) is refused by the host.
    await guestLink.send({
      type: 'change',
      id: 'g1-99',
      author: 'g1',
      base: host.runner.version,
      label: 'Sneaky',
      ops: [
        {
          op: 'el-set',
          key: { ns: 'demo', id: 'demo:fn_4', kind: FN },
          path: ['data', 'lines'],
          value: ['say sneaky'],
        },
      ],
      assets: [],
    });
    await until(() =>
      guestLink.received.some(
        (message) => (message as { type: string; reason?: string }).reason === 'look-only',
      ),
    );
    expect(lines(portOf(host.session).state(), 'demo:fn_4')).toEqual({ lines: ['say 4'] });
    // The host lets them change things after all.
    host.runner.setCan('g1', 'change');
    await until(() => guest.runner.can === 'change');
    guest.session.setElementData('demo:fn_4' as ResourceLocation, { lines: ['say ben'] });
    await until(() =>
      JSON.stringify(lines(portOf(host.session).state(), 'demo:fn_4')).includes('ben'),
    );
  });

  it("holds a guest's big change until the host allows it", async () => {
    const { host, guest, id } = await joined();
    guest.session.renameElement(
      'demo:fn_5' as ResourceLocation,
      'demo:fn_five' as ResourceLocation,
    );
    const request = await (async () => {
      await until(() => host.events.some((event) => event.type === 'big-request'));
      return host.events.find((event) => event.type === 'big-request');
    })();
    if (request?.type !== 'big-request') throw new Error('no request');
    expect(request.guest.id).toBe(id);
    // Held: nothing reached the host yet.
    expect(ids(portOf(host.session).state())).toContain('demo:fn_5');
    host.runner.allow(id, request.change);
    await until(() => ids(portOf(host.session).state()).includes('demo:fn_five'));
    await until(() => guest.runner.unanswered === 0);
    sameMod(host.session, guest.session);
  });

  it('sends out a guest whose change cannot be read, or is too big', async () => {
    for (const bad of [
      { type: 'change', id: 'g1-1', author: 'g1', base: 0, label: '', ops: [], assets: [] },
      {
        type: 'change',
        id: 'g1-2',
        author: 'g1',
        base: 0,
        label: 'Huge',
        ops: Array.from({ length: 20_001 }, (_, index) => ({
          op: 'asset-remove',
          ns: 'demo',
          path: `textures/x${index}.png`,
        })),
        assets: [],
      },
    ]) {
      const { host, guest, guestLink } = await joined();
      await guestLink.send(bad);
      await until(() => host.events.some((event) => event.type === 'gone'));
      const gone = host.events.find((event) => event.type === 'gone');
      expect(gone?.type === 'gone' && gone.reason).toBe('invalid');
      expect(gone?.type === 'gone' && gone.words).toBe(sentOutInvalidWords('Ben'));
      await until(() => guest.runner.stage === 'ended');
      expect(guest.runner.ended).toBe('broken');
    }
  });

  it('keeps changes made while the link is down and checks them after Try again', async () => {
    const { host, guest, guestLink } = await joined();
    drop(guestLink);
    await until(() => guest.runner.stage === 'dropped');
    guest.session.setElementData('demo:fn_5' as ResourceLocation, { lines: ['say ben 5'] });
    guest.session.setElementData('demo:fn_7' as ResourceLocation, { lines: ['say ben 7'] });
    host.session.setElementData('demo:fn_5' as ResourceLocation, { lines: ['say ann 5'] });
    await new Promise((resolve) => setTimeout(resolve, 50));
    expect(guest.runner.unanswered).toBe(2);
    guest.runner.tryAgain();
    await until(() => guest.runner.stage === 'joined' && guest.runner.unanswered === 0);
    await until(() =>
      JSON.stringify(lines(portOf(host.session).state(), 'demo:fn_7')).includes('ben'),
    );
    expect(lines(portOf(host.session).state(), 'demo:fn_5')).toEqual({ lines: ['say ann 5'] });
    expect(lines(portOf(guest.session).state(), 'demo:fn_5')).toEqual({ lines: ['say ann 5'] });
    expect(guest.events.some((event) => event.type === 'not-kept')).toBe(true);
    sameMod(host.session, guest.session);
  });

  it('stops a guest with another version, in words on both sides', async () => {
    const host = await hostWith({});
    const guest = await guestWith({ guestHello: { ...HELLO, app: '9.8.0' } });
    const [hostLink, guestLink] = linked('Ann', 'Ben');
    guest.runner.attach(guestLink, 'Ann');
    host.runner.addGuest(hostLink);
    await until(() => guest.runner.stage === 'ended');
    const ended = guest.events.find((event) => event.type === 'ended');
    expect(ended?.type === 'ended' && ended.words).toBe(
      'Ann has MCSuperMods 9.9.0; you have 9.8.0. Update to join.',
    );
    await until(() => host.events.some((event) => event.type === 'gone'));
    const gone = host.events.find((event) => event.type === 'gone');
    expect(gone?.type === 'gone' && gone.reason).toBe('version');
    expect(host.events.some((event) => event.type === 'asking')).toBe(false);
  });

  it("makes a missing plugin's things read-only for the guest", async () => {
    const { host, guest } = await joined({
      hostHello: { ...HELLO, plugins: [{ id: 'ruby-tools', version: '1.0.0' }] },
      knownKind: (kind) => kind !== FN,
    });
    const asking = host.events.find((event) => event.type === 'asking');
    expect(asking?.type === 'asking' && asking.guest.missingPlugins).toEqual(['ruby-tools']);
    const said: string[] = [];
    portOf(guest.session).onWords((words) => said.push(words));
    guest.session.setElementData('demo:fn_6' as ResourceLocation, { lines: ['say ben'] });
    expect(lines(portOf(guest.session).state(), 'demo:fn_6')).toEqual({ lines: ['say 6'] });
    expect(said).toContain('Get the ruby-tools plugin to change this.');
  });

  it("answers a guest's Save with the host's time, and relays presence", async () => {
    const { host, guest } = await joined();
    guest.session.setElementData('demo:fn_1' as ResourceLocation, { lines: ['say saved'] });
    // Saved at once: the request goes after the change, so the host's save holds it.
    await guest.session.save();
    await until(() =>
      guest.events.some(
        (event) => event.type === 'say' && event.words.startsWith("Saved on Ann's"),
      ),
    );
    await until(() => host.session.snapshot.dirty === false, 2_000);
    // Presence: each side's own goes to the other's store, with the sender's id and nothing else.
    const open = { ns: 'demo', id: 'demo:fn_1', kind: FN };
    guest.local.send?.({ name: 'Ben', colour: '#336699', element: open, section: 'Lines' });
    await until(() => host.presence.length > 0);
    expect(host.presence[0]).toEqual([
      'g1',
      {
        type: 'presence',
        who: 'g1',
        name: 'Ben',
        colour: '#336699',
        element: open,
        section: 'Lines',
      },
    ]);
    host.local.send?.({ name: 'Ann', colour: '#993366', element: open });
    await until(() => guest.presence.length > 0);
    expect(guest.presence[0]?.[0]).toBe('host');
    // Something about a computer is not a presence message: it never leaves.
    guest.local.send?.({ name: 'Ben', colour: '#336699', path: 'C:/Users/ben' });
    await new Promise((resolve) => setTimeout(resolve, 20));
    expect(host.presence).toHaveLength(1);
  });

  it('shows a guest who joins later the others at once, and nothing before Let them in', async () => {
    const { host, guest } = await joined();
    // Ben holds a text and has a function open, then stays still.
    const open = { ns: 'demo', id: 'demo:fn_1', kind: FN };
    guest.runner.sendHold({ type: 'hold', element: open, path: ['data', 'lines'] });
    guest.local.send?.({ name: 'Ben', colour: '#336699', element: open, section: 'Lines' });
    await until(() => host.presence.length > 0);

    // Cleo joins third (B1497, ADR 0162 F4): before Let them in she hears only the hello.
    const third = await guestWith({ guestName: 'Cleo' });
    const [hostLink, guestLink] = linked('Ann', 'Cleo');
    third.runner.attach(guestLink, 'Ann');
    const view = host.runner.addGuest(hostLink);
    await until(() =>
      host.events.some((event) => event.type === 'asking' && event.guest.id === view.id),
    );
    await new Promise((resolve) => setTimeout(resolve, 20));
    expect(guestLink.received.map((message) => (message as { type: string }).type)).toEqual([
      'hello',
    ]);
    expect(third.presence).toEqual([]);

    // Let in: Ben's presence and his hold reach her at once, with nobody moving.
    host.runner.letIn(view.id);
    await until(() => third.runner.stage === 'joined');
    await until(() => third.presence.length > 0 && third.holds.length > 0, 2_000);
    expect(third.presence).toEqual([
      [
        'g1',
        {
          type: 'presence',
          who: 'g1',
          name: 'Ben',
          colour: '#336699',
          element: open,
          section: 'Lines',
        },
      ],
    ]);
    expect(third.holds).toEqual([
      ['g1', { type: 'hold', who: 'g1', element: open, path: ['data', 'lines'] }],
    ]);
    // A text let go is not sent to the next one in; Cleo's own state never comes back to her.
    guest.runner.sendHold({ type: 'release', element: open, path: ['data', 'lines'] });
    await until(() => third.holds.length > 1);
    expect(guestLink.received.filter((m) => (m as { who?: string }).who === view.id)).toEqual([]);
    await third.runner.leave();
  });

  it('ends the guest with words when the host stops, and deletes the folder on leaving', async () => {
    const { host, guest } = await joined();
    await host.runner.stop();
    await until(() => guest.runner.stage === 'ended');
    const ended = guest.events.find((event) => event.type === 'ended');
    expect(ended?.type === 'ended' && ended.words).toBe('Ann has stopped sharing');
    // The copy stays open for Keep a copy until the guest leaves.
    expect(guest.session.together).toBe(null);
    expect(ids(guest.session.snapshot.project as Project).length).toBeGreaterThan(0);
    await guest.runner.leave();
    expect(guest.together.calls.ended).toEqual(['a'.repeat(32)]);
  });
});
