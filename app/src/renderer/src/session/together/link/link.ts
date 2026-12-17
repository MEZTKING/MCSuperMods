/**
 * The link between two copies of a mod (ADR 0162 D2 and D3 as found, B1476): Chromium's own
 * `RTCPeerConnection` with one ordered, reliable data channel, joined by an invite code and an
 * answer code that the two people swap however they already talk.
 *
 * - The host makes an invite ({@link createInvite}): one connection per open invite, closed
 *   when it is answered and then refused, or after 30 minutes on the host's clock.
 * - The guest pastes it ({@link joinInvite}) and gets the answer code to send back.
 * - The host pastes the answer ({@link HostInvite.answer}): checked as one use, 30 minutes and
 *   this invite's HMAC; the link then connects within 30 s or fails in words.
 * - Once the channel opens, the two run the check words' commitment and the link is `open`,
 *   with the same three words on both screens.
 * - A dropped link restarts by itself on the same connections (`restart.ts`); neither side
 *   closes on `disconnected` or `failed`.
 *
 * What the messages mean is the runners' (B1479). Nothing here reads the connection's
 * configuration back, logs it or sends it, since it holds a relay's password.
 *
 * @packageDocumentation
 */

import {
  answers,
  CODE_TIMES,
  fingerprintOf,
  fromBase64,
  type InviteCode,
  readAnswer,
  readInvite,
  rebuildSdp,
  reduceSdp,
  sameBytes,
  toBase64,
  waitForCodeTime,
  writeAnswer,
  writeInvite,
} from './codes';
import type { LinkFailure, PathFacts } from './failure-words';
import { FrameError, FrameReader, FrameSender } from './frames';
import { type IceChoice, iceConfig } from './ice-config';
import { RESTART_TIMES, restartOnce, slotAt, untilNextSlot } from './restart';
import { checkWords, commitTo, newCheckValue } from './words';

export { linkFailureWords } from './failure-words';
export { iceConfig } from './ice-config';
export type { IceChoice, LinkFailure, PathFacts };

/** The part of `RTCDataChannel` the link uses (a fake in tests). */
export interface ChannelLike {
  readonly readyState: string;
  binaryType: string;
  readonly bufferedAmount: number;
  bufferedAmountLowThreshold: number;
  send(data: Uint8Array): void;
  addEventListener(type: string, listener: (event: Event) => void): void;
  removeEventListener(type: string, listener: (event: Event) => void): void;
  close(): void;
}

/** The part of `RTCPeerConnection` the link uses (a fake in tests). */
export interface PeerLike {
  readonly localDescription: { readonly sdp: string } | null;
  readonly remoteDescription: { readonly sdp: string } | null;
  readonly iceConnectionState: string;
  createDataChannel(label: string, options?: RTCDataChannelInit): ChannelLike;
  createOffer(): Promise<RTCSessionDescriptionInit>;
  createAnswer(): Promise<RTCSessionDescriptionInit>;
  setLocalDescription(description: RTCSessionDescriptionInit): Promise<void>;
  setRemoteDescription(description: RTCSessionDescriptionInit): Promise<void>;
  restartIce(): void;
  addEventListener(type: string, listener: (event: Event) => void): void;
  removeEventListener(type: string, listener: (event: Event) => void): void;
  close(): void;
}

/** The link's timers (a manual clock in tests). */
export interface LinkClock {
  now(): number;
  set(run: () => void, ms: number): unknown;
  clear(handle: unknown): void;
}

/** The window's own clock. */
export const realClock: LinkClock = {
  now: () => Date.now(),
  set: (run, ms) => setTimeout(run, ms),
  clear: (handle) => clearTimeout(handle as ReturnType<typeof setTimeout>),
};

/** The link's time caps (ADR 0162 D2 and D3 as found). */
export const LINK_TIMES = {
  inviteLife: 30 * 60 * 1000,
  connect: 30_000,
  guestWait: 30 * 60 * 1000,
  ...CODE_TIMES,
  ...RESTART_TIMES,
} as const;

/** Where a link is. */
export type LinkState = 'connecting' | 'checking' | 'open' | 'dropped' | 'closed';

/** What a link tells its listeners. */
export type LinkEvent =
  /** The channel is open and checked: the three words to show. */
  | { readonly type: 'open'; readonly words: readonly [string, string, string] }
  | { readonly type: 'message'; readonly message: unknown }
  | { readonly type: 'bytes'; readonly head: unknown; readonly bytes: Uint8Array }
  /** The path went away; tries run every 5 s for five minutes. */
  | { readonly type: 'drop' }
  /** Back after a drop, on the same connection. */
  | { readonly type: 'restart' }
  /** Closed: by this side (no failure) or for `failure`. */
  | { readonly type: 'close'; readonly failure?: LinkFailure };

/** One link between the host and one guest (B1479 builds the runners on it). */
export interface TogetherLink {
  readonly role: 'host' | 'guest';
  /** The other person's name as their code carried it. */
  readonly otherName: string;
  readonly state: LinkState;
  /** The three check words once open. */
  readonly words: readonly [string, string, string] | undefined;
  /** What the configuration held, for the failure's words. */
  readonly path: PathFacts;
  /** Sends a JSON message (at most 2 MiB) once open; resolves when handed to the channel. */
  send(message: unknown): Promise<void>;
  /** Sends bytes with a JSON head (together at most 2 MiB) once open. */
  sendBytes(head: unknown, bytes: Uint8Array): Promise<void>;
  /** After a drop, tries this slot's credentials now instead of at the next slot. */
  tryAgain(): void;
  /** Listens; returns the function that stops listening. */
  on(listener: (event: LinkEvent) => void): () => void;
  /** Closes the link, telling the other side. */
  close(): void;
}

/** How a link is made. */
export interface LinkOptions {
  /** This person's name, carried in the code (at most 40 characters). */
  readonly name: string;
  readonly ice: IceChoice;
  /** Makes the connection; the window's `RTCPeerConnection` by default. */
  readonly createPeer?: (config: RTCConfiguration) => PeerLike;
  readonly clock?: LinkClock;
  /** Whether the computer has a network to gather on; Chromium's `navigator.onLine` by default. */
  readonly online?: () => boolean;
}

/** A result or the reason it failed. */
export type LinkResult<T> =
  | ({ readonly ok: true } & T)
  | { readonly ok: false; readonly failure: LinkFailure };

/** An open invite on the host. */
export interface HostInvite {
  /** The invite code to send. */
  readonly code: string;
  /** When it was made, on the host's clock (ms). */
  readonly madeAt: number;
  /** Checks an answer code and, when it answers this invite, starts the link to that guest. */
  answer(code: string): Promise<LinkResult<{ link: TogetherLink; guestName: string }>>;
  /** Closes the invite and its connection if it was not answered. */
  close(): void;
}

function makePeer(options: LinkOptions, config: RTCConfiguration): PeerLike {
  return options.createPeer?.(config) ?? (new RTCPeerConnection(config) as unknown as PeerLike);
}

/** Makes an invite: the host's offer gathered for a moment, a fresh secret, the code. */
export async function createInvite(
  options: LinkOptions,
): Promise<LinkResult<{ invite: HostInvite }>> {
  const plan = iceConfig(options.ice);
  if (plan === 'relay-needs-login') return { ok: false, failure: plan };
  const clock = options.clock ?? realClock;
  const peer = makePeer(options, plan.config);
  const channel = peer.createDataChannel('msm', { ordered: true });
  const offer = await peer.createOffer();
  const ready = waitForCodeTime(peer, plan, clock, options.online);
  await peer.setLocalDescription(offer);
  const gathered = await ready;
  const reduced = reduceSdp(peer.localDescription?.sdp ?? '');
  if (gathered === 0 || reduced === undefined || reduced.c.length === 0) {
    peer.close();
    return { ok: false, failure: plan.relayOnly ? 'relay-no-addresses' : 'no-addresses' };
  }
  const secret = crypto.getRandomValues(new Uint8Array(16));
  const madeAt = clock.now();
  const code = await writeInvite({
    ...reduced,
    k: secret,
    t: Math.floor(madeAt / 1000),
    n: options.name,
  });
  let done = false;
  const expire = clock.set(() => {
    if (!done) {
      done = true;
      peer.close();
    }
  }, LINK_TIMES.inviteLife);
  const invite: HostInvite = {
    code,
    madeAt,
    async answer(text) {
      const answer = await readAnswer(text);
      if (typeof answer === 'string') return { ok: false, failure: answer };
      if (done || clock.now() - madeAt > LINK_TIMES.inviteLife) {
        return { ok: false, failure: 'code-used-or-old' };
      }
      if (!(await answers(answer, secret))) return { ok: false, failure: 'code-other-invite' };
      if (done) return { ok: false, failure: 'code-used-or-old' };
      done = true;
      clock.clear(expire);
      const link = new Link('host', peer, answer.n, plan, clock, {
        secret,
        hostCandidates: reduced.c,
      });
      link.attach(channel);
      try {
        await peer.setRemoteDescription(rebuildSdp(answer, 'answer'));
      } catch {
        link.fail('broken');
        return { ok: false, failure: 'broken' };
      }
      return { ok: true, link, guestName: answer.n };
    },
    close() {
      if (done) return;
      done = true;
      clock.clear(expire);
      peer.close();
    },
  };
  return { ok: true, invite };
}

/** Joins from an invite code: the guest's answer, its code to send back, and the link. */
export async function joinInvite(
  code: string,
  options: LinkOptions,
): Promise<LinkResult<{ answerCode: string; hostName: string; link: TogetherLink }>> {
  const invite: InviteCode | string = await readInvite(code);
  if (typeof invite === 'string') return { ok: false, failure: invite as LinkFailure };
  const plan = iceConfig(options.ice);
  if (plan === 'relay-needs-login') return { ok: false, failure: plan };
  const clock = options.clock ?? realClock;
  const peer = makePeer(options, plan.config);
  const link = new Link('guest', peer, invite.n, plan, clock, {
    secret: invite.k,
    hostCandidates: invite.c,
  });
  peer.addEventListener('datachannel', (event) => {
    link.attach((event as RTCDataChannelEvent).channel as unknown as ChannelLike);
  });
  let ready: Promise<number>;
  try {
    await peer.setRemoteDescription(rebuildSdp(invite, 'offer'));
    const answer = await peer.createAnswer();
    ready = waitForCodeTime(peer, plan, clock, options.online);
    await peer.setLocalDescription(answer);
  } catch {
    link.fail(undefined);
    return { ok: false, failure: 'code-damaged' };
  }
  const gathered = await ready;
  const reduced = reduceSdp(peer.localDescription?.sdp ?? '');
  if (gathered === 0 || reduced === undefined || reduced.c.length === 0) {
    link.fail(undefined);
    return { ok: false, failure: plan.relayOnly ? 'relay-no-addresses' : 'no-addresses' };
  }
  const answerCode = await writeAnswer({ ...reduced, n: options.name }, invite.k);
  return { ok: true, answerCode, hostName: invite.n, link };
}

type Check =
  | { t: 'commit'; c: string }
  | { t: 'value'; v: string }
  | { t: 'reveal'; v: string; clock: number }
  | { t: 'bye' };

function bytesOf(text: unknown, length: number): Uint8Array {
  const bytes = typeof text === 'string' ? fromBase64(text) : undefined;
  if (bytes === undefined || bytes.length !== length) throw new FrameError('check');
  return bytes;
}

class Link implements TogetherLink {
  readonly #listeners = new Set<(event: LinkEvent) => void>();
  readonly #reader = new FrameReader();
  readonly #peer: PeerLike;
  readonly #clock: LinkClock;
  readonly #kept: { readonly secret: Uint8Array; readonly hostCandidates: readonly string[] };
  #channel: ChannelLike | undefined;
  #sender: FrameSender | undefined;
  #state: LinkState = 'connecting';
  #words: [string, string, string] | undefined;
  #cap: unknown;
  #ownValue: Uint8Array | undefined;
  #commitment: Uint8Array | undefined;
  #offset = 0;
  #dropTimer: unknown;
  #dropStart = 0;
  #lastSlot = Number.NaN;
  #restarts: Promise<void> = Promise.resolve();
  readonly path: PathFacts;
  readonly role: 'host' | 'guest';
  readonly otherName: string;

  constructor(
    role: 'host' | 'guest',
    peer: PeerLike,
    otherName: string,
    path: PathFacts,
    clock: LinkClock,
    kept: { readonly secret: Uint8Array; readonly hostCandidates: readonly string[] },
  ) {
    this.role = role;
    this.otherName = otherName;
    this.#peer = peer;
    this.#clock = clock;
    this.#kept = kept;
    this.path = { stun: path.stun, relay: path.relay, relayOnly: path.relayOnly };
    this.#cap = clock.set(
      () => this.fail(role === 'host' ? 'unreachable' : 'not-answered'),
      role === 'host' ? LINK_TIMES.connect : LINK_TIMES.guestWait,
    );
    peer.addEventListener('iceconnectionstatechange', () => this.#onIce());
  }

  get state(): LinkState {
    return this.#state;
  }

  get words(): readonly [string, string, string] | undefined {
    return this.#words;
  }

  on(listener: (event: LinkEvent) => void): () => void {
    this.#listeners.add(listener);
    return () => this.#listeners.delete(listener);
  }

  send(message: unknown): Promise<void> {
    return this.#sendApp('message', message);
  }

  sendBytes(head: unknown, bytes: Uint8Array): Promise<void> {
    return this.#sendApp('bytes', head, bytes);
  }

  tryAgain(): void {
    if (this.#state === 'dropped') this.#attempt();
  }

  close(): void {
    if (this.#state === 'closed') return;
    const sender = this.#sender;
    const channel = this.#channel;
    this.#finish(undefined, false);
    if (sender !== undefined && channel?.readyState === 'open') {
      // The other side hears "bye" before the channel goes, so it does not try for five minutes.
      void sender
        .send('link', { t: 'bye' })
        .catch(() => undefined)
        .finally(() => this.#clock.set(() => this.#shut(), 200));
    } else this.#shut();
  }

  /** Takes the data channel (the host's own, or the one the guest is given). */
  attach(channel: ChannelLike): void {
    if (this.#channel !== undefined || this.#state === 'closed') return;
    this.#channel = channel;
    channel.binaryType = 'arraybuffer';
    this.#sender = new FrameSender(channel);
    channel.addEventListener('message', (event) => this.#onFrame((event as MessageEvent).data));
    channel.addEventListener('close', () => {
      if (this.#state !== 'closed') this.fail('closed-by-other');
    });
    if (channel.readyState === 'open') void this.#onOpen();
    else channel.addEventListener('open', () => void this.#onOpen());
  }

  /** Ends the link for `failure` (or quietly, for a join that never started). */
  fail(failure: LinkFailure | undefined): void {
    if (this.#state === 'closed') return;
    this.#finish(failure, failure !== undefined);
    this.#shut();
  }

  #finish(failure: LinkFailure | undefined, tell: boolean): void {
    this.#state = 'closed';
    this.#clock.clear(this.#cap);
    this.#clock.clear(this.#dropTimer);
    if (tell || failure === undefined) {
      this.#emit(failure === undefined ? { type: 'close' } : { type: 'close', failure });
    }
  }

  #shut(): void {
    this.#sender?.close();
    try {
      this.#channel?.close();
    } finally {
      this.#peer.close();
    }
  }

  #emit(event: LinkEvent): void {
    for (const listener of [...this.#listeners]) {
      try {
        listener(event);
      } catch {
        // A listener's fault is its own; the link carries on.
      }
    }
  }

  async #sendApp(kind: 'message' | 'bytes', value: unknown, bytes?: Uint8Array): Promise<void> {
    if ((this.#state !== 'open' && this.#state !== 'dropped') || this.#sender === undefined) {
      throw new FrameError('not open');
    }
    return this.#sender.send(kind, value, bytes);
  }

  async #sendCheck(check: Check): Promise<void> {
    await this.#sender?.send('link', check);
  }

  async #onOpen(): Promise<void> {
    if (this.#state !== 'connecting') return;
    this.#state = 'checking';
    if (this.role === 'host') {
      this.#ownValue = newCheckValue();
      await this.#sendCheck({ t: 'commit', c: toBase64(await commitTo(this.#ownValue)) });
    }
  }

  #onFrame(data: unknown): void {
    if (this.#state === 'closed') return;
    let received: ReturnType<FrameReader['take']>;
    try {
      received = this.#reader.take(data);
    } catch {
      this.fail('broken');
      return;
    }
    if (received === undefined) return;
    if (received.kind === 'link') {
      void this.#onCheck(received.value).catch(() => this.fail('broken'));
    } else if (this.#state !== 'open' && this.#state !== 'dropped') {
      this.fail('broken');
    } else if (received.kind === 'bytes') {
      this.#emit({ type: 'bytes', head: received.head, bytes: received.bytes });
    } else {
      this.#emit({ type: 'message', message: received.value });
    }
  }

  async #onCheck(value: unknown): Promise<void> {
    const check = (typeof value === 'object' && value !== null ? value : {}) as Record<
      string,
      unknown
    >;
    if (check.t === 'bye') {
      this.fail('closed-by-other');
      return;
    }
    if (this.#state !== 'checking') throw new FrameError('check');
    if (this.role === 'guest' && check.t === 'commit' && this.#commitment === undefined) {
      this.#commitment = bytesOf(check.c, 32);
      this.#ownValue = newCheckValue();
      await this.#sendCheck({ t: 'value', v: toBase64(this.#ownValue) });
    } else if (this.role === 'host' && check.t === 'value' && this.#ownValue !== undefined) {
      const guestValue = bytesOf(check.v, 16);
      await this.#sendCheck({ t: 'reveal', v: toBase64(this.#ownValue), clock: this.#clock.now() });
      await this.#opened(this.#ownValue, guestValue);
    } else if (
      this.role === 'guest' &&
      check.t === 'reveal' &&
      this.#commitment !== undefined &&
      this.#ownValue !== undefined &&
      typeof check.clock === 'number' &&
      Number.isFinite(check.clock)
    ) {
      const hostValue = bytesOf(check.v, 16);
      if (!sameBytes(await commitTo(hostValue), this.#commitment)) {
        this.fail('words-mismatch');
        return;
      }
      this.#offset = check.clock - this.#clock.now();
      await this.#opened(hostValue, this.#ownValue);
    } else throw new FrameError('check');
  }

  async #opened(hostValue: Uint8Array, guestValue: Uint8Array): Promise<void> {
    const local = fingerprintOf(this.#peer.localDescription?.sdp);
    const remote = fingerprintOf(this.#peer.remoteDescription?.sdp);
    if (local === undefined || remote === undefined) throw new FrameError('check');
    const [host, guest] = this.role === 'host' ? [local, remote] : [remote, local];
    const words = await checkWords(host, guest, hostValue, guestValue);
    if (this.#state !== 'checking') return;
    this.#clock.clear(this.#cap);
    this.#words = words;
    this.#state = 'open';
    this.#emit({ type: 'open', words });
  }

  #onIce(): void {
    const ice = this.#peer.iceConnectionState;
    if (this.#state === 'open' && (ice === 'disconnected' || ice === 'failed')) {
      this.#state = 'dropped';
      this.#dropStart = this.#clock.now();
      this.#lastSlot = Number.NaN;
      this.#emit({ type: 'drop' });
      this.#attempt();
      this.#nextAttempt();
    } else if (this.#state === 'dropped' && (ice === 'connected' || ice === 'completed')) {
      this.#state = 'open';
      this.#clock.clear(this.#dropTimer);
      this.#emit({ type: 'restart' });
    }
  }

  #hostNow(): number {
    return this.#clock.now() + this.#offset;
  }

  #nextAttempt(): void {
    this.#dropTimer = this.#clock.set(() => {
      if (this.#state !== 'dropped') return;
      if (this.#clock.now() - this.#dropStart >= LINK_TIMES.forAtMost) {
        this.fail('gave-up');
        return;
      }
      this.#attempt();
      this.#nextAttempt();
    }, untilNextSlot(this.#hostNow()));
  }

  #attempt(): void {
    const slot = slotAt(this.#hostNow());
    if (slot === this.#lastSlot) return;
    this.#lastSlot = slot;
    const local = fingerprintOf(this.#peer.localDescription?.sdp);
    const remote = fingerprintOf(this.#peer.remoteDescription?.sdp);
    if (local === undefined || remote === undefined) return;
    const facts = {
      secret: this.#kept.secret,
      hostFingerprint: this.role === 'host' ? local : remote,
      guestFingerprint: this.role === 'host' ? remote : local,
      hostCandidates: this.#kept.hostCandidates,
    };
    this.#restarts = this.#restarts
      .then(() =>
        this.#state === 'dropped' ? restartOnce(this.#peer, this.role, slot, facts) : undefined,
      )
      .catch(() => undefined);
  }
}
