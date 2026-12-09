/**
 * **Copy a building** (ADR 0145 D1, D3, D5, D7; B1125): one dialog, four source cards, one review
 * step. Its own lazy chunk; the building view is a chunk of its own inside it. Every source asks
 * main's worker through one session ({@link CopyClient}); closing the dialog cancels the running
 * job and forgets the session's copies.
 *
 * @packageDocumentation
 */

import { Dialog } from 'radix-ui';
import { type ComponentType, lazy, Suspense, useEffect, useMemo, useState } from 'react';
import type { CopyBuildingContext, CopyBuildingPlatform } from '../../../shared/copy-building';
import type { ChangeItem } from '../changeset/changeset';
import { Button } from '../components/ui/Button';
import { DialogContent, DialogRoot } from '../components/ui/DialogContent';
import { CopyClient } from './client';
import { ReviewStep } from './review/ReviewStep';
import {
  COPY_A_BUILDING,
  SOURCES,
  type SourceCard,
  type SourceId,
  type SourceResult,
  type SourceStepProps,
} from './sources';

/** Where the dialog starts: a source, with a file it was opened with. */
export interface CopyBuildingStart {
  source: SourceId;
  file?: { name: string; data: Uint8Array };
  notice?: string;
}

export interface CopyBuildingDialogProps {
  platform: CopyBuildingPlatform;
  targetId: string;
  /** The project's own namespace: the building's. */
  namespace: string;
  /** Every element id of the project. */
  ids: readonly string[];
  /** The project's own blocks, for main (B1123's context). */
  context?: CopyBuildingContext;
  start?: CopyBuildingStart;
  /** Applies the items as one undo step (`ProjectSession.applyChangeset`). */
  add(items: ChangeItem[], label: string): Promise<{ applied: string[]; skipped: string[] }>;
  /** The building was added: select it and say so. */
  onAdded(id: string, message: string): void;
  onClose(): void;
}

type Step =
  | { type: 'choose' }
  | { type: 'source'; card: SourceCard }
  | { type: 'review'; card: SourceCard; result: SourceResult };

const steps = new Map<SourceId, ComponentType<SourceStepProps>>();
/** A source's step, made lazy once. */
function stepOf(card: SourceCard): ComponentType<SourceStepProps> | null {
  if (card.load === null) return null;
  let step = steps.get(card.id);
  if (step === undefined) {
    step = lazy(card.load);
    steps.set(card.id, step);
  }
  return step;
}

const cardOf = (id: SourceId) => SOURCES.find((card) => card.id === id) as SourceCard;

export default function CopyBuildingDialog(props: CopyBuildingDialogProps) {
  const client = useMemo(
    () => new CopyClient(props.platform, props.targetId, props.context),
    [props.platform, props.targetId],
  );
  useEffect(() => () => void client.cancel(true).catch(() => {}), [client]);
  const [step, setStep] = useState<Step>(
    props.start === undefined
      ? { type: 'choose' }
      : { type: 'source', card: cardOf(props.start.source) },
  );
  // The file the dialog was opened with is read once: Back from the review step does not read it again.
  const [start, setStart] = useState(props.start);
  const Step = step.type === 'source' ? stepOf(step.card) : null;
  const first = step.type === 'source' && step.card.id === start?.source ? start : undefined;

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
          data-testid="copy-building-dialog"
          size="large"
          className="fixed top-1/2 left-1/2 z-50 flex -translate-x-1/2 -translate-y-1/2 flex-col gap-3 overflow-auto rounded-md border border-border bg-panel p-4 text-text shadow-lg"
        >
          <Dialog.Title className="m-0 font-semibold text-base">
            {step.type === 'choose' ? COPY_A_BUILDING : `${COPY_A_BUILDING}: ${step.card.title}`}
          </Dialog.Title>
          {step.type === 'choose' && (
            <>
              <p className="m-0 text-sm">
                Bring a real build into your mod: see it whole, check what changes and add it in one
                step. Big buildings are split into pieces for you.
              </p>
              <div
                className="grid grid-cols-1 gap-2 sm:grid-cols-2"
                data-testid="copy-building-sources"
              >
                {SOURCES.map((card) => (
                  <button
                    key={card.id}
                    type="button"
                    className="flex flex-col items-start gap-1 rounded border border-border bg-surface p-3 text-left hover:enabled:border-accent disabled:opacity-60"
                    disabled={card.load === null}
                    onClick={() => setStep({ type: 'source', card })}
                    data-testid={`copy-building-source-${card.id}`}
                  >
                    <span className="font-semibold text-sm">{card.title}</span>
                    <span className="text-muted text-sm">{card.sentence}</span>
                    {card.load === null && <span className="text-xs">Coming in this version</span>}
                  </button>
                ))}
              </div>
            </>
          )}
          {step.type === 'source' && Step !== null && (
            <>
              <Suspense fallback={<p className="text-muted text-sm">Opening…</p>}>
                <Step
                  client={client}
                  onCopy={(result) => {
                    setStart(undefined);
                    setStep({ type: 'review', card: step.card, result });
                  }}
                  {...(first?.file === undefined ? {} : { file: first.file })}
                  {...(first?.notice === undefined ? {} : { notice: first.notice })}
                />
              </Suspense>
              <div>
                <Button onClick={() => setStep({ type: 'choose' })}>Back</Button>
              </div>
            </>
          )}
          {step.type === 'review' && (
            <ReviewStep
              key={step.result.copy.id}
              client={client}
              result={step.result}
              namespace={props.namespace}
              ids={props.ids}
              add={props.add}
              onAdded={props.onAdded}
              onBack={() => setStep({ type: 'source', card: step.card })}
            />
          )}
        </DialogContent>
      </Dialog.Portal>
    </DialogRoot>
  );
}
