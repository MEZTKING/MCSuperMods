/**
 * What the screens of working together hold while the window shares a mod or has joined one
 * (ADR 0162 D1, D3, D7; brief B1481): the host's runner with its invite and guests, or the
 * guest's runner with its codes, words and stage; presence (B1480) made when sharing starts and
 * closed when it stops; the status bar's line; and **Keep a copy…**. One per window, made by
 * the panel's chunk the first time **Work together…** or **Join a mod…** opens it, so nothing
 * here is in first paint. The screens read {@link TogetherController.view} through
 * `useSyncExternalStore`.
 *
 * @packageDocumentation
 */

import type { Json } from '@msm/core';
import type { Project } from '@msm/plugin-api';
import type { TogetherPlatform } from '../../../../shared/together';
import { addCredit } from '../../bring-in/credit';
import { type SourceRecord, sourceRecordJson } from '../../bring-in/source-record';
import type {
  OpenOutcome,
  ProjectSession,
  SessionTargetChoice,
} from '../../session/project-session';
import {
  type GuestEvent,
  type GuestOptions,
  GuestRunner,
  type GuestStage,
} from '../../session/together/guest';
import { createHolds, type HoldsSession } from '../../session/together/holds/feed';
import {
  type HostEvent,
  type HostGuestView,
  type HostOptions,
  HostRunner,
} from '../../session/together/host';
import {
  type HostInvite,
  type IceChoice,
  linkFailureWords,
} from '../../session/together/link/link';
import type { TogetherSessionPort } from '../../session/together/port';
import { createPresenceFeed, type PresenceSession } from '../../session/together/presence/feed';
import type { PresenceStore } from '../../session/together/presence/store';
import type { HelloFacts } from '../../session/together/transfer';
import { isSavedWords, TOGETHER_WORDS, workingWithWords } from './words';

/** What the screens need of the window's session. */
export type TogetherSession = Pick<
  ProjectSession,
  | 'shareTogether'
  | 'stopTogether'
  | 'save'
  | 'snapshot'
  | 'registry'
  | 'externalPlugins'
  | 'targetChoices'
  | 'openWorkingFolder'
  | 'closeWithoutSaving'
  | 'openPath'
  | 'applyChangeset'
>;

/** How a controller is made: the window's session and main's half. */
export interface TogetherDeps {
  readonly session: TogetherSession;
  readonly platform: TogetherPlatform;
  /** This MCSuperMods version. */
  readonly appVersion: () => Promise<string>;
  /** The ICE choice to use instead of main's (tests; never an ICE server, E11). */
  readonly ice?: IceChoice;
  /** Makes the host's runner (tests). */
  readonly makeHost?: (options: HostOptions) => HostRunner;
  /** Makes the guest's runner (tests). */
  readonly makeGuest?: (options: GuestOptions) => GuestRunner;
  /** The clock (tests). */
  readonly now?: () => number;
}

/** A guest's big change waiting for the host's **Allow** (D-l). */
export interface BigAsk {
  readonly guest: string;
  readonly name: string;
  readonly change: string;
  readonly label: string;
}

/** What the screens show, made afresh on every change. */
export interface TogetherView {
  /** Sharing (host), joined or joining (guest), or neither. */
  readonly role: 'host' | 'guest' | null;
  /** This person's shown name, from Settings > **Working together** or typed here. */
  readonly name: string;
  /** A step is running (making a code, connecting, keeping a copy). */
  readonly busy: boolean;
  /** The last step's failure, in words. */
  readonly error: string | null;
  /** The host's open invite. */
  readonly invite: string | null;
  /** The host's guests, in the order they came. */
  readonly guests: readonly HostGuestView[];
  /** The host's guests' big changes waiting for **Allow**. */
  readonly asks: readonly BigAsk[];
  /** The guest's stage. */
  readonly stage: GuestStage | null;
  /** The guest's answer code to send back. */
  readonly answerCode: string | null;
  /** The host's name, on a guest. */
  readonly hostName: string;
  /** The guest's three check words, once the link is open. */
  readonly words: readonly [string, string, string] | null;
  /** The join's bytes so far, of all. */
  readonly progress: { readonly done: number; readonly total: number } | null;
  /** **Can change things** or **Can only look**, on a guest. */
  readonly can: 'change' | 'look';
  /** The guest's session ended, with words ("Ann has stopped sharing"). */
  readonly ended: { readonly words: string; readonly keep: boolean } | null;
  /** The latest words for the person (newest last, at most five). */
  readonly lines: readonly string[];
  /** The status bar's line, or `null` when not working together. */
  readonly status: string | null;
  /** The guest's last save on the host, in words. */
  readonly saved: string | null;
  /** Presence's store, while sharing or joined. */
  readonly presence: PresenceStore | null;
}

const EMPTY: TogetherView = Object.freeze({
  role: null,
  name: '',
  busy: false,
  error: null,
  invite: null,
  guests: [],
  asks: [],
  stage: null,
  answerCode: null,
  hostName: '',
  words: null,
  progress: null,
  can: 'change',
  ended: null,
  lines: [],
  status: null,
  saved: null,
  presence: null,
});

/** How many lines of words the panel keeps. */
const LINES = 5;

/** The working folder's key as the session's root (never a path, never in Recent). */
export const workingFolderKey = (sessionId: string): string => `together:${sessionId}`;

/** A SHA-512 of `text`, as a credit record names its source (128 hex digits). */
async function sha512(text: string): Promise<string> {
  const digest = new Uint8Array(
    await crypto.subtle.digest('SHA-512', new TextEncoder().encode(text)),
  );
  let hex = '';
  for (const byte of digest) hex += byte.toString(16).padStart(2, '0');
  return hex;
}

/**
 * Keep a copy's credit (ADR 0162 D7): the shared mod by its host, with the mod's own licence when
 * it names one, in Pack settings' **Credit**.
 */
export async function keptCopyRecord(
  project: Project,
  hostName: string,
  at: string,
): Promise<SourceRecord> {
  const mod = project.namespaces
    .flatMap((namespace) => namespace.elements)
    .find((element) => element.kind === 'msm:mod')?.data as Record<string, Json> | undefined;
  const read = (key: string): string | null => {
    const value = mod?.[key];
    return typeof value === 'string' && value !== '' ? value : null;
  };
  const licence = read('licence');
  const version = read('version');
  const name = project.name.trim() === '' ? 'A shared mod' : project.name.trim();
  return {
    name,
    authors: [hostName],
    ...(version === null ? {} : { version }),
    licence: licence === null ? {} : { id: licence },
    sha512: await sha512(`${name}\n${hostName}\n${at}`),
    fileName: 'msm.project.json',
    kind: 'shared-mod',
    broughtIn: at,
  };
}

/** The window's working together. */
export class TogetherController {
  readonly #deps: TogetherDeps;
  readonly #listeners = new Set<() => void>();
  #view: TogetherView = EMPTY;
  #host: HostRunner | null = null;
  #hostInvite: HostInvite | null = null;
  #guest: GuestRunner | null = null;
  #presence: PresenceSession | null = null;
  #offs: (() => void)[] = [];
  /** Text holds and the field's words (B1482), while sharing or joined. */
  #holds: HoldsSession | null = null;
  /** Holds that reached a guest before its copy opened, by person. */
  readonly #earlyHolds = new Map<string, [string, unknown]>();
  #peopleOff: (() => void) | null = null;
  /** Presence that reached a guest before its copy opened, by person. */
  readonly #early = new Map<string, [string, unknown]>();
  /** The host runner's sender of the host's own presence. */
  #hostPresence: ((message: unknown) => void) | null = null;

  constructor(deps: TogetherDeps) {
    this.#deps = deps;
  }

  /** The view now; the same object until something changes. */
  readonly view = (): TogetherView => this.#view;

  /** Listens for changes of {@link view}; returns the function that stops listening. */
  readonly subscribe = (listener: () => void): (() => void) => {
    this.#listeners.add(listener);
    return () => {
      this.#listeners.delete(listener);
    };
  };

  /** The guest's runner. */
  get guestRunner(): GuestRunner | null {
    return this.#guest;
  }

  /** The host's runner. */
  get hostRunner(): HostRunner | null {
    return this.#host;
  }

  /** Text holds and the field's words (B1482), while sharing or joined. */
  get holds(): HoldsSession['store'] | null {
    return this.#holds?.store ?? null;
  }

  /** Reads the shown name from Settings, once, when none is typed yet. */
  async loadName(): Promise<void> {
    if (this.#view.name !== '') return;
    try {
      const settings = await this.#deps.platform.settings();
      if (this.#view.name === '' && settings.name !== '') this.#set({ name: settings.name });
    } catch {
      // The person types one.
    }
  }

  /** The name typed in the panel; kept in Settings when it is used. */
  setName(name: string): void {
    this.#set({ name, error: null });
  }

  // The host ------------------------------------------------------------------------------------

  /**
   * **Invite someone**: shares the open mod (the first time) and makes an invite code, valid once
   * and for 30 minutes.
   */
  async invite(): Promise<void> {
    if (this.#view.role === 'guest' || this.#view.busy) return;
    const name = this.#view.name.trim();
    if (name === '') return this.#set({ error: TOGETHER_WORDS.needName });
    if (this.#deps.session.snapshot.project === null) {
      return this.#set({ error: TOGETHER_WORDS.needMod });
    }
    this.#set({ busy: true, error: null });
    try {
      await this.#keepName(name);
      const host = this.#host ?? (await this.#startHost(name));
      this.#hostInvite?.close();
      const made = await host.invite();
      if (!made.ok) {
        this.#set({ busy: false, error: linkFailureWords(made.failure, '') });
        return;
      }
      this.#hostInvite = made.invite;
      this.#set({ busy: false, invite: made.invite.code });
    } catch (error) {
      this.#set({ busy: false, error: wordsOf(error) });
    }
  }

  /** The friend's answer code for the open invite: the link to them starts. */
  async answer(code: string): Promise<void> {
    const host = this.#host;
    const invite = this.#hostInvite;
    if (host === null || invite === null || this.#view.busy) return;
    this.#set({ busy: true, error: null });
    const answered = await host.answer(invite, code.trim());
    if (!answered.ok) {
      this.#set({ busy: false, error: linkFailureWords(answered.failure, '') });
      return;
    }
    this.#hostInvite = null;
    this.#set({ busy: false, invite: null, guests: host.guests() });
  }

  /** **Let them in**, with changes or only looking. */
  letIn(id: string, can: 'change' | 'look' = 'change'): void {
    this.#host?.letIn(id, can);
  }

  /** **No**. */
  turnAway(id: string): void {
    this.#host?.turnAway(id);
  }

  /** **Can change things** or **Can only look**. */
  setCan(id: string, can: 'change' | 'look'): void {
    this.#host?.setCan(id, can);
  }

  /** **Send them out**. */
  sendOut(id: string): void {
    this.#host?.sendOut(id);
  }

  /** **Allow** a guest's big change, or not. */
  answerBig(ask: BigAsk, allow: boolean): void {
    if (allow) this.#host?.allow(ask.guest, ask.change);
    else this.#host?.refuseBig(ask.guest, ask.change);
    this.#set({ asks: this.#view.asks.filter((each) => each !== ask) });
  }

  /** **Stop sharing**: every guest is told; the mod stays open as it is. */
  async stopSharing(): Promise<void> {
    const host = this.#host;
    if (host === null) return;
    this.#hostInvite?.close();
    this.#hostInvite = null;
    await host.stop();
    this.#deps.session.stopTogether();
    this.#reset();
  }

  async #startHost(name: string): Promise<HostRunner> {
    const { session, platform } = this.#deps;
    const port = await session.shareTogether({
      role: 'host',
      you: 'host',
      name,
      ...(await this.#autosave()),
    });
    const presence = createPresenceFeed({ you: 'host', name });
    this.#presence = presence;
    const holds = createHolds({ you: 'host', presence: presence.store });
    this.#holds = holds;
    const options: HostOptions = {
      port,
      name,
      hello: await this.#hello('host'),
      save: () => session.save(),
      knownKind: (kind) => session.registry.get(kind) !== undefined,
      platform,
      presence,
      holds,
      onLocalPresence: (send) => {
        this.#hostPresence = send;
        return presence.onLocalPresence(send);
      },
      ...(this.#deps.ice === undefined ? {} : { ice: this.#deps.ice }),
      ...(this.#deps.now === undefined ? {} : { now: this.#deps.now }),
    };
    const host = (this.#deps.makeHost ?? ((made) => new HostRunner(made)))(options);
    this.#host = host;
    this.#offs.push(
      host.on((event) => this.#hostEvent(host, event)),
      holds.onLocalHolds((message) => host.sendHold(holdOf(message))),
    );
    this.#set({ role: 'host', presence: presence.store, guests: [] });
    this.#watchPeople();
    return host;
  }

  #hostEvent(host: HostRunner, event: HostEvent): void {
    if (host !== this.#host) return;
    const guests = host.guests();
    switch (event.type) {
      case 'big-request':
        this.#set({
          guests,
          asks: [
            ...this.#view.asks,
            {
              guest: event.guest.id,
              name: event.guest.name,
              change: event.change,
              label: event.label,
            },
          ],
        });
        return;
      case 'gone':
        this.#set({
          guests,
          asks: this.#view.asks.filter((ask) => ask.guest !== event.guest.id),
          ...(event.words === undefined ? {} : { lines: this.#line(event.words) }),
        });
        return;
      case 'say':
        this.#say(event.words, { guests });
        return;
      case 'joined':
        // The store sends only on a change: a guest who just joined is told where the host is.
        if (this.#presence !== null) this.#hostPresence?.(this.#presence.store.message());
        this.#set({ guests });
        return;
      default:
        this.#set({ guests });
    }
  }

  // The guest -----------------------------------------------------------------------------------

  /**
   * **Join a mod…**: the invite code pasted; the answer code to send back is shown, then the
   * words once the link opens.
   */
  async join(code: string): Promise<void> {
    if (this.#view.role === 'host' || this.#view.busy) return;
    if (this.#guest !== null && this.#view.ended === null) return;
    const name = this.#view.name.trim();
    if (name === '') return this.#set({ error: TOGETHER_WORDS.needName });
    this.#set({ busy: true, error: null });
    try {
      await this.#keepName(name);
      const guest = this.#makeGuest(name, await this.#hello('guest'));
      this.#guest = guest;
      this.#offs.push(guest.on((event) => this.#guestEvent(guest, event)));
      const joined = await guest.join(code.trim());
      if (guest !== this.#guest) return;
      if (!joined.ok) {
        this.#guest = null;
        this.#set({ busy: false, error: linkFailureWords(joined.failure, '') });
        return;
      }
      this.#set({
        role: 'guest',
        busy: false,
        stage: guest.stage,
        answerCode: joined.answerCode,
        hostName: joined.hostName,
      });
    } catch (error) {
      this.#guest = null;
      this.#set({ busy: false, error: wordsOf(error) });
    }
  }

  /** **Try again** after a drop. */
  tryAgain(): void {
    this.#guest?.tryAgain();
  }

  /** **Leave**: the host is told; the copy stays open until the ended notice is closed. */
  async leave(): Promise<void> {
    await this.#guest?.leave({ keepFolder: true });
  }

  /**
   * **Keep a copy…** (D7): the copy in memory saved into the working folder (it lacks the changes
   * made since joining) with the host credited, copied by main to a folder the person picks and
   * opened there as a mod of their own; the working folder is then deleted.
   *
   * @returns Whether the copy was kept (`false` when no folder was chosen or it failed).
   */
  async keepCopy(): Promise<boolean> {
    const guest = this.#guest;
    const sessionId = guest?.sessionId ?? null;
    const project = this.#deps.session.snapshot.project;
    if (guest === null || sessionId === null || project === null || this.#view.busy) return false;
    if (this.#view.ended?.keep !== true) return false;
    const { session, platform } = this.#deps;
    this.#set({ busy: true, error: null });
    try {
      const at = new Date((this.#deps.now ?? Date.now)()).toISOString();
      const record = await keptCopyRecord(project, this.#view.hostName, at);
      await addCredit(sourceRecordJson(record) as Json, session);
      await session.save();
      const kept = await platform.keepCopy({ sessionId });
      if (!kept.ok) {
        this.#set({ busy: false, error: kept.code === 'cancelled' ? null : kept.message });
        return false;
      }
      await guest.end();
      const opened: OpenOutcome = await session.openPath(kept.root);
      this.#reset();
      if (!opened.ok) {
        this.#set({ error: 'reason' in opened ? opened.reason : null });
        return false;
      }
      this.#set({ lines: this.#line(TOGETHER_WORDS.kept) });
      return true;
    } catch (error) {
      this.#set({ busy: false, error: wordsOf(error) });
      return false;
    }
  }

  /** Closes the ended notice: the working folder is deleted and the copy closed. */
  async closeEnded(): Promise<void> {
    const guest = this.#guest;
    if (guest === null) return;
    // Only the copy is closed: before it opened, the person's own mod is still the open one.
    const open = guest.port !== null;
    await guest.end();
    if (open) this.#deps.session.closeWithoutSaving();
    this.#reset();
  }

  #makeGuest(name: string, hello: HelloFacts): GuestRunner {
    const { session, platform } = this.#deps;
    const options: GuestOptions = {
      name,
      hello,
      platform,
      knownKind: (kind) => session.registry.get(kind) !== undefined,
      openCopy: (sessionId, options) => this.#openCopy(sessionId, options),
      // Presence starts once the copy is open and the host has given this guest its id; what
      // arrives while the mod's files come is kept, the latest of each person, until then.
      presence: {
        receive: (from, message) => {
          if (this.#presence !== null) this.#presence.receive(from, message);
          else this.#early.set(whoOf(message) ?? from, [from, message]);
        },
        left: (person) => {
          this.#early.delete(person);
          this.#presence?.left(person);
        },
      },
      onLocalPresence: (send) => this.#presence?.onLocalPresence(send) ?? (() => undefined),
      // Text holds, the same way.
      holds: {
        receive: (from, message) => {
          if (this.#holds !== null) this.#holds.receive(from, message);
          else this.#earlyHolds.set(whoOf(message) ?? from, [from, message]);
        },
        left: (person) => {
          this.#earlyHolds.delete(person);
          this.#holds?.left(person);
        },
      },
      ...(this.#deps.ice === undefined ? {} : { ice: this.#deps.ice }),
    };
    return (this.#deps.makeGuest ?? ((made) => new GuestRunner(made)))(options);
  }

  async #openCopy(
    sessionId: string,
    options: Parameters<GuestOptions['openCopy']>[1],
  ): Promise<TogetherSessionPort> {
    const { session, platform } = this.#deps;
    const opened = await session.openWorkingFolder(workingFolderKey(sessionId), () =>
      platform.folderOpen({ sessionId }),
    );
    if (!opened.ok) throw new Error('reason' in opened ? opened.reason : 'Not opened.');
    this.#presence?.close();
    const presence = createPresenceFeed({
      you: options.you,
      name: options.name,
      ...(options.missingPlugin === undefined ? {} : { missingPlugin: options.missingPlugin }),
    });
    this.#presence = presence;
    for (const [from, message] of this.#early.values()) presence.receive(from, message);
    this.#early.clear();
    this.#holds?.close();
    const holds = createHolds({
      you: options.you,
      presence: presence.store,
      putBack: (change) => this.#guest?.putBack(change) ?? false,
    });
    this.#holds = holds;
    for (const [from, message] of this.#earlyHolds.values()) holds.receive(from, message);
    this.#earlyHolds.clear();
    this.#offs.push(holds.onLocalHolds((message) => this.#guest?.sendHold(holdOf(message))));
    this.#set({ presence: presence.store });
    this.#watchPeople();
    return session.shareTogether(options);
  }

  #guestEvent(guest: GuestRunner, event: GuestEvent): void {
    if (guest !== this.#guest) return;
    switch (event.type) {
      case 'stage':
        this.#set({ stage: event.stage });
        return;
      case 'words':
        this.#set({ words: event.words });
        return;
      case 'progress':
        this.#set({ progress: { done: event.done, total: event.total } });
        return;
      case 'joined':
        this.#set({ stage: 'joined', progress: null, can: guest.can, answerCode: null });
        return;
      case 'role':
        this.#set({ can: event.can });
        return;
      case 'not-kept':
        // At its field, with **Put mine back** (B1482); in the panel's lines without a field.
        if (this.#holds !== null) this.#holds.notKept(event);
        else this.#set({ lines: this.#line(event.words) });
        return;
      case 'say':
        if (isSavedWords(event.words)) this.#set({ saved: event.words });
        else this.#say(event.words, {});
        return;
      case 'drop':
      case 'restart':
        this.#set({ stage: guest.stage });
        return;
      case 'ended':
        this.#closeStores();
        this.#set({
          stage: 'ended',
          busy: false,
          answerCode: null,
          presence: null,
          // A copy to keep only once the mod's files reached this computer.
          ended: { words: event.words, keep: guest.port !== null },
        });
        return;
    }
  }

  // Both ----------------------------------------------------------------------------------------

  /** The hello's facts: this version, the targets and the plugins with their versions (D-k). */
  async #hello(role: 'host' | 'guest'): Promise<HelloFacts> {
    const { session } = this.#deps;
    const app = await this.#deps.appVersion();
    const loaded = session.externalPlugins.filter((plugin) => plugin.state === 'loaded');
    if (role === 'host') {
      const project = session.snapshot.project;
      const used = new Set((project?.plugins ?? []).map((entry) => entry.split('@')[0] ?? entry));
      return {
        app,
        targets: [...(project?.targets ?? [])],
        plugins: loaded
          .filter((plugin) => used.has(plugin.id))
          .map(({ id, version }) => ({ id, version })),
      };
    }
    return {
      app,
      targets: session.targetChoices.map((choice: SessionTargetChoice) => choice.id),
      plugins: loaded.map(({ id, version }) => ({ id, version })),
    };
  }

  /** The e2e seam's autosave time when main gives one (B1497); the session's minute otherwise. */
  async #autosave(): Promise<{ autosaveMs?: number }> {
    try {
      const { autosaveMs } = await this.#deps.platform.settings();
      return autosaveMs === undefined ? {} : { autosaveMs };
    } catch {
      return {};
    }
  }

  async #keepName(name: string): Promise<void> {
    try {
      const settings = await this.#deps.platform.settings();
      if (settings.name !== name) await this.#deps.platform.setSettings({ name });
    } catch {
      // The name still travels in the codes; Settings keeps the old one.
    }
  }

  /** The status bar's line follows who is here. */
  #watchPeople(): void {
    this.#peopleOff?.();
    const store = this.#presence?.store;
    this.#peopleOff = store === undefined ? null : store.subscribe(() => this.#set({}));
  }

  /** Words for the person: at the field where they are (undo's refusal) first, else the panel. */
  #say(words: string, change: Partial<TogetherView>): void {
    let shown = false;
    try {
      shown = this.#holds?.sayHere(words) ?? false;
    } catch {
      // The panel says it.
    }
    this.#set(shown ? change : { ...change, lines: this.#line(words) });
  }

  #closeStores(): void {
    this.#presence?.close();
    this.#presence = null;
    this.#holds?.close();
    this.#holds = null;
  }

  #line(words: string): string[] {
    return [...this.#view.lines, words].slice(-LINES);
  }

  #status(view: TogetherView): string | null {
    if (view.role === 'host') {
      return workingWithWords(
        view.guests
          .filter((guest) => guest.stage === 'in' || guest.stage === 'dropped')
          .map((guest) => guest.name),
      );
    }
    if (view.role === 'guest' && (view.stage === 'joined' || view.stage === 'dropped')) {
      const others = (view.presence?.people() ?? [])
        .map((person) => person.name)
        .filter((name) => name !== view.hostName);
      const working = workingWithWords([view.hostName, ...others]);
      return view.saved === null ? working : `${working}. ${view.saved}`;
    }
    return null;
  }

  #reset(): void {
    for (const off of this.#offs.splice(0)) off();
    this.#peopleOff?.();
    this.#peopleOff = null;
    this.#closeStores();
    this.#host = null;
    this.#hostPresence = null;
    this.#hostInvite = null;
    this.#guest = null;
    this.#early.clear();
    this.#earlyHolds.clear();
    this.#set({ ...EMPTY, name: this.#view.name, lines: this.#view.lines });
  }

  #set(change: Partial<TogetherView>): void {
    const next: { -readonly [K in keyof TogetherView]: TogetherView[K] } = {
      ...this.#view,
      ...change,
    };
    next.status = this.#status(next);
    this.#view = Object.freeze(next);
    for (const listener of [...this.#listeners]) listener();
  }
}

/** A hold or release as the runners send it (they check it again before it travels). */
const holdOf = (message: unknown) => message as Parameters<HostRunner['sendHold']>[0];

/** The person a presence or hold message is about, when it names one. */
function whoOf(message: unknown): string | undefined {
  const who = (message as { who?: unknown } | null)?.who;
  return typeof who === 'string' ? who : undefined;
}

/** An error's words (the runners and main say theirs in plain sentences). */
function wordsOf(error: unknown): string {
  return error instanceof Error && error.message !== ''
    ? error.message
    : 'That could not be finished.';
}
