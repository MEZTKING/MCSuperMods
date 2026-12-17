/**
 * The toolbar's door in a Bedrock or Both project (ADR 0160 D5 and its amendment; B1434):
 * **Export for Bedrock…** first, then on Windows **Test in Bedrock**: the add-on gathered as
 * Export for Bedrock gathers it, sent to main, which writes its two packs into Bedrock's
 * development folders and opens Bedrock. Its menu has **Reload** (the packs written again, with
 * "Leave the world and open it again in Bedrock" and "If it does not change, close Bedrock and
 * open it again") and **Put it in a Bedrock world…** (the computer's worlds by name; main writes
 * the packs and switches them on in the closed world after a backup of its lists). The first
 * time on a computer, the answer says how to switch the packs on in a world. On Mac and Linux
 * the door is **Export for Bedrock…** alone, its line "The add-on opens on any device where
 * Bedrock can import it."
 *
 * The add-on record main returns is written to the mod's settings as one undo step when it is
 * new (the first test), then saved when nothing else was waiting, as the export dialog does.
 *
 * A lazy chunk of its own, handed to the toolbar through the Bedrock surfaces (`door.tsx`): a
 * Java project's first paint carries none of it. Plain buttons and a menu of its own (no tooltip
 * or menu library, no icons), so no first-paint module is split out for it.
 *
 * In a mod made for Bedrock alone, File > **Play** and the game commands' **Play** and **Reload**
 * reach the door through `runs` (ADR 0163 D7): on Windows they run Test in Bedrock and its
 * Reload, elsewhere they say why.
 *
 * @packageDocumentation
 */

import type { Json, Project } from '@msm/plugin-api';
import { Dialog } from 'radix-ui';
import { type ReactNode, useCallback, useEffect, useRef, useState } from 'react';
import type {
  BedrockDevFailure,
  BedrockDevPlatform,
  BedrockDevStatus,
  BedrockDevWorld,
  BedrockDevWritten,
} from '../../../../shared/bedrock-dev';
import {
  BEDROCK_EXPORT_RECORD_SETTING,
  type BedrockExportPlatform,
  type BedrockExportRequest,
} from '../../../../shared/bedrock-export';
import { type BedrockPlanSession, planSource } from '../../bedrock-project/plan-store';
import type { BedrockRuns } from '../../bedrock-project/start';
import { gatherRequest } from '../bedrock-export/gather';
import { Button, primaryButtonClass } from '../ui/Button';
import { DialogContent, DialogRoot } from '../ui/DialogContent';
import { bedrockDoorOf, TEST_IN_BEDROCK_WORDS as WORDS } from './test-in-bedrock-words';

/** What the door reads and writes of the window's session (structurally). */
export interface TestInBedrockSession extends BedrockPlanSession {
  applyChangeset(
    items: readonly never[],
    label: string,
    options: { settings: Record<string, Json> },
  ): Promise<unknown>;
  save(): Promise<unknown>;
}

/** Props of {@link TestInBedrock}. */
export interface TestInBedrockProps {
  readonly session: TestInBedrockSession;
  /** Opens Export for Bedrock… (the window's own dialog). */
  onExport(): void;
  /** The `bedrockDev` channels; the window's by default. */
  readonly platform?: BedrockDevPlatform | undefined;
  /** The `bedrockExport` channels the add-on is gathered with; the window's by default. */
  readonly exportPlatform?: BedrockExportPlatform | undefined;
  /**
   * Filled while mounted (ADR 0163 D7): `run` on Windows, else `why`, so the window's Play and
   * Reload in a mod made for Bedrock alone go here.
   */
  readonly runs?: BedrockRuns | undefined;
}

/** What the result dialog shows. */
type Shown =
  | { kind: 'none' }
  | { kind: 'working' }
  | { kind: 'failed'; message: string }
  | { kind: 'tested'; answer: BedrockDevWritten }
  | { kind: 'reloaded'; answer: BedrockDevWritten }
  | {
      kind: 'worlds';
      worlds: BedrockDevWorld[] | null;
      chosen: string | null;
      error: string | null;
    }
  | { kind: 'put'; answer: BedrockDevWritten; world: string; lists: string[]; notice?: string };

const windowMsm = (): { bedrockDev?: BedrockDevPlatform; bedrockExport?: BedrockExportPlatform } =>
  (
    globalThis as {
      msm?: { bedrockDev?: BedrockDevPlatform; bedrockExport?: BedrockExportPlatform };
    }
  ).msm ?? {};

const menuItemClass =
  'flex cursor-pointer flex-col items-start rounded px-2 py-1 text-left text-sm select-none ' +
  'hover:enabled:bg-bg hover:enabled:text-text disabled:cursor-default disabled:text-muted';

function messageOf(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

/** Whether a record differs from the one the mod keeps. */
function newRecord(project: Project, record: Json): boolean {
  return JSON.stringify(project.settings[BEDROCK_EXPORT_RECORD_SETTING]) !== JSON.stringify(record);
}

export function TestInBedrock(props: TestInBedrockProps) {
  const platform = props.platform ?? windowMsm().bedrockDev;
  const [status, setStatus] = useState<BedrockDevStatus | null>(null);
  const [shown, setShown] = useState<Shown>({ kind: 'none' });
  const latest = useRef(props);
  latest.current = props;
  const [menuOpen, setMenuOpen] = useState(false);

  useEffect(() => {
    if (platform === undefined) return;
    let live = true;
    platform.status().then(
      (answer) => {
        if (live) setStatus(answer);
      },
      () => {
        if (live)
          setStatus({
            windows: false,
            folder: { kind: 'none', game: null, folder: null, message: '' },
          });
      },
    );
    return () => {
      live = false;
    };
  }, [platform]);

  /** The add-on's request, gathered as Export for Bedrock gathers it. */
  const gather = useCallback(async (): Promise<BedrockExportRequest> => {
    const { session } = latest.current;
    const exportPlatform = latest.current.exportPlatform ?? windowMsm().bedrockExport;
    const project = session.snapshot.project;
    if (project === null || exportPlatform === undefined) throw new Error('Open a mod first.');
    return gatherRequest(planSource(project, session), exportPlatform, {
      output: 'folders',
      newUuids: false,
    });
  }, []);

  /** Keeps a new record in the mod's settings (one undo step), saved when nothing else waited. */
  const keepRecord = useCallback(async (record: Json): Promise<void> => {
    const { session } = latest.current;
    const project = session.snapshot.project;
    if (project === null || !newRecord(project, record)) return;
    const clean = !session.snapshot.dirty;
    await session.applyChangeset([], WORDS.recordLabel, {
      settings: { [BEDROCK_EXPORT_RECORD_SETTING]: record },
    });
    if (clean) await session.save().catch(() => {});
  }, []);

  const run = useCallback(
    async (how: 'test' | 'reload') => {
      if (platform === undefined) return;
      setShown({ kind: 'working' });
      try {
        const answer = await platform[how](await gather());
        if (!answer.ok) {
          setShown({ kind: 'failed', message: answer.message });
          return;
        }
        await keepRecord(answer.recordJson);
        setShown({ kind: how === 'test' ? 'tested' : 'reloaded', answer });
      } catch (error) {
        setShown({ kind: 'failed', message: messageOf(error) });
      }
    },
    [platform, gather, keepRecord],
  );

  const listWorlds = useCallback(async () => {
    if (platform === undefined) return;
    setShown({ kind: 'worlds', worlds: null, chosen: null, error: null });
    const answer = await platform.worlds().catch(
      (error: unknown): BedrockDevFailure => ({
        ok: false,
        code: 'failed',
        message: messageOf(error),
      }),
    );
    setShown(
      answer.ok
        ? {
            kind: 'worlds',
            worlds: answer.worlds,
            chosen: answer.worlds[0]?.id ?? null,
            error: null,
          }
        : { kind: 'failed', message: answer.message },
    );
  }, [platform]);

  const putIn = useCallback(
    async (worldId: string, worlds: BedrockDevWorld[]) => {
      if (platform === undefined) return;
      setShown({ kind: 'working' });
      try {
        const answer = await platform.putInWorld({ ...(await gather()), worldId });
        if (!answer.ok) {
          setShown({ kind: 'worlds', worlds, chosen: worldId, error: answer.message });
          return;
        }
        await keepRecord(answer.recordJson);
        setShown({
          kind: 'put',
          answer,
          world: answer.world,
          lists: answer.lists,
          ...(answer.notice === undefined ? {} : { notice: answer.notice }),
        });
      } catch (error) {
        setShown({ kind: 'worlds', worlds, chosen: worldId, error: messageOf(error) });
      }
    },
    [platform, gather, keepRecord],
  );

  const door = platform === undefined ? 'export' : bedrockDoorOf(status);
  const busy = shown.kind === 'working';

  // The window's Play and Reload in a mod made for Bedrock alone (ADR 0163 D7).
  const runs = props.runs;
  useEffect(() => {
    if (runs === undefined || door === 'checking') return;
    if (door === 'test') {
      runs.run = (how) => {
        if (!busy) void run(how);
      };
      runs.why = undefined;
    } else {
      runs.run = undefined;
      runs.why = WORDS.notWindows;
    }
    return () => {
      runs.run = undefined;
      runs.why = undefined;
    };
  }, [runs, door, busy, run]);

  if (door === 'checking') return null;
  const exportButton = (
    <Button
      data-testid="bedrock-door-export"
      title={door === 'export' ? WORDS.exportTip : WORDS.exportTipWindows}
      onClick={props.onExport}
    >
      {WORDS.export}
    </Button>
  );
  if (door === 'export') return exportButton;
  const choose = (action: () => void) => () => {
    setMenuOpen(false);
    action();
  };
  return (
    <div
      className="relative inline-flex shrink-0 items-center gap-1.5"
      data-testid="bedrock-door"
      role="toolbar"
      aria-label={WORDS.test}
      onKeyDown={(event) => {
        if (event.key === 'Escape' && menuOpen) {
          event.preventDefault();
          setMenuOpen(false);
        }
      }}
      onBlur={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget as Node | null)) setMenuOpen(false);
      }}
    >
      {exportButton}
      <Button
        data-testid="bedrock-door-test"
        title={WORDS.testTip}
        disabled={busy}
        aria-busy={busy}
        onClick={() => void run('test')}
      >
        {WORDS.test}
      </Button>
      <Button
        data-testid="bedrock-door-menu"
        title={WORDS.menu}
        aria-label={WORDS.menu}
        aria-haspopup="menu"
        aria-expanded={menuOpen}
        onClick={() => setMenuOpen((open) => !open)}
      >
        <span aria-hidden>▾</span>
      </Button>
      {menuOpen && (
        <div
          role="menu"
          aria-label={WORDS.menu}
          className="absolute top-full left-0 z-50 mt-1 flex min-w-56 flex-col gap-0.5 rounded-md border border-border bg-panel p-1 text-text shadow-lg"
        >
          <MenuItem
            testId="bedrock-door-reload"
            disabled={busy}
            onSelect={choose(() => void run('reload'))}
            note={WORDS.reloadTip}
          >
            {WORDS.reload}
          </MenuItem>
          <MenuItem
            testId="bedrock-door-put-in-world"
            disabled={busy}
            onSelect={choose(() => void listWorlds())}
          >
            {WORDS.putInWorld}
          </MenuItem>
        </div>
      )}
      {shown.kind !== 'none' && (
        <TestDialog
          shown={shown}
          onClose={() => setShown({ kind: 'none' })}
          onChoose={(id) =>
            setShown((current) =>
              current.kind === 'worlds' ? { ...current, chosen: id } : current,
            )
          }
          onPut={(id, worlds) => void putIn(id, worlds)}
          onPutInWorld={() => void listWorlds()}
        />
      )}
    </div>
  );
}

/** One entry of the door's menu. */
function MenuItem(props: {
  testId: string;
  disabled?: boolean;
  note?: string;
  onSelect(): void;
  children: ReactNode;
}) {
  return (
    <button
      type="button"
      role="menuitem"
      data-testid={props.testId}
      disabled={props.disabled === true}
      className={menuItemClass}
      onClick={props.onSelect}
    >
      <span>{props.children}</span>
      {props.note !== undefined && <span className="text-xs text-muted">{props.note}</span>}
    </button>
  );
}

/** The packs written, by role and folder name. */
function Packs({ answer }: { answer: BedrockDevWritten }) {
  return (
    <ul className="flex flex-col gap-0.5 text-sm" data-testid="bedrock-test-packs">
      {answer.packs.map((pack) => (
        <li key={pack.role}>
          {pack.role === 'behaviour' ? WORDS.behaviour : WORDS.resources}: {pack.name}
        </li>
      ))}
    </ul>
  );
}

/** The lines every written answer ends with: the first time's words and what Bedrock leaves out. */
function After({ answer }: { answer: BedrockDevWritten }) {
  const count = answer.problems.filter((problem) => problem.severity !== 'info').length;
  return (
    <>
      {answer.firstTime && (
        <section className="flex flex-col gap-1" data-testid="bedrock-test-first-time">
          <h3 className="m-0 text-sm font-semibold">{WORDS.firstTimeHeading}</h3>
          {WORDS.firstTime.map((line) => (
            <p key={line} className="m-0 text-sm">
              {line}
            </p>
          ))}
        </section>
      )}
      {count > 0 && <p className="m-0 text-sm text-muted">{WORDS.problems(count)}</p>}
    </>
  );
}

function TestDialog(props: {
  shown: Exclude<Shown, { kind: 'none' }>;
  onClose(): void;
  onChoose(id: string): void;
  onPut(id: string, worlds: BedrockDevWorld[]): void;
  onPutInWorld(): void;
}) {
  const { shown } = props;
  const title = shown.kind === 'worlds' || shown.kind === 'put' ? WORDS.worldTitle : WORDS.test;
  let body: ReactNode;
  let action: ReactNode = null;
  if (shown.kind === 'working') {
    body = (
      <p className="m-0 text-sm" role="status">
        {WORDS.working}
      </p>
    );
  } else if (shown.kind === 'failed') {
    body = (
      <p className="m-0 text-sm text-error" role="alert" data-testid="bedrock-test-failed">
        {shown.message}
      </p>
    );
  } else if (shown.kind === 'tested') {
    body = (
      <>
        <p className="m-0 text-sm" data-testid="bedrock-test-done">
          {shown.answer.opened ? WORDS.opened : WORDS.notOpened}
        </p>
        <Packs answer={shown.answer} />
        <After answer={shown.answer} />
      </>
    );
    action = (
      <Button data-testid="bedrock-test-put-in-world" onClick={props.onPutInWorld}>
        {WORDS.putInWorld}
      </Button>
    );
  } else if (shown.kind === 'reloaded') {
    body = (
      <>
        <p className="m-0 text-sm" data-testid="bedrock-test-reloaded">
          {WORDS.written}
        </p>
        {WORDS.reloadWords.map((line) => (
          <p key={line} className="m-0 text-sm font-semibold">
            {line}
          </p>
        ))}
        <After answer={shown.answer} />
      </>
    );
  } else if (shown.kind === 'put') {
    body = (
      <>
        <p className="m-0 text-sm" data-testid="bedrock-test-put-done">
          {shown.lists.length === 0 ? WORDS.alreadyOn(shown.world) : WORDS.putDone(shown.world)}
        </p>
        {shown.notice !== undefined && <p className="m-0 text-sm text-warning">{shown.notice}</p>}
        <Packs answer={shown.answer} />
        <After answer={shown.answer} />
      </>
    );
  } else {
    const { worlds, chosen } = shown;
    body = (
      <>
        <p className="m-0 text-sm">{WORDS.worldIntro}</p>
        {worlds === null ? (
          <p className="m-0 text-sm text-muted" role="status">
            {WORDS.worldsLoading}
          </p>
        ) : worlds.length === 0 ? (
          <p className="m-0 text-sm" data-testid="bedrock-test-no-worlds">
            {WORDS.noWorlds}
          </p>
        ) : (
          <fieldset className="flex flex-col gap-1" data-testid="bedrock-test-worlds">
            <legend className="sr-only">{WORDS.worldTitle}</legend>
            {worlds.map((world) => (
              <label key={world.id} className="flex items-center gap-2 text-sm">
                <input
                  type="radio"
                  name="bedrock-world"
                  data-testid={`bedrock-test-world-${world.id}`}
                  checked={chosen === world.id}
                  onChange={() => props.onChoose(world.id)}
                />
                <span>
                  {world.name}
                  {world.game === 'preview' ? ` ${WORDS.preview}` : ''}
                </span>
              </label>
            ))}
          </fieldset>
        )}
        {shown.error !== null && (
          <p className="m-0 text-sm text-error" role="alert" data-testid="bedrock-test-world-error">
            {shown.error}
          </p>
        )}
      </>
    );
    if (worlds !== null && worlds.length > 0 && chosen !== null) {
      action = (
        <button
          type="button"
          className={primaryButtonClass}
          data-testid="bedrock-test-put-in"
          onClick={() => props.onPut(chosen, worlds)}
        >
          {WORDS.putIn}
        </button>
      );
    }
  }
  return (
    <DialogRoot
      open
      onOpenChange={(open) => {
        if (!open) props.onClose();
      }}
    >
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-40 bg-black/40" />
        <DialogContent
          aria-describedby={undefined}
          data-testid="bedrock-test-dialog"
          size="small"
          className="fixed top-1/2 left-1/2 z-50 flex -translate-x-1/2 -translate-y-1/2 flex-col gap-2 overflow-auto rounded-md border border-border bg-panel p-4 text-text shadow-lg"
        >
          <Dialog.Title className="m-0 text-base font-semibold">{title}</Dialog.Title>
          {body}
          <div className="mt-2 flex gap-1.5">
            {action}
            <Dialog.Close asChild>
              <Button data-testid="bedrock-test-close">{WORDS.close}</Button>
            </Dialog.Close>
          </div>
        </DialogContent>
      </Dialog.Portal>
    </DialogRoot>
  );
}
