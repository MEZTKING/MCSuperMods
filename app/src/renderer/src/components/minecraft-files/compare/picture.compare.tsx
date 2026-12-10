/**
 * Compare a picture (ADR 0150 D7, B1225): Minecraft's and the user's side by side at the same
 * scale, pixel-sharp; a moving picture's frames step together, at Minecraft's timing, and stand
 * still under reduced motion.
 *
 * @packageDocumentation
 */

import { utf8 } from '@msm/core';
import { useEffect, useMemo, useState } from 'react';
import type { CompareEntry, CompareSubject } from './index';

/** A PNG's size from its header; `null` when the bytes are not a PNG. */
function pngSize(bytes: Uint8Array): { width: number; height: number } | null {
  if (bytes.length < 24 || bytes[0] !== 0x89 || bytes[1] !== 0x50) return null;
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  return { width: view.getUint32(16), height: view.getUint32(20) };
}

/** A PNG as a `data:` URL (the renderer's CSP allows `data:` images). */
function pngDataUrl(bytes: Uint8Array): string {
  let binary = '';
  for (let index = 0; index < bytes.length; index += 0x8000) {
    binary += String.fromCharCode(...bytes.subarray(index, index + 0x8000));
  }
  return `data:image/png;base64,${btoa(binary)}`;
}

/** The widest a frame is drawn, in CSS pixels. */
const MOST_WIDTH = 160;
/** A game tick, in milliseconds. */
const TICK_MS = 50;

/** A picture's frames: a square strip with an animation sidecar is a moving picture. */
export interface PictureFrames {
  readonly width: number;
  readonly height: number;
  readonly frames: number;
  /** Ticks a frame. */
  readonly frameTime: number;
}

/** The frames of a PNG and its sidecar; `null` when the bytes are not a PNG. */
export function pictureFrames(
  bytes: Uint8Array | null,
  meta: Uint8Array | null | undefined,
): PictureFrames | null {
  const size = bytes === null ? null : pngSize(bytes);
  if (size === null || size.width === 0) return null;
  let animation: { frametime?: unknown } | null = null;
  if (meta !== null && meta !== undefined) {
    try {
      const parsed = JSON.parse(utf8.decode(meta)) as { animation?: unknown };
      if (typeof parsed.animation === 'object' && parsed.animation !== null) {
        animation = parsed.animation as { frametime?: unknown };
      }
    } catch {
      animation = null;
    }
  }
  const strip = size.height > size.width && size.height % size.width === 0;
  const frames = animation !== null && strip ? size.height / size.width : 1;
  const frameTime =
    typeof animation?.frametime === 'number' && animation.frametime >= 1
      ? Math.floor(animation.frametime)
      : 1;
  return { width: size.width, height: size.height, frames, frameTime };
}

/** The one scale both pictures are drawn at: whole pixels up to {@link MOST_WIDTH}. */
export function commonScale(widths: readonly number[]): number {
  const widest = Math.max(1, ...widths);
  const fit = MOST_WIDTH / widest;
  return fit >= 1 ? Math.min(8, Math.floor(fit)) : fit;
}

function reducedMotion(): boolean {
  return globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches === true;
}

function Picture(props: {
  label: string;
  bytes: Uint8Array | null;
  frames: PictureFrames | null;
  scale: number;
  tick: number;
  testId: string;
}) {
  const url = useMemo(() => (props.bytes === null ? null : pngDataUrl(props.bytes)), [props.bytes]);
  const { frames, scale } = props;
  return (
    <figure className="flex flex-col items-center gap-1" data-testid={props.testId}>
      {url === null || frames === null ? (
        <p className="text-muted text-sm">This picture could not be read.</p>
      ) : (
        <div
          role="img"
          aria-label={props.label}
          data-frame={Math.floor(props.tick / frames.frameTime) % frames.frames}
          style={{
            width: frames.width * scale,
            height: (frames.height / frames.frames) * scale,
            backgroundImage: `url(${url})`,
            backgroundSize: `${frames.width * scale}px ${frames.height * scale}px`,
            backgroundPosition: `0 -${
              (Math.floor(props.tick / frames.frameTime) % frames.frames) *
              (frames.height / frames.frames) *
              scale
            }px`,
            imageRendering: 'pixelated',
          }}
          className="border border-border"
        />
      )}
      <figcaption className="text-sm">{props.label}</figcaption>
    </figure>
  );
}

/** The two pictures side by side. */
export function PictureCompare({ subject }: { subject: CompareSubject }) {
  const minecraft = pictureFrames(subject.minecraft, subject.minecraftMeta);
  const yours = pictureFrames(subject.yours, subject.yoursMeta);
  const scale = commonScale([minecraft?.width ?? 0, yours?.width ?? 0]);
  const moving = (minecraft?.frames ?? 1) > 1 || (yours?.frames ?? 1) > 1;
  const [tick, setTick] = useState(0);
  useEffect(() => {
    if (!moving || reducedMotion()) return;
    const timer = setInterval(() => setTick((value) => value + 1), TICK_MS);
    return () => clearInterval(timer);
  }, [moving]);
  return (
    <div className="flex flex-wrap items-end gap-6" data-testid="compare-pictures">
      {subject.minecraft === null ? (
        <p className="text-muted text-sm" data-testid="compare-minecraft-missing">
          Minecraft&apos;s picture could not be read from your game.
        </p>
      ) : (
        <Picture
          label="Minecraft's"
          bytes={subject.minecraft}
          frames={minecraft}
          scale={scale}
          tick={tick}
          testId="compare-minecraft"
        />
      )}
      <Picture
        label="Yours"
        bytes={subject.yours}
        frames={yours}
        scale={scale}
        tick={tick}
        testId="compare-yours"
      />
    </div>
  );
}

export const compare: CompareEntry = {
  id: 'picture',
  place: 'side-by-side',
  order: 0,
  accepts: (subject) => subject.packPath.endsWith('.png'),
  component: PictureCompare,
};
