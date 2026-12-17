/**
 * The session bridge of working together (ADR 0162 D1, D5 to D7; D-c, D-d, D-e, D-l, D-m and D-n
 * as found; brief B1477): between the open mod's command stack and the runners (B1479), through
 * {@link TogetherSessionPort}. Loaded by `ProjectSession.shareTogether` when sharing starts; a mod
 * never shared never loads it (D14).
 *
 * - **Local changes out** are addressed from the state before and the state after each command,
 *   undo and redo (`address`), never from the stack's patches (TQ11), and sent in the order they
 *   were made with the bytes of every write under `assets/` seen through the session's files
 *   (D-n): a write with no command travels as a change with no operations.
 * - **Remote changes in** are re-addressed to this copy and applied with no undo step
 *   (`CommandStack.applyRemote`); their bytes are staged as ADR 0045's writes and written by the
 *   session's own effects. The reference index is not rebuilt for them: it is rebuilt as the
 *   session rebuilds it, when asked (TQ6).
 * - **Undo is translated at the moment of undo** (D-d as found): each local step's addressed
 *   forward and inverse and its clash keys are kept by the stack's step id (the steps stored
 *   before sharing began are read with `steps()`); a remote change marks the steps whose keys it
 *   meets, which then refuse with "Ann has changed this since; undo would lose their change", and
 *   an unmarked step is undone by running its addressed inverse on the current state
 *   (`undo(recipe)`), then sent as a new change. The translator stays installed until the session
 *   closes, since the stored patches are stale after the first remote change.
 * - **A guest** saves by asking the host, keeps no history, changes nothing while it only looks
 *   and nothing of a plugin it lacks (`guest-mode.ts`); **the host** saves by itself a minute
 *   after a change while anyone is joined (D-m), and its points name who changed what.
 *
 * @packageDocumentation
 */

import {
  type CommandEffect,
  type CommandEvent,
  CommandStack,
  type ElementKindRegistry,
  type JsonPatchOperation,
  type ProjectCommand,
  type ProjectFileSystem,
  projectFilesOf,
  type StepRecipe,
} from '@msm/core';
import {
  type AddressedOperation,
  type AssetWrite,
  address,
  applyAddressed,
  changeKeys,
  clashesWith,
  type FileEntry,
  fileList,
  isSharedFile,
  patchesFor,
  TOGETHER_LIMITS,
} from '@msm/core/together';
import type { Project } from '@msm/plugin-api';
import type { HistoryPoints } from '../history-points';
import { BigChanges } from './big-changes';
import {
  cannotUndoWords,
  changedSinceWords,
  guestRefusal,
  LOOK_ONLY,
  savedWords,
  saveUnreachable,
} from './guest-mode';
import type {
  IncomingBytes,
  LocalChange,
  ModFiles,
  RemoteChange,
  StagedBytes,
  TogetherOptions,
  TogetherRole,
  TogetherSessionPort,
} from './port';

/** `ASSET_UNDO_DIR` of `project-session.ts`, kept out of this chunk's imports (a test ties them). */
export const UNDO_DIR = '.msm/undo';
/** `ASSET_WRITE_EFFECT` of `project-session.ts` (a test ties them). */
export const ASSET_WRITE = 'app.asset-write';
/** The label of a change that only writes bytes (a picture replaced in place, D-n). */
export const BYTES_LABEL = 'Pictures or sounds changed';
/** How long after a change the host's mod saves itself while someone is joined (D-m). */
export const AUTOSAVE_MS = 60_000;

/** What the bridge needs of the session; given by `ProjectSession.shareTogether`. */
export interface BridgeSession {
  /** The session's files (main's scoped root): staged bytes and the mod's pictures and sounds. */
  fs: ProjectFileSystem;
  /** The session's points: authors for labels, the writes seen, off for a guest. */
  history: Pick<HistoryPoints, 'authors' | 'onWrite' | 'off'>;
  /** The session's kinds, for the mod's files. */
  registry: ElementKindRegistry;
  /** The session's own save (the host's). */
  save(): Promise<void>;
  /** The project as a save writes it (its plugins in use). */
  saved(project: Project): Project;
  /** Resolves when the session's byte moves are done. */
  flush(): Promise<void>;
}

/** The bridge as the session uses it (types only in first paint). */
export interface TogetherHook {
  /** The port while the mod is shared, else `null`. */
  readonly port: TogetherSessionPort | null;
  /** Whether this copy is a guest's, while shared: Save asks the host. */
  readonly guest: boolean;
  /** Every stack event, with the state before it. */
  event(event: CommandEvent, previous: Project | null): void;
  /** Undo (`back`) or redo, translated; refused in words when someone changed the same since. */
  move(back: boolean): boolean;
  /** A guest's Save: asks the host. */
  save(): Promise<void>;
  /** Runs a big change (D-l). */
  big<T>(label: string, run: () => T): T;
  /** Starts (or starts again) sharing the mod. */
  share(options: TogetherOptions): TogetherSessionPort;
  /** Stops sharing; undo stays translated until {@link close}. */
  stop(): void;
  /** The session closed the mod. */
  close(): void;
}

/** A local step's addressed forms (D-d as found). */
interface StepForms {
  forward: AddressedOperation[];
  inverse: AddressedOperation[];
  keys: string[];
}

/** `state` with `patches` applied, through a throwaway stack (the app has no Immer of its own). */
function patched(state: Project, patches: readonly JsonPatchOperation[]): Project {
  const scratch = new CommandStack(state, { limit: 1 });
  scratch.applyRemote(patches);
  return scratch.state;
}

/** The files ADR 0045's asset writes of `effects` write. */
function effectFiles(effects: readonly CommandEffect[]): AssetWrite[] {
  const files: AssetWrite[] = [];
  for (const effect of effects) {
    const file = (effect.data as { file?: unknown } | undefined)?.file;
    if (effect.type === ASSET_WRITE && typeof file === 'string') {
      files.push({ path: file, sha256: '', size: 0 });
    }
  }
  return files;
}

async function sha256Of(bytes: Uint8Array): Promise<string> {
  const digest = new Uint8Array(
    await crypto.subtle.digest('SHA-256', bytes as Uint8Array<ArrayBuffer>),
  );
  let hex = '';
  for (const byte of digest) hex += byte.toString(16).padStart(2, '0');
  return hex;
}

const isAssetFile = (path: string) => path.startsWith('assets/') && isSharedFile(path);

/** The session bridge; one per open mod, made the first time it is shared. */
export class SessionBridge implements TogetherHook, TogetherSessionPort {
  readonly #stack: CommandStack;
  readonly #session: BridgeSession;
  readonly #forms = new Map<number, StepForms>();
  /** Who marked a step, for the refusal's words. */
  readonly #markedBy = new Map<number, string>();
  readonly #bigs = new BigChanges();
  readonly #changes = new Set<(change: LocalChange) => void>();
  readonly #words = new Set<(words: string) => void>();
  /** Bytes by SHA-256, oldest first, at most {@link TOGETHER_LIMITS.joinBytes} in all. */
  readonly #bytes = new Map<string, Uint8Array>();
  #bytesHeld = 0;
  /** Remote bytes about to be written, by path: their writes are not sent back. */
  readonly #incoming = new Map<string, string>();
  /** Changes go out one after another, bytes hashed in their turn. */
  #out: Promise<void> = Promise.resolve();
  #options: TogetherOptions | null = null;
  #canChange = true;
  #joined = 0;
  #timer: ReturnType<typeof setTimeout> | null = null;
  #saveRequest: (() => Promise<number>) | null = null;
  #staged = 0;
  #remoteSeen = false;
  #unwrap: (() => void) | null = null;
  readonly #bigListeners = new Set<(label: string | null) => void>();

  /**
   * @param stack - The open mod's command stack.
   * @param session - What the bridge needs of the session.
   */
  constructor(stack: CommandStack, session: BridgeSession) {
    this.#stack = stack;
    this.#session = session;
    this.#formsOfStored();
    this.#bigs.on((label) => {
      for (const listener of [...this.#bigListeners]) listener(label);
    });
  }

  // The hook -------------------------------------------------------------------------------

  get port(): TogetherSessionPort | null {
    return this.#options === null ? null : this;
  }

  get guest(): boolean {
    return this.#options?.role === 'guest';
  }

  get role(): TogetherRole {
    return this.#options?.role ?? 'host';
  }

  share(options: TogetherOptions): TogetherSessionPort {
    this.stop();
    this.#options = options;
    this.#canChange = options.canChange ?? true;
    const { history } = this.#session;
    history.onWrite = (path, data) => this.#written(path, data);
    if (options.role === 'guest') {
      history.off = true;
      const stack = this.#stack;
      const execute = stack.execute;
      // The one door every edit goes through: a guest's refused change never reaches the stack.
      stack.execute = (command) => {
        const refusal = this.#refusal(command);
        if (refusal === null) return execute.call(stack, command);
        this.#say(refusal);
        return [];
      };
      this.#unwrap = () => {
        delete (stack as { execute?: unknown }).execute;
      };
    }
    return this;
  }

  stop(): void {
    if (this.#options === null) return;
    this.#options = null;
    const { history } = this.#session;
    if (history.onWrite !== null) history.onWrite = null;
    history.off = false;
    this.#unwrap?.();
    this.#unwrap = null;
    if (this.#timer !== null) clearTimeout(this.#timer);
    this.#timer = null;
    this.#joined = 0;
    this.#saveRequest = null;
    this.#changes.clear();
    this.#words.clear();
    this.#bigListeners.clear();
    this.#incoming.clear();
  }

  close(): void {
    this.stop();
    this.#forms.clear();
    this.#markedBy.clear();
    this.#bytes.clear();
    this.#bytesHeld = 0;
  }

  event(event: CommandEvent, previous: Project | null): void {
    if (event.type === 'reset' || previous === null) return;
    const options = this.#options;
    if (options !== null) this.#changed();
    if (event.type === 'remote') return;
    const forward = address(previous, event.state);
    const inverse = address(event.state, previous);
    const step = event.step;
    if (step !== undefined) {
      const kept = this.#forms.get(step);
      if (event.type === 'execute' && kept !== undefined) {
        this.#setForms(
          step,
          [...kept.forward, ...forward],
          [...inverse, ...kept.inverse],
          event.effects,
          kept.keys,
        );
      } else if (event.type === 'undo') {
        this.#setForms(step, inverse, forward, event.effects);
      } else {
        this.#setForms(step, forward, inverse, event.effects);
      }
      if (event.type === 'execute' && kept === undefined) this.#prune();
    }
    if (options === null || forward.length === 0) return;
    this.#session.history.authors.add(options.name);
    const label = event.label ?? '';
    this.#send({
      label:
        event.type === 'undo' ? `Undo ${label}` : event.type === 'redo' ? `Redo ${label}` : label,
      ops: forward,
      assets: [],
      ...(this.#bigs.running ? { big: true as const } : {}),
    });
  }

  move(back: boolean): boolean {
    const stack = this.#stack;
    const { steps, position } = stack.steps();
    const step = steps[back ? position - 1 : position];
    if (step === undefined) return false;
    const refusal = this.undoRefusal(!back);
    if (refusal !== null) {
      this.#say(refusal);
      return false;
    }
    const kept = this.#forms.get(step.id);
    try {
      if (kept === undefined) {
        if (this.#remoteSeen) throw new Error('stale');
        return back ? stack.undo() : stack.redo();
      }
      const ops = back ? kept.inverse : kept.forward;
      const recipe: StepRecipe = (draft) => applyAddressed(draft, ops);
      return back ? stack.undo(recipe) : stack.redo(recipe);
    } catch {
      this.#say(cannotUndoWords(!back));
      return false;
    }
  }

  async save(): Promise<void> {
    const host = this.#options?.hostName ?? 'the host';
    const request = this.#saveRequest;
    const state = this.#stack.state;
    let at: number;
    try {
      if (request === null) throw new Error('No host to ask.');
      at = await request();
    } catch {
      this.#say(saveUnreachable(host));
      return;
    }
    if (this.#stack.state === state) this.#stack.markSaved();
    this.#say(savedWords(host, at));
  }

  big<T>(label: string, run: () => T): T {
    return this.#bigs.run(label, run);
  }

  // The port -------------------------------------------------------------------------------

  state(): Project {
    return this.#stack.state;
  }

  onChange(listener: (change: LocalChange) => void): () => void {
    this.#changes.add(listener);
    return () => {
      this.#changes.delete(listener);
    };
  }

  onBig(listener: (label: string | null) => void): () => void {
    this.#bigListeners.add(listener);
    return () => {
      this.#bigListeners.delete(listener);
    };
  }

  onWords(listener: (words: string) => void): () => void {
    this.#words.add(listener);
    return () => {
      this.#words.delete(listener);
    };
  }

  async stageBytes(
    writes: readonly IncomingBytes[],
    read: (sha256: string) => Promise<Uint8Array>,
  ): Promise<StagedBytes> {
    const effects: CommandEffect[] = [];
    for (const write of writes) {
      if (!isAssetFile(write.path)) {
        throw new Error(`Not a picture or sound of the mod: ${JSON.stringify(write.path)}.`);
      }
      let after: string | null = null;
      if (write.sha256 !== undefined) {
        const bytes = this.#bytes.get(write.sha256) ?? (await read(write.sha256));
        if (
          bytes.byteLength > TOGETHER_LIMITS.fileBytes ||
          (await sha256Of(bytes)) !== write.sha256
        ) {
          throw new Error(`The bytes for ${write.path} do not match.`);
        }
        this.#keep(write.sha256, bytes);
        this.#staged += 1;
        after = `${UNDO_DIR}/together-${this.#staged}/after`;
        await this.#session.fs.writeFile(after, bytes);
      }
      effects.push({ type: ASSET_WRITE, data: { file: write.path, before: null, after } });
    }
    return { writes: [...writes], effects };
  }

  applyRemote(change: RemoteChange, staged?: StagedBytes): void {
    const stack = this.#stack;
    const patches = patchesFor(stack.state, change.ops);
    const writes = staged?.writes ?? [];
    const meets = clashesWith(
      changeKeys(
        change.ops,
        writes.map(({ path }) => ({ path, sha256: '', size: 0 })),
      ),
    );
    stack.applyRemote(patches, (staged?.effects ?? []) as CommandEffect[], {
      label: change.label,
      author: change.author,
      touches: (step) => {
        const kept = this.#forms.get(step.id);
        if (kept !== undefined && !meets(kept.keys)) return false;
        this.#markedBy.set(step.id, change.name);
        return true;
      },
    });
    this.#remoteSeen = true;
    for (const write of writes) {
      if (write.sha256 !== undefined) this.#incoming.set(write.path, write.sha256);
    }
    this.#session.history.authors.add(change.name);
  }

  async files(): Promise<ModFiles> {
    const { fs, registry } = this.#session;
    await this.#session.flush();
    const state = this.#stack.state;
    const entries: FileEntry[] = [];
    const add = async (path: string, bytes: Uint8Array) => {
      const sha256 = await sha256Of(bytes);
      this.#keep(sha256, bytes);
      entries.push({ path, sha256, size: bytes.byteLength });
    };
    for (const [path, bytes] of projectFilesOf(this.#session.saved(state), registry)) {
      await add(path, bytes);
    }
    for (const namespace of state.namespaces) {
      for (const asset of namespace.assets) {
        const path = `assets/${namespace.name}/${asset.path}`;
        if (isAssetFile(path) && (await fs.exists(path))) await add(path, await fs.readFile(path));
      }
    }
    return { state, files: fileList(entries) };
  }

  bytes(sha256: string): Uint8Array | undefined {
    return this.#bytes.get(sha256);
  }

  setJoined(count: number): void {
    this.#joined = count;
    if (count === 0 && this.#timer !== null) {
      clearTimeout(this.#timer);
      this.#timer = null;
    }
  }

  setSaveRequest(handler: (() => Promise<number>) | null): void {
    this.#saveRequest = handler;
  }

  setCanChange(can: boolean): void {
    this.#canChange = can;
  }

  undoRefusal(redo = false): string | null {
    const stack = this.#stack;
    if (this.guest && !this.#canChange) return LOOK_ONLY;
    if (!stack.isMarked(redo ? 'redo' : 'undo')) return null;
    const { steps, position } = stack.steps();
    const step = steps[redo ? position : position - 1];
    return changedSinceWords(
      (step === undefined ? undefined : this.#markedBy.get(step.id)) ?? 'Someone',
      redo,
    );
  }

  // Inside ---------------------------------------------------------------------------------

  /** The forms of the steps stored before the bridge was made, from their stored patches. */
  #formsOfStored(): void {
    const { steps, position } = this.#stack.steps();
    try {
      let state = this.#stack.state;
      for (let index = position - 1; index >= 0; index--) {
        const step = steps[index] as (typeof steps)[number];
        const before = patched(state, step.inverseJson);
        this.#setForms(step.id, address(before, state), address(state, before), step.effects);
        state = before;
      }
      state = this.#stack.state;
      for (let index = position; index < steps.length; index++) {
        const step = steps[index] as (typeof steps)[number];
        const after = patched(state, step.forwardJson);
        this.#setForms(step.id, address(state, after), address(after, state), step.effects);
        state = after;
      }
    } catch {
      // A step whose patches do not apply keeps no forms: it is undone as stored, or refused
      // once someone else's change has arrived.
    }
  }

  #setForms(
    step: number,
    forward: AddressedOperation[],
    inverse: AddressedOperation[],
    effects: readonly CommandEffect[],
    keys: readonly string[] = [],
  ): void {
    const all = new Set([...keys, ...changeKeys([...forward, ...inverse], effectFiles(effects))]);
    this.#forms.set(step, { forward, inverse, keys: [...all] });
  }

  /** Drops the forms of steps the stack no longer holds. */
  #prune(): void {
    if (this.#forms.size <= 2 * 200) return;
    const held = new Set(this.#stack.steps().steps.map((step) => step.id));
    for (const id of this.#forms.keys()) {
      if (!held.has(id)) {
        this.#forms.delete(id);
        this.#markedBy.delete(id);
      }
    }
  }

  /** Why a guest may not run a command, or `null`; a recipe that throws is left to the stack. */
  #refusal(command: ProjectCommand): string | null {
    const options = this.#options;
    if (options === null || (this.#canChange && options.missingPlugin === undefined)) return null;
    const state = this.#stack.state;
    // A dry run on a throwaway stack (states are frozen; nothing is shared back).
    const scratch = new CommandStack(state, { limit: 1 });
    try {
      scratch.execute({ ...command, effects: [] });
    } catch {
      return null;
    }
    const next = scratch.state;
    const ops = address(state, next);
    if (ops.length === 0) {
      return (command.effects?.length ?? 0) > 0 && !this.#canChange ? LOOK_ONLY : null;
    }
    return guestRefusal(
      ops,
      this.#canChange,
      options.missingPlugin,
      (name) =>
        state.namespaces
          .find((namespace) => namespace.name === name)
          ?.elements.map((element) => element.kind) ?? [],
    );
  }

  /** A change made: the host's autosave starts its minute (D-m). */
  #changed(): void {
    if (this.#options?.role !== 'host' || this.#joined === 0 || this.#timer !== null) return;
    this.#timer = setTimeout(() => {
      this.#timer = null;
      if (this.#options !== null && this.#stack.isDirty) {
        this.#session.save().catch(() => {
          // The status line says why; the next change starts another minute.
        });
      }
    }, this.#options.autosaveMs ?? AUTOSAVE_MS);
  }

  /** A file written through the session's files: bytes under `assets/` travel (D-n). */
  #written(path: string, data: Uint8Array): void {
    if (this.#options === null || !isAssetFile(path)) return;
    const expected = this.#incoming.get(path);
    this.#incoming.delete(path);
    const big = this.#bigs.running;
    const name = this.#options.name;
    this.#queue(async () => {
      const sha256 = await sha256Of(data);
      this.#keep(sha256, data);
      if (expected === sha256) return;
      this.#session.history.authors.add(name);
      this.#emit({
        label: BYTES_LABEL,
        ops: [],
        assets: [{ path, sha256, size: data.byteLength }],
        ...(big ? { big: true as const } : {}),
      });
    });
  }

  #send(change: LocalChange): void {
    this.#queue(() => this.#emit(change));
  }

  #queue(job: () => unknown): void {
    this.#out = this.#out
      .then(async () => {
        await job();
      })
      .catch(() => {
        // One change that could not be made ready never stops the ones after it.
      });
  }

  #emit(change: LocalChange): void {
    for (const listener of [...this.#changes]) {
      try {
        listener(change);
      } catch {
        // A runner's listener never stops the session.
      }
    }
  }

  #say(words: string): void {
    for (const listener of [...this.#words]) {
      try {
        listener(words);
      } catch {
        // As above.
      }
    }
  }

  #keep(sha256: string, bytes: Uint8Array): void {
    const had = this.#bytes.get(sha256);
    if (had !== undefined) {
      this.#bytes.delete(sha256);
      this.#bytesHeld -= had.byteLength;
    }
    this.#bytes.set(sha256, bytes);
    this.#bytesHeld += bytes.byteLength;
    for (const [key, value] of this.#bytes) {
      if (this.#bytesHeld <= TOGETHER_LIMITS.joinBytes) break;
      this.#bytes.delete(key);
      this.#bytesHeld -= value.byteLength;
    }
  }
}
