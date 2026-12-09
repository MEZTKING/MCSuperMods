/**
 * **Export as a Paper plugin…** (ADR 0134; B788): the card **What your server gets**, shown
 * before anything is written, then **Export…**, which the host runs (the session's
 * `exportPaperPlugin`, which asks where to save the jar). The card lists the commands, the extras
 * that will act, **Your rules** (each enabled rule with how it runs on the server, the counts and
 * the limits they meet; ADR 0144 D10), what stays as the data pack does it, the warnings and,
 * when the mod cannot be a plugin, the refusal list; then where the file goes and the limit about
 * world types.
 *
 * The card is the export's live view (ADR 0119 D1): it reads the exporter's own check
 * ({@link PaperPluginPreview}) and checks again after each edit while the dialog is open. A
 * Minecraft without Paper (a test version) shows the plain reason and no button.
 *
 * Loaded on demand (a lazy chunk, `import()` from a click), like the Paper exporter it reaches.
 *
 * @packageDocumentation
 */

import type { Project } from '@msm/core';
import { Dialog } from 'radix-ui';
import { type ReactNode, useEffect, useRef, useState } from 'react';
import type { PaperPluginPreview } from '../session/project-session';
import { PAPER_WORDS, type PaperCard, paperCard } from './export-paper-model';
import { Button, primaryButtonClass } from './ui/Button';
import { DialogContent, DialogRoot } from './ui/DialogContent';

/** How long the card waits after an edit before it checks again, in milliseconds. */
export const PAPER_CARD_DEBOUNCE_MS = 300;

export interface ExportPaperDialogProps {
  /** The open mod: the card checks again when it changes. */
  readonly project: Project | null;
  /** The exporter's check of the open mod (the session's `paperPluginPreview`). */
  preview(): Promise<PaperPluginPreview>;
  /** Runs the export (the host closes the dialog first). */
  onExport(): void;
  onClose(): void;
}

type CardState =
  | { readonly kind: 'checking' }
  | { readonly kind: 'failed' }
  | { readonly kind: 'ready'; readonly card: PaperCard };

/** The card **What your server gets**, following the mod. */
export function usePaperCard(
  project: Project | null,
  preview: () => Promise<PaperPluginPreview>,
): CardState {
  const [state, setState] = useState<CardState>({ kind: 'checking' });
  // The host's check reads the session; the card follows the mod, checked at once the first time.
  const check = useRef(preview);
  check.current = preview;
  const first = useRef(true);
  useEffect(() => {
    let live = true;
    const wait = first.current || project === null ? 0 : PAPER_CARD_DEBOUNCE_MS;
    first.current = false;
    const timer = setTimeout(() => {
      check.current().then(
        (answer) => {
          if (live) setState({ kind: 'ready', card: paperCard(answer, project) });
        },
        () => {
          if (live) setState({ kind: 'failed' });
        },
      );
    }, wait);
    return () => {
      live = false;
      clearTimeout(timer);
    };
  }, [project]);
  return state;
}

function List(props: { items: readonly string[]; testId: string }) {
  return (
    <ul className="list-disc pl-5 text-sm" data-testid={props.testId}>
      {props.items.map((item) => (
        <li key={item}>{item}</li>
      ))}
    </ul>
  );
}

function Part(props: { heading: string; children: ReactNode; testId: string }) {
  return (
    <div className="flex flex-col gap-0.5" data-testid={props.testId}>
      <h4 className="font-medium text-sm">{props.heading}</h4>
      {props.children}
    </div>
  );
}

/** The card itself, for a worked-out {@link PaperCard}. */
export function PaperCardView(props: { card: PaperCard }) {
  const { card } = props;
  if (card.noPaper !== null) {
    return (
      <p className="text-sm" data-testid="paper-card-no-paper">
        {card.noPaper}
      </p>
    );
  }
  return (
    <div className="flex flex-col gap-2">
      {!card.ok && (
        <Part heading={PAPER_WORDS.refusedHeading} testId="paper-card-refusals">
          <List items={card.refusals} testId="paper-card-refusal-list" />
          <p className="text-muted text-xs">{PAPER_WORDS.refusedEnd}</p>
        </Part>
      )}
      <Part heading={PAPER_WORDS.commandsHeading} testId="paper-card-commands">
        {card.commands.length === 0 ? (
          <p className="text-muted text-sm">{PAPER_WORDS.noCommands}</p>
        ) : (
          <List items={card.commands} testId="paper-card-command-list" />
        )}
      </Part>
      <Part heading={PAPER_WORDS.extrasHeading} testId="paper-card-extras">
        {card.extras.length === 0 ? (
          <p className="text-muted text-sm">{PAPER_WORDS.noExtras}</p>
        ) : (
          <List items={card.extras} testId="paper-card-extra-list" />
        )}
      </Part>
      {card.rulesCount !== null && (
        <Part heading={PAPER_WORDS.rulesHeading} testId="paper-card-rules">
          <p className="text-sm" data-testid="paper-card-rules-count">
            {card.rulesCount}
          </p>
          <ul className="list-disc pl-5 text-sm" data-testid="paper-card-rule-list">
            {card.rules.map((rule, index) => (
              // Two rules may read the same; their place in the list tells them apart.
              <li key={index} data-runs={rule.runs}>
                {rule.sentence}{' '}
                <span className={rule.runs ? 'text-muted' : 'text-warning'}>{rule.state}</span>
              </li>
            ))}
          </ul>
          {card.ruleLimits.map((limit) => (
            <p key={limit} className="text-muted text-xs" data-testid="paper-card-rule-limit">
              {limit}
            </p>
          ))}
        </Part>
      )}
      <Part heading={PAPER_WORDS.dataPackHeading} testId="paper-card-data-pack">
        <p className="text-sm">{card.dataPack}</p>
      </Part>
      {card.warnings.length > 0 && (
        <Part heading={PAPER_WORDS.warningsHeading} testId="paper-card-warnings">
          <List items={card.warnings} testId="paper-card-warning-list" />
        </Part>
      )}
      {card.ok && (
        <p className="text-sm" data-testid="paper-card-where">
          {PAPER_WORDS.whereItGoes} <span className="text-muted">({card.fileName})</span>
        </p>
      )}
      <p className="text-muted text-xs" data-testid="paper-card-world-types">
        {PAPER_WORDS.worldTypes}
      </p>
    </div>
  );
}

/** The dialog; see the module comment. */
export default function ExportPaperDialog(props: ExportPaperDialogProps) {
  const state = usePaperCard(props.project, props.preview);
  const canExport = state.kind === 'ready' && state.card.ok;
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
          data-testid="paper-dialog"
          size="medium"
          className="fixed top-1/2 left-1/2 z-50 flex -translate-x-1/2 -translate-y-1/2 flex-col gap-2 overflow-auto rounded-md border border-border bg-panel p-4 text-text shadow-lg"
        >
          <Dialog.Title className="font-semibold text-base">{PAPER_WORDS.title}</Dialog.Title>
          <p className="text-sm" data-testid="paper-dialog-intro">
            {PAPER_WORDS.intro}
          </p>
          <section
            aria-label={PAPER_WORDS.card}
            className="flex flex-col gap-2 rounded border border-border p-3"
            data-testid="paper-card"
            data-state={state.kind}
          >
            <h3 className="font-semibold text-sm">{PAPER_WORDS.card}</h3>
            {state.kind === 'checking' && (
              <p className="text-muted text-sm" role="status">
                {PAPER_WORDS.checking}
              </p>
            )}
            {state.kind === 'failed' && (
              <p className="text-error text-sm" role="alert">
                {PAPER_WORDS.failed}
              </p>
            )}
            {state.kind === 'ready' && <PaperCardView card={state.card} />}
          </section>
          <div className="mt-1 flex gap-2">
            {canExport && (
              <button
                type="button"
                className={primaryButtonClass}
                data-testid="paper-dialog-export"
                onClick={props.onExport}
              >
                {PAPER_WORDS.export}
              </button>
            )}
            <Dialog.Close asChild>
              <Button data-testid="paper-dialog-close">{canExport ? 'Cancel' : 'Close'}</Button>
            </Dialog.Close>
          </div>
        </DialogContent>
      </Dialog.Portal>
    </DialogRoot>
  );
}
