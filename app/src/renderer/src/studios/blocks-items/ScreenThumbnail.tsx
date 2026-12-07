/**
 * A small copy of a project screen (ADR 0142 D2, D14; B1011) for the Inventory section's picker:
 * the screen's size, its slots by role and the player's inventory in its place, drawn as frames.
 * It is a sketch, not the Screen Studio's drawing: once B1010's shared drawing is in, this file is
 * the one place to swap it in. Pure SVG; follows the screen's edits by itself.
 *
 * @packageDocumentation
 */

import type { Json } from '@msm/core';
import { asObject } from './blocks-items-model';

// The screen format's defaults (ADR 0142 D2; `lowering/screen.ts` of the blocks-items plugin,
// which the package does not export): a 176 by 166 screen, 16-pixel item areas, the player's
// inventory 8 from the left and 82 above the bottom.
const DEFAULT_SCREEN_SIZE = { width: 176, height: 166 } as const;
const SCREEN_ITEM_AREA = 16;
const DEFAULT_INVENTORY_LEFT = 8;
const DEFAULT_INVENTORY_ABOVE_BOTTOM = 82;

/** One slot of a screen as the thumbnail draws it. */
export interface ThumbnailSlot {
  readonly x: number;
  readonly y: number;
  readonly role: string;
}

/** What the thumbnail draws of a screen's data. */
export interface ThumbnailScreen {
  readonly width: number;
  readonly height: number;
  readonly slots: readonly ThumbnailSlot[];
  /** The top-left of the player's inventory, or `undefined` when the screen hides it. */
  readonly inventory: { x: number; y: number } | undefined;
}

const num = (value: Json | undefined, fallback: number): number =>
  typeof value === 'number' && Number.isFinite(value) ? value : fallback;

/** The thumbnail's reading of `msm:screen` data. */
export function thumbnailScreen(data: Json | undefined): ThumbnailScreen {
  const object = asObject(data);
  const size = asObject(object.size);
  const width = num(size.width, DEFAULT_SCREEN_SIZE.width);
  const height = num(size.height, DEFAULT_SCREEN_SIZE.height);
  const slots = Array.isArray(object.slots)
    ? object.slots.map((slot) => {
        const fields = asObject(slot);
        return {
          x: num(fields.x, 0),
          y: num(fields.y, 0),
          role: typeof fields.role === 'string' ? fields.role : 'storage',
        };
      })
    : [];
  const inventoryValue = object.player_inventory;
  const inventory =
    inventoryValue === false
      ? undefined
      : {
          x: num(asObject(inventoryValue).x, DEFAULT_INVENTORY_LEFT),
          y: num(asObject(inventoryValue).y, height - DEFAULT_INVENTORY_ABOVE_BOTTOM),
        };
  return { width, height, slots, inventory };
}

const ROLE_COLOURS: Readonly<Record<string, string>> = {
  storage: '#8b8b8b',
  input: '#4a7fd0',
  fuel: '#d07a2a',
  output: '#3f9a4f',
};

/** Props of {@link ScreenThumbnail}. */
export interface ScreenThumbnailProps {
  /** The screen's id, for the label. */
  id: string;
  data: Json | undefined;
  /** Drawn width in pixels; the height follows the screen's shape. */
  width?: number;
  testId?: string;
}

/** The small copy of a screen; see the module comment. */
export function ScreenThumbnail(props: ScreenThumbnailProps) {
  const screen = thumbnailScreen(props.data);
  const drawn = props.width ?? 132;
  const roles = new Set(screen.slots.map((slot) => slot.role));
  return (
    <figure className="flex flex-col gap-1" data-testid={props.testId ?? 'screen-thumbnail'}>
      <svg
        width={drawn}
        height={(drawn * screen.height) / screen.width}
        viewBox={`0 0 ${screen.width} ${screen.height}`}
        role="img"
        aria-label={`${props.id}: ${screen.slots.length} slots${screen.inventory === undefined ? '' : ' and the player’s inventory'}`}
      >
        <rect width={screen.width} height={screen.height} rx={4} fill="#c6c6c6" stroke="#555" />
        {screen.slots.map((slot, index) => (
          <rect
            key={`slot-${index}`}
            x={slot.x - 1}
            y={slot.y - 1}
            width={SCREEN_ITEM_AREA + 2}
            height={SCREEN_ITEM_AREA + 2}
            fill="#8b8b8b"
            stroke={ROLE_COLOURS[slot.role] ?? '#373737'}
            strokeWidth={slot.role === 'storage' ? 1 : 2}
            data-role={slot.role}
          />
        ))}
        {screen.inventory !== undefined &&
          Array.from({ length: 36 }, (_unused, index) => {
            const inventory = screen.inventory as { x: number; y: number };
            const row = Math.floor(index / 9);
            const y = inventory.y + (row < 3 ? row * 18 : 58);
            return (
              <rect
                key={`inv-${index}`}
                x={inventory.x + (index % 9) * 18 - 1}
                y={y - 1}
                width={SCREEN_ITEM_AREA + 2}
                height={SCREEN_ITEM_AREA + 2}
                fill="#9d9d9d"
                stroke="#6f6f6f"
              />
            );
          })}
      </svg>
      <figcaption className="text-muted text-xs">
        {props.id}: {screen.slots.length} slot{screen.slots.length === 1 ? '' : 's'}
        {[...roles].filter((role) => role !== 'storage').length > 0
          ? ` (${[...roles].sort().join(', ')})`
          : ''}
        .
      </figcaption>
    </figure>
  );
}

export default ScreenThumbnail;
