/**
 * The side panel's **Light** switch and its line "Light here: 12 from blocks, 15 from the sky"
 * (ADR 0147 D7, B1163). The switch turns the drawing of light and night off (today's look); the
 * line reads the area's light at the player's feet, four times a second.
 */
import { useEffect, useState } from 'react';
import { type LightHere, lightHere, lightHereText } from '../render/light';
import type { TryItArea } from '../session-source';
import { useTryItStore } from '../tryit-store';

/** Props of {@link LightPanel}. */
export interface LightPanelProps {
  readonly area: TryItArea;
  /** Asks the view to draw again after a change. */
  readonly onChanged: () => void;
}

/** How often the line reads the light, in milliseconds. */
const READ_EVERY_MS = 250;

/** The light at the player's feet now. */
function readHere(area: TryItArea): LightHere {
  return lightHere(area.source.light, area.source.player.position);
}

/** The **Light** switch and the light at the player's feet. */
export function LightPanel({ area, onChanged }: LightPanelProps) {
  const on = useTryItStore((state) => state.light);
  const [here, setHere] = useState<LightHere>(() => readHere(area));
  useEffect(() => {
    setHere(readHere(area));
    const timer = setInterval(() => {
      const next = readHere(area);
      setHere((before) => (before.block === next.block && before.sky === next.sky ? before : next));
    }, READ_EVERY_MS);
    return () => clearInterval(timer);
  }, [area]);
  return (
    <div className="flex flex-col gap-1">
      <label
        className="flex items-center gap-1.5"
        title="Draws light from lamps and the sky, and night by the area's clock"
      >
        <input
          type="checkbox"
          className="size-[24px] shrink-0"
          data-testid="tryit-light"
          checked={on}
          onChange={(event) => {
            useTryItStore.getState().setLight(event.target.checked);
            onChanged();
          }}
        />
        Light and night
      </label>
      <p
        className="text-muted"
        data-testid="tryit-light-here"
        data-block={here.block}
        data-sky={here.sky}
      >
        {lightHereText(here)}
      </p>
    </div>
  );
}
