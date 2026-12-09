/**
 * The top-down map of **Put it in my world** (ADR 0145 D11, A1; B1129): the land around the
 * spot from main's `readHeights`, one pixel a column shaded by its northern neighbour, with the
 * building's outline, the spot, and the chunks that would refuse a straight write filled red. A
 * click moves the spot to that column, on top of its highest block.
 *
 * @packageDocumentation
 */

import { useEffect, useRef } from 'react';
import type {
  CopyBuildingReadHeightsAnswer,
  CopyBuildingVec3,
} from '../../../../shared/copy-building';
import type { ChunkMark } from './place-model';

type Heights = Extract<CopyBuildingReadHeightsAnswer, { ok: true }>;

const NONE = -32768;

export function PlaceMap(props: {
  heights: Heights;
  box: { at: CopyBuildingVec3; size: CopyBuildingVec3 };
  spot: CopyBuildingVec3;
  marks: readonly ChunkMark[];
  onPick(spot: CopyBuildingVec3): void;
}) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const { heights, box, spot, marks } = props;
  const { origin, size } = heights;

  useEffect(() => {
    const g = canvas.current?.getContext('2d');
    if (g === null || g === undefined) return;
    const image = g.createImageData(size.x, size.z);
    const { data } = image;
    for (let z = 0; z < size.z; z += 1) {
      for (let x = 0; x < size.x; x += 1) {
        const at = z * size.x + x;
        const h = heights.heights[at] as number;
        const north = z > 0 ? (heights.heights[at - size.x] as number) : h;
        const shade = h === NONE ? 0 : north === NONE || north === h ? 1 : h > north ? 1.15 : 0.82;
        for (let c = 0; c < 3; c += 1)
          data[at * 4 + c] =
            h === NONE ? 40 : Math.min(255, (heights.colours[at * 3 + c] as number) * shade);
        data[at * 4 + 3] = 255;
      }
    }
    g.putImageData(image, 0, 0);
    g.lineWidth = 1;
    for (const mark of marks) {
      g.fillStyle = 'rgba(220,40,40,0.45)';
      g.fillRect(mark.x * 16 - origin.x, mark.z * 16 - origin.z, 16, 16);
    }
    g.strokeStyle = '#ffd400';
    g.strokeRect(
      box.at[0] - origin.x + 0.5,
      box.at[2] - origin.z + 0.5,
      box.size[0] - 1,
      box.size[2] - 1,
    );
    g.fillStyle = '#ffd400';
    g.fillRect(spot[0] - origin.x - 1, spot[2] - origin.z - 1, 3, 3);
  }, [heights, box.at.join(), box.size.join(), spot.join(), marks]);

  return (
    <canvas
      ref={canvas}
      width={size.x}
      height={size.z}
      role="img"
      aria-label="The land from above; click to move the spot"
      className="aspect-square w-full max-w-64 cursor-crosshair rounded border border-border [image-rendering:pixelated]"
      data-testid="place-map"
      onClick={(event) => {
        const rect = event.currentTarget.getBoundingClientRect();
        if (rect.width === 0 || rect.height === 0) return;
        const x = Math.floor(((event.clientX - rect.left) / rect.width) * size.x);
        const z = Math.floor(((event.clientY - rect.top) / rect.height) * size.z);
        const h = heights.heights[z * size.x + x];
        props.onPick([origin.x + x, h === undefined || h === NONE ? spot[1] : h + 1, origin.z + z]);
      }}
    />
  );
}
