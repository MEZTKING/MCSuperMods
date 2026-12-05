/**
 * The round's marks in the panel "Your game" (B882, practice players 3): each team's flag (a
 * banner in the team's colour, at home, carried by whom, or dropped), each hill tinted in the
 * colour of the team holding it (or "contested"), and how full each mine is. Read from the world
 * as the game left it (`gamehub/rounds/facts.ts` `roundMarks`, the same marks the hub's round
 * view reads); What happened says each change.
 */

import type { RoundMarks } from '../../gamehub/rounds';
import { CHAT_COLOURS } from '../../liveviews/data/lines/text-component';

/** Props of {@link GameMarks}. */
export interface GameMarksProps {
  readonly marks: RoundMarks;
}

/** A flag's state in words. */
export function flagWords(flag: RoundMarks['flags'][number]): string {
  if (flag.carrier !== null) return `carried by ${flag.carrier}`;
  if (flag.home === undefined) return 'its place is outside the test area';
  return flag.home ? 'at home' : 'dropped';
}

/** A hill's state in words. */
export function hillWords(hill: RoundMarks['hills'][number]): string {
  if (hill.holder !== null) return `held by ${hill.holder}`;
  return hill.on.length > 1 ? 'contested' : 'nobody on it';
}

/** A mine's share left, from 0 to 100, or `null` when it is not in the test area. */
export function minePercent(mine: RoundMarks['mines'][number]): number | null {
  return mine.size === 0 ? null : Math.round((mine.left / mine.size) * 100);
}

/** The marks; see the module comment. Draws nothing for a game with none. */
export function GameMarks(props: GameMarksProps) {
  const { flags, hills, mines } = props.marks;
  if (flags.length + hills.length + mines.length === 0) return null;
  const css = (colour: string | null): string | undefined =>
    colour === null ? undefined : CHAT_COLOURS[colour];
  return (
    <div
      data-testid="tryit-games-marks"
      className="flex flex-col gap-0.5 border-t border-border pt-1"
    >
      {flags.map((flag) => (
        <p
          key={`flag:${flag.team}`}
          data-testid="tryit-games-flag"
          className="flex items-center gap-1"
        >
          <span
            aria-hidden
            className="inline-block h-3 w-2 border border-black/40"
            style={{ background: css(flag.colour) ?? '#ffffff' }}
          />
          <span className="font-medium">{flag.words} flag: </span>
          <span>{flagWords(flag)}</span>
        </p>
      ))}
      {hills.map((hill) => (
        <p
          key={`hill:${hill.id}`}
          data-testid="tryit-games-hill"
          className="rounded px-1"
          style={
            hill.colour === null
              ? {}
              : { background: `${css(hill.colour) ?? '#888888'}40`, color: css(hill.colour) }
          }
        >
          <span className="font-medium">{hill.name}: </span>
          {hillWords(hill)}
        </p>
      ))}
      {mines.map((mine) => {
        const percent = minePercent(mine);
        return (
          <div key={`mine:${mine.name}`} data-testid="tryit-games-mine">
            <p>
              <span className="font-medium">{mine.name}: </span>
              {percent === null ? 'not in the test area' : `${percent} % full`}
            </p>
            {percent !== null && (
              <div className="h-1.5 w-full bg-black/30" aria-hidden>
                <div className="h-full bg-[#8a8a8a]" style={{ width: `${percent}%` }} />
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
}
