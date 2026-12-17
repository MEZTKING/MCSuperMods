/**
 * **Join a mod…** (ADR 0162 D3; brief B1481): the guest's name and the invite code pasted, the
 * answer code to send back with **Copy**, "Connecting…", the same three words as the host's
 * screen, the mod coming to this computer, and once joined **Leave**, **Try again** after a
 * dropped link (a change the host did not keep is told at its field, B1482).
 *
 * @packageDocumentation
 */

import { Button } from '../ui/Button';
import { CheckWords } from './CheckWords';
import type { TogetherView } from './controller';
import { CodeBox, NameField, PasteBox } from './InviteDialog';
import { TOGETHER_WORDS } from './words';

/** What the join view can do. */
export interface JoinActions {
  onName(name: string): void;
  onJoin(code: string): void;
  onTryAgain(): void;
  onLeave(): void;
}

/** The guest's side, by its stage. */
export function JoinDialog({
  view,
  actions,
  copy,
}: {
  view: TogetherView;
  actions: JoinActions;
  copy?: (text: string) => Promise<void>;
}) {
  const host = view.hostName;
  if (view.role !== 'guest') {
    return (
      <section className="flex flex-col gap-2" aria-label={TOGETHER_WORDS.joinTitle}>
        <NameField name={view.name} onName={actions.onName} testId="together-join-name" />
        <PasteBox
          label={TOGETHER_WORDS.pasteInvite}
          action={TOGETHER_WORDS.makeAnswer}
          busy={view.busy}
          testId="together-join-code"
          onSubmit={actions.onJoin}
        />
      </section>
    );
  }
  switch (view.stage) {
    case 'linking':
      return (
        <section className="flex flex-col gap-2" aria-label={TOGETHER_WORDS.joinTitle}>
          {view.answerCode !== null && (
            <CodeBox
              label={TOGETHER_WORDS.answerCode}
              code={view.answerCode}
              hint={TOGETHER_WORDS.answerBack(host)}
              testId="together-answer-code"
              {...(copy === undefined ? {} : { copy })}
            />
          )}
          <p className="m-0 text-muted text-sm" data-testid="together-join-connecting">
            {TOGETHER_WORDS.connecting}
          </p>
        </section>
      );
    case 'waiting':
      return (
        <section className="flex flex-col gap-2" aria-label={TOGETHER_WORDS.joinTitle}>
          <p className="m-0 text-sm">{TOGETHER_WORDS.checkThese(host)}</p>
          {view.words !== null && <CheckWords words={view.words} testId="together-join-words" />}
        </section>
      );
    case 'joining': {
      const progress = view.progress;
      return (
        <section className="flex flex-col gap-2" aria-label={TOGETHER_WORDS.joinTitle}>
          <p className="m-0 text-sm" data-testid="together-join-joining">
            {TOGETHER_WORDS.joining(host)}
          </p>
          {progress !== null && progress.total > 0 && (
            <progress
              className="w-full"
              max={progress.total}
              value={progress.done}
              aria-label={TOGETHER_WORDS.joining(host)}
            />
          )}
        </section>
      );
    }
    case 'joined':
    case 'dropped':
      return (
        <section className="flex flex-col gap-2" aria-label={TOGETHER_WORDS.joinTitle}>
          {view.stage === 'dropped' && (
            <div className="flex flex-wrap items-center gap-2" data-testid="together-dropped">
              <p className="m-0 text-sm">{TOGETHER_WORDS.dropped(host)}</p>
              <Button data-testid="together-try-again" onClick={actions.onTryAgain}>
                {TOGETHER_WORDS.tryAgain}
              </Button>
            </div>
          )}
          {view.can === 'look' && (
            <p className="m-0 text-muted text-sm" data-testid="together-look-only">
              {TOGETHER_WORDS.onlyLook}
            </p>
          )}
          {view.saved !== null && (
            <p className="m-0 text-muted text-xs" data-testid="together-saved">
              {view.saved}
            </p>
          )}
          <Button className="self-start" data-testid="together-leave" onClick={actions.onLeave}>
            {TOGETHER_WORDS.leave}
          </Button>
        </section>
      );
    default:
      return null;
  }
}
