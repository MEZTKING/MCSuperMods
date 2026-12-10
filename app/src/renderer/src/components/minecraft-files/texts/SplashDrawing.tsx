/**
 * A splash drawn as the title screen draws it (ADR 0150 D5; B1227): in Minecraft's own font from
 * the user's game, yellow with its shadow, turned 20 degrees and pulsing once a second, smaller
 * for a longer line (`lines.ts` `splashScale`). With reduced motion it stands still at its
 * largest. It follows the line as it is typed (the font is read once).
 *
 * Test ids: `splash-drawing` (`data-scale`, `data-moving`).
 *
 * @packageDocumentation
 */

import { useEffect, useMemo, useState } from 'react';
import {
  GameTextLine,
  type GameTextSources,
  layoutGameText,
  useGameFont,
} from '../../../liveviews/looks/words/game-text';
import { SPLASH_COLOUR, SPLASH_TURN, splashScale } from './lines';

/** Whether the user asked for less motion. */
function useReducedMotion(): boolean {
  const query = '(prefers-reduced-motion: reduce)';
  const read = () =>
    typeof window !== 'undefined' && typeof window.matchMedia === 'function'
      ? window.matchMedia(query).matches
      : false;
  const [reduced, setReduced] = useState(read);
  useEffect(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return;
    const list = window.matchMedia(query);
    const changed = () => setReduced(list.matches);
    list.addEventListener?.('change', changed);
    return () => list.removeEventListener?.('change', changed);
  }, []);
  return reduced;
}

/** The time in milliseconds, a frame at a time, or `null` while motion is reduced. */
function useClock(running: boolean): number | null {
  const [ms, setMs] = useState<number | null>(running ? Date.now() : null);
  useEffect(() => {
    if (!running || typeof requestAnimationFrame !== 'function') {
      setMs(null);
      return;
    }
    let frame = requestAnimationFrame(function tick() {
      setMs(Date.now());
      frame = requestAnimationFrame(tick);
    });
    return () => cancelAnimationFrame(frame);
  }, [running]);
  return ms;
}

/** The GUI scale the splash is drawn at before its own size. */
const GUI_SCALE = 2;

/** Props of {@link SplashDrawing}. */
export interface SplashDrawingProps {
  readonly text: string;
  readonly sources: GameTextSources;
}

/** The drawing. */
export function SplashDrawing({ text, sources }: SplashDrawingProps) {
  const font = useGameFont(sources);
  const reduced = useReducedMotion();
  const ms = useClock(!reduced);
  const width = useMemo(
    () =>
      font === null || font.entries.length === 0
        ? text.length * 6
        : layoutGameText(font, text, new Map()).width,
    [font, text],
  );
  const scale = splashScale(width, ms);
  return (
    <div
      className="flex items-center justify-center overflow-hidden rounded"
      style={{ height: 160, backgroundColor: '#2b2b2b' }}
      data-testid="splash-drawing"
      data-scale={scale.toFixed(3)}
      data-moving={ms === null ? 'false' : 'true'}
    >
      <div style={{ transform: `rotate(${SPLASH_TURN}deg) scale(${scale})` }}>
        <GameTextLine
          font={font}
          text={text === '' ? ' ' : text}
          scale={GUI_SCALE}
          colour={SPLASH_COLOUR}
          label="The splash"
          testId="splash-line"
        />
      </div>
    </div>
  );
}
