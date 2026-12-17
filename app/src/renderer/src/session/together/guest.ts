/**
 * A guest's runner of working together (ADR 0162 D1, D4 to D7 and D9; brief B1479): a friend who
 * joins someone's mod with their invite code.
 *
 * - **Joining:** the invite code makes the answer code to send back; once the link is open and
 *   the three words checked, each side sends its hello and a different version stops the join
 *   in words (D-k); when the host lets the guest in, its files list arrives and the bytes this
 *   copy lacks are asked for by SHA-256 and written into the working folder through main (D-e),
 *   which is then opened as the guest's copy, never in Recent and with no history.
 * - **Changes:** the guest's own changes go to the host and wait there for an answer
 *   (`GuestPending`); someone else's change rolls back those it meets, and a refused one is
 *   rolled back with "Ann changed this at the same moment; your change was not kept" and
 *   **Put mine back** (D5). A big change waits for the host's **Allow** (D-l). Past 500 unsent
 *   changes or 4 MiB the guest stops editing until they are answered (D-i).
 * - **The link:** a drop is tried again by the link for five minutes; **Try again** tries now,
 *   and what could not be sent goes then, checked by the host's clash rule (D7 as found).
 * - **Leaving:** the working folder is deleted when the guest leaves, is sent out or the host
 *   stops, unless **Keep a copy…** asks for it first (B1481).
 *
 * Nothing here is in first paint: the runners are loaded when sharing starts.
 *
 * @packageDocumentation
 */

import {
  address,
  applyTo,
  type ChangeMessage,
  compareHello,
  type FileEntry,
  type FilesMessage,
  GuestPending,
  type HelloMessage,
  HOST,
  type PendingChange,
  PendingFullError,
  type PersonId,
  type Rebase,
  type RefuseReason,
  TOGETHER_PROTOCOL_VERSION,
  type TogetherMessage,
  validateMessage,
} from '@msm/core/together';
import type { Project } from '@msm/plugin-api';
import type { TogetherPlatform } from '../../../../shared/together';
import {
  type IceChoice,
  joinInvite,
  type LinkEvent,
  type LinkOptions,
  type LinkResult,
  linkFailureWords,
  type TogetherLink,
} from './link/link';
import type { IncomingBytes, LocalChange, TogetherOptions, TogetherSessionPort } from './port';
import {
  Accounted,
  type HelloFacts,
  type HoldFeedLike,
  helloWords,
  type LocalPresence,
  later,
  linkOptionsFrom,
  Outbox,
  type PresenceFeedLike,
  sendableLabel,
  Transfer,
} from './transfer';

/** Where the guest is. */
export type GuestStage =
  /** The answer code is made; waiting for the host to paste it and the link to open. */
  | 'linking'
  /** The link is open: the three words are shown and the hellos compared. */
  | 'waiting'
  /** Let in: the mod's files are coming into the working folder. */
  | 'joining'
  /** The copy is open and changes travel. */
  | 'joined'
  /** The link dropped; it is being tried again. */
  | 'dropped'
  /** Over. */
  | 'ended';

/** Why the guest's session ended. */
export type GuestEnd =
  /** The guest pressed **Leave**. */
  | 'left'
  /** The host stopped sharing: "Ann has stopped sharing". */
  | 'stopped'
  /** The host sent them out. */
  | 'sent-out'
  /** The host said **No**. */
  | 'turned-away'
  /** Another version (D-k). */
  | 'version'
  /** The link closed or could not be brought back. */
  | 'lost'
  /** The host's copy sent something that could not be read, or the copies no longer match. */
  | 'broken'
  /** The working folder could not be written or opened. */
  | 'failed';

/** What the guest's runner tells the window. */
export type GuestEvent =
  | { readonly type: 'stage'; readonly stage: GuestStage }
  /** The three check words, once the link is open. */
  | { readonly type: 'words'; readonly words: readonly [string, string, string] }
  /** The join's bytes so far, of all. */
  | { readonly type: 'progress'; readonly done: number; readonly total: number }
  /** The copy is open; its port. */
  | { readonly type: 'joined'; readonly port: TogetherSessionPort }
  /**
   * An own change the host did not keep, rolled back on the copy: the field's words, and
   * **Put mine back** with {@link GuestRunner.putBack} where `putBack` says it may (D5).
   */
  | {
      readonly type: 'not-kept';
      readonly change: PendingChange;
      readonly words: string;
      readonly putBack: boolean;
    }
  /** Words for the guest: a refusal, a save, editing stopped or started again. */
  | { readonly type: 'say'; readonly words: string }
  /** The host changed what the guest may do. */
  | { readonly type: 'role'; readonly can: 'change' | 'look' }
  /** The link dropped, or came back. */
  | { readonly type: 'drop' | 'restart' }
  /** Over, with words ("Ann has stopped sharing"). */
  | { readonly type: 'ended'; readonly reason: GuestEnd; readonly words: string };

/** Main's half a guest needs: its session, the working folder and the bytes written into it. */
export type GuestPlatform = Pick<
  TogetherPlatform,
  | 'begin'
  | 'link'
  | 'end'
  | 'folderCreate'
  | 'folderWrite'
  | 'bytesBegin'
  | 'bytesChunk'
  | 'bytesEnd'
  | 'bytesAbort'
>;

/** How a guest's runner is made. */
export interface GuestOptions {
  /** The name the guest chose to be shown. */
  readonly name: string;
  /** The hello's facts: this MCSuperMods version, its targets and plugins. */
  readonly hello: HelloFacts;
  /** Main's half. */
  readonly platform: GuestPlatform;
  /**
   * Opens the working folder of `sessionId` as the session's mod (main's guest open, never in
   * Recent) and shares it with `options` (`ProjectSession.shareTogether`); resolves with its
   * port.
   */
  readonly openCopy: (sessionId: string, options: TogetherOptions) => Promise<TogetherSessionPort>;
  /** Whether this copy knows a kind (one it does not is a missing plugin's, read-only, D7). */
  readonly knownKind?: (kind: string) => boolean;
  /** The ICE choice to use instead of main's (the e2e seam and tests: no ICE server, E11). */
  readonly ice?: IceChoice;
  /** Joins from an invite code; the link's own by default. */
  readonly joinInvite?: typeof joinInvite;
  /** Presence's store (B1480). */
  readonly presence?: PresenceFeedLike;
  /** This copy's own presence (B1480's `onLocalPresence`). */
  readonly onLocalPresence?: LocalPresence;
  /** Text holds' store (B1482). */
  readonly holds?: HoldFeedLike;
  /** How long a Save waits for the host's answer (default 20 s). */
  readonly saveWaitMs?: number;
}

/** "Ann changed this at the same moment; your change was not kept" (D5), and the others. */
export function notKeptWords(reason: RefuseReason, by: string, host: string): string {
  switch (reason) {
    case 'clash':
      return `${by} changed this at the same moment; your change was not kept`;
    case 'look-only':
      return 'You can only look at this mod.';
    case 'needs-allow':
      return `${host} did not allow this change, so it was not kept.`;
    case 'too-old':
      return `Your change reached ${host}'s computer too late, so it was not kept.`;
    case 'does-not-fit':
      return `Your change no longer fits ${host}'s copy, so it was not kept.`;
    case 'invalid':
      return `${host}'s computer could not read your change, so it was not kept.`;
  }
}

/** Editing stopped: too many changes are waiting for the host (D-i). */
export function waitingWords(host: string): string {
  return `Too many changes are waiting for ${host}'s computer. Editing stops until they arrive.`;
}

/** Editing again once the host has answered. */
export const EDITING_AGAIN = 'Your changes have arrived. You can edit again.';

/** Why the guest's session ended, in words. */
export function endedWords(reason: GuestEnd, host: string): string {
  switch (reason) {
    case 'left':
      return `You have left ${host}'s mod.`;
    case 'stopped':
      return `${host} has stopped sharing`;
    case 'sent-out':
      return `${host} sent you out of the mod.`;
    case 'turned-away':
      return `${host} did not let you in.`;
    case 'version':
      return `You cannot join ${host}'s mod with this version.`;
    case 'lost':
      return `The link to ${host}'s computer has closed.`;
    case 'broken':
      return `${host}'s computer sent something that could not be read, so you left the mod.`;
    case 'failed':
      return `${host}'s mod could not be opened on this computer.`;
  }
}

/** How many files the join asks for at once, and how many bytes at most. */
const JOIN_BATCH_FILES = 256;
const JOIN_BATCH_BYTES = 16 * 1024 * 1024;
/** Main takes at most 1 MiB of bytes a call (`TOGETHER_IPC_CHUNK_MAX_BYTES`). */
const IPC_CHUNK = 1024 * 1024;

const isAsset = (path: string) => path.startsWith('assets/');

/** A guest's runner: one per join. */
export class GuestRunner {
  readonly #options: GuestOptions;
  readonly #listeners = new Set<(event: GuestEvent) => void>();
  readonly #inbox: TogetherMessage[] = [];
  readonly #names = new Map<PersonId, string>();
  /** Big changes waiting for the host's **Allow**, by id. */
  readonly #held = new Map<string, ChangeMessage>();
  readonly #offs: (() => void)[] = [];
  readonly #saves: ((at: number | null) => void)[] = [];
  #link: TogetherLink | null = null;
  #out: Outbox | null = null;
  #transfer: Transfer | null = null;
  #stage: GuestStage = 'linking';
  #before: GuestStage = 'linking';
  #sessionId: string | null = null;
  #hostName = '';
  #hostHello: HelloMessage | undefined;
  #missing: string[] = [];
  #you: PersonId | null = null;
  #can: 'change' | 'look' = 'change';
  #port: TogetherSessionPort | null = null;
  #pending: GuestPending | null = null;
  #accounted: Accounted | null = null;
  #draining = false;
  #blocked = false;
  #ended: GuestEnd | null = null;

  constructor(options: GuestOptions) {
    this.#options = options;
  }

  /** Where the guest is. */
  get stage(): GuestStage {
    return this.#stage;
  }

  /** The host's name, from the invite code. */
  get hostName(): string {
    return this.#hostName;
  }

  /** The id the host gave this guest, once let in. */
  get you(): PersonId | null {
    return this.#you;
  }

  /** **Can change things** or **Can only look**. */
  get can(): 'change' | 'look' {
    return this.#can;
  }

  /** The working folder's session in main, for **Keep a copy…** (B1481). */
  get sessionId(): string | null {
    return this.#sessionId;
  }

  /** The copy's port, once joined. */
  get port(): TogetherSessionPort | null {
    return this.#port;
  }

  /** The guest's own changes the host has not answered yet. */
  get unanswered(): number {
    return (this.#pending?.changes.length ?? 0) + this.#held.size;
  }

  /** Listens; returns the function that stops listening. */
  on(listener: (event: GuestEvent) => void): () => void {
    this.#listeners.add(listener);
    return () => {
      this.#listeners.delete(listener);
    };
  }

  /**
   * **Join a mod…**: the invite code pasted, the answer code to send back. The link then waits
   * for the host to paste the answer.
   */
  async join(code: string): Promise<LinkResult<{ answerCode: string; hostName: string }>> {
    const options = await this.#linkOptions();
    if ('failure' in options) {
      return { ok: false, failure: options.failure };
    }
    const joined = await (this.#options.joinInvite ?? joinInvite)(code, options);
    if (!joined.ok) {
      await this.#endSession();
      return joined;
    }
    this.attach(joined.link, joined.hostName);
    return { ok: true, answerCode: joined.answerCode, hostName: joined.hostName };
  }

  /** Takes the link to the host (from {@link join}, or a test's link). */
  attach(link: TogetherLink, hostName: string): void {
    if (this.#link !== null) throw new Error('This runner already has a link.');
    this.#link = link;
    this.#hostName = hostName;
    this.#names.set(HOST, hostName);
    const out = new Outbox(link);
    this.#out = out;
    this.#transfer = new Transfer(out, (sha256) => this.#port?.bytes(sha256));
    this.#offs.push(link.on((event) => this.#linkEvent(event)));
    if (link.state === 'open' && link.words !== undefined) {
      this.#linkEvent({ type: 'open', words: link.words });
    }
  }

  /** **Try again** after a drop: tries the link now instead of at its next try. */
  tryAgain(): void {
    this.#link?.tryAgain();
  }

  /**
   * **Put mine back** (D5): a change the host did not keep, made again on the newest version.
   *
   * @returns Whether it was sent; `false` when it no longer fits or editing has stopped.
   */
  putBack(change: PendingChange): boolean {
    const port = this.#port;
    const pending = this.#pending;
    const accounted = this.#accounted;
    if (port === null || pending === null || accounted === null || this.#stage === 'ended') {
      return false;
    }
    if (this.#can !== 'change' || !accounted.isSettled) return false;
    let made: ReturnType<GuestPending['putBack']>;
    try {
      made = pending.putBack(port.state(), change);
    } catch {
      return false;
    }
    try {
      port.applyRemote({
        author: this.#you ?? 'guest',
        name: this.#options.name,
        label: made.message.label,
        ops: made.ops,
      });
    } catch {
      return false;
    }
    accounted.applied();
    this.#sendChange(made.message);
    return true;
  }

  /** Sends a text hold or its release (B1482) to the host. */
  sendHold(message: { type: 'hold' | 'release'; element: unknown; path: unknown }): void {
    if (this.#stage !== 'joined' && this.#stage !== 'dropped') return;
    let checked: TogetherMessage;
    try {
      checked = validateMessage({ ...message, who: this.#you });
    } catch {
      return;
    }
    this.#send(checked);
  }

  /**
   * **Leave**: the host is told and the link closed. The copy stays open as it is; the working
   * folder is deleted unless `keepFolder` (**Keep a copy…** first, then {@link end}).
   */
  async leave(options: { keepFolder?: boolean } = {}): Promise<void> {
    if (this.#stage === 'ended') {
      if (options.keepFolder !== true) await this.end();
      return;
    }
    if (this.#out !== null && this.#link?.state === 'open') {
      try {
        void this.#out.send({ type: 'leave' }).catch(() => undefined);
        await Promise.race([
          this.#out.drained(),
          new Promise((resolve) => setTimeout(resolve, 500)),
        ]);
      } catch {
        // Leaving anyway.
      }
    }
    this.#finish('left');
    if (options.keepFolder !== true) await this.end();
  }

  /** Deletes the working folder and ends main's session (after **Keep a copy…** or not). */
  async end(): Promise<void> {
    await this.#endSession();
  }

  // Inside --------------------------------------------------------------------------------

  async #linkOptions(): Promise<LinkOptions | { failure: 'relay-needs-login' }> {
    const { ice, platform, name } = this.#options;
    this.#sessionId ??= (await platform.begin({ role: 'guest' })).sessionId;
    if (ice !== undefined) return { name, ice };
    const linked = await platform.link({ sessionId: this.#sessionId });
    if (!linked.ok) return { failure: 'relay-needs-login' };
    return linkOptionsFrom(linked.config, name);
  }

  async #endSession(): Promise<void> {
    const sessionId = this.#sessionId;
    this.#sessionId = null;
    if (sessionId !== null) {
      await this.#options.platform.end({ sessionId }).catch(() => undefined);
    }
  }

  #emit(event: GuestEvent): void {
    for (const listener of [...this.#listeners]) {
      try {
        listener(event);
      } catch {
        // A listener's fault is its own.
      }
    }
  }

  #setStage(stage: GuestStage): void {
    if (this.#stage === stage) return;
    this.#stage = stage;
    this.#emit({ type: 'stage', stage });
  }

  #send(message: TogetherMessage): void {
    const out = this.#out;
    if (out === null || this.#stage === 'ended') return;
    try {
      void out.send(message).catch(() => undefined);
    } catch {
      // Too big to send; never a message the host must have.
    }
  }

  #hello(): HelloMessage {
    const { hello, name } = this.#options;
    return {
      type: 'hello',
      protocol: TOGETHER_PROTOCOL_VERSION,
      app: hello.app,
      name,
      targets: [...hello.targets],
      plugins: hello.plugins.map(({ id, version }) => ({ id, version })),
    };
  }

  #linkEvent(event: LinkEvent): void {
    if (this.#stage === 'ended') return;
    switch (event.type) {
      case 'open':
        this.#setStage('waiting');
        this.#emit({ type: 'words', words: event.words });
        this.#send(this.#hello());
        return;
      case 'message':
        this.#message(event.message);
        return;
      case 'bytes':
        try {
          this.#transfer?.receive(event.head, event.bytes);
        } catch {
          this.#fail('broken');
        }
        return;
      case 'drop':
        this.#before = this.#stage;
        this.#setStage('dropped');
        this.#emit({ type: 'drop' });
        return;
      case 'restart':
        this.#setStage(this.#before);
        this.#out?.resume();
        this.#emit({ type: 'restart' });
        return;
      case 'close':
        this.#finish(
          'lost',
          event.failure === undefined ? undefined : linkFailureWords(event.failure, this.#hostName),
        );
        return;
    }
  }

  #message(raw: unknown): void {
    let message: TogetherMessage;
    try {
      message = validateMessage(raw);
    } catch {
      this.#fail('broken');
      return;
    }
    const joined = this.#you !== null;
    switch (message.type) {
      case 'hello': {
        if (this.#hostHello !== undefined) break;
        this.#hostHello = message;
        const compared = compareHello(message, this.#hello());
        if (!compared.ok) {
          this.#finish('version', helloWords(compared, this.#hostName, 'guest'));
          return;
        }
        this.#missing = compared.missingPlugins;
        return;
      }
      case 'files':
        if (this.#hostHello === undefined || joined) break;
        void this.#fill(message);
        return;
      case 'bytes-request':
        if (!joined) break;
        void this.#transfer?.serve(message.sha256);
        return;
      case 'bytes-gone':
        this.#transfer?.gone(message.sha256);
        return;
      case 'ordered':
      case 'accept':
      case 'refuse':
        if (!joined) break;
        this.#inbox.push(message);
        void this.#drain();
        return;
      case 'presence':
        if (!joined) break;
        this.#names.set(message.who, message.name);
        this.#feed(this.#options.presence, message.who, message);
        return;
      case 'hold':
      case 'release':
        if (!joined) break;
        this.#feed(this.#options.holds, message.who, message);
        return;
      case 'allow': {
        const held = this.#held.get(message.change);
        if (held === undefined) return;
        this.#held.delete(message.change);
        this.#send(held);
        return;
      }
      case 'saved':
        for (const resolve of this.#saves.splice(0)) resolve(message.at);
        return;
      case 'role':
        if (!joined || message.who !== this.#you) break;
        this.#can = message.can;
        this.#port?.setCanChange(message.can === 'change' && !this.#blocked);
        this.#emit({ type: 'role', can: message.can });
        return;
      case 'send-out':
        this.#finish(message.reason === 'invalid' ? 'broken' : joined ? 'sent-out' : 'turned-away');
        return;
      case 'stop':
        this.#finish('stopped');
        return;
      default:
        break;
    }
    this.#fail('broken');
  }

  #feed(feed: PresenceFeedLike | undefined, from: string, message: unknown): void {
    try {
      feed?.receive(from, message);
    } catch {
      // The store's fault is its own.
    }
  }

  /** The mod's files into the working folder, then the copy opened (D4, D-e). */
  async #fill(files: FilesMessage): Promise<void> {
    const { platform } = this.#options;
    const transfer = this.#transfer;
    if (transfer === null) return;
    this.#you = files.you;
    this.#can = files.can;
    this.#setStage('joining');
    const total = files.files.reduce((sum, file) => sum + file.size, 0);
    let done = 0;
    try {
      this.#sessionId ??= (await platform.begin({ role: 'guest' })).sessionId;
      const sessionId = this.#sessionId;
      const made = await platform.folderCreate({ sessionId });
      if (!made.ok) throw new Error(made.message);
      for (const batch of batches(files.files)) {
        const bytes = await transfer.fetch(batch.map((file) => file.sha256));
        for (const file of batch) {
          if (this.#stage === 'ended') return;
          await this.#write(sessionId, file, bytes.get(file.sha256) as Uint8Array);
          done += file.size;
          this.#emit({ type: 'progress', done, total });
        }
      }
      if (this.#stage === 'ended') return;
      const knownKind = this.#options.knownKind;
      const missing = this.#missing;
      const port = await this.#options.openCopy(sessionId, {
        role: 'guest',
        you: files.you,
        name: this.#options.name,
        hostName: this.#hostName,
        canChange: this.#can === 'change',
        ...(knownKind === undefined || missing.length === 0
          ? {}
          : {
              missingPlugin: (kind: string) => (knownKind(kind) ? undefined : missing.join(', ')),
            }),
      });
      if (this.#over()) {
        port.close();
        return;
      }
      this.#opened(port, files);
    } catch {
      if (this.#stage !== 'ended') this.#fail('failed');
    }
  }

  async #write(sessionId: string, file: FileEntry, data: Uint8Array): Promise<void> {
    const { platform } = this.#options;
    if (!isAsset(file.path)) {
      const written = await platform.folderWrite({ sessionId, path: file.path, data });
      if (!written.ok) throw new Error(written.message);
      return;
    }
    const begun = await platform.bytesBegin({
      sessionId,
      path: file.path,
      size: data.byteLength,
      sha256: file.sha256,
      mode: 'place',
    });
    if (!begun.ok) throw new Error(begun.message);
    try {
      for (let offset = 0; offset < data.byteLength; offset += IPC_CHUNK) {
        const sent = await platform.bytesChunk({
          handle: begun.handle,
          data: data.subarray(offset, Math.min(data.byteLength, offset + IPC_CHUNK)),
        });
        if (!sent.ok) throw new Error(sent.message);
      }
      const ended = await platform.bytesEnd({ handle: begun.handle });
      if (!ended.ok) throw new Error(ended.message);
    } catch (error) {
      await platform.bytesAbort({ handle: begun.handle }).catch(() => undefined);
      throw error;
    }
  }

  #opened(port: TogetherSessionPort, files: FilesMessage): void {
    this.#port = port;
    this.#accounted = new Accounted(() => port.state());
    this.#pending = new GuestPending({
      you: files.you,
      version: files.version,
      state: port.state(),
      assets: files.files
        .filter((file) => isAsset(file.path))
        .map((file) => [file.path, file.sha256] as const),
    });
    this.#offs.push(
      port.onChange((change) => this.#local(change)),
      port.onWords((words) => this.#emit({ type: 'say', words })),
    );
    port.setSaveRequest(() => this.#save());
    if (this.#options.onLocalPresence !== undefined) {
      this.#offs.push(this.#options.onLocalPresence((message) => this.#ownPresence(message)));
    }
    this.#setStage('joined');
    this.#emit({ type: 'joined', port });
    void this.#drain();
  }

  #ownPresence(message: unknown): void {
    if (this.#you === null || typeof message !== 'object' || message === null) return;
    let checked: TogetherMessage;
    try {
      checked = validateMessage({ ...(message as object), type: 'presence', who: this.#you });
    } catch {
      return;
    }
    this.#send(checked);
  }

  /** A guest's Save: the host's save, after every change made so far, answered with when (D6). */
  async #save(): Promise<number> {
    if (this.#stage !== 'joined') throw new Error('Not joined.');
    await this.#accounted?.settled();
    const answer = later<number>();
    let timer: ReturnType<typeof setTimeout> | undefined;
    const settle = (at: number | null) => {
      clearTimeout(timer);
      if (at === null) answer.reject(new Error('No answer.'));
      else answer.resolve(at);
    };
    this.#saves.push(settle);
    timer = setTimeout(() => {
      const index = this.#saves.indexOf(settle);
      if (index >= 0) this.#saves.splice(index, 1);
      settle(null);
    }, this.#options.saveWaitMs ?? 20_000);
    this.#send({ type: 'save-request' });
    return answer.promise;
  }

  /** An own change, made on the copy: recorded as waiting and sent (or held for **Allow**). */
  #local(change: LocalChange): void {
    const pending = this.#pending;
    const accounted = this.#accounted;
    const port = this.#port;
    if (pending === null || accounted === null || port === null || this.#stage === 'ended') return;
    const before = accounted.state;
    accounted.local(change.ops);
    let message: ChangeMessage;
    try {
      message = pending.add({
        label: sendableLabel(change.label),
        ops: change.ops,
        assets: change.assets,
        ...(change.big === true ? { big: true as const } : {}),
      });
    } catch (error) {
      if (!(error instanceof PendingFullError)) throw error;
      // Taken back off the copy: the host could not be told of it.
      this.#revert(before, change);
      this.#block();
      return;
    }
    if (change.big === true) {
      this.#held.set(message.id, message);
      this.#send({ type: 'big-request', change: message.id, label: message.label });
    } else {
      this.#sendChange(message);
    }
    if (pending.full) this.#block();
  }

  #sendChange(message: ChangeMessage): void {
    const out = this.#out;
    if (out === null) return;
    try {
      // Checked as the host will check it: one the host cannot read would send this guest out.
      validateMessage(JSON.parse(JSON.stringify(message)));
      void out.send(message).catch(() => undefined);
    } catch {
      // Too big or not readable: the host never sees it, so the copy takes it back in words.
      this.#inbox.push({ type: 'refuse', change: message.id, reason: 'invalid' });
      void this.#drain();
    }
  }

  /** Takes one own change back off the copy (it could not be recorded for the host). */
  #revert(before: Project, change: LocalChange): void {
    const port = this.#port;
    const accounted = this.#accounted;
    if (port === null || accounted === null) return;
    try {
      port.applyRemote({
        author: this.#you ?? 'guest',
        name: this.#options.name,
        label: change.label,
        ops: address(applyTo(before, change.ops), before),
      });
    } catch {
      // It stays on the copy; the host never sees it.
    }
    accounted.applied();
  }

  #block(): void {
    if (this.#blocked) return;
    this.#blocked = true;
    this.#port?.setCanChange(false);
    this.#emit({ type: 'say', words: waitingWords(this.#hostName) });
  }

  #unblock(): void {
    if (!this.#blocked || this.#pending?.full !== false) return;
    this.#blocked = false;
    this.#port?.setCanChange(this.#can === 'change');
    this.#emit({ type: 'say', words: EDITING_AGAIN });
  }

  /** Someone else's changes and the host's answers, one after another, in the host's order. */
  async #drain(): Promise<void> {
    if (this.#draining || this.#port === null) return;
    this.#draining = true;
    try {
      while (this.#inbox.length > 0 && this.#stage !== 'ended') {
        const message = this.#inbox.shift() as TogetherMessage;
        await this.#process(message);
      }
    } finally {
      this.#draining = false;
    }
  }

  async #process(message: TogetherMessage): Promise<void> {
    const port = this.#port;
    const pending = this.#pending;
    const accounted = this.#accounted;
    const transfer = this.#transfer;
    if (port === null || pending === null || accounted === null || transfer === null) return;
    const read = (sha256: string) => transfer.fetchOne(sha256);
    // Bytes first: they do not depend on the state, and nothing waits on them in between.
    let staged: Awaited<ReturnType<TogetherSessionPort['stageBytes']>> | undefined;
    let writes: IncomingBytes[] = [];
    try {
      if (message.type === 'ordered' && message.assets.length > 0) {
        writes = message.assets.map(({ path, sha256 }) => ({ path, sha256 }));
        staged = await port.stageBytes(writes, read);
      }
    } catch {
      this.#fail('broken');
      return;
    }
    await accounted.settled();
    if (this.#stage === 'ended') return;
    const current = port.state();
    let rebase: Rebase;
    let author = this.#you ?? 'guest';
    let name = this.#options.name;
    let label = 'Your change';
    try {
      if (message.type === 'ordered') {
        rebase = pending.ordered(current, message);
        author = message.author;
        name = this.#names.get(message.author) ?? 'Someone';
        label = message.label;
      } else if (message.type === 'accept') {
        rebase = pending.accepted(current, message.change, message.number);
        this.#held.delete(message.change);
      } else if (message.type === 'refuse') {
        rebase = pending.refused(current, message.change);
        this.#held.delete(message.change);
      } else return;
    } catch {
      this.#fail('broken');
      return;
    }
    const sameBytes = sameWrites(rebase.bytes, writes);
    try {
      if (rebase.ops.length > 0 || (sameBytes && staged !== undefined)) {
        port.applyRemote({ author, name, label, ops: rebase.ops }, sameBytes ? staged : undefined);
      }
      accounted.applied();
      if (!sameBytes && rebase.bytes.length > 0) {
        const restaged = await port.stageBytes(rebase.bytes, read);
        port.applyRemote({ author, name, label, ops: [] }, restaged);
        accounted.applied();
      }
    } catch {
      this.#fail('broken');
      return;
    }
    if (rebase.dropped.length > 0) {
      const reason: RefuseReason = message.type === 'refuse' ? message.reason : 'clash';
      const by =
        message.type === 'refuse'
          ? (this.#names.get(message.by ?? HOST) ?? this.#hostName)
          : message.type === 'ordered'
            ? name
            : this.#hostName;
      for (const change of rebase.dropped) {
        this.#emit({
          type: 'not-kept',
          change,
          words: notKeptWords(reason, by, this.#hostName),
          putBack: reason === 'clash' || reason === 'too-old',
        });
      }
    }
    this.#unblock();
  }

  /** Ends with `reason` (and words other than its own). */
  #finish(reason: GuestEnd, words?: string): void {
    if (this.#stage === 'ended') return;
    this.#ended = reason;
    this.#setStage('ended');
    for (const off of this.#offs.splice(0)) off();
    this.#transfer?.close();
    this.#out?.close();
    for (const resolve of this.#saves.splice(0)) resolve(null);
    this.#port?.setSaveRequest(null);
    this.#port?.close();
    for (const person of this.#names.keys()) {
      for (const feed of [this.#options.presence, this.#options.holds]) {
        try {
          feed?.left(person);
        } catch {
          // As above.
        }
      }
    }
    const link = this.#link;
    if (link !== null && link.state !== 'closed') link.close();
    this.#emit({ type: 'ended', reason, words: words ?? endedWords(reason, this.#hostName) });
  }

  #fail(reason: GuestEnd): void {
    this.#finish(reason);
  }

  /** Whether the session has ended (read afresh after a wait). */
  #over(): boolean {
    return this.#stage === 'ended';
  }

  /** Why it ended, once it has. */
  get ended(): GuestEnd | null {
    return this.#ended;
  }
}

/** Whether a rebase writes exactly the files staged (the usual case: someone else's bytes). */
function sameWrites(
  bytes: readonly { path: string; sha256?: string }[],
  writes: readonly IncomingBytes[],
): boolean {
  if (bytes.length !== writes.length) return false;
  const staged = new Map(writes.map((write) => [write.path, write.sha256]));
  return bytes.every((write) => staged.has(write.path) && staged.get(write.path) === write.sha256);
}

/** The join's files in batches of at most {@link JOIN_BATCH_FILES} or {@link JOIN_BATCH_BYTES}. */
function* batches(files: readonly FileEntry[]): Generator<FileEntry[]> {
  let batch: FileEntry[] = [];
  let size = 0;
  for (const file of files) {
    if (
      batch.length > 0 &&
      (batch.length >= JOIN_BATCH_FILES || size + file.size > JOIN_BATCH_BYTES)
    ) {
      yield batch;
      batch = [];
      size = 0;
    }
    batch.push(file);
    size += file.size;
  }
  if (batch.length > 0) yield batch;
}
