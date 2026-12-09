/**
 * Settings > Looks: **Draw without the graphics card** (ADR 0147 D15 as amended by A14, B1159).
 * Off by default and never turned on by itself; changing it saves it and restarts MCSuperMods,
 * since Chromium takes its drawing switches only at start. Under it, which drawing is in use in
 * this run, from what main read of WebGL after the first GPU report (there is no About
 * diagnostics line to put it in). Part of the Looks chunk, loaded when Settings opens.
 *
 * @packageDocumentation
 */

import { useEffect, useState } from 'react';
import { DRAWING_WORDS, type DrawingBridge, type DrawingStatus } from '../../../shared/drawing';

function windowDrawing(): DrawingBridge | null {
  return (globalThis as { msm?: { drawing?: DrawingBridge } }).msm?.drawing ?? null;
}

/** The setting's line; disabled without the bridge (tests, older doubles). */
export function SoftwareDrawing(props: { drawing?: DrawingBridge | null }) {
  const drawing = props.drawing === undefined ? windowDrawing() : props.drawing;
  const [status, setStatus] = useState<DrawingStatus | null>(null);
  const [asked, setAsked] = useState<boolean | null>(null);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    if (drawing === null) return;
    let live = true;
    drawing.status().then(
      (next) => {
        if (live) setStatus(next);
      },
      () => {},
    );
    return () => {
      live = false;
    };
  }, [drawing]);
  const checked = asked ?? status?.softwareDrawing ?? false;
  const words = status === null ? null : DRAWING_WORDS[status.drawing];
  return (
    <div
      className="mt-3 flex min-w-0 flex-col gap-1"
      data-setting="software-drawing"
      data-testid="settings-software-drawing"
    >
      <label className="flex min-h-[32px] cursor-pointer items-center gap-2">
        <input
          type="checkbox"
          data-testid="settings-software-drawing-toggle"
          checked={checked}
          disabled={drawing === null || status === null || asked !== null}
          onChange={(event) => {
            if (drawing === null) return;
            const on = event.target.checked;
            setAsked(on);
            setFailed(false);
            drawing.setSoftwareDrawing(on).catch(() => {
              setAsked(null);
              setFailed(true);
            });
          }}
        />
        <span data-setting-label>Draw without the graphics card</span>
      </label>
      <p className="text-sm text-muted">
        Draws Try it and every preview with the computer's processor: slower, but it works when the
        graphics card is blocked. MCSuperMods restarts when you change it.
      </p>
      {words !== null && (
        <p className="text-sm text-muted" role="status" data-testid="settings-drawing-in-use">
          {`In use now: ${words}.`}
        </p>
      )}
      {failed && (
        <p className="text-sm text-error" role="alert">
          The setting could not be saved, so MCSuperMods did not restart.
        </p>
      )}
    </div>
  );
}
