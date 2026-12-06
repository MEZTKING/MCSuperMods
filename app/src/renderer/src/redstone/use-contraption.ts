/**
 * The showroom's hooks over a running contraption (plan brief B907, F5):
 *
 * - {@link useContraptionTemplate} builds a contraption's example for the shown target once a
 *   session (cached, so a card and its detail share it) and finds its template;
 * - {@link useContraptionRun} runs it ({@link ContraptionRun}) at 20 ticks a second, or slower,
 *   paused or stepped one tick at a time; a card's clip starts again a little after its last
 *   step, a detail plays its steps once and **Run it again** starts it over;
 * - {@link pictureOf} reads a run as {@link ContraptionPicture} draws it.
 *
 * Part of the showroom's lazy chunk.
 *
 * @packageDocumentation
 */

import type { ContentBundle, ExampleProject, RedstoneFacts, Target } from '@msm/plugin-api';
import { useCallback, useEffect, useRef, useState } from 'react';
import { type Pos, posKey } from '../studios/structures/redstone-model';
import type { ContraptionPictureProps, MovingBlock } from './ContraptionPicture';
import { ContraptionRun, templateOf } from './contraption-run';

/** The namespace a contraption is built in for viewing (never added to a mod). */
export const VIEW_NAMESPACE = 'showroom';

/** A contraption's built example: its template's data and the whole bundle. */
export interface BuiltContraption {
  readonly data: unknown;
  readonly bundle: ContentBundle;
}

const built = new Map<string, Promise<BuiltContraption>>();

/** Forgets the built contraptions (tests). */
export function clearBuiltContraptions(): void {
  built.clear();
}

/** The contraption's example built for `target` (once a session; a failure is not kept). */
export function buildContraption(
  example: ExampleProject,
  target: Target,
  namespace = VIEW_NAMESPACE,
): Promise<BuiltContraption> {
  const key = `${example.id}\u0000${target.id}\u0000${namespace}`;
  const hit = built.get(key);
  if (hit !== undefined) return hit;
  const made = Promise.resolve()
    .then(() => example.build({ namespace, projectName: namespace, target, values: {} }))
    .then((bundle) => {
      const template = templateOf(bundle);
      if (template === null) throw new Error('The contraption has no building.');
      return { data: template.data, bundle };
    });
  built.set(key, made);
  made.catch(() => {
    if (built.get(key) === made) built.delete(key);
  });
  return made;
}

/** The built contraption, `null` while it is being built; `error` when it could not be. */
export function useContraptionTemplate(
  example: ExampleProject,
  target: Target,
): { contraption: BuiltContraption | null; error: string | null } {
  const [state, setState] = useState<{
    key: string;
    contraption: BuiltContraption | null;
    error: string | null;
  }>({ key: '', contraption: null, error: null });
  const key = `${example.id}\u0000${target.id}`;
  useEffect(() => {
    let live = true;
    buildContraption(example, target).then(
      (contraption) => {
        if (live) setState({ key, contraption, error: null });
      },
      (failure: unknown) => {
        if (live) {
          setState({
            key,
            contraption: null,
            error: failure instanceof Error ? failure.message : String(failure),
          });
        }
      },
    );
    return () => {
      live = false;
    };
  }, [example, target, key]);
  return state.key === key ? state : { contraption: null, error: null };
}

/** Milliseconds of one game tick. */
export const TICK_MS = 50;
/** How many times slower **Slower** plays (5 ticks a second). */
export const SLOWER_BY = 4;
/** How long a card's clip runs after its last step before it starts again, in ticks. */
export const LOOP_TAIL_TICKS = 40;
/** How long a card's clip of a contraption without steps (a clock) runs before it starts again. */
export const CLOCK_LOOP_TICKS = 120;

/** Options of {@link useContraptionRun}. */
export interface ContraptionRunHookOptions {
  readonly facts: RedstoneFacts | undefined;
  readonly contraption: BuiltContraption | null;
  readonly example: ExampleProject;
  /** Whether it plays by itself (else only **Step one tick**). */
  readonly playing: boolean;
  /** 20 ticks a second, or {@link SLOWER_BY} times slower. */
  readonly slower?: boolean;
  /** A card's clip starts over after its steps (and a tail); a detail does not. */
  readonly loop?: boolean;
}

/** What {@link useContraptionRun} gives. */
export interface ContraptionRunHook {
  /** The run, `null` until the contraption is built (or without facts). */
  readonly run: ContraptionRun | null;
  /** Goes up on every tick, use and restart. */
  readonly version: number;
  /** Runs one tick. */
  step(): void;
  /** Builds it again and plays its steps from the start (**Run it again**). */
  restart(): void;
  /** Uses a part by hand; returns whether anything was used. */
  use(pos: Pos): boolean;
}

/** Runs a contraption (see the file's comment). */
export function useContraptionRun(options: ContraptionRunHookOptions): ContraptionRunHook {
  const { facts, contraption, example, playing, slower = false, loop = false } = options;
  const runRef = useRef<ContraptionRun | null>(null);
  const [version, setVersion] = useState(0);
  const bump = useCallback(() => setVersion((n) => n + 1), []);
  const make = useCallback(() => {
    const entry = example.showroom;
    runRef.current =
      facts === undefined || contraption === null || entry === undefined
        ? null
        : new ContraptionRun({ facts, data: contraption.data, entry });
    bump();
  }, [facts, contraption, example, bump]);
  useEffect(() => {
    make();
  }, [make]);
  const step = useCallback(() => {
    const run = runRef.current;
    if (run === null) return;
    const end =
      run.lastStepTick === 0 && (example.showroom?.steps.length ?? 0) === 0
        ? CLOCK_LOOP_TICKS
        : run.lastStepTick + LOOP_TAIL_TICKS;
    if (loop && run.tick > end) {
      make();
      return;
    }
    run.step();
    bump();
  }, [loop, make, bump, example]);
  useEffect(() => {
    if (!playing) return;
    const timer = setInterval(step, slower ? TICK_MS * SLOWER_BY : TICK_MS);
    return () => clearInterval(timer);
  }, [playing, slower, step]);
  const use = useCallback(
    (pos: Pos): boolean => {
      const used = runRef.current?.use(pos) ?? false;
      if (used) bump();
      return used;
    },
    [bump],
  );
  return { run: runRef.current, version, step, restart: make, use };
}

/** What {@link ContraptionPicture} draws of a run now (blocks, moving blocks, dust strengths). */
export function pictureOf(
  run: ContraptionRun,
): Pick<ContraptionPictureProps, 'blocks' | 'moving' | 'strengths' | 'usable'> {
  const moving: MovingBlock[] = [];
  for (const piston of run.movingPistons()) {
    for (const block of piston.blocks) {
      moving.push({
        from: run.toTemplate(block.from),
        to: run.toTemplate(block.to),
        state: block.state,
        progress: piston.progress,
      });
    }
  }
  const strengths = new Map<string, number>();
  // The template and one block of floor round it: the rest of the margin is not drawn.
  const [sx, , sz] = run.size;
  const blocks = run
    .blocks()
    .filter(({ pos }) => pos[0] >= -1 && pos[0] <= sx && pos[2] >= -1 && pos[2] <= sz);
  for (const block of blocks) {
    if (
      block.state.name === 'minecraft:redstone_wire' ||
      block.state.name === 'minecraft:comparator'
    ) {
      strengths.set(posKey(block.pos), run.strengthAt(block.pos));
    }
  }
  return {
    blocks,
    moving,
    strengths,
    usable: new Set(run.usable().map((part) => posKey(part.pos))),
  };
}
