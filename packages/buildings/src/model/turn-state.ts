/**
 * Turning and mirroring a block state (ADR 0145 D7's **Turn** and **Mirror**), by the property
 * names the game's blocks share: `facing`, `axis`, `rotation`, the four side properties, a rail's
 * `shape`, a jigsaw's `orientation`, and the left and right of hinges, stairs and double chests.
 *
 * A quarter turn is the game's `clockwise_90` (seen from above: north to east to south to west);
 * `left_right` mirrors north and south, `front_back` east and west, as the game names them.
 */
import { formatState, parseState } from './blocks';

/** Quarter turns clockwise, seen from above. */
export type QuarterTurns = 0 | 1 | 2 | 3;

/** The game's two mirrors: `left_right` swaps north and south, `front_back` east and west. */
export type MirrorKind = 'left_right' | 'front_back';

/** A turn, then perhaps a mirror; what {@link turnState} and the block turners take. */
export interface Turning {
  /** Quarter turns clockwise, applied first. */
  turns: QuarterTurns;
  /** The mirror, applied after the turn. */
  mirror?: MirrorKind;
}

const COMPASS = ['north', 'east', 'south', 'west'] as const;
const COMPASS_INDEX: Readonly<Record<string, number>> = { north: 0, east: 1, south: 2, west: 3 };

/** A compass word turned and mirrored; any other word as it is. */
export function turnDirection(direction: string, turning: Turning): string {
  const index = COMPASS_INDEX[direction];
  if (index === undefined) return direction;
  let word = COMPASS[(index + turning.turns) % 4] as string;
  if (turning.mirror === 'left_right') {
    if (word === 'north') word = 'south';
    else if (word === 'south') word = 'north';
  } else if (turning.mirror === 'front_back') {
    if (word === 'east') word = 'west';
    else if (word === 'west') word = 'east';
  }
  return word;
}

/** A sign's, banner's or skull's sixteenth-turn `rotation` (0 is south, 4 west), turned. */
export function turnRotation16(rotation: number, turning: Turning): number {
  let value = (rotation + 4 * turning.turns) % 16;
  if (turning.mirror === 'left_right') value = (24 - value) % 16;
  else if (turning.mirror === 'front_back') value = (16 - value) % 16;
  return value;
}

function swapLeftRight(value: string): string {
  if (value === 'left') return 'right';
  if (value === 'right') return 'left';
  if (value.endsWith('_left')) return `${value.slice(0, -5)}_right`;
  if (value.endsWith('_right')) return `${value.slice(0, -6)}_left`;
  return value;
}

/** A value of compass words joined by `_` (a rail's `shape`, a jigsaw's `orientation`), turned. */
function turnCompound(value: string, turning: Turning, ordered: boolean): string {
  const words = value.split('_');
  if (!words.some((word) => COMPASS_INDEX[word] !== undefined)) return value;
  const turned = words.map((word) => turnDirection(word, turning));
  if (ordered || turned.length !== 2) return turned.join('_');
  // A rail's two ends have one spelling: `north_south`, `east_west`, or north or south first.
  const [a, b] = turned as [string, string];
  if (COMPASS_INDEX[a] === undefined || COMPASS_INDEX[b] === undefined) return turned.join('_');
  const has = (word: string): boolean => a === word || b === word;
  if (has('north') && has('south')) return 'north_south';
  if (has('east') && has('west')) return 'east_west';
  const first = has('north') ? 'north' : 'south';
  return `${first}_${a === first ? b : a}`;
}

/**
 * Turns and mirrors one block state.
 *
 * @param state - The state as a string, properties sorted.
 * @param turning - The turn and the mirror.
 * @returns The state as the same block stands after it.
 */
export function turnState(state: string, turning: Turning): string {
  if (turning.turns === 0 && turning.mirror === undefined) return state;
  if (!state.includes('[')) return state;
  const { name, properties } = parseState(state);
  const out: Record<string, string> = {};
  for (const [key, value] of Object.entries(properties)) {
    if (COMPASS_INDEX[key] !== undefined) {
      // A side property (a fence's `north`, a wall's `east`): the value moves to the turned side.
      out[turnDirection(key, turning)] = value;
      continue;
    }
    if (key === 'facing' || key === 'horizontal_facing') {
      out[key] = turnDirection(value, turning);
    } else if (key === 'axis' || key === 'horizontal_axis') {
      out[key] =
        turning.turns % 2 === 1 ? (value === 'x' ? 'z' : value === 'z' ? 'x' : value) : value;
    } else if (key === 'rotation' && /^\d+$/.test(value) && Number(value) < 16) {
      out[key] = String(turnRotation16(Number(value), turning));
    } else if (key === 'orientation') {
      out[key] = turnCompound(value, turning, true);
    } else if (key === 'shape') {
      const turned = turnCompound(value, turning, false);
      out[key] = turning.mirror === undefined ? turned : swapLeftRight(turned);
    } else {
      out[key] = turning.mirror === undefined ? value : swapLeftRight(value);
    }
  }
  return formatState(name, out);
}
