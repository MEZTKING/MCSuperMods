/**
 * The safe mode bar (ADR 0137 D8): when MCSuperMods started with every plugin made by other
 * people off (the `--safe-mode` flag, two failed starts in a row, or the window stopping twice),
 * a bar under the update banner says so, with **Turn them back on**.
 *
 * @packageDocumentation
 */

import { ShieldOff } from 'lucide-react';
import { useState } from 'react';
import type { SafeModeReason } from '../../../../shared/ipc-channels';
import type { SafeModeInfo } from '../../../../shared/platform';
import { Button } from '../ui/Button';

/** Why the plugins are off, in plain words. */
export const SAFE_MODE_WORDS: Readonly<Record<SafeModeReason, string>> = Object.freeze({
  flag: 'MCSuperMods was started with plugins off.',
  'failed-starts': 'MCSuperMods could not start twice in a row with them on.',
  'stopped-twice': 'MCSuperMods had to start its window again twice in a short time.',
});

/** Props of {@link SafeModeBar}. */
export interface SafeModeBarProps {
  info: SafeModeInfo;
  /** Turns the plugins back on; resolves with safe mode afterwards. */
  onTurnBackOn(): Promise<SafeModeInfo>;
  /** Called with safe mode after the plugins came back on (or did not). */
  onChange(info: SafeModeInfo): void;
}

/** The bar; nothing when safe mode is off. */
export function SafeModeBar(props: SafeModeBarProps) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  if (!props.info.on) return null;
  const turnBackOn = async (): Promise<void> => {
    setBusy(true);
    setError(null);
    try {
      props.onChange(await props.onTurnBackOn());
    } catch (problem) {
      setError(
        `They could not be turned back on. ${problem instanceof Error ? problem.message : ''}`.trim(),
      );
    }
    setBusy(false);
  };
  return (
    <section
      aria-label="Plugins are off"
      data-testid="safe-mode-bar"
      className="flex flex-wrap items-center gap-2 border-b border-border bg-panel px-3 py-1 text-sm"
    >
      <ShieldOff size={14} aria-hidden />
      <span role="status" data-testid="safe-mode-bar-text">
        <span className="font-semibold">Plugins are off.</span>{' '}
        {props.info.reason === null ? '' : SAFE_MODE_WORDS[props.info.reason]}
      </span>
      <Button data-testid="safe-mode-turn-on" disabled={busy} onClick={() => void turnBackOn()}>
        Turn them back on
      </Button>
      {error !== null && (
        <span role="alert" className="text-error">
          {error}
        </span>
      )}
    </section>
  );
}

export default SafeModeBar;
