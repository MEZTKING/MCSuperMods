/**
 * Parkour's practice round (ADR 0132 D10; B747): Alex and Sam wait on the waiting pad; when the
 * race starts the game puts them at the first checkpoint with the clock running. Sam walks off
 * the edge, lands in the fall box and is back at the first checkpoint; Alex jumps from checkpoint
 * to checkpoint to the finish and, the first there, wins with a time. Practice players cannot
 * jump (`@msm/sim` walks them on the ground), so each of Alex's jumps is a `/tp` he types to the
 * next checkpoint's spawn, said in the caption; the checkpoints, their order, the fall box and
 * the finish are the game's own, and the game sees each one reached as it would a jump. The Game
 * tab's live round has no building, so the script first lays a stand-in pad under the waiting
 * place, each checkpoint and the finish where no block is (`fill ... keep`; in Try it, where the
 * course is placed, nothing changes).
 */

import {
  boxMiddle,
  mechanicOf,
  posOf,
  type RoundFacts,
  type WorldBox,
  type WorldPos,
} from './facts';
import type { RoundScript, RoundScriptStep } from './script';
import { standIn } from './tnt-run';

/** Whether the round is registered: `true` since B747 lists the Parkour starter. */
export const PARKOUR_ROUND_LISTED = true;

/** Ticks between two of Alex's jumps: the game checks the checkpoints every tick. */
const JUMP = 30;

const isRecord = (value: unknown): value is { readonly [key: string]: unknown } =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

const boxOf = (value: unknown): WorldBox | undefined => {
  if (!isRecord(value)) return undefined;
  const from = posOf(value.from as never);
  const to = posOf(value.to as never);
  return from === undefined || to === undefined ? undefined : { from, to };
};

/** The checkpoints' spawns, in order (a checkpoint without one: the middle of its box). */
export function checkpointSpawns(facts: RoundFacts): WorldPos[] {
  const list = mechanicOf(facts, 'checkpoints')?.checkpoints;
  if (!Array.isArray(list)) return [];
  return list.flatMap((one) => {
    if (!isRecord(one)) return [];
    const spawn = posOf(one.spawn as never);
    if (spawn !== undefined) return [spawn];
    const box = boxOf(one);
    return box === undefined ? [] : [boxMiddle(box)];
  });
}

/** The finish's box, when the course has one. */
export const finishBox = (facts: RoundFacts): WorldBox | undefined =>
  boxOf(mechanicOf(facts, 'checkpoints')?.finish);

/** The places a headless round fits in the test area: the waiting pad, the checkpoints, the finish. */
export function courseFocus(facts: RoundFacts): readonly WorldPos[] {
  const finish = finishBox(facts);
  return [
    ...(facts.lobbySpawn === undefined ? [] : [facts.lobbySpawn]),
    ...checkpointSpawns(facts),
    ...(finish === undefined ? [] : [finish.from, finish.to]),
  ];
}

const tp = (pos: WorldPos): string => `tp @s ${pos[0]} ${pos[1]} ${pos[2]}`;

export const PARKOUR_ROUND: RoundScript = {
  type: 'parkour',
  starter: 'parkour',
  players: ['Alex', 'Sam'],
  focus: courseFocus,
  steps(facts: RoundFacts): readonly RoundScriptStep[] {
    const lobby = facts.lobbySpawn;
    const at = (dx: number) =>
      lobby === undefined ? {} : { at: { pos: [lobby[0] + dx, lobby[1], lobby[2]] as WorldPos } };
    const steps: RoundScriptStep[] = [
      { at: 0, action: { do: 'join', who: 'Alex', ...at(0) } },
      { at: 0, action: { do: 'join', who: 'Sam', ...at(1) } },
    ];
    const spawns = checkpointSpawns(facts);
    const finish = finishBox(facts);
    // Stand-in pads where your course's are missing (the Game tab's live round has no building).
    const pads = [
      ...(lobby === undefined ? [] : [lobby]),
      ...spawns,
      ...(finish === undefined ? [] : [boxMiddle(finish)]),
    ];
    for (const pad of pads) {
      steps.push({
        at: 0,
        action: { do: 'type', who: 'Alex', line: standIn(pad, 1) },
        caption: 'Pads are laid where your course’s are missing (your course brings its own)',
      });
    }
    if (facts.round.start === 'command') steps.push({ at: 0, action: { do: 'start' } });
    const first = spawns[0];
    const second = spawns[1];
    if (first === undefined || finish === undefined) return steps;
    // A moment after the round has put the runners at the first checkpoint.
    let t = facts.round.countdown * 20 + 40;
    // Sam walks off the side of the first pad, towards the next checkpoint, and falls.
    const off: WorldPos =
      second === undefined
        ? [first[0] + 4, first[1], first[2]]
        : [(first[0] + second[0]) / 2, first[1], (first[2] + second[2]) / 2];
    steps.push({
      at: t,
      action: { do: 'walk', who: 'Sam', to: { pos: off } },
      caption: 'Sam misses the first jump and falls; he is back at the first checkpoint',
    });
    spawns.slice(1).forEach((spawn, index) => {
      t += JUMP;
      steps.push({
        at: t,
        action: { do: 'type', who: 'Alex', line: tp(spawn) },
        caption: `Alex jumps across to checkpoint ${index + 2}`,
      });
    });
    t += JUMP;
    steps.push({
      at: t,
      action: { do: 'type', who: 'Alex', line: tp(boxMiddle(finish)) },
      caption: 'Alex jumps onto the finish',
    });
    return steps;
  },
};
