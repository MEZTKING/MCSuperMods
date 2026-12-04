/**
 * Command blocks and the things games summon in the Try it view (B744, ADR 0132 K29, GL22):
 * the words of the chip for a command block pointed at (its kind, its command, and whether it
 * ran or was skipped this tick), and the outlines of block displays, interactions and falling
 * blocks, drawn with the picked block's outline as the games areas are (B558).
 *
 * Pure: the view reads `LocalWorldSource.commandBlockAt` and `things` at render time.
 */

import type { CommandBlockStatus, ThingView } from '@msm/sim';
import type { OutlineBoxes } from '../grounds';

/** Each kind in words. */
const KIND_WORDS: Readonly<Record<CommandBlockStatus['kind'], string>> = {
  impulse: 'Impulse command block',
  chain: 'Chain command block',
  repeating: 'Repeating command block',
};

/** The longest command the chip shows before cutting it with an ellipsis. */
export const CHIP_COMMAND_LENGTH = 60;

/** What the chip says about a command block. */
export interface CommandBlockChipText {
  /** `Repeating command block, always active, conditional`. */
  readonly title: string;
  /** `/say hi`, cut to {@link CHIP_COMMAND_LENGTH}, or `No command`. */
  readonly command: string;
  /** `Ran this tick (it worked)`, `Skipped this tick`, `Last ran 12 ticks ago`, `Not run yet`. */
  readonly state: string;
  /** Whether it ran or was skipped in the tick shown: the chip lights or dims. */
  readonly now: 'ran' | 'skipped' | 'idle';
}

/** The chip's words for a command block at tick `tick`. */
export function commandBlockChip(status: CommandBlockStatus, tick: number): CommandBlockChipText {
  const how = [
    KIND_WORDS[status.kind],
    status.auto ? 'always active' : status.powered ? 'powered' : 'needs redstone',
    ...(status.conditional ? ['conditional'] : []),
  ];
  const raw = status.command === '' ? 'No command' : `/${status.command}`;
  const command =
    raw.length > CHIP_COMMAND_LENGTH ? `${raw.slice(0, CHIP_COMMAND_LENGTH - 1)}…` : raw;
  const last = status.last;
  let state: string;
  let now: CommandBlockChipText['now'] = 'idle';
  if (last === undefined) state = 'Not run yet';
  else if (last.tick >= tick - 1) {
    now = last.ran ? 'ran' : 'skipped';
    state = last.ran
      ? `Ran this tick (${last.success ? 'it worked' : 'it failed'})`
      : 'Skipped this tick (the block behind it had not succeeded)';
  } else {
    const ago = tick - last.tick;
    state = `${last.ran ? 'Last ran' : 'Last skipped'} ${ago} ${ago === 1 ? 'tick' : 'ticks'} ago`;
  }
  return { title: how.join(', '), command, state, now };
}

/**
 * The outlines of the things the view draws (block displays, interactions, falling blocks) as
 * one set of boxes at the area's corner, or `null` when there are none.
 */
export function thingsOutline(things: readonly ThingView[]): OutlineBoxes | null {
  if (things.length === 0) return null;
  return { pos: { x: 0, y: 0, z: 0 }, boxes: things.map((thing) => thing.box) };
}

/** The element kind of a structure template (B744 reads its `block_entities`). */
const STRUCTURE_TEMPLATE = 'minecraft:structure_template';

/**
 * Each structure template's own data by id, for `LocalWorldSource.setTemplateData`: a placed
 * template's block entities (a command block's command, a chest's loot table) come with it.
 */
export function templateDataOf(
  project:
    | {
        readonly namespaces?: readonly {
          readonly elements?: readonly {
            readonly id: string;
            readonly kind: string;
            readonly data: unknown;
          }[];
        }[];
      }
    | null
    | undefined,
): Map<string, unknown> {
  const out = new Map<string, unknown>();
  for (const namespace of project?.namespaces ?? []) {
    for (const element of namespace.elements ?? []) {
      if (element.kind === STRUCTURE_TEMPLATE) out.set(element.id, element.data);
    }
  }
  return out;
}
