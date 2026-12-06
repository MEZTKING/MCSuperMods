/**
 * Home's row **Learn** (ADR 0132 D13; plan brief B911): the Redstone showroom's card first, then
 * the guide's **Your first mod** card. Each card has the gallery's one look (`card-style.ts`)
 * with a plain picture (an icon, no clip: the showroom's clips play in the showroom itself, so
 * Home's first paint stays light). Presentational: the host opens the showroom and the Welcome
 * dialog.
 *
 * Test ids: `home-learn`, `home-learn-showroom` (the card), `home-learn-showroom-open`,
 * `home-learn-first-mod`, `home-learn-first-mod-open`.
 *
 * @packageDocumentation
 */

import { BookOpen, Zap } from 'lucide-react';
import { type ReactNode, useId } from 'react';
import {
  primaryButtonClass,
  STORE_CARD_WIDTH,
  storeBodyClass,
  storeCardClass,
  storePictureClass,
  storeSentenceClass,
  storeTagClass,
  storeTitleClass,
} from './card-style';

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

/** Props of {@link LearnRow}. */
export interface LearnRowProps {
  /** Opens the Redstone showroom. */
  readonly onOpenShowroom: () => void;
  /** Opens **Your first mod** (the Welcome dialog); absent shows only the showroom's card. */
  readonly onFirstMod?: () => void;
}

function LearnCard(props: {
  readonly testId: string;
  readonly tag: string;
  readonly title: string;
  readonly sentence: string;
  readonly action: string;
  readonly icon: ReactNode;
  readonly tint: string;
  readonly onOpen: () => void;
}) {
  return (
    <li className={storeCardClass} style={{ width: STORE_CARD_WIDTH }} data-testid={props.testId}>
      <button
        type="button"
        tabIndex={-1}
        aria-hidden
        className={`${storePictureClass} grid cursor-pointer place-items-center`}
        style={{ background: props.tint }}
        onClick={props.onOpen}
      >
        {props.icon}
      </button>
      <div className={storeBodyClass}>
        <span className={storeTagClass}>{props.tag}</span>
        <h3 className={storeTitleClass}>{props.title}</h3>
        <p className={storeSentenceClass}>{props.sentence}</p>
        <div className="mt-auto flex flex-wrap gap-1.5 pt-2">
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
      className="flex w-full min-w-0 flex-col gap-2"
      data-testid="home-learn"
    >
      <h2 id={headingId} className="font-semibold text-base">
        {LEARN_WORDS.heading}
      </h2>
      <ul aria-label={LEARN_WORDS.heading} className="m-0 flex list-none flex-wrap gap-3 p-0">
        <LearnCard
          testId="home-learn-showroom"
          tag={LEARN_WORDS.showroomTag}
          title={LEARN_WORDS.showroomTitle}
          sentence={LEARN_WORDS.showroomSentence}
          action={LEARN_WORDS.showroomOpen}
          icon={<Zap size={48} aria-hidden className="text-[#ff3b2f]" />}
          tint="linear-gradient(135deg, #3a1210, #1d1d1d)"
          onOpen={props.onOpenShowroom}
        />
        {props.onFirstMod !== undefined && (
          <LearnCard
            testId="home-learn-first-mod"
            tag={LEARN_WORDS.firstModTag}
            title={LEARN_WORDS.firstModTitle}
            sentence={LEARN_WORDS.firstModSentence}
            action={LEARN_WORDS.firstModOpen}
            icon={<BookOpen size={48} aria-hidden className="text-[#7cc46b]" />}
            tint="linear-gradient(135deg, #16301a, #1d1d1d)"
            onOpen={props.onFirstMod}
          />
        )}
      </ul>
    </section>
  );
}
