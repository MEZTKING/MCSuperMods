// @vitest-environment happy-dom
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Tooltip } from 'radix-ui';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import ServerPanel, {
  isOwnServer,
  type PlayWithFriendsHost,
} from '../../../src/renderer/src/components/instances/ServerPanel';
import { NEOFORGE_SERVER_WORDS } from '../../../src/renderer/src/components/instances/server-neoforge-words';
import {
  closePlayWithFriends,
  MINECRAFT_EULA_URL,
  openPlayWithFriends,
  PAPER_SERVER_WORDS,
  PLAY_WITH_FRIENDS_SEARCH,
  playWithFriendsAvailable,
  SERVER_WORDS,
  usePlayWithFriends,
} from '../../../src/renderer/src/components/instances/server-words';
import { PlayControls } from '../../../src/renderer/src/components/play/PlayControls';
import { connectPlay } from '../../../src/renderer/src/store/play-store';
import type { StatusMessage } from '../../../src/renderer/src/store/ui-store';
import type {
  InstanceLaunchResult,
  InstancePlanRequest,
  InstancePlanResult,
  LocalServerEulaAcceptance,
  LocalServerLog,
  LocalServerPlatform,
  LocalServerRequest,
  LocalServerResult,
  LocalServerSoftware,
  LocalServerState,
  LocalServerStatus,
  PlayLoader,
} from '../../../src/shared/platform';
import { expectPlain } from '../plain-sweep';
import { fakeBridge, fakeSession, JAR } from '../play-fixtures';
import { planFor, TARGET_IDS } from './plans';

/**
 * Play with friends (ADR 0133 D7 to D9, B769) through a stub server that behaves as main's
 * `localServer` does: the card says what will be made, the EULA is ticked by the user before the
 * first start (and cannot be skipped), the panel follows the pushed state, and Join, Restart the
 * server and Stop ask main. The default view never shows a port, an address or a log line.
 */

const LABELS: Record<LocalServerState, string> = {
  stopped: 'Stopped',
  preparing: 'Getting the server ready…',
  starting: 'Starting…',
  downloading: "Downloading Minecraft's server files…",
  running: 'Running',
  stopping: 'Stopping…',
  'eula-needed': 'Needs the Minecraft EULA',
  'port-taken': 'Port in use',
  crashed: 'Stopped with an error',
};

const ADDRESS = '192.168.1.20:25565';

interface StubOptions {
  /** A server folder exists already, with or without the EULA accepted. */
  made?: { eula: boolean; owner?: string; running?: boolean };
  /** No Java: the plain reason main gives. */
  noJava?: string;
}

/** A stub of main's local server: one server, its state from "log lines" it makes up. */
function stubServer(targetId: string, options: StubOptions = {}) {
  const listeners = new Set<(status: LocalServerStatus) => void>();
  let lines: string[] = [];
  let status: LocalServerStatus = {
    state: 'stopped',
    label: LABELS.stopped,
    server: null,
    java: null,
    progress: null,
    message: null,
    addresses: [],
    logSeq: 0,
  };
  const serverOf = (
    owner: string,
    eula: boolean,
    software: LocalServerSoftware = 'fabric',
  ): LocalServerStatus['server'] => ({
    folder: software === 'fabric' ? `${owner}-26.3` : `${owner}-26.3-${software}`,
    name:
      software === 'paper'
        ? `MCSuperMods Paper Server ${owner} (26.3)`
        : software === 'neoforge'
          ? `MCSuperMods NeoForge Server ${owner} (26.3)`
          : `MCSuperMods Server ${owner} (26.3)`,
    ...(software === 'fabric' ? {} : { software }),
    targetId,
    mcVersion: '26.3',
    owner,
    port: 25565,
    eulaAccepted: eula,
    path: `/home/me/.msm/servers/${owner}-26.3`,
  });
  const java: LocalServerStatus['java'] =
    options.noJava === undefined
      ? { ok: true, version: '25.0.1', path: '/usr/lib/jvm/java-25/bin/java' }
      : { ok: false, message: options.noJava };
  if (options.made !== undefined) {
    const running = options.made.running === true;
    status = {
      ...status,
      server: serverOf(options.made.owner ?? 'demo', options.made.eula),
      state: running ? 'running' : 'stopped',
      label: running ? LABELS.running : LABELS.stopped,
      addresses: running ? [ADDRESS] : [],
      java: running ? java : null,
    };
  }
  const set = (next: Partial<LocalServerStatus>): LocalServerStatus => {
    status = { ...status, ...next };
    if (next.state !== undefined) status.label = LABELS[next.state];
    for (const listener of [...listeners]) listener(status);
    return status;
  };
  const say = (line: string): void => {
    lines.push(line);
    set({ logSeq: status.logSeq + 1 });
  };
  const ok = (): LocalServerResult => ({ ok: true, status });
  const notRunning = (): LocalServerResult => ({
    ok: false,
    code: 'not-running',
    message: 'No server is running.',
  });
  const prepare = vi.fn(async (request: LocalServerRequest): Promise<LocalServerResult> => {
    if (status.state === 'running') {
      return {
        ok: false,
        code: 'running',
        message: `${status.server?.name} is running. Stop it first, then try again.`,
      };
    }
    const software = request.software ?? 'fabric';
    const eula =
      status.server?.owner === request.project.namespace &&
      (status.server.software ?? 'fabric') === software &&
      status.server.eulaAccepted === true;
    set({ server: serverOf(request.project.namespace, eula, software), java, state: 'stopped' });
    return ok();
  });
  const acceptEula = vi.fn(
    async (folder: string, acceptance: LocalServerEulaAcceptance): Promise<LocalServerResult> => {
      if (acceptance.accepted !== true) throw new Error('not accepted');
      if (status.server?.folder !== folder) {
        return { ok: false, code: 'bad-input', message: 'That is not a server.' };
      }
      set({ server: { ...status.server, eulaAccepted: true } });
      return ok();
    },
  );
  const start = vi.fn(async (request: LocalServerRequest): Promise<LocalServerResult> => {
    if (status.state === 'running') {
      return { ok: false, code: 'running', message: 'It is running. Stop it first.' };
    }
    // Main looks for Java again at every start.
    set({
      server: serverOf(
        request.project.namespace,
        status.server?.eulaAccepted === true,
        request.software ?? 'fabric',
      ),
      java,
    });
    if (status.server?.eulaAccepted !== true) {
      set({
        state: 'eula-needed',
        message: 'The server stopped because the Minecraft EULA is not accepted.',
      });
      return ok();
    }
    if (status.java?.ok !== true) {
      return { ok: false, code: 'no-java', message: 'No Java.' };
    }
    lines = [];
    set({ state: 'starting', message: null, logSeq: 0 });
    // The log moves the state on, as main's `serverStateAfter` does.
    setTimeout(() => {
      say('[Server thread/INFO]: Starting minecraft server version 26.3');
      say('[Server thread/INFO]: Done (2.1s)! For help, type "help"');
      set({ state: 'running', addresses: [ADDRESS] });
    }, 0);
    return ok();
  });
  const stop = vi.fn(async (): Promise<LocalServerResult> => {
    if (status.state !== 'running' && status.state !== 'starting') return notRunning();
    say('[Server thread/INFO]: Stopping the server');
    set({ state: 'stopped', addresses: [], message: 'The server stopped.' });
    return ok();
  });
  const restart = vi.fn(async (request: LocalServerRequest): Promise<LocalServerResult> => {
    await stop();
    return start(request);
  });
  const log = vi.fn(
    async (since: number): Promise<LocalServerLog> => ({
      from: Math.min(since, lines.length),
      next: lines.length,
      lines: lines.slice(since),
    }),
  );
  const platform: LocalServerPlatform = {
    status: async () => status,
    prepare,
    acceptEula,
    start,
    stop,
    restart,
    log,
    onStatus(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
  };
  return { platform, prepare, acceptEula, start, stop, restart, log, current: () => status };
}

type Stub = ReturnType<typeof stubServer>;

let messages: StatusMessage[];

function hostFor(
  stub: Stub,
  options: {
    targetId?: string;
    ask?: boolean;
    existing?: boolean;
    launched?: InstanceLaunchResult;
    blocked?: boolean;
  } = {},
) {
  const session = fakeSession(
    options.blocked === true
      ? {
          blocked: [
            {
              severity: 'error',
              code: 'x',
              message: 'Broken',
              where: { kind: 'project' },
            } as never,
          ],
        }
      : {},
  );
  if (options.targetId !== undefined) session.setTarget(options.targetId);
  const plan = vi.fn(
    async (request: InstancePlanRequest): Promise<InstancePlanResult> =>
      planFor(request.targetId, 'server', {
        ask: options.ask ?? true,
        existing: options.existing === true ? { id: 'server:/s', name: 'demo-26.3' } : null,
      }).plan,
  );
  const launch = vi.fn(
    async (_request: InstancePlanRequest): Promise<InstanceLaunchResult> =>
      options.launched ?? { ok: true, name: 'MCSuperMods Test (26.3)', launched: true, note: null },
  );
  const copied: string[] = [];
  const shown: unknown[] = [];
  const host: PlayWithFriendsHost = {
    session,
    localServer: stub.platform,
    instances: { plan, launch },
    copyText: async (text) => {
      copied.push(text);
    },
    showProblems: (problems) => shown.push(problems),
    notify: (message) => messages.push(message),
  };
  return { host, session, plan, launch, copied, shown };
}

function renderPanel(host: PlayWithFriendsHost | null) {
  const onClose = vi.fn();
  const view = render(
    <Tooltip.Provider>
      <ServerPanel host={host} onClose={onClose} />
    </Tooltip.Provider>,
  );
  return { ...view, onClose, body: view.container.ownerDocument.body };
}

const view = (): string | null => screen.getByTestId('server-dialog').getAttribute('data-view');

beforeEach(() => {
  // The default view: every More options starts closed, as people see it.
  window.msmMoreOptionsOpen = false;
  messages = [];
  try {
    localStorage.clear();
  } catch {
    // Storage is optional.
  }
  usePlayWithFriends.setState({ open: false });
});

afterEach(() => {
  cleanup();
  window.msmMoreOptionsOpen = true;
});

describe('Play with friends, the whole way', () => {
  for (const targetId of TARGET_IDS) {
    it(`offers the server, asks for the EULA, starts, joins, restarts and stops on ${targetId}`, async () => {
      const stub = stubServer(targetId);
      const f = hostFor(stub, { targetId });
      const { body } = renderPanel(f.host);
      const user = userEvent.setup();

      // The card: what will be made, nothing written yet.
      await waitFor(() => expect(view()).toBe('offer'));
      expect(f.session.buildContentJar).toHaveBeenCalledTimes(1);
      expect(f.plan.mock.calls[0]?.[0]).toEqual({
        targetId,
        action: { kind: 'server' },
        project: { namespace: 'demo', modId: 'demo', playsWithoutMods: false },
      });
      const offer = screen.getByTestId('server-offer');
      expect(offer.textContent).toContain('A server on this computer named');
      expect(offer.textContent).toContain("Fabric's mod library");
      expect(stub.prepare).not.toHaveBeenCalled();
      expectPlain(body);
      expect(screen.getByTestId('server-make').textContent).toBe('Make the server');

      // Made: the EULA and Java.
      await user.click(screen.getByTestId('server-make'));
      await waitFor(() => expect(view()).toBe('eula'));
      expect(stub.prepare).toHaveBeenCalledTimes(1);
      expect(stub.prepare.mock.calls[0]?.[0].jars).toEqual([{ modId: 'demo', data: JAR }]);
      expect(screen.getByTestId('server-java').textContent).toBe(SERVER_WORDS.javaFound('25.0.1'));
      const link = screen.getByTestId('server-eula-link') as HTMLAnchorElement;
      expect(link.getAttribute('href')).toBe(MINECRAFT_EULA_URL);
      const tick = screen.getByTestId('server-eula-tick') as HTMLInputElement;
      expect(tick.checked).toBe(false);
      const startButton = screen.getByTestId('server-start') as HTMLButtonElement;
      expect(startButton.disabled).toBe(true);
      expectPlain(body);

      // Ticked by the user, then started.
      await user.click(tick);
      expect(startButton.disabled).toBe(false);
      await user.click(startButton);
      await waitFor(() => expect(screen.getByTestId('server-state').textContent).toBe('Running'));
      expect(stub.acceptEula).toHaveBeenCalledTimes(1);
      const [folder, acceptance] = stub.acceptEula.mock.calls[0] ?? [];
      expect(folder).toBe('demo-26.3');
      expect(acceptance?.accepted).toBe(true);
      expect(Number.isNaN(Date.parse(acceptance?.at ?? ''))).toBe(false);
      expect(stub.acceptEula.mock.invocationCallOrder[0]).toBeLessThan(
        stub.start.mock.invocationCallOrder[0] ?? 0,
      );
      expect(view()).toBe('panel');

      // The friends' sentences, in plain words; the address only through Copy.
      expect(screen.getByTestId('server-friends').textContent).toContain(SERVER_WORDS.sameNetwork);
      expect(screen.getByTestId('server-outside').textContent).toBe(SERVER_WORDS.outside);
      expect(body.textContent).not.toContain('192.168');
      expect(body.textContent).not.toContain('25565');
      expectPlain(body);
      await user.click(screen.getByTestId('server-copy'));
      await waitFor(() => expect(f.copied).toEqual([ADDRESS]));
      expect(screen.getByTestId('server-note').textContent).toBe(SERVER_WORDS.copied);

      // Join: the test instance joins this computer's server.
      await user.click(screen.getByTestId('server-join'));
      await waitFor(() => expect(f.launch).toHaveBeenCalledTimes(1));
      expect(f.launch.mock.calls[0]?.[0]).toEqual({
        targetId,
        action: { kind: 'test', join: { host: '127.0.0.1', port: 25565 } },
        project: { namespace: 'demo', modId: 'demo', playsWithoutMods: false },
      });
      await waitFor(() =>
        expect(messages).toContainEqual({ kind: 'info', text: SERVER_WORDS.joined }),
      );

      // Restart builds the mod again and sends the new jar.
      await user.click(screen.getByTestId('server-restart'));
      await waitFor(() => expect(stub.restart).toHaveBeenCalledTimes(1));
      expect(f.session.buildContentJar).toHaveBeenCalledTimes(2);
      await waitFor(() => expect(screen.getByTestId('server-state').textContent).toBe('Running'));

      // Stop.
      await user.click(screen.getByTestId('server-stop'));
      await waitFor(() => expect(screen.getByTestId('server-state').textContent).toBe('Stopped'));
      expect(stub.stop).toHaveBeenCalled();
      expect(screen.queryByTestId('server-join')).toBeNull();
      expect(screen.getByTestId('server-start')).toBeTruthy();
      expectPlain(body);
    });
  }

  it('shows the address, port, folder and the log only under More options', async () => {
    const stub = stubServer('mc-26.3', { made: { eula: true } });
    const f = hostFor(stub, { existing: true });
    const { body } = renderPanel(f.host);
    const user = userEvent.setup();
    await waitFor(() => expect(view()).toBe('panel'));
    await user.click(screen.getByTestId('server-start'));
    await waitFor(() => expect(screen.getByTestId('server-state').textContent).toBe('Running'));
    expect(screen.queryByTestId('server-details')).toBeNull();
    expect(screen.queryByTestId('server-log')).toBeNull();
    await user.click(screen.getByTestId('more-options-server-panel'));
    const details = screen.getByTestId('server-details').textContent ?? '';
    expect(details).toContain(ADDRESS);
    expect(details).toContain('25565');
    expect(details).toContain('/home/me/.msm/servers/demo-26.3');
    await user.click(screen.getByTestId('more-options-server-log'));
    await waitFor(() =>
      expect(screen.getByTestId('server-log').textContent).toContain('Done (2.1s)'),
    );
    // The plain part of the panel stays plain.
    expectPlain(screen.getByTestId('server-panel'));
    expect(body.textContent).toContain(SERVER_WORDS.logLabel);
  });
});

describe('the EULA', () => {
  it('cannot be skipped: no start and no acceptance without the tick', async () => {
    const stub = stubServer('mc-26.3');
    const f = hostFor(stub, { ask: false });
    renderPanel(f.host);
    // The ask setting says not to ask: no card, the folder is made at once, then the EULA.
    await waitFor(() => expect(view()).toBe('eula'));
    expect(stub.prepare).toHaveBeenCalledTimes(1);
    const startButton = screen.getByTestId('server-start') as HTMLButtonElement;
    expect(startButton.disabled).toBe(true);
    const user = userEvent.setup();
    await user.click(startButton);
    startButton.focus();
    await user.keyboard('{Enter}');
    // Ticked and unticked again: still off.
    const tick = screen.getByTestId('server-eula-tick') as HTMLInputElement;
    await user.click(tick);
    expect(startButton.disabled).toBe(false);
    await user.click(tick);
    expect(startButton.disabled).toBe(true);
    await user.click(startButton);
    await act(async () => {
      await Promise.resolve();
    });
    expect(stub.acceptEula).not.toHaveBeenCalled();
    expect(stub.start).not.toHaveBeenCalled();
    expect((screen.getByTestId('server-eula-tick') as HTMLInputElement).checked).toBe(false);
  });

  it('is asked again for a server made before whose EULA was never accepted', async () => {
    const stub = stubServer('mc-26.3', { made: { eula: false } });
    const f = hostFor(stub, { existing: true });
    renderPanel(f.host);
    await waitFor(() => expect(view()).toBe('eula'));
    expect(stub.start).not.toHaveBeenCalled();
  });

  it('goes back to the tick when the server stops for the EULA', async () => {
    const stub = stubServer('mc-26.3', { made: { eula: true } });
    const f = hostFor(stub, { existing: true });
    renderPanel(f.host);
    await waitFor(() => expect(view()).toBe('panel'));
    // A server folder whose eula.txt was set back: start reads "eula-needed" from the log.
    const server = stub.current().server;
    if (server !== null) server.eulaAccepted = false;
    await act(async () => {
      await stub.platform.start({
        targetId: 'mc-26.3',
        project: { namespace: 'demo', modId: 'demo', playsWithoutMods: false },
        jars: [],
      });
    });
    await waitFor(() => expect(view()).toBe('eula'));
  });
});

describe('what stops it, in words', () => {
  it('says why no Java was found and keeps Start off', async () => {
    const reason =
      'MCSuperMods found no Java 25. Start any instance once in Prism Launcher, then try again.';
    const stub = stubServer('mc-26.3', { noJava: reason });
    const f = hostFor(stub, { ask: false });
    const { body } = renderPanel(f.host);
    await waitFor(() => expect(view()).toBe('eula'));
    expect(screen.getByTestId('server-java').textContent).toBe(reason);
    await userEvent.setup().click(screen.getByTestId('server-eula-tick'));
    expect((screen.getByTestId('server-start') as HTMLButtonElement).disabled).toBe(true);
    expectPlain(body);
  });

  it('says the mod could not be built and shows the problems', async () => {
    const stub = stubServer('mc-26.3');
    const f = hostFor(stub, { blocked: true });
    const { body } = renderPanel(f.host);
    await waitFor(() => expect(view()).toBe('failed'));
    expect(screen.getByTestId('server-failed').textContent).toBe(SERVER_WORDS.blocked);
    expect(f.shown).toHaveLength(1);
    expect(f.plan).not.toHaveBeenCalled();
    expect(stub.prepare).not.toHaveBeenCalled();
    expectPlain(body);
  });

  it('says to press Play once when the test instance is not there to join from', async () => {
    const stub = stubServer('mc-26.3', { made: { eula: true, running: true } });
    const f = hostFor(stub, {
      existing: true,
      launched: {
        ok: false,
        code: 'not-found',
        message: 'MCSuperMods Test (26.3) is not made yet.',
      },
    });
    renderPanel(f.host);
    await waitFor(() => expect(view()).toBe('panel'));
    await userEvent.setup().click(screen.getByTestId('server-join'));
    await waitFor(() =>
      expect(screen.getByTestId('server-error').textContent).toBe(SERVER_WORDS.joinNeedsTest),
    );
  });

  it("names another mod's running server, stops it, then offers this one", async () => {
    const stub = stubServer('mc-26.3', { made: { eula: true, owner: 'other_mod', running: true } });
    const f = hostFor(stub);
    const { body } = renderPanel(f.host);
    await waitFor(() => expect(view()).toBe('panel'));
    expect(screen.getByTestId('server-other').textContent).toBe(
      SERVER_WORDS.otherRuns('MCSuperMods Server other_mod (26.3)'),
    );
    expect(screen.queryByTestId('server-join')).toBeNull();
    expectPlain(body);
    await userEvent.setup().click(screen.getByTestId('server-stop'));
    await waitFor(() => expect(view()).toBe('offer'));
    expect(stub.stop).toHaveBeenCalledTimes(1);
  });

  it('says so when the app has no local server', () => {
    renderPanel(null);
    expect(screen.getByTestId('server-unavailable').textContent).toBe(SERVER_WORDS.noService);
  });
});

describe('the keyboard', () => {
  it('puts the focus on each step’s main button', async () => {
    const stub = stubServer('mc-26.3');
    const f = hostFor(stub);
    renderPanel(f.host);
    await waitFor(() => expect(view()).toBe('offer'));
    await waitFor(() => expect(document.activeElement).toBe(screen.getByTestId('server-make')));
    await userEvent.setup().keyboard('{Enter}');
    await waitFor(() => expect(view()).toBe('eula'));
    // Start is off until the tick, so the tick takes the focus.
    await waitFor(() =>
      expect(document.activeElement).toBe(screen.getByTestId('server-eula-tick')),
    );
  });

  it('reaches the tick and Start from the keyboard alone', async () => {
    const stub = stubServer('mc-26.3');
    const f = hostFor(stub, { ask: false });
    renderPanel(f.host);
    await waitFor(() => expect(view()).toBe('eula'));
    const user = userEvent.setup();
    const tick = screen.getByTestId('server-eula-tick');
    tick.focus();
    await user.keyboard(' ');
    expect((tick as HTMLInputElement).checked).toBe(true);
    screen.getByTestId('server-start').focus();
    await user.keyboard('{Enter}');
    await waitFor(() => expect(stub.start).toHaveBeenCalledTimes(1));
  });

  it('closes on Escape and leaves the server running', async () => {
    const stub = stubServer('mc-26.3', { made: { eula: true, running: true } });
    const f = hostFor(stub, { existing: true });
    const { onClose } = renderPanel(f.host);
    await waitFor(() => expect(view()).toBe('panel'));
    await userEvent.setup().keyboard('{Escape}');
    expect(onClose).toHaveBeenCalled();
    expect(stub.stop).not.toHaveBeenCalled();
  });
});

describe('isOwnServer', () => {
  it('matches the namespace and the target', () => {
    const stub = stubServer('mc-26.3', { made: { eula: true } });
    expect(isOwnServer(stub.current(), 'demo', 'mc-26.3')).toBe(true);
    expect(isOwnServer(stub.current(), 'demo', 'mc-26.4')).toBe(false);
    expect(isOwnServer(stub.current(), 'other', 'mc-26.3')).toBe(false);
    expect(isOwnServer(null, 'demo', 'mc-26.3')).toBe(false);
  });
});

describe('the Play menu and the search words', () => {
  it('opens Play with friends from the Play menu, in a lazy chunk', async () => {
    const globals = globalThis as { msm?: unknown };
    const before = globals.msm;
    const stub = stubServer('mc-26.3');
    const f = hostFor(stub);
    globals.msm = { localServer: stub.platform, instances: f.host.instances };
    const disconnect = connectPlay(f.session, fakeBridge(), {
      notify: (message) => messages.push(message),
      showProblems: () => {},
    });
    try {
      expect(playWithFriendsAvailable()).toBe(true);
      const { container } = render(
        <Tooltip.Provider>
          <PlayControls />
        </Tooltip.Provider>,
      );
      const user = userEvent.setup();
      await user.click(screen.getByTestId('play-menu'));
      const item = await screen.findByTestId('play-menu-friends');
      expect(item.textContent).toBe(SERVER_WORDS.menu);
      expectPlain(container.ownerDocument.body);
      await user.click(item);
      await waitFor(() => expect(screen.getByTestId('server-dialog')).toBeTruthy());
      await waitFor(() => expect(view()).toBe('offer'));
      fireEvent.click(screen.getByTestId('server-close'));
      expect(usePlayWithFriends.getState().open).toBe(false);
      // The Game Studio's handler (B735) opens the same panel.
      act(() => openPlayWithFriends());
      await waitFor(() => expect(screen.getByTestId('server-dialog')).toBeTruthy());
      act(() => closePlayWithFriends());
      await waitFor(() => expect(screen.queryByTestId('server-dialog')).toBeNull());
    } finally {
      disconnect();
      globals.msm = before;
    }
  });

  it('leaves the entry out without the preload’s local server', async () => {
    const globals = globalThis as { msm?: unknown };
    const before = globals.msm;
    globals.msm = undefined;
    const disconnect = connectPlay(fakeSession(), fakeBridge(), { showProblems: () => {} });
    try {
      render(
        <Tooltip.Provider>
          <PlayControls />
        </Tooltip.Provider>,
      );
      await userEvent.setup().click(screen.getByTestId('play-menu'));
      await screen.findByTestId('play-menu-new-world');
      expect(screen.queryByTestId('play-menu-friends')).toBeNull();
    } finally {
      disconnect();
      globals.msm = before;
    }
  });

  it('has the words people search for', () => {
    expect(PLAY_WITH_FRIENDS_SEARCH.words).toEqual(
      expect.arrayContaining(['play with friends', 'server', 'multiplayer']),
    );
    expect(PLAY_WITH_FRIENDS_SEARCH.title.replace(/…$/, '')).toBe(SERVER_WORDS.menu);
  });
});

describe('a Paper server (B789)', () => {
  const PLUGIN = new Uint8Array([0x50, 0x4b, 0x03, 0x04, 1, 2, 3]);
  const PAPER = {
    api: '26.3.build.273-stable',
    apiVersion: '26.3',
    minBuild: 273,
    sha256: 'a'.repeat(64),
  };

  /** The fake session with a target that has (or lacks) Paper facts and a Paper build. */
  function paperHost(
    stub: Stub,
    options: { paper?: boolean; exports?: boolean; ask?: boolean; existing?: boolean } = {},
  ) {
    const f = hostFor(stub, {
      ...(options.ask === undefined ? {} : { ask: options.ask }),
      ...(options.existing === undefined ? {} : { existing: options.existing }),
    });
    const base = f.session;
    const buildPaperPlugin = vi.fn(async () =>
      options.exports === false
        ? { report: { problems: [] }, fileName: 'demo-1.0.0-paper.jar' }
        : { report: { problems: [] }, fileName: 'demo-1.0.0-paper.jar', data: PLUGIN },
    );
    const session = Object.create(base) as typeof base & {
      buildPaperPlugin: typeof buildPaperPlugin;
    };
    Object.defineProperty(session, 'target', {
      get: () => ({
        id: base.target.id,
        mcVersion: '26.3',
        ...(options.paper === false ? {} : { paper: PAPER }),
      }),
    });
    session.buildPaperPlugin = buildPaperPlugin;
    const host: PlayWithFriendsHost = { ...f.host, session };
    return { ...f, host, buildPaperPlugin };
  }

  it('offers the choice for a game that exports for Paper and says where Paper comes from', async () => {
    const stub = stubServer('mc-26.3');
    const f = paperHost(stub);
    const { body } = renderPanel(f.host);
    const user = userEvent.setup();
    await waitFor(() => expect(view()).toBe('offer'));
    expect(f.buildPaperPlugin).toHaveBeenCalledTimes(1);
    const choice = screen.getByTestId('server-software');
    expect(choice.getAttribute('data-software')).toBe('fabric');
    expectPlain(body);

    await user.click(screen.getByTestId('server-software-paper'));
    await waitFor(() =>
      expect(screen.getByTestId('server-software').getAttribute('data-software')).toBe('paper'),
    );
    await waitFor(() => expect(view()).toBe('offer'));
    const offer = screen.getByTestId('server-offer');
    expect(offer.textContent).toContain(
      PAPER_SERVER_WORDS.made('MCSuperMods Paper Server demo (26.3)'),
    );
    expect(screen.getByTestId('server-paper-downloads').textContent).toBe(
      "MCSuperMods will download the Paper server from papermc.io. Paper then downloads Minecraft's server from Mojang.",
    );
    expect(screen.getByTestId('server-make').textContent).toBe(PAPER_SERVER_WORDS.make);
    expect(stub.prepare).not.toHaveBeenCalled();
    expectPlain(body);

    // Made: the Paper request carries the plugin and no mods.
    await user.click(screen.getByTestId('server-make'));
    await waitFor(() => expect(view()).toBe('eula'));
    const made = stub.prepare.mock.calls[0]?.[0];
    expect(made).toMatchObject({
      software: 'paper',
      jars: [],
      plugin: { fileName: 'demo-1.0.0-paper.jar', data: PLUGIN },
      project: { namespace: 'demo', playsWithoutMods: true },
    });
    // The EULA step says the two hosts again, before the start that downloads.
    expect(screen.getByTestId('server-paper-downloads')).toBeTruthy();
    expectPlain(body);

    await user.click(screen.getByTestId('server-eula-tick'));
    await user.click(screen.getByTestId('server-start'));
    await waitFor(() => expect(screen.getByTestId('server-state').textContent).toBe('Running'));
    expect(stub.start.mock.calls[0]?.[0].software).toBe('paper');
    expect(screen.getByTestId('server-same-mods').textContent).toBe(
      PAPER_SERVER_WORDS.noMods('26.3'),
    );
    // While it runs, the choice is not offered.
    expect(screen.queryByTestId('server-software')).toBeNull();
    expectPlain(body);

    // Join opens the Plain instance: no mods at all.
    await user.click(screen.getByTestId('server-join'));
    await waitFor(() => expect(f.launch).toHaveBeenCalledTimes(1));
    expect(f.launch.mock.calls[0]?.[0]).toEqual({
      targetId: 'mc-26.3',
      action: { kind: 'plain', join: { host: '127.0.0.1', port: 25565 } },
      project: { namespace: 'demo', modId: 'demo', playsWithoutMods: true },
    });

    // Restart builds the plugin again.
    await user.click(screen.getByTestId('server-restart'));
    await waitFor(() => expect(stub.restart).toHaveBeenCalledTimes(1));
    expect(f.buildPaperPlugin).toHaveBeenCalledTimes(2);
    expect(stub.restart.mock.calls[0]?.[0].software).toBe('paper');
  });

  it('asks for the Plain instance when it is not there yet', async () => {
    const stub = stubServer('mc-26.3');
    const f = paperHost(stub, { ask: false });
    f.launch.mockResolvedValueOnce({ ok: false, code: 'not-found', message: 'Not there.' });
    renderPanel(f.host);
    const user = userEvent.setup();
    await waitFor(() => expect(view()).toBe('eula'));
    await user.click(screen.getByTestId('server-software-paper'));
    await waitFor(() => expect(stub.prepare.mock.calls.at(-1)?.[0].software).toBe('paper'));
    await waitFor(() => expect(view()).toBe('eula'));
    await user.click(screen.getByTestId('server-eula-tick'));
    await user.click(screen.getByTestId('server-start'));
    await waitFor(() => expect(screen.getByTestId('server-state').textContent).toBe('Running'));
    await user.click(screen.getByTestId('server-join'));
    await waitFor(() =>
      expect(screen.getByTestId('server-error').textContent).toBe(
        PAPER_SERVER_WORDS.joinNeedsPlain,
      ),
    );
  });

  it('opens on the Paper server main knows for this mod', async () => {
    const stub = stubServer('mc-26.3');
    const f = paperHost(stub, { ask: false });
    renderPanel(f.host);
    await waitFor(() => expect(view()).toBe('eula'));
    await userEvent.setup().click(screen.getByTestId('server-software-paper'));
    await waitFor(() => expect(stub.prepare.mock.calls.at(-1)?.[0].software).toBe('paper'));
    cleanup();
    renderPanel(paperHost(stub, { ask: false }).host);
    await waitFor(() =>
      expect(screen.getByTestId('server-software').getAttribute('data-software')).toBe('paper'),
    );
  });

  it('offers no choice when the game does not export for Paper or the target has no Paper build', async () => {
    for (const options of [{ exports: false }, { paper: false }]) {
      const stub = stubServer('mc-26.3');
      const f = paperHost(stub, options);
      renderPanel(f.host);
      await waitFor(() => expect(view()).toBe('offer'));
      expect(screen.queryByTestId('server-software')).toBeNull();
      expect(screen.queryByTestId('server-paper-downloads')).toBeNull();
      if (options.paper === false) expect(f.buildPaperPlugin).not.toHaveBeenCalled();
      cleanup();
    }
  });

  it('tells its own server apart from the Fabric one of the same mod', () => {
    const status = {
      state: 'stopped',
      label: 'Stopped',
      server: {
        folder: 'demo-26.3-paper',
        name: 'MCSuperMods Paper Server demo (26.3)',
        software: 'paper',
        targetId: 'mc-26.3',
        mcVersion: '26.3',
        owner: 'demo',
        port: 25565,
        eulaAccepted: true,
        path: '/s',
      },
      java: null,
      progress: null,
      message: null,
      addresses: [],
      logSeq: 0,
    } as LocalServerStatus;
    expect(isOwnServer(status, 'demo', 'mc-26.3')).toBe(true);
    expect(isOwnServer(status, 'demo', 'mc-26.3', 'paper')).toBe(true);
    expect(isOwnServer(status, 'demo', 'mc-26.3', 'fabric')).toBe(false);
  });
});

describe('a NeoForge server (ADR 0159 D6, B1414)', () => {
  const NEOFORGE_JAR = new Uint8Array([0x50, 0x4b, 0x03, 0x04, 9, 9]);

  /** The fake session of a mod made for `loaders`, on a target with (or without) NeoForge. */
  function neoforgeHost(
    stub: Stub,
    options: { loaders?: string[]; build?: boolean; ask?: boolean } = {},
  ) {
    const f = hostFor(stub, { ...(options.ask === undefined ? {} : { ask: options.ask }) });
    const base = f.session;
    const buildModJar = vi.fn(async (loader: 'fabric' | 'neoforge') =>
      loader === 'neoforge'
        ? { report: { problems: [] }, modId: 'demo', data: NEOFORGE_JAR }
        : base.buildContentJar(),
    );
    const session = Object.create(base) as typeof base & {
      buildModJar: typeof buildModJar;
      playLoaders: () => PlayLoader[];
    };
    // As the session reads the mod's `msm.loaders`.
    session.playLoaders = () => (options.loaders ?? ['fabric', 'neoforge']) as PlayLoader[];
    const project = base.snapshot.project;
    Object.defineProperty(session, 'snapshot', {
      get: () => ({
        ...base.snapshot,
        project:
          project === null
            ? null
            : {
                ...project,
                settings: { 'msm.loaders': options.loaders ?? ['fabric', 'neoforge'] },
              },
      }),
    });
    Object.defineProperty(session, 'target', {
      get: () => ({
        id: base.target.id,
        mcVersion: '26.3',
        ...(options.build === false ? {} : { neoforge: 'beta' }),
      }),
    });
    session.buildModJar = buildModJar as never;
    const host: PlayWithFriendsHost = { ...f.host, session: session as never };
    return { ...f, host, buildModJar };
  }

  it('offers NeoForge beside Fabric, says where NeoForge comes from and runs the NeoForge jar', async () => {
    const stub = stubServer('mc-26.3');
    const f = neoforgeHost(stub);
    const { body } = renderPanel(f.host);
    const user = userEvent.setup();
    await waitFor(() => expect(view()).toBe('offer'));
    expect(f.buildModJar).toHaveBeenCalledWith('neoforge');
    expect(screen.getByTestId('server-software').getAttribute('data-software')).toBe('fabric');

    await user.click(screen.getByTestId('server-software-neoforge'));
    await waitFor(() =>
      expect(screen.getByTestId('server-software').getAttribute('data-software')).toBe('neoforge'),
    );
    await waitFor(() => expect(view()).toBe('offer'));
    expect(screen.getByTestId('server-offer').textContent).toContain(
      NEOFORGE_SERVER_WORDS.made('MCSuperMods NeoForge Server demo (26.3)'),
    );
    expect(screen.getByTestId('server-neoforge-downloads').textContent).toBe(
      NEOFORGE_SERVER_WORDS.downloads,
    );
    expect(screen.getByTestId('server-make').textContent).toBe(NEOFORGE_SERVER_WORDS.make);
    expectPlain(body);

    await user.click(screen.getByTestId('server-make'));
    await waitFor(() => expect(view()).toBe('eula'));
    expect(stub.prepare.mock.calls[0]?.[0]).toEqual({
      targetId: 'mc-26.3',
      project: { namespace: 'demo', modId: 'demo', playsWithoutMods: false },
      jars: [{ modId: 'demo', data: NEOFORGE_JAR }],
      software: 'neoforge',
    });
    expect(screen.getByTestId('server-neoforge-downloads')).toBeTruthy();

    await user.click(screen.getByTestId('server-eula-tick'));
    await user.click(screen.getByTestId('server-start'));
    await waitFor(() => expect(screen.getByTestId('server-state').textContent).toBe('Running'));
    expect(stub.start.mock.calls[0]?.[0].software).toBe('neoforge');
    expect(screen.getByTestId('server-same-mods').textContent).toBe(NEOFORGE_SERVER_WORDS.sameMods);
    expectPlain(body);

    // Join opens the NeoForge test instance.
    await user.click(screen.getByTestId('server-join'));
    await waitFor(() => expect(f.launch).toHaveBeenCalledTimes(1));
    expect(f.launch.mock.calls[0]?.[0]).toEqual({
      targetId: 'mc-26.3',
      action: { kind: 'test', join: { host: '127.0.0.1', port: 25565 }, loader: 'neoforge' },
      project: { namespace: 'demo', modId: 'demo', playsWithoutMods: false },
    });
  });

  it('starts on NeoForge alone for a mod made only for NeoForge, without a Fabric jar', async () => {
    const stub = stubServer('mc-26.3');
    const f = neoforgeHost(stub, { loaders: ['neoforge'] });
    renderPanel(f.host);
    await waitFor(() => expect(view()).toBe('offer'));
    expect(f.session.buildContentJar).not.toHaveBeenCalled();
    // One software only: no choice to make.
    expect(screen.queryByTestId('server-software')).toBeNull();
    expect(screen.getByTestId('server-make').textContent).toBe(NEOFORGE_SERVER_WORDS.make);
  });

  it('greys NeoForge with the reason on a target without a NeoForge build', async () => {
    const stub = stubServer('mc-26.3');
    const f = neoforgeHost(stub, { build: false });
    renderPanel(f.host);
    await waitFor(() => expect(view()).toBe('offer'));
    expect(f.buildModJar).not.toHaveBeenCalled();
    const choice = screen.getByTestId('server-software-neoforge') as HTMLInputElement;
    expect(choice.disabled).toBe(true);
    expect(screen.getByTestId('server-software').textContent).toContain(
      'NeoForge has no build for Minecraft 26.3 yet.',
    );

    cleanup();
    const only = neoforgeHost(stubServer('mc-26.3'), { loaders: ['neoforge'], build: false });
    renderPanel(only.host);
    await waitFor(() => expect(view()).toBe('failed'));
    expect(screen.getByTestId('server-failed').textContent).toBe(
      'NeoForge has no build for Minecraft 26.3 yet.',
    );
  });

  it('tells a NeoForge server apart from the Fabric one of the same mod', () => {
    const status = {
      state: 'stopped',
      label: 'Stopped',
      server: {
        folder: 'demo-26.3-neoforge',
        name: 'MCSuperMods NeoForge Server demo (26.3)',
        software: 'neoforge',
        targetId: 'mc-26.3',
        mcVersion: '26.3',
        owner: 'demo',
        port: 25565,
        eulaAccepted: true,
        path: '/s',
      },
      java: null,
      progress: null,
      message: null,
      addresses: [],
      logSeq: 0,
    } as LocalServerStatus;
    expect(isOwnServer(status, 'demo', 'mc-26.3', 'neoforge')).toBe(true);
    expect(isOwnServer(status, 'demo', 'mc-26.3', 'fabric')).toBe(false);
  });
});
