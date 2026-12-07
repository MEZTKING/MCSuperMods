/**
 * MSM's own screen pictures for screens of a project's own (`msm:screen`, ADR 0142 D2; B1012):
 * a grey panel with a raised edge, sunken slot frames (a big frame for a machine's main output),
 * the player's inventory and hotbar frames, and the empty outlines of a progress arrow and a fuel
 * flame; and the two full bars a screen draws cut by the machine's values, a white arrow and an
 * orange flame. Blockloom draws no screen pictures, so these are plain procedural drawings in flat
 * shades, as the library's other placeholders (ADR 0141 D6), drawn from this description and never
 * from a Mojang picture. A user replaces them in the Screen Studio.
 *
 * Every picture is byte-stable. A background is {@link GUI_TEXTURE_SIZE} square, as vanilla's
 * screen pictures are, with the screen drawn in its top left corner and the rest transparent, so
 * it reads the same whether the screen is drawn from the picture's own size or cut to the
 * screen's.
 */
import { encodePng } from './png';

/** The side of a screen background picture, in pixels (vanilla's own screen pictures' size). */
export const GUI_TEXTURE_SIZE = 256;

/** The size of the progress arrow bar, in pixels (24 by 17, as a furnace's). */
export const GUI_ARROW_SIZE = Object.freeze({ width: 24, height: 17 });

/** The size of the fuel flame bar, in pixels (14 by 14, as a furnace's). */
export const GUI_FLAME_SIZE = Object.freeze({ width: 14, height: 14 });

/** One slot frame: the top left of the 16 by 16 item area; `big` for a main output's 24 by 24. */
export interface GuiSlotFrame {
  x: number;
  y: number;
  big?: boolean;
}

/** What a screen background shows. */
export interface ScreenBackgroundSpec {
  /** The screen's width and height, 64 to 256. */
  width: number;
  height: number;
  /** The block's slots. */
  slots: readonly GuiSlotFrame[];
  /** The top left of the player's first inventory slot, or `null` for none. */
  inventory: { x: number; y: number } | null;
  /** Where the empty progress arrow sits (the arrow bar's place), if any. */
  arrow?: { x: number; y: number };
  /** Where the empty fuel flame sits (the flame bar's place), if any. */
  flame?: { x: number; y: number };
}

type Rgba = readonly [number, number, number, number];

/** The panel's flat shades: light grey with a white top left edge and a dark bottom right one. */
const PANEL: Rgba = [198, 198, 198, 255];
const EDGE_LIGHT: Rgba = [255, 255, 255, 255];
const EDGE_DARK: Rgba = [85, 85, 85, 255];
const OUTLINE: Rgba = [0, 0, 0, 255];
/** A slot frame: sunken, dark top left, white bottom right, mid grey inside. */
const FRAME_DARK: Rgba = [55, 55, 55, 255];
const FRAME_INSIDE: Rgba = [139, 139, 139, 255];
/** The empty arrow and flame outlines on the panel. */
const EMPTY_BAR: Rgba = [139, 139, 139, 255];
/** The full bars: a white arrow, a flame from yellow at its top to deep orange at its foot. */
const ARROW_FILL: Rgba = [255, 255, 255, 255];
const FLAME_TOP: Rgba = [255, 236, 96, 255];
const FLAME_MID: Rgba = [255, 160, 32, 255];
const FLAME_FOOT: Rgba = [214, 80, 16, 255];

/** A canvas of RGBA pixels, transparent to begin with. */
class Canvas {
  readonly rgba: Uint8Array;
  readonly width: number;
  readonly height: number;

  constructor(width: number, height: number) {
    this.width = width;
    this.height = height;
    this.rgba = new Uint8Array(width * height * 4);
  }

  set(x: number, y: number, colour: Rgba): void {
    if (x < 0 || y < 0 || x >= this.width || y >= this.height) return;
    this.rgba.set(colour, (y * this.width + x) * 4);
  }

  fill(x: number, y: number, width: number, height: number, colour: Rgba): void {
    for (let dy = 0; dy < height; dy += 1) {
      for (let dx = 0; dx < width; dx += 1) this.set(x + dx, y + dy, colour);
    }
  }

  png(): Uint8Array {
    return encodePng(this.rgba, this.width, this.height);
  }
}

/**
 * A sunken frame around a `side` by `side` area at `x`, `y`: one pixel of dark grey above and
 * left of it, white below and right, mid grey inside.
 */
function frame(canvas: Canvas, x: number, y: number, side: number): void {
  canvas.fill(x - 1, y - 1, side + 2, side + 2, EDGE_LIGHT);
  canvas.fill(x - 1, y - 1, side + 1, side + 1, FRAME_DARK);
  canvas.fill(x, y, side, side, FRAME_INSIDE);
}

/** Whether pixel `x`, `y` of a 24 by 17 arrow pointing right is inside it. */
function inArrow(x: number, y: number): boolean {
  // A shaft 6 high in the middle rows, then a head narrowing from 17 high to a point.
  if (x < 14) return y >= 6 && y <= 10;
  const half = Math.floor(((23 - x) * 8) / 9);
  return Math.abs(y - 8) <= half;
}

/** Whether pixel `x`, `y` of a 14 by 14 flame is inside it: a teardrop, pointed at the top. */
function inFlame(x: number, y: number): boolean {
  const cx = 6.5;
  if (y < 6) return Math.abs(x - cx) <= y * 0.9;
  const dy = (y - 9) / 4.8;
  const dx = (x - cx) / 6.2;
  return dx * dx + dy * dy <= 1;
}

function drawShape(
  canvas: Canvas,
  x: number,
  y: number,
  size: { width: number; height: number },
  inside: (px: number, py: number) => boolean,
  colour: (py: number) => Rgba,
): void {
  for (let py = 0; py < size.height; py += 1) {
    for (let px = 0; px < size.width; px += 1) {
      if (inside(px, py)) canvas.set(x + px, y + py, colour(py));
    }
  }
}

/**
 * A screen background of MSM's own drawing: a {@link GUI_TEXTURE_SIZE} square PNG with the panel
 * in its top left `width` by `height` pixels.
 *
 * @param spec - The screen's size, slots, the player's inventory and the empty bars.
 */
export function screenBackgroundPng(spec: ScreenBackgroundSpec): Uint8Array {
  const canvas = new Canvas(GUI_TEXTURE_SIZE, GUI_TEXTURE_SIZE);
  const { width, height } = spec;
  // The panel, its black outline with cut corners and its raised inner edge.
  canvas.fill(1, 1, width - 2, height - 2, PANEL);
  canvas.fill(2, 0, width - 4, 1, OUTLINE);
  canvas.fill(2, height - 1, width - 4, 1, OUTLINE);
  canvas.fill(0, 2, 1, height - 4, OUTLINE);
  canvas.fill(width - 1, 2, 1, height - 4, OUTLINE);
  canvas.set(1, 1, OUTLINE);
  canvas.set(width - 2, 1, OUTLINE);
  canvas.set(1, height - 2, OUTLINE);
  canvas.set(width - 2, height - 2, OUTLINE);
  canvas.fill(2, 1, width - 4, 2, EDGE_LIGHT);
  canvas.fill(1, 2, 2, height - 4, EDGE_LIGHT);
  canvas.fill(3, height - 3, width - 5, 2, EDGE_DARK);
  canvas.fill(width - 3, 3, 2, height - 5, EDGE_DARK);
  for (const slot of spec.slots) {
    if (slot.big === true) frame(canvas, slot.x - 4, slot.y - 4, 24);
    else frame(canvas, slot.x, slot.y, 16);
  }
  if (spec.inventory !== null) {
    const { x, y } = spec.inventory;
    for (let row = 0; row < 3; row += 1) {
      for (let column = 0; column < 9; column += 1)
        frame(canvas, x + column * 18, y + row * 18, 16);
    }
    for (let column = 0; column < 9; column += 1) frame(canvas, x + column * 18, y + 58, 16);
  }
  if (spec.arrow !== undefined) {
    drawShape(canvas, spec.arrow.x, spec.arrow.y, GUI_ARROW_SIZE, inArrow, () => EMPTY_BAR);
  }
  if (spec.flame !== undefined) {
    drawShape(canvas, spec.flame.x, spec.flame.y, GUI_FLAME_SIZE, inFlame, () => EMPTY_BAR);
  }
  return canvas.png();
}

/** The full progress arrow (24 by 17, white), drawn cut by a machine's progress. */
export function progressArrowPng(): Uint8Array {
  const canvas = new Canvas(GUI_ARROW_SIZE.width, GUI_ARROW_SIZE.height);
  drawShape(canvas, 0, 0, GUI_ARROW_SIZE, inArrow, () => ARROW_FILL);
  return canvas.png();
}

/** The full fuel flame (14 by 14, yellow to orange), drawn cut by the fuel left. */
export function fuelFlamePng(): Uint8Array {
  const canvas = new Canvas(GUI_FLAME_SIZE.width, GUI_FLAME_SIZE.height);
  drawShape(canvas, 0, 0, GUI_FLAME_SIZE, inFlame, (py) =>
    py < 5 ? FLAME_TOP : py < 10 ? FLAME_MID : FLAME_FOOT,
  );
  return canvas.png();
}
