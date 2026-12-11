/**
 * A moving picture as Bedrock plays it (ADR 0155 D12; B1313): its frames in the order they are
 * drawn, each for Java's `frametime` in ticks (Bedrock's `ticks_per_frame`), without blending.
 *
 * @packageDocumentation
 */

import type { Json } from '@msm/plugin-api';
import { useEffect, useState } from 'react';
import { flipbookTicks, ON_BEDROCK_WORDS } from '../on-bedrock-model';
import { type ReadProjectAsset, readAssetPath, usePictureUrl } from './shared';

/** Milliseconds a tick. */
const TICK_MS = 50;

/** One moving picture, `java` its project path. */
export function FlipbookView(props: { java: string; readProjectAsset: ReadProjectAsset }) {
  const url = usePictureUrl(props.readProjectAsset, props.java);
  const [ticks, setTicks] = useState(1);
  const [frames, setFrames] = useState(1);
  const [frame, setFrame] = useState(0);
  useEffect(() => {
    let live = true;
    void readAssetPath(props.readProjectAsset, `${props.java}.mcmeta`).then((bytes) => {
      if (!live || bytes === null) return;
      try {
        setTicks(flipbookTicks(JSON.parse(new TextDecoder().decode(bytes)) as Json));
      } catch {
        setTicks(1);
      }
    });
    return () => {
      live = false;
    };
  }, [props.java, props.readProjectAsset]);
  useEffect(() => {
    if (frames <= 1) return;
    const timer = setInterval(() => setFrame((at) => (at + 1) % frames), ticks * TICK_MS);
    return () => clearInterval(timer);
  }, [frames, ticks]);
  return (
    <div className="flex items-center gap-3" data-testid="on-bedrock-flipbook">
      <div className="size-16 overflow-hidden rounded border border-border bg-bg">
        {url !== undefined && (
          <img
            alt=""
            src={url}
            className="w-16 max-w-none [image-rendering:pixelated]"
            style={{ transform: `translateY(-${frame * 64}px)` }}
            onLoad={(event) => {
              const image = event.currentTarget;
              if (image.naturalWidth > 0) {
                setFrames(Math.max(1, Math.floor(image.naturalHeight / image.naturalWidth)));
              }
            }}
          />
        )}
      </div>
      <p className="text-sm text-muted">{ON_BEDROCK_WORDS.moves(ticks)}</p>
    </div>
  );
}
