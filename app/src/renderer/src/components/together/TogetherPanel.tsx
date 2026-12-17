/**
 * **Working together**'s panel (ADR 0162 D1, D3, D7; brief B1481), opened by **Work together…**
 * (File, the toolbar's button, the palette) and **Join a mod…**. The host invites, pastes the
 * answer, reads the three words and lets each guest in with **Can change things** or **Can only
 * look**, sends them out, allows a guest's big change and stops sharing; a guest pastes the
 * invite, sends back the answer, reads the same words, joins and leaves. **Who is here** shows
 * everyone and what they have open; the ended notice offers **Keep a copy…**.
 *
 * The whole chunk is lazy (`App.tsx` loads it the first time either door opens) and stays
 * mounted while the window works together, closed or open, so the runners live on.
 *
 * @packageDocumentation
 */

import { Dialog } from 'radix-ui';
import { useEffect, useRef, useState, useSyncExternalStore } from 'react';
import type { PlatformAdapter } from '../../../../shared/platform';
import type { TogetherPlatform } from '../../../../shared/together';
import { Button } from '../ui/Button';
import { DialogContent, DialogRoot } from '../ui/DialogContent';
import { TogetherController, type TogetherDeps, type TogetherSession } from './controller';
import { EndedNotice } from './EndedNotice';
import { GuestRow } from './GuestRow';
import { InviteDialog } from './InviteDialog';
import { JoinDialog } from './JoinDialog';
import { WhoIsHere } from './WhoIsHere';
import { TOGETHER_WORDS } from './words';

/** Props of {@link TogetherPanel}. */
export interface TogetherPanelProps {
  readonly session: TogetherSession;
  /** The window's platform: main's half of working together and the app's version. */
  readonly bridge: Pick<PlatformAdapter, 'app'> & { readonly together?: TogetherPlatform };
  /** Whether the panel is shown (the runners live on while it is closed). */
  readonly open: boolean;
  /** Which door opened it: **Join a mod…** shows the join first. */
  readonly start: 'share' | 'join';
  readonly onOpenChange: (open: boolean) => void;
  /** The status bar's line, or `null` when not working together. */
  readonly onStatus: (line: string | null) => void;
  /** Makes the controller (tests). */
  readonly controller?: TogetherController;
  /** Copies text; the clipboard by default (tests). */
  readonly copy?: (text: string) => Promise<void>;
  /** Overrides for the controller's dependencies (tests). */
  readonly deps?: Partial<TogetherDeps>;
}

/** The panel and, when a guest's session ends, the notice. */
export function TogetherPanel(props: TogetherPanelProps) {
  const made = useRef<TogetherController | null>(null);
  made.current ??=
    props.controller ??
    new TogetherController({
      session: props.session,
      platform: props.bridge.together as TogetherPlatform,
      appVersion: async () => (await props.bridge.app.info()).version,
      ...props.deps,
    });
  const controller = made.current;
  const view = useSyncExternalStore(controller.subscribe, controller.view);
  const [joining, setJoining] = useState(props.start === 'join');
  const { onStatus } = props;

  useEffect(() => {
    void controller.loadName();
  }, [controller]);
  useEffect(() => {
    if (props.open) setJoining(props.start === 'join');
  }, [props.open, props.start]);
  useEffect(() => onStatus(view.status), [onStatus, view.status]);

  const project = props.session.snapshot.project;
  const showJoin = view.role === 'guest' || (view.role === null && joining);
  return (
    <>
      {props.open && (
        <DialogRoot open onOpenChange={props.onOpenChange}>
          <Dialog.Portal>
            <Dialog.Overlay className="fixed inset-0 z-40 bg-black/40" />
            <DialogContent
              aria-describedby={undefined}
              data-testid="together-panel"
              size="medium"
              className="fixed top-1/2 left-1/2 z-50 flex -translate-x-1/2 -translate-y-1/2 flex-col gap-3 overflow-auto rounded-md border border-border bg-panel p-4 text-text shadow-lg"
            >
              <Dialog.Title className="m-0 font-semibold text-base">
                {showJoin && view.role === null ? TOGETHER_WORDS.joinTitle : TOGETHER_WORDS.title}
              </Dialog.Title>
              {view.role === null && <p className="m-0 text-sm">{TOGETHER_WORDS.intro}</p>}
              {view.error !== null && (
                <p className="m-0 text-error text-sm" role="alert" data-testid="together-error">
                  {view.error}
                </p>
              )}
              {showJoin ? (
                <JoinDialog
                  view={view}
                  {...(props.copy === undefined ? {} : { copy: props.copy })}
                  actions={{
                    onName: (name) => controller.setName(name),
                    onJoin: (code) => void controller.join(code),
                    onTryAgain: () => controller.tryAgain(),
                    onLeave: () => void controller.leave(),
                  }}
                />
              ) : (
                <HostSide controller={controller} hasMod={project !== null} copy={props.copy} />
              )}
              {view.presence !== null &&
                (view.role === 'host' || view.stage === 'joined' || view.stage === 'dropped') && (
                  <WhoIsHere store={view.presence} project={project} />
                )}
              {view.lines.length > 0 && (
                <ul
                  className="m-0 flex list-none flex-col gap-0.5 p-0 text-muted text-xs"
                  aria-live="polite"
                  data-testid="together-lines"
                >
                  {view.lines.map((line, index) => (
                    <li key={index}>{line}</li>
                  ))}
                </ul>
              )}
              <div className="flex flex-wrap justify-end gap-1.5">
                {view.role === null && (
                  <Button
                    data-testid={joining ? 'together-show-invite' : 'together-show-join'}
                    onClick={() => setJoining(!joining)}
                  >
                    {joining ? TOGETHER_WORDS.invite : TOGETHER_WORDS.join}
                  </Button>
                )}
                <Dialog.Close asChild>
                  <Button data-testid="together-close">{TOGETHER_WORDS.closePanel}</Button>
                </Dialog.Close>
              </div>
            </DialogContent>
          </Dialog.Portal>
        </DialogRoot>
      )}
      {view.ended !== null && (
        <EndedNotice
          words={view.ended.words}
          host={view.hostName}
          keep={view.ended.keep}
          busy={view.busy}
          error={view.error}
          onKeep={() => void controller.keepCopy()}
          onClose={() => void controller.closeEnded()}
        />
      )}
    </>
  );
}

/** The host's side: the invite, each guest, big changes waiting and **Stop sharing**. */
function HostSide(props: {
  controller: TogetherController;
  hasMod: boolean;
  copy: ((text: string) => Promise<void>) | undefined;
}) {
  const { controller } = props;
  const view = useSyncExternalStore(controller.subscribe, controller.view);
  return (
    <>
      <InviteDialog
        name={view.name}
        invite={view.invite}
        busy={view.busy}
        hasMod={props.hasMod}
        onName={(name) => controller.setName(name)}
        onInvite={() => void controller.invite()}
        onAnswer={(code) => void controller.answer(code)}
        {...(props.copy === undefined ? {} : { copy: props.copy })}
      />
      {view.role === 'host' && (
        <section className="flex flex-col gap-2" aria-label={TOGETHER_WORDS.guests}>
          <h3 className="m-0 font-medium text-sm">{TOGETHER_WORDS.guests}</h3>
          {view.guests.length === 0 ? (
            <p className="m-0 text-muted text-sm">{TOGETHER_WORDS.noGuests}</p>
          ) : (
            <ul className="m-0 flex list-none flex-col gap-3 p-0">
              {view.guests.map((guest) => (
                <GuestRow key={guest.id} guest={guest} actions={controller} />
              ))}
            </ul>
          )}
          {view.asks.map((ask) => (
            <div
              key={`${ask.guest} ${ask.change}`}
              className="flex flex-wrap items-center gap-2 text-sm"
              data-testid="together-big-ask"
            >
              <span>{TOGETHER_WORDS.bigAsk(ask.name, ask.label)}</span>
              <Button data-testid="together-allow" onClick={() => controller.answerBig(ask, true)}>
                {TOGETHER_WORDS.allow}
              </Button>
              <Button
                data-testid="together-refuse"
                onClick={() => controller.answerBig(ask, false)}
              >
                {TOGETHER_WORDS.no}
              </Button>
            </div>
          ))}
          <Button
            className="self-start"
            data-testid="together-stop"
            onClick={() => void controller.stopSharing()}
          >
            {TOGETHER_WORDS.stop}
          </Button>
        </section>
      )}
    </>
  );
}

export default TogetherPanel;
