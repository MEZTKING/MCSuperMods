import type { CanvasNode } from '@msm/plugin-api';
import { useEffect, useRef, useState } from 'react';
import { canvasSize, handOverCanvas } from '../canvas';
import { type NodeProps, testIdOf, text } from './kit';

/** One `<canvas>` of a size, handed to the plugin's worker once it is in the page. */
function HandedCanvas(props: {
  nodeId: string;
  width: number;
  height: number;
  alt: string;
  testId: string;
  hand(canvas: unknown): void;
}) {
  const ref = useRef<HTMLCanvasElement>(null);
  const [failed, setFailed] = useState(false);
  const { hand } = props;
  useEffect(() => {
    const element = ref.current;
    if (element !== null && !handOverCanvas(element, hand)) setFailed(true);
  }, [hand]);
  if (failed) {
    return (
      <span className="text-muted text-sm" data-testid={props.testId}>
        {props.alt === '' ? 'A drawing' : props.alt} (this drawing cannot be shown here)
      </span>
    );
  }
  return (
    <canvas
      ref={ref}
      width={props.width}
      height={props.height}
      role="img"
      aria-label={props.alt}
      className="max-w-full rounded border border-border"
      data-testid={props.testId}
    />
  );
}

/**
 * `Canvas`: a canvas the plugin's worker draws on (spike B840 S2: a transferred
 * `OffscreenCanvas`, no message a frame), at most 1024 by 1024. A canvas is handed over once, so
 * a new size draws a new one.
 */
export function Canvas({ node, kit, path }: NodeProps<CanvasNode>) {
  const { width, height } = canvasSize(node);
  const nodeId = node.id;
  const hand = (canvas: unknown) => kit.handCanvas(nodeId, canvas);
  return (
    <HandedCanvas
      key={`${width}x${height}`}
      nodeId={nodeId}
      width={width}
      height={height}
      alt={text(node.alt)}
      testId={testIdOf(node, path)}
      hand={hand}
    />
  );
}
