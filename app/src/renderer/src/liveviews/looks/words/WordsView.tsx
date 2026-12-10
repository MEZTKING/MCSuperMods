/**
 * The words' live view (ADR 0150 D5; B1227): one line of a language, Minecraft's text and the
 * user's change of it, each drawn in the game's own font (the font view's drawing of ADR 0121,
 * `game-text.tsx`), so the user sees how much room a new name takes before playing. It follows
 * an edit in the same commit (the font is read once); the Language Studio's **Minecraft's lines**
 * shows it for the line last touched.
 *
 * Test ids: `words-view`, `words-minecraft`, `words-yours`, `words-width`.
 *
 * @packageDocumentation
 */

import { LiveViewFrame } from '../../frame/LiveViewFrame';
import { GameTextLine, type GameTextSources, layoutGameText, useGameFont } from './game-text';

/** The notes under the view. */
export const WORDS_VIEW_NOTES: readonly string[] = [
  "Drawn in Minecraft's own font from your game, white with its shadow; each place in the game adds its own colour.",
  'Parts such as %s are drawn as written: the game fills them in where the line is used.',
];

/** The GUI scale the lines are drawn at. */
export const WORDS_SCALE = 2;

/** Props of {@link WordsView}. */
export interface WordsViewProps {
  readonly sources: GameTextSources;
  /** What the line names, in words ("Stone, a block"). */
  readonly name: string;
  /** Minecraft's text, or `null` for a line Minecraft does not have. */
  readonly minecraft: string | null;
  /** The user's text, or `null` where Minecraft's is kept. */
  readonly yours: string | null;
  onSetup?(): void;
}

/** The view. */
export default function WordsView(props: WordsViewProps) {
  const { sources, name, minecraft, yours, onSetup } = props;
  const font = useGameFont(sources);
  const shown = yours ?? minecraft ?? '';
  const widths =
    font === null || font.entries.length === 0
      ? null
      : {
          minecraft: minecraft === null ? null : layoutGameText(font, minecraft, new Map()).width,
          yours: layoutGameText(font, shown, new Map()).width,
        };
  return (
    <LiveViewFrame
      title="How it looks"
      fidelity="about_right"
      notes={WORDS_VIEW_NOTES}
      needsSetUp={font?.needsSetUp ?? false}
      {...(onSetup === undefined ? {} : { onSetup })}
    >
      <div data-testid="words-view" className="flex flex-col gap-2">
        <p className="text-sm">{name}</p>
        {minecraft !== null && (
          <figure className="flex flex-col gap-1">
            <figcaption className="text-muted text-xs">Minecraft&apos;s</figcaption>
            <GameTextLine
              font={font}
              text={minecraft}
              scale={WORDS_SCALE}
              label="Minecraft's"
              testId="words-minecraft"
            />
          </figure>
        )}
        <figure className="flex flex-col gap-1">
          <figcaption className="text-muted text-xs">
            {yours === null ? 'Yours (the same as Minecraft’s)' : 'Yours'}
          </figcaption>
          <GameTextLine
            font={font}
            text={shown}
            scale={WORDS_SCALE}
            label="Yours"
            testId="words-yours"
          />
        </figure>
        {widths !== null && (
          <p className="text-muted text-xs" data-testid="words-width">
            {widths.minecraft === null || widths.minecraft === widths.yours
              ? `${widths.yours} pixels wide at GUI scale 1.`
              : `${widths.yours} pixels wide at GUI scale 1, Minecraft's ${widths.minecraft}.`}
          </p>
        )}
      </div>
    </LiveViewFrame>
  );
}
