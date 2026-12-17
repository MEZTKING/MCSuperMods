/**
 * What the runners of working together share (ADR 0162 D4 and D-n as found, brief B1479): a
 * file's bytes moved by SHA-256 in chunks of at most 60 KiB (one 64 KiB frame each), asked for
 * only when this copy does not already hold them, checked by their SHA-256 before anyone uses
 * them; the link's outbox, which keeps messages in order and holds what could not be handed to a
 * dropped link until **Try again** brings it back; how far a copy's state is accounted for by
 * the changes already numbered or sent; and a link's options from main's ICE configuration.
 *
 * Both sides use the transfer: a guest asks the host for the mod's files when it joins and for
 * the bytes of other people's changes; the host asks a guest for the bytes its changes wrote,
 * including a picture replaced with no command (D-n). Nothing here reads or writes a disk: the
 * bytes come from the session's port (`TogetherSessionPort.bytes`) or the other side.
 *
 * @packageDocumentation
 */

import {
  type AddressedOperation,
  address,
  applyTo,
  chunksOf,
  decodeChunk,
  encodeChunk,
  type HelloMismatch,
  messageText,
  TOGETHER_LIMITS,
  type TogetherMessage,
} from '@msm/core/together';
import type { Project } from '@msm/plugin-api';
import type { TogetherLinkConfig } from '../../../../shared/together';
import type { IceChoice, LinkOptions, TogetherLink } from './link/link';

/** The head of every binary chunk on the link; the chunk's own header says the rest. */
export const CHUNK_HEAD = /* @__PURE__ */ Object.freeze({ type: 'chunk' });

/** How many received bytes a transfer keeps for later asks (the rest are asked for again). */
export const TRANSFER_CACHE_BYTES = 64 * 1024 * 1024;

/** How many files one byte request asks for at most, under the protocol's limit. */
const REQUEST_FILES = Math.min(TOGETHER_LIMITS.requestFiles, 1_000);

/** The SHA-256 of `bytes`, lower-case hex. */
export async function sha256Hex(bytes: Uint8Array): Promise<string> {
  const digest = new Uint8Array(
    await crypto.subtle.digest('SHA-256', bytes as Uint8Array<ArrayBuffer>),
  );
  let hex = '';
  for (const byte of digest) hex += byte.toString(16).padStart(2, '0');
  return hex;
}

/** The other side does not hold the bytes asked for. */
export class BytesGoneError extends Error {
  readonly sha256: string;

  constructor(sha256: string) {
    super('The other computer no longer has those bytes.');
    this.name = 'BytesGoneError';
    this.sha256 = sha256;
  }
}

/** Bytes that broke the protocol: not asked for, out of order or not matching their SHA-256. */
export class TransferError extends Error {
  constructor(reason: string) {
    super(`Bytes that could not be used arrived: ${reason}.`);
    this.name = 'TransferError';
  }
}

/** One message or chunk waiting in an {@link Outbox}. */
interface OutItem {
  readonly kind: 'message' | 'bytes';
  readonly value: unknown;
  readonly bytes?: Uint8Array;
  readonly done: () => void;
  readonly failed: (error: unknown) => void;
}

/**
 * One link's outgoing messages and chunks, sent one after another in the order given. While the
 * link is dropped, what it would not take waits and is sent again, in order, after the restart
 * ({@link resume}): so a guest's unsent changes reach the host after **Try again** and are
 * checked there by the clash rule (ADR 0162 D7 as found).
 */
export class Outbox {
  readonly #link: Pick<TogetherLink, 'send' | 'sendBytes' | 'state'>;
  readonly #queue: OutItem[] = [];
  #pumping = false;
  #held = false;
  #closed = false;
  readonly #drains = new Set<() => void>();

  constructor(link: Pick<TogetherLink, 'send' | 'sendBytes' | 'state'>) {
    this.#link = link;
  }

  /** Messages and chunks not yet handed to the link. */
  get waiting(): number {
    return this.#queue.length;
  }

  /**
   * Queues a message. Resolves when the link has taken it.
   *
   * @throws `TogetherMessageError` At once, when the message is bigger than one may be.
   */
  send(message: TogetherMessage): Promise<void> {
    messageText(message);
    return this.#push('message', message);
  }

  /** Queues a chunk of bytes with its head. */
  sendBytes(head: unknown, bytes: Uint8Array): Promise<void> {
    return this.#push('bytes', head, bytes);
  }

  /** The link is back after a drop: what waited is sent again, in order. */
  resume(): void {
    this.#held = false;
    void this.#pump();
  }

  /** Resolves when everything queued so far has been handed over (or the outbox closed). */
  drained(): Promise<void> {
    if (this.#queue.length === 0 || this.#closed) return Promise.resolve();
    return new Promise<void>((resolve) => this.#drains.add(resolve));
  }

  /** Drops everything waiting. */
  close(): void {
    this.#closed = true;
    for (const item of this.#queue.splice(0)) item.failed(new Error('The link has closed.'));
    this.#wakeDrains();
  }

  #wakeDrains(): void {
    for (const resolve of [...this.#drains]) resolve();
    this.#drains.clear();
  }

  #push(kind: 'message' | 'bytes', value: unknown, bytes?: Uint8Array): Promise<void> {
    if (this.#closed) return Promise.reject(new Error('The link has closed.'));
    return new Promise<void>((done, failed) => {
      this.#queue.push({ kind, value, ...(bytes === undefined ? {} : { bytes }), done, failed });
      void this.#pump();
    });
  }

  async #pump(): Promise<void> {
    if (this.#pumping) return;
    this.#pumping = true;
    try {
      while (!this.#held && !this.#closed && this.#queue.length > 0) {
        const item = this.#queue[0] as OutItem;
        try {
          if (item.kind === 'message') await this.#link.send(item.value);
          else await this.#link.sendBytes(item.value, item.bytes ?? new Uint8Array(0));
        } catch (error) {
          const state = this.#link.state;
          if (state === 'dropped' || state === 'connecting' || state === 'checking') {
            // Held until the link is back; nothing after it goes first.
            this.#held = true;
            break;
          }
          this.#queue.shift();
          item.failed(error);
          continue;
        }
        this.#queue.shift();
        item.done();
      }
      if (this.#queue.length === 0) this.#wakeDrains();
    } finally {
      this.#pumping = false;
    }
  }
}

/** Where a transfer finds bytes this copy holds, by SHA-256. */
export type BytesLookup = (sha256: string) => Uint8Array | undefined;

interface Incoming {
  size: number;
  buffer: Uint8Array | undefined;
  got: number;
  readonly waiters: { resolve: (bytes: Uint8Array) => void; reject: (error: unknown) => void }[];
}

/**
 * Bytes by SHA-256 over one link, both ways: {@link fetch} asks the other side for what this
 * copy lacks and checks each file's SHA-256 before handing it over; {@link serve} answers the
 * other side's asks from what this copy holds, in chunks.
 */
export class Transfer {
  readonly #out: Outbox;
  readonly #lookup: BytesLookup;
  readonly #incoming = new Map<string, Incoming>();
  readonly #cache = new Map<string, Uint8Array>();
  #cached = 0;
  #received = 0;
  #closed: Error | null = null;

  /**
   * @param out - The link's outbox.
   * @param lookup - The bytes this copy holds (the session's port first).
   */
  constructor(out: Outbox, lookup: BytesLookup) {
    this.#out = out;
    this.#lookup = lookup;
  }

  /** The bytes received over this link so far, for the join's progress. */
  get received(): number {
    return this.#received;
  }

  /** Bytes this copy holds by SHA-256: the session's, or received here and kept. */
  get(sha256: string): Uint8Array | undefined {
    return this.#lookup(sha256) ?? this.#cache.get(sha256);
  }

  /**
   * The bytes of each SHA-256, asked of the other side for those this copy does not hold.
   *
   * @throws {@link BytesGoneError} When the other side no longer holds one.
   * @throws {@link TransferError} When bytes arrive that do not match their SHA-256.
   */
  async fetch(shas: Iterable<string>): Promise<Map<string, Uint8Array>> {
    const wanted = [...new Set(shas)];
    const waits: Promise<void>[] = [];
    const ask: string[] = [];
    const found = new Map<string, Uint8Array>();
    for (const sha256 of wanted) {
      const held = this.get(sha256);
      if (held !== undefined) {
        found.set(sha256, held);
        continue;
      }
      let incoming = this.#incoming.get(sha256);
      if (incoming === undefined) {
        if (this.#closed !== null) throw this.#closed;
        incoming = { size: -1, buffer: undefined, got: 0, waiters: [] };
        this.#incoming.set(sha256, incoming);
        ask.push(sha256);
      }
      const into = incoming;
      waits.push(
        new Promise<Uint8Array>((resolve, reject) => into.waiters.push({ resolve, reject })).then(
          (bytes) => {
            found.set(sha256, bytes);
          },
        ),
      );
    }
    for (let start = 0; start < ask.length; start += REQUEST_FILES) {
      void this.#out
        .send({ type: 'bytes-request', sha256: ask.slice(start, start + REQUEST_FILES) })
        .catch((error: unknown) => {
          for (const sha256 of ask.slice(start, start + REQUEST_FILES)) this.#fail(sha256, error);
        });
    }
    await Promise.all(waits);
    return found;
  }

  /** One file's bytes, as {@link fetch}. */
  async fetchOne(sha256: string): Promise<Uint8Array> {
    const found = await this.fetch([sha256]);
    return found.get(sha256) as Uint8Array;
  }

  /**
   * A binary chunk from the link.
   *
   * @throws {@link TransferError} Or `ChunkError` for a chunk that breaks the protocol; the
   *   caller ends the link with that person.
   */
  receive(head: unknown, frame: Uint8Array): void {
    if (
      typeof head !== 'object' ||
      head === null ||
      (head as { type?: unknown }).type !== CHUNK_HEAD.type
    ) {
      throw new TransferError('a chunk without its head');
    }
    const chunk = decodeChunk(frame);
    const incoming = this.#incoming.get(chunk.sha256);
    if (incoming === undefined) throw new TransferError('bytes that were not asked for');
    if (incoming.buffer === undefined) {
      if (chunk.offset !== 0) throw new TransferError('a file that did not start at its start');
      incoming.size = chunk.size;
      incoming.buffer = new Uint8Array(chunk.size);
    }
    if (chunk.size !== incoming.size || chunk.offset !== incoming.got) {
      throw new TransferError('a file out of order');
    }
    incoming.buffer.set(chunk.bytes, chunk.offset);
    incoming.got += chunk.bytes.length;
    this.#received += chunk.bytes.length;
    if (incoming.got < incoming.size) return;
    const bytes = incoming.buffer;
    this.#incoming.delete(chunk.sha256);
    void sha256Hex(bytes).then((actual) => {
      if (actual !== chunk.sha256) {
        const error = new TransferError('a file that does not match its SHA-256');
        for (const waiter of incoming.waiters) waiter.reject(error);
        return;
      }
      this.#keep(chunk.sha256, bytes);
      for (const waiter of incoming.waiters) waiter.resolve(bytes);
    });
  }

  /** The other side said it does not hold `sha256`. */
  gone(sha256: string): void {
    this.#fail(sha256, new BytesGoneError(sha256));
  }

  /**
   * Answers the other side's ask: each file's chunks, or `bytes-gone` for one this copy does
   * not hold. Only what `lookup` holds is ever sent (the mod's own files and the bytes of its
   * changes; never `.msm/`, `original/` or anything else, ADR 0162 D4).
   */
  async serve(shas: readonly string[]): Promise<void> {
    for (const sha256 of shas) {
      if (this.#closed !== null) return;
      const bytes = this.get(sha256);
      if (bytes === undefined) {
        await this.#out.send({ type: 'bytes-gone', sha256 }).catch(() => undefined);
        continue;
      }
      for (const chunk of chunksOf(sha256, bytes)) {
        try {
          await this.#out.sendBytes(CHUNK_HEAD, encodeChunk(chunk));
        } catch {
          return;
        }
      }
    }
  }

  /** The link has gone: every ask still open fails. */
  close(): void {
    this.#closed = new Error('The link has closed.');
    for (const sha256 of [...this.#incoming.keys()]) this.#fail(sha256, this.#closed);
  }

  #fail(sha256: string, error: unknown): void {
    const incoming = this.#incoming.get(sha256);
    if (incoming === undefined) return;
    this.#incoming.delete(sha256);
    for (const waiter of incoming.waiters) waiter.reject(error);
  }

  #keep(sha256: string, bytes: Uint8Array): void {
    if (this.#cache.has(sha256) || bytes.byteLength > TRANSFER_CACHE_BYTES) return;
    this.#cache.set(sha256, bytes);
    this.#cached += bytes.byteLength;
    for (const [key, value] of this.#cache) {
      if (this.#cached <= TRANSFER_CACHE_BYTES) break;
      this.#cache.delete(key);
      this.#cached -= value.byteLength;
    }
  }
}

/**
 * How far a copy's state is accounted for: the state after every change this runner has
 * numbered (the host) or sent and applied (a guest). The session's port sends local changes a
 * moment after they are made, so before someone else's change is applied the runner waits until
 * every local change made so far has reached it ({@link settled}): a change is never numbered
 * out of the order the copy made it in.
 */
export class Accounted {
  #state: Project;
  readonly #current: () => Project;
  readonly #waiters = new Set<() => void>();

  /**
   * @param current - The copy's state now (`TogetherSessionPort.state`).
   */
  constructor(current: () => Project) {
    this.#current = current;
    this.#state = current();
  }

  /** The state accounted for. */
  get state(): Project {
    return this.#state;
  }

  /** A local change reached the runner: its operations, on the state accounted for. */
  local(ops: readonly AddressedOperation[]): void {
    let next: Project;
    try {
      next = ops.length === 0 ? this.#state : applyTo(this.#state, ops);
    } catch {
      next = this.#current();
    }
    this.#state = next;
    this.#adopt();
    for (const wake of [...this.#waiters]) wake();
  }

  /** The runner applied someone else's change (or a rebase): the copy's state is accounted for. */
  applied(): void {
    this.#state = this.#current();
  }

  /** Whether every local change made so far has reached the runner. */
  get isSettled(): boolean {
    return this.#adopt();
  }

  /**
   * Resolves once every local change made so far has reached the runner, or after `limitMs`
   * (a local change the session never sent is then taken as it is).
   */
  async settled(limitMs = 2_000): Promise<void> {
    const end = Date.now() + limitMs;
    while (!this.#adopt()) {
      if (Date.now() >= end) {
        this.#state = this.#current();
        return;
      }
      await new Promise<void>((resolve) => {
        const wake = () => {
          this.#waiters.delete(wake);
          clearTimeout(timer);
          resolve();
        };
        const timer = setTimeout(wake, 20);
        this.#waiters.add(wake);
      });
    }
  }

  /** Takes the copy's own state when it is the one accounted for, so later checks are quick. */
  #adopt(): boolean {
    const now = this.#current();
    if (now === this.#state) return true;
    if (address(this.#state, now).length > 0) return false;
    this.#state = now;
    return true;
  }
}

/** A label fit to send: one line, trimmed, never empty (the protocol refuses an empty one). */
export function sendableLabel(label: string): string {
  const line = label
    // biome-ignore lint/suspicious/noControlCharactersInRegex: control characters are removed.
    .replace(/[\u0000-\u001f\u007f\u2028\u2029]+/g, ' ')
    .trim()
    .slice(0, TOGETHER_LIMITS.textCharacters)
    .trim();
  return line === '' ? 'Change' : line;
}

/**
 * A link's options from main's ICE configuration (`together:link`): the connection is made with
 * main's configuration as it is, and the choice it was made from is told to the link for its time
 * caps and the failure's words. Nothing here keeps or shows the relay's password.
 */
export function linkOptionsFrom(config: TogetherLinkConfig, name: string): LinkOptions {
  let stun: string | null = null;
  let relay: IceChoice['relay'];
  for (const server of config.iceServers) {
    const first = server.urls[0] ?? '';
    if (/^stuns?:/i.test(first)) stun ??= first;
    else if (/^turns?:/i.test(first)) {
      relay ??= {
        address: first,
        username: server.username ?? '',
        password: server.credential ?? '',
        only: config.iceTransportPolicy === 'relay',
      };
    }
  }
  const rtc: RTCConfiguration = {
    iceServers: config.iceServers.map((server) => ({ ...server, urls: [...server.urls] })),
    ...(config.iceTransportPolicy === 'relay' ? { iceTransportPolicy: 'relay' as const } : {}),
  };
  return {
    name,
    ice: relay === undefined ? { stun } : { stun, relay },
    createPeer: () => new RTCPeerConnection(rtc) as never,
  };
}

/** A promise with its resolve, for answers that come later as messages. */
export function later<T>(): {
  promise: Promise<T>;
  resolve: (value: T) => void;
  reject: (error: unknown) => void;
} {
  let resolve!: (value: T) => void;
  let reject!: (error: unknown) => void;
  const promise = new Promise<T>((yes, no) => {
    resolve = yes;
    reject = no;
  });
  return { promise, resolve, reject };
}

/** What a copy says of itself in its hello (ADR 0162 D4, D-k): the rest comes from the runner. */
export interface HelloFacts {
  /** The MCSuperMods version. */
  app: string;
  /** The target ids it knows. */
  targets: string[];
  /** The plugins it has with their versions (the host: those the mod uses). */
  plugins: { id: string; version: string }[];
}

/**
 * Where the runners hand presence messages (ADR 0162 D4, D11; the store is brief B1480's
 * `presence/feed.ts`, `PresenceFeed`, of the same shape): each checked message with who sent it,
 * and each person who left.
 */
export interface PresenceFeedLike {
  receive(from: string, message: unknown): void;
  left(person: string): void;
}

/** Where the runners hand text holds (ADR 0162 D5; brief B1482's `holds/`), of the same shape. */
export interface HoldFeedLike {
  receive(from: string, message: unknown): void;
  left(person: string): void;
}

/** This copy's own presence, as B1480's `onLocalPresence`: each message to send, until stopped. */
export type LocalPresence = (send: (message: unknown) => void) => () => void;

/** Target ids as people say them: `mc-<version>` is "Minecraft <version>". */
function minecraft(targets: readonly string[]): string {
  const names = targets.map((target) => target.replace(/^mc-/, ''));
  return `Minecraft ${names.join(', ')}`;
}

/**
 * Why a join stops (ADR 0162 D4, D-k), in words, for the person reading: the guest
 * ("Ann has MCSuperMods 1.5.40; you have 1.5.38. Update to join.") or the host.
 *
 * @param mismatch - What `compareHello(host, guest)` found.
 * @param other - The other person's name.
 * @param reader - Whose screen the words are for.
 */
export function helloWords(
  mismatch: HelloMismatch,
  other: string,
  reader: 'host' | 'guest',
): string {
  const guest = reader === 'guest';
  switch (mismatch.reason) {
    case 'app':
      return guest
        ? `${other} has MCSuperMods ${mismatch.host}; you have ${mismatch.guest}. Update to join.`
        : `${other} has MCSuperMods ${mismatch.guest}; you have ${mismatch.host}. You both need the same version to work together.`;
    case 'protocol':
      return `${other}'s MCSuperMods works together in another way. You both need the same version.`;
    case 'targets':
      return guest
        ? `This mod is for ${minecraft(mismatch.missing)}, which your MCSuperMods does not have. Update to join.`
        : `${other}'s MCSuperMods does not have ${minecraft(mismatch.missing)}, which this mod is for.`;
    case 'plugin-version': {
      const first = mismatch.plugins[0] as { id: string; host: string; guest: string };
      return guest
        ? `${other} has the ${first.id} plugin ${first.host}; you have ${first.guest}. You both need the same version of it.`
        : `${other} has the ${first.id} plugin ${first.guest}; you have ${first.host}. You both need the same version of it.`;
    }
  }
}
