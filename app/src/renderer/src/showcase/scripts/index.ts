/**
 * The clips' scripts (B1031, ADR 0139 D27): the lazy half of every Showcase and gallery clip.
 * A card's index line (`ShowcaseClip`: words, example, **Make this**) is in the first paint;
 * its script (`ClipScript`) is here, imported only by the clip view, the land still and the
 * tests, so Home's first paint never carries the set-ups, steps, cameras and captions.
 *
 * {@link playable} joins an index line to its script; a clip that already has one (More ideas'
 * clips are made whole at run time) is returned as it is.
 *
 * @packageDocumentation
 */

import type { ClipScript, PlayableClip, ShowcaseClip } from '../clip';
import { FLOW_CARDS } from '../flow-clips';
import { SHOWCASES } from '../showcases';
import { FLOW_SCRIPTS } from './flow-scripts';
import { SHOWCASE_SCRIPTS } from './showcase-scripts';

/** The script of the clip `id` (a showcase card's, or a gallery card's `flow-<flowId>`). */
export function clipScript(id: string): ClipScript | undefined {
  return SHOWCASE_SCRIPTS[id] ?? FLOW_SCRIPTS[id];
}

/** Whether a clip carries its script already. */
function hasScript(clip: ShowcaseClip | PlayableClip): clip is PlayableClip {
  return 'steps' in clip;
}

/** Joined clips, one per index line, so a line always gives the same clip. */
const joined = new WeakMap<ShowcaseClip, PlayableClip>();

/** The clip of an index line with its script; throws for a line with no script. */
export function playable(clip: ShowcaseClip | PlayableClip): PlayableClip {
  if (hasScript(clip)) return clip;
  const known = joined.get(clip);
  if (known !== undefined) return known;
  const script = clipScript(clip.id);
  if (script === undefined) throw new Error(`The clip ${clip.id} has no script.`);
  const made: PlayableClip = { ...clip, ...script };
  joined.set(clip, made);
  return made;
}

/** The showcase cards with their scripts, in `SHOWCASES`' order. */
export const SHOWCASE_CLIPS: readonly PlayableClip[] = Object.freeze(SHOWCASES.map(playable));

/** Every clip of `FLOW_CARDS` with its script (a reused showcase clip once per card). */
export function flowClips(): PlayableClip[] {
  return Object.values(FLOW_CARDS).flatMap((entry) =>
    entry.clip === null ? [] : [playable(entry.clip)],
  );
}
