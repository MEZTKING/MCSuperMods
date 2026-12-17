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
 * B1479 adds joining and a change each way, B1481 the screens, B1483 the whole path.
 */

import { join } from 'node:path';
import { expect, type Page, test } from 'playwright/test';
import { build, type Rolldown } from 'vite';
import { appDir, type LaunchedApp, launchApp } from './fixtures';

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

test.beforeAll(async () => {
  script = await linkScript();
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
