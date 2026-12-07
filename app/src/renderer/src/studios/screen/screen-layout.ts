/**
 * The layout of a screen of a project's own (`msm:screen`, ADR 0142 D2), a pure TypeScript twin of
 * the runtime's: where the background, the slots, the player's inventory and hotbar, the title,
 * the labels and the bars are drawn on a game window of a given GUI scale, and how a bar is cut
 * by its value. The Screen Studio's drawing and the preview panel's `screen` view draw with it, and
 * `app/test/components/screen/screen-layout.test.ts` checks it against `fixtures/screen-layout/`
 * (B1004's golden) when that is there, and against the targets' `client.screens` facts always.
 *
 * Everything is in GUI pixels, x to the right and y downwards from the top left corner. A place in
 * the definition is from the background's top left corner; a place on the window adds the
 * screen's `left` and `top`, as the game draws a slot at `slot.x + leftPos`, `slot.y + topPos`
 * (the same on both versions, B1000 CS3).
 *
 * The rules, written from ADR 0142 D2 and B1001's `ScreenDefinition` (never from vanilla's code):
 *
 * - **GUI size**: the window's size over the scale, rounded up (as the HUD layout's `guiSize`).
 * - **The screen's corner**: `left = (gui width - width) / 2` and `top = (gui height - height) / 2`,
 *   divided as whole numbers towards zero (Java's `int` division).
 * - **Background**: the picture drawn at its own pixel size from its top left corner, cut to the
 *   screen's size (a 256 by 256 picture shows only its top left 176 by 166 on a chest-sized
 *   screen).
 * - **Player inventory**: 27 slots in rows of nine, `slotSize` apart, from the written place, else
 *   from 8 and 82 above the bottom (8, 84 on a 176 by 166 screen); the hotbar's nine 58 below the
 *   first row; none when `player_inventory` is `false`.
 * - **Title**: at its place, else 8, 6, in its colour, else vanilla's grey `#404040`.
 * - **Bars**: the full picture at its own size; the drawn part is
 *   `round(length × clamp(value, 0, 1))` pixels, halves up (the HUD layout's bar rule), along the
 *   bar's direction (`right` from the left edge, `left` from the right edge, `up` from the bottom,
 *   `down` from the top); the default direction is `right` for progress and `up` for fuel.
 *
 * @packageDocumentation
 */

import type { ClientScreenFacts, Json, JsonObject } from '@msm/plugin-api';

/** A pair of numbers: `[x, y]` or `[width, height]`. */
export type Pair = [number, number];

/** A box: `[x, y, width, height]`. */
export type Box = [number, number, number, number];

/** The layout constants (ADR 0142 D2; B1001's `ScreenDefinition`, B1002's facts). */
export const SCREEN_LAYOUT = Object.freeze({
  /** The side of a slot's item area. */
  itemArea: 16,
  /** From one slot's place to the next in a row or a column. */
  slotSize: 18,
  /** A chest's screen, the default size. */
  defaultSize: Object.freeze({ width: 176, height: 166 }),
  /** The title's default place. */
  title: Object.freeze({ x: 8, y: 6 }),
  /** Vanilla's label grey, `#404040`. */
  labelGrey: 0x404040,
  /** The default inventory's left edge. */
  inventoryLeft: 8,
  /** The default inventory's first row sits this far above the screen's bottom edge. */
  inventoryAboveBottom: 82,
  /** From the inventory's first row to the hotbar. */
  hotbarBelow: 58,
  /** The player's inventory: nine columns, three rows. */
  inventoryColumns: 9,
  inventoryRows: 3,
  /** The hotbar: nine slots. */
  hotbarColumns: 9,
  /** The word "Inventory" sits this far above the inventory's first row (vanilla's 72 over 84). */
  inventoryLabelAbove: 12,
  /** The largest background, either way. */
  maxSize: 256,
  /** The smallest background, either way. */
  minSize: 64,
  /** The most slots of the block's own a screen may have. */
  maxSlots: 54,
  /** The window the Studio draws for: 1920 by 1080 at GUI scale 2. */
  window: Object.freeze([1920, 1080] as const),
  scale: 2,
});

/** The facts the layout reads: a target's `client.screens`, or the defaults without them. */
export interface ScreenGeometry {
  slotSize: number;
  itemArea: number;
  defaultSize: { width: number; height: number };
  maxSize: { width: number; height: number };
  maxSlots: number;
  inventory: { columns: number; rows: number; left: number; aboveBottom: number };
  hotbar: { columns: number; dx: number; below: number };
}

/** The geometry of a target's `client.screens` facts (plugin API 1.39.0), or the defaults. */
export function screenGeometry(
  facts?: Pick<
    ClientScreenFacts,
    'slotSize' | 'defaultSize' | 'playerInventory' | 'hotbar' | 'maxSize' | 'maxSlots'
  >,
): ScreenGeometry {
  if (facts === undefined) {
    return {
      slotSize: SCREEN_LAYOUT.slotSize,
      itemArea: SCREEN_LAYOUT.itemArea,
      defaultSize: { ...SCREEN_LAYOUT.defaultSize },
      maxSize: { width: SCREEN_LAYOUT.maxSize, height: SCREEN_LAYOUT.maxSize },
      maxSlots: SCREEN_LAYOUT.maxSlots,
      inventory: {
        columns: SCREEN_LAYOUT.inventoryColumns,
        rows: SCREEN_LAYOUT.inventoryRows,
        left: SCREEN_LAYOUT.inventoryLeft,
        aboveBottom: SCREEN_LAYOUT.inventoryAboveBottom,
      },
      hotbar: { columns: SCREEN_LAYOUT.hotbarColumns, dx: 0, below: SCREEN_LAYOUT.hotbarBelow },
    };
  }
  const grid = facts.playerInventory;
  return {
    slotSize: facts.slotSize,
    itemArea: SCREEN_LAYOUT.itemArea,
    defaultSize: { ...facts.defaultSize },
    maxSize: { ...facts.maxSize },
    maxSlots: facts.maxSlots,
    inventory: {
      columns: grid.columns,
      rows: grid.rows,
      left: grid.x,
      aboveBottom: facts.defaultSize.height - grid.y,
    },
    hotbar: {
      columns: facts.hotbar.columns,
      dx: facts.hotbar.x - grid.x,
      below: facts.hotbar.y - grid.y,
    },
  };
}

const isRecord = (value: Json | undefined): value is JsonObject =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

const int = (value: Json | undefined): number | undefined =>
  typeof value === 'number' && Number.isFinite(value) ? Math.trunc(value) : undefined;

/** The screen's background size: `size`, else the default (176 by 166). */
export function screenSizeOf(
  data: Json | undefined,
  geometry: ScreenGeometry = screenGeometry(),
): { width: number; height: number } {
  const size = isRecord(data) && isRecord(data.size) ? data.size : undefined;
  return {
    width: int(size?.width) ?? geometry.defaultSize.width,
    height: int(size?.height) ?? geometry.defaultSize.height,
  };
}

/** The title's place and colour: `title`, else 8, 6 in vanilla's grey. */
export function screenTitleOf(data: Json | undefined): { x: number; y: number; colour: number } {
  const title = isRecord(data) && isRecord(data.title) ? data.title : undefined;
  return {
    x: int(title?.x) ?? SCREEN_LAYOUT.title.x,
    y: int(title?.y) ?? SCREEN_LAYOUT.title.y,
    colour: int(title?.colour) ?? SCREEN_LAYOUT.labelGrey,
  };
}

/** Whether `player_inventory` names a place of its own (not the usual one, not hidden). */
export function hasOwnInventoryPlace(data: Json | undefined): boolean {
  return isRecord(data) && isRecord(data.player_inventory);
}

/**
 * The first inventory slot's place on the background: `player_inventory` as written, else 8 and
 * 82 above the bottom; `null` when `player_inventory` is `false`.
 */
export function inventoryPlaceOf(
  data: Json | undefined,
  geometry: ScreenGeometry = screenGeometry(),
): Pair | null {
  const value = isRecord(data) ? data.player_inventory : undefined;
  if (value === false) return null;
  if (isRecord(value)) {
    const x = int(value.x);
    const y = int(value.y);
    if (x !== undefined && y !== undefined) return [x, y];
  }
  const { height } = screenSizeOf(data, geometry);
  return [geometry.inventory.left, height - geometry.inventory.aboveBottom];
}

/** The player's 27 inventory slots (rows of nine) and nine hotbar slots from `place`. */
export function playerSlotPlaces(
  place: Pair,
  geometry: ScreenGeometry = screenGeometry(),
): { inventory: Pair[]; hotbar: Pair[] } {
  const { slotSize, inventory, hotbar } = geometry;
  const rows: Pair[] = [];
  for (let row = 0; row < inventory.rows; row += 1) {
    for (let column = 0; column < inventory.columns; column += 1) {
      rows.push([place[0] + column * slotSize, place[1] + row * slotSize]);
    }
  }
  const bar: Pair[] = Array.from(
    { length: hotbar.columns },
    (_unused, column): Pair => [place[0] + hotbar.dx + column * slotSize, place[1] + hotbar.below],
  );
  return { inventory: rows, hotbar: bar };
}

/** The GUI's scaled size: the window's size over the scale, rounded up. */
export function guiSizeOf(window: readonly [number, number], scale: number): Pair {
  return [Math.ceil(window[0] / scale), Math.ceil(window[1] / scale)];
}

/** The screen's top left corner on a GUI of `gui`: halves of the room left, whole numbers. */
export function screenCorner(
  gui: readonly [number, number],
  size: { width: number; height: number },
): Pair {
  return [Math.trunc((gui[0] - size.width) / 2), Math.trunc((gui[1] - size.height) / 2)];
}

/** What a bar shows. */
export type ScreenBarSource = 'progress' | 'fuel';
/** Which way a bar fills. */
export type ScreenBarDirection = 'right' | 'left' | 'up' | 'down';

const DIRECTIONS: readonly string[] = ['right', 'left', 'up', 'down'];

/** A bar's direction: as written, else `right` for progress and `up` for fuel. */
export function barDirectionOf(
  source: string | undefined,
  direction: Json | undefined,
): ScreenBarDirection {
  if (typeof direction === 'string' && DIRECTIONS.includes(direction)) {
    return direction as ScreenBarDirection;
  }
  return source === 'fuel' ? 'up' : 'right';
}

/**
 * The drawn length of a bar `length` long at `value` (0 to 1), as the runtime cuts it (B1004's
 * `ScreenGeometry`, `fixtures/screen-layout/golden.json` `bar_cuts`): `ceil(length × value)`, at most
 * `length`, and 0 for nothing, so any work shows a pixel.
 */
export function barLength(value: number, length: number): number {
  if (!Number.isFinite(value) || value <= 0) return 0;
  const ratio = Math.min(1, value);
  // The runtime works in whole numbers (`ceil(size × value / max)`); the small step keeps a ratio
  // such as 0.3 from rounding past a whole length.
  return Math.min(length, Math.ceil(length * ratio - 1e-9));
}

/**
 * The part of a `width` by `height` bar drawn at `value` (0 to 1), as a box from the bar's own top
 * left corner; the same box of the picture is drawn there.
 */
export function barCut(
  direction: ScreenBarDirection,
  width: number,
  height: number,
  value: number,
): Box {
  switch (direction) {
    case 'right':
      return [0, 0, barLength(value, width), height];
    case 'left': {
      const drawn = barLength(value, width);
      return [width - drawn, 0, drawn, height];
    }
    case 'up': {
      const drawn = barLength(value, height);
      return [0, height - drawn, width, drawn];
    }
    case 'down':
      return [0, 0, width, barLength(value, height)];
  }
}

/** What a slot of a screen is for. */
export type ScreenSlotRole = 'storage' | 'input' | 'fuel' | 'output';

/** One slot of the definition with its place in the list (`at`). */
export interface ScreenSlotEntry {
  at: number;
  index: number;
  role: ScreenSlotRole;
  x: number;
  y: number;
}

const ROLES: readonly string[] = ['storage', 'input', 'fuel', 'output'];

/** The definition's slots (entries without an index or a place are skipped). */
export function screenSlotsOf(data: Json | undefined): ScreenSlotEntry[] {
  const list = isRecord(data) && Array.isArray(data.slots) ? data.slots : [];
  return list.flatMap((value, at): ScreenSlotEntry[] => {
    if (!isRecord(value)) return [];
    const index = int(value.index);
    const x = int(value.x);
    const y = int(value.y);
    if (index === undefined || x === undefined || y === undefined) return [];
    const role =
      typeof value.role === 'string' && ROLES.includes(value.role) ? value.role : 'storage';
    return [{ at, index, role: role as ScreenSlotRole, x, y }];
  });
}

/** One bar of the definition with its place in the list. */
export interface ScreenBarEntry {
  at: number;
  source: ScreenBarSource;
  direction: ScreenBarDirection;
  picture: string;
  x: number;
  y: number;
}

/** The definition's bars. */
export function screenBarsOf(data: Json | undefined): ScreenBarEntry[] {
  const list = isRecord(data) && Array.isArray(data.bars) ? data.bars : [];
  return list.flatMap((value, at): ScreenBarEntry[] => {
    if (!isRecord(value)) return [];
    const source: ScreenBarSource = value.source === 'fuel' ? 'fuel' : 'progress';
    return [
      {
        at,
        source,
        direction: barDirectionOf(source, value.direction),
        picture: typeof value.picture === 'string' ? value.picture : '',
        x: int(value.x) ?? 0,
        y: int(value.y) ?? 0,
      },
    ];
  });
}

/** One label of the definition with its place in the list. */
export interface ScreenLabelEntry {
  at: number;
  text: string;
  x: number;
  y: number;
  colour: number;
}

/** The definition's labels. */
export function screenLabelsOf(data: Json | undefined): ScreenLabelEntry[] {
  const list = isRecord(data) && Array.isArray(data.labels) ? data.labels : [];
  return list.flatMap((value, at): ScreenLabelEntry[] => {
    if (!isRecord(value)) return [];
    return [
      {
        at,
        text: typeof value.text === 'string' ? value.text : '',
        x: int(value.x) ?? 0,
        y: int(value.y) ?? 0,
        colour: int(value.colour) ?? SCREEN_LAYOUT.labelGrey,
      },
    ];
  });
}

/** A bar's picture size, or `undefined` while it is not known (the drawing then uses a stand-in). */
export type BarSizeOf = (picture: string, source: ScreenBarSource) => Pair | undefined;

/** The stand-in sizes of a bar whose picture is not known: a furnace's arrow and flame. */
export const STAND_IN_BAR_SIZE: Readonly<Record<ScreenBarSource, Pair>> = Object.freeze({
  progress: [24, 16],
  fuel: [14, 14],
});

/** Everything placed on the window, by {@link layoutScreen}. */
export interface ScreenLayout {
  gui: Pair;
  /** The screen's top left corner on the window. */
  left: number;
  top: number;
  size: { width: number; height: number };
  /** The background's box on the window. */
  background: Box;
  title: { x: number; y: number; colour: number };
  /** The block's slots in the order written, each item area's top left on the window. */
  slots: (ScreenSlotEntry & { screenX: number; screenY: number })[];
  /** The player's 27 inventory slots on the window, or `null` when hidden. */
  inventory: Pair[] | null;
  /** The player's nine hotbar slots on the window, or `null` when hidden. */
  hotbar: Pair[] | null;
  /** Where the word "Inventory" goes on the window, or `null` when hidden. */
  inventoryLabel: Pair | null;
  bars: (ScreenBarEntry & {
    screenX: number;
    screenY: number;
    width: number;
    height: number;
    /** Whether the size is a stand-in's (the picture is not known). */
    standIn: boolean;
    /** The drawn part from the bar's corner. */
    cut: Box;
  })[];
  labels: (ScreenLabelEntry & { screenX: number; screenY: number })[];
}

/** The options of {@link layoutScreen}. */
export interface LayoutOptions {
  geometry?: ScreenGeometry;
  /** The window in pixels; 1920 by 1080 by default. */
  window?: readonly [number, number];
  /** The GUI scale; 2 by default. */
  scale?: number;
  /** A bar picture's size; stand-in sizes without it. */
  barSize?: BarSizeOf;
  /** The bars' values, 0 to 1; full by default (as the Studio shows a bar). */
  values?: Partial<Record<ScreenBarSource, number>>;
}

/** Places everything of a screen's definition `data` on a window (see the module comment). */
export function layoutScreen(data: Json | undefined, options: LayoutOptions = {}): ScreenLayout {
  const geometry = options.geometry ?? screenGeometry();
  const gui = guiSizeOf(
    options.window ?? SCREEN_LAYOUT.window,
    options.scale ?? SCREEN_LAYOUT.scale,
  );
  const size = screenSizeOf(data, geometry);
  const [left, top] = screenCorner(gui, size);
  const title = screenTitleOf(data);
  const place = inventoryPlaceOf(data, geometry);
  const player = place === null ? null : playerSlotPlaces(place, geometry);
  const onWindow = ([x, y]: Pair): Pair => [x + left, y + top];
  return {
    gui,
    left,
    top,
    size,
    background: [left, top, size.width, size.height],
    title: { x: title.x + left, y: title.y + top, colour: title.colour },
    slots: screenSlotsOf(data).map((slot) => ({
      ...slot,
      screenX: slot.x + left,
      screenY: slot.y + top,
    })),
    inventory: player === null ? null : player.inventory.map(onWindow),
    hotbar: player === null ? null : player.hotbar.map(onWindow),
    inventoryLabel:
      place === null ? null : onWindow([place[0], place[1] - SCREEN_LAYOUT.inventoryLabelAbove]),
    bars: screenBarsOf(data).map((bar) => {
      const known = options.barSize?.(bar.picture, bar.source);
      const [width, height] = known ?? STAND_IN_BAR_SIZE[bar.source];
      const value = options.values?.[bar.source] ?? 1;
      return {
        ...bar,
        screenX: bar.x + left,
        screenY: bar.y + top,
        width,
        height,
        standIn: known === undefined,
        cut: barCut(bar.direction, width, height, value),
      };
    }),
    labels: screenLabelsOf(data).map((label) => ({
      ...label,
      screenX: label.x + left,
      screenY: label.y + top,
    })),
  };
}

/** A colour number as `#rrggbb`. */
export function colourHex(value: number): string {
  return `#${(Math.max(0, Math.min(0xffffff, Math.trunc(value))) >>> 0).toString(16).padStart(6, '0')}`;
}

/** `#rrggbb` as a colour number, or `undefined`. */
export function colourNumber(hex: string): number | undefined {
  const match = /^#?([0-9a-f]{6})$/i.exec(hex.trim());
  return match === null ? undefined : Number.parseInt(match[1] as string, 16);
}
