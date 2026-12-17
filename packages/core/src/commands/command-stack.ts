/**
 * The undoable command stack. Every edit to a project goes through it.
 *
 * @packageDocumentation
 */

import type { Project } from '@msm/plugin-api';
import {
  applyPatches,
  type Draft,
  enablePatches,
  freeze,
  type Patch,
  produceWithPatches,
} from 'immer';
import { immerPatchesToJsonPatch, type JsonPatchOperation, parseJsonPointer } from './json-pointer';

enablePatches();

/**
 * A side effect outside the project document that a command records in its history entry
 * (ADR 0045), for example an asset file write. The stack never performs effects: it hands them
 * to subscribers with every `execute`, `undo` and `redo` event, and the host does the work
 * (writes the new bytes on execute and redo, restores the old ones on undo). `data` is opaque
 * to the stack and must not be mutated.
 */
export interface CommandEffect {
  /** Effect type, namespaced by its owner, for example `app.asset-write`. */
  readonly type: string;
  /** What the host needs to perform and revert the effect. */
  readonly data?: unknown;
}

/**
 * One undoable edit: an Immer recipe applied to a draft of the project.
 */
export interface ProjectCommand {
  /** Stable command id, for example `core.add-element`. */
  id: string;
  /** Label shown in the Edit menu ("Undo <label>"), in British English. */
  label: string;
  /**
   * Coalescing key. When the previous history entry was recorded with the same key less than
   * the stack's coalescing window ago, and nothing was undone, redone, reset or saved since,
   * this command merges into that entry instead of adding a new undo step.
   */
  coalesce?: string;
  /**
   * Mutates the draft. Throwing aborts the command and leaves the state unchanged.
   *
   * @param draft - A mutable draft of the project.
   */
  apply(draft: Draft<Project>): void;
  /**
   * Side effects recorded with the command (ADR 0045). A command whose recipe changes nothing
   * is still recorded when it carries effects.
   */
  effects?: readonly CommandEffect[];
}

/** Sent to subscribers after every state change. */
export interface CommandEvent {
  /**
   * What happened. `remote` is a change made on another copy of the project and applied by
   * {@link CommandStack.applyRemote} without an undo step (ADR 0162 D6).
   */
  type: 'execute' | 'undo' | 'redo' | 'reset' | 'remote';
  /** The label of the command executed, undone or redone, or the one given with a remote change. */
  label?: string;
  /** Who made a remote change, as given to {@link CommandStack.applyRemote}; opaque to the stack. */
  author?: string;
  /**
   * The undo step executed into, undone or redone ({@link StoredStep.id}); the same id when an
   * edit coalesces into the step. Absent for `reset` and `remote`.
   */
  step?: number;
  /** The new state. */
  state: Project;
  /** The RFC 6902 patch that turned the previous state into `state`; empty for `reset`. */
  patches: JsonPatchOperation[];
  /**
   * The effects of the command executed, undone or redone, in execution order; empty for
   * `reset` and for commands without effects. Hosts perform them in this order on `execute`
   * and `redo` and revert them in reverse order on `undo`. When commands coalesce, an
   * `execute` event carries only the new command's effects, while later `undo` and `redo`
   * events carry the merged entry's.
   */
  effects: readonly CommandEffect[];
}

/** A stored undo step, as {@link CommandStack.steps} and {@link RemoteChangeOptions.touches} see it. */
export interface StoredStep {
  /** The step's id: given when the step is made, unchanged while edits coalesce into it. */
  readonly id: number;
  /** The step's label. */
  readonly label: string;
  /** The RFC 6902 patch that redoes the step. */
  readonly forwardJson: readonly JsonPatchOperation[];
  /** The RFC 6902 patch that undoes the step. */
  readonly inverseJson: readonly JsonPatchOperation[];
  /** The step's effects. */
  readonly effects: readonly CommandEffect[];
}

/** Options for {@link CommandStack.applyRemote} (ADR 0162 D6). */
export interface RemoteChangeOptions {
  /** Carried in the `remote` event; opaque to the stack. */
  label?: string;
  /** Who made the change, carried in the `remote` event; opaque to the stack. */
  author?: string;
  /**
   * Whether the remote change touched a stored step. Called for each step not yet marked; a
   * step it returns `true` for is marked, and `undo` and `redo` refuse a marked step. Marks last
   * until `reset`. Stored patches are not re-pathed (ADR 0162 D6 as found): after a remote
   * change, a caller undoes and redoes with its own recipe ({@link CommandStack.undo}).
   */
  touches?: (step: StoredStep) => boolean;
}

/** The stored undo steps and where undo stands, from {@link CommandStack.steps}. */
export interface StoredSteps {
  /** Every stored step, oldest first. */
  readonly steps: readonly StoredStep[];
  /** How many of them are applied: `undo` reverts `steps[position - 1]`, `redo` applies `steps[position]`. */
  readonly position: number;
}

/** A caller's recipe run by {@link CommandStack.undo} or {@link CommandStack.redo} in place of the stored patches. */
export type StepRecipe = (draft: Draft<Project>) => void;

/** JSON patch operations as Immer patches; keys stay strings, which Immer's arrays accept. */
const toImmer = (operations: readonly JsonPatchOperation[]): Patch[] =>
  operations.map((operation) => ({ ...operation, path: parseJsonPointer(operation.path) }));

interface HistoryEntry {
  id: number;
  label: string;
  forward: Patch[];
  inverse: Patch[];
  forwardJson: JsonPatchOperation[];
  inverseJson: JsonPatchOperation[];
  version: number;
  effects: readonly CommandEffect[];
  coalesce?: string;
  /** When the entry was last executed or merged into, from the stack's clock. */
  time: number;
  /** Set when a remote change touched the step; `undo` and `redo` then refuse it. */
  marked?: boolean;
}

/** Options for {@link CommandStack}. */
export interface CommandStackOptions {
  /** Maximum number of undo steps (default 200). */
  limit?: number;
  /** How long, in milliseconds, commands with the same coalescing key keep merging (default 800). */
  coalesceWindowMs?: number;
  /** The clock used for coalescing, in milliseconds (default `Date.now`). */
  now?: () => number;
}

/**
 * An Immer-based undo/redo stack over an immutable {@link Project}.
 *
 * States are deeply frozen. The project is dirty when its current version differs from the
 * version last marked as saved, so undoing back to the saved point makes it clean again.
 */
export class CommandStack {
  #state: Project;
  #history: HistoryEntry[] = [];
  /** Number of history entries currently applied. */
  #position = 0;
  /** Version of the state before the first history entry. */
  #baseVersion: number;
  #savedVersion: number;
  #nextVersion = 0;
  #nextStep = 1;
  readonly #limit: number;
  readonly #coalesceWindowMs: number;
  readonly #now: () => number;
  /** The entry the next command may merge into; cleared by undo, redo, reset and save. */
  #coalesceTarget: HistoryEntry | undefined;
  readonly #listeners = new Set<(event: CommandEvent) => void>();

  /**
   * @param initial - The starting state. It is deeply frozen and treated as saved.
   * @param options - `limit` caps the number of undo steps (default 200); `coalesceWindowMs`
   *   (default 800) and `now` (default `Date.now`) control command coalescing.
   */
  constructor(initial: Project, options: CommandStackOptions = {}) {
    const limit = options.limit ?? 200;
    if (!Number.isInteger(limit) || limit < 1) {
      throw new RangeError('CommandStack limit must be a positive integer.');
    }
    const window = options.coalesceWindowMs ?? 800;
    if (!Number.isFinite(window) || window < 0) {
      throw new RangeError('CommandStack coalesceWindowMs must be a non-negative number.');
    }
    this.#limit = limit;
    this.#coalesceWindowMs = window;
    this.#now = options.now ?? Date.now;
    this.#state = freeze(initial, true);
    this.#baseVersion = this.#nextVersion++;
    this.#savedVersion = this.#baseVersion;
  }

  /** The current project state (deeply frozen). */
  get state(): Project {
    return this.#state;
  }

  /** Whether there is a command to undo. */
  get canUndo(): boolean {
    return this.#position > 0;
  }

  /** Whether there is a command to redo. */
  get canRedo(): boolean {
    return this.#position < this.#history.length;
  }

  /** Whether the state differs from the last saved state. */
  get isDirty(): boolean {
    return this.#currentVersion() !== this.#savedVersion;
  }

  /** The label of the command `undo` would revert. */
  undoLabel(): string | undefined {
    return this.#history[this.#position - 1]?.label;
  }

  /** The label of the command `redo` would re-apply. */
  redoLabel(): string | undefined {
    return this.#history[this.#position]?.label;
  }

  /**
   * Whether a remote change touched the step `undo` would revert (or, with `'redo'`, the one
   * `redo` would apply), so that `undo` (or `redo`) refuses it.
   */
  isMarked(which: 'undo' | 'redo' = 'undo'): boolean {
    return this.#history[this.#position - (which === 'undo' ? 1 : 0)]?.marked === true;
  }

  /**
   * Runs a command and records it. Commands that change nothing and carry no effects are not
   * recorded.
   * Executing discards any redo history. A command with a `coalesce` key merges into the
   * previous entry when that entry has the same key, was recorded within the coalescing
   * window and nothing was undone, redone, reset or saved since; the merged entry keeps its
   * label and undoes both edits in one step.
   *
   * @param command - The command.
   * @returns The RFC 6902 patch the command produced.
   */
  execute(command: ProjectCommand): JsonPatchOperation[] {
    const [next, forward, inverse] = produceWithPatches(this.#state, (draft) => {
      command.apply(draft);
    });
    const effects: readonly CommandEffect[] = Object.freeze([...(command.effects ?? [])]);
    if (forward.length === 0 && effects.length === 0) return [];
    const forwardJson = immerPatchesToJsonPatch(forward);
    const inverseJson = immerPatchesToJsonPatch(inverse);
    const time = this.#now();

    const previous = this.#coalesceTarget;
    if (
      command.coalesce !== undefined &&
      previous !== undefined &&
      previous.coalesce === command.coalesce &&
      previous === this.#history[this.#position - 1] &&
      this.#position === this.#history.length &&
      time - previous.time < this.#coalesceWindowMs
    ) {
      previous.forward = [...previous.forward, ...forward];
      previous.inverse = [...inverse, ...previous.inverse];
      previous.forwardJson = [...previous.forwardJson, ...forwardJson];
      previous.inverseJson = [...inverseJson, ...previous.inverseJson];
      previous.effects = Object.freeze([...previous.effects, ...effects]);
      previous.version = this.#nextVersion++;
      previous.time = time;
      this.#state = next;
      this.#emit({
        type: 'execute',
        label: previous.label,
        step: previous.id,
        state: next,
        patches: forwardJson,
        effects,
      });
      return forwardJson;
    }

    const entry: HistoryEntry = {
      id: this.#nextStep++,
      label: command.label,
      forward,
      inverse,
      forwardJson,
      inverseJson,
      version: this.#nextVersion++,
      effects,
      time,
      ...(command.coalesce === undefined ? {} : { coalesce: command.coalesce }),
    };
    this.#coalesceTarget = entry;
    this.#history.splice(this.#position);
    this.#history.push(entry);
    while (this.#history.length > this.#limit) {
      const dropped = this.#history.shift() as HistoryEntry;
      this.#baseVersion = dropped.version;
    }
    this.#position = this.#history.length;
    this.#state = next;
    this.#emit({
      type: 'execute',
      label: entry.label,
      step: entry.id,
      state: next,
      patches: forwardJson,
      effects,
    });
    return forwardJson;
  }

  /**
   * Applies a change made on another copy of the project (ADR 0162 D6): JSON patches already
   * addressed to this copy, with their effects. It adds no undo step, leaves undo and redo
   * where they were, ends coalescing and makes the state dirty. Stored steps are marked through
   * `options.touches`; their patches are kept as they are. A change with no patches and no
   * effects does nothing.
   *
   * @param patches - The change, as RFC 6902 operations on this copy's paths.
   * @param effects - Its effects, handed to subscribers in the `remote` event.
   * @param options - The label and author for the event, and the functions over stored steps.
   * @throws Error If a patch does not apply, or a given function throws; nothing changes then.
   */
  applyRemote(
    patches: readonly JsonPatchOperation[],
    effects: readonly CommandEffect[] = [],
    options: RemoteChangeOptions = {},
  ): void {
    if (!patches.length && !effects.length) return;
    const next = applyPatches(this.#state, toImmer(patches));
    const { touches, ...named } = options;
    const marks = this.#history.map((entry) => entry.marked || touches?.(entry));
    // Every state in the history now holds the remote change, so none is the saved one.
    this.#baseVersion = this.#nextVersion++;
    this.#history.forEach((entry, index) => {
      if (marks[index]) entry.marked = true;
      entry.version = this.#nextVersion++;
    });
    this.#coalesceTarget = undefined;
    this.#state = next;
    this.#emit({
      type: 'remote',
      ...named,
      state: next,
      patches: [...patches],
      effects: Object.freeze([...effects]),
    });
  }

  /**
   * The stored undo steps, oldest first, and how many are applied (ADR 0162 D6 as found): read
   * when working together starts, for the steps made before.
   */
  steps(): StoredSteps {
    const steps = this.#history.map(({ id, label, forwardJson, inverseJson, effects }) => ({
      id,
      label,
      forwardJson,
      inverseJson,
      effects,
    }));
    return { steps, position: this.#position };
  }

  /**
   * Reverts the last applied command.
   *
   * @param recipe - Run on the current state in place of the stored inverse patch (ADR 0162 D6
   *   as found: undo translated at the moment of undo); the patches it produces become the
   *   step's stored inverse, and their inverse its forward, and the step moves to the redo list
   *   as without it. Throwing changes nothing.
   * @returns `false` if there was nothing to undo, or the step is marked ({@link isMarked}).
   */
  undo(recipe?: StepRecipe): boolean {
    return this.#move(true, recipe);
  }

  /**
   * Re-applies the last undone command.
   *
   * @param recipe - Run on the current state in place of the stored forward patch; the patches
   *   it produces become the step's stored forward, and their inverse its inverse. Throwing
   *   changes nothing.
   * @returns `false` if there was nothing to redo, or the step is marked ({@link isMarked}).
   */
  redo(recipe?: StepRecipe): boolean {
    return this.#move(false, recipe);
  }

  #move(back: boolean, recipe?: StepRecipe): boolean {
    const entry = this.#history[this.#position - (back ? 1 : 0)];
    if (entry === undefined || entry.marked) return false;
    let patches = back ? entry.inverseJson : entry.forwardJson;
    if (recipe === undefined) {
      this.#state = applyPatches(this.#state, back ? entry.inverse : entry.forward);
    } else {
      const [next, done, reverse] = produceWithPatches(this.#state, recipe);
      patches = immerPatchesToJsonPatch(done);
      const reverseJson = immerPatchesToJsonPatch(reverse);
      Object.assign(
        entry,
        back
          ? { inverse: done, inverseJson: patches, forward: reverse, forwardJson: reverseJson }
          : { forward: done, forwardJson: patches, inverse: reverse, inverseJson: reverseJson },
      );
      this.#state = next;
    }
    this.#coalesceTarget = undefined;
    this.#position += back ? -1 : 1;
    this.#emit({
      type: back ? 'undo' : 'redo',
      label: entry.label,
      step: entry.id,
      state: this.#state,
      patches,
      effects: entry.effects,
    });
    return true;
  }

  /**
   * Replaces the state, clears the history and marks the new state as saved. Used after
   * opening a project.
   *
   * @param state - The new state. It is deeply frozen.
   */
  reset(state: Project): void {
    this.#state = freeze(state, true);
    this.#history = [];
    this.#coalesceTarget = undefined;
    this.#position = 0;
    this.#baseVersion = this.#nextVersion++;
    this.#savedVersion = this.#baseVersion;
    this.#emit({ type: 'reset', state: this.#state, patches: [], effects: [] });
  }

  /** Records the current state as saved. The next command starts a new undo step. */
  markSaved(): void {
    this.#coalesceTarget = undefined;
    this.#savedVersion = this.#currentVersion();
  }

  /**
   * Subscribes to state changes.
   *
   * @param listener - Called after every execute, undo, redo, reset and remote change.
   * @returns A function that unsubscribes.
   */
  subscribe(listener: (event: CommandEvent) => void): () => void {
    this.#listeners.add(listener);
    return () => {
      this.#listeners.delete(listener);
    };
  }

  #currentVersion(): number {
    return this.#position === 0
      ? this.#baseVersion
      : (this.#history[this.#position - 1] as HistoryEntry).version;
  }

  #emit(event: CommandEvent): void {
    for (const listener of [...this.#listeners]) listener(event);
  }
}
