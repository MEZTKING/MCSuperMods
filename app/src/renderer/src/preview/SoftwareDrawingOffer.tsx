/**
 * **Use software drawing** (ADR 0147 D15 as amended by A14, B1159): offered under every no-WebGL
 * message, never turned on by itself. It saves **Draw without the graphics card** and restarts
 * MCSuperMods, which then draws with SwiftShader. When the setting is already on and WebGL still
 * failed, it says so instead of offering a restart that would change nothing. The preview panel
 * (first paint) loads it lazily when its message shows; the lazy previews (Try it, the Creator,
 * the mob and model live views) import it directly.
 *
 * @packageDocumentation
 */

import { useEffect, useState } from 'react';
import type { DrawingBridge } from '../../../shared/drawing';
import { Button } from '../components/ui/Button';

/** The sentence under the button. */
export const SOFTWARE_DRAWING_SENTENCE = 'Slower, but every preview works. MCSuperMods restarts.';

function windowDrawing(): DrawingBridge | null {
  return (globalThis as { msm?: { drawing?: DrawingBridge } }).msm?.drawing ?? null;
}

/**
 * The offer; nothing without the bridge (tests, older doubles). With `message`, the preview
 * panel's no-WebGL message comes first (the panel shows it alone while this chunk loads).
 */
export default function SoftwareDrawingOffer(props: {
  drawing?: DrawingBridge | null;
  message?: boolean;
}) {
  const offer = <Offer drawing={props.drawing} />;
  if (props.message !== true) return offer;
  return (
    <>
      <p role="status" className="text-sm text-muted">
        Preview unavailable: WebGL is disabled.
      </p>
      {offer}
    </>
  );
}

function Offer(props: { drawing: DrawingBridge | null | undefined }) {
  const drawing = props.drawing === undefined ? windowDrawing() : props.drawing;
  const [on, setOn] = useState<boolean | null>(null);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    if (drawing === null) return;
    let live = true;
    drawing.status().then(
      (status) => {
        if (live) setOn(status.softwareDrawing);
      },
      () => {
        if (live) setOn(false);
      },
    );
    return () => {
      live = false;
    };
  }, [drawing]);
  if (drawing === null || on === null) return null;
  if (on) {
    return (
      <p className="text-sm text-muted" data-testid="software-drawing-on">
        Software drawing is on, but WebGL still could not start.
      </p>
    );
  }
  return (
    <div className="flex flex-col items-center gap-1" data-testid="software-drawing-offer">
      <Button
        data-testid="use-software-drawing"
        onClick={() => {
          setFailed(false);
          drawing.setSoftwareDrawing(true).catch(() => setFailed(true));
        }}
      >
        Use software drawing
      </Button>
      <p className="text-xs text-muted">{SOFTWARE_DRAWING_SENTENCE}</p>
      {failed && (
        <p role="alert" className="text-xs text-error">
          The setting could not be saved, so MCSuperMods did not restart.
        </p>
      )}
    </div>
  );
}
