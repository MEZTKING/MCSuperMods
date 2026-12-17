import { describe, expect, it } from 'vitest';
import {
  cutFrames,
  FRAME_LIMITS,
  FrameError,
  FrameReader,
  FrameSender,
  payloadOf,
} from '../../../src/renderer/src/session/together/link/frames';
import type { ChannelLike } from '../../../src/renderer/src/session/together/link/link';
import { settle } from './fake-rtc';

function buffer(frame: Uint8Array): ArrayBuffer {
  return frame.slice().buffer;
}

function bytes(n: number, seed = 1): Uint8Array {
  return Uint8Array.from({ length: n }, (_, i) => (i * 31 + seed) & 0xff);
}

describe('frames', () => {
  it('carry a message and bytes with a head across 64 KiB frames, in order', () => {
    const reader = new FrameReader();
    expect(
      reader.take(
        buffer(cutFrames('message', 0, payloadOf('message', { a: 1, b: 'é' }))[0] as Uint8Array),
      ),
    ).toEqual({
      kind: 'message',
      value: { a: 1, b: 'é' },
    });
    const data = bytes(300_000);
    const frames = cutFrames('bytes', 1, payloadOf('bytes', { sha: 'x' }, data));
    expect(frames).toHaveLength(5);
    for (const frame of frames) expect(frame.length).toBeLessThanOrEqual(FRAME_LIMITS.frame);
    let got: ReturnType<FrameReader['take']>;
    for (const frame of frames) got = reader.take(buffer(frame));
    expect(got).toEqual({ kind: 'bytes', head: { sha: 'x' }, bytes: data });
  });

  it('refuse a part out of order, a message skipped and a part that changes its message', () => {
    const frames = cutFrames('bytes', 0, payloadOf('bytes', {}, bytes(200_000)));
    const swapped = new FrameReader();
    expect(() => swapped.take(buffer(frames[1] as Uint8Array))).toThrow(FrameError);
    const skipped = new FrameReader();
    expect(() =>
      skipped.take(buffer(cutFrames('message', 1, payloadOf('message', 1))[0] as Uint8Array)),
    ).toThrow('out of order');
    const changed = new FrameReader();
    changed.take(buffer(frames[0] as Uint8Array));
    const other = cutFrames('message', 0, payloadOf('message', 'x'.repeat(100_000)));
    const second = (other[1] as Uint8Array).slice();
    expect(() => changed.take(buffer(second))).toThrow(FrameError);
  });

  it('refuse text, a short frame, an unknown kind and an unreadable message', () => {
    const reader = new FrameReader();
    expect(() => reader.take('{"a":1}')).toThrow(FrameError);
    expect(() => reader.take(new ArrayBuffer(3))).toThrow(FrameError);
    const unknown = cutFrames('message', 0, payloadOf('message', 1))[0] as Uint8Array;
    unknown[0] = 9;
    expect(() => new FrameReader().take(buffer(unknown))).toThrow(FrameError);
    const broken = cutFrames('message', 0, new TextEncoder().encode('{not json'))[0] as Uint8Array;
    expect(() => new FrameReader().take(buffer(broken))).toThrow('unreadable');
  });

  it('refuse a message over 2 MiB before anything is sent', async () => {
    const channel = new PressureChannel();
    const sender = new FrameSender(channel as unknown as ChannelLike);
    await expect(sender.send('bytes', {}, bytes(FRAME_LIMITS.message))).rejects.toThrow(FrameError);
    await expect(sender.send('message', 'x'.repeat(FRAME_LIMITS.message))).rejects.toThrow('2 MiB');
    expect(channel.sent).toBe(0);
  });
});

/** A channel whose queue only drains when the test says. */
class PressureChannel extends EventTarget {
  readyState = 'open';
  binaryType = 'blob';
  bufferedAmount = 0;
  bufferedAmountLowThreshold = 0;
  sent = 0;
  most = 0;
  send(data: Uint8Array): void {
    this.sent++;
    this.bufferedAmount += data.length;
    this.most = Math.max(this.most, this.bufferedAmount);
  }
  drainTo(amount: number): void {
    this.bufferedAmount = amount;
    if (amount <= this.bufferedAmountLowThreshold)
      this.dispatchEvent(new Event('bufferedamountlow'));
  }
  close(): void {
    this.readyState = 'closed';
  }
}

describe('back-pressure', () => {
  it('pauses above 8 MiB queued and resumes at the 1 MiB mark', async () => {
    const channel = new PressureChannel();
    const sender = new FrameSender(channel as unknown as ChannelLike);
    expect(channel.bufferedAmountLowThreshold).toBe(FRAME_LIMITS.resumeBelow);
    let done = 0;
    const all = Array.from({ length: 6 }, () =>
      sender.send('bytes', {}, bytes(2_000_000)).then(() => done++),
    );
    await settle();
    // Sending stops at the first frame that finds more than 8 MiB queued.
    expect(channel.bufferedAmount).toBeGreaterThan(FRAME_LIMITS.pauseAbove);
    expect(channel.most).toBeLessThanOrEqual(FRAME_LIMITS.pauseAbove + FRAME_LIMITS.frame);
    const paused = channel.sent;
    await settle();
    expect(channel.sent).toBe(paused);
    channel.drainTo(2 * 1024 * 1024);
    await settle();
    expect(channel.sent).toBe(paused);
    channel.drainTo(FRAME_LIMITS.resumeBelow);
    await settle();
    expect(channel.sent).toBeGreaterThan(paused);
    for (let i = 0; i < 10 && done < 6; i++) {
      channel.drainTo(0);
      await settle();
    }
    await Promise.all(all);
    expect(done).toBe(6);
  });

  it('fails what is queued when closed', async () => {
    const channel = new PressureChannel();
    channel.bufferedAmount = FRAME_LIMITS.pauseAbove + 1;
    const sender = new FrameSender(channel as unknown as ChannelLike);
    const waiting = sender.send('message', { a: 1 });
    sender.close();
    await expect(waiting).rejects.toThrow('closed');
    await expect(sender.send('message', 1)).rejects.toThrow('closed');
  });
});
