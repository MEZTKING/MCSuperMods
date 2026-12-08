/**
 * The badges on a card's picture (ADR 0143 D7): at most two, in the picture's corners, on the
 * scrim (D4), `text-xs`, sentence case. The **Preview** tag (top left) wherever a clip plays
 * (ADR 0118), and a round 28-pixel Play or Pause mark (bottom right, its word for screen readers)
 * shown on hover, on focus and while playing. The picture itself is the button that plays or
 * pauses (a click, Space or Enter), so the mark adds no Tab stop. A card without a clip has no
 * badge.
 *
 * @packageDocumentation
 */

import { Pause, Play } from 'lucide-react';

/** The **Preview** tag, top left. */
export function PreviewTag() {
  return (
    <span className="pointer-events-none absolute top-2 left-2 rounded-control bg-scrim px-1.5 py-0.5 font-semibold text-text text-xs">
      Preview
    </span>
  );
}

/** The round Play or Pause mark, bottom right: shown on hover, focus and while playing. */
export function PlayBadge(props: { readonly playing: boolean }) {
  const shown = props.playing
    ? 'opacity-100'
    : 'opacity-0 group-hover/card:opacity-100 group-focus-within/card:opacity-100';
  return (
    <span
      className={`pointer-events-none absolute right-2 bottom-2 inline-flex size-7 items-center justify-center rounded-full bg-scrim text-text transition-opacity duration-150 motion-reduce:transition-none ${shown}`}
    >
      {props.playing ? <Pause aria-hidden size={14} /> : <Play aria-hidden size={14} />}
      <span className="sr-only">{props.playing ? 'Pause' : 'Play'}</span>
    </span>
  );
}
