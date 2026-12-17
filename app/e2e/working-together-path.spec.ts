/**
 * Working on a mod together (ADR 0162; plan `docs/PLAN-working-together.md`), started by B1476:
 * the link between two app instances on this machine, linked through the codes as two people
 * would, with **no ICE server at all** (ADR 0162 D-h, E11: nothing beyond this machine is
 * contacted; Chromium's `.local` names carry the link, B1471's TQ4).
 *
 * The link's module (`session/together/link/link.ts`) is not reachable from the app's screens
 * until the runners and the panel (B1479, B1481) import it, so this spec builds it from source
 * with Vite and evaluates it in each real window: the app's own page, CSP and permission
 * handler. The invite code is read in Ann's window and given to Ben's as text, the answer code
 * back, both windows read the same three words, and a message goes each way. A relay's
 * configuration is then checked as Chromium reports it, with no connection made (nothing
 * gathered, so no relay is contacted).
 *
 * B1479 adds the runners (`host.ts`, `guest.ts`, `transfer.ts`), built the same way with a small
 * stand-in for the session's port over core's command stack (the app's screens do not reach the
 * runners until B1481): Ann invites and Ben joins through the codes, both read the same words,
 * Ann lets him in, the mod's files arrive through main into Ben's working folder (a picture
 * checked on disk by its SHA-256), a change goes each way within 300 ms, and two changes to one
 * thing at once are settled by Ann with Ben told in words. B1481 adds the screens: Ann shares a
 * new mod from the toolbar's button, Ben joins through File > **Join a mod…**, the codes go
 * through the panels' fields as text, both panels show the same words, Ann lets Ben in and both
 * status bars say who they work with; Ben's Publish is refused in words, he leaves and keeps a
 * copy credited to Ann, and Ann stops sharing. The app's own link reads main's configuration,
 * which the seam `MSM_E2E_TOGETHER=1` keeps free of ICE servers. B1483 adds the whole path.
 */

import { createHash } from 'node:crypto';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { expect, type Page, test } from 'playwright/test';
import { build, type Rolldown } from 'vite';
import { appDir, type LaunchedApp, launchApp, newProjectInFolder, toast } from './fixtures';

/** The link's module, built for a window as one script that sets `msmTogetherLink`. */
async function linkScript(): Promise<string> {
  const result = await build({
    configFile: false,
    root: appDir,
    logLevel: 'silent',
    publicDir: false,
    build: {
      write: false,
      minify: true,
      emptyOutDir: false,
      lib: {
        entry: join(appDir, 'src/renderer/src/session/together/link/link.ts'),
        formats: ['iife'],
        name: 'msmTogetherLink',
        fileName: 'link',
      },
    },
  });
  const outputs = (Array.isArray(result) ? result : [result]) as Rolldown.RolldownOutput[];
  const chunk = outputs[0]?.output.find((file) => file.type === 'chunk');
  if (chunk === undefined || chunk.type !== 'chunk') throw new Error('The link was not built.');
  return `${chunk.code}\nglobalThis.msmTogetherLink = msmTogetherLink; true;`;
}

/** The source of the runners' harness: the runners, the link and a stand-in session port. */
const HARNESS = (root: string) => `
import { CommandStack } from '${root}/packages/core/src/commands/command-stack.ts';
import { createElement, createEmptyProject } from '${root}/packages/core/src/model/project.ts';
import { address, fileList, patchesFor } from '${root}/packages/core/src/together/index.ts';
import { HostRunner } from '${root}/app/src/renderer/src/session/together/host.ts';
import { GuestRunner } from '${root}/app/src/renderer/src/session/together/guest.ts';
import { joinInvite } from '${root}/app/src/renderer/src/session/together/link/link.ts';

const sha256 = async (bytes) =>
  [...new Uint8Array(await crypto.subtle.digest('SHA-256', bytes))]
    .map((byte) => byte.toString(16).padStart(2, '0'))
    .join('');

/** A stand-in for the session's port over core's command stack (no plugins, no disk). */
class StackPort {
  constructor(project, role, assets = new Map()) {
    this.role = role;
    this.stack = new CommandStack(project);
    this.previous = this.stack.state;
    this.assets = assets;
    this.held = new Map();
    this.changes = new Set();
    /** When each element's text last changed by someone else's change, on this window's clock. */
    this.seen = new Map();
    this.stack.subscribe((event) => {
      const before = this.previous;
      this.previous = event.state;
      if (event.type === 'remote') {
        for (const element of event.state.namespaces[0]?.elements ?? []) {
          const was = before.namespaces[0]?.elements.find((candidate) => candidate.id === element.id);
          if (was?.data !== element.data) this.seen.set(element.id, Date.now());
        }
      }
      if (event.type === 'remote' || event.type === 'reset') return;
      const ops = address(before, event.state);
      if (ops.length === 0) return;
      queueMicrotask(() => {
        for (const listener of this.changes) listener({ label: event.label || 'Change', ops, assets: [] });
      });
    });
  }
  state() { return this.stack.state; }
  onChange(listener) { this.changes.add(listener); return () => this.changes.delete(listener); }
  onBig() { return () => {}; }
  onWords() { return () => {}; }
  async stageBytes(writes, read) {
    for (const write of writes) {
      if (write.sha256 === undefined) this.assets.delete(write.path);
      else {
        const bytes = this.held.get(write.sha256) ?? (await read(write.sha256));
        this.held.set(write.sha256, bytes);
        this.assets.set(write.path, bytes);
      }
    }
    return { writes, effects: [] };
  }
  applyRemote(change) {
    this.stack.applyRemote(patchesFor(this.stack.state, change.ops), [], {
      label: change.label,
      author: change.author,
    });
  }
  async files() {
    const state = this.stack.state;
    const entries = [];
    const add = async (path, bytes) => {
      const hash = await sha256(bytes);
      this.held.set(hash, bytes);
      entries.push({ path, sha256: hash, size: bytes.byteLength });
    };
    await add('msm.project.json', new TextEncoder().encode(JSON.stringify(state)));
    for (const [path, bytes] of this.assets) await add(path, bytes);
    return { state, files: fileList(entries) };
  }
  bytes(hash) { return this.held.get(hash); }
  setJoined() {}
  setSaveRequest() {}
  setCanChange() {}
  undoRefusal() { return null; }
  close() {}
  edit(id, text) {
    const at = Date.now();
    this.stack.execute({
      id: 'e2e.edit',
      label: 'Edit ' + id,
      apply: (draft) => {
        const element = draft.namespaces[0].elements.find((candidate) => candidate.id === id);
        element.data = { lines: [text] };
      },
    });
    return at;
  }
  text(id) {
    return this.stack.state.namespaces[0]?.elements.find((candidate) => candidate.id === id)?.data.lines[0];
  }
}

/** A link whose events to the runner can be held back, for a clash at a known moment. */
function pausable(link) {
  let paused = false;
  const held = [];
  const listeners = new Set();
  link.on((event) => {
    if (paused && event.type === 'message') held.push(event);
    else for (const listener of listeners) listener(event);
  });
  const view = Object.create(link);
  for (const name of ['send', 'sendBytes', 'tryAgain', 'close']) view[name] = link[name].bind(link);
  Object.defineProperty(view, 'state', { get: () => link.state });
  Object.defineProperty(view, 'words', { get: () => link.words });
  view.on = (listener) => { listeners.add(listener); return () => listeners.delete(listener); };
  view.pause = () => { paused = true; };
  view.resume = () => {
    paused = false;
    for (const event of held.splice(0)) for (const listener of listeners) listener(event);
  };
  return view;
}

const hello = async () => ({ app: (await window.msm.app.info()).version, targets: ['mc-26.4'], plugins: [] });

globalThis.msmTogetherE2e = {
  async host(picture) {
    const project = createEmptyProject('Together', { targets: ['mc-26.4'] });
    project.namespaces.push({
      name: 'demo',
      elements: ['demo:one', 'demo:two'].map((id) =>
        createElement({ id, kind: 'minecraft:function', data: { lines: ['say ' + id] } }),
      ),
      assets: [{ path: 'textures/item/ruby.png', mediaType: 'image/png' }],
    });
    const port = new StackPort(project, 'host', new Map([['assets/demo/textures/item/ruby.png', new Uint8Array(picture)]]));
    const events = [];
    const runner = new HostRunner({ port, name: 'Ann', hello: await hello(), save: async () => {}, ice: { stun: null } });
    runner.on((event) => events.push(event));
    const made = await runner.invite();
    if (!made.ok) throw new Error(made.failure);
    this.side = { port, runner, events, invite: made.invite };
    return made.invite.code;
  },
  async answer(code) {
    const answered = await this.side.runner.answer(this.side.invite, code);
    if (!answered.ok) throw new Error(answered.failure);
    return answered.guest.id;
  },
  async guest(code) {
    const events = [];
    const side = { events, port: null, link: null };
    const runner = new GuestRunner({
      name: 'Ben',
      hello: await hello(),
      platform: window.msm.together,
      ice: { stun: null },
      joinInvite: async (text, options) => {
        const joined = await joinInvite(text, options);
        if (joined.ok) side.link = pausable(joined.link);
        return joined.ok ? { ...joined, link: side.link } : joined;
      },
      openCopy: async (sessionId) => {
        const opened = await window.msm.together.folderOpen({ sessionId });
        if (!opened.ok) throw new Error(opened.reason);
        const json = new TextDecoder().decode(await window.msm.fs.readFile('msm.project.json'));
        side.port = new StackPort(JSON.parse(json), 'guest');
        return side.port;
      },
    });
    runner.on((event) => events.push(event.type === 'joined' ? { type: 'joined' } : event));
    side.runner = runner;
    this.side = side;
    const joined = await runner.join(code);
    if (!joined.ok) throw new Error(joined.failure);
    return joined.answerCode;
  },
};
true;
`;

/** The runners' harness, built for a window as one script that sets `msmTogetherE2e`. */
async function harnessScript(): Promise<string> {
  const root = join(appDir, '..');
  const id = 'virtual:msm-together-harness';
  const result = await build({
    configFile: false,
    root: appDir,
    logLevel: 'silent',
    publicDir: false,
    define: { 'process.env.NODE_ENV': JSON.stringify('production') },
    plugins: [
      {
        name: 'msm-together-harness',
        // Vite hands a library's entry over as a path under the root.
        resolveId: (source) => (source.endsWith(id) ? `\0${id}` : undefined),
        load: (loaded) => (loaded === `\0${id}` ? HARNESS(root) : undefined),
      },
    ],
    build: {
      write: false,
      minify: false,
      emptyOutDir: false,
      lib: { entry: id, formats: ['iife'], name: 'msmTogetherHarness', fileName: 'harness' },
    },
  });
  const outputs = (Array.isArray(result) ? result : [result]) as Rolldown.RolldownOutput[];
  const chunk = outputs[0]?.output.find((file) => file.type === 'chunk');
  if (chunk === undefined || chunk.type !== 'chunk') throw new Error('The runners were not built.');
  return `${chunk.code}\ntrue;`;
}

/** What the spec reads back from a window (the window's own types are not visible here). */
interface Seen {
  state: string;
  words: string[] | undefined;
  messages: unknown[];
  closed: string[];
}

/** Starts recording a link's events into `globalThis.msmE2eSeen` in the window. */
const RECORD = `
  globalThis.msmE2eRecord = (link) => {
    const seen = { messages: [], closed: [] };
    globalThis.msmE2eSeen = seen;
    globalThis.msmE2eLink = link;
    link.on((event) => {
      if (event.type === 'message') seen.messages.push(event.message);
      if (event.type === 'close') seen.closed.push(event.failure ?? 'closed');
    });
  };
  true;
`;

async function seen(window: Page): Promise<Seen> {
  return window.evaluate(() => {
    const g = globalThis as unknown as {
      msmE2eLink: { state: string; words?: string[] };
      msmE2eSeen: { messages: unknown[]; closed: string[] };
    };
    return {
      state: g.msmE2eLink.state,
      words: g.msmE2eLink.words === undefined ? undefined : [...g.msmE2eLink.words],
      messages: g.msmE2eSeen.messages,
      closed: g.msmE2eSeen.closed,
    };
  });
}

let script = '';
let harness = '';

test.beforeAll(async () => {
  script = await linkScript();
  harness = await harnessScript();
});

test('two instances link through the codes, read the same words and send a message each way', async () => {
  const instances: LaunchedApp[] = [];
  try {
    const ann = await launchApp();
    instances.push(ann);
    const ben = await launchApp();
    instances.push(ben);
    for (const { window } of instances) {
      await window.evaluate(script);
      await window.evaluate(RECORD);
    }

    // Ann invites: the code is text she would paste into a chat.
    const inviteCode = await ann.window.evaluate(async () => {
      type Link = { on(listener: (event: { type: string }) => void): void };
      const g = globalThis as unknown as {
        msmTogetherLink: {
          createInvite(
            options: unknown,
          ): Promise<
            | { ok: true; invite: { code: string; answer(code: string): Promise<unknown> } }
            | { ok: false; failure: string }
          >;
        };
        msmE2eInvite: unknown;
        msmE2eRecord: (link: Link) => void;
      };
      const made = await g.msmTogetherLink.createInvite({ name: 'Ann', ice: { stun: null } });
      if (!made.ok) throw new Error(made.failure);
      g.msmE2eInvite = made.invite;
      return made.invite.code;
    });
    expect(inviteCode).toMatch(/^MSM-INVITE-1:[A-Za-z0-9+/]+$/);
    expect(inviteCode.length).toBeLessThan(2000);

    // Ben pastes it, types his name and gets the answer code to send back.
    const answerCode = await ben.window.evaluate(async (code) => {
      const g = globalThis as unknown as {
        msmTogetherLink: {
          joinInvite(
            code: string,
            options: unknown,
          ): Promise<
            | { ok: true; answerCode: string; hostName: string; link: unknown }
            | { ok: false; failure: string }
          >;
        };
        msmE2eRecord: (link: unknown) => void;
      };
      const joined = await g.msmTogetherLink.joinInvite(code, { name: 'Ben', ice: { stun: null } });
      if (!joined.ok) throw new Error(joined.failure);
      if (joined.hostName !== 'Ann') throw new Error(`host name ${joined.hostName}`);
      g.msmE2eRecord(joined.link);
      return joined.answerCode;
    }, inviteCode);
    expect(answerCode).toMatch(/^MSM-ANSWER-1:[A-Za-z0-9+/]+$/);
    expect(answerCode.length).toBeLessThan(2000);

    // Ann pastes the answer: the link opens and both windows show the same three words.
    const guestName = await ann.window.evaluate(async (code) => {
      const g = globalThis as unknown as {
        msmE2eInvite: {
          answer(
            code: string,
          ): Promise<
            { ok: true; link: unknown; guestName: string } | { ok: false; failure: string }
          >;
        };
        msmE2eRecord: (link: unknown) => void;
      };
      const answered = await g.msmE2eInvite.answer(code);
      if (!answered.ok) throw new Error(answered.failure);
      g.msmE2eRecord(answered.link);
      return answered.guestName;
    }, answerCode);
    expect(guestName).toBe('Ben');
    await expect.poll(async () => (await seen(ann.window)).state, { timeout: 30_000 }).toBe('open');
    await expect.poll(async () => (await seen(ben.window)).state, { timeout: 30_000 }).toBe('open');
    const annSees = await seen(ann.window);
    const benSees = await seen(ben.window);
    expect(annSees.words).toHaveLength(3);
    expect(benSees.words).toEqual(annSees.words);

    // A message each way.
    for (const [from, text] of [
      [ann, 'Hello from Ann'],
      [ben, 'Hello from Ben'],
    ] as const) {
      await from.window.evaluate(async (message) => {
        const g = globalThis as unknown as {
          msmE2eLink: { send(message: unknown): Promise<void> };
        };
        await g.msmE2eLink.send({ text: message });
      }, text);
    }
    await expect
      .poll(async () => (await seen(ben.window)).messages)
      .toEqual([{ text: 'Hello from Ann' }]);
    await expect
      .poll(async () => (await seen(ann.window)).messages)
      .toEqual([{ text: 'Hello from Ben' }]);

    // Ben leaves: Ann hears it at once.
    await ben.window.evaluate(() => {
      (globalThis as unknown as { msmE2eLink: { close(): void } }).msmE2eLink.close();
    });
    await expect.poll(async () => (await seen(ann.window)).closed).toEqual(['closed-by-other']);
    console.log(`B1476 codes: invite ${inviteCode.length}, answer ${answerCode.length} characters`);
  } finally {
    for (const instance of instances.reverse()) await instance.close();
  }
});

/** A generated picture: a PNG signature and seeded bytes (nothing of Minecraft's). */
function generatedPicture(size: number): number[] {
  const bytes = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];
  let state = 1479;
  while (bytes.length < size) {
    state = (state * 1103515245 + 12345) % 2147483648;
    bytes.push(state & 0xff);
  }
  return bytes;
}

test('Ben joins Ann’s mod through the runners: the files, a change each way and a clash', async () => {
  const instances: LaunchedApp[] = [];
  try {
    const ann = await launchApp();
    instances.push(ann);
    const ben = await launchApp();
    instances.push(ben);
    for (const { window } of instances) await window.evaluate(harness);
    const picture = generatedPicture(200_000);

    // Ann invites, Ben joins with the code, Ann pastes the answer.
    const invite = await ann.window.evaluate(
      (bytes) =>
        (
          globalThis as unknown as { msmTogetherE2e: { host(p: number[]): Promise<string> } }
        ).msmTogetherE2e.host(bytes),
      picture,
    );
    const answer = await ben.window.evaluate(
      (code) =>
        (
          globalThis as unknown as { msmTogetherE2e: { guest(c: string): Promise<string> } }
        ).msmTogetherE2e.guest(code),
      invite,
    );
    const guestId = await ann.window.evaluate(
      (code) =>
        (
          globalThis as unknown as { msmTogetherE2e: { answer(c: string): Promise<string> } }
        ).msmTogetherE2e.answer(code),
      answer,
    );

    type Side = {
      events: { type: string; words?: unknown; guest?: { words?: unknown } }[];
      runner: {
        stage: string;
        sessionId: string | null;
        unanswered: number;
        letIn(id: string): void;
        leave(): Promise<void>;
      };
      port: { edit(id: string, text: string): number; text(id: string): string } | null;
      link?: { pause(): void; resume(): void };
    };
    const read = (window: Page, what: string) =>
      window.evaluate((expression) => {
        const side = (globalThis as unknown as { msmTogetherE2e: { side: Side } }).msmTogetherE2e
          .side;
        return new Function('side', `return ${expression};`)(side) as unknown;
      }, what);

    // The same three words on both screens, once the link is open and the hellos match.
    await expect
      .poll(() => read(ann.window, "side.events.some((e) => e.type === 'asking')"), {
        timeout: 30_000,
      })
      .toBe(true);
    const annWords = await read(
      ann.window,
      "side.events.find((e) => e.type === 'asking').guest.words",
    );
    const benWords = await read(ben.window, "side.events.find((e) => e.type === 'words').words");
    expect(annWords).toHaveLength(3);
    expect(benWords).toEqual(annWords);

    // Let them in: the mod's files reach Ben's working folder through main.
    await ann.window.evaluate((id) => {
      (
        globalThis as unknown as { msmTogetherE2e: { side: Side } }
      ).msmTogetherE2e.side.runner.letIn(id);
    }, guestId);
    await expect
      .poll(() => read(ben.window, 'side.runner.stage'), { timeout: 30_000 })
      .toBe('joined');
    const sessionId = (await read(ben.window, 'side.runner.sessionId')) as string;
    const placed = join(
      ben.msmHome,
      'together',
      sessionId,
      'project',
      'assets/demo/textures/item/ruby.png',
    );
    expect(existsSync(placed)).toBe(true);
    const digest = (bytes: Uint8Array) => createHash('sha256').update(bytes).digest('hex');
    expect(digest(readFileSync(placed))).toBe(digest(Uint8Array.from(picture)));
    expect(existsSync(join(ben.msmHome, 'together', sessionId, 'project', '.msm'))).toBe(false);

    // A change each way, each seen on the other screen within 300 ms: from the edit to the
    // other window's copy holding it, both read on this machine's one clock.
    const timed = async (from: Page, to: Page, id: string, text: string) => {
      const edited = (await from.evaluate(
        ([element, words]) =>
          (
            globalThis as unknown as { msmTogetherE2e: { side: Side } }
          ).msmTogetherE2e.side.port?.edit(element as string, words as string),
        [id, text],
      )) as number;
      await expect
        .poll(() => read(to, `side.port.text(${JSON.stringify(id)})`), { intervals: [5] })
        .toBe(text);
      return ((await read(to, `side.port.seen.get(${JSON.stringify(id)})`)) as number) - edited;
    };
    const annToBen = await timed(ann.window, ben.window, 'demo:one', 'say from Ann');
    const benToAnn = await timed(ben.window, ann.window, 'demo:two', 'say from Ben');
    console.log(`B1479 changes: Ann to Ben ${annToBen} ms, Ben to Ann ${benToAnn} ms`);
    expect(annToBen).toBeLessThan(300);
    expect(benToAnn).toBeLessThan(300);

    // A clash: Ben changes the same thing before Ann's change reaches him; Ann's is kept.
    await expect.poll(() => read(ben.window, 'side.runner.unanswered')).toBe(0);
    await read(ben.window, 'side.link.pause()');
    await ann.window.evaluate(() => {
      (globalThis as unknown as { msmTogetherE2e: { side: Side } }).msmTogetherE2e.side.port?.edit(
        'demo:one',
        'say Ann again',
      );
    });
    await ben.window.evaluate(() => {
      (globalThis as unknown as { msmTogetherE2e: { side: Side } }).msmTogetherE2e.side.port?.edit(
        'demo:one',
        'say Ben at once',
      );
    });
    await expect
      .poll(() =>
        ann.window.evaluate(() =>
          (
            globalThis as unknown as { msmTogetherE2e: { side: Side } }
          ).msmTogetherE2e.side.port?.text('demo:one'),
        ),
      )
      .toBe('say Ann again');
    await new Promise((resolve) => setTimeout(resolve, 200));
    await read(ben.window, 'side.link.resume()');
    await expect
      .poll(() =>
        read(ben.window, "side.events.filter((e) => e.type === 'not-kept').map((e) => e.words)"),
      )
      .toEqual(['Ann changed this at the same moment; your change was not kept']);
    await expect.poll(() => read(ben.window, "side.port.text('demo:one')")).toBe('say Ann again');
    await expect.poll(() => read(ben.window, 'side.runner.unanswered')).toBe(0);

    // Ben leaves: Ann hears it, and Ben's working folder is gone.
    await read(ben.window, 'side.runner.leave()');
    await expect
      .poll(() =>
        read(ann.window, "side.events.filter((e) => e.type === 'gone').map((e) => e.reason)"),
      )
      .toEqual(['left']);
    await expect.poll(() => existsSync(join(ben.msmHome, 'together', sessionId))).toBe(false);
  } finally {
    for (const instance of instances.reverse()) await instance.close();
  }
});

test('a relay is configured as Chromium reports it, and refused without its login', async () => {
  const app = await launchApp();
  try {
    await app.window.evaluate(script);
    const report = await app.window.evaluate(() => {
      type Plan = { config: unknown; relayOnly: boolean } | string;
      type Peer = {
        getConfiguration(): {
          iceTransportPolicy: string;
          iceServers: { urls: string | string[]; username?: string; credential?: string }[];
        };
        close(): void;
      };
      const g = globalThis as unknown as {
        msmTogetherLink: { iceConfig(choice: unknown): Plan };
        RTCPeerConnection: new (config: unknown) => Peer;
      };
      // An address that never resolves (RFC 2606); no description is set, so nothing is gathered
      // and nothing is contacted.
      const relay = {
        address: 'relay.example.invalid',
        username: 'msm-e2e',
        password: 'not-a-password',
        only: true,
      };
      const plan = g.msmTogetherLink.iceConfig({ stun: null, relay });
      if (typeof plan === 'string') throw new Error(plan);
      const peer = new g.RTCPeerConnection(plan.config);
      const config = peer.getConfiguration();
      peer.close();
      const servers = config.iceServers.map((server) => ({
        urls: server.urls,
        username: server.username,
        hasCredential: server.credential === relay.password,
      }));
      let withoutLogin = 'accepted';
      try {
        new g.RTCPeerConnection({
          iceServers: [{ urls: 'turn:relay.example.invalid:3478' }],
        }).close();
      } catch (error) {
        withoutLogin = (error as Error).name;
      }
      const refused = g.msmTogetherLink.iceConfig({
        stun: null,
        relay: { ...relay, password: '' },
      });
      return { policy: config.iceTransportPolicy, servers, withoutLogin, refused };
    });
    expect(report).toEqual({
      policy: 'relay',
      servers: [
        {
          urls: [
            'turn:relay.example.invalid:3478?transport=udp',
            'turns:relay.example.invalid:5349?transport=tcp',
          ],
          username: 'msm-e2e',
          hasCredential: true,
        },
      ],
      withoutLogin: 'InvalidAccessError',
      refused: 'relay-needs-login',
    });
  } finally {
    await app.close();
  }
});

/** Sends a File menu command to the window, as main's menu does. */
async function menu(instance: LaunchedApp, command: string): Promise<void> {
  await instance.app.evaluate(({ BrowserWindow }, name) => {
    BrowserWindow.getAllWindows()[0]?.webContents.send('msm:v1:menu', name);
  }, command);
}

test('the screens: share, join with the codes, the words, let in, leave with a copy, stop', async () => {
  const instances: LaunchedApp[] = [];
  // Main links with no ICE server at all (ADR 0162 D-h, E11).
  const seam = process.env.MSM_E2E_TOGETHER;
  process.env.MSM_E2E_TOGETHER = '1';
  try {
    const ann = await launchApp();
    instances.push(ann);
    const ben = await launchApp();
    instances.push(ben);
    const a = ann.window;
    const b = ben.window;

    // Ann makes a mod and shares it from the toolbar's button.
    await newProjectInFolder(a);
    await expect(a.getByTestId('status-mod-name')).not.toHaveText('No mod is open');
    const modName = (await a.getByTestId('status-mod-name').textContent()) ?? '';
    await a.getByTestId('toolbar-together').click();
    const annPanel = a.getByTestId('together-panel');
    await annPanel.getByTestId('together-name').fill('Ann');
    await annPanel.getByTestId('together-invite').click();
    const invite = annPanel.getByTestId('together-invite-code');
    await expect(invite).toHaveValue(/^MSM-INVITE-1:/, { timeout: 30_000 });
    const inviteCode = await invite.inputValue();
    await expect(a.getByTestId('status-together')).toHaveText(
      'Working together: nobody has joined yet',
    );

    // Ben opens File > Join a mod…, types his name, pastes the invite and gets his answer.
    await menu(ben, 'joinMod');
    const benPanel = b.getByTestId('together-panel');
    await benPanel.getByTestId('together-join-name').fill('Ben');
    await benPanel.getByTestId('together-join-code').fill(inviteCode);
    await benPanel.getByTestId('together-join-code-submit').click();
    const answer = benPanel.getByTestId('together-answer-code');
    await expect(answer).toHaveValue(/^MSM-ANSWER-1:/, { timeout: 30_000 });
    await expect(benPanel.getByText('Send this answer code back to Ann.')).toBeVisible();

    // Ann pastes it: "Connecting…", then the same three words on both screens.
    await annPanel.getByTestId('together-answer').fill(await answer.inputValue());
    await annPanel.getByTestId('together-answer-submit').click();
    const row = annPanel.locator('[data-testid^="together-guest-g"]').first();
    await expect(annPanel.getByTestId('together-guest-g1-asking')).toHaveText(
      'Ben wants to join with these words:',
      { timeout: 30_000 },
    );
    const annWords = await annPanel.getByTestId('together-guest-g1-words').textContent();
    await expect(benPanel.getByTestId('together-join-words')).toHaveText(annWords ?? '');
    expect(annWords?.split(', ')).toHaveLength(3);

    // Let them in: Ben's copy opens and both status bars say who they work with.
    await annPanel.getByTestId('together-guest-g1-let-in').click();
    await expect(b.getByTestId('status-mod-name')).toHaveText(modName, { timeout: 30_000 });
    await expect(b.getByTestId('status-together')).toHaveText('Working together with Ann');
    await expect(a.getByTestId('status-together')).toHaveText('Working together with Ben');
    await expect(row.getByTestId('together-guest-g1-change')).toBeChecked();
    await expect(benPanel.getByTestId('who-is-here')).toContainText('Ann');

    // Publish is the host's.
    await benPanel.getByTestId('together-close').click();
    await menu(ben, 'publishToModrinth');
    await expect(toast(b)).toHaveText('Only the person who shares the mod can publish it.');

    // Ben leaves and keeps a copy, credited to Ann; his working folder goes.
    await b.getByTestId('toolbar-together').click();
    await benPanel.getByTestId('together-leave').click();
    await expect(b.getByTestId('together-ended-words')).toHaveText("You have left Ann's mod.");
    await expect(annPanel.getByTestId('together-lines')).toContainText('Ben has left.');
    await b.getByTestId('together-keep-copy').click();
    await expect(b.getByTestId('together-ended')).toHaveCount(0, { timeout: 30_000 });
    await expect(b.getByTestId('status-mod-name')).toHaveText(modName);
    await expect(b.getByTestId('status-together')).toHaveCount(0);
    const kept = JSON.parse(readFileSync(join(ben.projectDir, 'msm.project.json'), 'utf8')) as {
      settings: Record<string, unknown>;
    };
    expect(JSON.stringify(kept.settings['msm.source'])).toContain('"authors":["Ann"]');
    const folders = () => {
      const together = join(ben.msmHome, 'together');
      return existsSync(together) ? readdirSync(together).length : 0;
    };
    await expect.poll(folders, { timeout: 10_000 }).toBe(0);

    // Ann stops sharing: her mod stays open, the line goes.
    await annPanel.getByTestId('together-stop').click();
    await expect(a.getByTestId('status-together')).toHaveCount(0);
    await expect(a.getByTestId('status-mod-name')).toHaveText(modName);
  } finally {
    if (seam === undefined) delete process.env.MSM_E2E_TOGETHER;
    else process.env.MSM_E2E_TOGETHER = seam;
    for (const instance of instances.reverse()) await instance.close();
  }
});
