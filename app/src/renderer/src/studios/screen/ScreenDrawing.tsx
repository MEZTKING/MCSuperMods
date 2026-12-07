/**
 * The drawing of a screen of a project's own (ADR 0142 D14): MSM's own drawing of the game's
 * screen at GUI scale 2 (two pixels on screen for each pixel of the game's GUI), placed by
 * `screen-layout.ts` on a 1920 by 1080 window as the runtime places it: the background picture
 * cut to the screen's size (or MSM's plain panel without one), the slots (each with a frame of
 * MSM's own), the player's inventory and hotbar, the title, the labels and the bars cut by their
 * values. In the Studio, slots, bars, labels, the title and the inventory are dragged into place
 * on a one-pixel grid (or moved with the arrow keys); in Run it a click on an item moves it as a
 * shift-click does. The preview panel's `screen` view draws the same, without the dragging.
 *
 * Every drawn part carries its place on the window (`data-x`, `data-y`), so tests read the
 * positions the runtime would draw.
 *
 * @packageDocumentation
 */

import {
  type KeyboardEvent,
  type PointerEvent,
  type ReactNode,
  useId,
  useRef,
  useState,
} from 'react';
import { type ItemPictureSource, useItemPicture } from '../../liveviews/frame/item-picture';
import type { MenuSlot, Stack, Stacks } from './run-it';
import { colourHex, type Pair, SCREEN_LAYOUT, type ScreenLayout } from './screen-layout';
import { clampPlace } from './screen-model';
import type { ScreenPicture, ScreenPictures } from './screen-pictures';

/** Space round the screen in the drawing, in GUI pixels. */
const MARGIN = 6;

/** Props of {@link ScreenDrawing}. */
export interface ScreenDrawingProps {
  layout: ScreenLayout;
  /** The screen's background id. */
  background: string;
  pictures: ScreenPictures;
  /** The title's words: the block's name. */
  titleText: string;
  /** Whether MSM's own frames are drawn round every slot. */
  frames: boolean;
  /** Pointers (`/slots/3`) with a problem; their frames are drawn in the warning colour. */
  problems?: ReadonlySet<string>;
  /** The chosen thing (`/slots/3`, `/bars/0`, `/labels/1`, `/title`, `/player_inventory`). */
  selected?: string | null;
  onSelect?(pointer: string): void;
  /** Moves a thing to `x`, `y` on the background; absent: nothing is dragged. */
  onMove?(pointer: string, x: number, y: number): void;
  /** Run it's stacks and menu; a click on a slot with an item calls {@link onSlotClick}. */
  run?: { menu: readonly MenuSlot[]; stacks: Stacks; onSlotClick(menuIndex: number): void };
  /** Where items' pictures come from. */
  itemPictures?: ItemPictureSource;
  testId: string;
}

/** A drag under way: the thing, where the pointer started and the place it shows now. */
interface Drag {
  pointer: string;
  startX: number;
  startY: number;
  from: Pair;
  at: Pair;
  extent: Pair;
}

/** One item in a slot: its picture, or two letters of its name, and the count. */
function ItemInSlot(props: { stack: Stack; x: number; y: number; source?: ItemPictureSource }) {
  const { stack, x, y } = props;
  const picture = useItemPicture(stack.item.id, props.source);
  const words = stack.item.id.replace(/^#/, '').split(':').pop() ?? '';
  return (
    <g data-item={stack.item.id} data-count={stack.count} pointerEvents="none">
      {picture !== null ? (
        <image
          href={picture}
          x={x}
          y={y}
          width={16}
          height={16}
          style={{ imageRendering: 'pixelated' }}
        />
      ) : (
        <>
          <rect x={x + 1} y={y + 1} width={14} height={14} fill="#7a6a58" rx={2} />
          <text x={x + 8} y={y + 11} fontSize={6} textAnchor="middle" fill="#ffffff">
            {words.slice(0, 2).toUpperCase()}
          </text>
        </>
      )}
      {stack.count > 1 && (
        <>
          <text x={x + 18} y={y + 17} fontSize={7} textAnchor="end" fill="#3f3f3f">
            {stack.count}
          </text>
          <text x={x + 17} y={y + 16} fontSize={7} textAnchor="end" fill="#ffffff">
            {stack.count}
          </text>
        </>
      )}
    </g>
  );
}

/** A slot's frame of MSM's own: a dark top and left edge, a light bottom and right, as a slot well. */
function SlotFrame(props: { x: number; y: number; warn: boolean; chosen: boolean }) {
  const { x, y } = props;
  return (
    <>
      <rect x={x - 1} y={y - 1} width={18} height={18} fill="#8b8b8b" />
      <rect x={x - 1} y={y - 1} width={17} height={1} fill="#373737" />
      <rect x={x - 1} y={y - 1} width={1} height={17} fill="#373737" />
      <rect x={x} y={y + 16} width={17} height={1} fill="#ffffff" />
      <rect x={x + 16} y={y} width={1} height={17} fill="#ffffff" />
      {(props.warn || props.chosen) && (
        <rect
          x={x - 1.5}
          y={y - 1.5}
          width={19}
          height={19}
          fill="none"
          stroke={props.warn ? '#e0453a' : '#ffd84a'}
          strokeWidth={1}
          strokeDasharray={props.chosen && !props.warn ? '2 1' : undefined}
        />
      )}
    </>
  );
}

/** MSM's plain panel where the screen has no picture yet. */
function PlainPanel(props: { x: number; y: number; width: number; height: number }) {
  const { x, y, width, height } = props;
  return (
    <g data-testid="screen-plain-panel">
      <rect x={x} y={y} width={width} height={height} fill="#c6c6c6" rx={3} />
      <rect
        x={x + 0.5}
        y={y + 0.5}
        width={width - 1}
        height={height - 1}
        fill="none"
        stroke="#000000"
        rx={3}
      />
      <rect x={x + 1.5} y={y + 1.5} width={width - 3} height={1} fill="#ffffff" />
      <rect x={x + 1.5} y={y + height - 2.5} width={width - 3} height={1} fill="#555555" />
    </g>
  );
}

/** The screen; see the module comment. */
export function ScreenDrawing(props: ScreenDrawingProps) {
  const { layout, pictures } = props;
  const uid = useId().replaceAll(':', '');
  const svg = useRef<SVGSVGElement | null>(null);
  const [drag, setDrag] = useState<Drag | null>(null);
  const draggable = props.onMove !== undefined && props.run === undefined;
  const { left, top, size } = layout;
  const viewX = left - MARGIN;
  const viewY = top - MARGIN;
  const viewW = size.width + 2 * MARGIN;
  const viewH = size.height + 2 * MARGIN;
  const scale = SCREEN_LAYOUT.scale;

  /** Screen pixels for one GUI pixel: the drawing's own size over its view, else the scale. */
  const pixelsPerGui = (): number => {
    const width = svg.current?.getBoundingClientRect().width ?? 0;
    return width > 0 ? width / viewW : scale;
  };

  /** Where a thing shows: the drag's place while it is dragged. */
  const placed = (pointer: string, x: number, y: number): Pair =>
    drag !== null && drag.pointer === pointer ? [drag.at[0] + left, drag.at[1] + top] : [x, y];

  const startDrag = (pointer: string, from: Pair, extent: Pair) => (event: PointerEvent) => {
    props.onSelect?.(pointer);
    if (!draggable || event.button !== 0) return;
    event.preventDefault();
    try {
      svg.current?.setPointerCapture?.(event.pointerId);
    } catch {
      // A pointer that cannot be captured still drags while it stays over the drawing.
    }
    setDrag({ pointer, startX: event.clientX, startY: event.clientY, from, at: from, extent });
  };

  const moveDrag = (event: PointerEvent) => {
    if (drag === null) return;
    const per = pixelsPerGui();
    const at = clampPlace(
      drag.from[0] + (event.clientX - drag.startX) / per,
      drag.from[1] + (event.clientY - drag.startY) / per,
      drag.extent[0],
      drag.extent[1],
      size,
    );
    if (at[0] !== drag.at[0] || at[1] !== drag.at[1]) setDrag({ ...drag, at });
  };

  const endDrag = (event: PointerEvent) => {
    if (drag === null) return;
    moveDrag(event);
    const per = pixelsPerGui();
    const at = clampPlace(
      drag.from[0] + (event.clientX - drag.startX) / per,
      drag.from[1] + (event.clientY - drag.startY) / per,
      drag.extent[0],
      drag.extent[1],
      size,
    );
    setDrag(null);
    if (at[0] !== drag.from[0] || at[1] !== drag.from[1])
      props.onMove?.(drag.pointer, at[0], at[1]);
  };

  const nudge = (pointer: string, from: Pair, extent: Pair) => (event: KeyboardEvent) => {
    if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault();
      props.onSelect?.(pointer);
      return;
    }
    if (!draggable) return;
    const step = event.shiftKey ? SCREEN_LAYOUT.slotSize : 1;
    const delta: Record<string, Pair> = {
      ArrowLeft: [-step, 0],
      ArrowRight: [step, 0],
      ArrowUp: [0, -step],
      ArrowDown: [0, step],
    };
    const by = delta[event.key];
    if (by === undefined) return;
    event.preventDefault();
    const at = clampPlace(from[0] + by[0], from[1] + by[1], extent[0], extent[1], size);
    if (at[0] !== from[0] || at[1] !== from[1]) props.onMove?.(pointer, at[0], at[1]);
  };

  /** The handlers of a thing that may be chosen and dragged. */
  const handles = (pointer: string, label: string, from: Pair, extent: Pair) =>
    props.onSelect === undefined && !draggable
      ? {}
      : {
          role: 'button',
          tabIndex: 0,
          'aria-label': label,
          'aria-pressed': props.selected === pointer,
          onPointerDown: startDrag(pointer, from, extent),
          onKeyDown: nudge(pointer, from, extent),
          style: { cursor: draggable ? 'move' : 'pointer', outline: 'none' },
        };

  const runSlot = (key: string): { index: number; stack: Stack | undefined } | null => {
    if (props.run === undefined) return null;
    const index = props.run.menu.findIndex((slot) => slot.key === key);
    return index < 0 ? null : { index, stack: props.run.stacks[key] };
  };

  const playerSlot = (place: Pair, key: string, testId: string): ReactNode => {
    const run = runSlot(key);
    return (
      <g
        key={key}
        data-testid={testId}
        data-x={place[0]}
        data-y={place[1]}
        {...(run?.stack === undefined
          ? {}
          : {
              // The Run it section's buttons are the keyboard path to the same move.
              onClick: () => props.run?.onSlotClick(run.index),
              style: { cursor: 'pointer' },
            })}
      >
        {props.frames && <SlotFrame x={place[0]} y={place[1]} warn={false} chosen={false} />}
        {run?.stack !== undefined && (
          <ItemInSlot
            stack={run.stack}
            x={place[0]}
            y={place[1]}
            {...(props.itemPictures === undefined ? {} : { source: props.itemPictures })}
          />
        )}
      </g>
    );
  };

  const background: ScreenPicture | null | undefined = pictures?.get(props.background);
  const inventoryPlace: Pair | null =
    layout.inventory === null
      ? null
      : [(layout.inventory[0] as Pair)[0] - left, (layout.inventory[0] as Pair)[1] - top];
  const inventoryExtent: Pair = [
    (SCREEN_LAYOUT.inventoryColumns - 1) * SCREEN_LAYOUT.slotSize + SCREEN_LAYOUT.itemArea,
    SCREEN_LAYOUT.hotbarBelow + SCREEN_LAYOUT.itemArea,
  ];
  const inventoryShift: Pair =
    inventoryPlace === null
      ? [0, 0]
      : (() => {
          const [x, y] = placed(
            '/player_inventory',
            inventoryPlace[0] + left,
            inventoryPlace[1] + top,
          );
          return [x - inventoryPlace[0] - left, y - inventoryPlace[1] - top];
        })();
  const [titleX, titleY] = placed('/title', layout.title.x, layout.title.y);

  return (
    <svg
      ref={svg}
      viewBox={`${viewX} ${viewY} ${viewW} ${viewH}`}
      width={viewW * scale}
      height={viewH * scale}
      className="max-w-full select-none rounded border border-border"
      style={{ height: 'auto', imageRendering: 'pixelated', touchAction: 'none' }}
      role={draggable || props.run !== undefined ? 'group' : 'img'}
      aria-label={`The screen, ${String(size.width)} by ${String(size.height)} pixels`}
      data-testid={props.testId}
      data-left={left}
      data-top={top}
      data-gui={`${String(layout.gui[0])}x${String(layout.gui[1])}`}
      data-dragging={drag === null ? undefined : drag.pointer}
      onPointerMove={moveDrag}
      onPointerUp={endDrag}
      onPointerCancel={() => setDrag(null)}
    >
      <title>{`The screen, ${String(size.width)} by ${String(size.height)} pixels`}</title>
      <defs>
        <clipPath id={`${uid}-screen`}>
          <rect x={left} y={top} width={size.width} height={size.height} />
        </clipPath>
      </defs>
      <rect x={viewX} y={viewY} width={viewW} height={viewH} fill="#101010" opacity={0.75} />
      <g data-testid={`${props.testId}-background`} data-x={left} data-y={top}>
        {background !== undefined && background !== null ? (
          <image
            href={background.url}
            x={left}
            y={top}
            width={background.width}
            height={background.height}
            clipPath={`url(#${uid}-screen)`}
            preserveAspectRatio="none"
            style={{ imageRendering: 'pixelated' }}
            data-testid={`${props.testId}-picture`}
          />
        ) : (
          <PlainPanel x={left} y={top} width={size.width} height={size.height} />
        )}
      </g>
      {layout.inventory !== null && layout.hotbar !== null && inventoryPlace !== null && (
        <g
          data-testid={`${props.testId}-inventory`}
          data-x={layout.inventory[0]?.[0]}
          data-y={layout.inventory[0]?.[1]}
          transform={`translate(${String(inventoryShift[0])} ${String(inventoryShift[1])})`}
          {...(props.run === undefined
            ? handles('/player_inventory', 'The player’s items', inventoryPlace, inventoryExtent)
            : {})}
        >
          {layout.inventoryLabel !== null && (
            <text
              x={layout.inventoryLabel[0]}
              y={layout.inventoryLabel[1] + 7}
              fontSize={8}
              fontFamily="ui-monospace, monospace"
              fill={colourHex(SCREEN_LAYOUT.labelGrey)}
              data-testid={`${props.testId}-inventory-label`}
              data-x={layout.inventoryLabel[0]}
              data-y={layout.inventoryLabel[1]}
            >
              Inventory
            </text>
          )}
          {layout.inventory.map((place, n) =>
            playerSlot(place, `inventory:${String(n)}`, `${props.testId}-inventory-${String(n)}`),
          )}
          {layout.hotbar.map((place, n) =>
            playerSlot(place, `hotbar:${String(n)}`, `${props.testId}-hotbar-${String(n)}`),
          )}
          {props.selected === '/player_inventory' && (
            <rect
              x={(layout.inventory[0] as Pair)[0] - 2.5}
              y={(layout.inventory[0] as Pair)[1] - 2.5}
              width={inventoryExtent[0] + 5}
              height={inventoryExtent[1] + 5}
              fill="none"
              stroke="#ffd84a"
              strokeDasharray="2 1"
            />
          )}
        </g>
      )}
      {layout.bars.map((bar) => {
        const pointer = `/bars/${String(bar.at)}`;
        const [x, y] = placed(pointer, bar.screenX, bar.screenY);
        const picture = pictures?.get(bar.picture);
        const [cx, cy, cw, ch] = bar.cut;
        return (
          <g
            key={pointer}
            data-testid={`${props.testId}-bar-${String(bar.at)}`}
            data-x={x}
            data-y={y}
            data-w={bar.width}
            data-h={bar.height}
            data-drawn={bar.direction === 'up' || bar.direction === 'down' ? ch : cw}
            {...handles(
              pointer,
              `Bar ${String(bar.at + 1)}`,
              [bar.x, bar.y],
              [bar.width, bar.height],
            )}
          >
            <rect
              x={x}
              y={y}
              width={bar.width}
              height={bar.height}
              fill="#00000022"
              stroke={props.selected === pointer ? '#ffd84a' : '#00000055'}
              strokeWidth={0.5}
              strokeDasharray="1 1"
            />
            <clipPath id={`${uid}-bar-${String(bar.at)}`}>
              <rect x={x + cx} y={y + cy} width={cw} height={ch} />
            </clipPath>
            {picture !== undefined && picture !== null ? (
              <image
                href={picture.url}
                x={x}
                y={y}
                width={picture.width}
                height={picture.height}
                clipPath={`url(#${uid}-bar-${String(bar.at)})`}
                preserveAspectRatio="none"
                style={{ imageRendering: 'pixelated' }}
              />
            ) : (
              <rect
                x={x + cx}
                y={y + cy}
                width={cw}
                height={ch}
                fill={bar.source === 'fuel' ? '#f08a24' : '#f4f4f4'}
              />
            )}
          </g>
        );
      })}
      {layout.slots.map((slot) => {
        const pointer = `/slots/${String(slot.at)}`;
        const [x, y] = placed(pointer, slot.screenX, slot.screenY);
        const run = runSlot(`block:${String(slot.index)}`);
        const warn = props.problems?.has(pointer) === true;
        return (
          <g
            key={pointer}
            data-testid={`${props.testId}-slot-${String(slot.at)}`}
            data-x={x}
            data-y={y}
            data-index={slot.index}
            data-role={slot.role}
            data-problem={warn ? 'true' : undefined}
            {...(props.run === undefined
              ? handles(pointer, `Slot ${String(slot.at + 1)}`, [slot.x, slot.y], [16, 16])
              : {
                  onClick:
                    run?.stack === undefined ? undefined : () => props.run?.onSlotClick(run.index),
                  style: run?.stack === undefined ? undefined : { cursor: 'pointer' },
                })}
          >
            {props.frames || warn || props.selected === pointer ? (
              <SlotFrame x={x} y={y} warn={warn} chosen={props.selected === pointer} />
            ) : (
              <rect x={x} y={y} width={16} height={16} fill="transparent" />
            )}
            {run?.stack !== undefined && (
              <ItemInSlot
                stack={run.stack}
                x={x}
                y={y}
                {...(props.itemPictures === undefined ? {} : { source: props.itemPictures })}
              />
            )}
          </g>
        );
      })}
      <text
        x={titleX}
        y={titleY + 7}
        fontSize={8}
        fontFamily="ui-monospace, monospace"
        fill={colourHex(layout.title.colour)}
        data-testid={`${props.testId}-title`}
        data-x={titleX}
        data-y={titleY}
        {...handles('/title', 'The title', [layout.title.x - left, layout.title.y - top], [8, 8])}
      >
        {props.titleText}
      </text>
      {layout.labels.map((label) => {
        const pointer = `/labels/${String(label.at)}`;
        const [x, y] = placed(pointer, label.screenX, label.screenY);
        return (
          <text
            key={pointer}
            x={x}
            y={y + 7}
            fontSize={8}
            fontFamily="ui-monospace, monospace"
            fill={colourHex(label.colour)}
            data-testid={`${props.testId}-label-${String(label.at)}`}
            data-x={x}
            data-y={y}
            {...handles(pointer, `Words ${String(label.at + 1)}`, [label.x, label.y], [8, 8])}
          >
            {label.text}
          </text>
        );
      })}
    </svg>
  );
}
