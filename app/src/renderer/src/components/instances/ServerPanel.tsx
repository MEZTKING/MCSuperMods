/**
 * Play with friends (ADR 0133 D7 to D9, B769): a server on this computer, started and stopped in
 * sight. A lazy chunk, opened through `server-words.ts`' `openPlayWithFriends` (the Play menu,
 * and the Game Studio's Test and share tab through B735).
 *
 * The steps, each shown before anything is written:
 *
 * 1. **The card**: the mod is saved and built, main's plan for a server (`instances.plan` with
 *    `{ kind: 'server' }`) says in plain words what will be made; **Make the server** asks main to
 *    make the folder (`localServer.prepare`, which also looks for Java). When the ask setting says
 *    not to ask (ADR 0133 D3), or the server is there already, this step is skipped.
 * 2. **The EULA**: the Minecraft EULA's link, a tick box the user ticks themselves (never ticked
 *    for them, D8), and the Java found or the plain reason none was. **Start the server** records
 *    the tick (`localServer.acceptEula`) and starts it; it stays off until the box is ticked.
 * 3. **The panel**: the server's state, the address for people on the same network (copied with a
 *    button; the address itself only under More options), **Join**, **Restart the server**,
 *    **Stop**, and the log under its own More options. One sentence says that friends outside the
 *    home network need the user's own router set up: MCSuperMods opens no port.
 *
 * The state comes from main's pushes (`localServer.onStatus`); the panel keeps nothing of its own
 * beyond the built jar and the tick. Closing the panel leaves the server running.
 *
 * **A Paper server** (ADR 0134 D7, B789): for a game that exports as a Paper plugin (the
 * session's `buildPaperPlugin` gives its jar) on a target with a Paper build, the card, the EULA
 * step and the stopped panel offer the choice **Fabric server** or **Paper server**. The Paper
 * server runs the game as a plugin with no mods; its card and EULA step say before the first
 * download that Paper comes from papermc.io and Minecraft's server from Mojang (the download
 * itself waits for the start after the tick, in main), and **Join** opens the Plain instance,
 * with no mods at all.
 *
 * **A NeoForge server** (ADR 0159 D6, B1414): for a mod made for NeoForge, **NeoForge server** is
 * a choice beside the others (the only one for a mod made for NeoForge alone). It runs the
 * NeoForge mod jar (the session's `buildModJar('neoforge')`) on the target's pinned NeoForge
 * build, which main installs with NeoForge's installer after the EULA tick; its card says the
 * installer comes from maven.neoforged.net. **Join** opens the NeoForge test instance. On a target
 * without a NeoForge build the choice is there but greyed, with the reason.
 *
 * @packageDocumentation
 */

import type { Problem } from '@msm/core';
import { Dialog } from 'radix-ui';
import {
  type ReactNode,
  type RefObject,
  useCallback,
  useEffect,
  useId,
  useRef,
  useState,
} from 'react';
import type {
  InstancePlan,
  InstanceProjectFacts,
  InstancesPlatform,
  LocalServerPlatform,
  LocalServerRequest,
  LocalServerSoftware,
  LocalServerStatus,
} from '../../../../shared/platform';
import { flushPendingEdits } from '../../session/pending-edits';
import type { ProjectSession } from '../../session/project-session';
import { playNamespaces, usePlayStore } from '../../store/play-store';
import { type StatusMessage, useUiStore } from '../../store/ui-store';
import { userFacingExportProblems } from '../../studios/export-state';
import { Button } from '../ui/Button';
import { DialogContent, DialogRoot } from '../ui/DialogContent';
import { MoreOptions } from '../ui/MoreOptions';
import { NEOFORGE_SERVER_WORDS, neoforgeServerName } from './server-neoforge-words';
import {
  MINECRAFT_EULA_URL,
  PAPER_SERVER_WORDS,
  paperServerName,
  SERVER_WORDS,
  serverLive,
  serverStateWords,
} from './server-words';
import { loaderWords, makeLabel, plainSentence } from './words';

/**
 * What building the game's Paper plugin answers (B788 part 2's session method, through
 * `import('@msm/exporters/paper-plugin')`): the report, the jar's file name in `plugins/` and,
 * when nothing refused it, its bytes.
 */
export interface PaperPluginBuild {
  report: { problems: readonly Problem[] };
  fileName: string;
  data?: Uint8Array;
}

/**
 * The session calls Play with friends uses; a {@link ProjectSession} has them all, and
 * `buildPaperPlugin` once Export as a Paper plugin is there (without it, no Paper server is
 * offered), and `buildModJar` for a mod made for NeoForge (without it, no NeoForge server).
 */
export type ServerPanelSession = Pick<
  ProjectSession,
  'snapshot' | 'target' | 'save' | 'buildContentJar'
> & {
  buildPaperPlugin?(): Promise<PaperPluginBuild>;
  buildModJar?: ProjectSession['buildModJar'];
  playLoaders?: ProjectSession['playLoaders'];
};

/** What the panel needs from the app. */
export interface PlayWithFriendsHost {
  session: ServerPanelSession;
  localServer: LocalServerPlatform;
  instances: Pick<InstancesPlatform, 'plan' | 'launch'>;
  /** Copies the address for friends; defaults to the system clipboard. */
  copyText?(text: string): Promise<void>;
  /** Shows the problems that blocked the build; defaults to the UI store's Problems panel. */
  showProblems?(problems: readonly Problem[]): void;
  /** A status bar line; defaults to the UI store's. */
  notify?(message: StatusMessage): void;
}

/**
 * The host from the Play store's session and the preload's services, or `null` when one is
 * missing (an old test double, a browser preview).
 */
export function playWithFriendsHostOf(): PlayWithFriendsHost | null {
  const play = usePlayStore.getState().host;
  const msm = (
    globalThis as {
      msm?: { localServer?: LocalServerPlatform; instances?: InstancesPlatform };
    }
  ).msm;
  if (play === null || msm?.localServer === undefined || msm.instances === undefined) return null;
  return {
    session: play.session,
    localServer: msm.localServer,
    instances: msm.instances,
    ...(play.notify === undefined ? {} : { notify: play.notify }),
    ...(play.showProblems === undefined ? {} : { showProblems: play.showProblems }),
  };
}

/** The built mod the server runs, and the facts its requests carry. */
interface Built {
  namespace: string;
  modId: string;
  /** The Fabric content jar; `null` for a mod made for NeoForge alone. */
  jar: Uint8Array | null;
  /** The NeoForge mod jar, for a mod made for NeoForge on a target with a NeoForge build. */
  neoforge: { modId: string; data: Uint8Array } | null;
  /** The game's Paper plugin, when it exports for Paper and the target has a Paper build. */
  plugin: { fileName: string; data: Uint8Array } | null;
}

/** What the panel shows. */
type View =
  /** Saving, building, reading main's plan and status. */
  | { kind: 'loading' }
  /** The card: what will be made (nothing is written yet). */
  | { kind: 'offer' }
  /** The EULA tick and Java, before the first start. */
  | { kind: 'eula' }
  /** The running or stopped server. */
  | { kind: 'panel' }
  /** Something stopped Play with friends before a server was there. */
  | { kind: 'failed'; text: string };

const messageOf = (error: unknown): string =>
  error instanceof Error ? error.message : String(error);

/** The address people on this computer join at (the launcher's `--server`). */
const THIS_COMPUTER = '127.0.0.1';

/** How many log lines the panel keeps (main keeps more). */
const LOG_LINES = 500;

/**
 * Whether `status` is about this mod's server on this target (and of `software`, when given:
 * a mod can have a Fabric and a Paper server).
 */
export function isOwnServer(
  status: LocalServerStatus | null,
  namespace: string,
  targetId: string,
  software?: LocalServerSoftware,
): boolean {
  return (
    status?.server != null &&
    status.server.owner === namespace &&
    status.server.targetId === targetId &&
    (software === undefined || (status.server.software ?? 'fabric') === software)
  );
}

/** The view a known server needs: the EULA first, then the panel. */
function viewFor(status: LocalServerStatus): View {
  if (serverLive(status)) return { kind: 'panel' };
  if (status.server?.eulaAccepted !== true || status.state === 'eula-needed') {
    return { kind: 'eula' };
  }
  return { kind: 'panel' };
}

/** The details under More options: names, versions, files, addresses and folders. */
function ServerDetails(props: {
  plan: InstancePlan | null;
  status: LocalServerStatus | null;
  paper: { name: string; mcVersion: string; build: number | null; fileName: string } | null;
  neoforge?: { name: string; mcVersion: string } | null;
}) {
  const { status, paper } = props;
  const neoforge = props.neoforge ?? null;
  const plan = paper === null ? props.plan : null;
  const rows: [string, string][] = [];
  const recipe = plan?.recipe ?? null;
  const name = status?.server?.name ?? recipe?.place.name ?? paper?.name ?? neoforge?.name ?? null;
  if (name !== null) rows.push([SERVER_WORDS.detailsName, name]);
  if (neoforge !== null) {
    rows.push([SERVER_WORDS.detailsMinecraft, neoforge.mcVersion]);
    rows.push([SERVER_WORDS.detailsSoftware, NEOFORGE_SERVER_WORDS.software]);
  }
  if (paper !== null) {
    rows.push([SERVER_WORDS.detailsMinecraft, paper.mcVersion]);
    rows.push([SERVER_WORDS.detailsSoftware, PAPER_SERVER_WORDS.software(paper.build)]);
    rows.push([SERVER_WORDS.detailsPlugin, paper.fileName]);
  }
  if (recipe !== null) {
    rows.push([SERVER_WORDS.detailsMinecraft, recipe.mcVersion]);
    rows.push([SERVER_WORDS.detailsLoader, loaderWords(recipe.loader)]);
    if (recipe.mods.length > 0) {
      rows.push([SERVER_WORDS.detailsFiles, recipe.mods.map((mod) => mod.fileName).join(', ')]);
    }
  }
  if (status !== null && status.addresses.length > 0) {
    rows.push([SERVER_WORDS.detailsAddresses, status.addresses.join(', ')]);
  }
  if (status?.server != null) {
    rows.push([SERVER_WORDS.detailsPort, String(status.server.port)]);
    rows.push([SERVER_WORDS.detailsFolder, status.server.path]);
  }
  if (status?.java?.ok === true) rows.push([SERVER_WORDS.detailsJava, status.java.path]);
  return (
    <dl
      className="m-0 grid grid-cols-[auto_1fr] gap-x-3 gap-y-0.5 text-xs"
      data-testid="server-details"
    >
      {rows.map(([label, value]) => (
        <div key={label} className="contents">
          <dt className="text-muted">{label}</dt>
          <dd className="m-0 break-all font-mono [overflow-wrap:anywhere]">{value}</dd>
        </div>
      ))}
    </dl>
  );
}

/** The Java line: found, or main's plain reason. */
function JavaLine(props: { status: LocalServerStatus | null }) {
  const java = props.status?.java ?? null;
  if (java === null) {
    return (
      <p className="m-0 text-sm text-muted" data-testid="server-java" data-found="unknown">
        {SERVER_WORDS.javaLooking}
      </p>
    );
  }
  if (java.ok) {
    return (
      <p className="m-0 text-sm" data-testid="server-java" data-found="true">
        {SERVER_WORDS.javaFound(java.version)}
      </p>
    );
  }
  return (
    <p className="m-0 text-sm text-error" role="alert" data-testid="server-java" data-found="false">
      {java.message}
    </p>
  );
}

/** Props of {@link ServerPanel}. */
export interface ServerPanelProps {
  /** The app's services; read from the Play store and the preload when left out. */
  host?: PlayWithFriendsHost | null;
  /** Closes the panel (the server keeps running). */
  onClose(): void;
}

/** Play with friends: the card, the EULA and the server panel, in one dialog. */
export default function ServerPanel(props: ServerPanelProps) {
  const [host] = useState<PlayWithFriendsHost | null>(() =>
    props.host === undefined ? playWithFriendsHostOf() : props.host,
  );
  const [view, setView] = useState<View>({ kind: 'loading' });
  const [busy, setBusy] = useState<string | null>(SERVER_WORDS.saving);
  const [error, setError] = useState<string | null>(null);
  const [note, setNote] = useState<string | null>(null);
  const [ticked, setTicked] = useState(false);
  const [plan, setPlan] = useState<InstancePlan | null>(null);
  const [status, setStatus] = useState<LocalServerStatus | null>(null);
  const [log, setLog] = useState<string[]>([]);
  const [software, setSoftware] = useState<LocalServerSoftware>('fabric');
  const softwareRef = useRef<LocalServerSoftware>('fabric');
  const [paperOffered, setPaperOffered] = useState(false);
  /** Whether the mod is made for NeoForge (the choice is shown, greyed without a build). */
  const [neoforgeMade, setNeoforgeMade] = useState(false);
  const built = useRef<Built | null>(null);
  const mounted = useRef(true);
  const logNext = useRef(0);
  const logReading = useRef(false);
  /** The log line count main last said. */
  const logSeen = useRef(0);
  const content = useRef<HTMLDivElement>(null);
  const tickId = useId();
  const choiceId = useId();

  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);

  const notify = useCallback(
    (message: StatusMessage): void => {
      (host?.notify ?? ((m: StatusMessage) => useUiStore.getState().setMessage(m)))(message);
    },
    [host],
  );

  /** Saves and builds the mod; `null` (with the view said) when it cannot be built. */
  const build = useCallback(async (): Promise<Built | null> => {
    if (host === null) return null;
    const { session } = host;
    setBusy(SERVER_WORDS.saving);
    await flushPendingEdits();
    if (session.snapshot.dirty) await session.save();
    const project = session.snapshot.project;
    const namespace = project === null ? undefined : playNamespaces(project)[0];
    if (namespace === undefined) return null;
    setBusy(SERVER_WORDS.building);
    const blocked = (problems: Parameters<typeof userFacingExportProblems>[0]): null => {
      const shown = userFacingExportProblems(problems);
      if (host.showProblems !== undefined) host.showProblems(shown);
      else {
        const ui = useUiStore.getState();
        ui.setExportProblems(shown);
        ui.setRightDock('problems');
      }
      return null;
    };
    // ADR 0159 D6: the jar of each loader the mod is made for (NeoForge's only with a build).
    const loaders = session.playLoaders?.() ?? ['fabric'];
    const forNeoForge = loaders.includes('neoforge') && session.buildModJar !== undefined;
    const forFabric = loaders.includes('fabric') || !forNeoForge;
    let jar: Built['jar'] = null;
    let modId: string | null = null;
    if (forFabric) {
      const result = await session.buildContentJar();
      if (result.data === undefined) return blocked(result.report.problems);
      jar = result.data;
      modId = result.modId;
    }
    let neoforge: Built['neoforge'] = null;
    if (forNeoForge && session.target.neoforge !== undefined && session.buildModJar !== undefined) {
      const result = await session.buildModJar('neoforge');
      if (result.data !== undefined) neoforge = { modId: result.modId, data: result.data };
      else if (!forFabric) return blocked(result.report.problems);
    }
    if (mounted.current) setNeoforgeMade(forNeoForge);
    const ownModId = modId ?? neoforge?.modId;
    if (ownModId === undefined) {
      // Made for NeoForge alone on a target without a NeoForge build.
      throw new Error(NEOFORGE_SERVER_WORDS.noBuild(session.target.mcVersion));
    }
    // B789: the game's Paper plugin, when the target has a Paper build and the game exports for
    // Paper (a refusal only means no Paper server is offered).
    let plugin: Built['plugin'] = null;
    if (session.target.paper !== undefined && session.buildPaperPlugin !== undefined) {
      try {
        const paper = await session.buildPaperPlugin();
        if (paper.data !== undefined) plugin = { fileName: paper.fileName, data: paper.data };
      } catch {
        // Not offered.
      }
    }
    const next = { namespace, modId: ownModId, jar, neoforge, plugin };
    built.current = next;
    if (mounted.current) setPaperOffered(plugin !== null);
    return next;
  }, [host]);

  const requestOf = useCallback(
    (mod: Built): LocalServerRequest => {
      const targetId = host?.session.target.id ?? '';
      if (softwareRef.current === 'paper' && mod.plugin !== null) {
        return {
          targetId,
          project: { ...factsOf(mod), playsWithoutMods: true },
          jars: [],
          software: 'paper',
          plugin: { fileName: mod.plugin.fileName, data: mod.plugin.data },
        };
      }
      if (softwareRef.current === 'neoforge' && mod.neoforge !== null) {
        return {
          targetId,
          project: { ...factsOf(mod), modId: mod.neoforge.modId },
          jars: [{ modId: mod.neoforge.modId, data: mod.neoforge.data }],
          software: 'neoforge',
        };
      }
      return {
        targetId,
        project: factsOf(mod),
        jars: mod.jar === null ? [] : [{ modId: mod.modId, data: mod.jar }],
      };
    },
    [host],
  );

  /**
   * Makes or updates the server folder and looks for Java, then shows the EULA or the panel.
   * Answers main's words when it failed (another mod's server running shows the panel instead).
   */
  const prepare = useCallback(
    async (mod: Built): Promise<string | null> => {
      if (host === null) return null;
      setBusy(SERVER_WORDS.making);
      const result = await host.localServer.prepare(requestOf(mod));
      if (!mounted.current) return null;
      if (!result.ok) {
        if (result.code === 'running') {
          // Another mod's server runs: the panel says so and offers Stop.
          setView({ kind: 'panel' });
          return null;
        }
        return result.message;
      }
      setStatus(result.status);
      setView(viewFor(result.status));
      return null;
    },
    [host, requestOf],
  );

  /**
   * Reads main's plan and status for the built mod, then shows the step that comes next. With
   * `chosen` `null` (opening), the server software is the one of this mod's server main knows,
   * else Fabric; a choice made in the panel passes it.
   */
  const settle = useCallback(
    async (mod: Built, chosen: LocalServerSoftware | null): Promise<void> => {
      if (host === null) return;
      const targetId = host.session.target.id;
      const [planned, now] = await Promise.all([
        host.instances.plan({ targetId, action: { kind: 'server' }, project: factsOf(mod) }),
        host.localServer.status(),
      ]);
      if (!mounted.current) return;
      setStatus(now);
      let next: LocalServerSoftware = chosen ?? (mod.jar === null ? 'neoforge' : 'fabric');
      if (chosen === null && isOwnServer(now, mod.namespace, targetId, 'paper')) next = 'paper';
      if (chosen === null && isOwnServer(now, mod.namespace, targetId, 'neoforge')) {
        next = 'neoforge';
      }
      if (next === 'paper' && mod.plugin === null) next = 'fabric';
      if (next === 'neoforge' && mod.neoforge === null) next = 'fabric';
      softwareRef.current = next;
      setSoftware(next);
      if (!planned.ok) {
        setView({ kind: 'failed', text: planned.message });
        return;
      }
      setPlan(planned);
      if (isOwnServer(now, mod.namespace, targetId, next)) {
        setView(viewFor(now));
        return;
      }
      if (now.server !== null && serverLive(now)) {
        setView({ kind: 'panel' });
        return;
      }
      // A Paper or NeoForge server main has not made yet is offered on its own card when the
      // plan asks.
      const existing = next === 'fabric' ? planned.existing !== null : false;
      if (!existing && planned.ask) {
        setView({ kind: 'offer' });
        return;
      }
      const failed = await prepare(mod);
      if (failed !== null && mounted.current) setView({ kind: 'failed', text: failed });
    },
    [host, prepare],
  );

  /** Opening: save and build, read main's plan and status, then the step that comes next. */
  const open = useCallback(async (): Promise<void> => {
    if (host === null) return;
    setView({ kind: 'loading' });
    setError(null);
    try {
      const mod = await build();
      if (!mounted.current) return;
      if (mod === null) {
        setView({ kind: 'failed', text: SERVER_WORDS.blocked });
        return;
      }
      setBusy(SERVER_WORDS.looking);
      await settle(mod, null);
    } catch (caught) {
      if (mounted.current) setView({ kind: 'failed', text: messageOf(caught) });
    } finally {
      if (mounted.current) setBusy(null);
    }
  }, [host, build, settle]);

  /** The user's choice of server software: main's plan and status for it. */
  const onChoose = (next: LocalServerSoftware): void => {
    const mod = built.current;
    if (mod === null || next === softwareRef.current || busy !== null) return;
    softwareRef.current = next;
    setSoftware(next);
    setTicked(false);
    void step(SERVER_WORDS.looking, () => settle(mod, next));
  };

  // Once per opening (`open` is the same for the panel's life: its host never changes).
  useEffect(() => {
    void open();
  }, [open]);

  // Main's pushes: the state, the addresses, new log lines.
  useEffect(() => {
    if (host === null) return undefined;
    return host.localServer.onStatus((next) => {
      if (mounted.current) setStatus(next);
    });
  }, [host]);

  /** Reads the log lines main counted since the last read, one read at a time. */
  const readLog = useCallback((): void => {
    if (host === null || logReading.current || logSeen.current === logNext.current) return;
    logReading.current = true;
    const since = logNext.current;
    void host.localServer
      .log(since)
      .then((read) => {
        if (!mounted.current) return;
        // Main dropped lines before `from` (a new start): the view starts again there.
        const restarted = read.from > since || read.next < since;
        logNext.current = read.next;
        // A read that brought nothing new ends the round (main's count is ahead of its lines).
        if (read.next === since && !restarted) logSeen.current = read.next;
        setLog((lines) => [...(restarted ? [] : lines), ...read.lines].slice(-LOG_LINES));
      })
      .catch(() => {
        // The log is a convenience: a failed read leaves the lines shown.
        logSeen.current = logNext.current;
      })
      .finally(() => {
        logReading.current = false;
        // Lines counted while this read ran are read next.
        if (mounted.current) readLog();
      });
  }, [host]);

  // New log lines are read as main counts them.
  useEffect(() => {
    if (status === null) return;
    logSeen.current = status.logSeq;
    readLog();
  }, [status, readLog]);

  const namespace = built.current?.namespace ?? null;
  const targetId = host?.session.target.id ?? '';
  const own = namespace !== null && isOwnServer(status, namespace, targetId, software);
  const paper = software === 'paper';
  const neoforge = software === 'neoforge';
  const paperFacts = host?.session.target.paper;
  const neoforgeFacts = host?.session.target.neoforge;
  const mcVersion = host?.session.target.mcVersion ?? '';

  // A server that stops for the EULA goes back to the tick.
  useEffect(() => {
    if (own && status?.state === 'eula-needed' && view.kind === 'panel' && busy === null) {
      setView({ kind: 'eula' });
    }
  }, [own, status, view.kind, busy]);

  // Each new step's main button takes the focus (the one that opened it is gone or off).
  useEffect(() => {
    if (view.kind === 'loading') return;
    const primary =
      content.current?.querySelector<HTMLElement>('[data-primary]:not(:disabled)') ??
      content.current?.querySelector<HTMLElement>('[data-testid="server-eula-tick"]') ??
      content.current?.querySelector<HTMLElement>('[data-testid="server-close"]');
    primary?.focus();
  }, [view.kind]);

  /** Runs one step of the panel; its failure is said in the panel. */
  const step = async (line: string, run: () => Promise<void>): Promise<void> => {
    if (busy !== null) return;
    setBusy(line);
    setError(null);
    setNote(null);
    try {
      await run();
    } catch (caught) {
      if (mounted.current) setError(messageOf(caught));
    } finally {
      if (mounted.current) setBusy(null);
    }
  };

  const onMake = (): void => {
    const mod = built.current;
    if (mod === null) return;
    void step(SERVER_WORDS.making, async () => {
      const failed = await prepare(mod);
      if (failed !== null && mounted.current) setError(failed);
    });
  };

  const startWith = async (mod: Built): Promise<void> => {
    if (host === null) return;
    const started = await host.localServer.start(requestOf(mod));
    if (!mounted.current) return;
    if (!started.ok) {
      setError(started.message);
      return;
    }
    setStatus(started.status);
    setView(viewFor(started.status));
  };

  const onStartFirst = (): void => {
    const mod = built.current;
    const folder = status?.server?.folder;
    if (host === null || mod === null || folder === undefined) return;
    if (!ticked) {
      setError(SERVER_WORDS.eulaFirst);
      return;
    }
    void step(SERVER_WORDS.starting, async () => {
      const accepted = await host.localServer.acceptEula(folder, {
        accepted: true,
        at: new Date().toISOString(),
      });
      if (!mounted.current) return;
      if (!accepted.ok) {
        setError(accepted.message);
        return;
      }
      await startWith(mod);
    });
  };

  const onStart = (): void => {
    const mod = built.current;
    if (mod === null) return;
    void step(SERVER_WORDS.starting, () => startWith(mod));
  };

  const onStop = (): void => {
    if (host === null) return;
    const other = !own;
    void step(SERVER_WORDS.stopping, async () => {
      const stopped = await host.localServer.stop();
      if (!mounted.current) return;
      if (!stopped.ok) {
        setError(stopped.message);
        return;
      }
      setStatus(stopped.status);
      // Another mod's server stopped: this mod's server is offered now.
      if (other) void open();
    });
  };

  const onRestart = (): void => {
    if (host === null) return;
    void step(SERVER_WORDS.building, async () => {
      // The server gets the mod as it is now.
      const mod = await build();
      if (!mounted.current) return;
      if (mod === null) {
        setError(SERVER_WORDS.blocked);
        return;
      }
      setBusy(SERVER_WORDS.restarting);
      const restarted = await host.localServer.restart(requestOf(mod));
      if (!mounted.current) return;
      if (!restarted.ok) setError(restarted.message);
      else setStatus(restarted.status);
    });
  };

  const onJoin = (): void => {
    const mod = built.current;
    const port = status?.server?.port;
    if (host === null || mod === null || port === undefined) return;
    void step(SERVER_WORDS.joining, async () => {
      const join = { host: THIS_COMPUTER, port };
      // A Paper server is joined from the Plain instance: no mods at all (B789). A NeoForge
      // server from the NeoForge test instance (ADR 0159 D6).
      const launched = await host.instances.launch(
        paper
          ? {
              targetId,
              action: { kind: 'plain', join },
              project: { ...factsOf(mod), playsWithoutMods: true },
            }
          : neoforge && mod.neoforge !== null
            ? {
                targetId,
                action: { kind: 'test', join, loader: 'neoforge' },
                project: { ...factsOf(mod), modId: mod.neoforge.modId },
              }
            : { targetId, action: { kind: 'test', join }, project: factsOf(mod) },
      );
      if (!mounted.current) return;
      if (!launched.ok) {
        setError(
          launched.code === 'not-found'
            ? paper
              ? PAPER_SERVER_WORDS.joinNeedsPlain
              : SERVER_WORDS.joinNeedsTest
            : launched.message,
        );
        return;
      }
      const text = launched.launched ? SERVER_WORDS.joined : (launched.note ?? SERVER_WORDS.joined);
      setNote(text);
      notify({ kind: 'info', text });
    });
  };

  const onCopy = (): void => {
    const address = status?.addresses[0];
    if (address === undefined) return;
    const copy =
      host?.copyText ??
      ((text: string) => globalThis.navigator?.clipboard?.writeText(text) ?? Promise.reject());
    void copy(address).then(
      () => {
        if (mounted.current) setNote(SERVER_WORDS.copied);
      },
      () => {
        if (mounted.current) setNote(SERVER_WORDS.copyFailed);
      },
    );
  };

  const close = (): void => props.onClose();

  if (host === null) {
    return (
      <Shell onClose={close} content={content}>
        <p className="m-0 text-sm" data-testid="server-unavailable">
          {SERVER_WORDS.noService}
        </p>
        <div className="flex flex-wrap gap-1.5">
          <Button data-testid="server-close" onClick={close}>
            {SERVER_WORDS.close}
          </Button>
        </div>
      </Shell>
    );
  }

  const live = status !== null && serverLive(status);
  const otherName = !own && status?.server != null && live ? status.server.name : null;
  const running = own && status?.state === 'running';
  const canStart =
    own &&
    status !== null &&
    !live &&
    status.server?.eulaAccepted === true &&
    status.state !== 'eula-needed';
  const paperName = paperServerName(namespace ?? '', mcVersion);
  const neoforgeName = neoforgeServerName(namespace ?? '', mcVersion);
  // The choices: Fabric for a mod made for it, Paper for a game that exports for Paper (B789),
  // NeoForge for a mod made for NeoForge (greyed without a build, ADR 0159 D6).
  const choices: LocalServerSoftware[] = [
    ...(built.current?.jar != null ? (['fabric'] as const) : []),
    ...(paperOffered && paperFacts !== undefined ? (['paper'] as const) : []),
    ...(neoforgeMade ? (['neoforge'] as const) : []),
  ];
  const neoforgeGreyed = neoforgeFacts === undefined || built.current?.neoforge == null;
  // Offered only while this mod's server is not running.
  const showChoice =
    choices.length > 1 &&
    (view.kind === 'offer' || view.kind === 'eula' || view.kind === 'panel') &&
    !(own && live) &&
    otherName === null;

  return (
    <Shell onClose={close} content={content} busy={busy !== null} view={view.kind}>
      {view.kind === 'loading' && (
        <div className="flex flex-col gap-0.5" data-testid="server-loading">
          <p className="m-0 text-sm" role="status">
            {busy ?? SERVER_WORDS.looking}
          </p>
          <progress className="w-full" aria-label={busy ?? SERVER_WORDS.looking} />
        </div>
      )}

      {view.kind === 'failed' && (
        <p className="m-0 text-sm text-error" role="alert" data-testid="server-failed">
          {view.text}
        </p>
      )}

      {showChoice && (
        <fieldset
          className="m-0 flex flex-col gap-1 border-0 p-0 text-sm"
          data-testid="server-software"
          data-software={software}
        >
          <legend className="mb-1 p-0 font-medium">{PAPER_SERVER_WORDS.choiceLabel}</legend>
          {choices.map((value) => (
            <div key={value} className="flex items-start gap-1.5">
              <input
                id={`${choiceId}-${value}`}
                type="radio"
                name={choiceId}
                className="mt-1"
                data-testid={`server-software-${value}`}
                checked={software === value}
                disabled={busy !== null || (value === 'neoforge' && neoforgeGreyed)}
                aria-describedby={`${choiceId}-${value}-hint`}
                onChange={() => onChoose(value)}
              />
              <span className="flex flex-col">
                <label htmlFor={`${choiceId}-${value}`}>
                  {value === 'neoforge'
                    ? NEOFORGE_SERVER_WORDS.neoforge
                    : PAPER_SERVER_WORDS[value]}
                </label>
                <span id={`${choiceId}-${value}-hint`} className="text-muted text-sm">
                  {value === 'neoforge'
                    ? neoforgeGreyed
                      ? NEOFORGE_SERVER_WORDS.noBuild(mcVersion)
                      : NEOFORGE_SERVER_WORDS.neoforgeHint
                    : value === 'paper'
                      ? PAPER_SERVER_WORDS.paperHint
                      : PAPER_SERVER_WORDS.fabricHint}
                </span>
              </span>
            </div>
          ))}
        </fieldset>
      )}

      {view.kind === 'offer' && paper && (
        <section className="flex flex-col gap-1 text-sm" data-testid="server-offer">
          <h3 className="m-0 text-sm font-semibold">{PAPER_SERVER_WORDS.title}</h3>
          <p className="m-0">{PAPER_SERVER_WORDS.made(paperName)}</p>
          <p className="m-0">{PAPER_SERVER_WORDS.appOpen}</p>
          <p className="m-0" data-testid="server-paper-downloads">
            {PAPER_SERVER_WORDS.downloads}
          </p>
          <p className="m-0">{PAPER_SERVER_WORDS.untouched}</p>
        </section>
      )}
      {view.kind === 'offer' && neoforge && (
        <section className="flex flex-col gap-1 text-sm" data-testid="server-offer">
          <h3 className="m-0 text-sm font-semibold">{NEOFORGE_SERVER_WORDS.title}</h3>
          <p className="m-0">{NEOFORGE_SERVER_WORDS.made(neoforgeName)}</p>
          <p className="m-0">{PAPER_SERVER_WORDS.appOpen}</p>
          <p className="m-0" data-testid="server-neoforge-downloads">
            {NEOFORGE_SERVER_WORDS.downloads}
          </p>
          <p className="m-0">{PAPER_SERVER_WORDS.untouched}</p>
        </section>
      )}
      {view.kind === 'offer' && !paper && !neoforge && plan !== null && (
        <section className="flex flex-col gap-1 text-sm" data-testid="server-offer">
          <h3 className="m-0 text-sm font-semibold">{plan.title}</h3>
          {plan.sentences.map((sentence) => (
            <p key={sentence} className="m-0">
              {plainSentence(sentence)}
            </p>
          ))}
        </section>
      )}

      {view.kind === 'eula' && (
        <section className="flex flex-col gap-2 text-sm" data-testid="server-eula">
          <JavaLine status={status} />
          {paper && (
            <p className="m-0" data-testid="server-paper-downloads">
              {PAPER_SERVER_WORDS.downloads}
            </p>
          )}
          {neoforge && (
            <p className="m-0" data-testid="server-neoforge-downloads">
              {NEOFORGE_SERVER_WORDS.downloads}
            </p>
          )}
          <p className="m-0">{SERVER_WORDS.eulaIntro}</p>
          <p className="m-0">
            <a
              href={MINECRAFT_EULA_URL}
              target="_blank"
              rel="noreferrer"
              className="text-accent underline"
              data-testid="server-eula-link"
            >
              {SERVER_WORDS.eulaLink}
            </a>
          </p>
          <div className="flex items-start gap-1.5">
            <input
              id={tickId}
              type="checkbox"
              className="mt-1"
              data-testid="server-eula-tick"
              checked={ticked}
              disabled={busy !== null}
              aria-describedby={`${tickId}-hint`}
              onChange={(event) => {
                setTicked(event.target.checked);
                setError(null);
              }}
            />
            <span className="flex flex-col">
              <label htmlFor={tickId}>{SERVER_WORDS.eulaTick}</label>
              <span id={`${tickId}-hint`} className="text-muted text-sm">
                {SERVER_WORDS.eulaHint}
              </span>
            </span>
          </div>
        </section>
      )}

      {view.kind === 'panel' && (
        <section className="flex flex-col gap-2 text-sm" data-testid="server-panel">
          <p
            className="m-0 font-medium"
            role="status"
            aria-live="polite"
            data-testid="server-state"
            data-state={own ? (status?.state ?? 'stopped') : 'other'}
          >
            {status === null ? SERVER_WORDS.looking : serverStateWords(status)}
          </p>
          {otherName !== null && (
            <p className="m-0" data-testid="server-other">
              {SERVER_WORDS.otherRuns(otherName)}
            </p>
          )}
          {own && status?.message != null && (
            <p className="m-0" data-testid="server-message">
              {status.message}
            </p>
          )}
          {own && status?.java?.ok === false && <JavaLine status={status} />}
          {running && (
            <div className="flex flex-col gap-1" data-testid="server-friends">
              <p className="m-0">{SERVER_WORDS.sameNetwork}</p>
              {status !== null && status.addresses.length > 0 && (
                <div>
                  <Button data-testid="server-copy" onClick={onCopy}>
                    {SERVER_WORDS.copy}
                  </Button>
                </div>
              )}
              <p className="m-0" data-testid="server-same-mods">
                {paper
                  ? PAPER_SERVER_WORDS.noMods(mcVersion)
                  : neoforge
                    ? NEOFORGE_SERVER_WORDS.sameMods
                    : SERVER_WORDS.sameMods}
              </p>
              <p className="m-0" data-testid="server-outside">
                {SERVER_WORDS.outside}
              </p>
            </div>
          )}
          {own && (
            <p className="m-0 text-xs text-muted" data-testid="server-app-open">
              {SERVER_WORDS.appOpen} {SERVER_WORDS.restartHint}
            </p>
          )}
        </section>
      )}

      {busy !== null && view.kind !== 'loading' && (
        <div className="flex flex-col gap-0.5" data-testid="server-progress">
          <p className="m-0 text-sm" role="status">
            {status?.progress ?? busy}
          </p>
          <progress className="w-full" aria-label={busy} />
        </div>
      )}
      {error !== null && (
        <p
          className="m-0 whitespace-pre-line text-sm text-error"
          role="alert"
          data-testid="server-error"
        >
          {error}
        </p>
      )}
      {note !== null && (
        <p className="m-0 text-sm" data-testid="server-note">
          {note}
        </p>
      )}

      {view.kind !== 'loading' && view.kind !== 'failed' && (
        <MoreOptions storageKey="server-panel">
          <ServerDetails
            plan={neoforge ? null : plan}
            neoforge={neoforge ? { name: neoforgeName, mcVersion } : null}
            status={status}
            paper={
              paper && built.current?.plugin != null
                ? {
                    name: paperName,
                    mcVersion,
                    build: paperFacts?.minBuild ?? null,
                    fileName: built.current.plugin.fileName,
                  }
                : null
            }
          />
        </MoreOptions>
      )}
      {view.kind === 'panel' && own && (
        <MoreOptions storageKey="server-log" label={SERVER_WORDS.logLabel} autoOpen={false}>
          <pre
            className="m-0 max-h-48 overflow-auto whitespace-pre-wrap rounded border border-border bg-bg p-2 font-mono text-xs [overflow-wrap:anywhere]"
            role="log"
            aria-label={SERVER_WORDS.logLabel}
            data-testid="server-log"
          >
            {log.length === 0 ? SERVER_WORDS.logEmpty : log.join('\n')}
          </pre>
        </MoreOptions>
      )}

      <div className="flex flex-wrap gap-1.5" data-testid="server-buttons">
        {view.kind === 'offer' && plan !== null && (
          <Button
            className={PRIMARY}
            data-testid="server-make"
            data-primary
            disabled={busy !== null}
            onClick={onMake}
          >
            {error !== null
              ? SERVER_WORDS.tryAgain
              : paper
                ? PAPER_SERVER_WORDS.make
                : neoforge
                  ? NEOFORGE_SERVER_WORDS.make
                  : makeLabel(plan)}
          </Button>
        )}
        {view.kind === 'eula' && (
          <Button
            className={PRIMARY}
            data-testid="server-start"
            data-primary
            disabled={busy !== null || !ticked || status?.java?.ok === false}
            onClick={onStartFirst}
          >
            {SERVER_WORDS.start}
          </Button>
        )}
        {view.kind === 'panel' && running && (
          <Button
            className={PRIMARY}
            data-testid="server-join"
            data-primary
            title={paper ? PAPER_SERVER_WORDS.joinHint : SERVER_WORDS.joinHint}
            disabled={busy !== null}
            onClick={onJoin}
          >
            {SERVER_WORDS.join}
          </Button>
        )}
        {view.kind === 'panel' && canStart && (
          <Button
            className={PRIMARY}
            data-testid="server-start"
            data-primary
            disabled={busy !== null}
            onClick={onStart}
          >
            {SERVER_WORDS.start}
          </Button>
        )}
        {view.kind === 'panel' && running && (
          <Button data-testid="server-restart" disabled={busy !== null} onClick={onRestart}>
            {SERVER_WORDS.restart}
          </Button>
        )}
        {view.kind === 'panel' && live && status?.state !== 'stopping' && (
          <Button data-testid="server-stop" disabled={busy !== null} onClick={onStop}>
            {SERVER_WORDS.stop}
          </Button>
        )}
        <Button data-testid="server-close" onClick={close}>
          {view.kind === 'offer' ? SERVER_WORDS.cancel : SERVER_WORDS.close}
        </Button>
      </div>
    </Shell>
  );
}

const PRIMARY = 'border-accent font-medium';

/** The project's facts in a request: the server always carries the mod (see the notes). */
function factsOf(mod: Built): InstanceProjectFacts {
  return { namespace: mod.namespace, modId: mod.modId, playsWithoutMods: false };
}

/** The dialog around the panel; the primary button takes the focus as it opens. */
function Shell(props: {
  onClose(): void;
  content: RefObject<HTMLDivElement | null>;
  busy?: boolean;
  view?: View['kind'];
  children: ReactNode;
}) {
  return (
    <DialogRoot
      open
      onOpenChange={(open) => {
        if (!open) props.onClose();
      }}
    >
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-50 bg-black/40" />
        <DialogContent
          aria-describedby={undefined}
          data-testid="server-dialog"
          data-view={props.view ?? 'unavailable'}
          aria-busy={props.busy === true}
          ref={props.content}
          onOpenAutoFocus={(event) => {
            const primary =
              props.content.current?.querySelector<HTMLElement>('[data-primary]') ??
              props.content.current?.querySelector<HTMLElement>('[data-testid="server-close"]');
            if (primary != null) {
              event.preventDefault();
              primary.focus();
            }
          }}
          className="fixed top-1/2 left-1/2 z-50 flex max-h-[90vh] w-[min(94vw,560px)] -translate-x-1/2 -translate-y-1/2 flex-col gap-2 overflow-y-auto overflow-x-hidden rounded-md border border-border bg-panel p-4 text-text shadow-lg"
        >
          <Dialog.Title className="m-0 text-base font-semibold">{SERVER_WORDS.title}</Dialog.Title>
          {props.children}
        </DialogContent>
      </Dialog.Portal>
    </DialogRoot>
  );
}
