/**
 * The picture of a Learn card (ADR 0143 D5, D6; plan brief B1059): what the guide or the showroom
 * makes, drawn from its library example's still, never an icon.
 *
 * - `still`: the example's drawn still (`drawn-still.ts`, the Showcase's), at the picture's size
 *   in device pixels, shown `pixelated` (the guide's: the Glowshard mod, its ore, shard and gear).
 * - `contraption`: the Redstone showroom's own still of a contraption (`ContraptionPicture` at
 *   rest, as the showroom's card shows it), drawn in the showroom's plain colours.
 *
 * A lazy chunk of its own (it carries the redstone run), so Home's first paint does not; the host
 * shows a skeleton of the same size until it is in.
 *
 * Test ids: `home-learn-picture-<kind>`.
 *
 * @packageDocumentation
 */

import type { ExampleProject, RedstoneFacts, Target } from '@msm/plugin-api';
import { useEffect, useState } from 'react';
import { ContraptionPicture } from '../../../redstone/ContraptionPicture';
import {
  pictureOf,
  useContraptionRun,
  useContraptionTemplate,
} from '../../../redstone/use-contraption';
import { drawnStill, type StillCodec, stillSizeFor } from '../../../showcase/drawn-still';
import { pixelImageClass } from './card-style';
import { LEARN_PICTURE_HEIGHT, LEARN_PICTURE_WIDTH } from './learn-cards';

/** Props of {@link LearnPicture}. */
export interface LearnPictureProps {
  readonly kind: 'still' | 'contraption';
  readonly example: ExampleProject;
  readonly target: Target;
  readonly codec?: StillCodec;
}

const skeleton = <span aria-hidden className="block size-full animate-pulse bg-border/40" />;

function DrawnPicture(props: LearnPictureProps) {
  const { example, target, codec } = props;
  const [url, setUrl] = useState<string | null>(null);
  useEffect(() => {
    let live = true;
    const size = stillSizeFor(
      LEARN_PICTURE_WIDTH,
      LEARN_PICTURE_HEIGHT,
      typeof window === 'undefined' ? 1 : window.devicePixelRatio || 1,
    );
    drawnStill(example, target, codec, size).then(
      (made) => {
        if (live) setUrl(made);
      },
      () => {
        // No picture: the skeleton's plain ground stays.
      },
    );
    return () => {
      live = false;
    };
  }, [example, target, codec]);
  return url === null ? skeleton : <img src={url} alt="" className={pixelImageClass} />;
}

function ContraptionStill(props: LearnPictureProps) {
  const { example, target } = props;
  const { contraption } = useContraptionTemplate(example, target);
  const { run } = useContraptionRun({
    facts: target.redstone as RedstoneFacts | undefined,
    contraption,
    example,
    playing: false,
  });
  if (run === null) return skeleton;
  return <ContraptionPicture {...pictureOf(run)} label="" />;
}

/** A Learn card's picture (see the file's comment). */
export function LearnPicture(props: LearnPictureProps) {
  return (
    <span className="block size-full" data-testid={`home-learn-picture-${props.kind}`}>
      {props.kind === 'still' ? <DrawnPicture {...props} /> : <ContraptionStill {...props} />}
    </span>
  );
}

export default LearnPicture;
