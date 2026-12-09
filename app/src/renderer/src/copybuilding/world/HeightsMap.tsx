/**
 * The top-down map of a save around a spot (ADR 0145 D4; B1126): each column's top block in its
 * colour, shaded by height as Minecraft's maps are, the chunks that are missing, not finished or
 * from another version marked, a box outlined, and the box dragged across it. **Put it in my
 * world** (B1129) uses it too: give it main's `readHeights` answer and the building's box; the
 * same marks are the chunks a straight write would refuse.
 *
 * @packageDocumentation
 */

import { type PointerEvent as ReactPointerEvent, useEffect, useMemo, useRef } from 'react';
import type { CopyBuildingChunkState } from '../../../../shared/copy-building';
import { type Box, chunkStateAt, type HeightsMap } from './box-model';

/** The props of {@link HeightsMapView}. */
export interface HeightsMapProps {
  /** Main's `copyBuilding:readHeights` answer. */
  map: HeightsMap;
  /** The box to outline (its Y is not used). */
  box?: Box | null;
  /** Drag inside the box: moves it by whole blocks. Without it the box cannot be dragged. */
  onMove?(dx: number, dz: number): void;
  /** A click outside the box: the column clicked. */
  onPoint?(x: number, z: number): void;
  /** What the map shows, for screen readers. */
  label: string;
  /** The sentence under the map; by default it says the box is what is copied. */
  caption?: string;
  testId?: string;
}

/** How each chunk state is marked on the map, and its line in the key. */
export const CHUNK_MARKS: Record<
  Exclude<CopyBuildingChunkState, 'ok'>,
  { fill: string; key: string }
> = {
  missing: { fill: '#141414c0', key: 'Never made' },
  not_full: { fill: '#e6a00073', key: 'Not finished yet' },
  old_version: { fill: '#3c78e673', key: 'Saved by an older Minecraft' },
  newer_version: { fill: '#dc282880', key: 'Saved by a newer Minecraft' },
  unreadable: { fill: '#dc282880', key: 'Cannot be read' },
};

const NONE = -32768;

/** The map's picture: one pixel a column, shaded against the column to the north. */
function picture(map: HeightsMap): ImageData {
  const { x: w, z: h } = map.size;
  const data = new Uint8ClampedArray(w * h * 4);
  for (let z = 0; z < h; z += 1) {
    for (let x = 0; x < w; x += 1) {
      const at = z * w + x;
      const height = map.heights[at] as number;
      const p = at * 4;
      if (height === NONE) {
        data[p] = data[p + 1] = data[p + 2] = 40;
        data[p + 3] = 255;
        continue;
      }
      const north = z > 0 ? (map.heights[at - w] as number) : height;
      const shade = north === NONE || north === height ? 0.86 : height > north ? 1 : 0.71;
      for (let c = 0; c < 3; c += 1) {
        data[p + c] = map.coloured ? (map.colours[at * 3 + c] as number) * shade : 150 * shade;
      }
      data[p + 3] = 255;
    }
  }
  return new ImageData(data, w, h);
}

/** The column under a pointer. */
function columnAt(canvas: HTMLCanvasElement, map: HeightsMap, event: ReactPointerEvent) {
  const rect = canvas.getBoundingClientRect();
  const fx = rect.width === 0 ? 0 : (event.clientX - rect.left) / rect.width;
  const fz = rect.height === 0 ? 0 : (event.clientY - rect.top) / rect.height;
  return {
    x: map.origin.x + Math.floor(fx * map.size.x),
    z: map.origin.z + Math.floor(fz * map.size.z),
  };
}

const inside = (box: Box | null | undefined, x: number, z: number): boolean =>
  box != null && x >= box.min[0] && x <= box.max[0] && z >= box.min[2] && z <= box.max[2];

/** The map with its marks and its key; see the module comment. */
export default function HeightsMapView(props: HeightsMapProps) {
  const { map, box } = props;
  const canvas = useRef<HTMLCanvasElement>(null);
  const drag = useRef<{ x: number; z: number } | null>(null);
  const image = useMemo(() => (typeof ImageData === 'undefined' ? null : picture(map)), [map]);

  useEffect(() => {
    const ctx = canvas.current?.getContext('2d');
    if (ctx == null || image === null) return;
    ctx.putImageData(image, 0, 0);
    const { chunks, origin } = map;
    for (let cz = 0; cz < chunks.countZ; cz += 1) {
      for (let cx = 0; cx < chunks.countX; cx += 1) {
        const state = chunkStateAt(map, chunks.x + cx, chunks.z + cz);
        if (state === null || state === 'ok') continue;
        ctx.fillStyle = CHUNK_MARKS[state].fill;
        ctx.fillRect((chunks.x + cx) * 16 - origin.x, (chunks.z + cz) * 16 - origin.z, 16, 16);
      }
    }
    const width = canvas.current?.getBoundingClientRect().width || map.size.x;
    const line = Math.max(1, (map.size.x / width) * 2);
    if (box != null) {
      ctx.lineWidth = line;
      ctx.strokeStyle = '#ffd400';
      ctx.fillStyle = '#ffd40026';
      const x = box.min[0] - origin.x;
      const z = box.min[2] - origin.z;
      const w = box.max[0] - box.min[0] + 1;
      const d = box.max[2] - box.min[2] + 1;
      ctx.fillRect(x, z, w, d);
      ctx.strokeRect(x + line / 2, z + line / 2, w - line, d - line);
    }
  }, [image, map, box]);

  const present = useMemo(() => {
    const seen = new Set<string>();
    for (const state of map.chunks.states) if (state !== 'ok') seen.add(CHUNK_MARKS[state].key);
    return [...seen];
  }, [map]);

  return (
    <div className="flex flex-col gap-1">
      <canvas
        ref={canvas}
        width={map.size.x}
        height={map.size.z}
        role="img"
        aria-label={props.label}
        data-testid={props.testId ?? 'copy-building-heights-map'}
        className="aspect-square w-full max-w-[360px] touch-none rounded border border-border"
        style={{ imageRendering: 'pixelated', cursor: props.onMove ? 'move' : 'crosshair' }}
        onPointerDown={(event) => {
          const element = canvas.current;
          if (element === null) return;
          const at = columnAt(element, map, event);
          if (props.onMove !== undefined && inside(box, at.x, at.z)) {
            drag.current = at;
            element.setPointerCapture?.(event.pointerId);
          } else {
            props.onPoint?.(at.x, at.z);
          }
        }}
        onPointerMove={(event) => {
          const element = canvas.current;
          const from = drag.current;
          if (element === null || from === null) return;
          const at = columnAt(element, map, event);
          if (at.x === from.x && at.z === from.z) return;
          drag.current = at;
          props.onMove?.(at.x - from.x, at.z - from.z);
        }}
        tabIndex={props.onMove === undefined ? undefined : 0}
        onKeyDown={(event) => {
          const step = event.shiftKey ? 16 : 1;
          const by: Record<string, [number, number]> = {
            ArrowLeft: [-step, 0],
            ArrowRight: [step, 0],
            ArrowUp: [0, -step],
            ArrowDown: [0, step],
          };
          const delta = by[event.key];
          if (delta === undefined || props.onMove === undefined) return;
          event.preventDefault();
          props.onMove(delta[0], delta[1]);
        }}
        onPointerUp={() => {
          drag.current = null;
        }}
        onPointerCancel={() => {
          drag.current = null;
        }}
      />
      <p className="m-0 text-muted text-xs">
        {props.caption ??
          `North is up. The yellow box is copied${props.onMove === undefined ? '.' : ': drag it or use the arrow keys.'}`}
        {!map.coloured && ' Colours need Minecraft’s files, so the land is grey.'}
        {present.length > 0 && ` Marked chunks: ${present.join(', ')}.`}
      </p>
    </div>
  );
}
