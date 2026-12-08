/**
 * The picture of a flow or starter card in New project and the Creator's flow picker (ADR 0143
 * D5, D8): the flow's look (`FLOW_CARDS`' `picture`) drawn as a card still by `lookStill`, the
 * way Home's cards draw theirs, at the box's device pixels and shown pixel for pixel. A
 * skeleton keeps the box's size until the still is drawn (ADR 0129 D5), and nothing is drawn
 * before the card comes near the view (an `IntersectionObserver`; none at all where there is
 * no observer, as in the unit tests). A flow without a look shows the empty box.
 *
 * @packageDocumentation
 */

import { useEffect, useRef, useState } from 'react';
import { stillSizeFor } from '../../showcase/drawn-still';
import { FLOW_CARDS } from '../../showcase/flow-clips';
import { lookStill } from '../home/gallery/card-picture';
import { pixelImageClass } from '../home/gallery/card-style';

/** The card picture's box in CSS pixels (a 242-pixel card less its edges, 16:10). */
const BOX = { width: 240, height: 150 } as const;

/** Props of {@link LookPicture}. */
export interface LookPictureProps {
  /** The flow or starter whose look is drawn. */
  readonly flowId: string;
}

/** A card's look, drawn when the card comes near the view. */
export default function LookPicture(props: LookPictureProps) {
  const look = FLOW_CARDS[props.flowId]?.picture;
  const box = useRef<HTMLSpanElement | null>(null);
  const [near, setNear] = useState(false);
  const [url, setUrl] = useState<string | null>(null);
  useEffect(() => {
    const element = box.current;
    if (element === null || typeof IntersectionObserver === 'undefined') return;
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) {
          setNear(true);
          observer.disconnect();
        }
      },
      { rootMargin: '200px' },
    );
    observer.observe(element);
    return () => observer.disconnect();
  }, []);
  useEffect(() => {
    if (!near || look === undefined) return;
    let live = true;
    lookStill(look, stillSizeFor(BOX.width, BOX.height, window.devicePixelRatio)).then(
      (made) => {
        if (live) setUrl(made);
      },
      () => undefined,
    );
    return () => {
      live = false;
    };
  }, [near, look]);
  // The picture takes no pointer: the skeleton is swapped for the still while the cards draw,
  // and a press that lands on a node swapped out before its release is no click in Chromium, so
  // the card's own box takes the press and a click during the drawing is never lost (B1062a).
  return (
    <span
      ref={box}
      className="pointer-events-none block size-full"
      data-testid={`look-picture-${props.flowId}`}
    >
      {url === null ? (
        look !== undefined && (
          <span
            aria-hidden
            className="block size-full animate-pulse bg-border/40 motion-reduce:animate-none"
          />
        )
      ) : (
        <img src={url} alt="" decoding="async" className={pixelImageClass} />
      )}
    </span>
  );
}
