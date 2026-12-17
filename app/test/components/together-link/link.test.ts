import { describe, expect, it } from 'vitest';
import { readInvite } from '../../../src/renderer/src/session/together/link/codes';
import {
  createInvite,
  type HostInvite,
  joinInvite,
  LINK_TIMES,
  type LinkEvent,
  type LinkOptions,
  type TogetherLink,
} from '../../../src/renderer/src/session/together/link/link';
import {
  derivedCredentials,
  slotAt,
} from '../../../src/renderer/src/session/together/link/restart';
import { FakeNet, type FakePeer, ManualClock, settle } from './fake-rtc';

/** No ICE server in any test (ADR 0162 E11): the address check is None everywhere here. */
function options(net: FakeNet, name: string): LinkOptions {
  return { name, ice: { stun: null }, createPeer: net.createPeer, clock: net.clock };
}

function record(link: TogetherLink): LinkEvent[] {
  const events: LinkEvent[] = [];
  link.on((event) => events.push(event));
  return events;
}

async function makeInvite(net: FakeNet): Promise<HostInvite> {
  const result = await net.clock.settled(createInvite(options(net, 'Ann')));
  if (!result.ok) throw new Error(result.failure);
  (net as unknown as { lastInvite?: string }).lastInvite ??= result.invite.code;
  return result.invite;
}

async function join(net: FakeNet, code: string) {
  const result = await net.clock.settled(joinInvite(code, options(net, 'Ben')));
  if (!result.ok) throw new Error(result.failure);
  return result;
}

/** Links Ann (host) and Ben (guest) on `net` through the codes; both open. */
async function linked(net: FakeNet) {
  const invite = await makeInvite(net);
  const guest = await join(net, invite.code);
  const guestEvents = record(guest.link);
  const answered = await invite.answer(guest.answerCode);
  if (!answered.ok) throw new Error(answered.failure);
  const host = answered.link;
  const hostEvents = record(host);
  await net.clock.until(() => host.state === 'open' && guest.link.state === 'open');
  return { invite, host, guest: guest.link, hostEvents, guestEvents, answerCode: guest.answerCode };
}

function peers(net: FakeNet): { host: FakePeer; guest: FakePeer } {
  const [host, guest] = net.peers;
  if (host === undefined || guest === undefined) throw new Error('two peers');
  return { host, guest };
}

describe('linking through the codes', () => {
  it('opens with the same three words on both sides and carries messages and bytes both ways', async () => {
    const net = new FakeNet(new ManualClock());
    const { host, guest, hostEvents, guestEvents } = await linked(net);
    expect(host.state).toBe('open');
    expect(guest.state).toBe('open');
    expect(host.otherName).toBe('Ben');
    expect(guest.otherName).toBe('Ann');
    expect(host.words).toHaveLength(3);
    expect(guest.words).toEqual(host.words);
    expect(hostEvents).toEqual([{ type: 'open', words: host.words }]);
    expect(guestEvents).toEqual([{ type: 'open', words: host.words }]);

    await host.send({ hello: 'from Ann' });
    await guest.send({ hello: 'from Ben' });
    const picture = Uint8Array.from({ length: 200_000 }, (_, i) => i & 0xff);
    await guest.sendBytes({ sha256: 'abc', at: 0 }, picture);
    await net.clock.advance(10);
    expect(guestEvents.at(-1)).toEqual({ type: 'message', message: { hello: 'from Ann' } });
    expect(hostEvents.slice(1)).toEqual([
      { type: 'message', message: { hello: 'from Ben' } },
      { type: 'bytes', head: { sha256: 'abc', at: 0 }, bytes: picture },
    ]);
    // Nothing read the configuration back, and no ICE server was ever given.
    expect(net.peers.map((peer) => peer.configReads)).toEqual([0, 0]);
    expect(net.configs.every((config) => (config.iceServers ?? []).length === 0)).toBe(true);
  });

  it('carries the host name, its key and its candidates in an invite of about 200 characters', async () => {
    const net = new FakeNet(new ManualClock());
    const invite = await makeInvite(net);
    expect(invite.code.length).toBeLessThan(300);
    const read = await readInvite(invite.code);
    if (typeof read === 'string') throw new Error(read);
    expect(read.n).toBe('Ann');
    expect(read.c).toHaveLength(1);
    expect(read.t).toBe(Math.floor(invite.madeAt / 1000));
  });

  it('refuses an answer used once already, and one more than 30 minutes after the invite', async () => {
    const net = new FakeNet(new ManualClock());
    const { invite, answerCode } = await linked(net);
    expect(await invite.answer(answerCode)).toEqual({ ok: false, failure: 'code-used-or-old' });

    const late = new FakeNet(new ManualClock());
    const old = await makeInvite(late);
    const guest = await join(late, old.code);
    await late.clock.advance(LINK_TIMES.inviteLife);
    expect(await old.answer(guest.answerCode)).toEqual({ ok: false, failure: 'code-used-or-old' });
    expect(peers(late).host.closed).toBe(true);
  });

  it('refuses an answer to another invite and keeps this one open for its own', async () => {
    const net = new FakeNet(new ManualClock());
    const first = await makeInvite(net);
    const second = await makeInvite(net);
    const guest = await join(net, second.code);
    expect(await first.answer(guest.answerCode)).toEqual({
      ok: false,
      failure: 'code-other-invite',
    });
    expect(await first.answer('MSM-ANSWER-1:AAAA')).toEqual({ ok: false, failure: 'code-damaged' });
    expect(await first.answer(first.code)).toEqual({ ok: false, failure: 'code-is-invite' });
    const answered = await second.answer(guest.answerCode);
    expect(answered.ok).toBe(true);
    first.close();
    expect(net.peers[0]?.closed).toBe(true);
  });

  it('ends the join in words when the reveal does not match its commitment', async () => {
    const net = new FakeNet(new ManualClock());
    // Someone in the middle changes the host's revealed value on the way.
    net.tamper = (frame, from) => {
      const text = new TextDecoder().decode(new Uint8Array(frame, 9));
      if (from !== net.peers[0] || !text.includes('"reveal"')) return frame;
      const bytes = new Uint8Array(frame.slice(0));
      const at = 9 + text.indexOf('"v":"') + 5;
      bytes[at] = bytes[at] === 65 ? 66 : 65;
      return bytes.buffer;
    };
    const invite = await makeInvite(net);
    const guest = await join(net, invite.code);
    const guestEvents = record(guest.link);
    const answered = await invite.answer(guest.answerCode);
    if (!answered.ok) throw new Error(answered.failure);
    await net.clock.advance(500);
    expect(guestEvents).toEqual([{ type: 'close', failure: 'words-mismatch' }]);
    expect(guest.link.words).toBeUndefined();
    expect(peers(net).guest.closed).toBe(true);
  });

  it('ends the link when the other side sends a frame out of order', async () => {
    const net = new FakeNet(new ManualClock());
    const { host, hostEvents, guest } = await linked(net);
    const channel = peers(net).guest.channels[0];
    channel?.send(new Uint8Array([1, 0, 0, 0, 99, 0, 0, 0, 1, 0x7b, 0x7d]));
    await net.clock.advance(10);
    expect(hostEvents.at(-1)).toEqual({ type: 'close', failure: 'broken' });
    expect(host.state).toBe('closed');
    await expect(host.send({})).rejects.toThrow('not open');
    await net.clock.advance(10);
    expect(guest.state).toBe('closed');
  });

  it('tells the other side when it closes', async () => {
    const net = new FakeNet(new ManualClock());
    const { host, guest, hostEvents, guestEvents } = await linked(net);
    guest.close();
    await net.clock.advance(300);
    expect(guestEvents.at(-1)).toEqual({ type: 'close' });
    expect(hostEvents.at(-1)).toEqual({ type: 'close', failure: 'closed-by-other' });
    expect(host.state).toBe('closed');
    expect(net.peers.every((peer) => peer.closed)).toBe(true);
  });
});

describe('the time caps', () => {
  it('fail the host 30 s after the answer when the path never works', async () => {
    const net = new FakeNet(new ManualClock());
    net.blocked = true;
    const invite = await makeInvite(net);
    const guest = await join(net, invite.code);
    const answered = await invite.answer(guest.answerCode);
    if (!answered.ok) throw new Error(answered.failure);
    const events = record(answered.link);
    await net.clock.advance(LINK_TIMES.connect - 100);
    expect(events).toEqual([]);
    await net.clock.advance(100);
    expect(events).toEqual([{ type: 'close', failure: 'unreachable' }]);
    expect(answered.link.path).toEqual({ stun: false, relay: false, relayOnly: false });
  });

  it("let the guest wait for the host for the invite's 30 minutes", async () => {
    const net = new FakeNet(new ManualClock());
    const invite = await makeInvite(net);
    const guest = await join(net, invite.code);
    const events = record(guest.link);
    await net.clock.advance(LINK_TIMES.guestWait);
    expect(events).toEqual([{ type: 'close', failure: 'not-answered' }]);
  });

  it('make no code when nothing can be gathered, and no connection for a relay without its login', async () => {
    const net = new FakeNet(new ManualClock());
    net.gatherAt = 60_000;
    const made = createInvite({ ...options(net, 'Ann'), online: () => false });
    await net.clock.advance(LINK_TIMES.cap);
    expect(await made).toEqual({ ok: false, failure: 'no-addresses' });
    // Online, nothing gathered by the link's connect cap is no address either (B1505).
    const online = createInvite({ ...options(net, 'Ann'), online: () => true });
    await net.clock.advance(LINK_TIMES.cap);
    await net.clock.advance(LINK_TIMES.firstWhileOnline - LINK_TIMES.cap);
    expect(await online).toEqual({ ok: false, failure: 'no-addresses' });
    expect(net.peers[0]?.closed).toBe(true);
    // Online, a first address named late by a busy computer still makes a code.
    net.gatherAt = 2_900;
    const late = createInvite({ ...options(net, 'Ann'), online: () => true });
    await net.clock.advance(2_900 + LINK_TIMES.afterFirst);
    expect((await late).ok).toBe(true);
    const before = net.peers.length;
    const refused = await createInvite({
      ...options(net, 'Ann'),
      ice: {
        stun: null,
        relay: { address: 'relay.example.invalid', username: 'ann', password: '', only: true },
      },
    });
    expect(refused).toEqual({ ok: false, failure: 'relay-needs-login' });
    expect(net.peers).toHaveLength(before);
  });
});

describe('a dropped link', () => {
  it('comes back on the same connections with credentials both derive, and carries on', async () => {
    const net = new FakeNet(new ManualClock());
    const { host, guest, hostEvents, guestEvents } = await linked(net);
    const { host: hostPeer, guest: guestPeer } = peers(net);
    const dropped = net.clock.now();
    net.drop();
    await net.clock.advance(100);
    expect(hostEvents.at(-1)).toEqual({ type: 'drop' });
    expect(guestEvents.at(-1)).toEqual({ type: 'drop' });
    expect(host.state).toBe('dropped');
    // Both tried the current slot's credentials at once, with no message.
    await settle();
    expect(guestPeer.restarts).toBe(1);
    await net.clock.advance(12_000);
    expect(hostEvents.at(-1)).toEqual({ type: 'drop' });
    expect(guestPeer.restarts).toBeGreaterThanOrEqual(3);
    net.mend();
    await net.clock.advance(5100);
    expect(hostEvents.at(-1)).toEqual({ type: 'restart' });
    expect(guestEvents.at(-1)).toEqual({ type: 'restart' });
    expect(host.state).toBe('open');
    // The same two connections, with this slot's derived credentials.
    expect(net.peers).toHaveLength(2);
    expect(hostPeer.closed || guestPeer.closed).toBe(false);
    const secret = await secretOf(net);
    const matched: number[] = [];
    for (let slot = slotAt(dropped); slot <= slotAt(net.clock.now()); slot++) {
      const hostCredentials = await derivedCredentials(secret, 'host', slot);
      const guestCredentials = await derivedCredentials(secret, 'guest', slot);
      if (
        hostPeer.localUfrag === hostCredentials.u &&
        guestPeer.localUfrag === guestCredentials.u
      ) {
        expect(hostPeer.localPwd).toBe(hostCredentials.p);
        expect(guestPeer.localPwd).toBe(guestCredentials.p);
        matched.push(slot);
      }
    }
    expect(matched).toHaveLength(1);
    // A message sent while the link was down arrives after it is back, in order.
    await guest.send({ n: 2 });
    await net.clock.advance(10);
    expect(hostEvents.at(-1)).toEqual({ type: 'message', message: { n: 2 } });
  });

  it('tries every 5 s for five minutes and then gives up', async () => {
    const net = new FakeNet(new ManualClock());
    const { host, guest, hostEvents, guestEvents } = await linked(net);
    net.drop();
    await net.clock.advance(LINK_TIMES.forAtMost - 5000);
    expect(host.state).toBe('dropped');
    const tries = peers(net).guest.restarts;
    expect(tries).toBeGreaterThanOrEqual(58);
    expect(tries).toBeLessThanOrEqual(61);
    // At the first slot past five minutes.
    await net.clock.advance(10_000);
    expect(hostEvents.at(-1)).toEqual({ type: 'close', failure: 'gave-up' });
    expect(guestEvents.at(-1)).toEqual({ type: 'close', failure: 'gave-up' });
    expect(guest.state).toBe('closed');
  });

  it('lands on the same slot when the guest noticed the drop a little later', async () => {
    const net = new FakeNet(new ManualClock());
    const { hostEvents, guestEvents } = await linked(net);
    const { host: hostPeer, guest: guestPeer } = peers(net);
    // The path goes, and only the host notices at once; the guest notices 3 s later.
    net.cut = true;
    hostPeer.staleUfrag = hostPeer.localUfrag;
    guestPeer.staleUfrag = guestPeer.localUfrag;
    hostPeer.setIce('disconnected');
    await net.clock.advance(3000);
    expect(hostEvents.at(-1)).toEqual({ type: 'drop' });
    expect(guestEvents.at(-1)?.type).toBe('open');
    guestPeer.setIce('disconnected');
    await net.clock.advance(1000);
    net.mend();
    await net.clock.advance(5100);
    expect(hostEvents.at(-1)).toEqual({ type: 'restart' });
    expect(guestEvents.at(-1)).toEqual({ type: 'restart' });
  });
});

/** The invite's secret, read back from the code the test made (the host's first invite). */
async function secretOf(net: FakeNet): Promise<Uint8Array> {
  const code = (net as unknown as { lastInvite?: string }).lastInvite;
  if (code === undefined) throw new Error('no invite');
  const read = await readInvite(code);
  if (typeof read === 'string') throw new Error(read);
  return read.k;
}
