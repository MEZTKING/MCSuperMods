/**
 * **Run it** in the Screen Studio (ADR 0142 D14): fills the screen with sample items, moves an
 * item on a click as a shift-click does (B1000's CS5 order, as the runtime's `QuickMoveOrder`)
 * and runs the machine of a block that opens the screen, so its bars fill as a recipe would.
 * The rules are `run-it.ts`; this holds the state, the clock (20 ticks a second, as the game)
 * and the section's buttons, which are also the keyboard path to every move.
 *
 * @packageDocumentation
 */

import type { Json } from '@msm/core';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { Button } from '../../components/ui/Button';
import { WordsSelect } from '../controls/parts';
import { Section } from '../worldgen/parts';
import {
  barValues,
  fillWithSamples,
  idleState,
  type MenuSlot,
  machineTick,
  menuSlotsOf,
  quickMove,
  type RunKind,
  type RunMachine,
  type RunState,
  runMachineOf,
  type Stacks,
  sampleStacks,
} from './run-it';
import { type ScreenGeometry, type ScreenSlotRole, screenSlotsOf } from './screen-layout';
import { type ScreenUser, wordsOfId } from './screen-model';

/** A machine at rest, while Run it is off. */
const IDLE: RunState = idleState();

/** Milliseconds a game tick takes (20 a second). */
export const TICK_MS = 50;

/** Run it's state and actions, for the drawing and the section. */
export interface RunIt {
  /** The block Run it works as, or `undefined` for none. */
  user: ScreenUser | undefined;
  kind: RunKind;
  machine: RunMachine | undefined;
  /** Whether the machine's recipe is Run it's sample (none of the block's own). */
  sampleRecipe: boolean;
  menu: readonly MenuSlot[];
  stacks: Stacks | null;
  state: RunState;
  playing: boolean;
  /** The bars' values while Run it is on. */
  values: { progress: number; fuel: number } | undefined;
  /** What the drawing needs while Run it is on. */
  drawing:
    | { menu: readonly MenuSlot[]; stacks: Stacks; onSlotClick(menuIndex: number): void }
    | undefined;
  chooseUser(id: string): void;
  start(): void;
  stop(): void;
  play(on: boolean): void;
  /** Runs `ticks` ticks at once. */
  advance(ticks: number): void;
  move(menuIndex: number): void;
}

/** The machine of a screen no block opens yet: its slots' roles, with Run it's sample recipe. */
function machineOfSlots(data: Json): RunMachine | undefined {
  const roles: ScreenSlotRole[] = [];
  for (const slot of screenSlotsOf(data)) roles[slot.index] = slot.role;
  if (!roles.some((role) => role === 'input' || role === 'output' || role === 'fuel'))
    return undefined;
  const filled = Array.from(roles, (role) => role ?? 'storage');
  return runMachineOf(filled.includes('fuel') ? {} : { power: 'always' }, [], filled).machine;
}

/** Run it's state over screen `data` and the blocks that open it. */
export function useRunIt(
  data: Json,
  users: readonly ScreenUser[],
  geometry: ScreenGeometry,
): RunIt {
  const [userId, setUserId] = useState<string | null>(null);
  const [current, setCurrent] = useState<{ stacks: Stacks; state: RunState } | null>(null);
  const [playing, setPlaying] = useState(false);
  const user = users.find((entry) => entry.id === userId) ?? users[0];
  const slotsMachine = useMemo(
    () => (user === undefined ? machineOfSlots(data) : undefined),
    [user, data],
  );
  const machine = user?.machine ?? slotsMachine;
  const kind: RunKind = user?.kind ?? (slotsMachine === undefined ? 'container' : 'machine');
  const sampleRecipe = user === undefined ? slotsMachine !== undefined : user.sampleRecipe;
  const menu = useMemo(() => menuSlotsOf(data, geometry), [data, geometry]);
  const on = current !== null;

  const advance = useCallback(
    (ticks: number) => {
      if (machine === undefined) return;
      setCurrent((before) => {
        if (before === null) return before;
        let { stacks, state } = before;
        for (let tick = 0; tick < ticks; tick += 1) {
          ({ stacks, state } = machineTick(machine, stacks, state));
        }
        return { stacks, state };
      });
    },
    [machine],
  );

  useEffect(() => {
    if (!playing || !on || machine === undefined) return;
    const timer = setInterval(() => advance(1), TICK_MS);
    return () => clearInterval(timer);
  }, [playing, on, machine, advance]);

  const start = () => {
    setCurrent({
      stacks: fillWithSamples(menu, sampleStacks(kind, machine), kind),
      state: idleState(),
    });
    setPlaying(false);
  };
  const stop = () => {
    setCurrent(null);
    setPlaying(false);
  };
  const move = (menuIndex: number) => {
    setCurrent((before) =>
      before === null
        ? before
        : { ...before, stacks: quickMove(before.stacks, menu, menuIndex, kind) },
    );
  };
  const stacks = current?.stacks ?? null;
  const state = current?.state ?? IDLE;
  return {
    user,
    kind,
    machine,
    sampleRecipe,
    menu,
    stacks,
    state,
    playing,
    values: stacks === null ? undefined : barValues(state),
    drawing: stacks === null ? undefined : { menu, stacks, onSlotClick: move },
    chooseUser: (id) => {
      setUserId(id);
      stop();
    },
    start,
    stop,
    play: setPlaying,
    advance,
    move,
  };
}

/** Where a menu slot is, in words. */
function placeWords(slot: MenuSlot): string {
  switch (slot.role) {
    case 'inventory':
      return `the player’s inventory, place ${String(slot.index + 1)}`;
    case 'hotbar':
      return `the hotbar, place ${String(slot.index + 1)}`;
    default:
      return `slot ${String((slot.at ?? 0) + 1)}`;
  }
}

/** The words of an item id (a tag reads as its words too). */
const itemWords = (id: string): string => wordsOfId(id.replace(/^#/, ''));

/** The Run it section. */
export function RunItSection(props: { run: RunIt; users: readonly ScreenUser[] }) {
  const { run, users } = props;
  const on = run.stacks !== null;
  const filled = on
    ? run.menu.flatMap((slot, index) => {
        const stack = run.stacks?.[slot.key];
        // A block slot shown twice is listed once.
        if (stack === undefined || run.menu.findIndex((entry) => entry.key === slot.key) !== index)
          return [];
        return [{ index, slot, stack }];
      })
    : [];
  return (
    <Section title="Run it" testId="screen-run-it">
      {users.length > 1 && (
        <WordsSelect
          label="Run it as"
          value={run.user?.id}
          choices={users.map((user) => user.id)}
          labels={Object.fromEntries(users.map((user) => [user.id, user.name]))}
          testId="screen-run-user"
          onChange={(id) => {
            if (id !== undefined) run.chooseUser(id);
          }}
        />
      )}
      <p className="text-muted text-xs" data-testid="screen-run-about">
        {run.user === undefined
          ? 'No block opens this screen yet, so Run it uses the slots as they are.'
          : `Run it works as ${run.user.name}.`}
        {run.kind === 'machine' && run.sampleRecipe
          ? ' The machine has no recipes of its own yet, so Run it turns raw iron into an iron ingot.'
          : ''}
        {run.machine?.power === 'redstone'
          ? ' It works on a redstone signal; Run it gives it one.'
          : ''}
      </p>
      <div className="flex flex-wrap items-center gap-2">
        {on ? (
          <Button className="text-xs" data-testid="screen-run-stop" onClick={run.stop}>
            Stop Run it
          </Button>
        ) : (
          <Button className="text-xs" data-testid="screen-run-start" onClick={run.start}>
            Fill with sample items
          </Button>
        )}
        {on && run.kind === 'machine' && (
          <>
            <Button
              className="text-xs"
              data-testid="screen-run-play"
              aria-pressed={run.playing}
              onClick={() => run.play(!run.playing)}
            >
              {run.playing ? 'Pause the machine' : 'Run the machine'}
            </Button>
            <Button
              className="text-xs"
              data-testid="screen-run-second"
              onClick={() => run.advance(20)}
            >
              One second at once
            </Button>
          </>
        )}
      </div>
      {on && run.kind === 'machine' && (
        <p
          className="text-xs"
          data-testid="screen-run-status"
          data-made={run.state.made}
          data-lost={run.state.lost}
        >
          {`${run.state.working ? 'Working.' : 'Waiting.'} Made ${String(run.state.made)} time${run.state.made === 1 ? '' : 's'}${
            run.state.lost > 0
              ? `; ${String(run.state.lost)} extra thing${run.state.lost === 1 ? '' : 's'} lost for want of room`
              : ''
          }.`}
        </p>
      )}
      {on && (
        <div className="flex flex-col gap-1" data-testid="screen-run-moves">
          <span className="text-muted text-xs">
            Click an item in the drawing, or a button here, to move it as a shift-click does.
          </span>
          <div className="flex flex-wrap gap-1">
            {filled.map(({ index, slot, stack }) => (
              <Button
                key={slot.key}
                className="text-xs"
                data-testid={`screen-run-move-${String(index)}`}
                onClick={() => run.move(index)}
              >
                {`Move ${String(stack.count)} ${itemWords(stack.item.id)} from ${placeWords(slot)}`}
              </Button>
            ))}
          </div>
        </div>
      )}
    </Section>
  );
}
