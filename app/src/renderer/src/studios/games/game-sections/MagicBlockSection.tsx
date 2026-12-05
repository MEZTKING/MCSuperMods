/**
 * **The magic block** (ADR 0132; plan `docs/PLAN-game-studio.md` B887, E6): the One block game's
 * magic block, read from the mod's `msm:one_block` (where it stands and its phases); nothing of
 * it is stored in the game. Shown in the Game Studio of a game of the type `one_block`
 * ({@link shownFor}).
 *
 * Its live view is the One Block Studio's own, small: each phase with its breaks and the blocks it
 * turns into by weight, and the next breaks played from a seed as the lowering plays them
 * (`runOneBlock`), ticking by one break at a time (still for reduced motion), following every
 * edit of the magic block; **Open its Studio** opens it. With **An island each** on, it says that
 * the magic block stays one shared block (K43; the check says the same,
 * `games.own-islands.one-block-shared`).
 *
 * @packageDocumentation
 */

import type { Json } from '@msm/core';
import { useEffect, useMemo, useState } from 'react';
import { thingName } from '../../../components/thing-picker/thing-sources';
import { buttonClass } from '../../../components/ui/Button';
import { useHub } from '../../../gamehub/tabs/shared/hub-context';
import { Section } from '../../worldgen/parts';
import {
  elementsOf,
  listOf,
  ONE_BLOCK_KIND,
  objectOf,
  oddsOf,
  posOf,
  runOneBlock,
  textOf,
} from '../games-model';
import type { GameParts } from './fields';
import { mechanicsOf } from './game-model';
import { OpenItsStudio } from './WorldSection';

/** Whether the Game Studio shows the section: `true` since B887. */
export const LISTED = true;

/** The game types the section is for. */
const TYPES: readonly string[] = ['one_block'];

/** Whether the section is shown for `parts`' game. */
export const shownFor = (parts: GameParts): boolean => TYPES.includes(textOf(parts.game.type));

/** How many breaks the small view plays, and how often it moves on (milliseconds). */
export const MAGIC_BREAKS = 12;
const TICK_MS = 900;

/** Whether the viewer asked for less motion. */
function reducedMotion(): boolean {
  return (
    typeof window !== 'undefined' &&
    typeof window.matchMedia === 'function' &&
    window.matchMedia('(prefers-reduced-motion: reduce)').matches
  );
}

/** The break the view is on, moving on by itself unless motion is reduced. */
function useTicking(count: number): number {
  const [at, setAt] = useState(0);
  useEffect(() => {
    if (count === 0 || reducedMotion()) return;
    const timer = window.setInterval(() => setAt((before) => (before + 1) % count), TICK_MS);
    return () => window.clearInterval(timer);
  }, [count]);
  return count === 0 ? 0 : at % count;
}

/** The small live view of the magic block `data`. */
function MagicBlockLook(props: { parts: GameParts; data: Json }) {
  const { project } = props.parts.studio;
  const data = objectOf(props.data);
  const phases = listOf(data.phases).map((phase) => objectOf(phase));
  const run = useMemo(() => runOneBlock(props.data, '1', MAGIC_BREAKS), [props.data]);
  const now = useTicking(run.length);
  const name = (id: string, sort: 'block' | 'mob') => thingName(project, id, sort);
  const current = run[now];
  const phaseName = (index: number): string => textOf(phases[index]?.name) || `Phase ${index + 1}`;
  return (
    <div className="flex flex-col gap-2" data-testid="game-magic-block-live">
      <ol className="flex flex-col gap-1 text-xs" data-testid="game-magic-block-phases">
        {phases.map((phase, index) => (
          <li
            key={index}
            data-testid="game-magic-block-phase"
            className={current?.phase === index ? 'font-medium' : 'text-muted'}
          >
            {phaseName(index)} ({typeof phase.breaks === 'number' ? phase.breaks : '?'} breaks):{' '}
            {oddsOf(phase.blocks, 'block')
              .map((entry) => `${name(entry.id, 'block')} ${entry.percent}%`)
              .join(', ') || 'no blocks yet'}
          </li>
        ))}
      </ol>
      <ol className="flex flex-wrap gap-1 text-xs" data-testid="game-magic-block-run">
        {run.map((entry, index) => (
          <li
            key={index}
            className={`rounded border px-1 ${index === now ? 'border-accent bg-accent/10' : 'border-border'}`}
            data-now={index === now ? 'true' : undefined}
            data-phase={entry.phase}
          >
            {entry.chest ? 'Chest' : entry.block === null ? '?' : name(entry.block, 'block')}
            {entry.mob !== null && ` + ${name(entry.mob, 'mob')}`}
          </li>
        ))}
      </ol>
      {current !== undefined && (
        <p className="text-muted text-xs" data-testid="game-magic-block-now">
          Break {now + 1}: {phaseName(current.phase)}
          {current.chest
            ? ', a chest'
            : current.block === null
              ? ''
              : `, ${name(current.block, 'block')}`}
          {current.mob !== null ? ` and ${name(current.mob, 'mob')} on top` : ''}. The breaks are an
          example; the game rolls its own.
        </p>
      )}
    </div>
  );
}

/** **The magic block**. */
export function MagicBlockSection(props: { parts: GameParts }) {
  const hub = useHub();
  if (!shownFor(props.parts)) return null;
  const { project } = props.parts.studio;
  const block = elementsOf(project, ONE_BLOCK_KIND)[0];
  const islands = mechanicsOf(props.parts.game).some((one) => one.type === 'own_islands');
  return (
    <Section
      title="The magic block"
      testId="game-magic-block"
      why="The block that turns into the next one each time it is broken."
    >
      {block === undefined ? (
        <div className="flex flex-col gap-2" data-testid="game-magic-block-none">
          <p className="text-muted text-sm">Your mod has no magic block yet.</p>
          {hub.project !== null && (
            <button
              type="button"
              className={`${buttonClass} self-start`}
              data-testid="game-magic-block-make"
              onClick={() => hub.onMakeNew(ONE_BLOCK_KIND)}
            >
              Make a magic block
            </button>
          )}
        </div>
      ) : (
        <>
          <p className="text-sm" data-testid="game-magic-block-where">
            At {posOf(objectOf(block.data).at, [0, 100, 0]).join(' ')}
            {objectOf(block.data).loop === true ? '; it starts again after the last phase.' : '.'}
          </p>
          <MagicBlockLook parts={props.parts} data={block.data} />
          {islands && (
            <p className="text-xs" data-testid="game-magic-block-shared">
              Every player gets an island of their own, but the magic block stays one shared block:
              the players of every island come to it.
            </p>
          )}
          <OpenItsStudio id={block.id} testId="game-magic-block-open" />
        </>
      )}
    </Section>
  );
}
