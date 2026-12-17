/**
 * Working on a mod together (ADR 0162, its plan folded into it at B1485), started by B1476:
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
 * which the seam `MSM_E2E_TOGETHER=1` keeps free of ICE servers.
 *
 * B1483 makes it the whole path (ADR 0162 D13, E12): the fixture's `together` option sets the
 * seam, and the runners' harness takes its configuration from main too (checked to hold no ICE
 * server). On the screens, after Ann lets Ben in: a change each way in a block model's field seen
 * within 300 ms; a clash (Ben's incoming messages held back a moment by a gate over his data
 * channel's listeners) with the words at Ben's field and **Put mine back**; a text hold on a new
 * function with "Ann is writing here", let go after ten seconds; Ben's undo of his own change,
 * then refused in words once Ann has changed the same thing; a picture Ben brings in reaching
 * Ann's folder byte for byte; Ben's Save said as done on Ann's computer; Ann's own save by itself
 * within a minute; **Can only look** with Ben's undo refused; Publish refused; **Keep a copy…**
 * credited to Ann with Ben's working folder gone; **Stop sharing**.
 */

import { createHash } from 'node:crypto';
import { existsSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { expect, type Page, test } from 'playwright/test';
import { build, type Rolldown } from 'vite';
import {
  appDir,
  type LaunchedApp,
  launchApp,
  newProjectInFolder,
  openAddDialog,
  toast,
  toolbarMenu,
} from './fixtures';
import { checkerPng } from './png';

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

/** Presence as the runners hand it over: what arrived, and this window's own to send (B1497). */
const presenceOf = (side) => {
  side.presence = [];
  return {
    presence: { receive: (from, message) => side.presence.push([from, message]), left() {} },
    onLocalPresence: (send) => {
      side.sendPresence = send;
      return () => {};
    },
  };
};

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
    const side = { port, events };
    // Main's configuration for each invite: the seam MSM_E2E_TOGETHER=1 makes it one with no ICE server.
    const runner = new HostRunner({ port, name: 'Ann', hello: await hello(), save: async () => {}, platform: window.msm.together, ...presenceOf(side) });
    runner.on((event) => events.push(event));
    side.runner = runner;
    this.side = side;
    return this.again();
  },
  /** Another invite from the same host (B1497: a third person joins). */
  async again() {
    const made = await this.side.runner.invite();
    if (!made.ok) throw new Error(made.failure);
    this.side.invite = made.invite;
    return made.invite.code;
  },
  async answer(code) {
    const answered = await this.side.runner.answer(this.side.invite, code);
    if (!answered.ok) throw new Error(answered.failure);
    return answered.guest.id;
  },
  async guest(code, name = 'Ben') {
    const events = [];
    const side = { events, port: null, link: null };
    const runner = new GuestRunner({
      name,
      ...presenceOf(side),
      hello: await hello(),
      platform: window.msm.together,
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
/** The host's autosave through the e2e seam `MSM_E2E_TOGETHER_AUTOSAVE_MS` (B1497). */
const AUTOSAVE_SEAM_MS = 5_000;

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
    // The runners take each link's configuration from main, which the seam keeps free of ICE
    // servers (ADR 0162 D-h, E11).
    const ann = await launchApp({ together: true });
    instances.push(ann);
    const ben = await launchApp({ together: true });
    instances.push(ben);
    for (const { window } of instances) await window.evaluate(harness);
    for (const { window } of instances) {
      const config = await window.evaluate(async () => {
        const platform = (
          window as unknown as {
            msm: {
              together: {
                begin(r: { role: 'host' }): Promise<{ sessionId: string }>;
                link(r: { sessionId: string }): Promise<unknown>;
                end(r: { sessionId: string }): Promise<void>;
              };
            };
          }
        ).msm.together;
        const { sessionId } = await platform.begin({ role: 'host' });
        const linked = await platform.link({ sessionId });
        await platform.end({ sessionId });
        return linked;
      });
      expect(config).toEqual({ ok: true, config: { iceServers: [], iceTransportPolicy: 'all' } });
    }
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
      presence: [string, unknown][];
      sendPresence?: (message: unknown) => void;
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
      // Waited for inside the window: polling it over the driver every 5 ms queued work ahead
      // of the very message being timed (B1505, 402 ms at load 18 to 30).
      await to.waitForFunction(
        ([element, words]) =>
          (
            globalThis as unknown as { msmTogetherE2e: { side: Side } }
          ).msmTogetherE2e.side.port?.text(element as string) === words,
        [id, text],
        { polling: 10, timeout: 15_000 },
      );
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

    // A third person (B1497, ADR 0162 F4): Ben has a function open and stays still; Cleo, let in
    // after him, sees where he is at once, with nobody moving.
    const open = { ns: 'demo', id: 'demo:two', kind: 'minecraft:function' };
    await ben.window.evaluate((element) => {
      (
        globalThis as unknown as { msmTogetherE2e: { side: Side } }
      ).msmTogetherE2e.side.sendPresence?.({ name: 'Ben', colour: '#336699', element });
    }, open);
    await expect.poll(() => read(ann.window, 'side.presence.length')).toBe(1);
    const cleo = await launchApp({ together: true });
    instances.push(cleo);
    await cleo.window.evaluate(harness);
    const again = (await read(ann.window, 'globalThis.msmTogetherE2e.again()')) as string;
    const cleoAnswer = await cleo.window.evaluate(
      (code) =>
        (
          globalThis as unknown as {
            msmTogetherE2e: { guest(c: string, n: string): Promise<string> };
          }
        ).msmTogetherE2e.guest(code, 'Cleo'),
      again,
    );
    const cleoId = await ann.window.evaluate(
      (code) =>
        (
          globalThis as unknown as { msmTogetherE2e: { answer(c: string): Promise<string> } }
        ).msmTogetherE2e.answer(code),
      cleoAnswer,
    );
    await expect
      .poll(
        () =>
          read(
            ann.window,
            `side.events.some((e) => e.type === 'asking' && e.guest.id === ${JSON.stringify(cleoId)})`,
          ),
        { timeout: 30_000 },
      )
      .toBe(true);
    // Before Let them in, nothing about Ben reaches her.
    expect(await read(cleo.window, 'side.presence.length')).toBe(0);
    await ann.window.evaluate((id) => {
      (
        globalThis as unknown as { msmTogetherE2e: { side: Side } }
      ).msmTogetherE2e.side.runner.letIn(id);
    }, cleoId);
    await expect
      .poll(() => read(cleo.window, 'side.runner.stage'), { timeout: 30_000 })
      .toBe('joined');
    await expect
      .poll(() => read(cleo.window, 'side.presence'), { timeout: 2_000 })
      .toEqual([
        ['g1', { type: 'presence', who: 'g1', name: 'Ben', colour: '#336699', element: open }],
      ]);
    await read(cleo.window, 'side.runner.leave()');

    // Ben leaves: Ann hears it, and Ben's working folder is gone.
    await read(ben.window, 'side.runner.leave()');
    await expect
      .poll(() =>
        read(ann.window, "side.events.filter((e) => e.type === 'gone').map((e) => e.reason)"),
      )
      .toEqual(['left', 'left']);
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

/**
 * Ben's incoming messages, held back on demand: every data channel's message listeners in his
 * window go through one gate, so two changes to one field meet at a known moment (a clash).
 * Installed before he joins; nothing else of the link changes.
 */
const GATE = `
  (() => {
    const gate = { paused: false, held: [] };
    const add = RTCDataChannel.prototype.addEventListener;
    RTCDataChannel.prototype.addEventListener = function (type, listener, options) {
      if (type !== 'message') return add.call(this, type, listener, options);
      const channel = this;
      return add.call(
        this,
        type,
        (event) => {
          if (gate.paused) gate.held.push(() => listener.call(channel, event));
          else listener.call(channel, event);
        },
        options,
      );
    };
    gate.resume = () => {
      gate.paused = false;
      for (const run of gate.held.splice(0)) run();
    };
    globalThis.msmE2eGate = gate;
    return true;
  })()
`;

const gate = (window: Page, paused: boolean) =>
  window.evaluate((pause) => {
    const g = (globalThis as unknown as { msmE2eGate: { paused: boolean; resume(): void } })
      .msmE2eGate;
    if (pause) g.paused = true;
    else g.resume();
  }, paused);

/** The block model's texture field in the open Studio's form (a plain text field). */
const TEXTURE_FIELD =
  '[data-testid="schema-form"] [data-pointer="/textures/all"] input[type="text"]:not([aria-label^="Key "])';

/** Every file under a folder whose text holds `words` (the mod's saved files). */
function filesHolding(root: string, words: string): string[] {
  const found: string[] = [];
  const walk = (dir: string) => {
    for (const entry of readdirSync(dir, { withFileTypes: true })) {
      const path = join(dir, entry.name);
      if (entry.isDirectory()) {
        if (entry.name !== '.msm') walk(path);
      } else if (entry.name.endsWith('.json') && readFileSync(path, 'utf8').includes(words)) {
        found.push(path);
      }
    }
  };
  if (existsSync(root)) walk(root);
  return found;
}

/**
 * Types `text` into the texture field of `from` and returns how long, in milliseconds, it took
 * to show in the field of `to`: both read on this machine's one clock, from the change being
 * made (the field's input event, on which the form makes the change) to the other window seeing
 * it (its own watcher, so Playwright's polling adds nothing). B1505: the clock started before the
 * driver's fill, whose round trips took up to 280 ms of the 300 under load.
 */
async function seenAcross(from: Page, to: Page, text: string): Promise<number> {
  await to.evaluate(
    ([selector, words]) => {
      const g = globalThis as unknown as { msmE2eSeenAt?: number | undefined };
      g.msmE2eSeenAt = undefined;
      const doc = (
        globalThis as unknown as {
          document: { querySelector(s: string): { value: string } | null };
        }
      ).document;
      const tick = () => {
        if (doc.querySelector(selector as string)?.value === words) g.msmE2eSeenAt = Date.now();
        else setTimeout(tick, 1);
      };
      tick();
    },
    [TEXTURE_FIELD, text],
  );
  await from.evaluate(
    ([selector, words]) => {
      const g = globalThis as unknown as { msmE2eMadeAt?: number | undefined };
      g.msmE2eMadeAt = undefined;
      const doc = (
        globalThis as unknown as {
          document: {
            addEventListener(type: string, listener: (e: Event) => void, capture: boolean): void;
            removeEventListener(type: string, listener: (e: Event) => void, capture: boolean): void;
          };
        }
      ).document;
      // Before the form's own handler: the moment the field holds the new words.
      const made = (event: Event) => {
        const target = event.target as { matches?(s: string): boolean; value?: string } | null;
        if (target?.matches?.(selector as string) !== true || target.value !== words) return;
        g.msmE2eMadeAt = Date.now();
        doc.removeEventListener('input', made, true);
      };
      doc.addEventListener('input', made, true);
    },
    [TEXTURE_FIELD, text],
  );
  const field = from.locator(TEXTURE_FIELD).first();
  await field.fill(text);
  await field.press('Tab');
  await expect(to.locator(TEXTURE_FIELD).first()).toHaveValue(text);
  const madeAt = (await from.evaluate(
    () => (globalThis as unknown as { msmE2eMadeAt?: number }).msmE2eMadeAt,
  )) as number;
  const seenAt = (await to.evaluate(
    () => (globalThis as unknown as { msmE2eSeenAt?: number }).msmE2eSeenAt,
  )) as number;
  expect(madeAt).toBeGreaterThan(0);
  return seenAt - madeAt;
}

test('the whole path: share, join, change together, clash, hold, undo, a picture, save, look, keep, stop', async () => {
  // The host's own save runs a minute after a change while together (ADR 0162 D-m); the e2e seam
  // makes it five seconds for Ann here (B1497, ADR 0162 F8), so the path no longer waits a minute.
  test.setTimeout(180_000);
  const instances: LaunchedApp[] = [];
  const temp = mkdtempSync(join(tmpdir(), 'msm-together-'));
  try {
    const picture = join(temp, 'ruby_ore.png');
    writeFileSync(picture, checkerPng(16, [200, 30, 60, 255], [90, 10, 30, 255]));
    // Main links with no ICE server at all (ADR 0162 D-h, E11): the fixture's seam. The fixture
    // passes the runner's environment on, so Ann's autosave time is set around her start only.
    process.env.MSM_E2E_TOGETHER_AUTOSAVE_MS = String(AUTOSAVE_SEAM_MS);
    let ann: LaunchedApp;
    try {
      ann = await launchApp({ together: true });
    } finally {
      delete process.env.MSM_E2E_TOGETHER_AUTOSAVE_MS;
    }
    instances.push(ann);
    const ben = await launchApp({ together: true, pickFiles: [picture] });
    instances.push(ben);
    const a = ann.window;
    const b = ben.window;
    await b.evaluate(GATE);

    // Ann makes a mod with a block model in it and shares it from the toolbar's button.
    await newProjectInFolder(a);
    await expect(a.getByTestId('status-mod-name')).not.toHaveText('No mod is open');
    const modName = (await a.getByTestId('status-mod-name').textContent()) ?? '';
    await openAddDialog(a);
    const add = a.getByTestId('new-element-dialog');
    await add.getByTestId('template-block_model').check();
    const ns = await add.getByTestId('new-element-namespace').inputValue();
    await add.getByTestId('new-element-name').fill('ruby_ore');
    await add.getByTestId('new-element-dialog-submit').click();
    await expect(add).toBeHidden();
    const model = `${ns}:block/ruby_ore`;
    await expect(a.getByTestId(`element-row-${model}`)).toBeVisible();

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
    await benPanel.getByTestId('together-close').click();
    await annPanel.getByTestId('together-close').click();

    // A change each way, each seen on the other screen within 300 ms (E5).
    for (const window of [a, b]) {
      await window.getByTestId(`element-row-${model}`).click();
      await expect(window.locator(TEXTURE_FIELD).first()).toBeVisible({ timeout: 30_000 });
    }
    const annToBen = await seenAcross(a, b, `${ns}:block/from_ann`);
    const benToAnn = await seenAcross(b, a, `${ns}:block/from_ben`);
    console.log(
      `B1483 changes on the screens: Ann to Ben ${annToBen} ms, Ben to Ann ${benToAnn} ms`,
    );
    expect(annToBen).toBeLessThan(300);
    expect(benToAnn).toBeLessThan(300);

    // A clash: Ben changes the field before Ann's change of it reaches him. Ann's is kept, Ben
    // reads why at the field, and Put mine back sends his again on the newest version.
    const annField = a.locator(TEXTURE_FIELD).first();
    const benField = b.locator(TEXTURE_FIELD).first();
    await new Promise((resolve) => setTimeout(resolve, 300));
    await gate(b, true);
    await annField.fill(`${ns}:block/ann_at_once`);
    await annField.press('Tab');
    await benField.fill(`${ns}:block/ben_at_once`);
    await benField.press('Tab');
    await new Promise((resolve) => setTimeout(resolve, 300));
    await expect(annField).toHaveValue(`${ns}:block/ann_at_once`);
    await gate(b, false);
    const benNote = b.locator('[data-pointer="/textures/all"]').getByTestId('field-note');
    await expect(benNote).toHaveText(
      'Ann changed this at the same moment; your change was not kept',
    );
    await expect(benField).toHaveValue(`${ns}:block/ann_at_once`);
    await b
      .locator('[data-pointer="/textures/all"]')
      .getByRole('button', { name: 'Put mine back' })
      .click();
    await expect(annField).toHaveValue(`${ns}:block/ben_at_once`);
    await expect(benField).toHaveValue(`${ns}:block/ben_at_once`);
    await expect(benNote).toHaveCount(0);

    // A text hold: Ann writes a new function; Ben reads it live with "Ann is writing here".
    await openAddDialog(a);
    await add.getByTestId('template-function').check();
    await add.getByTestId('new-element-name').fill('ring');
    await add.getByTestId('new-element-dialog-submit').click();
    await expect(add).toBeHidden();
    const ring = `${ns}:ring`;
    await expect(b.getByTestId(`element-row-${ring}`)).toBeVisible();
    await b.getByTestId(`element-row-${ring}`).click();
    const lines = a.getByTestId('function-editor').locator('.monaco-editor .view-lines');
    await expect(lines).toBeVisible({ timeout: 30_000 });
    await lines.click({ position: { x: 4, y: 4 } });
    await a.keyboard.press('ControlOrMeta+A');
    await a.keyboard.type('say Ann rings the bell');
    await expect(b.getByTestId('hold-banner')).toHaveText('Ann is writing here');
    await expect(b.getByTestId('function-editor')).toContainText('say Ann rings the bell');
    // Let go ten seconds after the last keystroke.
    await expect(b.getByTestId('hold-banner')).toHaveCount(0, { timeout: 20_000 });

    // Undo: Ben's own change undone on both copies; then refused in words once Ann has changed
    // the same thing since.
    for (const window of [a, b]) await window.getByTestId(`element-row-${model}`).click();
    await benField.fill(`${ns}:block/ben_undo_me`);
    await benField.press('Tab');
    await expect(annField).toHaveValue(`${ns}:block/ben_undo_me`);
    await b.getByTestId('toolbar-undo').click();
    await expect(annField).toHaveValue(`${ns}:block/ben_at_once`);
    await expect(benField).toHaveValue(`${ns}:block/ben_at_once`);
    await benField.fill(`${ns}:block/ben_again`);
    await benField.press('Tab');
    await expect(annField).toHaveValue(`${ns}:block/ben_again`);
    await annField.fill(`${ns}:block/ann_since`);
    await annField.press('Tab');
    await expect(benField).toHaveValue(`${ns}:block/ann_since`);
    await b.getByTestId('toolbar-undo').click();
    await b.getByTestId('toolbar-together').click();
    await expect(benPanel.getByTestId('together-lines')).toContainText(
      'Ann has changed this since; undo would lose their change',
    );
    await expect(benField).toHaveValue(`${ns}:block/ann_since`);
    await benPanel.getByTestId('together-close').click();

    // A picture Ben brings in reaches Ann's folder, byte for byte.
    await toolbarMenu(b, 'toolbar-import-assets');
    const importDialog = b.getByTestId('import-assets-dialog');
    await importDialog.getByTestId('import-assets-folder-block').check();
    await importDialog.getByTestId('import-assets-dialog-submit').click();
    await expect(importDialog).toBeHidden();
    const arrived = join(ann.projectDir, 'assets', ns, 'textures', 'block', 'ruby_ore.png');
    await expect(a.getByTestId(`asset-row-${ns}:textures/block/ruby_ore.png`)).toBeVisible();
    const digest = (bytes: Uint8Array) => createHash('sha256').update(bytes).digest('hex');
    await expect.poll(() => existsSync(arrived)).toBe(true);
    expect(digest(readFileSync(arrived))).toBe(digest(readFileSync(picture)));

    // Ben's Save is done on Ann's computer and said so.
    await b.getByTestId('toolbar-save').click();
    await b.getByTestId('toolbar-together').click();
    await expect(benPanel.getByTestId('together-saved')).toHaveText(
      /^Saved on Ann's computer at \d\d:\d\d$/,
    );
    await benPanel.getByTestId('together-close').click();
    expect(filesHolding(ann.projectDir, `${ns}:block/ann_since`)).not.toHaveLength(0);

    // Ann's own save comes by itself after a change while together (D-m): within a minute for
    // people, within the seam's five seconds here (a timer an earlier change began may come first).
    await annField.fill(`${ns}:block/saved_by_itself`);
    const changed = Date.now();
    await annField.press('Tab');
    await expect(benField).toHaveValue(`${ns}:block/saved_by_itself`);
    await expect
      .poll(() => filesHolding(ann.projectDir, `${ns}:block/saved_by_itself`).length, {
        timeout: 20_000,
        intervals: [250],
      })
      .toBeGreaterThan(0);
    const savedAfter = Date.now() - changed;
    console.log(`B1497 Ann's own save after ${savedAfter} ms (seam ${AUTOSAVE_SEAM_MS} ms)`);
    expect(savedAfter).toBeLessThan(AUTOSAVE_SEAM_MS + 5_000);

    // Can only look: Ann changes what Ben may do; Ben is told, and his undo is refused in words.
    await a.getByTestId('toolbar-together').click();
    await row.getByTestId('together-guest-g1-look').check();
    await annPanel.getByTestId('together-close').click();
    await b.getByTestId('toolbar-together').click();
    await expect(benPanel.getByTestId('together-look-only')).toHaveText(
      'You can only look at this mod.',
    );
    await benPanel.getByTestId('together-close').click();
    await b.getByTestId('toolbar-undo').click();
    await b.getByTestId('toolbar-together').click();
    await expect(benPanel.getByTestId('together-lines')).toContainText(
      'You can only look at this mod.',
    );
    await expect(annField).toHaveValue(`${ns}:block/saved_by_itself`);

    // Publish is the host's.
    await benPanel.getByTestId('together-close').click();
    await menu(ben, 'publishToModrinth');
    await expect(toast(b)).toHaveText('Only the person who shares the mod can publish it.');

    // Ben leaves and keeps a copy, credited to Ann; his working folder goes.
    await b.getByTestId('toolbar-together').click();
    await benPanel.getByTestId('together-leave').click();
    await expect(b.getByTestId('together-ended-words')).toHaveText("You have left Ann's mod.");
    await b.getByTestId('together-keep-copy').click();
    await expect(b.getByTestId('together-ended')).toHaveCount(0, { timeout: 30_000 });
    await expect(b.getByTestId('status-mod-name')).toHaveText(modName);
    await expect(b.getByTestId('status-together')).toHaveCount(0);
    const kept = JSON.parse(readFileSync(join(ben.projectDir, 'msm.project.json'), 'utf8')) as {
      settings: Record<string, unknown>;
    };
    expect(JSON.stringify(kept.settings['msm.source'])).toContain('"authors":["Ann"]');
    expect(filesHolding(ben.projectDir, `${ns}:block/saved_by_itself`)).not.toHaveLength(0);
    expect(
      existsSync(join(ben.projectDir, 'assets', ns, 'textures', 'block', 'ruby_ore.png')),
    ).toBe(true);
    const folders = () => {
      const together = join(ben.msmHome, 'together');
      return existsSync(together) ? readdirSync(together).length : 0;
    };
    await expect.poll(folders, { timeout: 10_000 }).toBe(0);

    // Ann stops sharing: her mod stays open, the line goes.
    await a.getByTestId('toolbar-together').click();
    await expect(annPanel.getByTestId('together-lines')).toContainText('Ben has left.');
    await annPanel.getByTestId('together-stop').click();
    await expect(a.getByTestId('status-together')).toHaveCount(0);
    await expect(a.getByTestId('status-mod-name')).toHaveText(modName);
  } finally {
    for (const instance of instances.reverse()) await instance.close();
    rmSync(temp, { recursive: true, force: true });
  }
});
