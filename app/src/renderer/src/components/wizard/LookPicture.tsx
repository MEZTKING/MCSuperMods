/**
 * The picture of a flow or starter card in New project and the Creator's flow picker (ADR 0143
 * D5, D8): drawn the way Home's cards draw theirs (`cardStill`), at the box's device pixels and
 * shown pixel for pixel. With {@link ExampleStills} (the target and the library's examples, handed
 * in by `App.tsx`, ADR 0163 D11) the card shows its example's own still where the flow's example
 * has pictures of its own and no card already shows one alike, else the flow's look
 * (`FLOW_CARDS`' `picture`); without them, the look. A
 * skeleton keeps the box's size until the still is drawn (ADR 0129 D5), and nothing is drawn
 * before the card comes near the view (an `IntersectionObserver`; none at all where there is
 * no observer, as in the unit tests). A flow without a look shows the empty box.
 *
 * @packageDocumentation
 */

import type { ExampleProject, Target } from '@msm/plugin-api';
import { useEffect, useRef, useState } from 'react';
import { stillSizeFor } from '../../showcase/drawn-still';
import { FLOW_CARDS } from '../../showcase/flow-clips';
import { cardStill, lookStill } from '../home/gallery/card-picture';
import { pixelImageClass } from '../home/gallery/card-style';

/** The card picture's box in CSS pixels (a 242-pixel card less its edges, 16:10). */
const BOX = { width: 240, height: 150 } as const;

/** What a card needs to draw its example's still: the open target and the library's examples. */
export interface ExampleStills {
  readonly target: Target;
  readonly examples: readonly ExampleProject[];
}

/** Props of {@link LookPicture}. */
export interface LookPictureProps {
  /** The flow or starter whose picture is drawn. */
  readonly flowId: string;
  /** The target and examples for the example's still; without them the look is drawn. */
  readonly stills?: ExampleStills | undefined;
}

/** A card's look, drawn when the card comes near the view. */
export default function LookPicture(props: LookPictureProps) {
  const flowCard = FLOW_CARDS[props.flowId];
  const look = flowCard?.picture;
  const { stills } = props;
  const box = useRef<HTMLSpanElement | null>(null);
  const [near, setNear] = useState(false);
  const [shown, setShown] = useState<{ url: string; source: 'example' | 'look' } | null>(null);
  const url = shown?.url ?? null;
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
    if (!near || flowCard === undefined || look === undefined) return;
    let live = true;
    const size = stillSizeFor(BOX.width, BOX.height, window.devicePixelRatio);
    const example =
      stills === undefined || flowCard.exampleId === null
        ? undefined
        : stills.examples.find((one) => one.id === flowCard.exampleId);
    const asLook = async () => ({ url: await lookStill(look, size), source: 'look' as const });
    const made =
      stills === undefined
        ? asLook()
        : cardStill({ flowCard, example, fallback: undefined, target: stills.target, size })
            .then((still) => still ?? asLook())
            // An example that cannot be drawn shows the look.
            .catch(() => asLook());
    made.then(
      (still) => {
        if (live) setShown(still);
      },
      () => undefined,
    );
    return () => {
      live = false;
    };
  }, [near, flowCard, look, stills]);
  // The picture takes no pointer: the skeleton is swapped for the still while the cards draw,
  // and a press that lands on a node swapped out before its release is no click in Chromium, so
  // the card's own box takes the press and a click during the drawing is never lost (B1062a).
  return (
    <span
      ref={box}
      className="pointer-events-none block size-full"
      data-testid={`look-picture-${props.flowId}`}
      data-picture={shown?.source}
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
