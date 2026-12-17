/**
 * The host's runner of working together (ADR 0162 D1, D4 to D7 and D9; brief B1479): the person
 * whose computer has the mod. It talks to each guest over their own link (`link/link.ts`) and to
 * the open mod through the session's port (`port.ts`, brief B1477).
 *
 * - **Joining:** each side sends its hello once the link is open and checked; a guest with
 *   another MCSuperMods version, protocol or target, or a plugin at another version, stops with
 *   words (D-k); the person then sees the three words and lets them in or not. A guest let in
 *   gets the mod's own files (ADR 0153's `inPoint`) and asks for their bytes by SHA-256.
 * - **Changes:** each guest's change is checked again (D-i), ordered by `HostOrder` with the
 *   clash rule, applied with no undo step and sent to everyone else; the host's own changes are
 *   numbered in the order they were made. A guest who only looks is refused; a big change waits
 *   for the host's **Allow** (D-l); a change that cannot be read sends its guest out with a line.
 * - **Saving:** a guest's Save is the host's save, answered with when (D6).
 * - **Presence and holds** are relayed to everyone else and handed to the window's stores; a
 *   guest let in is sent, after the mod's files, the last presence and the open holds of everyone
 *   else the host knows, so they see the other guests at once (ADR 0163 D8, ADR 0162 F4; B1497).
 *
 * Nothing here is in first paint: the runners are loaded when sharing starts.
 *
 * @packageDocumentation
 */

import {
  type ChangeMessage,
  compareHello,
  type HelloMessage,
  HOST,
  HostOrder,
  type OrderedMessage,
  type PersonId,
  rateGate,
  TOGETHER_LIMITS,
  TOGETHER_PROTOCOL_VERSION,
  type TogetherMessage,
  validateMessage,
} from '@msm/core/together';
import type { TogetherPlatform } from '../../../../shared/together';
import {
  createInvite,
  type HostInvite,
  type IceChoice,
  type LinkEvent,
  type LinkOptions,
  type LinkResult,
  linkFailureWords,
  type TogetherLink,
} from './link/link';
import type { LocalChange, StagedBytes, TogetherSessionPort } from './port';
import {
  Accounted,
  type HelloFacts,
  type HoldFeedLike,
  helloWords,
  type LocalPresence,
  linkOptionsFrom,
  Outbox,
  type PresenceFeedLike,
  sendableLabel,
  Transfer,
  TransferError,
} from './transfer';

/** Where a guest is, seen from the host. */
export type GuestStage =
  /** The link is open; the hello and the words are being checked. */
  | 'checking'
  /** The words are shown: **Let them in** or **No**. */
  | 'asking'
  /** Let in: the mod's files are on their way. */
  | 'in'
  /** The link dropped; it is being tried again. */
  | 'dropped'
  /** Gone. */
  | 'gone';

/** A guest as the host's panel shows it. */
export interface HostGuestView {
  /** The id the host gave them. */
  readonly id: PersonId;
  /** Their name, as their answer code carried it. */
  readonly name: string;
  readonly stage: GuestStage;
  /** The three check words, once the link is open. */
  readonly words: readonly [string, string, string] | undefined;
  /** **Can change things** or **Can only look**. */
  readonly can: 'change' | 'look';
  /** The plugins of the mod they lack: their things are read-only for them (D7). */
  readonly missingPlugins: readonly string[];
}

/** Why a guest is no longer joined. */
export type GuestGone =
  /** They pressed **Leave**. */
  | 'left'
  /** The host sent them out. */
  | 'sent-out'
  /** The host said **No**. */
  | 'turned-away'
  /** Their copy sent something that could not be read, or a change too big (D-i). */
  | 'invalid'
  /** Another version (D-k). */
  | 'version'
  /** The link closed or could not be brought back. */
  | 'lost'
  /** The host stopped sharing. */
  | 'stopped';

/** What the host's runner tells the window. */
export type HostEvent =
  /** A guest's link is open and their hello matches: show the words, **Let them in** or **No**. */
  | { readonly type: 'asking'; readonly guest: HostGuestView }
  /** A guest let in has the mod's files list. */
  | { readonly type: 'joined'; readonly guest: HostGuestView }
  /** A guest is gone, with words for the panel when there are any. */
  | {
      readonly type: 'gone';
      readonly guest: HostGuestView;
      readonly reason: GuestGone;
      readonly words?: string;
    }
  /** A guest asks to make a big change (D-l): **Allow** or not. */
  | {
      readonly type: 'big-request';
      readonly guest: HostGuestView;
      readonly change: string;
      readonly label: string;
    }
  /** A guest's link dropped, or came back. */
  | { readonly type: 'drop' | 'restart'; readonly guest: HostGuestView }
  /** Words for the host from the session (an undo refused) or the runner. */
  | { readonly type: 'say'; readonly words: string }
  /** The guests or their stages changed. */
  | { readonly type: 'guests' };

/** How the host's runner is made. */
export interface HostOptions {
  /** The open mod's port, from `ProjectSession.shareTogether({ role: 'host', you: 'host', … })`. */
  readonly port: TogetherSessionPort;
  /** The host's shown name. */
  readonly name: string;
  /** The hello's facts: this MCSuperMods version, its targets, the mod's plugins. */
  readonly hello: HelloFacts;
  /** The session's own save; a guest's Save runs it (D6). */
  readonly save: () => Promise<void>;
  /** Whether the host knows a kind (a guest's element of one it does not know is refused). */
  readonly knownKind?: (kind: string) => boolean;
  /** Main's half, for each invite's ICE configuration and the session's end. */
  readonly platform?: Pick<TogetherPlatform, 'begin' | 'link' | 'end'>;
  /** The ICE choice to use instead of main's (the e2e seam and tests: no ICE server, E11). */
  readonly ice?: IceChoice;
  /** Makes invites; the link's own by default. */
  readonly createInvite?: (options: LinkOptions) => Promise<LinkResult<{ invite: HostInvite }>>;
  /** Presence's store (B1480). */
  readonly presence?: PresenceFeedLike;
  /** This copy's own presence (B1480's `onLocalPresence`). */
  readonly onLocalPresence?: LocalPresence;
  /** Text holds' store (B1482). */
  readonly holds?: HoldFeedLike;
  /** The clock (tests). */
  readonly now?: () => number;
}

interface GuestEntry {
  readonly id: PersonId;
  readonly link: TogetherLink;
  readonly name: string;
  readonly out: Outbox;
  readonly transfer: Transfer;
  stage: GuestStage;
  words: readonly [string, string, string] | undefined;
  hello: HelloMessage | undefined;
  missingPlugins: string[];
  can: 'change' | 'look';
  /** The mod's files have been sent: every ordered change goes to them from then on. */
  sent: boolean;
  /** Where they were before a drop. */
  before: GuestStage;
  readonly presenceGate: () => boolean;
  readonly off: () => void;
}

/** A guest's change waiting for a big change on the host to end. */
interface Waiting {
  readonly guest: GuestEntry;
  readonly change: ChangeMessage;
  readonly staged: StagedBytes | undefined;
}

/** What the host knows of one person: their last presence and the texts they hold, by place. */
interface Known {
  presence: TogetherMessage | undefined;
  readonly holds: Map<string, TogetherMessage>;
}

/** A hold's place, as one key: the element and the path to its text. */
const holdKey = (message: { element: unknown; path: unknown }): string =>
  JSON.stringify([message.element, message.path]);

/** Whether a guest has gone (read afresh after a wait). */
const isGone = (guest: { stage: GuestStage }): boolean => guest.stage === 'gone';

/** The host's line when a guest's copy sent something that could not be read (D-i). */
export function sentOutInvalidWords(name: string): string {
  return `${name}'s copy sent something that could not be read, so they were sent out.`;
}

/** The host's line when a guest left. */
export function leftWords(name: string): string {
  return `${name} has left.`;
}

/** The host's line when a guest's link could not be brought back. */
export function lostWords(name: string): string {
  return `${name}'s link has closed.`;
}

/** The host's runner: one per shared mod. */
export class HostRunner {
  readonly #port: TogetherSessionPort;
  readonly #options: HostOptions;
  readonly #order: HostOrder;
  readonly #accounted: Accounted;
  readonly #guests = new Map<PersonId, GuestEntry>();
  readonly #listeners = new Set<(event: HostEvent) => void>();
  readonly #waiting = new Map<string, Waiting>();
  readonly #offs: (() => void)[] = [];
  /** Each person's last presence and open holds, for a guest who joins later (B1497). */
  readonly #known = new Map<PersonId, Known>();
  /** Guests' changes and the files snapshots, one after another. */
  #chain: Promise<void> = Promise.resolve();
  #next = 1;
  #own = 0;
  #stopped = false;
  /** Whether {@link #bytes} is asking the guests' transfers (they ask it back). */
  #lookingInGuests = false;
  #sessionId: string | null = null;

  constructor(options: HostOptions) {
    this.#options = options;
    this.#port = options.port;
    this.#order = new HostOrder(options.now === undefined ? {} : { now: options.now });
    this.#accounted = new Accounted(() => this.#port.state());
    const port = this.#port;
    this.#offs.push(
      port.onChange((change) => this.#local(change)),
      port.onBig((label) => this.#big(label)),
      port.onWords((words) => this.#emit({ type: 'say', words })),
    );
    if (options.onLocalPresence !== undefined) {
      this.#offs.push(options.onLocalPresence((message) => this.#ownPresence(message)));
    }
  }

  /** The host's version: the number of the last change kept. */
  get version(): number {
    return this.#order.version;
  }

  /** Whether sharing has stopped. */
  get stopped(): boolean {
    return this.#stopped;
  }

  /** Every guest not gone, in the order they came. */
  guests(): HostGuestView[] {
    return [...this.#guests.values()].map((guest) => this.#view(guest));
  }

  /** Listens; returns the function that stops listening. */
  on(listener: (event: HostEvent) => void): () => void {
    this.#listeners.add(listener);
    return () => {
      this.#listeners.delete(listener);
    };
  }

  // Inviting -----------------------------------------------------------------------------

  /**
   * **Invite someone**: an invite code with main's ICE configuration (or the one given), valid
   * once and for 30 minutes. The caller shows the code and later passes the answer to
   * {@link answer}.
   */
  async invite(): Promise<LinkResult<{ invite: HostInvite }>> {
    const options = await this.#linkOptions();
    if ('failure' in options) return options;
    return (this.#options.createInvite ?? createInvite)(options);
  }

  /**
   * The friend's answer code for `invite`: checked, then the link to them starts and they join
   * as a guest ({@link addGuest}).
   */
  async answer(invite: HostInvite, code: string): Promise<LinkResult<{ guest: HostGuestView }>> {
    const answered = await invite.answer(code);
    if (!answered.ok) return answered;
    return { ok: true, guest: this.addGuest(answered.link) };
  }

  /** Takes a link to a guest (from {@link answer}, or a test's link). */
  addGuest(link: TogetherLink): HostGuestView {
    const id = `g${this.#next++}`;
    const out = new Outbox(link);
    const guest: GuestEntry = {
      id,
      link,
      name: link.otherName,
      out,
      transfer: new Transfer(out, (sha256) => this.#bytes(sha256)),
      stage: 'checking',
      words: undefined,
      hello: undefined,
      missingPlugins: [],
      can: 'change',
      sent: false,
      before: 'checking',
      presenceGate: rateGate(TOGETHER_LIMITS.presencePerSecond, this.#options.now),
      off: link.on((event) => this.#linkEvent(guest, event)),
    };
    this.#guests.set(id, guest);
    if (link.state === 'open' && link.words !== undefined) {
      this.#linkEvent(guest, { type: 'open', words: link.words });
    }
    this.#emit({ type: 'guests' });
    return this.#view(guest);
  }

  // The panel's choices ---------------------------------------------------------------------

  /** **Let them in**: the guest gets the mod's files, with changes (default) or only looking. */
  letIn(id: PersonId, can: 'change' | 'look' = 'change'): void {
    const guest = this.#guests.get(id);
    if (guest === undefined || guest.stage !== 'asking') return;
    guest.can = can;
    guest.stage = 'in';
    this.#emit({ type: 'guests' });
    this.#run(() => this.#sendFiles(guest));
  }

  /** **No**: the guest is not let in. */
  turnAway(id: PersonId): void {
    const guest = this.#guests.get(id);
    if (guest === undefined || guest.stage === 'gone') return;
    this.#sendAway(guest, 'host', 'turned-away');
  }

  /** **Can change things** or **Can only look**, per guest. */
  setCan(id: PersonId, can: 'change' | 'look'): void {
    const guest = this.#guests.get(id);
    if (guest === undefined || guest.stage === 'gone' || guest.can === can) return;
    guest.can = can;
    if (guest.sent) this.#send(guest, { type: 'role', who: guest.id, can });
    this.#emit({ type: 'guests' });
  }

  /** **Allow** a guest's one big change (D-l). */
  allow(id: PersonId, change: string): void {
    const guest = this.#guests.get(id);
    if (guest === undefined || !guest.sent || guest.stage === 'gone') return;
    this.#order.allow(guest.id, change);
    this.#send(guest, { type: 'allow', change });
  }

  /** Not allowing a guest's big change: it is rolled back on their copy. */
  refuseBig(id: PersonId, change: string): void {
    const guest = this.#guests.get(id);
    if (guest === undefined || !guest.sent || guest.stage === 'gone') return;
    this.#send(guest, { type: 'refuse', change, reason: 'needs-allow' });
  }

  /** **Send them out**. */
  sendOut(id: PersonId): void {
    const guest = this.#guests.get(id);
    if (guest === undefined || guest.stage === 'gone') return;
    this.#sendAway(guest, 'host', 'sent-out');
  }

  /** Sends a text hold or its release (B1482) to every guest. */
  sendHold(message: { type: 'hold' | 'release'; element: unknown; path: unknown }): void {
    if (this.#stopped) return;
    let checked: TogetherMessage;
    try {
      checked = validateMessage({ ...message, who: HOST });
    } catch {
      return;
    }
    this.#remember(HOST, checked);
    this.#everyone(checked);
  }

  /**
   * **Stop sharing**: every guest is told and their link closed; the mod stays open as it is,
   * saved by the session as usual.
   */
  async stop(): Promise<void> {
    if (this.#stopped) return;
    this.#stopped = true;
    const guests = [...this.#guests.values()].filter((guest) => guest.stage !== 'gone');
    for (const guest of guests) {
      try {
        guest.out.send({ type: 'stop' }).catch(() => undefined);
      } catch {
        // Nothing more to tell them.
      }
    }
    await Promise.all(
      guests.map((guest) =>
        Promise.race([guest.out.drained(), new Promise((resolve) => setTimeout(resolve, 1_000))]),
      ),
    );
    for (const guest of guests) this.#gone(guest, 'stopped');
    for (const off of this.#offs.splice(0)) off();
    this.#port.setJoined(0);
    this.#port.close();
    const sessionId = this.#sessionId;
    this.#sessionId = null;
    if (sessionId !== null) await this.#options.platform?.end({ sessionId }).catch(() => undefined);
  }

  // Inside --------------------------------------------------------------------------------

  async #linkOptions(): Promise<LinkOptions | { ok: false; failure: 'relay-needs-login' }> {
    const { ice, platform, name } = this.#options;
    if (ice !== undefined || platform === undefined) return { name, ice: ice ?? { stun: null } };
    this.#sessionId ??= (await platform.begin({ role: 'host' })).sessionId;
    const linked = await platform.link({ sessionId: this.#sessionId });
    if (!linked.ok) return { ok: false, failure: 'relay-needs-login' };
    return linkOptionsFrom(linked.config, name);
  }

  #view(guest: GuestEntry): HostGuestView {
    return {
      id: guest.id,
      name: guest.name,
      stage: guest.stage,
      words: guest.words,
      can: guest.can,
      missingPlugins: [...guest.missingPlugins],
    };
  }

  #emit(event: HostEvent): void {
    for (const listener of [...this.#listeners]) {
      try {
        listener(event);
      } catch {
        // A listener's fault is its own.
      }
    }
  }

  /** Runs `job` after every guest change and snapshot before it. */
  #run(job: () => Promise<void> | void): void {
    this.#chain = this.#chain.then(job).catch(() => {
      // One job's failure never stops the ones after it.
    });
  }

  #bytes(sha256: string): Uint8Array | undefined {
    const own = this.#port.bytes(sha256);
    // A guest's transfer asks this lookup first: inside that ask, only the host's own bytes
    // (B1483: else bytes nobody holds yet, a guest's new picture, asked round without end).
    if (own !== undefined || this.#lookingInGuests) return own;
    this.#lookingInGuests = true;
    try {
      for (const guest of this.#guests.values()) {
        const held = guest.transfer.get(sha256);
        if (held !== undefined) return held;
      }
    } finally {
      this.#lookingInGuests = false;
    }
    return undefined;
  }

  #send(guest: GuestEntry, message: TogetherMessage): void {
    if (guest.stage === 'gone') return;
    try {
      guest.out.send(message).catch(() => undefined);
    } catch {
      // Too big to send: the caller's message is never one a guest needs to keep in step.
    }
  }

  /** Sends to every guest who has the mod's files, but `except`. */
  #everyone(message: TogetherMessage, except?: GuestEntry): void {
    for (const guest of this.#guests.values()) {
      if (guest !== except && guest.sent && guest.stage !== 'gone') this.#send(guest, message);
    }
  }

  #linkEvent(guest: GuestEntry, event: LinkEvent): void {
    if (guest.stage === 'gone') return;
    switch (event.type) {
      case 'open':
        guest.words = event.words;
        this.#send(guest, this.#hello());
        return;
      case 'message':
        this.#message(guest, event.message);
        return;
      case 'bytes':
        try {
          guest.transfer.receive(event.head, event.bytes);
        } catch {
          this.#sendAway(guest, 'invalid', 'invalid');
        }
        return;
      case 'drop':
        guest.before = guest.stage;
        guest.stage = 'dropped';
        this.#emit({ type: 'drop', guest: this.#view(guest) });
        return;
      case 'restart':
        guest.stage = guest.before;
        guest.out.resume();
        this.#emit({ type: 'restart', guest: this.#view(guest) });
        return;
      case 'close':
        this.#gone(
          guest,
          'lost',
          event.failure === undefined
            ? lostWords(guest.name)
            : linkFailureWords(event.failure, guest.name),
        );
        return;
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

  #message(guest: GuestEntry, raw: unknown): void {
    let message: TogetherMessage;
    try {
      message = validateMessage(raw);
    } catch {
      this.#sendAway(guest, 'invalid', 'invalid');
      return;
    }
    const joined = guest.sent;
    switch (message.type) {
      case 'hello':
        if (guest.hello !== undefined || guest.words === undefined) break;
        this.#hello2(guest, message);
        return;
      case 'bytes-request':
        if (!joined) break;
        void guest.transfer.serve(message.sha256);
        return;
      case 'bytes-gone':
        guest.transfer.gone(message.sha256);
        return;
      case 'change':
        if (!joined) break;
        this.#change(guest, message);
        return;
      case 'presence':
        if (!joined) break;
        if (!guest.presenceGate()) return;
        this.#relay(guest, { ...message, who: guest.id }, this.#options.presence);
        return;
      case 'hold':
      case 'release':
        if (!joined) break;
        this.#relay(guest, { ...message, who: guest.id }, this.#options.holds);
        return;
      case 'big-request':
        if (!joined) break;
        this.#emit({
          type: 'big-request',
          guest: this.#view(guest),
          change: message.change,
          label: message.label,
        });
        return;
      case 'save-request':
        if (!joined) break;
        // After the changes that came before it, so the save holds them.
        this.#run(() => this.#saveFor(guest));
        return;
      case 'leave':
        this.#gone(guest, 'left', leftWords(guest.name));
        return;
      default:
        break;
    }
    this.#sendAway(guest, 'invalid', 'invalid');
  }

  #hello2(guest: GuestEntry, hello: HelloMessage): void {
    guest.hello = hello;
    const compared = compareHello(this.#hello(), hello);
    if (!compared.ok) {
      // The guest compares the same hellos and leaves with its own words.
      this.#gone(guest, 'version', helloWords(compared, guest.name, 'host'));
      return;
    }
    guest.missingPlugins = compared.missingPlugins;
    guest.stage = 'asking';
    this.#emit({ type: 'asking', guest: this.#view(guest) });
    this.#emit({ type: 'guests' });
  }

  /** The guest relays a presence or hold to the store and everyone else. */
  #relay(guest: GuestEntry, message: TogetherMessage, feed: PresenceFeedLike | undefined): void {
    this.#remember(guest.id, message);
    try {
      feed?.receive(guest.id, message);
    } catch {
      // The store's fault is its own.
    }
    this.#everyone(message, guest);
  }

  /** Keeps `who`'s last presence and open holds for a guest who joins later. */
  #remember(who: PersonId, message: TogetherMessage): void {
    if (message.type !== 'presence' && message.type !== 'hold' && message.type !== 'release') {
      return;
    }
    let known = this.#known.get(who);
    if (known === undefined) {
      known = { presence: undefined, holds: new Map() };
      this.#known.set(who, known);
    }
    if (message.type === 'presence') known.presence = message;
    else if (message.type === 'hold') known.holds.set(holdKey(message), message);
    else known.holds.delete(holdKey(message));
  }

  /**
   * Tells a guest just let in everyone else the host knows: each other guest's last presence and
   * open holds, and the host's own holds (the host's presence is sent again by the panel, F4).
   */
  #sendKnown(guest: GuestEntry): void {
    for (const [who, known] of this.#known) {
      if (who === guest.id) continue;
      if (who !== HOST) {
        const other = this.#guests.get(who);
        if (other === undefined || !other.sent || other.stage === 'gone') continue;
        if (known.presence !== undefined) this.#send(guest, known.presence);
      }
      for (const hold of known.holds.values()) this.#send(guest, hold);
    }
  }

  #ownPresence(message: unknown): void {
    if (this.#stopped || typeof message !== 'object' || message === null) return;
    let checked: TogetherMessage;
    try {
      checked = validateMessage({ ...(message as object), type: 'presence', who: HOST });
    } catch {
      return;
    }
    this.#everyone(checked);
  }

  async #saveFor(guest: GuestEntry): Promise<void> {
    try {
      await this.#options.save();
    } catch {
      return;
    }
    this.#send(guest, { type: 'saved', at: (this.#options.now ?? Date.now)() });
  }

  /** The mod's files at a version, once nothing local is on its way (D4). */
  async #sendFiles(guest: GuestEntry): Promise<void> {
    const port = this.#port;
    for (let tries = 0; tries < 50 && guest.stage !== 'gone'; tries++) {
      await this.#accounted.settled();
      const version = this.#order.version;
      const state = port.state();
      const mod = await port.files();
      if (isGone(guest)) return;
      if (mod.state !== state || port.state() !== state || this.#order.version !== version) {
        continue;
      }
      let sent: Promise<void>;
      try {
        sent = guest.out.send({
          type: 'files',
          version,
          you: guest.id,
          can: guest.can,
          files: mod.files,
        });
      } catch {
        // More files than one message holds.
        this.#sendAway(guest, 'host', 'lost');
        return;
      }
      // At once, so every change numbered from now on goes to them after the files.
      guest.sent = true;
      sent.catch(() => undefined);
      this.#sendKnown(guest);
      this.#joinedCount();
      this.#emit({ type: 'joined', guest: this.#view(guest) });
      return;
    }
  }

  #joinedCount(): void {
    let count = 0;
    for (const guest of this.#guests.values()) if (guest.sent && guest.stage !== 'gone') count++;
    if (!this.#stopped) this.#port.setJoined(count);
  }

  /** A guest's change: its bytes first, then ordered once nothing local is on its way. */
  #change(guest: GuestEntry, change: ChangeMessage): void {
    this.#run(async () => {
      if (guest.stage === 'gone' || this.#stopped) return;
      let staged: StagedBytes | undefined;
      if (change.assets.length > 0 && guest.can === 'change') {
        try {
          const bytes = await guest.transfer.fetch(change.assets.map((asset) => asset.sha256));
          staged = await this.#port.stageBytes(
            change.assets.map(({ path, sha256 }) => ({ path, sha256 })),
            async (sha256) => bytes.get(sha256) ?? guest.transfer.fetchOne(sha256),
          );
        } catch (error) {
          if (error instanceof TransferError) this.#sendAway(guest, 'invalid', 'invalid');
          else this.#send(guest, { type: 'refuse', change: change.id, reason: 'invalid' });
          return;
        }
      }
      await this.#accounted.settled();
      this.#decide(guest, change, staged);
    });
  }

  #decide(guest: GuestEntry, change: ChangeMessage, staged: StagedBytes | undefined): void {
    if (guest.stage === 'gone' || this.#stopped) return;
    const { knownKind } = this.#options;
    const verdict = this.#order.check(change, guest.id, {
      canChange: guest.can === 'change',
      ...(knownKind === undefined ? {} : { knownKind }),
    });
    if (verdict.verdict === 'wait') {
      this.#waiting.set(`${guest.id} ${change.id}`, { guest, change, staged });
      return;
    }
    if (verdict.verdict === 'refuse') {
      this.#send(guest, {
        type: 'refuse',
        change: change.id,
        reason: verdict.reason,
        ...(verdict.by === undefined ? {} : { by: verdict.by }),
      });
      return;
    }
    try {
      this.#port.applyRemote(
        { author: guest.id, name: guest.name, label: change.label, ops: change.ops },
        staged,
      );
    } catch {
      this.#send(guest, { type: 'refuse', change: change.id, reason: 'does-not-fit' });
      return;
    }
    this.#accounted.applied();
    const number = this.#order.commit(change);
    this.#send(guest, { type: 'accept', change: change.id, number });
    const { base: _base, type: _type, ...body } = change;
    this.#everyone({ type: 'ordered', number, ...body }, guest);
  }

  /** The host's own change, numbered in the order it was made. */
  #local(change: LocalChange): void {
    this.#accounted.local(change.ops);
    if (this.#stopped) return;
    const id = `host-${++this.#own}`;
    const body = {
      id,
      author: HOST,
      label: sendableLabel(change.label),
      ops: change.ops,
      assets: change.assets,
      ...(change.big === true ? { big: true as const } : {}),
    };
    const number = this.#order.commit(body);
    const message: OrderedMessage = { type: 'ordered', number, ...body };
    let fits = true;
    try {
      validateMessage(JSON.parse(JSON.stringify(message)));
    } catch {
      fits = false;
    }
    if (!fits) {
      // A change that cannot travel would leave every guest out of step: they are sent out and
      // can join again with a new code.
      for (const guest of [...this.#guests.values()]) {
        if (guest.sent && guest.stage !== 'gone') this.#sendAway(guest, 'host', 'sent-out');
      }
      this.#emit({ type: 'say', words: TOO_BIG_WORDS });
      return;
    }
    this.#everyone(message);
  }

  /** A big change starts on the host (its label) or ends (`null`): guests' changes wait (D-l). */
  #big(label: string | null): void {
    if (label !== null) {
      this.#order.beginBig();
      return;
    }
    const waiting = this.#order.endBig();
    for (const { change, from } of waiting) {
      const kept = this.#waiting.get(`${from} ${change.id}`);
      this.#waiting.delete(`${from} ${change.id}`);
      if (kept === undefined) continue;
      this.#run(async () => {
        await this.#accounted.settled();
        this.#decide(kept.guest, kept.change, kept.staged);
      });
    }
  }

  /** Tells the guest to go, then closes the link. */
  #sendAway(guest: GuestEntry, reason: 'host' | 'invalid', gone: GuestGone): void {
    if (guest.stage === 'gone') return;
    const words = reason === 'invalid' ? sentOutInvalidWords(guest.name) : undefined;
    try {
      void guest.out.send({ type: 'send-out', reason }).catch(() => undefined);
    } catch {
      // Nothing more to tell them.
    }
    const link = guest.link;
    this.#gone(guest, gone, words, false);
    void Promise.race([
      guest.out.drained(),
      new Promise((resolve) => setTimeout(resolve, 500)),
    ]).then(() => {
      guest.out.close();
      link.close();
    });
  }

  #gone(guest: GuestEntry, reason: GuestGone, words?: string, close = true): void {
    if (guest.stage === 'gone') return;
    guest.stage = 'gone';
    guest.off();
    guest.transfer.close();
    if (close) {
      guest.out.close();
      guest.link.close();
    }
    this.#guests.delete(guest.id);
    this.#known.delete(guest.id);
    this.#order.forget(guest.id);
    for (const key of [...this.#waiting.keys()]) {
      if (key.startsWith(`${guest.id} `)) this.#waiting.delete(key);
    }
    if (guest.sent) {
      for (const feed of [this.#options.presence, this.#options.holds]) {
        try {
          feed?.left(guest.id);
        } catch {
          // As above.
        }
      }
    }
    this.#joinedCount();
    this.#emit({
      type: 'gone',
      guest: this.#view(guest),
      reason,
      ...(words === undefined ? {} : { words }),
    });
    this.#emit({ type: 'guests' });
  }
}

/** The host's words when one of its own changes was too big to share (D-i). */
export const TOO_BIG_WORDS =
  'That change was too big to share, so everyone joined was sent out. Invite them again.';
