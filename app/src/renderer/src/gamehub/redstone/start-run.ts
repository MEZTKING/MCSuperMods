/**
 * The run behind **Try how it starts** (plan brief B908, F9; ADR 0138 D1): a building holding a
 * command block chain, or a lobby's start button, running its redstone in a silent sim area of
 * its own (B906's `RedstoneRun` over `@msm/sim`'s signal engine; every number from the target's
 * redstone facts). The chain's first command block is watched: each time a signal reaches it
 * (a rising edge, as a command block runs once on each), the chain lights for a moment and the
 * count goes up. The commands themselves run in Try it; here the chain only lights.
 *
 * This module imports `@msm/sim` through `redstone-model`, so only the lazy `StartRun` chunk
 * imports it.
 *
 * @packageDocumentation
 */

import type { Project } from '@msm/core';
import type { RedstoneFacts } from '@msm/plugin-api';
import {
  blockWords,
  type PartUse,
  type Pos,
  posKey,
  RedstoneRun,
} from '../../studios/structures/redstone-model';

/** How many ticks the chain stays lit after a signal reached it. */
export const LIGHT_TICKS = 10;

/** Options of {@link StartRunModel}. */
export interface StartRunOptions {
  readonly facts: RedstoneFacts;
  /** The building's data (a structure template). */
  readonly data: unknown;
  /** The command block the signal starts (the chain's first, or the start button's). */
  readonly watch: Pos;
  readonly project?: Project;
}

/** One thing the user can use in the run. */
export interface StartUse {
  readonly pos: Pos;
  readonly use: PartUse;
  /** "Stand on the stone pressure plate", "Switch the lever (off)", "Press the stone button". */
  readonly words: string;
  /** A lever switched on, someone standing on a plate, a button held down. */
  readonly on: boolean;
}

/** The run of one building with its watched command block; see the module comment. */
export class StartRunModel {
  readonly run: RedstoneRun;
  readonly watch: Pos;
  /** How many times a signal has reached the watched block. */
  starts = 0;
  private powered = false;
  private litFor = 0;

  constructor(options: StartRunOptions) {
    this.watch = options.watch;
    this.run = new RedstoneRun({
      facts: options.facts,
      data: options.data,
      ...(options.project === undefined ? {} : { project: options.project }),
    });
    this.powered = this.poweredNow();
  }

  /** Ticks run since the building was placed. */
  get ticks(): number {
    return this.run.ticks;
  }

  /** Whether a signal reaches the watched block now. */
  poweredNow(): boolean {
    return this.run.engine.powered?.(this.run.toArea(this.watch)) ?? false;
  }

  /** Whether the chain is lit (a signal reached it in the last {@link LIGHT_TICKS} ticks). */
  get lit(): boolean {
    return this.litFor > 0;
  }

  /** Runs one game tick and watches the block. */
  step(): void {
    this.run.step();
    if (this.litFor > 0) this.litFor -= 1;
    const now = this.poweredNow();
    if (now && !this.powered) {
      this.starts += 1;
      this.litFor = LIGHT_TICKS;
    }
    this.powered = now;
  }

  /** The levers, buttons and plates of the building, with their state now. */
  uses(): StartUse[] {
    return this.run.parts
      .filter((part) => part.use !== undefined)
      .map((part) => {
        const use = part.use as PartUse;
        const state = this.run.stateAt(part.pos);
        const on =
          use === 'stand' ? this.run.standsOn(part.pos) : state?.properties.powered === 'true';
        const name = blockWords(part.state.name);
        const words =
          use === 'switch'
            ? `Switch the ${name} (${on ? 'on' : 'off'})`
            : use === 'press'
              ? `Press the ${name}${on ? ' (pressed)' : ''}`
              : on
                ? `Step off the ${name}`
                : `Stand on the ${name}`;
        return { pos: part.pos, use, words, on };
      });
  }

  /** Uses the part at `pos`; returns whether anything was used. */
  use(pos: Pos): boolean {
    return this.run.use(pos);
  }

  /** What the run met that happens only in Minecraft, once each. */
  get said(): readonly string[] {
    return this.run.said;
  }

  /** The status in one sentence. */
  sentence(): string {
    if (this.starts === 0) return 'Waiting for a signal.';
    return this.starts === 1
      ? 'A signal reached the first command block once.'
      : `A signal reached the first command block ${this.starts} times.`;
  }
}

/** `"x-y-z"` of a position, for test ids. */
export const posId = (pos: Pos): string => posKey(pos).replaceAll(',', '-');
