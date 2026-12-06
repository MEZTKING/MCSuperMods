/**
 * One card of the Redstone showroom (plan brief B907, F5): the contraption's picture (its live
 * clip while it is the one card playing, else its still), its name, its sentence and, for the
 * daylight lamp, "Works differently by place in Minecraft" (F2, RL2); then **See how it works**
 * (the detail) and **Put it in a building** (straight to the picker, so a contraption reaches a
 * building in few clicks, F13).
 *
 * The picture is drawn by {@link ContraptionPicture}: the still is the contraption at rest (its
 * first step's tick, after the build has settled), the clip plays its steps and starts again.
 * It is a button named "Clip: <name>" (a click, Space or Enter plays or pauses it), as a showcase
 * card's is (ADR 0118 D9). The card carries the showcase's `data-showcase-card` attribute, so
 * the gallery finds the card under the pointer with the showcase's own `cardUnder`.
 *
 * Test ids: `redstone-card-<id>`, `redstone-picture-<id>` (`data-live`), `redstone-still-<id>`,
 * `redstone-clip-<id>`, `redstone-place-<id>`, `redstone-see-<id>`, `redstone-put-<id>`.
 *
 * @packageDocumentation
 */

import type { ExampleProject, RedstoneFacts, Target } from '@msm/plugin-api';
import { Pause, Play } from 'lucide-react';
import type { FocusEvent, Ref } from 'react';
import { Button } from '../components/ui/Button';
import { CARD_ATTRIBUTE } from '../showcase/live-clip';
import { ContraptionPicture } from './ContraptionPicture';
import { pictureOf, useContraptionRun, useContraptionTemplate } from './use-contraption';

/** The label of a contraption whose run in Minecraft depends on where it stands (F2). */
export const PLACE_SENSITIVE_LABEL = 'Works differently by place in Minecraft';

/** The sentence under that label. */
export const PLACE_SENSITIVE_SENTENCE =
  'In Minecraft it follows the time of day where it stands, so it may switch at another moment there.';

/** Props of {@link ContraptionCard}. */
export interface ContraptionCardProps {
  readonly example: ExampleProject;
  readonly target: Target;
  /** Whether this card plays its clip now. */
  readonly live: boolean;
  /** Whether the card is labelled {@link PLACE_SENSITIVE_LABEL}. */
  readonly placeSensitive: boolean;
  readonly onTogglePlay: () => void;
  readonly onSee: () => void;
  readonly onPut: () => void;
  readonly onFocusChange?: (inside: boolean) => void;
  readonly cardRef?: Ref<HTMLLIElement>;
}

/** The picture of a card: the still, or the clip while live. */
function CardPicture(props: { example: ExampleProject; target: Target; live: boolean }) {
  const { example, target, live } = props;
  const { contraption, error } = useContraptionTemplate(example, target);
  const { run } = useContraptionRun({
    facts: target.redstone as RedstoneFacts | undefined,
    contraption,
    example,
    playing: live,
    loop: true,
  });
  if (error !== null) {
    return (
      <span className="block p-2 text-muted text-xs">
        This contraption could not be drawn here.
      </span>
    );
  }
  if (run === null)
    return <span aria-hidden className="block size-full animate-pulse bg-border/40" />;
  return (
    <ContraptionPicture
      {...pictureOf(run)}
      numbers={live}
      label=""
      testId={live ? `redstone-clip-${example.id}` : `redstone-still-${example.id}`}
    />
  );
}

/** A card (see the file's comment). */
export function ContraptionCard(props: ContraptionCardProps) {
  const { example, live } = props;
  const onBlur = (event: FocusEvent<HTMLLIElement>): void => {
    const next = event.relatedTarget;
    if (next instanceof Node && event.currentTarget.contains(next)) return;
    props.onFocusChange?.(false);
  };
  const sentence = example.showroom?.sentence ?? example.description;
  return (
    <li
      ref={props.cardRef}
      className="flex w-64 shrink-0 flex-col gap-1.5 rounded-md border border-border bg-panel p-2"
      data-testid={`redstone-card-${example.id}`}
      {...{ [CARD_ATTRIBUTE]: example.id }}
      onFocus={() => props.onFocusChange?.(true)}
      onBlur={onBlur}
    >
      <button
        type="button"
        aria-label={`Clip: ${example.title}`}
        aria-pressed={live}
        className="relative block aspect-video w-full cursor-pointer overflow-hidden rounded border border-border bg-[#20242a] p-0 focus-visible:outline-2 focus-visible:outline-accent"
        data-testid={`redstone-picture-${example.id}`}
        data-live={live}
        onClick={props.onTogglePlay}
      >
        {/* Remounted when the clip starts or stops, so a stopped card shows its still again. */}
        <CardPicture
          key={live ? 'live' : 'still'}
          example={example}
          target={props.target}
          live={live}
        />
        <span className="pointer-events-none absolute top-1 right-1 inline-flex items-center gap-0.5 rounded bg-black/70 px-1 py-0.5 text-[10px] text-white">
          {live ? <Pause aria-hidden size={10} /> : <Play aria-hidden size={10} />}
          {live ? 'Pause' : 'Play'}
        </span>
      </button>
      <h3 className="font-semibold text-sm">{example.title}</h3>
      <p className="text-sm">{sentence}</p>
      {props.placeSensitive && (
        <p
          className="text-warning text-xs"
          data-testid={`redstone-place-${example.id}`}
          title={PLACE_SENSITIVE_SENTENCE}
        >
          {PLACE_SENSITIVE_LABEL}
        </p>
      )}
      <div className="mt-auto flex flex-wrap gap-1.5">
        <Button
          className="border-accent"
          data-testid={`redstone-see-${example.id}`}
          onClick={props.onSee}
        >
          See how it works
        </Button>
        <Button data-testid={`redstone-put-${example.id}`} onClick={props.onPut}>
          Put it in a building
        </Button>
      </div>
    </li>
  );
}
