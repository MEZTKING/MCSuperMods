/**
 * The side panel's **Redstone** box in Try it (plan brief B904): shown while a redstone part
 * stands in the area or is held. It holds the **Signal strength** toggle (on by default, F7),
 * what the numbers and marks mean, and the part pointed at in plain words ("Redstone Repeater,
 * set to 2, waits 4 game ticks, locked"). Pause and **Step one tick** stay in the Clock box.
 *
 * Part of the lazy Try it chunk.
 */

import { SIGNAL_STRENGTH_LABEL } from './redstone-things';
import { SignalLegend } from './SignalOverlay';

/** Props of {@link RedstoneBar}. */
export interface RedstoneBarProps {
  /** How many parts stand in the area. */
  readonly parts: number;
  /** Whether the numbers and marks are shown. */
  readonly signalStrength: boolean;
  onSignalStrength(on: boolean): void;
  /** The part pointed at in words, or `undefined`. */
  readonly pointed: string | undefined;
}

/** See the file's comment. */
export function RedstoneBar(props: RedstoneBarProps) {
  return (
    <fieldset
      className="flex flex-col gap-1 rounded border border-border p-1"
      data-testid="tryit-redstone"
      data-parts={props.parts}
    >
      <legend className="px-1 text-xs text-muted">Redstone</legend>
      <label className="flex items-center gap-1">
        <input
          type="checkbox"
          data-testid="tryit-signal-strength"
          checked={props.signalStrength}
          onChange={(event) => props.onSignalStrength(event.target.checked)}
        />
        {SIGNAL_STRENGTH_LABEL}
      </label>
      <SignalLegend on={props.signalStrength} />
      <p className="text-xs" data-testid="tryit-redstone-pointed" aria-live="polite">
        {props.pointed === undefined
          ? 'Point at a part to read it.'
          : `Pointing at: ${props.pointed}.`}
      </p>
      <p className="text-xs text-muted">
        {props.parts === 1 ? '1 part' : `${props.parts} parts`} in the area. Pause, then Step one
        tick, to watch the signal move one game tick at a time.
      </p>
    </fieldset>
  );
}

/** Props of {@link TrappedChestScreen}. */
export interface TrappedChestScreenProps {
  /** The chest's signal while it is open. */
  readonly signal: number;
  onClose(): void;
}

/**
 * The trapped chest's screen: open while the player holds it open, so the chest gives its
 * signal; closing it stops the signal. Its items are not shown (a vanilla chest's contents are
 * only in Minecraft).
 */
export function TrappedChestScreen(props: TrappedChestScreenProps) {
  return (
    <div
      role="dialog"
      aria-label="Trapped Chest"
      data-testid="tryit-trapped-chest"
      className="absolute top-1/2 left-1/2 z-30 flex w-72 -translate-x-1/2 -translate-y-1/2 flex-col gap-2 rounded border border-border bg-panel p-3 text-sm shadow-lg"
      onMouseDown={(event) => event.stopPropagation()}
      onKeyDown={(event) => {
        event.stopPropagation();
        if (event.key === 'Escape' || event.key === 'e' || event.key === 'E') props.onClose();
      }}
    >
      <h3 className="font-medium">Trapped Chest</h3>
      <p>
        The chest is open, so it gives a signal of {props.signal}. Close it and the signal stops.
      </p>
      <p className="text-xs text-muted">
        Its items are kept only in Minecraft; here the chest is for its signal.
      </p>
      <div>
        <button
          type="button"
          // biome-ignore lint/a11y/noAutofocus: the screen takes the keys while it is open.
          autoFocus
          data-testid="tryit-trapped-chest-close"
          className="cursor-pointer rounded border border-border bg-bg px-2 py-0.5"
          onClick={props.onClose}
        >
          Close
        </button>
      </div>
    </div>
  );
}
