/**
 * The side panel's **Sounds** switch (ADR 0147 D8; B1160's seam, filled by B1164). Mounted by
 * `TryItView` for each area: it connects the area's sounds (`sounds/connect.ts`) to the reader of
 * the user's own Minecraft asset store from the shell (`audio/provider.tsx`; without one, nothing
 * is connected), mutes them when the switch is off, and says that Minecraft's sounds need the
 * Minecraft folder when it is not set up (captions stand in for them until then).
 */
import { useEffect, useState } from 'react';
import { useSoundSources, vanillaSoundsAvailable } from '../../audio/provider';
import type { TryItArea } from '../session-source';
import { connectTryItSounds } from '../sounds/connect';
import { useTryItStore } from '../tryit-store';

/** Props of {@link SoundsPanel}. */
export interface SoundsPanelProps {
  readonly area: TryItArea;
  /** Asks the view to draw again after a change. */
  readonly onChanged: () => void;
}

/** The words beside the switch when the Minecraft folder is not set up. */
export const SOUNDS_NEED_FOLDER_TEXT =
  "Minecraft's sounds need the Minecraft folder; until then they show as captions.";

/** The **Sounds** switch; see the module comment. */
export function SoundsPanel({ area, onChanged }: SoundsPanelProps) {
  const sources = useSoundSources();
  const reader = sources.sounds;
  const on = useTryItStore((state) => state.sounds);
  const [available, setAvailable] = useState<boolean | null>(null);

  // Without a reader there is no Minecraft version to hear (no shell around the view): the area
  // keeps its rule sounds' captions only, as before B1164.
  useEffect(() => (reader === null ? undefined : connectTryItSounds(area, reader)), [area, reader]);

  useEffect(() => {
    area.effects.setMuted(!on);
  }, [area, on]);

  useEffect(() => {
    let live = true;
    if (reader === null) return;
    void vanillaSoundsAvailable(reader).then((answer) => {
      if (live) setAvailable(answer);
    });
    return () => {
      live = false;
    };
  }, [reader]);

  return (
    <span className="flex flex-wrap items-center gap-1.5">
      <label className="flex items-center gap-1.5">
        <input
          type="checkbox"
          className="size-[24px] shrink-0"
          data-testid="tryit-sounds"
          checked={on}
          onChange={(event) => {
            useTryItStore.getState().setSounds(event.target.checked);
            onChanged();
          }}
        />
        Sounds
      </label>
      {available === false && (
        <span className="text-xs text-muted" data-testid="tryit-sounds-need-folder">
          {SOUNDS_NEED_FOLDER_TEXT}{' '}
          {sources.onSetup !== undefined && (
            <button
              type="button"
              className="cursor-pointer text-accent underline"
              data-testid="tryit-sounds-set-up"
              onClick={sources.onSetup}
            >
              Set it up
            </button>
          )}
        </span>
      )}
    </span>
  );
}
