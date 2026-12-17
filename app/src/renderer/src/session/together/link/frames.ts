/**
 * Framing on the link's one data channel (ADR 0162 D4 and D-i as found, B1476): JSON messages
 * and binary chunks cut into frames of at most 64 KiB (B1471's TQ1: `maxMessageSize` is
 * 262,144 and 64 KiB frames were fastest), each with a kind, the message's sequence number and
 * the part's place. The channel is ordered and reliable, so anything out of order, a part
 * missing or too many parts is a broken or hostile other side and ends the link.
 *
 * Sending pauses while the channel holds more than 8 MiB (its queue fails at 16 MiB) and
 * resumes at `bufferedamountlow`, set at 1 MiB. A message over 2 MiB is refused before
 * anything is sent.
 *
 * @packageDocumentation
 */

import type { ChannelLike } from './link';

/** The link's sizes (ADR 0162 D4 as found). */
export const FRAME_LIMITS = {
  frame: 64 * 1024,
  message: 2 * 1024 * 1024,
  pauseAbove: 8 * 1024 * 1024,
  resumeBelow: 1024 * 1024,
} as const;

/** What a frame carries: the link's own words, an app message or app bytes with a head. */
export type FrameKind = 'link' | 'message' | 'bytes';

const KINDS: readonly FrameKind[] = ['link', 'message', 'bytes'];
const HEAD = 9;
const PART = FRAME_LIMITS.frame - HEAD;
const MOST_PARTS = Math.ceil((FRAME_LIMITS.message + 4 + 1024) / PART);
const enc = new TextEncoder();
const dec = new TextDecoder('utf-8', { fatal: true });

/** A whole message received. */
export type Received =
  | { readonly kind: 'link' | 'message'; readonly value: unknown }
  | { readonly kind: 'bytes'; readonly head: unknown; readonly bytes: Uint8Array };

/** A frame or message refused (internal words; the link says `broken` in plain words). */
export class FrameError extends Error {}

/** The payload of a message: JSON as UTF-8, or the head's length, the head and the bytes. */
export function payloadOf(kind: FrameKind, value: unknown, bytes?: Uint8Array): Uint8Array {
  const json = enc.encode(JSON.stringify(value) ?? 'null');
  if (kind !== 'bytes') return json;
  const data = bytes ?? new Uint8Array(0);
  const all = new Uint8Array(4 + json.length + data.length);
  new DataView(all.buffer).setUint32(0, json.length);
  all.set(json, 4);
  all.set(data, 4 + json.length);
  return all;
}

/** The frames of one message, numbered `seq`. */
export function cutFrames(kind: FrameKind, seq: number, payload: Uint8Array): Uint8Array[] {
  if (payload.length > FRAME_LIMITS.message) {
    throw new FrameError('over 2 MiB');
  }
  const parts = Math.max(1, Math.ceil(payload.length / PART));
  const frames: Uint8Array[] = [];
  for (let part = 0; part < parts; part++) {
    const slice = payload.subarray(part * PART, (part + 1) * PART);
    const frame = new Uint8Array(HEAD + slice.length);
    const view = new DataView(frame.buffer);
    view.setUint8(0, KINDS.indexOf(kind));
    view.setUint32(1, seq >>> 0);
    view.setUint16(5, part);
    view.setUint16(7, parts);
    frame.set(slice, HEAD);
    frames.push(frame);
  }
  return frames;
}

/**
 * Puts frames back into messages. `take` returns a whole message, `undefined` while one is
 * still coming, or throws {@link FrameError} for anything out of order or malformed.
 */
export class FrameReader {
  #seq = 0;
  #parts: Uint8Array[] = [];
  #kind = -1;
  #count = 0;

  take(data: unknown): Received | undefined {
    if (!(data instanceof ArrayBuffer) || data.byteLength < HEAD) {
      throw new FrameError('short');
    }
    const view = new DataView(data);
    const kind = view.getUint8(0);
    const seq = view.getUint32(1);
    const part = view.getUint16(5);
    const parts = view.getUint16(7);
    if (KINDS[kind] === undefined || parts === 0 || parts > MOST_PARTS) {
      throw new FrameError('kind');
    }
    if (seq !== this.#seq || part !== this.#parts.length) {
      throw new FrameError('out of order');
    }
    if (part > 0 && (kind !== this.#kind || parts !== this.#count)) {
      throw new FrameError('part');
    }
    if (data.byteLength > FRAME_LIMITS.frame) throw new FrameError('long');
    this.#kind = kind;
    this.#count = parts;
    this.#parts.push(new Uint8Array(data, HEAD));
    if (this.#parts.length < parts) return undefined;
    const payload = join(this.#parts);
    this.#parts = [];
    this.#seq = (this.#seq + 1) >>> 0;
    if (payload.length > FRAME_LIMITS.message) throw new FrameError('long');
    return decode(KINDS[kind] ?? 'link', payload);
  }
}

function join(parts: readonly Uint8Array[]): Uint8Array {
  const all = new Uint8Array(parts.reduce((n, p) => n + p.length, 0));
  let at = 0;
  for (const part of parts) {
    all.set(part, at);
    at += part.length;
  }
  return all;
}

function decode(kind: FrameKind, payload: Uint8Array): Received {
  try {
    if (kind !== 'bytes') return { kind, value: JSON.parse(dec.decode(payload)) };
    const length = new DataView(payload.buffer, payload.byteOffset).getUint32(0);
    if (4 + length > payload.length) throw new RangeError('head');
    const head = JSON.parse(dec.decode(payload.subarray(4, 4 + length)));
    return { kind, head, bytes: payload.slice(4 + length) };
  } catch {
    throw new FrameError('unreadable');
  }
}

/**
 * Sends messages over a channel in frames, in order, pausing above 8 MiB of `bufferedAmount`
 * and resuming at `bufferedamountlow` (1 MiB).
 */
export class FrameSender {
  readonly #channel: ChannelLike;
  #seq = 0;
  #queue: { frames: Uint8Array[]; done: () => void; fail: (error: unknown) => void }[] = [];
  #pumping = false;
  #closed = false;

  constructor(channel: ChannelLike) {
    this.#channel = channel;
    channel.bufferedAmountLowThreshold = FRAME_LIMITS.resumeBelow;
  }

  /** Queues a message; resolves once its last frame is handed to the channel. */
  send(kind: FrameKind, value: unknown, bytes?: Uint8Array): Promise<void> {
    if (this.#closed) return Promise.reject(new FrameError('closed'));
    let frames: Uint8Array[];
    try {
      frames = cutFrames(kind, this.#seq, payloadOf(kind, value, bytes));
    } catch (error) {
      return Promise.reject(error);
    }
    this.#seq = (this.#seq + 1) >>> 0;
    return new Promise((done, fail) => {
      this.#queue.push({ frames, done, fail });
      void this.#pump();
    });
  }

  /** Fails every queued message; nothing more is sent. */
  close(): void {
    this.#closed = true;
    for (const item of this.#queue.splice(0)) item.fail(new FrameError('closed'));
  }

  async #pump(): Promise<void> {
    if (this.#pumping) return;
    this.#pumping = true;
    try {
      while (!this.#closed) {
        const item = this.#queue[0];
        if (item === undefined) break;
        const frame = item.frames.shift();
        if (frame === undefined) {
          this.#queue.shift();
          item.done();
          continue;
        }
        if (this.#channel.bufferedAmount > FRAME_LIMITS.pauseAbove) await this.#drained();
        if (this.#closed) break;
        try {
          this.#channel.send(frame);
        } catch (error) {
          // A send that throws leaves the other side short of a frame: nothing more can follow.
          this.#queue.shift();
          item.fail(error);
          this.close();
        }
      }
    } finally {
      this.#pumping = false;
    }
  }

  #drained(): Promise<void> {
    return new Promise((resolve) => {
      const go = () => {
        this.#channel.removeEventListener('bufferedamountlow', go);
        this.#channel.removeEventListener('close', go);
        resolve();
      };
      this.#channel.addEventListener('bufferedamountlow', go);
      this.#channel.addEventListener('close', go);
    });
  }
}
