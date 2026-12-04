/**
 * **A safe start** (ADR 0132 D2; the `grace` mechanic of batch 2, B746): for a while after a round
 * starts nobody can hurt another player (the game rule `pvp` is off, the B740 spike's K31), with
 * the time left above the hotbar. Its live view is the round strip: the countdown, the safe start
 * and the fighting after it, each as long as the game makes it, and follows every edit.
 *
 * @packageDocumentation
 */

import { Section } from '../../worldgen/parts';
import { type JsonObject, objectOf } from '../games-model';
import {
  At,
  DurationField,
  type MechanicProps,
  mechanicPointer,
  mechanicSetter,
  TakeOut,
} from './fields';
import { durationWords } from './game-model';
import { ticksWords } from './round-play';

/** Whether the Game Studio offers the mechanic: `true` since B746. */
export const LISTED = true;

const F = 'mechanics[grace]';

/** One part of the round strip. */
export interface GraceStripPart {
  readonly name: 'Countdown' | 'Safe start' | 'Fighting';
  readonly seconds: number;
}

/**
 * The round strip of a safe start: the countdown (when the round has one), the safe start, and
 * the fighting after it until the round's length (or as long again as the safe start when the
 * round has no length).
 */
export function graceStrip(game: JsonObject, seconds: number): GraceStripPart[] {
  const round = objectOf(game.round);
  const countdown = typeof round.countdown === 'number' ? Math.max(0, round.countdown) : 0;
  const length = typeof round.length === 'number' ? round.length : undefined;
  const fighting = length === undefined ? Math.max(seconds, 60) : Math.max(0, length - seconds);
  return [
    ...(countdown > 0 ? [{ name: 'Countdown' as const, seconds: countdown }] : []),
    { name: 'Safe start' as const, seconds },
    { name: 'Fighting' as const, seconds: fighting },
  ];
}

const STRIP_COLOURS: Readonly<Record<GraceStripPart['name'], string>> = {
  Countdown: '#7f8c8d',
  'Safe start': '#27ae60',
  Fighting: '#c0392b',
};

/** **A safe start**. */
export function GraceSection(props: MechanicProps) {
  const data = props.mechanic.data;
  const set = mechanicSetter(props);
  const seconds = typeof data.seconds === 'number' ? data.seconds : 60;
  const strip = graceStrip(props.parts.game, seconds);
  const total = strip.reduce((sum, part) => sum + part.seconds, 0) || 1;
  const round = objectOf(props.parts.game.round);
  const lasts = typeof round.length === 'number' ? round.length : undefined;
  return (
    <Section
      title="A safe start"
      testId="game-grace"
      why="For a while after a round starts nobody can hurt another player."
      more={<TakeOut {...props} label="Take the safe start out of this game" />}
    >
      <At field={`${F}.seconds`} pointer={mechanicPointer(props, ['seconds'])}>
        <DurationField
          label="Nobody can be hurt for"
          seconds={seconds}
          testId="game-grace-seconds"
          onCommit={(value) => set(['seconds'], Math.min(3600, Math.max(1, value)), true)}
        />
      </At>
      <div className="flex flex-col gap-1" data-testid="game-grace-live">
        <div
          className="flex h-6 w-full max-w-md overflow-hidden rounded border border-border text-[10px] text-white"
          role="img"
          aria-label="The round strip with the safe start"
          data-testid="game-grace-strip"
        >
          {strip.map((part) => (
            <div
              key={part.name}
              className="flex min-w-0 items-center justify-center px-1"
              style={{
                width: `${(part.seconds / total) * 100}%`,
                background: STRIP_COLOURS[part.name],
              }}
              data-testid="game-grace-strip-part"
              data-part={part.name}
              title={`${part.name}: ${ticksWords(part.seconds * 20)}`}
            >
              <span className="min-w-0 truncate">
                {part.name} {ticksWords(part.seconds * 20)}
              </span>
            </div>
          ))}
        </div>
        <p className="text-xs" data-testid="game-grace-words">
          Nobody can hurt another player for the first {durationWords(seconds)} of a round; the time
          left shows above the hotbar.
          {lasts !== undefined && seconds >= lasts
            ? ' The round is over before the safe start ends, so nobody is ever hurt.'
            : ''}
        </p>
      </div>
    </Section>
  );
}
