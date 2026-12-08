/**
 * Home's row **Learn** (ADR 0132 D13; plan brief B911): the Redstone showroom's card first, then
 * the guide's **Your first mod** card. ADR 0143 D5 and D6 (B1059): two horizontal cards filling
 * the page column in two halves (one above the other below 1,000 pixels), each with a 160 by 100
 * picture of what the showroom or the guide makes (`LearnPicture.tsx`, drawn by the host from its
 * library example's still: no icon, no clip, no colour of its own), the words and the action.
 * Presentational: the host opens the showroom and the Welcome dialog.
 *
 * Test ids: `home-learn`, `home-learn-showroom` (the card), `home-learn-showroom-open`,
 * `home-learn-first-mod`, `home-learn-first-mod-open`.
 *
 * @packageDocumentation
 */

import { type ReactNode, useId } from 'react';
import {
  primaryButtonClass,
  rowHeadingClass,
  storeSentenceClass,
  storeTagClass,
} from './card-style';
import { LEARN_PICTURE_HEIGHT, LEARN_PICTURE_WIDTH } from './learn-cards';

/** The row's words. */
export const LEARN_WORDS = {
  heading: 'Learn',
  showroomTag: 'Redstone',
  showroomTitle: 'Redstone showroom',
  showroomSentence:
    'Levers, doors, clocks, logic and traps that run: press their parts, watch the signal, then put one in your building.',
  showroomOpen: 'Open the showroom',
  firstModTag: 'Guide',
  firstModTitle: 'Your first mod',
  firstModSentence:
    'Make your first mod in about fifteen minutes, step by step, without code, and play it in Minecraft.',
  firstModOpen: 'Start the guide',
} as const;

/** The cards' pictures, drawn by the host (`LearnPicture.tsx`, lazy). */
export interface LearnPictures {
  readonly showroom?: ReactNode;
  readonly firstMod?: ReactNode;
}

/** Props of {@link LearnRow}. */
export interface LearnRowProps {
  /** Opens the Redstone showroom. */
  readonly onOpenShowroom: () => void;
  /** Opens **Your first mod** (the Welcome dialog); absent shows only the showroom's card. */
  readonly onFirstMod?: () => void;
  /** The pictures; absent ones keep a plain ground of the same size. */
  readonly pictures?: LearnPictures;
}

/** A Learn card: the picture at its left, the words and the action at its right. */
const learnCardClass =
  'flex min-w-0 items-start gap-3 rounded-card border border-border bg-panel p-3 ' +
  'transition-colors duration-150 hover:border-accent focus-within:border-accent motion-reduce:transition-none';

function LearnCard(props: {
  readonly testId: string;
  readonly tag: string;
  readonly title: string;
  readonly sentence: string;
  readonly action: string;
  readonly picture: ReactNode | undefined;
  readonly onOpen: () => void;
}) {
  return (
    <li className={learnCardClass} data-testid={props.testId}>
      <span
        aria-hidden
        className="block shrink-0 overflow-hidden rounded-control border border-border bg-bg"
        style={{ width: LEARN_PICTURE_WIDTH, height: LEARN_PICTURE_HEIGHT }}
      >
        {props.picture ?? <span className="block size-full bg-border/40" />}
      </span>
      <div className="flex min-w-0 flex-1 flex-col gap-1">
        <span className={storeTagClass}>{props.tag}</span>
        <h3 className="break-words font-semibold text-lg">{props.title}</h3>
        <p className={storeSentenceClass} title={props.sentence}>
          {props.sentence}
        </p>
        <div className="flex flex-wrap gap-2 pt-1">
          <button
            type="button"
            className={primaryButtonClass}
            data-testid={`${props.testId}-open`}
            onClick={props.onOpen}
          >
            {props.action}
          </button>
        </div>
      </div>
    </li>
  );
}

/** The row **Learn**. */
export function LearnRow(props: LearnRowProps) {
  const headingId = useId();
  return (
    <section
      aria-labelledby={headingId}
      className="flex w-full min-w-0 flex-col gap-3"
      data-testid="home-learn"
    >
      <h2 id={headingId} className={rowHeadingClass}>
        {LEARN_WORDS.heading}
      </h2>
      <ul
        aria-label={LEARN_WORDS.heading}
        className="m-0 grid list-none grid-cols-2 gap-3 p-0 max-[1000px]:grid-cols-1"
      >
        <LearnCard
          testId="home-learn-showroom"
          tag={LEARN_WORDS.showroomTag}
          title={LEARN_WORDS.showroomTitle}
          sentence={LEARN_WORDS.showroomSentence}
          action={LEARN_WORDS.showroomOpen}
          picture={props.pictures?.showroom}
          onOpen={props.onOpenShowroom}
        />
        {props.onFirstMod !== undefined && (
          <LearnCard
            testId="home-learn-first-mod"
            tag={LEARN_WORDS.firstModTag}
            title={LEARN_WORDS.firstModTitle}
            sentence={LEARN_WORDS.firstModSentence}
            action={LEARN_WORDS.firstModOpen}
            picture={props.pictures?.firstMod}
            onOpen={props.onFirstMod}
          />
        )}
      </ul>
    </section>
  );
}
